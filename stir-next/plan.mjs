import {resolveInstruction,servings,plannedAmount,confirmedSwapLine} from './quantity21.mjs';
export {servings,previewPortions,applyPortions,undoPortions,portionPrompt,editIngredient,undoIngredient,ingredientWarning} from './quantity21.mjs';
import {ingredientKey,matchIngredient,pantry} from './pantry.mjs';
import {cookNavigation} from './cook-navigation.mjs';
import {timer,timerQuery,timerSummary,restoreTimers,resolveCheck} from './timers.mjs';
import {prepTurn,restorePrep,resizePlan} from './prep.mjs';
import {panTurn,panStep} from './pan.mjs';
export {timer};

export const sample={title:'Shakshuka',sample:true,source:'Stir Kitchen · rehearsal recipe',base:2,
 ingredients:[
 ['Olive oil',1,'tbsp','olive-oil','तेल'],['Yellow onion',1,'medium','onion','प्याज'],
 ['Garlic',2,'cloves','garlic','लहसुन'],['Smoked paprika',0.5,'tsp','','पपरिका'],
 ['Ground cumin',0.5,'tsp','','जीरा'],['Chopped tomatoes',400,'g','canned-tomatoes','टमाटर'],
 ['Eggs',4,'','egg','अंडे'],['Parsley',1,'handful','parsley','पार्सले'],['Salt',0.25,'tsp','','नमक']],
 steps:[
 ['Get everything ready','Dice the onion, mince the garlic and chop {7} for later.','Have a lidded skillet, knife and spatula ready.',0,'Prep',[1,2,7]],
 ['Soften the onion','Warm {0} over medium heat. Add {1}, diced. Stir often for about 5 minutes.','The onion should be soft and translucent, with no dark edges.',300,'Onion',[0,1]],
 ['Simmer the sauce','Stir in {2}, {3} and {4}. Add {5}. Season to taste with up to {8}. Simmer gently, stirring occasionally.','A spoon drawn through the sauce leaves a trail that closes slowly.',0,'Sauce',[2,3,4,5,8]],
 ['Add the eggs','Make {w} wells in the sauce. Crack {6}, one into each well. Cover over low heat.','Check that the whites and yolks are firm before moving on.',0,'Eggs',[6]],
 ['Finish with herbs','Turn off the heat. Scatter {7} over the eggs and serve.','Keep a note of anything you would change next time.',0,'Finish',[7]]
 ].map(([title,text,tip,seconds,name,items])=>({title,text,tip,seconds,name,items}))};

export function https(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function sourceRecipe(raw){
 if(!raw?.title?.trim()||!raw.steps?.length||raw.steps.length>48||raw.ingredients?.length>72)throw Error('Add a name and up to 48 steps.');
 return {title:raw.title.slice(0,150),yieldText:String(raw.recipeYield||raw.yield||raw.servings||"").slice(0,70),sourceUrl:https(raw.sourceUrl),source:https(raw.sourceUrl)?new URL(raw.sourceUrl).hostname:'Your instructions',
  publisherNotes:String(raw.publisherNotes||"").slice(0,1200),description:String(raw.description||"").slice(0,600),timings:raw.timings||{},ingredients:(raw.ingredients||[]).map(x=>[x.text]),media:raw.media||[],steps:raw.steps.map((s,i)=>({...s,sourceTip:s.tip||"",name:'Step '+(i+1),title:s.title||'Step '+(i+1),tip:s.tip||'Check the original instructions for timing and readiness.'}))}
}
export function create(recipe=sample){return {recipe,n:servings({recipe,n:2})??2,index:0,ready:[],missing:[],edit:{},timers:[],phase:'prep',note:'',swap:false}}
export function restore(raw){
 try{
  const s=JSON.parse(raw),r=s.recipe;
  if(!['prep','cook','finish'].includes(s.phase)||!Number.isInteger(s.index)||s.index<0||s.index>=r.steps.length||!Number.isInteger(s.n)||s.n<1||s.n>100||!Array.isArray(s.missing)||!s.edit||!Array.isArray(r.ingredients)||!r.ingredients.every(a=>typeof a[0]==='string')||!r.steps.every(a=>typeof a.text==='string'&&typeof a.title==='string')||!s.timers.every(t=>Number.isSafeInteger(t.end)&&typeof t.name==='string'&&Number.isInteger(t.index)))return null;
  if(r.sample)s.recipe=sample;
  if(s.changes&&Object.entries(s.changes).some(([i,o])=>!s.recipe.ingredients[i]||typeof o?.name!=='string'||typeof o.amount!=='string'||typeof o.original!=='string'||typeof o.note!=='string'))delete s.changes;
  if(s.proposal&&(!s.missing.includes(s.proposal.i)||!s.recipe.ingredients[s.proposal.i]||!Array.isArray(s.proposal.options)||typeof s.proposal.id!=='string'))delete s.proposal;
  s.ready=s.recipe.ingredients.flatMap((_,i)=>!s.missing.includes(i)&&(Array.isArray(s.ready)?s.ready.includes(i):r.sample&&swapName(s,i))?[i]:[]);
  if(!r.sample||s.phase!=='prep'||![1,2].includes(s.resumeAt))delete s.resumeAt;
  if(!s.pan||typeof s.pan!=='object'||Array.isArray(s.pan))delete s.pan;
  s.missing=s.missing.filter(i=>Number.isInteger(i)&&r.ingredients[i]);
  return restoreTimers(restorePrep(s))
 }catch{return null}
}
export function qty(n){
 const f=['','⅛','¼','⅜','½','⅝','¾','⅞'];
 return (Math.floor(n)||'')+f[Math.round((n%1)*8)]||String(n)
}
export function line(s,i){
 let [name,q,u]=s.recipe.ingredients[i];
 const applied=s.changes?.[i];
 if(applied)return applied.amount+' '+applied.name;
 if(s.edit?.[i])return s.recipe.sample?confirmedSwapLine(s,i)||s.edit[i]:s.edit[i];
 if(!s.recipe.sample)return name;
 name=preferred(s,i)||swapName(s,i)||name;
 const count=q*s.n/2;
 if(i===2&&count===1)u='clove';if(i===1&&count>1)name+='s';if(i===7&&count>1)u='handfuls';
 const amount=plannedAmount(s,i);
 return amount?amount+' '+name.toLowerCase():[qty(count),u,name.toLowerCase()].filter(Boolean).join(' ')
}
export function step(s){
 const st=s.recipe.steps[s.index];
 if(!s.recipe.sample)return resolveInstruction(s,st);
 const text=st.text.replace(/\{(\d+|w)\}/g,(_,k)=>k==='w'?String(parseInt(line(s,6),10)):line(s,+k));
 const notes=(st.items||[]).map(i=>s.changes?.[i]?.note).filter(Boolean);
 const resolved=panStep(s,{...st,text:[text,...new Set(notes)].join(' ')});
 if(s.portions&&s.index===1&&!s.pan?.oilIn)
  resolved.tip='Coat the pan lightly. '+resolved.tip;
 if(s.portions?.batches>1&&s.index<4){
  const batches=s.portions.batches;
  resolved.tip='Amounts are totals for '+batches+' batches. '+resolved.tip;
  if(!s.pan?.eggsIn)resolved.text='Split these totals across '+batches+' batches. '+resolved.text;
 }
 return resolved
}
const quantities=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];

// All three inputs share the same local rules. A question can be answered without a mutation.
export function checkCue(s,index=s?.index){
 if(!s?.recipe?.sample)return s?.recipe?.steps?.[index]?step({...s,index}).tip:'Check the food.';
 return ['Is the prep ready?','Is the onion soft and translucent?',s.pan?.eggsIn?'Are the whites and yolks firm?':'Does a spoon leave a trail that closes slowly?','Are the whites and yolks firm?','Is the heat off?'][index]||'Check the food.'
}
export function recap(s,now=Date.now()){
 if(!s)return 'Choose a recipe.';
 const first=s.timers.filter(t=>t.end<=now).sort((a,b)=>a.end-b.end)[0];
 const clocks=s.timers.length?timerSummary(s,now)+' ':'';
 if(first)return clocks+checkCue(s,first.index);
 if(s.phase==='prep')return s.recipe.title+(servings(s)?' for '+servings(s):'')+'. '+(checklist(s).remaining===0&&s.recipe.ingredients.length?checklistReceipt(s):s.missing.length?'Still open: '+s.missing.map(i=>line(s,i)).join(', ')+'.':'Check the ingredients, then start cooking.');
 if(s.phase==='finish')return clocks+'Cook complete. You can still ask about the result.';
 return clocks+'Step '+(s.index+1)+'. '+step(s).text
}
// Recovery is limited to a cook in progress. A saved recipe may still have
// phase 'finish' and belongs in the recipe book, never in this slot.
export function canResume(cook){
 if(!cook||cook.phase==='finish')return false;
 return cook.phase==='cook'||cook.phase==='prep'&&Boolean(
  !cook.recipe.sample||cook.n!==2||cook.ready.length||cook.missing.length||
  cook.omitted?.length||cook.timers.length||cook.resumeAt||cook.swap||
  cook.portions||cook.pouredOil||Object.keys(cook.edit).length||Object.keys(cook.changes||{}).length
 )
}
export function endRequest(raw,home){
 const q=normalizeCook(raw);
 if(home&&/^(?:end|dismiss|close) (?:the |my )?(?:old|previous|last) (?:cooking session|session|cook)$/.test(q))return true;
 return /^(?:end|close) (?:(?:my|the|this|our) )?(?:current )?(?:cooking session|session|cook)$/.test(q)
}
export function finalReport(s,raw){
 if(s?.phase!=='cook'||s.index!==s.recipe.steps.length-1)return false;
 const q=normalizeCook(raw).replace(/['’]/g,'');
 if(!s.recipe.sample&&/^(?:(?:i|ive|we|weve) )?served(?: it| dinner)?$/.test(q))return true;
 return /^(?:finish (?:cooking|recipe)|complete cooking|(?:(?:i am|im|we are|were|that is|thats|its|it is) )?(?:all )?(?:done|finished)(?: cooking| with (?:this|the last) step)?(?: what(?:s| is) next\??)?)$/.test(q)
}
export function journeyTurn(s,raw,now=Date.now()){
 if(!s||!raw?.trim())return;
 const q=normalizeCook(raw).replace(/\?$/,'');
 if(/^(?:where (?:was|am) i|where (?:were|are) we|catch me up|what did i miss|resume|recap|what step am i on)$/.test(q))return recap(s,now);
 if(/^(?:is (?:it|that) (?:done|ready)|are (?:they|we) (?:ready|done)|is it time)$/.test(q)&&s.phase==='cook'){
  const focus=s.timers.find(t=>t.index===s.index);
  return (focus?timer(s,'status',now,s.index)+' ':'')+checkCue(s);
 }
 if(s.recipe.sample&&/\b(?:oil|pan|skillet)\b.{0,20}\b(?:smoking|on fire)\b/.test(q))return 'Turn off the burner if it is safe to do so. Stop cooking and move away from danger.';
 if(finalReport(s,raw)){
  if(s.recipe.sample&&!s.pan?.eggsFirm)return 'Check both the whites and yolks. Say “both are firm” or “whites still clear”.';
  return command(s,'finish cooking',now,true)
 }
 if(s.phase==='prep'){
  // Commit an explicit pantry report before a linked request to cook, in
  // either order. Keep outstanding shortages and proposals intact.
  const exception=normalizeCook(raw).match(/^(.+?) (?:except(?: for)?|apart from) (?:the )?(.+)$/);
  if(exception&&(ingredientConfirmation(exception[1])||/^(?:i|we) have everything$/.test(exception[1]))){
   const key=ingredientKey(exception[2]);
   const hits=s.recipe.ingredients.flatMap(([name],i)=>key&&
    ingredientKey(swapName(s,i)||s.edit[i]||name)===key?[i]:[]);
   if(hits.length!==1||s.omitted?.includes(hits[0])||swapName(s,hits[0])||/[?？;]/.test(raw))
    return 'Which ingredient is missing? I left your checklist unchanged.';
   if(!s.missing.includes(hits[0]))mark(s,hits[0],'missing');
   return confirmRest(s)
  }
  const report=ingredientConfirmation(raw);
  if(report){
   const receipt=confirmRest(s);
   if(!report.start||s.missing.length||!s.recipe.ingredients.length)return receipt;
   const first=command(s,'start cooking',now);
   return s.phase==='cook'?checklistReceipt(s)+' '+first:first
  }
 }
 if(s.recipe.sample){
 const pantry=prepTurn(s,raw,now);
 if(pantry!==undefined)return pantry;
 const before={...s.pan},activeStep=s.index;
 const answer=panTurn(s,raw,now);
 if(answer!==undefined){
  const p=s.pan||{},resolved=[];
  for(const [index,flags] of [[1,['onionSoft','garlicIn','tomatoesIn','eggsIn']],[2,['sauceReady','eggsIn']],[3,['eggsFirm']]]){
   if(flags.some(k=>!before[k]&&p[k])){
    // A check left running on a different card stays independent.
    if(index!==activeStep&&s.timers.some(t=>t.index===index&&t.end>now))continue;
    const message=resolveCheck(s,index,now);
    if(message)resolved.push(message)
   }
  }
  return [answer,...resolved].join(' ')
 }
 }
 // A progress statement may end with a separate, explicit timer request.
 // Reuse the duration parser. Reject negation, ambiguity and multiple requests.
 if(s.phase==='cook'){
  const request=q.match(/^(.{1,130}?)\b(?:can|could|will) you (?:please )?((?:set|start) (?:a |the )?timer for (?:\d+|[a-z]+) (?:minutes?|seconds?))$/);
  if(request&&!/\b(?:timer|minutes?|seconds?|maybe|if|unless|or|instead|not|never|don't|dont|should|would|cancel|stop)\b|[?]/.test(request[1])&&
     /^(?:okay |ok |so )?(?:the |my |i |i've |we |it's |it |they )/.test(request[1])){
   const answer=timerQuery(s,request[2],now);
   if(answer!==undefined)return answer
  }
 }
 const timed=timerQuery(s,raw,now);
 if(timed!==undefined){
  const hits=s.timers.filter(t=>t.end<=now&&timed.includes(t.name+' timer ended'));
  const due=hits.length===1?hits[0]:null;
  return timed+(due&&/ago|ended|expired|just now/i.test(timed)?' '+checkCue(s,due.index):'')
 }

}
const dishWord=/^(?:sha[ck]+sh(?:u|oo|ou|o)k(?:a|ah)|shakshuca|shakshaka|shakshukha|shakshuka|शकशुका|शाकशुका|शक्शुका|ಶಕ್ಷುಕಾ)$/u;
export function suggestedDish(text){
 const q=String(text||'').normalize('NFKC').toLowerCase().replace(/[’']/g,'');
 if(/\b(no|not|dont|cant|cannot|avoid|instead|without|never|unavailable)\b/.test(q))return null;
 const a=/\bshak\s*sh(?:u|oo|ou)ka\b/.test(q),b=/\bguacamole\b/.test(q);
 return a===b?null:a?'sample':'guac'
}
export function homeIntent(raw,offer=null){
 const original=raw.normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[.,!?—-]+/g,' ').replace(/\s+/g,' ').trim();
 const q=original.replace(/^(?:(?:hey stir|hey|hi|hi stir|okay|ok|so|ah|uh|um|yes|yep|yeah|ya|sure|please|stir) )+/,'').replace(/ (?:please|today|tonight|now|for dinner|for lunch|for breakfast)$/,'');
 if(/^(?:yes|yeah|ya|yep|sure|ok|okay|sounds good|that one|go ahead|do it|try that|lets (?:try|cook|make|do|go with)(?: (?:that|it|this)(?: one)?)?|i want that one|lets get started)$/.test(q))return offer||'choices';
 if(/^(?:aap kya bana sakte hain|hum kya bana sakte hain|आज क्या बनाएं|what (?:can|should|could|shall|do) (?:we|i|you) (?:cook|make|try|have)|what(?:s| is) (?:on the menu|for dinner|available)|(?:show|give) me (?:some |the )?(?:recipes|options)|what are (?:my|our|the) options|menu|recipes|lets cook)$/.test(q))return 'choices';
 if(/^(?:resume|resume (?:my )?cook|continue cooking|pick up where i left off)$/.test(q))return 'resume';
 const choice=q.replace(/^(?:(?:lets|let us|we can|id like to|i want to|i would like to|can we|could we|i choose|ill have|ill take|how about|go with|well have|well do|try|open|start|cook|make|do|have|the|recipe for) )+/,'').replace(/ (?:recipe|it is)$/,'').replace(/ /g,'');
 if(dishWord.test(choice)||choice==='shakshukashakshuka'||/^(?:eggdish|eggsintomatosauce|eggone|eggrecipe)$/.test(choice))return 'sample';
 if(choice==='guacamole'||choice==='avocadodip')return 'guac';
 if(/^(?:one|1|numberone|number1|option1|optionone|first|firstone|firstdish|firstoption)$/.test(choice))return 'sample';
 if(/^(?:two|2|numbertwo|number2|option2|optiontwo|second|secondone|seconddish|secondoption)$/.test(choice))return 'guac';
 if(/^(?:lets|let us|try|open|start|cook|make|do)\b/.test(q))return 'choices';
 return null;
}



// Keep replacements separate from missing items. Only unresolved items block prep.
export const replacements={0:['butter','coconut oil','sunflower oil','canola oil','vegetable oil','avocado oil','groundnut oil','ghee'],1:['purple onion','red onion'],5:['fresh tomatoes'],7:['cilantro','coriander leaves']};
export function swapName(s,i){
 if(s.changes?.[i])return s.changes[i].name;
 const swap=s.swaps?.[i];
 return replacements[i]?.includes(swap)?swap:i===7&&s.swap?'coriander leaves':null
}
const names={3:{hindi:'smoked paprika',kannada:'smoked paprika'},4:{hindi:'ground jeera',kannada:'ground jeerige',english:'ground cumin'},7:{hindi:'hara dhaniya',kannada:'kottambari soppu'}};
export function preferred(s,i){
 if(i===7&&!swapName(s,7))return null;
 return names[i]?.[s.terms?.[i]]||null
}
export function normalizeCook(raw){
 return raw.toLowerCase().replace(/[’‘]/g,"'").replace(/[.,!।]+/g,' ').replace(/\s+/g,' ').trim()
 .replace(/^(?:(?:okay|ok|so|well|mhm|mm hmm|aha|yeah|uh|ah|hey|please|got it) )+/,'').replace(/ (?:please|then)$/,'');
}
const originals={0:'olive oil',1:'yellow onion',5:'(?:canned |chopped )?tomatoes',7:'parsley'};
export function mark(s,i,status){
 if(!Number.isInteger(i)||!s.recipe.ingredients[i])return;
 if(s.proposal?.i===i)delete s.proposal;
 if(s.proposals)delete s.proposals[i];
 if(s.omitted?.includes(i))s.omitted=s.omitted.filter(x=>x!==i);
 if(status!=='ready'&&s.changes)delete s.changes[i];
 s.ready=(s.ready||[]).filter(x=>x!==i);
 s.missing=s.missing.filter(x=>x!==i);
 if(status==='ready')s.ready.push(i);
 else {
  if(status==='missing')s.missing.push(i);
  if(s.swaps)delete s.swaps[i];
  if(i===7){s.swap=false;if(s.terms)delete s.terms[i]}
 }
}
// Fallback for an explicit report even when Live supplies only one intent,
// or no tool call. A start command alone never implies an inventory check.
export function ingredientConfirmation(raw){
 const q=normalizeCook(raw).replace(/^(?:(?:yes|yep|great|then|alright|okay|ok|yeah) )+/,'');
 if(!q||/[?？]/.test(q))return;
 const begin=/(?:^| )(?:(?:let's|lets|let us|we can|please|go ahead and) )?(?:start cooking|begin cooking|start cook|start|begin)(?: now)?(?: |$)/;
 const start=q.match(begin);
 if(start&&start.index!==0&&start.index+start[0].length!==q.length)return;
 let report=q;
 if(start){
  report=start.index===0?q.slice(start[0].length).replace(/^(?:(?:and|then|since|because|as) )+/,''):
    q.slice(0,start.index).replace(/(?: (?:and|so|then))+$/,'');
 }
 const words=report.replace(/^(?:i|we)(?:'ve| have)? (?:already )?(?:have got|have|got|checked off|checked|confirmed|gathered) /,'');
 const group=/^(?:everything else|(?:the )?rest(?: of (?:them|(?:the |my |our )?ingredients))?|(?:all (?:of )?)?(?:the |my |our )?(?:other|remaining) ingredients|all (?:of )?(?:the |my |our )?ingredients|all of them)$/;
 const ready=/^(?:(?:all )?(?:the )?(?:remaining |other )?ingredients|the rest of the ingredients|everything else) (?:are|is) (?:all )?(?:here|ready|checked|confirmed|accounted for)$/;
 if((words!==report&&group.test(words))||ready.test(report)||/^(?:check off|confirm|mark) (?:the )?(?:rest|all ingredients|remaining ingredients)(?: as ready)?$/.test(report))return {start:!!start}
}
export function checklist(s){
 const available=new Set(s.ready),missing=new Set(s.missing),skipped=new Set(s.omitted);
 let checked=0,remaining=0;
 const unchecked=[];
 s.recipe.ingredients.forEach((_,i)=>{
  if(skipped.has(i)||missing.has(i))return;
  if(available.has(i))checked++;
  else{
   remaining++;
   if(unchecked.length<5)unchecked.push(line(s,i).slice(0,72))
  }
 });
 const total=s.recipe.ingredients.length-skipped.size;
 return {total,checked,remaining,unchecked,missing:missing.size,skipped:skipped.size,allReady:total>0&&checked===total}
}
export function checklistReceipt(s){
 const {total,checked,remaining,allReady}=checklist(s);
 if(!total)return 'No ingredients are listed for this recipe.';
 if(allReady)return (total===1?'The ingredient is checked.':'All '+total+' ingredients checked.')+(s.phase==='prep'?' Say “start cooking” when you’re ready.':'');
 const open=s.missing.length?' Still missing '+s.missing.map(i=>line(s,i)).join(', ')+'.':'';
 return (remaining?checked+' of '+total+' ingredients checked.':checked?'Everything else is checked.':'No ingredients checked.')+open
}
export function confirmRest(s){
 if(s.phase==='prep')s.ready=s.recipe.ingredients.flatMap((_,i)=>s.missing.includes(i)?[]:[i]);
 return checklistReceipt(s)
}
function substitutions(s,q){
 if(/^i (?:don't|do not) have olive oil (?:can|should|could|may) i /.test(q))q="i don't have olive oil";
 q=q.replace(/^let's use olive oil (?:sorry|actually) /,"use ").replace(/^(?:a )?what about olive oil\? i don't have that(?: either)? (?:so )?(?:i'm going to use )?(?:i'll be using|i'm using|i'll use) /,"use ").replace(/ for shakshuka$/,'');
 for(const key of ['coconut oil','butter','coriander leaves']){
  for(const alias of pantry[key])if(alias!=='cilantro')q=q.replace(alias,key)
 }
 if(q.includes('?')||/\b(?:if|could|can|should|would|maybe|might|or|won't|do not use|don't use|not using)\b/.test(q))return;
 for(const [key,orig] of Object.entries(originals)){
  const i=Number(key),name=s.recipe.ingredients[i][0];
  const old=new RegExp("^(?:(?:i (?:don't|do not) have|i have no|i'm out of|missing) ("+orig+")|("+orig+") (?:is missing|is not there|isn't there|is unavailable))(?: also| though)?(?: but| and)?(?: (.+))?$").exec(q);
  const target=i<=1?'(?:'+replacements[i].join('|')+')' :i===5?'(?:whole )?fresh tomatoes':'(?:fresh )?(?:cilantro|coriander(?: leaves)?)';
  const declared=new RegExp("^(?:let's use|use|i(?:'m| am) (?:just )?(?:using|going to use)|i(?:'ll| will) (?:use|be using)|i (?:only )?have|i have only|i only have) ("+target+")(?: instead)?(?: of ("+orig+"))?$").exec(old?.[3]||q);
  const named=new RegExp("^swap "+orig+" for ("+target+")$").exec(q);
  if(!old&&!named&&!(declared&&(declared[2]||s.missing.includes(i)||/^(?:use|let's use|i'm using|i am using|i'll be using|i'll use|i will be using|i will use) /.test(q))))continue;
  if(old?.[3]&&!declared&&!(i===0&&old[3]==='only butter'))return 'Please confirm what you want to use instead of '+name+'.';
  s.missing=s.missing.filter(x=>x!==i);
  if(declared||named||old?.[3]==='only butter'){
   const using=i<=1?(declared?.[1]||named?.[1]||'butter'):i===5?'fresh tomatoes':q.includes('cilantro')?'cilantro':'coriander leaves';
   if(s.changes)delete s.changes[i];
   (s.swaps??={})[i]=using;
   if(i===7)s.swap=true;
   mark(s,i,'ready');
   return 'Using '+line(s,i)+' instead of '+name+'.'+(i===5?' Chop the fresh tomatoes before adding them.':'')
  }
  if(swapName(s,i))return 'Already using '+line(s,i)+' instead of '+name+'.';
  mark(s,i,'missing');return name+' missing. What would you like to use instead?'
 }
 if(s.missing.includes(0)&&/^(?:let's )?use barter$/.test(q))return 'Did you mean butter? Say “use butter” to confirm.';
 if(s.missing.length&&/^(?:let's use|use|i'm using|i'll be using|i'll use|swap) /.test(q))return 'I couldn’t save that swap. Choose Resolve missing ingredient to review your options.'
}
export function updateCook(s,raw,now=Date.now()){
 if(!s||s.phase==='finish')return;
 let q=normalizeCook(raw).replace(/^(?:and |then |a (?=i don't have ))+/,'').replace(/ (?:okay|ok)$/,'');

 if(s.phase==='prep'&&/^(?:i have|found|missing|i don't have) /.test(q)&&!q.includes('?')){
  const ref=q.replace(/^(?:i have|found|missing|i don't have) (?:the )?/,'');
  const pos=s.recipe.ingredients.flatMap(([name],i)=>ingredientKey(s.recipe.sample?name:line(s,i))===ingredientKey(ref)?[i]:[]);
  if(pos.length===1&&!(s.recipe.sample&&[0,1,5,7].includes(pos[0]))){
   const i=pos[0],missing=/^(?:missing|i don't)/.test(q);
   mark(s,i,missing?'missing':'ready');return line(s,i)+(missing?' missing.':' ready.')
  }
 }
 if(s.recipe.sample){
  // A tentative replacement is a suggestion, not a confirmed decision.
  if(s.phase==='prep'&&/^i (?:don't|do not) have (?:the )?yellow onion\b/.test(q)&&/\b(?:purple|red) (?:ones?|onions?)\b/.test(q)&&!/\b(?:i'll use|i'm using)\b/.test(q)){
   mark(s,1,'missing');return 'Yellow onion missing. Choose a replacement or say “use purple onion” to confirm.'
  }
  q=q.replace(/^(i (?:don't|do not) have|i have) the /,'$1 ');
  if(/^(?:use|i have|i'll use|i'm using) (?:red|purple) onions$/.test(q))q=q.slice(0,-1);
  const resume=q.match(/^(?:please )?(?:continue|resume|pick up) (?:at|from) (?:the )?(onion|sauce)(?: step)?$/);
  const done=/^(?:(?:my |the )?onions (?:are|have turned) (?:soft and )?translucent|(?:now )?(?:it's|they're) soft and translucent)(?: (?:now|what do i do|what's next))*\??$/.test(q)&&!q.endsWith('translucent?')||
    /^we were cooking and i had put in the onions into the oil on the pan now it's soft and translucent (?:it's almost browning now )?what do i do\??$/.test(q);
  const added=/^(?:it's done )?(?:the |my )?onions are in(?: the pan)?$/.test(q);
  if(resume||done||added){
   const target=resume?(resume[1]==='sauce'?2:1):done?2:1;
   if(s.phase==='prep'&&(!resume||s.missing.length)){
    s.resumeAt=target;
    return (s.missing.length?'Still missing '+s.missing.map(i=>line(s,i)).join(', ')+'. Resolve that first. ':'')+'Say “continue from the '+(target===1?'onion':'sauce')+' step” to resume.'
   }
   if(!resume&&s.index>=target)return step(s).text;
   if(!resume&&s.index+1<target)return 'Say “continue from the sauce step” to confirm where you are.';
   delete s.resumeAt;delete s.durationHint;s.phase='cook';s.index=target;return step(s).text
  }
  if(s.phase==='cook'&&s.index===1&&/^(?:aap kya )?what(?:'s| is) next after adding the onions\??$/.test(q))return step(s).tip+' When ready, say “the onions are translucent”.';
 }
 if(s.phase==='cook'&&/\btimer\b/.test(q)&&/\b(?:or|between|either|maybe)\b|\d\s*[-–]\s*\d/.test(q))return 'How long should the timer run? Give one duration.';
 if(s.phase==='cook'&&/^(?:(?:jack|stir) )?(?:(?:can|could|will) you )?(?:set|start|initiate) (?:a |the )?timer(?: for (?:\d+|[a-z]+) (?:minutes?|seconds?))?\??$/.test(q)){
  const duration=q.match(/ for ([a-z0-9]+ (?:minutes?|seconds?))/);
  if(duration)return timerQuery(s,'set a timer for '+duration[1],now);
  if(s.durationHint?.step===s.index&&s.durationHint.seconds>0&&now>=s.durationHint.at&&now-s.durationHint.at<=150000)return timer(s,'start',now,s.index,s.durationHint.seconds);
  if(q.includes('you ')||q.includes('a timer'))return 'How long should I set the timer for?'
 }
 q=q.replace(/^(let's |let us )?go ahead and start cooking$/,'start cooking').replace(/^let's start$/,'start cooking');
 const start=/^(?:let's |let us |we can |i'm ready to )?(?:start cooking|start cook|begin cooking|begin|start cooking now)$/.test(q);
 const next=/^(?:let's |let us )?(?:go to|move on to|move to|go on to) (?:the )?next step$/.test(q)||/^(?:that's|that is|it's|it is|i'm|i am|i'm that's) done (?:what's next|what is next|what do i do(?: now)?)\??$/.test(q);
 if((start&&s.phase==='prep')||next){
  if(s.phase==='prep'){
   if(s.missing.length)return 'Still missing '+s.missing.map(i=>line(s,i)).join(', ')+'. Choose a replacement before cooking.';
   delete s.resumeAt;s.phase='cook';s.index=0;return step(s).text
  }
  return command(s,'next',now)
 }
 if(/^(?:(?:can|could|will) you )?(?:set|start) (?:a |the )?timer for (?:that|it)\??$/.test(q)){
  const hint=s.durationHint;
  if(s.phase!=='cook'||!hint||hint.step!==s.index||!(hint.seconds>0)||now<hint.at||now-hint.at>150000)return 'How long should I set the timer for? Say “set a timer for three minutes”, for example.';
  return timer(s,'start',now,s.index,hint.seconds)
 }
 if(!s.recipe.sample)return;
 if(/^(?:i have|found|use|switch back to) (?:the )?(?:olive oil|yellow onion|parsley|chopped tomatoes)(?: again| after all)?$/.test(q)){
  const i=q.includes('olive oil')?0:q.includes('yellow onion')?1:q.includes('parsley')?7:5;
  if(s.swaps)delete s.swaps[i];
  if(s.changes)delete s.changes[i];
  if(i===7)s.swap=false;
  mark(s,i,'ready');
  return 'Using '+line(s,i)+'.'
 }
 const change=substitutions(s,q);if(change)return change;
 if(s.phase==='prep'&&/^i have (?:sunflower oil|coconut oil|purple onion|red onion|coriander leaves)$/.test(q)){
  const item=q.slice(7),i=Number(Object.keys(replacements).find(k=>replacements[k].includes(item)));
  if(swapName(s,i)===item){mark(s,i,'ready');return 'Using '+line(s,i)+'.'}
  return 'Say “use '+item+'” to replace '+s.recipe.ingredients[i][0]+'.'
 }
 if(s.phase==='cook'&&s.index===1&&/^how long.*\bonions?\??$/.test(q)){
  s.durationHint={step:s.index,seconds:300,at:now};return 'About five minutes, until the onion is soft and translucent.'
 }
 const refs=[ /\bpaprika\b/.test(q)?3:null,/\b(?:cumin|jeera|jira|jeerige)\b/.test(q)?4:null,/\b(?:parsley|cilantro|coriander|dhaniya)\b/.test(q)?7:null].filter(i=>i!==null);
 if(refs.includes(4)&&/seeds|whole|sabut/.test(q))return "This recipe uses ground cumin (jeera powder). Whole seeds are a different form.";
 if(refs.length&&/^(?:what|how|tell|call)/.test(q))s.termFocus=refs;
 const lang=q.match(/\b(?:in |call it |call that |use )(hindi|kannada|english)\b/)?.[1];
 if(lang&&/^(?:what|how|and in|in |tell me|call |use )/.test(q)){
  const focus=refs.length?refs:/\b(?:it|that|these|them)\b|^(?:and )?in /.test(q)?s.termFocus||[]:[];
  const messages=[];
  for(const i of focus){
   if(i===7&&!swapName(s,7)||!names[i]?.[lang])continue;
   (s.terms??={})[i]=lang;
   messages.push(i===3?'Keep the name smoked paprika. Do not substitute chilli powder.':s.recipe.ingredients[i][0]+' is '+preferred(s,i)+'. Use '+preferred(s,i)+' from now on.')
  }
  if(messages.length)return messages.join(' ')
 }
}

export function command(s,raw,now=Date.now(),checked=false){
 if(!checked){const result=journeyTurn(s,raw,now)??updateCook(s,raw,now);if(result)return result}
 const q=raw.toLowerCase().trim().replace(/[.!।]+$/,'').replace(/^please /,'');
 const st=step(s),nav=cookNavigation(q);
 const amount=q.match(/^(?:serves?|for|set servings to) (one|two|three|four|five|six|seven|eight|[1-8])(?: people| servings?)?$/);
 if(amount&&s.recipe.sample)return resizePlan(s,Number(amount[1])||quantities.indexOf(amount[1]));
 const ids=s.recipe.ingredients.map(([name],i)=>ingredientKey(s.recipe.sample?(swapName(s,i)||name):line(s,i)));
 const exact=matchIngredient(q,ids);
 if(exact?.length>1 && /^(?:how much|how many|missing|i have|i don't have|found)/.test(q))return 'Which one do you mean? '+exact.map(i=>line(s,i)).join(' or ')+'?';
 if(exact?.length===1&&/^(what is|what's|what do you call) /.test(q)&&pantry[ids[exact[0]]]?.length)return line(s,exact[0])+' is also called '+pantry[ids[exact[0]]].slice(0,3).join(', ')+'.';
 const matches=exact??s.recipe.ingredients.flatMap(([name,,,,hi],i)=>{
  const key=name.toLowerCase().split(' ').at(-1).replace(/oes$/,'o').replace(/s$/,'');
  return (s.recipe.sample&&(i===4&&/\b(?:jeera|jeerige)\b/.test(q)||swapName(s,i)&&q.includes(swapName(s,i)))||key.length>2&&q.includes(key)||hi&&q.includes(hi)||i===7&&s.swap&&q.includes('coriander'))?[i]:[]
 });
 if(/^(how much time|कितना समय)/.test(q))return command(s,'time left',now);
 if(/^(how (much|many)|what quantity|कितन|.* कितन|kitn)/.test(q))return matches.length?matches.map(i=>line(s,i)).join(', '):'Which ingredient? Say its name with the question.';
 if(/^(time left|how much time is left|how long is left|timers|समय|कितना समय बचा है)\??$/.test(q))return timerSummary(s,now);
 if(s.phase==='cook'&&(/^(where was i|where am i|what now|resume|what step am i on)\??$/.test(q)||nav==='repeat'))return 'Step '+(s.index+1)+'. '+st.text;
 if(s.phase==='cook'&&/^(how soft|how thick|how do i know|what should it look like|is it ready|help|tip|कैसा दिखना चाहिए)\??$/.test(q))return st.tip;
 if(s.phase==='prep'){
  if(/^(missing |i don't have |i have |found )/.test(q)&&matches.length===1&&!/[?？]|\b(?:except|apart from|without|but not|not yet)\b/.test(q)){
   const i=matches[0];mark(s,i,/^(missing|i don't)/.test(q)?'missing':'ready');
   return line(s,i)+(s.missing.includes(i)?' missing.':' ready.')
  }
  if(s.recipe.sample&&s.missing.includes(7)&&/^(use coriander|swap parsley for coriander)$/.test(q)){s.swap=true;mark(s,7,'ready');return 'Using fresh coriander instead of parsley.'}
  if(/^(start cooking|start cook|begin|शुरू करो)$/.test(q)){
   if(s.missing.length)return 'Still missing '+s.missing.map(i=>line(s,i)).join(', ')+'.';
   delete s.resumeAt;s.phase='cook';return st.text
  }
  if(q==='ingredients')return s.recipe.ingredients.flatMap((_,i)=>s.omitted?.includes(i)?[]:[line(s,i)]).join(', ');
  return 'Say “start cooking” when everything is ready.'
 }
 if(s.phase!=='cook')return 'Your cook is complete.';
 if(nav==='next'||nav==='previous step'){
  const next=s.index+(nav==='next'?1:-1);
  if(next<0||next>=s.recipe.steps.length)return next<0?'Already at the first step.':'Last step. Say “finish cooking” when ready.';
  s.index=next;delete s.timerEdit;return step(s).text
 }

 if(/^(start (the )?timer|timer|टाइमर शुरू करो|start [a-z]+ timer)$/.test(q)){
  if(!['timer','start timer','start the timer','टाइमर शुरू करो','start '+st.name.toLowerCase()+' timer'].includes(q))return 'Which timer? You’re on '+st.name+'.';
  return timer(s,'start',now)
 }
 const adjust=q.match(/^(add (?:one|1|a) minute|stop timer|clear timer)(?: (?:to )?([a-z]+))?$/);
 if(adjust){
  const m=s.timers.filter(t=>!adjust[2]||t.name.toLowerCase()===adjust[2]);return m.length===1?timer(s,q.startsWith('add')?'add':'done',now,m[0].index) : m.length>1?'Which timer do you mean? '+m.map(t=>t.name).join(' or ')+'?':'Choose a timer by name or tap its controls.'
 }
 if(q==='finish cooking'&&s.index!==s.recipe.steps.length-1)return 'You are still on step '+(s.index+1)+' of '+s.recipe.steps.length+'. '+st.text;
 if(q==='finish cooking'&&s.index===s.recipe.steps.length-1){
  if(s.timers.length)return 'Check and clear the remaining timers before finishing.';
  s.phase='finish';return 'Cook complete. Save a note for next time.'
 }
 return 'I kept your place. Try “repeat”, “how soft” or “next step”.'
}

// Accept one unambiguous time from the most recent reply. A range clears any old hint.
export function replyDuration(raw){
 const q=raw.toLowerCase().replace(/[–—-]/g,' ');
 if(!/\b(?:seconds?|minutes?)\b/.test(q))return null;
 const hits=[...q.matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|a) (seconds?|minutes?)\b/g)];
 if(hits.length!==1||/\b(?:or|between|half|another|remaining|timer|set|left|not|instead|quarter)\b|[.,]\d|(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:to|through|and)\s+)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:minutes?|seconds?)/.test(q))return 0;
 const [,amount,unit]=hits[0];
 const n=amount==='a'?1:Number(amount)||quantities.indexOf(amount);
 return n>0&&n<=120?n*(unit.startsWith('minute')?60:1):0
}
