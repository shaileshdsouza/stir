// Offline, end-to-end replays for cooking questions through the primary Type field.
// The simulated model replies test transport and rendering only.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {line} from './plan.mjs'

const questions=[
 ['What’s vegetable oil?', 'Vegetable oil is oil made from plants.'],
 ['How much oil is too much?', 'Use a light coating.'],
 ['How much oil should I use if my pan is larger?', 'Start with enough for a thin coat.'],
 ['How many onions can I skip?', 'Keep some for sweetness.'],
 ['Is two tablespoons of oil too much?', 'Start with 1 tbsp to coat the pan.'],
 ['Can I use rice bran oil?', 'Yes, use 1 tbsp of rice bran oil.'],
 ['Can I use canola oil?', 'Yes, use 1 tbsp of canola oil.']
]
const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()})
try{
  const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  const root='https://stir-check.test',errors=[]
  let tokens=0
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==root)return route.abort()
    if(url.pathname==='/api/diagnostics')return route.fulfill({status:204})
    if(url.pathname==='/api/token'){
      tokens++; const auth=route.request().postDataJSON();assert.equal(auth.guide,true);assert.equal(auth.direct,true);assert.equal(route.request().headers()['x-stir-client'],'32')
      return route.fulfill({json:{profile:'free',model:'mock',token:'offline-only',sessionExpiresAt:Date.now()+150000}})
    }
    const file=url.pathname==='/'?'guide.html':url.pathname.slice(1)
    if(!/^(?:ingredients\/)?[a-z0-9.-]+$/i.test(file))return route.abort()
    const mime={mjs:'application/javascript',js:'application/javascript',css:'text/css',webp:'image/webp',html:'text/html'}
    try {await route.fulfill({body:await readFile(file),contentType:mime[file.split('.').pop()]||'application/octet-stream'})}
    catch{await route.fulfill({status:404})}
  })
  await p.addInitScript(()=>{
    if(window!==window.top)return;
    localStorage.clear()
    window.calls=[]
    window.WebSocket=class {
      static OPEN=1
      readyState=1
      bufferedAmount=0
      constructor(){
        window.mock=this
        queueMicrotask(()=>this.onopen?.())
      }
      receive(body){this.onmessage?.({data:JSON.stringify(body)})}
      send(message){
        const body=JSON.parse(message)
        calls.push(body)
        if(body.setup)queueMicrotask(()=>this.receive({setupComplete:{}}))
      }
      close(){this.readyState=3}
    }
  })
  p.setDefaultTimeout(4500)
  const click=name=>p.locator('[data-a="'+name+'"]:visible').first().click()
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('stir.guide.v1')))
  await p.goto(root+'/?voice=live')
  await click('type')
  await p.fill('#cmd',questions[0][0])
  await p.press('#cmd','Enter')
  await p.waitForFunction(()=>window.calls.some(v=>v.realtimeInput?.text))
  await p.evaluate(response=>mock.receive({serverContent:{outputTranscription:{text:response}}}),questions[0][1])
  assert.equal(await p.innerText('#reply'),questions[0][1])
  assert.doesNotMatch(await p.innerText('#latency'),/waiting/i)
  assert.equal(await p.isVisible('#quiet'),false)
  await p.evaluate(()=>mock.receive({serverContent:{turnComplete:true}}))
  assert.equal(await p.isVisible('#menuChoices'),false)
  assert.equal(await p.innerText('#reply'),questions[0][1])
  await p.fill('#cmd','Recommend a dish for tonight')
  await p.press('#cmd','Enter')
  await p.waitForFunction(()=>window.calls.filter(v=>v.realtimeInput?.text).length===2)
  await p.evaluate(()=>mock.receive({serverContent:{outputTranscription:{text:'How about Shakshuka? Shall we try it?'},turnComplete:true}}))
  assert.equal(await p.isVisible('#menuChoices'),true)
  assert.match(await p.innerText('#menuChoices'),/Try Shakshuka/)
  console.log('PASS Home advice keeps the answer visible without a false wait, playback control or dish picker')
  await p.goto(root+'/?voice=live')
  await click('sample');await click('plus')
  await p.waitForFunction(()=>window.calls.some(v=>v.realtimeInput?.text))
  const tools=await p.evaluate(()=>window.calls.find(v=>v.setup).setup.tools.flatMap(t=>t.functionDeclarations).map(t=>t.name))
  assert.ok(tools.includes('review_portions')&&tools.includes('kitchen_command')&&tools.includes('offer_substitutes'),'Phone setup declares all three tools')
  const prompt=await p.evaluate(()=>JSON.parse(window.calls.find(v=>v.realtimeInput?.text).realtimeInput.text))
  const reviewId=/reviewId ([a-f\d-]{36})/i.exec(prompt.request)?.[1]
  assert.ok(reviewId,'Requested a specific, scoped review')
  assert.match(JSON.stringify(prompt.facts),/Shakshuka/)
  await p.evaluate(reviewId=>{
    const args={reviewId,to:3,rows:[{i:0,amount:'¾ tbsp',reason:'Start with a light coating.'}],notes:['Check your pan size.']}
    mock.receive({toolCall:{functionCalls:[{id:crypto.randomUUID(),name:'review_portions',args}]}})
    mock.receive({serverContent:{turnComplete:true}})
  },reviewId)
  assert.match(await p.innerText('#reviewStatus'),/Gemini reviewed/i)
  assert.match(await p.innerText('#portionRows'),/¾ tbsp olive oil/)
  assert.match(await p.innerText('#portionRows'),/Check your pan size/)
  assert.equal(line(await saved(),0),'1 tbsp olive oil')
  assert.equal((await saved()).n,2)
  await click('applyPortions')
  assert.equal(line(await saved(),0),'¾ tbsp olive oil')
  assert.equal((await saved()).n,3)
  assert.equal((await saved()).portions.reviewed,true)
  await click('undoPortions')
  assert.equal(line(await saved(),0),'1 tbsp olive oil')
  assert.equal((await saved()).n,2)
  console.log('PASS Simulated Gemini review updates the preview first, applies on confirmation and supports undo')
  for(const mic of [false,true])for(const [i,[text,response]] of questions.entries()){
    tokens=0
    await p.goto(root+'/?voice=live')
    await click('sample')
    if(mic){
      await p.evaluate(async()=>{
        const {LiveVoice}=await import('./live.mjs')
        LiveVoice.prototype.start=function(){
          this.active=this.ready=true;this.phase='listening'
          this.socket=new WebSocket()
          this.socket.onmessage=e=>this.message(e)
          this.onReady()
        }
        LiveVoice.prototype.play=()=>true
      })
      await click('mic')
    }
    await click('type')
    await p.fill('#cmd',text)
    await p.press('#cmd','Enter')
    // Forward every question exactly as typed, even when the item is a known swap.
    await p.waitForFunction(()=>window.calls.some(v=>v.realtimeInput?.text))
    const texts=await p.evaluate(()=>window.calls.flatMap(v=>v.realtimeInput?.text?[v.realtimeInput.text]:[]))
    assert.equal(texts.length,1,'A question sends just one request')
    const payload=JSON.parse(texts[0])
    assert.equal(payload.request,text)
    assert.equal(payload.facts.recipe,'Shakshuka')
    assert.match(payload.facts.ingredients[0],text.includes('onion')?/1 medium yellow onion/:/1 tbsp olive oil/)
    assert.equal(tokens,mic?0:1,'Use the existing voice connection when active')
    await p.evaluate(({text,response})=>{
      const args={command:text,intent:'advice'}
      if(text.includes('rice bran'))Object.assign(args,{choice:'rice bran oil',ingredient:'olive oil',alternatives:[{name:'rice bran oil',amount:'1 tbsp'}]})
      mock.receive({toolCall:{functionCalls:[{id:crypto.randomUUID(),name:'kitchen_command',args}]}})
      if(text.includes('rice bran'))mock.receive({serverContent:{turnComplete:true}})
      mock.receive({serverContent:{outputTranscription:{text:response},modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}}})
      mock.receive({serverContent:{turnComplete:true}})
    },{text,response})
    assert.equal(await p.innerText('#reply'),response)
    assert.doesNotMatch(await p.innerText('#reply'),/How many eggs/)
    assert.equal(line(await saved(),0),'1 tbsp olive oil')
    assert.deepEqual((await saved()).missing,[])
    assert.equal((await saved()).phase,'prep')
    console.log('PASS',mic?'Mic active':'Mic off',text,'question and context forwarded')
    if(process.argv.includes('--screenshots'))await p.screenshot({path:'type-'+(mic?'voice':'text')+'-'+(i+1)+'.png'})
  }
  const typeQuestion=async q=>{if(!await p.isVisible('#cmd'))await click('type');await p.fill('#cmd',q);await p.press('#cmd','Enter')};
  await p.evaluate(()=>window.calls=[]);
  await typeQuestion('Why use a heavy pan?');
  await typeQuestion('Is a wider pan better?');
  assert.match(await p.innerText('#followup'),/Up next/);
  assert.equal(await p.evaluate(()=>calls.filter(c=>c.realtimeInput?.text).length),1);
  await p.evaluate(()=>mock.receive({serverContent:{outputTranscription:{text:'It retains heat.'},turnComplete:true}}));
  await p.waitForFunction(()=>calls.filter(c=>c.realtimeInput?.text).length===2);
  assert.match(await p.evaluate(()=>calls.at(-1).realtimeInput.text),/wider pan/);
  await typeQuestion('Can I add a little more?');
  await click('mic');
  assert.match(await p.innerText('#followup'),/cancelled/);
  console.log('PASS Live follow-up waits for turn completion and mute cancels a second queued question');
  await p.goto(root+'/?voice=live');
  await click('paste');
  await p.fill('#title','Rice bowl');
  await p.fill('#ing','1 cup rice\n1 tsp vinegar\n2 tbsp herbs, optional');
  await p.fill('#steps','Cook rice.\nStir in vinegar and herbs.');
  await p.locator('#manual button').click();
  await click('stock:2');await click('omit:2');
  assert.deepEqual((await saved()).omitted,[2]);
  await click('start');await click('seeList');await click('explore:1');await click('manualswap:1');
  await p.fill('#otherName','lime juice');await p.fill('#otherAmount','1 tsp');await click('manualapply:1');
  assert.equal((await saved()).index,0);assert.equal(line(await saved(),1),'1 tsp lime juice');
  assert.equal(await p.locator('[data-a="explore:0"]').count(),0);
  await click('next');assert.match(await p.innerText('.step'),/lime juice/);
  assert.match(await p.innerText('.step'),/optional item skipped/);
  console.log('PASS Optional omission and an unused ingredient swap update a future step without changing the current step');
  await p.goto(root+'/?voice=live');await click('sample');
  await click('start');
  const startState=await saved();
  const mediaCall=async(intent,command,n)=>{
   await p.waitForFunction(n=>calls.filter(c=>c.realtimeInput?.text).length===n,n);
   return p.evaluate(({intent,command})=>{
    const facts=JSON.parse(calls.filter(c=>c.realtimeInput?.text).at(-1).realtimeInput.text).facts;
    mock.receive({toolCall:{functionCalls:[{id:crypto.randomUUID(),name:'kitchen_command',args:{command,intent}}]}});
    mock.receive({serverContent:{outputTranscription:{text:'I cannot show videos.'},turnComplete:true}});
    return facts.video
   },{intent,command})
  }
  await typeQuestion('Zeig mir das Video');
  assert.equal((await mediaCall('show_video','Zeig mir das Video',1)).canShow,true);
  assert.equal(await p.locator('.videoGuide iframe').count(),1);
  await p.getByText('Type a video request').click();
  await p.getByLabel('Video request',{exact:true}).fill('इसे बंद करो');
  await p.getByLabel('Video request',{exact:true}).press('Enter');
  assert.equal((await mediaCall('close_video','इसे बंद करो',2)).open,true);
  assert.equal(await p.locator('dialog[open]').count(),0);
  assert.doesNotMatch(await p.innerText('#reply'),/cannot/);
  assert.deepEqual(await saved(),startState);
  console.log('PASS Typed German open and Hindi close share current viewer state without microphone access');
  await p.goto(root+'/?voice=live');await click('sample');
  let tries=0;
  await p.route('**/api/token',async r=>{
    tries++;if(tries===1)return r.fulfill({status:429,json:{kind:'hosted-busy',retryAfter:2,error:'Capacity busy'}});
    return r.fulfill({json:{profile:'free',model:'mock',token:'mock-only',sessionExpiresAt:Date.now()+60000}});
  });
  await typeQuestion('Why use a heavy pan?');await p.waitForFunction(()=>document.querySelector('#reply').textContent.includes('Preview busy'));
  await p.waitForFunction(()=>document.querySelector('#reply').textContent.includes('Retry your question'));
  assert.equal(tries,1);assert.equal(await p.getAttribute('#mic','aria-pressed'),'false');
  await typeQuestion('Should I use a larger pan?');await p.waitForFunction(()=>calls.some(c=>c.realtimeInput?.text));
  assert.equal(tries,2);
  console.log('PASS Busy countdown clears and a manual retry works without starting the microphone');
  assert.deepEqual(errors,[])
}finally{await browser.close()}
