import assert from 'node:assert/strict';
import test from 'node:test';
import * as m from './model.mjs';
function init(){const db=m.fresh();db.source=m.NOTE;db.draft=m.localized('en','Cast-iron tawa');db.phase='review';m.approve(db);return db}
function turn(db){return {...m.scope(db.approved,1,m.ISSUE),lang:'en',question:m.ISSUE,answer:{kind:'suggestion',text:'Test exact answer',provider:'Sample'}}}
test('no session before recipe approval, no absent pan',()=>{const db=m.fresh();assert.equal(m.openCook(db),null);db.phase='review';assert.throws(()=>m.approve(db))});
test('sharing snapshots only the opted-in exchange',()=>{const db=init(),t=turn(db);assert.equal(db.reports.length,0);const e=m.share(db,t,null);t.answer.text='replaced';assert.equal(e.reply,'Test exact answer');assert.equal(e.outcome,null);assert.equal(e.shareStatus,'shared');assert.throws(()=>m.share(db,t,'assumed'));assert.throws(()=>m.share(db,{...t,answer:{kind:'author'}},null))});
test('full matching scope, approval, supersession, removal, fixed recipe and clock',()=>{const db=init(),before=structuredClone(db.approved),c=m.openCook(db);m.timer(c,'start');m.saveCook(db,c);const t=turn(db),e=m.share(db,t,'Still stuck'),tip=m.makeTip(db,e,'correct','Try less heat');db.tips.push({...tip,status:'draft'});assert.equal(m.match(db,t),undefined);m.publish(db,tip);
 const exact=m.scope(db.approved,1,'  WHY does the BATTER   tear when I spread it  ? ');assert.equal(m.match(db,exact).text,tip.text);
 for(const k of ['recipeId','version','stepId','issueKey','observationKey'])assert.equal(m.match(db,{...exact,[k]:'other'}),undefined);
 m.publish(db,m.makeTip(db,e,'why','My reason'));assert.equal(m.match(db,t).text,'My reason');
 m.match(db,t).status='removed';assert.equal(m.match(db,t),undefined);assert.deepEqual(db.approved,before);assert.equal(m.openCook(db).timers[0].end,c.timers[0].end);assert.equal(c.index,1);assert.equal(e.reply,'Test exact answer')});
test('clarifies once and respects observation',()=>{const db=init(),r=db.approved,q='Is my pan too hot?',a=m.sampleReply(r,1,q);assert(a.clarify);const o=a.choices[0],b=m.sampleReply(r,1,q,o);assert(!b.clarify);const e=m.share(db,{...m.scope(r,1,q,o),question:q,observation:o,clarification:a.clarify,answer:{kind:'suggestion',text:b.text,provider:'Sample'}},'Helped');m.publish(db,m.makeTip(db,e,'agree',''));assert.equal(m.match(db,m.scope(r,1,q,o)).text,b.text);assert(!m.match(db,m.scope(r,1,q,a.choices[1])))});
import {guide} from './provider.mjs';
test('Gemini request strips identity, source, audio, other activity and timer state',async()=>{
 let sent;
 const fake=async(url,options)=>{
  sent=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({kind:'answer',text:'Exact provider wording.'})}]}}]});
 };
 const req={kind:'ask',lang:'en',recipe:init().approved,stepId:'S2',question:m.ISSUE,timers:['private'],source:'private',tips:['private'],audio:['private']};
 const got=await guide(req,'test',fake);
 assert.equal(got.text,'Exact provider wording.');
 assert.deepEqual(Object.keys(sent),['recipe','stepId','question']);assert.ok(!JSON.stringify(sent).includes('private')&&!sent.recipe.author);
 await assert.rejects(guide({...req,stepId:'bad'},'test',fake));await assert.rejects(guide({...req,recipe:m.seed()},'test',fake));
 await assert.rejects(guide(req,'test',async()=>new Response('',{status:429})));
});
import {validate} from './commands.mjs';
import {codes,word,food,keyOf} from './languages.mjs';
test('same seeded issue across languages, distinct issues on the same step',()=>{
 for(const l of codes){
  assert.equal(keyOf(food[l][16]),keyOf(m.ISSUE));
  assert.notEqual(keyOf(food[l][16]),keyOf(food[l][25]));
  assert.notEqual(keyOf(food[l][19]),keyOf(food[l][16]));
  assert.equal(validate('review','approve',word(l,'approve')),'approve');
  assert.equal(validate('preview','approveTip',word(l,'approveTip')),'approveTip')
 }
});
test('model alone cannot advance, approve, share, or start timers',()=>{
 for(const [phase,action] of [['review','approve'],['preview','approveTip'],['cook','timer'],['cook','next'],['cook','prev'],['confirm','confirm']]){
  assert.notEqual(validate(phase,action,'do not do that'),action)
 }
 assert.equal(validate('cook','ask','Next step?'),'ask')
});
test('retain only verbatim notes, one follow-up, and intelligible audio',async()=>{
 const req={kind:'turn',lang:'en',phase:'welcome',text:'I make dosa for two. Spread in circles.'};
 const fake=fields=>async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({language:'en',action:'tell',speech:m.PAN,notes:['extra step','Spread in circles.',''],...fields})}]}}]});
 const result=await guide(req,'test',fake({}));
 assert.equal(result.speech,m.PAN);
 assert.deepEqual(result.notes,['','Spread in circles.','']);
 assert.equal((await guide(req,'test',fake({speech:'What pan? What heat?'}))).speech,'');
 await assert.rejects(guide({...req,text:undefined,audio:'UklGRg=='},'test',fake({heard:''})));
});
test('reject missing or surplus translations',async()=>{
 const req={kind:'translate',lang:'kn',from:'en',texts:['My pan holds heat.']};
 const fake=translations=>async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({translations})}]}}]});
 await assert.rejects(guide(req,'test',fake([])));
 await assert.rejects(guide(req,'test',fake(['a','b'])))
});
