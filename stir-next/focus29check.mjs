// Offline protocol replays for the Stir phone client. No browser mic or Gemini.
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
  const shot=async key=>{if(process.env.STIR_TEST_SHOTS)await p.screenshot({path:process.env.STIR_TEST_SHOTS+'/'+key+'.png'})}
  await click('theme')
  await p.reload()
  await p.waitForSelector('[data-a=theme]')
  check(await p.locator('html').getAttribute('data-theme')==='light','Appearance survives a reload')
  await click('sample')
  await click('stockName:0')
  check((await p.innerText('dialog')).includes('olive oil'),'Tap ingredient name for actions')
  await click('close')
  await click('theme')
  await click('type')
  const ask=async t=>{await p.fill('#cmd',t);await p.press('#cmd','Enter')}
  await ask('How many eggs do I need?')
  await shot('eggs')
  check(/egg/.test(await p.innerText('.inFocus')),'Question highlights matching ingredient')
  await click('type')
  await click('start')
  check(!await p.isVisible('header')&&!await p.isVisible('[data-a=back]'),'Single cooking header without first-step back')
  await click('next')
  check(await p.isVisible('[data-a=back]')&&!await p.isVisible('[data-a=repeat]'),'Back returns for later steps and repeat stays in the menu')
  await click('cookMenu')
  for(const a of ['custom','theme','size','settings','home','endCook','repeat'])check(await p.isVisible('dialog [data-a='+a+']'),a+' accessible in recipe menu')
  await click('close')
  await click('seeList')
  check(await p.isVisible('aside details[open]'),'Ingredients opens the full list')
  await click('returnStep')
  check(!await p.isVisible('aside details[open]')&&!await p.isVisible('[data-a=returnStep]'),'Return to step collapses the full checklist')
  await p.locator('.progressChoices summary').click()
  check(await p.isVisible('[data-a=report]'),'Progress options still open on demand')
  await p.locator('.progressChoices summary').click()
  await start()
  const result=await turn('How much olive oil do I need?',null,'One tablespoon.',false)
  await p.evaluate(()=>sendFrame({serverContent:{generationComplete:true}}))
  check(await p.evaluate(()=>played.length===1),'Completed advice can play before turn end with no tool')
  await p.evaluate(()=>sendFrame({serverContent:{turnComplete:true}}))
  check(await p.evaluate(()=>played.length===1),'Advice plays once')
  await shot('voice')
  check((await p.innerText('#context29')).includes('olive oil'),'Speech shows the ingredient on the current step')
  await click('dismissItem')
  check(!await p.isVisible('#context29 .item'),'Ingredient can be dismissed')
  await click('mic');await click('timer')
  const deadline=(await state()).timers[0].end
  await click('next')
  check(!await p.isVisible('[data-a=next]')&&await p.isVisible('#timerDecision'),'Decision replaces navigation')
  await click('earlyNo')
  check(await p.isVisible('[data-a=next]')&&(await state()).timers[0].end===deadline,'Keep cooking restores navigation and keeps exact deadline')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
