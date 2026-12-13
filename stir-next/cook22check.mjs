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
  await start()
  await p.clock.install()
  const input=async text=>p.evaluate(t=>{
    const emit=window.frame22=frame=>sim.message({data:JSON.stringify(frame)})
    window.played=[];window.calls=[];
    emit({voiceActivity:{type:'SPEECH_START'}})
    emit({serverContent:{inputTranscription:{text:t}}})
  },text)
  const tool=async (args,name='kitchen_command')=>p.evaluate(({args,name})=>{
    frame22({toolCall:{functionCalls:[{name,id:crypto.randomUUID(),args:{command:'food',...args}}]}})
  },{args,name})
  const frame=async content=>p.evaluate(serverContent=>frame22({serverContent}),content)
  const finish=()=>frame({turnComplete:true})
  const speak=async text=>frame({outputTranscription:{text},modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}})
  const received=()=>p.evaluate(()=>window.played.length)
  await input("I don't think I have olive oil.")
  await tool({intent:'missing',ingredient:'olive oil'})
  await finish()
  const id=(await state()).proposal.id
  await tool({proposalId:id,alternatives:[{name:'sesame oil',amount:'1 tbsp'},{name:'corn oil',amount:'1 tbsp'}]},'offer_substitutes')
  await finish();await finish()
  assert.equal(await p.isVisible('#recovery'),false)
  await speak('You can use corn oil.');await finish()
  check(await received()===1&&!(await p.isVisible('#recovery')),'Chained tool boundaries retain the actual answer instead of triggering an error')
  await input('What is parsley?')
  await tool({intent:'advice'})
  await tool({intent:'local'})
  await finish();await frame({turnComplete:true})
  await speak('It’s an herb.');await finish()
  check(await received()===1&&/an herb/.test(await p.innerText('#reply')),'Repeated lookup can answer one question and executes no duplicate action')
  await turn('I have sunflower oil. Can we use sunflower oil?',{intent:'advice',ingredient:'olive oil',choice:'sunflower oil'},'Yes. Would you like to use sunflower oil?')
  const answer=await turn("Yes, let's use that for the recipe.",{intent:'accept',ingredient:'olive oil',choice:'sunflower oil'},'Do you want to use sunflower oil?')
  check(/sunflower/.test(line(await state(),0))&&!answer.heard&&!/want to use/i.test(answer.text),'An affirmative response resolves the referenced oil without a second confirmation')
  await frame({turnComplete:true})
  await turn('Red onions instead of yellow onions.',{intent:'advice',choice:'red onion',ingredient:'yellow onion'},'Yes, red onions work.')
  const savedOnion=await turn("I'll let you use red onions there.",{intent:'accept',choice:'red onion',ingredient:'yellow onion'},'I updated the recipe to use red onion.')
  check(line(await state(),1)==='1 medium red onion','The red onion is saved, including the amount')
  await frame({turnComplete:true})
  const before=JSON.stringify(await state())
  const denied=await turn('What is ground cumin?',{intent:'ready',ingredient:'ground cumin'},'I have updated your recipe to use cumin seeds.')
  check(JSON.stringify(await state())===before&&denied.heard===0&&!denied.text.includes('use cumin seeds'),'Ingredient questions cannot make edits or announce an unsaved change')
  await frame({turnComplete:true})
  await turn('What can I use instead of parsley?',{intent:'suggest',ingredient:'parsley'},'Try fresh cilantro as a garnish.')
  await turn('What is cilantro called in Hindi?',{intent:'local'},'Dhaniya.')
  await turn("So it's coriander leaf, right?",{intent:'advice'},'Yes, coriander leaves.')
  await turn("I guess we'll use that. And I have the rest of the ingredients.",{intent:'all_ready'},'The ingredients are all set.')
  const prep=await state()
  check(/cilantro|coriander/.test(line(prep,7))&&prep.ready.length===9,'Translation questions preserve the suggestion and confirm the remaining items')
  await p.evaluate(()=>{
   window.sayLog=[]
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
    getVoices:()=>[{lang:'en-IN',localService:true}],cancel(){},speak(u){sayLog.push(u.text);u.onstart?.();u.onend?.()}
   }})
  })
  await input("Great then let's start cooking.")
  await tool({intent:'start'})
  check((await state()).phase==='cook'&&await p.evaluate(()=>sayLog.length===0&&/dice/i.test(document.querySelector('#reply').textContent)),'Step one appears immediately without switching voice')
  await speak('Dice the onion. ');await speak('Mince the garlic and chop the coriander.')
  await frame({generationComplete:true})
  check(await received()===2,'Reviewed step sent to the Gemini player on generation end')
  await p.clock.fastForward(5500);await finish()
  check(!(await p.isVisible('#recovery'))&&await received()===2&&await p.evaluate(()=>sim.active&&sayLog.length===0),'Late turn completion never switches voice or duplicates audio')
  const next=await turn("The onion is diced. What should I do with garlic and parsley?",{intent:'advice'},'Mince the garlic and chop parsley or cilantro.')
  check(!next.heard&&!/parsley/i.test(next.text)&&/cilantro|coriander/i.test(next.text),'Instructions use the confirmed garnish')
  check((await state()).pan?.onionDiced&&/garlic/i.test(next.text),'Progress and the remaining prep question work in the same turn')
  await p.reload();const result=await state()
  check(result.phase==='cook'&&[0,1,7].every(i=>line(result,i)===line(prep,i)),'First step and all three swaps survive reload')
  await click('resume');await start()
  await turn('next step',{intent:'next'},'Soften the onion in butter.')
  await input("The onion is in the butter and now can you set the timer for five minutes?")
  await tool({intent:'timer',seconds:300})
  const first=(await state()).timers[0]
  check(first?.end-first?.start===300000,'One five-minute timer from progress plus an explicit request')
  await speak('The onion timer is running.');await finish()
  await p.clock.fastForward(102000)
  await input('The onions are soft now.')
  await speak('Go to the sauce.');await finish()
  const held=await state(),prompt=await p.innerText('#reply')
  check(held.index===1&&held.timers[0]?.end===first.end&&/3 minutes/.test(prompt)&&/translucent/.test(prompt)&&await received()===0,'Tool-free progress report holds step and deadline until the cook confirms')
  await finish()
  await turn('Keep cooking.',{intent:'cancel'},'Keep cooking. The timer is still running.')
  check((await state()).index===1&&(await state()).timers[0].end===first.end&&!await p.isVisible('#timerDecision'),'Negative response keeps the original clock')
  await turn('next step',{intent:'next'},'Start the sauce.')
  check(await p.isVisible('#timerDecision')&&(await state()).index===1,'Next waits for an early decision too')
  await finish()
  await turn('How much time is left?',{intent:'timer'},'There are about three minutes left.')
  await turn('Yes.',{intent:'next'},'Can you clarify?')
  check(!await p.isVisible('#timerDecision')&&(await state()).index===1&&(await state()).timers[0].end===first.end,'A later yes after a different question cannot stop the timer')
  await input('The onions are soft now.')
  await tool({intent:'next'})
  const checked=await p.innerText('#reply')
  await speak(checked);await frame({generationComplete:true});await finish()
  check(await p.isVisible('#timerDecision')&&(await state()).index===1&&await received()===1,'Reviewed readiness question plays once after a paired turn')
  await input('Yes.')
  await tool({intent:'next'})
  const saved=await state(),instructions=await p.innerText('#reply')
  check(saved.index===2&&!saved.timers.length&&saved.timerHistory.length===1&&saved.pan.onionSoft&&/tomatoes/i.test(instructions)&&/salt/i.test(instructions),'Yes stops the correct timer once and includes tomatoes and salt')
  await finish();await p.clock.fastForward(8500)
  check(await p.isVisible('[data-a=readReply]'),'Silent tool result offers saved narration')
  await click('readReply')
  check(await p.evaluate(()=>sim.appNarration&&calls.at(-1)?.realtimeInput?.text?.includes('tomatoes')),'Hear reply asks for narration of the saved result')
  await speak(instructions);await finish()
  assert.deepEqual(await state(),saved)
  await turn('next step',{intent:'next'},'Make wells for the eggs.')
  await turn('Done. What is next?',{intent:'advice'},'Check both the whites and yolks.')
  check((await state()).index===3&&!(await state()).pan.eggsFirm,'Generic done cannot confirm both whites and yolks')
  const noisy=await turn('The potato white and yolk of firm',{intent:'next'},'Scatter the herbs and serve.')
  check((await state()).index===3&&!noisy.heard&&/whites and yolks/.test(noisy.text),'Ambiguous egg words with a next label still need the readiness check')
  await finish()
  await turn('Both whites and yolks are firm.',{intent:'next'},'Turn off the heat and garnish.')
  check((await state()).index===4&&(await state()).pan.eggsFirm,'An explicit readiness report reaches the last step')
  const completed=await turn("Okay, that's done. What's next?",{intent:'unclear'},'Repeat the last step.')
  check(!completed.active&&await state()===null&&await p.isVisible('#note')&&await p.evaluate(()=>window.stops>0),'A final completion report ends capture and releases recovery before notes')
  await p.reload()
  check(!await p.isVisible('[data-a=resume]')&&!await p.innerText('#reply'),'Reload after completion has neither a resume card nor a spoken prompt')
  // Start new cooks for ingredient reports. Compare the rendered checks,
  // persisted state and actual payload sent over the mock Live socket.
  const fresh=async()=>{
   await p.evaluate(()=>localStorage.removeItem('stir.guide.v1'))
   await p.reload();await click('sample');await start()
  }
  const countChecked=()=>p.locator('.checkItem[aria-pressed=true]').count()
  const group="Okay, let's start cooking. I have the rest of the ingredients."
  for(const intent of ['start','all_ready','advice',null]){
   await fresh()
   await click('check:1')
   const response=await turn(group,intent?{intent}:null,'Dice the onion.')
   const current=await state()
   check(current.phase==='cook'&&current.index===0&&current.ready.length===9,'Both actions in one turn, intent '+(intent||'tool-free'))
   if(response.result){
    const {recipe}=JSON.parse(response.result)
    assert.equal(recipe.checklist.allReady,true)
    assert.equal(recipe.confirmed.length,9)
    assert.equal(recipe.checklist.remaining,0)
   }
  }
  await fresh()
  await click('check:1')
  const reported=await turn('I have all the remaining ingredients.',{intent:'local'},'Do you have the rest of the ingredients?')
  check(await countChecked()===9&&(await state()).phase==='prep'&&/9 ingredients checked/.test(reported.text)&&!reported.heard,'A spoken report checks the list without starting or repeating the question')
  await p.evaluate(()=>sendFrame({serverContent:{turnComplete:true}}))
  await click('check:6')
  const follow=await turn('What ingredients are left?',{intent:'advice'},'Check the eggs.')
  const inventory=JSON.parse(follow.result).recipe.checklist
  check(inventory.checked===8&&inventory.remaining===1&&!inventory.allReady&&/eggs/.test(inventory.unchecked[0])&&await countChecked()===8,'Unchecking one item updates the next Gemini context')
  await click('rest')
  check(await countChecked()===9&&await p.evaluate(()=>calls.at(-1).realtimeInput?.text?.includes('9 ingredients checked')),'Touch confirmation sends a single saved summary to the Live narrator')
  await click('check:6')
  await p.evaluate(()=>sendFrame({serverContent:{outputTranscription:{text:'All nine checked.'},turnComplete:true}}))
  check(await countChecked()===8&&/8 of 9/.test(await p.innerText('#reply')),'An outdated narration cannot overwrite a newer checklist')
  await click('check:6')
  check(await countChecked()===9&&/9 ingredients checked/.test(await p.innerText('#reply')),'The last individual checkbox confirms completion')
  await p.reload();await click('resume');await start()
  const resumed=await turn('What is next?',{intent:'advice'},'Ready to start cooking.')
  check(JSON.parse(resumed.result).recipe.checklist.allReady&&await countChecked()===9&&!(await p.isVisible('[data-a=rest]')),'All checked survives reload and a new voice connection')
  await fresh()
  await turn("I don't have olive oil.",{intent:'missing',ingredient:'olive oil'},'Which oil would you like to use?')
  const partial=await turn(group,{intent:'start'},'You have all the ingredients.')
  const pending=await state()
  check(pending.phase==='prep'&&pending.missing[0]===0&&pending.ready.length===8&&await countChecked()===8&&!JSON.parse(partial.result).recipe.checklist.allReady&&/missing/i.test(partial.text),'The missing oil stays open and a premature all-ready reply is corrected')
  await fresh()
  await click('type')
  await p.fill('#cmd','I have the rest of the ingredients.')
  await p.press('#cmd','Enter')
  check((await state()).ready.length===9&&await countChecked()===9&&(await state()).phase==='prep','Typed confirmation updates the same checklist')
  const dialogs=[]
  p.on('dialog',d=>{dialogs.push(d.message());d.dismiss()})
  const resume='[data-a=resume]'
  const noResume=async()=>!await p.isVisible(resume)&&await state()===null
  const typed=async msg=>{
   if(!await p.isVisible('#cmd'))await click('type')
   await p.fill('#cmd',msg);await p.press('#cmd','Enter')
  }
  await p.reload()
  check(await p.isVisible(resume)&&await p.isVisible('[data-a=endPrevious]')&&!await p.innerText('#reply'),'An interruption offers silent recovery or dismissal at the top')
  await click('endPrevious');await p.reload()
  check(await noResume(),'End previous session persists across refresh')
  await click('sample');await p.reload()
  check(await noResume(),'An untouched example does not return as an interrupted cook')
  await click('sample');await click('rest');await click('start');await click('next');await click('timer')
  const interrupted=await state()
  check(interrupted.timers.length===1,'A cook with an active timer is ready for recovery')
  await p.reload()
  await p.fill('#url','https://example.test/invalid');await p.click('#import button')
  await p.waitForSelector('#retryImport')
  check((await state()).timers[0].end===interrupted.timers[0].end,'Failed imports preserve interrupted progress and the timer')
  await click('resume')
  await click('cookMenu')
  check((await state()).index===1&&await p.isVisible('[data-a=endCook]'),'Resume restores the exact step')
  await click('close')
  await start()
  await click('cookMenu');await click('endCook')
  check(await noResume()&&!(await p.innerText('#clocks'))&&await p.evaluate(()=>!sim.active&&stops>0),'End session clears the timer and releases the microphone')
  await click('sample');await click('rest');await click('start');await click('next');await p.reload()
  await click('sample')
  check((await state()).phase==='prep'&&!await countChecked(),'Tapping the same dish opens fresh prep immediately')
  await click('check:1');await p.reload();await typed('Start a new cooking session')
  check((await state()).phase==='prep'&&!await countChecked(),'A typed fresh start skips the resume question')
  await click('check:1');await p.reload();await start()
  const choice=await turn('Try Shakshuka.',{intent:'start'},'Do you want to continue the previous session or do you want to start a new session?')
  check(!choice.heard&&!/previous session/i.test(choice.text)&&!await countChecked()&&(await state()).phase==='prep','A voice selection opens fresh prep and suppresses an obsolete resume question')
  await turn('End session.',{intent:'cancel'})
  check(await noResume()&&await p.evaluate(()=>!sim.active),'An explicit spoken end releases the mic even with a cancel label')
  const seed=async obj=>{await p.evaluate(o=>localStorage.setItem('stir.guide.v1',JSON.stringify(o)),obj);await p.reload()}
  const final={...interrupted,index:4,timers:[],pan:{eggsFirm:true}}
  await seed(final);await click('resume');await click('finish')
  await p.fill('#note','Add basil next time.')
  check(await state()===null&&await p.isVisible('[data-a=skip]'),'An optional note never reopens the cook')
  await click('save')
  const savedNote=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('stir.guide.v1.book'))?.[0]?.note)
  check(await noResume()&&await savedNote()==='Add basil next time.','Saving a note only updates the recipe book')
  await seed({...final,phase:'finish'})
  check(await noResume()&&await savedNote()==='Add basil next time.','Old finished records are retired independently of saved recipes')
  await seed(interrupted);await click('book');await click('reopen:0')
  check((await state()).phase==='prep'&&!(await state()).timers.length&&!dialogs.length,'A saved recipe can replace an interrupted cook without a browser dialog')
  await click('endCook')
  await seed(final);await click('resume');await start();await turn('All done.',null)
  check(await state()===null&&await p.isVisible('#note')&&await savedNote()==='Add basil next time.','A final report without a Gemini tool call ends the cook and keeps saved notes')
  await seed(interrupted)
  await click('resume')
  const other=await p.context().newPage()
  other.setDefaultTimeout(5000)
  await other.goto(root+'/?voice=live')
  await other.click('[data-a=endPrevious]')
  await p.waitForSelector('.hero')
  check(await noResume()&&!await p.innerText('#clocks'),'Ending the old cook in another tab clears its active timers here too')
  await other.close()
  await p.reload()
  check(await noResume(),'The stale tab cannot resurrect an ended session on reload')
  assert.deepEqual(errors,[])
}finally{await browser.close()}
