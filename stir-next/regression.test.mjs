import test from 'node:test'
import assert from 'node:assert/strict'
import {canResume,endRequest,finalReport,create,command,homeIntent,restore,line,step,timer} from './plan.mjs'
import {applyIntent,missing} from './intent.mjs'
import {route,facts,verifySwapReport} from './handoff.mjs'
const cook=(i=1)=>Object.assign(create(),{index:i,phase:'cook'})
const alt=(name,amount='1 tbsp')=>({name,amount})
const offer=(s,i=0,options=[alt('butter')])=>missing(s,i,options)
test('Ya accepts the pending offer only',()=>{assert.equal(homeIntent('Ya!', 'sample'),'sample');assert.equal(homeIntent('ya'),'choices');assert.notEqual(homeIntent('ya no','sample'),'sample')})
test('ya accepts a single proposal but never chooses among several',()=>{for(const count of [1,2]){let s=create();offer(s,0,[alt('butter'),alt('ghee')].slice(0,count));applyIntent(s,'Ya',{intent:'accept'});assert.equal(line(s,0).includes('butter'),count===1)}})
test('explicitly chosen oil outside menu',()=>{let s=create();offer(s);applyIntent(s,'Use sunflower oil instead of olive oil',{intent:'accept',choice:'sunflower oil'});assert.match(line(s,0),/sunflower/);assert.match(step({...restore(JSON.stringify(s)),index:1}).text,/sunflower oil/)})
test('explicitly chosen herb outside menu',()=>{let s=create();offer(s,7,[alt('basil','1 handful')]);applyIntent(s,'Use coriander',{intent:'accept',choice:'coriander leaves'});assert.match(step({...s,index:4}).text,/coriander/)})
test('tentative and declined choices do not commit',()=>{for(let phrase of ['can I use sunflower oil?', 'do not use sunflower oil','use butter or sunflower oil', 'ya no']){let s=create();offer(s);applyIntent(s,phrase,{intent:'accept'});assert.match(line(s,0),/olive oil/);assert.equal(s.missing.length,1)}})
test('new recipe step and ingredient show salt with working serving changes',()=>{const s=create();for(const n of [1,2,4]){s.n=n;assert.match(command(s,'ingredients'),/salt/);assert.match(step({...s,index:2}).text,/salt/);assert.match(command(s,'how much salt?'),/salt/)}})
test('explicit timer restarts an expired timer without duplicates',()=>{let s=cook();timer(s,'start',1000,1,1);assert.match(command(s,'start a five minute timer',2001),/started/);assert.equal(s.timers[0].end,302001);assert.equal(s.timers.length,1)})
test('ambiguous timer leaves expired warning intact',()=>{let s=cook();timer(s,'start',1000,1,1);command(s,'start a timer for two or three minutes',2100);assert.equal(s.timers[0].end,2000)})
test('running timer protected and correction preserved',()=>{let s=cook();command(s,'start timer',1000);command(s,'start a one minute timer',2000);assert.equal(s.timers[0].end,301000);command(s,'make that two minutes',3000);assert.equal(s.timers[0].end,123000)})
test('direct requests and resume',()=>{let s=cook();command(s,'set a timer for five minutes',3000);assert.equal(restore(JSON.stringify(s)).timers[0].end,303000)})
test('reject early finish',()=>{const s=cook(3);route(s,'finish cooking');assert.equal(s.phase,'cook');assert.equal(facts(s).step,4)})
test('no variable durations from guessed intent',()=>{let s=cook();applyIntent(s,'set a timer for 5 minutes',{intent:'timer',seconds:240});assert.equal(s.timers.length,0)})
test('ambiguous timer in voice does not start',()=>{let s=cook();applyIntent(s,'set a timer for two minutes or three minutes',{intent:'timer',seconds:120});assert.equal(s.timers.length,0)})
test('sequential explicit swaps clear proposal and survive a saved cook',()=>{const s=create();for (const [i,name] of [[0,'sunflower oil'],[7,'coriander']]){offer(s,i,[]);applyIntent(s,'Use '+name,{intent:'local'});assert.equal(s.proposal,undefined)}const r=restore(JSON.stringify(s));assert.match(line(r,0),/sunflower/);assert.match(line(r,7),/coriander/)})
test('stale proposal is never accepted',()=>{const s=create();offer(s);applyIntent(s,'Use sunflower oil',{intent:'accept',proposalId:'wrong'});assert.equal(s.missing.length,1)})
test('unknown swap requires adjusted amount and confirmation',()=>{let s=create();let p=offer(s);let a={intent:'accept',choice:'rice bran oil',proposalId:p.id};applyIntent(s,'use rice bran oil',a);assert.equal(s.missing.length,1);applyIntent(s,'use rice bran oil',{...a,alternatives:[alt('rice bran oil')]});assert.equal(s.missing.length,1);applyIntent(s,'ya',{intent:'local'});assert.match(line(s,0),/rice bran oil/)})
test('ya never advances the cook',()=>{const s=cook();applyIntent(s,'ya',{intent:'next'});assert.equal(s.index,1)})
test('unconfirmed speech cannot announce readiness or a nonexistent timer',async()=>{let {reviewSpeech}=await import('./handoff.mjs');const s=cook(3);for(const text of ['Your Shakshuka is ready!','Your dish is all done.','It is ready to serve.','You are now on step five.','Your five-minute timer has started.','I have set your timer.'])assert.ok(reviewSpeech(s,text),text);assert.equal(reviewSpeech(s,'Check that the egg whites and yolks are firm.'),null)})
test('stale instructions correct the herb and oil after substitutions',async()=>{const {reviewSpeech}=await import('./handoff.mjs');let s=create();command(s,'use coriander');command(s,'use sunflower oil');s.phase='cook';s.index=4;assert.match(reviewSpeech(s,'Scatter the parsley over the eggs.'),/coriander/);s.index=1;assert.match(reviewSpeech(s,'Heat olive oil in the pan.'),/sunflower/)})
test('available off-menu oil with no commitment becomes one measured offer',()=>{const s=create();offer(s);applyIntent(s,'I have sunflower oil',{intent:'accept',choice:'sunflower oil'});assert.match(line(s,0),/olive oil/);assert.equal(s.proposal.options[0].name,'sunflower oil');applyIntent(s,'ya',{intent:'local'});assert.match(line(s,0),/sunflower oil/)})
test('No swap on an unrelated yes or a refused suggestion',()=>{for(const q of ['ya actually never mind','yeah I want to keep that original','yes but wait','no thanks']){let s=create();offer(s);applyIntent(s,q,{intent:'accept'});assert.equal(s.missing.length,1,q)}})
test('Ambiguous two durations separated by to leave timer unchanged',()=>{let s=cook();applyIntent(s,'Set a timer for two minutes to three minutes',{intent:'timer',seconds:120});assert.equal(s.timers.length,0)})

test('the same progress report cannot stop a parallel timer on another card',()=>{
 const s=cook(2)
 timer(s,'start',1000,1,300);timer(s,'start',1000,2,400)
 const extra={...s.timers[0]}
 command(s,'The sauce is ready',5000)
 assert.equal(s.index,3);assert.equal(s.timers.length,1)
 assert.deepEqual(s.timers.find(t=>t.index===1),extra)
})
test('explicit trailing timer request starts once and keeps the deadline on repetition',()=>{
 const s=cook()
 const q="Okay, the onion is in the butter and it's now can you set the timer for 5 minutes?"
 command(s,q,1000);command(s,q,9000)
 assert.equal(s.timers.length,1);assert.equal(s.timers[0].end,301000)
 for(const prefix of ['If the onion is soft','I am not ready','I said five minutes or ten minutes','I never asked']){
  const trial=cook()
  command(trial,prefix+' can you set the timer for 5 minutes?',1000)
  assert.equal(trial.timers.length,0,prefix)
 }
})
test('an uncommitted substitution cannot be reported as an accepted future choice',()=>{
 const s=create()
 assert.match(verifySwapReport(s,"Got it, you'll be using red onion instead of yellow onion."),/haven’t changed/)
 assert.equal(verifySwapReport(s,'You could use red onion instead of yellow onion.'),null)
})

test('rest-of-list acknowledgements apply before a linked start for sample and imported recipes',async()=>{
 const {sourceRecipe,checklist,recap}=await import('./plan.mjs')
 for(const recipe of [undefined,sourceRecipe({title:'Lunch',ingredients:[{text:'1 lime'},{text:'2 cups rice'}],steps:[{text:'Squeeze the lime.'}]})]){
  for(const words of ["Okay, let's start cooking. I have the rest of the ingredients.","I have all the remaining ingredients, let's start cooking.","I’ve checked all the ingredients. Start cooking."]){
   const s=create(recipe)
   command(s,words)
   assert.equal(s.phase,'cook',words)
   assert.equal(s.index,0)
   assert.equal(checklist(s).checked,s.recipe.ingredients.length)
   assert.deepEqual(restore(JSON.stringify(s)).ready,s.ready)
  }
  for(const phrase of ["I have the rest of the ingredients.","I have all of the remaining ingredients.","I've got everything else.","We have the other ingredients.","I checked the remaining ingredients."]){
   const s=create(recipe)
   command(s,phrase);command(s,phrase)
   assert.equal(s.phase,'prep')
   assert.equal(s.ready.length,s.recipe.ingredients.length,phrase)
   assert.equal(new Set(s.ready).size,s.ready.length)
   assert.match(recap(s),/ingredients checked/)
  }
 }
})
test('skip, swap and missing remain separate when reporting the rest',async()=>{
 const {checklist}=await import('./plan.mjs')
 const s=create()
 command(s,'Use butter.')
 command(s,'skip parsley')
 const offer=missing(s,1,[{name:'red onion',amount:'1 medium'}])
 command(s,"I have everything else. Let's start cooking.")
 assert.equal(s.phase,'prep');assert.equal(s.proposal.id,offer.id)
 assert.deepEqual(s.missing,[1]);assert.deepEqual(s.omitted,[7]);assert.match(line(s,0),/butter/)
 assert.deepEqual(checklist(s),{checked:7,total:8,remaining:0,unchecked:[],missing:1,skipped:1,allReady:false})
 assert.equal(facts(s).confirmed.includes(7),false)
 assert.match(facts(s).instruction,/missing/)
})
test('questions, uncertainty, exceptions and starting alone never check off unseen ingredients',()=>{
 for(const raw of ["I don't have all the remaining ingredients.","I have the rest except salt and oil.","What if I have all the ingredients?","I haven’t checked the remaining ingredients.","Maybe I have everything else.","Do I have the remaining ingredients?"]){
  const s=create()
  command(s,raw)
  applyIntent(s,raw,{intent:'all_ready'})
  assert.equal(s.ready.length,0,raw)
 }
 const s=create();command(s,'Start cooking.')
 assert.equal(s.phase,'cook');assert.equal(s.ready.length,0)
})
test('large imported lists retain an explicit readiness summary within the Live payload limit',async()=>{
 const {sourceRecipe}=await import('./plan.mjs')
 const {voiceSnapshot}=await import('./handoff.mjs')
 const s=create(sourceRecipe({title:'Many ingredients',ingredients:Array.from({length:72},(_,i)=>({text:i+' '+('ingredient '.repeat(10))})),steps:[{text:'Mix.'}]}))
 command(s,'I have the rest of the ingredients.')
 const raw=voiceSnapshot(s,'What is next?',Array(6).fill({question:'Which?',reply:'Okay. '.repeat(80)}))
 const payload=JSON.parse(raw)
 assert.ok(raw.length<=3400)
 assert.equal(payload.recipe.checklist.allReady,true)
 assert.equal(payload.recipe.checklist.checked,72)
})

test('one explicitly named exception stays missing with the rest checked',()=>{
 const s=create();command(s,'I have the rest except salt.')
 assert.equal(s.ready.length,8);assert.deepEqual(s.missing,[8])
 assert.equal(s.phase,'prep');assert.equal(facts(s).checklist.allReady,false)
})

test('Recovery excludes a pristine sample and a finished dish without losing the book entry',()=>{
 const s=create()
 assert.equal(canResume(s),false)
 s.ready.push(1)
 assert.equal(canResume(restore(JSON.stringify(s))),true)
 s.phase='finish';s.note='add herbs'
 const b=restore(JSON.stringify(s))
 assert.equal(canResume(b),false)
 assert.equal(b.note,s.note)
})
test('End commands require an explicit session, separate from voice, timers and negatives',()=>{
 for(const q of ['Please end this cooking session.','End session','Close my cook'])assert.ok(endRequest(q,false))
 for(const q of ['Stop listening','Stop timer','Do not end session','End session?','How do I end this session?','End previous session'])assert.ok(!endRequest(q,false))
 assert.ok(endRequest('End the previous session',true))
})
test('Only the final step accepts done as completion, with readiness and timer checks intact',()=>{
 const s=cook(4)
 for(const q of ['Are we done?','Done?','Not done','What’s next?','I’m done but how much salt?'])assert.ok(!finalReport(s,q))
 assert.ok(!finalReport(cook(2),"I'm done."))
 assert.match(command(s,'All done.'),/whites and yolks/)
 assert.equal(s.phase,'cook')
 s.pan={eggsFirm:true}
 timer(s,'start',1000,4,60)
 assert.match(command(s,'I’m done cooking.',1050),/timers/)
 assert.equal(s.phase,'cook')
 s.timers=[]
 command(s,"Okay, that's done. What's next?")
 assert.equal(s.phase,'finish')
})
