import {canSwapLater} from './quantity21.mjs';
import {facts} from './handoff.mjs';
import {line,swapName} from './plan.mjs';
import {prepOptions} from './prep.mjs';
import {missing,choose,offer} from './intent.mjs';

// Browsing a substitute is read-only. Only a tap on an explicit "Use" option
// commits a change. A stale Gemini response can never reopen a dismissed sheet.
export function createExplorer({modal,btn,esc,requestStructured,render,reply,sheet,current}){
 let view;
 const close=()=>{clearTimeout(view?.timeout);view=null};
 const valid=v=>!!v&&v===view&&sheet.open&&sheet.querySelector('[data-explore]')?.dataset.explore===v.key&&
   v.cook===current()&&JSON.stringify(v.cook)===v.snapshot;
 function show(v,note=''){
  const {cook,i,options,waiting}=v;
  modal('<section data-explore="'+v.key+'"><h2>Instead of '+esc(line(cook,i))+'</h2>'+
    (cook.phase==='cook'?'<p class="fine">Only choose a substitute if you haven’t used this ingredient yet. Earlier steps stay the same.</p>':'<p class="fine">Your checklist stays the same until you choose a substitute.</p>')+
    '<div class="offers">'+options.map((o,j)=>btn('trySwap:'+j,'Use '+esc(o.amount+' '+o.name)+(o.note?'<small>'+esc(o.note)+'</small>':''),'suggestion')).join('')+'</div>'+
    (note?'<p class="fine" role="status">'+esc(note)+'</p>':'')+
    (waiting||options.length>=6?'':btn('moreOptions',options.length?'Ask Gemini for more':'Ask Gemini for alternatives','wide'))+
    btn('manualswap:'+i,'Enter my own substitute','flat gold wide')+
    btn('close','Keep my checklist','flat wide')+'</section>')
 }
 function open(i){
  close();
  const cook=current();
  if(!cook||cook.phase!=='prep'&&!canSwapLater(cook,i)||!Number.isInteger(i)||!cook.recipe.ingredients[i]||cook.omitted?.includes(i))return;
  const previous=cook.proposals?.[i]||(cook.proposal?.i===i?cook.proposal:null);
  const trial=structuredClone(cook);trial.phase='prep';
  const chosen=swapName(cook,i)?.toLowerCase();
  const choices=[...(previous?.options||[]),...prepOptions(cook,i)].filter(o=>o.name.toLowerCase()!==chosen);
  const p=missing(trial,i,choices);
  view={key:crypto.randomUUID(),cook,i,snapshot:JSON.stringify(cook),options:p.options,chosen};
  show(view)
 }
 function receive(args){
  const v=view;
  if(!valid(v)||!v.waiting||!args?.proposalId||args.proposalId!==v.trial.proposal?.id)return false;
  clearTimeout(v.timeout);v.waiting=false;
  const fresh=offer(v.trial,args.proposalId,args.alternatives)
    ?v.trial.proposal.options.filter(o=>o.name.toLowerCase()!==v.chosen&&!v.options.some(x=>x.name.toLowerCase()===o.name.toLowerCase())):[];
  // Append rather than reorder existing options under the cook's finger.
  v.options.push(...fresh.slice(0,Math.max(0,6-v.options.length)));v.trial=null;
  show(v,fresh.length?'Gemini suggestions added. Check the amounts before choosing.':'No new suggestions with usable amounts. You can enter your own.');
  return true
 }
 function search(){
  const v=view;
  if(!valid(v)||v.waiting)return;
  const trial=v.trial=structuredClone(v.cook);trial.phase='prep';
  const p=missing(trial,v.i,[]);v.waiting=true;
  show(v,'Looking for alternatives with Gemini…');
  const unavailable=()=>{
   if(!valid(v)||trial!==v.trial||!v.waiting)return;
   clearTimeout(v.timeout);v.waiting=false;v.trial=null;
   show(v,'Gemini couldn’t suggest another option. Try again or enter your own.')
  };
  v.timeout=setTimeout(unavailable,26000);
  const context=facts(trial,line(v.cook,v.i));context.actualPhase=v.cook.phase;
  context.exploring={current:line(v.cook,v.i),alreadyShown:v.options.map(o=>o.name)};
  const prompt='Explore alternatives without making changes. Call offer_substitutes with proposalId '+p.id+
   '. Suggest up to three different options for the current recipe, excluding already shown options. Include adjusted amounts and a short reason for each. Do not claim the ingredient is missing or replaced.';
  try{Promise.resolve(requestStructured(prompt,context,'offer_substitutes',receive,unavailable)).catch(unavailable)}catch{unavailable()}
 }
 function apply(index){
  const v=view;
  if(!valid(v)||!Number.isInteger(index)||!v.options[index])return false;
  const {cook,i}=v,trial=structuredClone(cook);
  if(cook.phase!=='prep'&&!canSwapLater(cook,i))return false;
  trial.phase='prep';const old=trial.proposal;
  const p=missing(trial,i,[v.options[index]]);
  if(!p?.options.length)return false;
  const message=choose(trial,p.id,0);
  if(!trial.changes?.[i])return false;
  if(old&&old.i!==i&&trial.missing.includes(old.i))trial.proposal=old;
  for(const k of ['changes','ready','missing','proposals','proposal','omitted','swaps','swap','terms']){
   if(Object.hasOwn(trial,k))cook[k]=trial[k];else delete cook[k]
  }
  close();sheet.close();render(false);reply(message);
  return true
 }
 return {open,receive,apply,search,close}
}
