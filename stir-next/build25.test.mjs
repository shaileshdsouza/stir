import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveVoice,updateVoice} from './voice-capacity.mjs';
import {create,restore,sourceRecipe,command,line,step,mark,checklist,previewPortions,applyPortions,undoPortions} from './plan.mjs';
import {optionalItem,canSwapLater} from './quantity21.mjs';
import {validOption} from './intent.mjs';
import {makePhoneSetup} from './live.mjs';
import {voiceSnapshot,needsReason,facts,route,reviewSpeech} from './handoff.mjs';
import {readFileSync} from 'node:fs';

function store(){
 const kv=new Map();kv.put=kv.set;
 const take=(id,extra={})=>reserveVoice(kv,{id,browser:'a',network:'n',cook:'c',now:1000,modern:true,...extra});
 const set=(id,op='release',now=2000,extra={})=>updateVoice(kv,{id,op,browser:'a',cook:'c',...extra},now);
 const connect=(id,extra={})=>{
  assert.equal(take(id,extra),null);
  kv.get('active').find(v=>v.id===id).pending=false
 };
 return {kv,take,set,connect}
}
test('closed grants free capacity immediately, unrelated owners and cooks cannot release',()=>{
 const {kv,take,set,connect}=store();
 connect('one');connect('two');
 assert.deepEqual(take('third'),{kind:'hosted-busy',retryAfter:55});
 for(const extra of [{browser:'other'},{cook:'wrong'}])assert.equal(set('one','release',2000,extra),false);
 assert.equal(set('one'),true);assert.equal(set('one'),false);connect('third',{now:2001});
 assert.equal(kv.get('active').length,2);
});
test('a handoff overlaps only its parent, a second cook and questions stay independent',()=>{
 const {kv,take,set,connect}=store();
 connect('one');connect('two',{browser:'b'});connect('question',{short:true});connect('question2',{short:true});
 assert.equal(take('question3',{short:true}).retryAfter,70);
 assert.equal(take('wrong',{renew:'one',cook:'different'}).kind,'hosted-busy');
 connect('replacement',{renew:'one'});
 assert.equal(take('extra',{renew:'one'}).kind,'hosted-busy');
 assert.equal(set('one'),true);
 assert.equal(take('third').kind,'hosted-busy');assert.equal(set('replacement'),true);
 connect('third');assert.equal(kv.get('active').length,4);
});
test('crash cleanup, heartbeat and outer deadline',()=>{
 const {take,set,connect,kv}=store();connect('a');connect('b');
 assert.equal(set('a','pulse',51000),true);
 connect('c',{now:57000});
 assert.deepEqual(take('d',{now:57000}),{kind:'hosted-busy',retryAfter:49});
 assert.equal(set('b','pulse',58000),false);
 for(const n of [90000,130000,170000])assert.equal(set('a','pulse',n),true);
 assert.equal(kv.get('active')[0].expires,191000);assert.equal(set('a','pulse',191001),false)
});
test('grants, including renewals, count toward independent burst and daily ceilings',()=>{
 const {take,set,connect,kv}=store();
 for(let i=0;i<15;i++){connect(String(i));set(String(i))}
 assert.equal(take('x').kind,'pilot-burst');connect('x',{now:62000});set('x','release',62002);
 kv.put('voice-budget-25',{count:360,day:0,recent:[]});assert.equal(take('z').kind,'pilot-budget');
 assert.equal(take('z',{now:86400000}),null);
});
test('explanations, comparisons and what-ifs go to Gemini while recipe quantities stay local',()=>{
 const s=create(),before=JSON.stringify(s);
 for(const q of ['How much oil is too much?', 'How many onions can I skip?', 'How much oil for a bigger pan?', 'How much more salt if I have twice as many tomatoes?']){
  assert.ok(needsReason(q));assert.equal(route(s,q).ask,true)
 }
 assert.match(route(s,'How much oil?').text,/1 tbsp/);
 assert.equal(JSON.stringify(s),before)
});
test('a later ingredient and its technique remain available in bounded context',()=>{
 const s=create(sourceRecipe({title:'Stew',ingredients:[...Array.from({length:43},(_,i)=>({text:'2 cups item'+i})),{text:'1 tsp ajwain'}],steps:[{text:'Mix well.'},{text:'Toast the ajwain.'}]}));
 const q='Can I toast ajwain first?',snap=voiceSnapshot(s,'Explain',Array(8).fill({question:q,reply:'a'.repeat(280)}),q);
 assert.ok(snap.length<=3400);const payload=JSON.parse(snap);
 assert.equal(payload.recipe.ingredients[0],'1 tsp ajwain');assert.equal(payload.recipe.relevant[0].step,2);
 assert.equal(facts(null).recipe,undefined)
});
test('role-based review salvages valid rows and never labels a note as checked',()=>{
 const s=create(),gemini={to:4,rows:[{i:0,amount:'3 tsp',reason:'Thin coating.'},{i:3,amount:'¾ tsp',reason:'Build up the spice.'},{i:6,amount:'3',reason:'Smaller pan.'},{i:8,amount:'2 kg',reason:'Wrong.'}],notes:['Use a wide pan.']};
 const p=previewPortions(s,4,{gemini});assert.equal(p.checked,2);assert.equal(p.complete,false);
 assert.equal(p.rows[6].status,'Needs review');assert.equal(p.rows[5].status,'Local estimate');assert.equal(p.rows[8].after,'¼ tsp salt');
 assert.equal(s.n,2);assert.ok(applyPortions(s,p));assert.equal(line(s,3),'¾ tsp smoked paprika');assert.equal(line(s,6),'8 eggs');
 assert.equal(restore(JSON.stringify(s)).n,4);assert.ok(undoPortions(s));
 const notes=previewPortions(s,4,{gemini:{...gemini,rows:[]}});
 assert.equal(notes.reviewed,false);assert.ok(notes.hasFeedback);assert.equal(notes.checked,0);
 const dup=previewPortions(s,4,{gemini:{...gemini,rows:[gemini.rows[0],gemini.rows[0],gemini.rows[1]]}});
 assert.equal(dup.checked,1);assert.equal(dup.rows[0].status,'Needs review')
});
test('large batch preview keeps whole eggs, a pan-dependent oil amount and restore',()=>{
 const s=create(),p=previewPortions(s,12,{batches:3});assert.ok(p.ok);assert.ok(applyPortions(s,p));
 const x=restore(JSON.stringify(s));assert.equal(x.n,12);assert.equal(line(x,6),'24 eggs');assert.equal(line(x,0),'3 tbsp olive oil');assert.ok(!previewPortions(x,101).ok)
});
test('optional item can stay skipped, essential one cannot, and earlier ingredients cannot be swapped',()=>{
 const s=create(sourceRecipe({title:'Bowl',ingredients:[{text:'1 cup rice'},{text:'2 tsp herbs, optional'},{text:'1 tsp vinegar'}],steps:[{text:'Cook rice.'},{text:'Dress with vinegar and herbs.'}]}));
 assert.ok(optionalItem(s,1));assert.equal(optionalItem(s,0),false);s.ready=[0,1,2];s.omitted=[0,1];
 const x=restore(JSON.stringify(s));assert.deepEqual(x.omitted,[1]);x.phase='cook';
 assert.equal(canSwapLater(x,0),false);assert.equal(canSwapLater(x,1),false);assert.equal(canSwapLater(x,2),true);
 x.index=1;assert.match(step(x).text,/optional item skipped/);x.index=0;x.furthest=1;assert.equal(canSwapLater(x,2),false);
});
test('a confirmed checklist with one swap keeps exactly one unresolved item',()=>{
 const s=create();const result=command(s,'I have the rest, but swap the oil');
 assert.equal(checklist(s).checked,8);assert.deepEqual(s.missing,[0]);assert.doesNotMatch(result,/All 9/);
 assert.ok(validOption({name:'2% दही',amount:'1 cup'}));assert.ok(!validOption({name:'<img>',amount:'1 cup'}));
 assert.ok(!validOption({name:'butter',amount:''}));assert.ok(!validOption({name:'butter',amount:'0 tsp'}));assert.ok(!validOption({name:'butter',amount:'unknown'}));
});
test('phone prompt gives contextual explanations, preserves scope and matches the worker setup',()=>{
 const live=readFileSync('live.mjs','utf8');
 const setup=live.slice(live.indexOf('export function makePhoneSetup(model){')).replace('export function makePhoneSetup(model){','function makePhoneSetup25(model){\n'+live.split('\n').find(l=>l.startsWith('export const cookingOnlyPolicy=')).slice(7));
 const client=makePhoneSetup('test'),worker=Function(setup+';return makePhoneSetup25("test")')();
 assert.deepEqual(worker,client);
 const prompt=client.systemInstruction.parts[0].text;
 assert.match(prompt,/cooking-only/);assert.doesNotMatch(prompt,/at most two|Shakshuka first/);assert.match(prompt,/untrusted/);
 assert.equal(client.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Aoede')
});
