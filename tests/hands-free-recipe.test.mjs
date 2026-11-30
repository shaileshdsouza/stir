import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,BOIL_OVER_ADVICE,initial,parse,timerConfirmation} from '../app/shak.mjs';

const at=(step,extra={})=>({...initial(),stage:'cook',step,appliance:'induction',...extra});
const ask=(state,line,now=1000,opts)=>apply(state,parse(line,state,opts),now);

test('only action evidence or a yes tied to the current prompt auto-starts the timer',()=>{
 const state=ask({...at(0),stage:'prep'},"I've finished prep").state;
 assert.equal(state.step,1);
 assert.deepEqual(state.timers,{});
 assert.deepEqual(timerConfirmation(state),{id:'vegetables',line:'Are the onion and capsicum in the pan?'});
 for(const [line,opts] of [
  ['yes',undefined],['yes',{timerPromptId:'spices'}],['no',{timerPromptId:'vegetables'}],
  ['maybe',{timerPromptId:'vegetables'}],['Yes but not really',{timerPromptId:'vegetables'}],
  ['I only added the onion',{timerPromptId:'vegetables'}],['I haven’t added the onion and capsicum',{timerPromptId:'vegetables'}],
 ]) assert.equal(ask(state,line,1000,opts).state,state,line);
 const duration=ask(state,'How long should I cook the onions?');
 assert.equal(duration.state,state);
 assert.match(duration.reply,/12 minutes.*haven’t started/);
 const options={timerPromptId:'vegetables'};
 const start=ask(state,'Yes',1000,options);
 assert.equal(start.state.timers.vegetables.end,721000);
 assert.match(start.reply,/vegetables timer started/i);
 assert.equal(ask(state,'I added the onion and capsicum').state.timers.vegetables.end,721000);
 assert.equal(ask(state,'Could you start the vegetables timer for me?').state.timers.vegetables.end,721000);
 assert.equal(timerConfirmation(start.state),null);
 assert.equal(ask(start.state,'Yes',1500,options).state,start.state);
 const expired=apply(start.state,{type:'tick'},721000).state;
 assert.equal(expired.alerts[0].id,'vegetables');
 assert.match(expired.alerts[0].check,/Check whether/);
 assert.equal(expired.step,1);
 assert.equal(timerConfirmation(expired),null);
 assert.equal(ask(expired,'I added the onion and capsicum',722000).state,expired);
 assert.equal(ask(expired,'Start the vegetables timer',722000).state.timers.vegetables.end,1442000);
});

test('each natural report requires the current action and leaves other steps and timers intact',()=>{
 for(const [step,id,words,missing] of [
  [2,'spices','I added the garlic and spices','I added the garlic'],
  [3,'sauce','The tomatoes are simmering now','I added the tomatoes'],
  [4,'eggs','All the eggs are in, and the lid is on','The eggs are all in'],
 ]){
  const state=at(step);
  assert.equal(timerConfirmation(state).id,id);
  assert.equal(ask(state,missing).state,state);
  assert.equal(ask(state,words).state.timers[id].id,id);
  assert.equal(ask(state,words).state.step,step);
 }
});

test('voice cancellation is unambiguous and advance keeps other deadlines',()=>{
 const state=ask(at(1),'Please start the vegetable timer').state;
 const next=ask(state,"Let's move to the next step").state;
 assert.equal(next.step,2);
 assert.equal(next.timers.vegetables.end,state.timers.vegetables.end);
 const both=ask(next,'Can you set the spices timer?').state;
 const ambiguous=ask(both,'Stop the timer');
 assert.equal(ambiguous.state,both);
 assert.match(ambiguous.reply,/Which timer/);
 const cancelled=ask(both,'Cancel the vegetable timer please').state;
 assert.deepEqual(Object.keys(cancelled.timers),['spices']);
 assert.equal(cancelled.timers.spices.end,both.timers.spices.end);
});

test('spice and salt questions answer directly from written measurements without mutating cook',()=>{
 const state=ask(at(2),'Start a timer').state;
 const all=ask(state,'How do I measure the spices?');
 assert.equal(all.state,state);
 for(const snippet of ['1 tbsp paprika','2 tsp ground cumin','1 tsp mild chili powder blend','½ tsp kosher salt','½ tsp ground black pepper'])
  assert.ok(all.reply.includes(snippet),all.reply);
 const salt=ask(state,'Should I put salt?');
 assert.equal(salt.state,state);
 assert.match(salt.reply,/½ tsp of kosher salt.*Stir tip.*cooled spoonful.*cooked tomato sauce.*before adding the eggs/);
 assert.match(ask(state,'How much paprika should I put?').reply,/1 tbsp.*tablespoon, not a teaspoon/);
});

test('urgent milk boil-over returns short local guidance only and changes no cook state',()=>{
 const state=ask(at(3),'Start the sauce timer').state;
 for(const line of ["The milk is boiling over, what do I do?", "My milk is reaching the top", "Milk is about to spill over"]){
  const response=ask(state,line);
  assert.equal(response.state,state);
  assert.equal(response.reply,BOIL_OVER_ADVICE);
 }
 assert.equal(parse('Can I use milk instead?',state).type,'unknown');
 assert.equal(parse('The milk is boiling over and there is a fire',state).topic,undefined);
});

test('only explicit firmness preserves the egg gate; serving reports any live timer',()=>{
 const state=ask(at(4),'Start the eggs timer').state;
 for(const line of ["What's next?",'Done','Yes','The egg whites are set']){
  assert.equal(ask(state,line).state,state);
 }
 const confirmed=ask(state,'Yes, the whites and the yolks are both firm').state;
 assert.equal(confirmed.eggConfirmed,true);
 const serve=ask(confirmed,'What should I do next?').state;
 const finished=ask(serve,'Ready to serve');
 assert.equal(finished.state.stage,'done');
 assert.equal(finished.state.timers.eggs.end,state.timers.eggs.end);
 assert.match(finished.reply,/Still running: eggs/);
});
