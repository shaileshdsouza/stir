import {keyOf,food,knownTranslation,word,langs} from './languages.mjs';
import {create,step,line,timer} from './stir32/plan.mjs';
import {restoreTimers} from './stir32/timers.mjs';
export {step,line,timer};
export {countdown} from './stir32/countdown.mjs';
export {createTimerAudio} from './stir32/timer-audio.mjs';

export const BUILD='DOSA-03', KEY='stir.private.dosa02.v1', ISSUE='Why does the batter tear when I spread it?';
export const PAN='Which pan do you use to spread the dosa batter?';
export const EXAMPLE='For my dosa, I turn the heat down before the next pour. If the batter sets on contact, the ladle catches and tears it. Let the pan cool a little first.';
export const NOTE='For two people, I use 1 cup of fermented dosa batter and 1 teaspoon of oil.\n\nStir the batter with a ladle until it falls in a smooth ribbon. Warm the pan over medium heat.\n\nPour ½ cup in the centre. Spiral out gently with the back of the ladle. Drizzle ½ teaspoon of oil around the edge and cook for 2 minutes. Look for golden edges that lift.\n\nUse a spatula to fold the dosa. Repeat for the second one.';
export function seed(pan=null){
 return {id:'plain-dosa',version:1,author:'Meera',title:'Crisp dosa',servings:2,
  ingredients:[{id:'I1',name:'Fermented dosa batter',quantity:1,unit:'cup'},{id:'I2',name:'Oil',quantity:1,unit:'tsp'}],
  tools:[{id:'T1',name:pan},{id:'T2',name:'Ladle'},{id:'T3',name:'Spatula'}],
  steps:[
   {id:'S1',title:'Get the batter ready',text:'Stir the batter with a ladle. Warm the pan over medium heat.',ingredients:['I1'],tools:['T1','T2'],cue:'The batter should fall in a smooth ribbon.'},
   {id:'S2',title:'Spread the dosa batter',text:'Pour ½ cup of batter in the centre. Spiral out gently with the back of the ladle. Drizzle ½ tsp of oil around the edge and cook for 2 minutes.',ingredients:['I1','I2'],amounts:{I1:'½ cup',I2:'½ tsp'},tools:['T1','T2'],seconds:120,cue:'Watch for golden edges that lift away from the pan.'},
   {id:'S3',title:'Lift and fold',text:'Use a spatula to fold the dosa. Repeat for the second one.',ingredients:[],tools:['T3']}
  ]};
}
export function fresh(){return {build:BUILD,source:'',authorLang:'en',learnerLang:'en',draft:seed(),approved:null,follow:null,phase:'capture',reports:[],tips:[],session:null}}
export function approve(db){
 if(db.approved||db.phase!=='review'||!db.draft.tools[0].name?.trim()||!db.source.trim())throw Error('Review the draft first.');
 db.approved=structuredClone(db.draft);db.phase='approved';db.session={index:1,timers:[],timerHistory:[]}
}
// The Build 32 recipe adapter is deliberately one-way. Cook state never edits the approved object.
export function openCook(db){
 if(!db.approved)return null;
 const r=db.approved;
 const adapted={title:r.title,base:r.servings,yieldText:'Serves '+r.servings,source:r.author,
  ingredients:r.ingredients.map(i=>[i.quantity+' '+i.unit+' '+i.name.toLowerCase()]),
  steps:r.steps.map(x=>({id:x.id,title:x.title,text:x.text,tip:x.cue||'',name:'Dosa',seconds:x.seconds||0,items:x.ingredients.map(id=>r.ingredients.findIndex(i=>i.id===id))}))};
 const s=create(adapted);
 return restoreTimers(Object.assign(s,{phase:'cook',index:1},structuredClone(db.session)));
}
export function saveCook(db,s){
 db.session={index:s.index,timers:structuredClone(s.timers),timerHistory:structuredClone(s.timerHistory||[])};
}
export const normal=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ').replace(/[?.!？。]+$/gu,'').trim();
export function scope(recipe,index,question,observation=''){
 return {recipeId:recipe.id,version:recipe.version,stepId:recipe.steps[index].id,issueKey:keyOf(question),observationKey:keyOf(observation)}
}
export const same=(a,b)=>['recipeId','version','stepId','issueKey','observationKey'].every(k=>a[k]===b[k]);
export function match(db,target){
 return db.tips.find(t=>t.status==='approved'&&same(t,target))
}
export function share(db,turn,outcome){
 if(!db.approved||!turn.answer||turn.answer.kind!=='suggestion'||turn.reportId||!['Helped','Still stuck',null].includes(outcome))throw Error('No shareable exchange.');
 const i=db.approved.steps.findIndex(s=>s.id===turn.stepId);
 if(i<0||!same(scope(db.approved,i,turn.question,turn.observation),turn))throw Error('Wrong step or version.');
 const entry={id:crypto.randomUUID(),...scope(db.approved,i,turn.question,turn.observation),stepTitle:turn.stepTitle||db.approved.steps[i].title,lang:turn.lang,originalQuestion:turn.question,
  clarification:turn.clarification||null,observation:turn.observation||null,reply:turn.answer.text,provider:turn.answer.provider,
  outcome,shareStatus:'shared',at:Date.now()};
 db.reports.push(entry);return entry;
}
export function makeTip(db,report,action,text,audioId=null){
 if(!['agree','correct','why'].includes(action)||!db.reports.some(r=>r.id===report.id&&r.shareStatus==='shared'))throw Error('Review a shared question first.');
 const r=db.approved,i=r.steps.findIndex(x=>x.id===report.stepId);
 if(i<0||!same(scope(r,i,report.originalQuestion,report.observation||''),report))throw Error('Incorrect question.');
 if(action==='agree')text=report.reply;
 if(!text.trim()&&!audioId)throw Error('Enter or record a reply.');
 return {id:crypto.randomUUID(),...scope(r,i,report.originalQuestion,report.observation||''),reportId:report.id,
  author:r.author,action,status:'draft',text:text.trim(),audioId,at:Date.now()};
}
export function publish(db,draft){
 const entry=db.reports.find(x=>x.id===draft.reportId);
 if(!entry||!same(entry,draft)||draft.status!=='draft'||(!draft.text&&!draft.audioId))throw Error('Preview your reply first.');
 for(const tip of db.tips)if(tip.status==='approved'&&same(tip,draft))tip.status='superseded';
 db.tips.push({...draft,status:'approved',at:Date.now()})
}
export function localized(l,pan=null,notes=[]){
 const r=seed(pan),a=food[l];r.lang=l;r.title=a[0];
 r.ingredients.forEach((x,i)=>{x.name=a[2+i];x.unit=a[14+i]});
 r.tools[1].name=a[4];r.tools[2].name=a[5];
 r.steps.forEach((s,i)=>{
  s.title=a[[6,9,12][i]];s.text=a[[7,10,13][i]];s.cue=a[[8,11,28][i]]||'';
  if(notes[i])s.authorNote=notes[i];
 });
 r.steps[1].amounts={I1:'½ '+a[14],I2:'½ '+a[15]};return r;
}
export function sampleReply(r,i,q,obs=''){
 const a=food[r.lang],k=keyOf(q);
 if(k==='seed:16'&&i===1)return {text:a[17]};
 if(k==='seed:19'&&i===1){
  if(!obs)return {clarify:a[20],choices:[a[21],a[22]]};
  return {text:keyOf(obs)==='seed:21'?a[23]:keyOf(obs)==='seed:22'?a[24]:r.steps[i].cue}
 }
 if(k==='seed:25'||/\b(oil|grease)\b|ಎಣ್ಣೆ|तेल|నూనె/i.test(q))return {text:a[26]};
 if(/\b(pan|tawa)\b|ಕಾವಲಿ|तवा|పెనం/i.test(q))return {text:word(r.lang,'tools')+' · '+r.tools[0].name};
 return {text:a[27]+' '+(r.steps[i].cue||r.steps[i].text)};
}

