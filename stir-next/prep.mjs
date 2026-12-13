import {optionalItem,plannedAmount} from './quantity21.mjs';
// Locally answer well-defined Shakshuka requests even when a voice provider is down.
// Unknown recipes keep their original quantities and the existing guided editor.
import {ingredientConfirmation,confirmRest,previewPortions,applyPortions,line, step, mark, qty, swapName, replacements} from './plan.mjs';
import {missing, choose, validOption} from './intent.mjs';

const numbers='zero one two three four five six seven eight'.split(' ');
const count=word=>Number(word)||numbers.indexOf(word);
const clean=t=>String(t).toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const absent=(s,i)=>s.missing.includes(i);
const skipped=s=>Array.isArray(s.omitted)&&s.omitted.includes(7);
const hasOil=s=>s.pan?.oilIn===true;
const original=(s,i)=>s.recipe.ingredients[i][0].toLowerCase();
const amounts=(s,i,n=s.n)=>{
 if(n===s.n&&plannedAmount(s,i))return plannedAmount(s,i);
 const [,q,u]=s.recipe.ingredients[i];const amount=q*n/2;
 const unit=i===7&&amount>1?'handfuls':i===2&&amount===1?'clove':u;
 return [qty(amount),unit].filter(Boolean).join(' ');
};
const localChoices={
 0:['sunflower oil','canola oil'],1:['red onion','purple onion'],5:['fresh tomatoes'],7:['coriander leaves']
};
const notes={
 'sunflower oil':'A neutral oil for softening the onion.',
 'canola oil':'A mild oil for the onion.',
 'coriander leaves':'Use fresh leaves for a different flavour.',
 'fresh tomatoes':'Chop them first. Watch the sauce thickness as they simmer.'
};
function option(s,i,name){
 return {name,amount:amounts(s,i),note:notes[name]||''};
}
export function prepOptions(s,i){
 if(!s?.recipe?.sample||s.phase!=='prep')return [];
 return (localChoices[i]||[]).map(name=>option(s,i,name));
}

// Relink the active voice offer to its per-item entry after JSON storage.
// Drop stale and invalid entries so a late answer cannot choose the wrong swap.
export function restorePrep(s){
 if(s.recipe.sample&&skipped(s)){
  s.omitted=[7];s.missing=s.missing.filter(i=>i!==7);
  if(!s.ready.includes(7))s.ready.push(7);
  if(s.changes)delete s.changes[7];
  if(s.swaps)delete s.swaps[7];
  s.swap=false;
 }else if(!s.recipe.sample&&Array.isArray(s.omitted)){
  s.omitted=[...new Set(s.omitted.filter(i=>Number.isInteger(i)&&optionalItem(s,i)&&s.ready.includes(i)&&!s.missing.includes(i)&&!swapName(s,i)))];
 }else delete s.omitted;
 const entries={},active=s.proposal;
 if(s.phase==='prep'){
  for(const i of s.missing){
   const p=active?.i===i?active:s.proposals?.[i];
   if(!Number.isInteger(i)||!s.recipe.ingredients[i]||p?.i!==i||typeof p.id!=='string'||!p.id||p.id.length>80||!Array.isArray(p.options))continue;
   const options=p.options.filter(validOption).slice(0,3);
   entries[i]={i,id:p.id,options};
   if(p.namedOnly)entries[i].namedOnly=true;
   if(typeof p.advice==='string')entries[i].advice=p.advice.slice(0,300);
  }
 }
 if(Object.keys(entries).length)s.proposals=entries;else delete s.proposals;
 if(active&&entries[active.i]?.id===active.id)s.proposal=entries[active.i];else delete s.proposal;
 return s;
}
function clearChoice(s,i){
 if(s.proposals)delete s.proposals[i];
 if(s.proposal?.i===i)delete s.proposal;
 if(i===7)delete s.omitted;
}
export function skipGarnish(s){
 if(!s?.recipe?.sample||s.phase==='finish')return 'Check the recipe before omitting an ingredient.';
 if(skipped(s))return 'Parsley is already out.';
 mark(s,7,'unchecked');clearChoice(s,7);mark(s,7,'ready');s.omitted=[7];
 delete s.prepFocus;
 return 'Parsley skipped.';
}

// Opaque measures (e.g. "to taste", a range, or an adjusted amount set by the
// cook) need a review instead of a silent conversion to a different unit.
function resized(s,change,i,n){
 if(change.amount===amounts(s,i,change.servings||s.n))return amounts(s,i,n);
 const a=change.amount.match(/^(\d+(?:\.\d+)?)(?:\s+)(g|ml|tsp|tbsp|cups?|handfuls?)$/i);
 if(!a)return;
 const v=Number(a[1])*n/(change.servings||s.n);
 if(!Number.isFinite(v)||v<=0||v>=100000||Math.abs(Math.round(v*8)-v*8)>1e-6)return;
 return qty(v)+' '+a[2];
}
export function resizePlan(s,n){
 if(!s?.recipe?.sample)return 'This guide keeps the source amounts. Check its original yield before scaling.';
 if(s.phase!=='prep'||hasOil(s))return 'Keep what’s already in the pan. I can compare amounts without changing your cook.';
 if(!Number.isInteger(n)||n<1||n>100)return 'Choose a serving count from one to 100.';
 if(n===s.n)return 'Already set for '+n+'.';
 const plan=previewPortions(s,n);
 if(!plan.ok)return plan.error;
 if(!applyPortions(s,plan))return 'Review the amounts again before changing the servings.';
 return 'Serves '+n+'. '+line(s,6)+' and '+line(s,5)+'.'+
   (n>3?' Check that the eggs fit your pan. Split into batches if needed.':'');
}

const aliases={'sunflower':'sunflower oil','coriander':'coriander leaves','cilantro':'coriander leaves','fresh coriander':'coriander leaves','fresh coriander leaves':'coriander leaves','fresh cilantro':'coriander leaves','fresh tomato':'fresh tomatoes'};
function identify(text){
 const term=text.replace(/^(?:the |some |refined )/,'').replace(/ instead$/,'').trim();
 const name=aliases[term]||term;
 const key=Object.keys(replacements).find(k=>replacements[k].includes(name));
 if(key!=null)return {i:Number(key),name};
}
function propose(s,i,name){
 const choices=name?[option(s,i,name)]:prepOptions(s,i);
 const old=s.proposals?.[i];
 if(!name&&old&&absent(s,i)&&old.options.length){
  s.proposal=old;return old;
 }
 const p=missing(s,i,choices);
 if((i===7&&!name)||choices.length!==1)p.namedOnly=true;
 return p;
}
function explain(s,p){
 const i=p.i,o=p.options[0];
 if(!o)return 'What do you have instead of '+original(s,i)+'? You can also enter a substitute and amount.';
 if(i===7&&(!p.id||p.namedOnly))return 'Parsley is just a garnish. Skip it, or use '+o.amount+' '+o.name+' for a different flavour.';
 if(i===0&&p.options.length>1)return 'For '+s.n+', try '+p.options.map(a=>a.amount+' '+a.name).join(' or ')+' for the onion. Which do you have?';
 return 'Use '+o.amount+' '+o.name+' instead of '+original(s,i)+' for '+s.n+'?';
}
function applyChoice(s,i,name){
 if(i===0&&hasOil(s))return 'You’ve already added oil. Don’t pour more to change the plan.';
 if(s.changes)delete s.changes[i];
 if(s.swaps)delete s.swaps[i];
 if(i===7){s.swap=false;if(s.terms)delete s.terms[i]}
 clearChoice(s,i);
 if(name!==original(s,i)){
  (s.swaps??={})[i]=name;
  if(i===7)s.swap=true;
 }
 mark(s,i,'ready');
 return 'Using '+line(s,i)+'.'+(name==='fresh tomatoes'?' Chop them first and check how thick the sauce gets.':'');
}
function openIssues(s){
 if(!s.missing.length)return '';
 if(absent(s,0)){
  const choices=s.proposals?.[0]?.options||[];
  return choices.length?' For the onion, choose '+choices.map(o=>o.name).join(' or ')+', or tell me what you have.':' What oil can you use for the onion?';
 }
 if(s.missing.length===1&&absent(s,7))return ' Use fresh coriander or say “skip parsley”.';
 return ' Still needed: '+s.missing.map(i=>line(s,i)).join(', ')+'.';
}
function start(s){
 if(absent(s,7))skipGarnish(s);
 if(s.missing.length){
  const prep=absent(s,1)&&absent(s,2)?'Set out a pan and lid first.':absent(s,1)?'You can mince the garlic first.':absent(s,2)?'You can dice the onion first.':'You can prep the onion and garlic first.';
  return prep+' Keep the heat off.'+openIssues(s);
 }
 s.phase='cook';s.index=0;delete s.resumeAt;delete s.proposal;delete s.proposals;
 return step(s).text;
}


function amountAnswer(s,q){
 const target=q.match(/\b(?:for|if|serving)\s+([1-8]|one|two|three|four|five|six|seven|eight)\b/);
 if(/^how (?:many|much)\b/.test(q)&&target&&!/\b(?:timer|minutes?|hours?|seconds?|time)\b/.test(q)){
  const n=count(target[1]);
  const refs=[/\boil\b/,/\bonions?\b/,/\bgarlic\b/,/\bpaprika\b/,/\b(?:cumin|jeera)\b/,/\btomato(?:es)?\b/,/\beggs?\b/,/\b(?:parsley|coriander|cilantro)\b/,/\bsalt\b/]
   .flatMap((re,i)=>re.test(q)?[i]:[]);
  if(refs.length!==1)return;
  const i=refs[0],change=s.changes?.[i];
  if(i===7&&skipped(s))return 'Parsley is out of this cook. It’s optional.';
  if(n===s.n)return 'For '+n+', '+line(s,i)+'.';
  const projected=previewPortions(s,n);
  if(projected.ok)return 'For '+n+', '+projected.rows[i].after+'. Your cook still serves '+s.n+'.';
  const amount=change?resized(s,change,i,n):amounts(s,i,n);
  if(!amount)return 'The adjusted amount needs a check. Your plan still serves '+s.n+'.';
  const name=change?.name||swapName(s,i)||original(s,i);
  return 'For '+n+', '+amount+' '+name+'.'+(n!==s.n?' Your cook still serves '+s.n+'.':'');
 }
 if(/^(?:how much salt is too much|how much salt should i (?:add|use)|is that too much salt)$/.test(q))
  return 'For '+s.n+', start with less than '+amounts(s,8)+' of salt. Taste the sauce before adding more.';
 const challenge=/^(?:isn'?t that (?:a lot|too much)|is that (?:a lot|too much)|why (?:that|so) much|how much again)(?: of oil| oil)?$/.test(q);
 if(challenge){
  const i=/\boil\b/.test(q)?0:s.proposal?.i??s.prepFocus;
  if(i===0){
   const oil=s.proposal?.i===0?s.proposal.options[0]:null;
   return (oil?oil.amount+' '+oil.name:line(s,0))+(s.n===2?' is the recipe amount for two.':' is the scaled amount for '+s.n+'.')+
    (hasOil(s)?' Oil is already in the pan. Don’t add it twice.':s.n>3?' Are you still cooking for '+s.n+'? Check how many pans you’ll use.':' You only need a thin coating for the onion. Have you poured any yet?');
  }
  if(i===7)return 'The herbs are optional. A little for garnish is fine, or say “skip parsley”.';
  if(Number.isInteger(i)&&s.recipe.ingredients[i])return line(s,i)+' for '+s.n+'.';
  return 'Which amount do you mean? Your plan serves '+s.n+'.';
 }
 if(/^how much (?:olive |sunflower )?oil(?: do i (?:use|need)| again)?$/.test(q)){
  const option=s.proposals?.[0]?.options?.[0];
  return (option?option.amount+' '+option.name:line(s,0))+' for '+s.n+'.'+(hasOil(s)?' You’ve already poured oil.':' Just coat the pan for the onion.');
 }
}

function act(s,raw){
 const question=/\?\s*$/.test(raw);
 const q=raw.replace(/[?!.]+$/,'').trim().replace(/^(?:please |(?:and )?then |(?:okay|ok|yes|yeah|ya|well|so|uh|actually) )+/,'').replace(/ (please|now)$/,'');
 const amount=amountAnswer(s,q);
 if(amount){
  // A subsequent “yes” could now mean “yes, I poured it”, not “accept this swap”.
  if(s.proposal&&/poured|still cooking|which amount/i.test(amount))s.proposal.namedOnly=true;
  return amount;
 }
 if(s.phase!=='prep')return;
 if(/^(?:what|which|are there|is there|any).+\b(?:instead of|replace|alternative to|substitute for|in place of|replacement for|swap for) (?:the )?(?:olive oil|parsley|canned tomatoes|chopped tomatoes)$/.test(q)){
  const i=q.endsWith('parsley')?7:q.endsWith('oil')?0:5;
  return explain(s,{i,options:prepOptions(s,i)});
 }
 if(!question&&s.proposal&&/^(?:ya|yes|go ahead|yeah|yep|sure|okay|ok|haan)$/.test(q)){
  const p=s.proposal;
  if(p.namedOnly||p.options.length!==1)return 'Please name the ingredient you want to use.'+openIssues(s);
  return choose(s,p.id,0);
 }
 if(/^(?:what (?:can|could|should) i use(?: instead)?|any (?:other )?(?:options|alternatives)|what are my options|what else can i use)$/.test(q)&&s.proposal)return explain(s,s.proposal);
 if(/\b(?:coriander powder|ground coriander|coriander seeds)\b/.test(q)&&/\b(?:instead|same|parsley|use|have|only|got)\b/.test(q))return 'The garnish swap uses fresh leaves, not powder or seeds. You can skip parsley.';
 if(/^(?:can|could|should|may) (?:we|i) (?:skip|omit|leave out) (?:the )?(?:parsley|garnish)$/.test(q))return 'Yes, parsley is a garnish. Say “skip parsley” to leave it out.';
 const advice=q.match(/^(?:can|could|should|may) (?:we|i) (?:use|try) (.+?)(?: instead(?: of .+)?)?$/);
 if(advice){
  const alt=identify(advice[1]);
  if(alt&&(!/ instead of /.test(q)||q.endsWith(original(s,alt.i))||alt.i===5&&/tomatoes$/.test(q)))return 'For '+s.n+', '+amounts(s,alt.i)+' '+alt.name+' works here. '+(notes[alt.name]||'The flavour may change.')+' Say “use '+alt.name+'” to switch.';
 }
 const source=q.match(/^(?:i (?:don't|dont|do not) have|i(?:'m| am) out of|i have no|no|missing|we (?:don't|dont|do not) have|i ran out of) (?:the |any )?(olive oil|oil|parsley|yellow onion|onions?|(?:(?:canned|chopped) )?tomatoes)(?: (?:either|too|also|left))?(?: (.*))?$/);
 if(source&&(!question||/^(?:i |we |i'm |missing )/.test(q))){
  const i=/oil/.test(source[1])?0:source[1]==='parsley'?7:/onion/.test(source[1])?1:5;
  if(i===7&&skipped(s))return 'Parsley is already out.';
  if(i===0&&hasOil(s))return 'There’s already oil in the pan. Don’t add it twice.';
  if(swapName(s,i))return 'Your plan already uses '+line(s,i)+'.';
  const rest=(source[2]||'').replace(/^(?:but |and )/,'');
  const alt=identify(rest.replace(/^(?:(?:i think )?i (?:might |may |only )?have |i've got |(?:can|could|should) i use |what about )/,''));
  s.prepFocus=i;
  return explain(s,propose(s,i,alt?.i===i?alt.name:undefined));
 }
 if(question||/^(?:if|what if|suppose|do i|would|should|could|can|may|why|how|is)\b/.test(q))return;
 const maybe=q.match(/^(?:maybe|i might|we might|i could) (?:use |try )?(.+)$/);
 if(maybe){
  const alt=identify(maybe[1]);
  if(alt){
   if(absent(s,alt.i))return explain(s,propose(s,alt.i,alt.name));
   return 'Say “use '+alt.name+'” to confirm that change.';
  }
 }
 if(/^(?:skip|omit|leave out|forget|remove|go without|don't use|do not use) (?:the )?(?:parsley|garnish|herbs?)$/.test(q))return skipGarnish(s)+openIssues(s);
 if(ingredientConfirmation(q)?.start===false)return confirmRest(s);
 const servings=q.match(/^(?:serves?|for|make (?:that|it)(?: for)?|change (?:the )?(?:servings|portions) to|set servings to|we(?:'re| are)(?: cooking for)?|i(?:'m| am) cooking for) (one|two|three|four|five|six|seven|eight|[1-8])(?: people| servings?| portions?)?$/);
 if(servings)return resizePlan(s,count(servings[1]));
 const have=q.match(/^(?:(?:i think )?(?:i|we) (?:only |might |may )?have(?: only)?|i've got|i found|found) (.+)$/);
 if(have){
  const alt=identify(have[1]);
  if(alt){
   if(swapName(s,alt.i)===alt.name)return 'Already using '+line(s,alt.i)+'.';
   if(!absent(s,alt.i))return 'You could use '+amounts(s,alt.i)+' '+alt.name+'. Say “use '+alt.name+'” to switch.';
   s.prepFocus=alt.i;
   return explain(s,propose(s,alt.i,alt.name));
  }
  if(/^(?:the )?(olive oil|parsley|yellow onion|chopped tomatoes)(?: after all)?$/.test(have[1])&&!/\b(?:think|might|may)\b/.test(q)){
   const i=[0,1,5,7].find(i=>have[1].includes(original(s,i)));
   if(swapName(s,i)||i===7&&skipped(s))return 'Keep the current choice, or say “use '+original(s,i)+'” to switch back.';
   return applyChoice(s,i,original(s,i));
  }
 }
 const poured=q.match(/^(?:i(?:'ve| have)? )?(?:already )?(?:used|added|poured|put in) (?:the )?(?:(\d+(?:\.\d+)?|one|two|some|a) (tablespoons?|teaspoons?|tbsp|tsp|ml)(?: of)? )?(oil|(?:olive|sunflower|canola|vegetable|coconut|groundnut|avocado) oil)(?: (?:already|in|in the pan|into the pan))?$/);
 if(poured){
  const name=poured[3]==='oil'?swapName(s,0)||'oil':poured[3];
  if(name!=='oil'&&!hasOil(s))applyChoice(s,0,name);
  else{mark(s,0,'ready');clearChoice(s,0)}
  (s.pan??={}).oilIn=true;
  s.pouredOil={name,amount:poured[1]?poured[1]+' '+poured[2]:''};
  return 'Oil is already in the pan. Don’t add it again. Is the onion in yet?';
 }
 const use=q.match(/^(?:use|choose|switch (?:back )?to|let's use|lets use|i(?:'m| am) using|i(?:'ll| will) (?:use|be using)|go (?:ahead )?with) (.+?)(?: instead(?: of (?:the )?(.+))?)?$/);
 if(use){
  const alt=identify(use[1]);
  if(alt){
   if(use[2]&&use[2]!==original(s,alt.i)&&!(alt.i===5&&/^(?:canned )?tomatoes$/.test(use[2])))return 'Which ingredient should that replace?';
   s.prepFocus=alt.i;
   return applyChoice(s,alt.i,alt.name);
  }
  const i=[0,1,5,7].find(i=>use[1].replace(/^the /,'')===original(s,i));
  if(i!=null&&!use[2])return applyChoice(s,i,original(s,i));
  const match=Object.values(s.proposals||{}).flatMap(p=>p.options.map((o,j)=>({p,o,j}))).filter(({o})=>clean(o.name)===use[1]);
  if(match.length===1)return choose(s,match[0].p.id,match[0].j);
 }
 if(/^(?:let's |lets |let us |we can |i'm ready to |go ahead and )?(?:begin|start|start cook|start cooking|begin cooking|cook)$/.test(q)){
  const deferred=absent(s,7);
  return (deferred?'I’ll leave parsley out for now. ':'')+start(s);
 }
}

export function prepTurn(s,raw,now=Date.now()){
 if(!s?.recipe?.sample||!raw?.trim()||s.phase==='finish')return;
 const q=clean(raw).replace(/^(?:yes|yeah|ya|ok|okay)[, ]+(?=use |skip |let's |start |i |for )/,'');
 if(/\b(?:allerg\w*|intoleran\w*)\b/.test(q))return 'Let’s check the ingredients and cross-contact risks before proceeding. Which ingredient must you avoid?';
 if(s.phase!=='prep'){
  if(/^(?:skip|omit|leave out) (?:the )?(?:parsley|garnish|herbs?)[.!]?$/.test(q)&&!s.pan?.herbsIn)return skipGarnish(s);
  return amountAnswer(s,q.replace(/[?!.]+$/,''));
 }
 // Parse independent clauses on a copy. A question, conditional or reversal
 // never authorises a related command. Reorder “start” behind pantry decisions.
 if(/^(?:what if|if |suppose|imagine|would it|should i|can i|could i)/.test(q))return act(s,q);
 if(/^(?:i (?:don't|dont|do not) have|missing|no) (?:olive oil (?:or|and) parsley|parsley (?:or|and) olive oil)[.!]?$/.test(q)){
  return prepTurn(s,'missing olive oil, missing parsley',now);
 }
 if(/\b(?:unless|except|rather than|instead of using|never mind|hold on|wait)\b/.test(q))return;
 const parts=q.replace(/^(?:yes|yeah|ya|okay|ok)[, ]+/,'').replace(/[.!]+$/,'').split(/(?:[,;.!?]\s*|\s+(?:and|but)\s+)(?=(?:and |but |then )?(?:swap |replace |i\b|i've|we |use |skip |no |omit |leave out|let|begin|start|what |can |how |isn|maybe |set servings|found |confirm |go ahead|missing |parsley\b))/)
  .map(s=>s.trim().replace(/^(?:and |but )/,'')).filter(Boolean);
 if(parts.length<2)return act(s,q);
 if(/^(?:use|choose|switch|skip|omit|start|begin) [^.!?]+\?/.test(q))return 'No change. Please name the final choice when ready.';
 if(parts.some(part=>/^(?:serves?|for|(?:change|set) (?:the )?(?:servings|portions) to|make it for) (?:\d+|one|two|three|four|five|six|seven|eight)\b/.test(part)))return 'Please review the serving size separately. The plan is unchanged.';
 if(parts.length>6||/\b(?:or|don't use|do not use|actually|sorry|not yet)\b/.test(q))return 'Please name the final choice first. I’ve left the plan unchanged.';
 const trial=structuredClone(s),replies=[];
 let begin=false;
 for(let part of parts){
  if(/^(?:(?:let's|lets|let us|then) )?(?:begin|start|start cook|start cooking|begin cooking|cook)(?: now)?$/.test(part)){begin=true;continue}
  if(part==='parsley'||part==='parsley either')part='missing parsley';
  if(/^(?:swap|replace) (?:the )?(?:olive )?oil$/.test(part))part='missing olive oil';
  let text=act(trial,part);
  if(!text&&trial.proposal&&/^(?:what|can|could|how|is|any) .*(?:substitute|anything else|alternative|other options|replace|use instead)/.test(part))text=explain(trial,trial.proposal);
  if(!text)return;
  if(!replies.includes(text))replies.push(text);
 }
 if(begin)replies.push(act(trial,'start cooking'));
 Object.keys(s).forEach(k=>{if(!(k in trial))delete s[k]});Object.assign(s,trial);
 // Only surface unresolved choices, once, after the whole turn is understood.
 const output=replies.flatMap((text,i)=>{
  if(s.missing.length&&/^All \d+ ingredients checked/.test(text))return ['The rest is ready.'];
  if(text.endsWith('Which do you have?')&&(!absent(s,0)||s.proposals?.[0]?.options.length===1))return [];
  if(text.startsWith('Parsley is just a garnish.')&&!absent(s,7))return [];
  if(begin&&text.startsWith('Use ')&&text.endsWith(' for '+s.n+'?')&&s.missing.length)return [];
  if(i<replies.length-1&&text.startsWith('Parsley skipped.'))return ['Parsley skipped.'];
  if(begin&&text.includes('Have you poured any yet?')&&replies.some(r=>r.startsWith('Using ')))return [];
  if(i<replies.length-1&&text.startsWith('The rest is ready.'))return ['The rest is ready.'];
  return [text];
 });
 return output.join(' ');
}

