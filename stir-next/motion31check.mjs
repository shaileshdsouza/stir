// Real layouts, event handlers, canvas-free motion and synthetic audio, all local.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root='https://stir-check.test'
const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()})
try{
 const p=await browser.newPage({viewport:{width:412,height:820},serviceWorkers:'block',reducedMotion:'no-preference'})
 const faults=[]
 p.on('pageerror',e=>faults.push(e.message));p.setDefaultTimeout(4500)
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==root)return r.abort()
  if(url.pathname==='/api/diagnostics')return r.fulfill({status:204})
  const file=url.pathname==='/'?'guide.html':url.pathname.slice(1)
  if(!/^(?:ingredients\/)?[a-z0-9.-]+$/i.test(file))return r.abort()
  const mime={mjs:'application/javascript',js:'application/javascript',css:'text/css',webp:'image/webp',html:'text/html'}
  try{return await r.fulfill({body:await readFile(file),contentType:mime[file.split('.').pop()]||'application/octet-stream'})}
  catch{return r.fulfill({status:404})}
 })
 const button=k=>p.locator('[data-a="'+k+'"]:visible').first()
 const click=k=>button(k).click()
 const phase=()=>p.getAttribute('body','data-voice')
 await p.goto(root+'/?voice=live')
 for(const mode of ['dark','light']){
  if(await p.getAttribute('html','data-theme')!==mode)await click('theme')
  await button('sample').hover()
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.hero'),'::after').transform!=='none')
  assert.equal(await button('sample').evaluate(el=>getComputedStyle(el).filter),'none')
  await p.mouse.move(1,1)
  await p.keyboard.press('Tab')
  assert.ok(await p.evaluate(()=>document.activeElement.matches(':focus-visible')&&parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2))
 }
 console.log('PASS Recipe hover preserves the text and keyboard focus in both themes')
 await click('sample')
 await button('check:0').hover()
 assert.equal(await button('check:0').getAttribute('aria-pressed'),'false')
 assert.equal(await button('check:0').locator('svg').evaluate(el=>getComputedStyle(el).opacity),'0')
 await click('check:0')
 assert.equal(await button('check:0').getAttribute('aria-pressed'),'true')
 await click('start')
 await click('next')
 assert.equal(await p.locator('.stepTrace').evaluate(el=>el.style.transform),'scaleX(0.4)')
 await click('back')
 assert.equal(await p.locator('.stepTrace').evaluate(el=>el.style.transform),'scaleX(0.2)')
 console.log('PASS A hover cannot check an ingredient. Progress follows back and forward.')
 await p.evaluate(async()=>{
  const {LiveVoice}=await import('./live.mjs')
  window.AudioWorkletNode=class{port={};connect(){return this}disconnect(){}}
  window.WebSocket=class{static OPEN=1;constructor(){throw Error('Test has no network')}}
  LiveVoice.prototype.start=function(){
   window.sim=this;this.active=this.ready=true;this.phase='listening'
   this.socket={readyState:1,bufferedAmount:0,send(){},close(){}}
   const connect=()=>{}
   this.stream={getTracks:()=>[{stop(){}}]}
   this.context={sampleRate:16000,currentTime:0,state:'running',destination:{},
    createMediaStreamSource:()=>({connect}),createGain:()=>({gain:{},connect}),
    createBuffer:(n,size,hz)=>{const data=new Float32Array(size);return {duration:size/hz,sampleRate:hz,getChannelData:()=>data}},
    createBufferSource:()=>({context:this.context,connect,start(){},stop(){},disconnect(){}})}
   this.capture();this.onReady()
  }
 })
 await click('mic');assert.equal(await phase(),'listening')
 await p.evaluate(()=>{
  sim.worklet.port.onmessage({data:new Float32Array(2048).fill(.15)})
  sim.worklet.port.onmessage({data:new Float32Array(2048).fill(.22)})
 })
 assert.equal(await phase(),'hearing')
 assert.equal(await p.locator('#mic.audioLevel .voiceWave path').count(),6)
 await p.evaluate(()=>{clearTimeout(sim.speechPause);sim.feedback('processing')})
 assert.equal(await phase(),'processing')
 await p.evaluate(()=>{
  if(!sim.play(btoa('xy'.repeat(4096)),16000))throw Error('Expected simulated audio')
  sim.context.currentTime=.08
 })
 await p.waitForSelector('#mic.audioLevel')
 assert.equal(await phase(),'speaking')
 await p.evaluate(()=>[...sim.sources][0].onended())
 assert.equal(await phase(),'listening')
 await click('pauseVoice');assert.equal(await phase(),'quiet')
 await click('resume-coaching');assert.equal(await phase(),'listening')
 await click('mic');assert.equal(await phase(),'off')
 console.log('PASS Live input level, thinking, scheduled reply level, quiet, resume and mute')
 await p.emulateMedia({reducedMotion:'reduce'})
 await click('next');await click('timer')
 await p.waitForTimeout(100)
 assert.equal(await p.evaluate(()=>document.getAnimations().length),0)
 assert.equal(await p.locator('.clock strong').count(),1)
 assert.equal(await p.locator('.timeTrace').evaluate(el=>el.style.transform.startsWith('scaleX(')),true)
 await click('mic')
 assert.equal(await phase(),'listening')
 assert.equal(await p.evaluate(()=>document.getAnimations().length),0)
 await click('mic')
 assert.deepEqual(faults,[])
 console.log('PASS Reduced motion retains the active step, timer and voice status without animation')
}finally{await browser.close()}
