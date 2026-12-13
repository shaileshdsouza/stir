// Offline protocol replays for the Stir phone client. No browser mic or Gemini.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {line} from './plan.mjs'

const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()})
try {
  const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const root='https://stir-check.test'
  await p.route('**/*', async route=>{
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
  await click('sample')
  async function resize(action) {
    const before=(await state()).n
    await click(action)
    assert.equal((await state()).n,before,'Servings must wait for approval')
    await click('applyPortions')
    const count=before+(action==='plus'?1:-1)
    assert.equal((await state()).n,count)
    assert.equal(Number(await p.innerText('#portions')),count)
  }
  await resize('plus');await resize('plus')
  const forFour=await state()
  check(forFour.n===4&&line(forFour,0)==='1 tbsp olive oil'&&line(forFour,8)==='¼ tsp salt'&&line(forFour,6)==='8 eggs',
    'Scaling for four in one skillet preserves oil per pan and a starting amount of salt while adjusting eggs')
  await p.reload()
  await click('resume')
  check((await state()).n===4 && line(await state(),8)==='¼ tsp salt','Reviewed portion amounts survive reload')
  await resize('minus');await resize('minus')
  check(line(await state(),6)==='4 eggs'&&line(await state(),0)==='1 tbsp olive oil','Returning to two restores base quantities')
  await start()
  const pcm=await injectPCM()
  check(pcm?.mimeType==='audio/pcm;rate=16000'&&Buffer.from(pcm.data,'base64').length===8,'Four synthetic samples become PCM audio frames, not input text')
  const misheard=await turn('What vegetable are',{intent:'advice',command:'What’s vegetable oil?'},'Did you mean vegetable oil?')
  check(misheard.transcript.includes('What vegetable are')&&misheard.heard===1&&!misheard.early&&line(await state(),0).includes('olive oil'),'Provider transcript shown verbatim, clarification playable after turn completion')
  await p.locator('#heard').click()
  assert.equal(await p.inputValue('#cmd'),'What vegetable are','Correction must start from the exact provider transcript')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'cmd','Correction should focus the editable text')
  await p.fill('#cmd','What’s vegetable oil?')
  assert.equal(line(await state(),0),'1 tbsp olive oil','Editing a question cannot apply a substitution')
  await p.fill('#cmd','')
  await click('type')
  const unpaired=await turn(null,{intent:'advice',command:'What’s vegetable oil?'},'It is oil made from plants.')
  check(/Read-only/.test(unpaired.result)&&unpaired.heard===1&&line(await state(),0).includes('olive oil'),'Unpaired advice has read-only access')
  const canola={ingredient:'olive oil',choice:'canola oil'}
  const question=await turn('Can I use canola oil?',{intent:'advice',...canola},'Yes, you can use canola oil.')
  check(line(await state(),0).includes('olive oil')&&question.heard===1,'Canola question leaves recipe unchanged')
  const approve=await turn('Okay, use that',{intent:'accept',...canola},'Using canola oil.')
  check(line(await state(),0)==='1 tbsp canola oil','Explicit approval applies the discussed choice')
  const correction=await turn('Use butter, no, I meant sunflower oil',{intent:'accept',ingredient:'olive oil',choice:'sunflower oil'},'Using sunflower oil.')
  check(line(await state(),0)==='1 tbsp sunflower oil','Self-correction takes the final choice')
  const rice={ingredient:'olive oil',choice:'rice bran oil',alternatives:[{name:'rice bran oil',amount:'1 tbsp'}]}
  await turn('Can I use rice bran oil?',{intent:'advice',...rice},'You can use a tablespoon of rice bran oil.')
  const measured=await turn('Okay, use that',{intent:'accept',...rice},'Confirm one tablespoon of rice bran oil?')
  check(line(await state(),0)==='1 tbsp sunflower oil'&&/Confirm 1 tbsp rice bran oil/.test(measured.result),'An unfamiliar measured candidate needs confirmation')
  await turn('Yes',{intent:'accept',...rice},'Using a tablespoon of rice bran oil.')
  check(line(await state(),0)==='1 tbsp rice bran oil','Confirmation applies the measured candidate')
  await turn('Start cooking',{intent:'start'},'Get everything ready.')
  await turn('Next step',{intent:'next'},'Soften the onion.')
  await turn('Start a five minute timer',{intent:'timer',seconds:300},'I started a five minute timer.')
  const deadline=(await state()).timers[0].end
  const unsure=await turn('Give me a minute',{intent:'timer',seconds:60},'Should I pause coaching or add time to a timer? No timer changed.')
  check((await state()).timers[0].end===deadline&&/pause coaching or add time/.test(unsure.result),'Ambiguous timing request asks for clarification and leaves the timer alone')
  await turn('Pause coaching',{intent:'quiet'},null)
  await turn('Resume coaching',{intent:'resume_voice'},'Resumed.')
  check(!await p.isVisible('#resumeVoice')&&(await state()).timers[0].end===deadline,'A completely silent pause resumes on the first request')
  const quiet=await turn('Pause coaching',{intent:'quiet'},'I am pausing.')
  const stray=await turn('Next step',{intent:'next'},'Add tomatoes.')
  check(quiet.active&&!quiet.heard&&!stray.heard&&(await state()).index===1&&await p.isVisible('#resumeVoice'),'Paused coaching suppresses output and ignores background navigation')
  const quietPCM=await injectPCM()
  check(quietPCM?.mimeType==='audio/pcm;rate=16000'&&(await state()).timers[0].end===deadline,'Quiet mode continues sending audio to the mock socket and keeps the timer')
  await turn('Resume coaching',{intent:'resume_voice'},'Soften the onion.')
  check(!await p.isVisible('#resumeVoice')&&(await state()).index===1,'Voice resume returns to the same step')
  await turn('Pause coaching',null,'I am pausing.')
  await click('resume-coaching')
  check(!await p.isVisible('#resumeVoice')&&(await state()).timers[0].end===deadline,'Touch resume preserves timer after a tool-free pause')
  await turn('Pause coaching',{intent:'quiet'},'I am pausing.')
  await click('done:1')
  await p.evaluate(()=>{
    window.chimes=[];window.calls=[]
    const oscillator=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){window.chimes.push(this.frequency.value);return oscillator.apply(this,args)}
  })
  await click('cookMenu');await click('custom');await p.fill('#mins','0');await p.fill('#secs','1');await click('set')
  await p.locator('.expired').waitFor()
  const alert=await p.evaluate(()=>({sounds:window.chimes,requests:window.calls.filter(c=>c.realtimeInput?.text)}))
  check(alert.sounds.join()==='540,740'&&!alert.requests.length&&await p.isVisible('#resumeVoice'),'Quiet timer expiration requests two local tones with no spoken narration')
  await click('done:1')
  await click('mic')
  check(!await injectPCM()&&await p.evaluate(()=>window.stops===1&&!window.sim.active)&&await p.getAttribute('#mic','aria-pressed')==='false','Mute closes the mock track and stops sending audio')
  await p.clock.install()
  await start()
  await turn('How soft?',{intent:'advice'},null,false)
  const activeMic=async()=>await p.getAttribute('#mic','aria-pressed')==='true'&&await p.evaluate(()=>window.sim.active&&window.stops===0)
  await p.clock.fastForward(5100)
  check(!await p.isVisible('#recovery')&&await activeMic(),'A tool can still finish after five seconds')
  await p.clock.fastForward(3000)
  check(await p.isVisible('#recovery')&&await activeMic(),'Eight-second tool gap presents recovery and preserves mic')
  await p.clock.fastForward(2000)
  check(await activeMic(),'Ten-second delay does not close capture')
  await p.clock.fastForward(10100)
  check(await activeMic(),'Twenty-second delay keeps microphone active')
  const answer={outputTranscription:{text:'Until translucent.'},modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}}
  const frame=data=>p.evaluate(serverContent=>window.sendFrame({serverContent}),data)
  await frame(answer);await frame({turnComplete:true})
  check(await p.evaluate(()=>window.played.length===0),'Timed out answer cannot play over a new turn')
  await turn('How soft should the onion be?',{intent:'advice'},null,false)
  await p.clock.fastForward(4000)
  await frame(answer)
  await p.clock.fastForward(2000)
  check(await p.evaluate(()=>window.played.length===1&&!document.querySelector('#recovery').offsetHeight),
    'A short reviewed explanation plays before generation completion')
  await frame({generationComplete:true})
  check(await p.evaluate(()=>window.played.length===1),'Generation completion does not repeat reviewed advice')
  await frame({turnComplete:true})
  check(await p.evaluate(()=>window.played.length===1),'Final turn event never doubles playback')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
