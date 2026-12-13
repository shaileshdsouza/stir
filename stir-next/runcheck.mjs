import assert from 'node:assert/strict'
import {line} from './plan.mjs'
import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises'
const b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try {
const p=await b.newPage({viewport:{width:1366,height:816}})
const errors=[];p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(3500)
await p.route('**/*',async r=>{
 const url=new URL(r.request().url())
 if(url.origin!=='https://stir-check.test')return r.abort();
 if(url.pathname==='/api/diagnostics')return r.fulfill({status:204})
 const file=url.pathname==='/'?'guide.html':url.pathname.slice(1);
 try{await r.fulfill({body:await readFile(file),contentType:file.endsWith('.mjs')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('webp')?'image/webp':'text/html'})}catch{console.log('missing resource',file);await r.fulfill({status:404})}
})
const visit=()=>p.goto('https://stir-check.test/?voice=live',{waitUntil:'domcontentloaded'});
const el=a=>p.locator('[data-a="'+a+'"]:visible').first(),click=a=>el(a).click(),say=async q=>{if(!await p.locator('#cmd').isVisible())await click('type');await p.fill('#cmd',q);await p.press('#cmd','Enter');console.log(q,await p.innerText('#reply'))};
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('stir.guide.v1')));
const hideType=async()=>{if(await p.isVisible('#cmd'))await click('type')}
const step=async()=>console.log(await p.innerText('.currentStage'),await p.innerText('.step p'))
await visit()
await say('what can we cook today?');await say('Ya');assert.equal(await p.locator('.prep').count(),0,'An ambiguous yes cannot pick a dish');await say('try Shakshuka');assert.equal(await p.locator('.prep').count(),1,'Explicit choice opens the sample');await say('Yes');
await say("I don't have olive oil");await say("use sunflower oil instead of olive oil");await say("I don't have parsley");await say("use coriander instead of parsley");console.log('swaps',(await saved()).swaps);
await hideType();await click('start');await step();await click('next');await step();
await say('Start a five minute timer');const first=(await saved()).timers[0];console.log('countdown', await p.innerText('#clocks'));
await p.reload({waitUntil:'domcontentloaded'}); await click('resume');assert.equal((await saved()).timers[0].end,first.end,'Timer survives reload');await step()
await click('done:1')
await click('watch');console.log('VIDEO',await p.locator('iframe').getAttribute('src'),await p.innerText('dialog article'));await click('close')
for(const width of [1366,390]){await p.setViewportSize({width,height:844});console.log(width,await p.evaluate(()=>({width:document.documentElement.scrollWidth,foodWidths:[...document.querySelectorAll('.stepFoods .item img, .stepFoods .item .dot')].map(n=>n.getBoundingClientRect().width),label:document.querySelector('.currentStage').textContent})))}
await p.setViewportSize({width:1366,height:816})
await say('Start a two second timer');await p.locator('.expired').waitFor({timeout:4000});await say('start a five minute timer');console.log('after expiry',await p.innerText('#clocks'));await click('done:1');await hideType()
await click('next');await step();await click('next');await step();await say('finish cooking');assert.equal((await saved()).phase,'cook','Cannot finish early');await hideType();await click('next');await step();await click('watch');console.log('GARNISH VIDEO',await p.locator('iframe').getAttribute('src'));await click('close');
await click('finish');await p.fill('#note','Test note');await click('save');await click('book');await click('reopen:0');assert.equal((await saved()).note,'Test note');assert.match(line(await saved(),0),/sunflower oil/);assert.match(line(await saved(),7),/coriander/);
await click('start');await click('next');
await p.evaluate(async()=>{
 const {LiveVoice}=await import('./live.mjs')
 window.calls=[];window.chimes=[];
 const start=OscillatorNode.prototype.start
 OscillatorNode.prototype.start=function(...args){window.chimes.push(this.frequency.value);return start.apply(this,args)}
 LiveVoice.prototype.start=function(){this.active=this.ready=true;this.phase='listening';this.socket={readyState:1,bufferedAmount:0,send:s=>window.calls.push(JSON.parse(s))};window.sim=this;this.onReady()}
})
await click('mic')
for(const busy of [false,true]){
 await p.evaluate(busy=>{window.sim.turnBusy=busy;window.sim.phase=busy?'processing':'listening';window.sim.appNarration=false;window.calls.length=0;window.chimes.length=0},busy);
 await click('cookMenu');await click('custom');await p.fill('#mins','0');await p.fill('#secs','1');await click('set')
 await p.evaluate(busy=>{window.sim.turnBusy=busy;window.sim.phase=busy?'processing':'listening';window.sim.appNarration=false;window.calls.length=0},busy)
 await p.locator('.expired').waitFor({timeout:3300})
 console.log('mocked connected, busy =',busy,await p.evaluate(()=>({sent:window.calls.map(a=>a.realtimeInput?.text.slice(-86)),tones:window.chimes,reply:document.querySelector('#reply').textContent})));
 const observed=await p.evaluate(()=>({sent:window.calls.map(a=>a.realtimeInput?.text||''),tones:window.chimes,reply:document.querySelector('#reply').textContent}))
 if(observed.tones.join()!=='540,740'||!observed.reply.includes('timer ended')||observed.sent.length!==(busy?0:1)||(!busy&&!observed.sent[0].includes('timer ended')))throw Error('Unexpected timer alert. Busy = '+busy)
 await click('done:1')
}
assert.deepEqual(errors,[])
console.log('PASS Cook, save, reload, timer chimes and voice-busy expiry')
}finally{await b.close()}
