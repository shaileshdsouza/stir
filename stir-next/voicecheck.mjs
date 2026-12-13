import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises'
const b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try {
const p=await b.newPage({viewport:{width:1366,height:816}})
p.on('pageerror',e=>console.log("Error",e.message))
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
const step=async()=>console.log(await p.innerText('.currentStage'),await p.innerText('.step p'))
const check=(value,msg)=>{if(!value)throw Error(msg);console.log('PASS',msg)}
let errors=[]
p.on('pageerror',e=>errors.push(e.message))
await visit()
await p.evaluate(async()=>{
 const {LiveVoice}=await import('./live.mjs')
 window.calls=[];window.played=[];
 LiveVoice.prototype.start=function(){this.active=this.ready=true;this.phase='listening';this.socket={readyState:1,bufferedAmount:0,send:s=>window.calls.push(JSON.parse(s))};window.sim=this;this.onReady()}
 LiveVoice.prototype.play=function(encoded,hz){window.played.push(encoded);return true}
})
await click('mic')
const turn=async(input,action,response,cancel=false)=>p.evaluate(async({input,action,response,cancel})=>{
 const sim=window.sim
 const send=data=>sim.message({data:JSON.stringify(data)})
 window.played=[];window.calls=[]
 send({voiceActivity:{type:'SPEECH_START'}})
 send({serverContent:{inputTranscription:{text:input}}})
 if(action)send({toolCall:{functionCalls:[{name:'kitchen_command',id:crypto.randomUUID(),args:{command:input,...action}}]}})
 send({serverContent:{outputTranscription:{text:response},modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}}})
 const early=window.played.length;
 send({serverContent:cancel?{interrupted:true}:{turnComplete:true}})
 await Promise.resolve()
 return {early,heard:window.played.length,text:document.querySelector('#reply').textContent,actions:window.calls.map(c=>c.realtimeInput?.text?.slice(-108)||'tool')}
},{input,action,response,cancel})
const doTurn=async (...args)=>{let r=await turn(...args);console.log(args[0],r);return r}
await doTurn("what can we cook today?",{intent:'local'},'Try Shakshuka?');
await doTurn('Ya',{intent:'local'},'Check your ingredients.');
check((await saved()).phase==='prep','Paired Ya opens prep')
await doTurn("I don't have olive oil",{intent:'missing',ingredient:'Olive oil',alternatives:[{name:'butter',amount:'1 tbsp'}]},'Do you want to use butter?')
await doTurn("Use sunflower oil",{intent:'accept',choice:'sunflower oil'},'Using sunflower oil.')
await doTurn("I don't have parsley",{intent:'missing',ingredient:'Parsley',alternatives:[{name:'basil',amount:'1 handful'}]},'Do you want basil?')
await doTurn("Use coriander instead of parsley",{intent:'local'},'Using coriander.')
const savedSwaps=(await saved()).swaps;
check(savedSwaps[0]==='sunflower oil'&&savedSwaps[7]==='coriander leaves','Confirmed unlisted choices applied from voice tool events')
await doTurn('start cooking',{intent:'start'},'Chop the coriander leaves.')
await doTurn('next step',{intent:'next'},'Soften the onion in sunflower oil.')
let time=await doTurn('Start a timer for five minutes',{intent:'advice'},'I have started your five-minute timer.')
check((await saved()).timers.length===1&&time.heard===1&&!time.early,'Valid timer request and verified audio')
await doTurn('clear timer',{intent:'local'},'Timer cleared.')
check((await saved()).timers.length===0,'Voice timer cleared')
let ans=await doTurn('next step',null,'Add the tomatoes.')
check((await saved()).index===2&&ans.heard===1,'Recovered a final transcript without tool call')
await doTurn('next step',{intent:'next'},'Add eggs.')
check((await saved()).index===3,'Correct step before renewal')
await p.evaluate(()=>window.sim.diagnostics('renewed',{interrupted:false}))
check((await saved()).index===3&&(await saved()).swaps[7]==='coriander leaves','Simulated session renewal preserves position and ingredients')
let fail=await doTurn('how is it going?',{intent:'advice'},'Your Shakshuka is ready!')
check(fail.early===0&&fail.heard===0&&fail.text.includes('Step 4')&&fail.actions.at(-1).includes('Step 4'),'Premature ready claim suppressed and corrected on the same connection')
await p.evaluate(()=>window.sim.message({data:JSON.stringify({serverContent:{turnComplete:true}})}))
let falseTimer=await doTurn('how is it going?',{intent:'advice'},'I have set a timer.')
check(!falseTimer.heard&&falseTimer.text==='No timer is running. Say how long to set it for.','False timer suppressed')
await p.evaluate(()=>window.sim.message({data:JSON.stringify({serverContent:{turnComplete:true}})}))
let interrupted=await doTurn('what now?',null,'Check the pan.',true)
check(!interrupted.heard,'Interrupted playback dropped')
await doTurn('next step',{intent:'next'},'Finish with coriander.')
check((await saved()).index===4,'Next step after interruption')
check(!(await saved()).pan?.eggsFirm,'Explicit navigation does not confirm egg readiness')
check(errors.length===0,'No uncaught errors')
}finally{await b.close()}
