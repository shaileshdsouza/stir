import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, initial, parse, recipeURL} from '../app/shak.mjs';
import {buildNarration, dishBackground, dishBackgroundSource, stepCoaching} from '../app/narration.mjs';

const cooking=(step,extra)=>({...initial(),stage:'cook',step,detail:'beginner',appliance:'gas',...extra});
const ask=(state,line,opts)=>apply(state,parse(line,state,opts),2000);

test('actual vague amounts at the spice step get all reviewed quantities without lookup or advance',()=>{
 const s=cooking(2);
 for(const line of [
  "Yeah, I'm ready to add them into the pan. How much should I put? Should I put a whole bottle of it?",
  'Ah so what are the recipe measurements? Can you quickly tell me what the measurements are so that I can quickly add that in?',
  "I couldn't find it in the recipe. Can you tell me what do I how do I need to add it?"
 ]){
  const answer=ask(s,line);
  assert.equal(answer.state,s,line);
  for(const measured of ['1 tbsp paprika','2 tsp ground cumin','1 tsp mild chili powder blend','½ tsp kosher salt','½ tsp ground black pepper'])assert.ok(answer.reply.includes(measured),answer.reply);
 }
});
test('sauce answers the source time, herbs and moist readiness, even in dry-run mode',()=>{
 const s=cooking(3,{dry:true});
 const cases=[
  ['How long do I need to simmer the sauce?',/20 minutes.*small bubbles.*simulation/],
  ['How do I know once the tomatoes are done?',/slightly thicker.*moist.*shouldn’t be dry paste/],
  ['So do I need to burn off all the water and have just the dry tomato paste?',/moist.*shouldn’t be dry paste/],
  ['What herbs do I need to put in?',/fresh parsley.*also allows cilantro/],
  ['Are there any substitutes for it?',/If you mean the herbs.*fresh cilantro.*Stir adaptation/],
  ['Do I need to chop the tomatoes before adding it in?',/No need to chop the canned.*fresh.*peel/]
 ];
 for(const [line,expected] of cases){const answer=ask(s,line);assert.equal(answer.state,s);assert.match(answer.reply,expected);}
});
test('compound reports with an explicit simmer can start only the active sauce timer',()=>{
 const s=cooking(3,{dry:true});
 const x=ask(s,"Okay, it's done. Now it's sort of soft. The tomatoes are simmering now.");
 assert.equal(x.state.timers.sauce.end,22000);
 assert.equal(x.state.step,3);
 assert.equal(ask(s,'I added the tomatoes.',{timerPromptId:'sauce'}).state,s);
 assert.equal(ask(s,"The tomatoes are not simmering now.",{timerPromptId:'sauce'}).state,s);
});
test('stovetop and beginner phrasing are deterministic; explicit prep completion enters first cooking step',()=>{
 let s=ask(initial(),'Use the recipe').state;
 assert.equal(ask(s,'I am using a stovetop.').state,s);
 assert.match(ask(s,'I am using a stovetop.').reply,/gas flame, induction/);
 assert.match(ask(s,'What do you call these in Hindi?').reply,/red shimla mirch.*hara dhaniya.*not the same/);
 s=ask(s,"I'm using a gas stove top.").state;
 assert.equal(s.appliance,'gas');
 s=ask(s,'I would prefer to have the beginner guidance.').state;
 assert.equal(s.detailConfirmed,true);
 const ready={...s,stage:'prep',step:0};
 const heated=ask(ready,"Okay, so that's all done. What's next?");
 assert.equal(heated.state.step,1);
 assert.match(heated.reply,/medium flame that stays beneath the pan/);
 assert.deepEqual(heated.state.timers,{});
});
test('dish intro has factual content and one source; egg coaching instructs before it asks',()=>{
 for(const lang of ['en','hi','kn']){
  const plan=buildNarration(initial(),lang);
  assert.ok(plan.intro.startsWith(dishBackground(lang)));
  assert.equal(plan.dishBackground.source,dishBackgroundSource);
  assert.equal(dishBackgroundSource,recipeURL);
  const coach=stepCoaching(cooking(4),lang);
  assert.ok(coach.text.startsWith(coach.action));
  assert.ok(coach.text.endsWith(coach.confirmation.line));
  assert.ok(coach.text.indexOf(coach.confirmation.line)>coach.action.length);
  assert.equal(coach.confirmation.id,'eggs');
 }
 const s=cooking(4);
 const coach=stepCoaching(s,'en');
 assert.match(coach.action,/six shallow hollows.*one egg into each.*lid on/);
 assert.match(coach.lesson,/traps steam/);
 assert.equal(ask(s,'How do I check that?').state,s);
 assert.match(ask(s,'How do I check that?').reply,/both the whites and the yolks need to be firm/i);
 assert.equal(ask(s,'Can I start eating now?').state,s);
 assert.equal(stepCoaching(ask(s,'start the eggs timer').state).confirmation,null);
});

test('all timer alerts remain distinct and named acknowledgement can skip an older alert',()=>{
 const vegetables={id:'vegetables',end:1000},eggs={id:'eggs',end:2000};
 const state=cooking(4,{alerts:[vegetables,eggs]});
 assert.deepEqual(ask(state,'acknowledge the eggs check').state.alerts,[vegetables]);
 assert.deepEqual(ask(state,'acknowledge check').state.alerts,[eggs]);
 assert.equal(apply(state,{type:'ack',id:'sauce'},2000).state,state);
});
