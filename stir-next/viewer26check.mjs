// Video panel tests with controlled Gemini events. No browser mic or Gemini.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {line} from './plan.mjs'

const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()})
try {
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'})
  const p=await context.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const root='https://stir-check.test'
  await p.context().route('**/*', async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==root)return route.abort()
    if(url.pathname==='/api/diagnostics')return route.fulfill({status:204})
    const file=url.pathname==='/'?'guide.html':url.pathname.slice(1)
    if(!/^(?:ingredients\/)?[a-z0-9.-]+$/i.test(file))return route.abort()
    const mime={mjs:'application/javascript',js:'application/javascript',css:'text/css',webp:'image/webp',html:'text/html'}
    try {await route.fulfill({body:await readFile(file),contentType:mime[file.split('.').pop()]||'application/octet-stream'})}
    catch{await route.fulfill({status:404})}
  })
  p.setDefaultTimeout(5000)
  const click=name=>p.locator('[data-a="'+name+'"]:visible').first().click()
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('stir.guide.v1')))
  const check=(ok,msg)=>{assert.ok(ok,msg);console.log('PASS',msg)}
  const start=async()=>{
    await p.evaluate(async()=>{
      const {LiveVoice}=await import('./live.mjs')
      window.AudioWorkletNode=class {
        port={}; connect(){return this} disconnect(){}
      }
      window.calls=[];window.played=[];window.stops=0
      window.WebSocket=class{static OPEN=1;constructor(){throw Error('Network disabled in replay')}}
      LiveVoice.prototype.start=function(){
        this.active=this.ready=true;this.phase='listening'
        this.socket={readyState:1,bufferedAmount:0,send:s=>window.calls.push(JSON.parse(s)),close(){}}
        const connect=()=>{}
        this.context={sampleRate:16000,createMediaStreamSource:()=>({connect}),createGain:()=>({gain:{},connect})}
        this.stream={getTracks:()=>[{stop(){window.stops++}}]}
        this.capture();window.sim=this;this.onReady()
      }
      LiveVoice.prototype.play=function(encoded){window.played.push(encoded);return true}
    })
    await click('mic')
  }
  const injectPCM=()=>p.evaluate(()=>{
    window.calls=[]
    window.sim.worklet.port.onmessage({data:new Float32Array([0,.01,-.01,0])})
    return window.calls.find(v=>v.realtimeInput?.audio)?.realtimeInput?.audio
  })
  const turn=(input,action,answer,complete=true)=>p.evaluate(async({input,action,answer,complete})=>{
    const send=window.sendFrame=data=>window.sim.message({data:JSON.stringify(data)})
    window.played=[];window.calls=[]
    send({voiceActivity:{type:'SPEECH_START'}})
    if(input)send({serverContent:{inputTranscription:{text:input}}})
    if(action)send({toolCall:{functionCalls:[{name:'kitchen_command',id:crypto.randomUUID(),args:{command:input,...action}}]}})
    if(answer)send({serverContent:{outputTranscription:{text:answer},modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}}})
    const early=window.played.length
    if(complete)send({serverContent:{turnComplete:true}})
    await Promise.resolve()
    return {early,heard:window.played.length,active:window.sim.active,
      transcript:document.querySelector('#heard').textContent,
      text:document.querySelector('#reply').textContent,
      result:window.calls.find(c=>c.toolResponse)?.toolResponse.functionResponses[0].response.result}
  },{input,action,answer,complete})

  await p.goto(root+'/?voice=live')
  await click('sample');await click('start');await start()
  const open=()=>p.locator('dialog[open] .videoGuide iframe').count()
  const refusal="I can only help with cooking instructions and techniques, not show videos."
  const unchanged=async before=>assert.deepEqual(await state(),before)
  for(const [k,q] of ['Can you close the video?','close'].entries()){
   if(k)await turn('Can you go to the next step?',{intent:'next'},'Soften the onion.')
   const before=await state();assert.equal(before.index,k)
   const show=await turn('Show me the video.',null,refusal)
   assert.equal(await open(),1)
   assert.equal(show.heard,0);assert.doesNotMatch(show.text,/only help/)
   assert.match(await p.locator('.videoGuide iframe').getAttribute('src'),new RegExp('start='+(k?186:7)+'(?:&|$)'))
   const close=await turn(q,null,refusal)
   assert.equal(await open(),0);assert.equal(close.heard,0);assert.doesNotMatch(close.text,/only help/)
   await unchanged(before)
  }
  check(true,'Four fallback turns open and close the correct two clips without playing the refusal')
  await turn('Set a timer for five minutes.',{intent:'timer',seconds:300},'Timer set.')
  const before=await state();assert.equal(before.timers.length,1)
  for(const [a,b] of [['मुझे इस स्टेप का वीडियो दिखाओ।','इसे बंद करो।'],['Zeige mir diesen Schritt als Film','Mach ihn wieder zu'],['Ponme la demostración','Vuelve a la receta'],['ವಿಡಿಯೋ ತೋರಿಸಿ','ವಿಡಿಯೋ ಮುಚ್ಚಿ'],['Is step ka demo dikhao','Video band karo'],['この手順を動画で見せて','動画を閉じて']]){
   const show=await turn(a,{intent:'show_video',url:'https://example.invalid/test'},refusal)
   assert.equal(await open(),1);assert.equal(show.heard,0)
   const view=JSON.parse(show.result).video
   assert.equal(view.open,true);assert.equal(view.step,2);assert.equal(view.kind,'step_clip');assert.ok(view.canClose)
   assert.doesNotMatch(await p.locator('.videoGuide iframe').getAttribute('src'),/example.invalid/)
   const closed=await turn(b,{intent:'close_video'},refusal)
   assert.equal(await open(),0);assert.equal(closed.heard,0)
   assert.equal(JSON.parse(closed.result).video.open,false)
   await unchanged(before)
  }
  check(true,'Hindi, German, Spanish, Kannada, mixed-language and Japanese intents keep the timer and step')
  const query=await turn('Ist hier ein Video verfügbar?',{intent:'video_status'},'Ja.')
  assert.ok(JSON.parse(query.result).video.canShow);assert.equal(query.heard,1);assert.equal(await open(),0)
  await turn("Don't show me the video.",{intent:'show_video'},'Okay.')
  assert.equal(await open(),0)
  await turn('',{intent:'show_video',command:'Show the video.'},'Opened.')
  assert.equal(await open(),0)
  await click('watch')
  assert.equal(await open(),1)
  const j=await turn('Cierra el vídeo.',{intent:'close_video'},'Cerrado.')
  assert.equal(JSON.parse(j.result).video.open,false);assert.equal(await open(),0)
  await click('cookMenu');await click('settings')
  await turn('Schließe das Video.',{intent:'close_video'},'Okay.')
  assert.match(await p.innerText('dialog'),/Settings/);await click('close')
  await unchanged(before)
  check(true,'Availability questions, negatives, unpaired calls, manual open and unrelated dialogs')
  await turn("Show me the video.",{intent:'show_video'},null)
  await p.evaluate(()=>sim.message({data:JSON.stringify({voiceActivity:{type:'SPEECH_START'}})}))
  await p.evaluate(()=>sim.message({data:JSON.stringify({serverContent:{inputTranscription:{text:'Close it'}}})}))
  await click('close');await click('watch')
  await p.evaluate(()=>{
   sim.message({data:JSON.stringify({toolCall:{functionCalls:[{id:'late',name:'kitchen_command',args:{command:'Close it',intent:'close_video'}}]}})})
   sim.message({data:JSON.stringify({serverContent:{turnComplete:true}})})
  })
  assert.equal(await open(),1)
  await click('close');await unchanged(before)
  check(true,'A stale dismissal cannot close a newly opened clip')
  await p.goto(root+'/?voice=live')
  await click('paste');await p.fill('#title','Bean bowl');await p.fill('#ing','1 cup beans')
  await p.fill('#steps','Warm the beans.\nSeason and serve.')
  await p.locator('#manual button').click();await click('start');await start()
  const help=await turn('播放视频',{intent:'show_video'},refusal)
  const noClip=JSON.parse(help.result).video
  assert.equal(noClip.available,false);assert.equal(noClip.helpOpen,true);assert.equal(noClip.open,false)
  assert.equal(await open(),0);assert.match(await p.innerText('dialog'),/No video is linked/)
  await turn('关闭',{intent:'close_video'},'Okay.');assert.equal(await p.locator('dialog[open]').count(),0)
  check(true,'No linked video opens only the current step guidance and can be dismissed')
  await p.goto(root+'/?voice=live');await click('sample');await start()
  const response=await turn('to cook for four people',{intent:'advice'},'Double everything.')
  assert.equal(await p.inputValue('#target'),'4');assert.equal((await state()).n,2);assert.equal(response.heard,0)
  await click('applyPortions');assert.equal((await state()).n,4)
  check(true,'A spoken request for four opens a draft, suppresses premature doubling and waits for confirmation')
  // Non-English commands use the same tool as the phone. No real microphone.
  const snap=await state()
  await turn('प्याज की फोटो दिखाओ',{intent:'show_photo',ingredient:'onion'},'Okay')
  assert.match(await p.innerText('#largeFood'),/onion/i)
  assert.ok(await p.locator('#largeFood img').evaluate(x=>x.clientWidth>200))
  await turn('ಚಿತ್ರ ಮುಚ್ಚಿ',{intent:'close_photo'},'Okay')
  assert.equal(await p.locator('dialog[open]').count(),0)
  await turn('Show me a picture of garlic',null,'I cannot do that')
  assert.match(await p.innerText('#largeFood'),/garlic/i)
  await click('close')
  await click('zoom:3')
  assert.equal(await p.locator('#largeFood .foodPlate').getAttribute('data-cell'),'3')
  await click('close')
  assert.deepEqual(await state(),snap)
  await click('start');await click('zoom:1');await click('close')
  await click('cookMenu');await click('home')
  const held=await state()
  check(true,'Photo by multilingual intent, fallback and touch in prep and cook leave quantities unchanged')
  const source='https://www.indianhealthyrecipes.com/paneer-butter-masala-restaurant-style/'
  const recipe={title:'Paneer butter masala',sourceUrl:source,recipeYield:'4 servings',
   timings:{prepSeconds:600,cookSeconds:900},ingredients:[{text:'1 onion'},{text:'2 cups paneer'}],
   media:[{kind:'image',url:source+'main.jpg'},{kind:'video',url:'https://www.youtube.com/watch?v=m5Kn9WmOCrw'}],
   steps:[{text:'Dice the onion.',tip:'Cut evenly.',media:[{kind:'image',url:source+'first.jpg'}]},{text:'Fold in paneer.'}]}
  await p.route(source+'**',route=>route.fulfill({path:'ingredients/onion-food.webp',contentType:'image/webp'}))
  await p.route(root+'/api/discover',route=>route.fulfill({json:{results:[{title:recipe.title,url:source,origin:'Publisher search'}],responded:2}}))
  await p.route(root+'/api/import',route=>route.fulfill({json:{kind:'recipe',recipe}}))
  await start()
  await turn('पनीर बटर मसाला की रेसिपी ढूंढो',{intent:'find_recipe',dish:'Paneer butter masala'},'Searching')
  await p.locator('#searchResults button').click()
  await p.waitForSelector('#chooseDish')
  assert.match(await p.innerText('#searchPreview'),/Replace previous cook/)
  assert.equal(await p.locator('#searchPreview .sourcePhoto').count(),2)
  assert.match(await p.innerText('#searchPreview'),/Prep 10 min · Cook 15 min/)
  assert.match(await p.innerText('#searchPreview'),/Tip · Cut evenly/)
  assert.deepEqual(await state(),held)
  await click('close');assert.deepEqual(await state(),held)
  await click('findDish')
  await p.fill('#dishSearch input','paneer butter masala')
  await p.keyboard.press('Enter')
  await p.locator('#searchResults button').click()
  await p.click('#chooseDish')
  assert.equal((await state()).recipe.title,recipe.title)
  assert.equal((await state()).n,4)
  await click('original')
  assert.match(await p.innerText('dialog'),/Watch on YouTube/)
  await click('close');await click('start')
  assert.equal(await p.locator('.step .sourcePhoto').getAttribute('src'),source+'first.jpg')
  await click('next')
  assert.equal(await p.locator('.step .sourcePhoto').count(),0)
  check(true,'Search, review, cancel, explicit replacement, source yield, timings, tips, video and step photo isolation')
  await click('cookMenu');await click('home')
  await click('type');await p.fill('#cmd','Find a recipe for paneer butter masala');await p.keyboard.press('Enter')
  await p.waitForSelector('#dishSearch')
  for(const width of [320,390,768,1280]){
    await p.setViewportSize({width,height:800})
    assert.ok(await p.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  }
  await p.route(root+'/api/import',route=>route.fulfill({status:422,json:{}}))
  await p.locator('#searchResults button').click();await p.waitForSelector('#resultsBack')
  assert.equal((await state()).recipe.title,recipe.title)
  check(true,'Search by typing, four viewport widths, failed import preserves the previous cook')
  await click('close')
  const beforeQuery=await state()
  let received=''
  await p.route(root+'/api/discover',route=>{
   received=route.request().postDataJSON().dish
   return route.fulfill({json:{matched:'tteokbokki',responded:3,results:[
    {title:'Tteokbokki',url:'https://mykoreankitchen.com/tteokbokki-spicy-rice-cakes/',origin:'Selected link'},
    {title:'Tteokbokki',url:'https://www.koreanbapsang.com/tteokbokki-spicy-stir-fried-rice-cakes/',origin:'Selected link'}
   ]}})
  })
  await p.fill('#cmd','Find tteokboki recipe');await p.keyboard.press('Enter')
  await p.waitForSelector('#searchResults strong')
  assert.equal(received,'tteokboki')
  assert.equal(await p.innerText('#searchResults strong'),'tteokbokki')
  await p.locator('#searchResults button').first().click()
  await p.waitForSelector('#resultsBack')
  assert.match(await p.innerText('#searchResults'),/Try koreanbapsang.com/)
  assert.deepEqual(await state(),beforeQuery)
  check(true,'Replayed exact typed request, showed corrected spelling and another publisher after import failure')
  await click('close')
  let mode28=''
  await p.route(root+'/api/web-recipes',route=>{
   mode28=route.request().postDataJSON().mode
   return route.fulfill({json:mode28==='google'?{ground:{answer:'Publisher result',links:[{url:'https://example.net/book',title:'Book'}],widget:'<div><a href="https://www.google.com/search?q=laksa">Try laksa</a></div>'}}:{web:true,results:[{title:recipe.title,url:source,recipe,origin:'Web'}]}})
  })
  await p.fill('#cmd','Search the web for vegan laksa recipe');await p.keyboard.press('Enter')
  await p.waitForSelector('.groundAnswer');assert.equal(mode28,'google')
  assert.equal(await p.inputValue('#dishSearch input'),'vegan laksa')
  await p.click('#blogs28');await p.click('#searchResults button')
  await p.waitForSelector('#chooseDish');assert.equal(mode28,'sites')
  await click('findAgain');await p.waitForSelector('#searchResults button')
  await p.click('#world28 summary')
  assert.equal(await p.locator('#world28 button').count(),37)
  await p.getByRole('button',{name:'Vietnamese',exact:true}).click()
  await p.waitForSelector('#searchResults strong')
  assert.equal(received,'Vietnamese');assert.deepEqual(await state(),beforeQuery)
  check(true,'Browse, explicit web intent, dedicated Google results, independent recipe preview, and back preserve current cook')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
