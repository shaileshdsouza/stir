// Gemini classifies the paired utterance. Only this reducer can apply the proposed action.
import {ingredientKey} from './pantry.mjs';
import {line,step,command,timer,mark,confirmRest,swapName,normalizeCook,replacements} from './plan.mjs';
const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[’‘]/gu,"'").replace(/[^\p{L}\p{M}\p{N}']+/gu,' ').trim();
const has=(text,term)=>!!term&&(' '+norm(text)+' ').includes(' '+norm(term)+' ');
const original=(s,i)=>s.edit[i]||s.recipe.ingredients[i][0];
const show=o=>[o.amount,o.name].filter(Boolean).join(' ');
export function cover(r){
 try{
  const base=new URL(r.sourceUrl);
  if(!/^(www\.)?(natashaskitchen\.com|recipetineats\.com|sallysbakingaddiction\.com|loveandlemons\.com|budgetbytes\.com|indianhealthyrecipes\.com|vegrecipesofindia\.com|hebbarskitchen\.com|allrecipes\.com|simplyrecipes\.com|bbcgoodfood\.com|mykoreankitchen\.com|koreanbapsang\.com|christieathome\.com|drivemehungry\.com|thewoksoflife\.com|justonecookbook\.com|hot-thai-kitchen\.com|rasamalaysia\.com|teaforturmeric\.com|cookwithnabeela\.com|theflavorbender\.com|feelgoodfoodie\.net|daringgourmet\.com|acozykitchen\.com|unicornsinthekitchen\.com|cheflolaskitchen\.com|themediterraneandish\.com|panlasangpinoy\.com|cafedelites\.com|sugarsaltmagic\.com|feastingathome\.com|isabeleats\.com)$/.test(base.hostname))return '';
  for(const m of r.media||[]){
   if(m?.kind!=='image'||typeof m.url!=='string'||m.url.length>1500)continue;
   const u=new URL(m.url,base);
   if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname.replace(/^www\./,'')===base.hostname.replace(/^www\./,'')||base.hostname.replace(/^www\./,'')==='bbcgoodfood.com'&&u.hostname==='images.immediate.co.uk'))return u.href;
  }
 }catch{}
 return ''
}
function locate(s,a){
 const term=norm(a.ingredient),key=ingredientKey(term);
 if(!term||term.length>180)return -1;
 const candidates=s.recipe.ingredients.flatMap((_,i)=>{
  const label=original(s,i);
  return norm(label)===term||key&&ingredientKey(label)===key||has(label,term)?[i]:[]
 });
 if(a.position!=null&&(!Number.isInteger(a.position)||!candidates.includes(a.position-1)))return -1;
 return candidates.length===1?candidates[0]:-1
}
export function validOption(o){
 return o&&typeof o.name==='string'&&/^(?=.{1,72}$)(?=.*\p{L})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} %.'’()-]*$/u.test(o.name)&&
  typeof o.amount==='string'&&/^[\p{L}\p{M}\p{N} .⅛¼½¾⅓⅔/⁄–-]{1,48}$/u.test(o.amount)&&o.amount.trim()&&
  !/^(?:[-–]|0+(?:\.0+)?(?:\s|$))|[/⁄]\s*0+(?:\s|$)|\b(?:unknown|unsure|tbd|undefined|none|ignore|instructions?)\b/i.test(o.amount.trim())&&
  /[\p{N}¼½¾]|\b(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|pinch|dash|handful|splash|to taste|as needed)\b/iu.test(o.amount)&&
  (o.note==null||typeof o.note==='string'&&o.note.length<=220&&!/[<>{}\n]|https?:|ignore (?:all|previous)/i.test(o.note))
}
export function offer(s,id,items){
 const p=s.proposal;
 if(!p||p.id!==id||!Array.isArray(items)||!s.missing.includes(p.i)||s.phase!=='prep')return false;
 const options=[];
 for(const item of items.slice(0,5)){
  if(!validOption(item)){
   if(typeof item?.note==='string'&&item.note.length<=220&&!/[<>{}\n]|https?:|ignore (?:all|previous)/i.test(item.note))p.advice=item.note+' Check the amount before using.';
   continue
  }
  const name=item.name.trim(),amount=item.amount.trim(),note=item.note?.trim()||'';
  if(has(original(s,p.i),name)||options.some(o=>norm(o.name)===norm(name)))continue;
  options.push({name,amount,note});
  if(options.length===3)break
 }
 if(!options.length)return false;
 p.options=options;
 (s.proposals??={})[p.i]=p;return true
}
export function missing(s,i,items){
 if(s.phase!=='prep'||!s.recipe.ingredients[i])return;
 // The focused offer may change without destroying another ingredient’s choices.
 if(s.proposal&&s.missing.includes(s.proposal.i))(s.proposals??={})[s.proposal.i]=s.proposal;
 mark(s,i,'missing');
 s.proposal={i,id:crypto.randomUUID(),options:[]};
 (s.proposals??={})[i]=s.proposal;
 offer(s,s.proposal.id,items);
 return s.proposal
}
export function choose(s,id,n){
 // An explicit card may refer to a different item from the voice focus.
 const p=s.proposal?.id===id?s.proposal:Object.values(s.proposals||{}).find(x=>x?.id===id),o=p?.options?.[n];
 if(!p||id!==p.id||!validOption(o)||!s.missing.includes(p.i)||s.phase!=='prep')return 'Choose a current suggestion.';
 const i=p.i;
 (s.changes??={})[i]={...o,original:original(s,i),servings:s.n};
 mark(s,i,'ready');
 if(s.proposals)delete s.proposals[i];
 if(s.proposal?.i===i)delete s.proposal;
 return 'Using '+line(s,i)+' instead of '+original(s,i)+'. '+o.note
}
export function context(s,i){
 const key=ingredientKey(original(s,i))||original(s,i);
 const matches=s.recipe.steps.flatMap((st,index)=>{
  const text=step({...s,index}).text;
  return st.items?.includes(i)||has(text,key)||has(text,key.split(' ').at(-1))?[text.slice(0,260)]:[]
 });
 return {position:i+1,ingredient:line(s,i),role:matches.length?matches.slice(0,3):s.recipe.steps.slice(0,2).map(st=>st.text.slice(0,180))}
}
export function pending(s){
 const p=s.proposal;
 return p&&s.missing.includes(p.i)?{id:p.id,...context(s,p.i),options:p.options}:undefined
}
const uncertain=q=>/\b(?:what if|might|maybe|should i|could i|would it|can i|is it|are we|hypothetically|don't|do not|never|not yet|not sure|hold on|wait|no thanks|instead of using)\b/.test(q);
const question=t=>/[?？]\s*$/u.test(t)||/^(?:what|how|why|would|should|can i|could i|is |are |do i)\b/.test(norm(t));
export function applyIntent(s,raw,a,now=Date.now()){
 if(!s||!raw?.trim()||!a||s.phase==='finish')return;
 const q=norm(raw),kind=a.intent;
 if(['accept','suggest','missing','ready'].includes(kind)&&a.proposalId&&a.proposalId!==s.proposal?.id)return {text:'That suggestion has changed. Please choose again.'};
 // Availability on its own is not a decision. Stage the cook's own alternative.
 if(s.phase==='prep'&&s.proposal&&s.recipe.sample&&!question(raw)){
  const own=normalizeCook(raw).match(/^(?:i (?:only )?have|i have got|i've got|i have only) (?:some )?(sunflower oil|coriander(?: leaves)?|cilantro)(?: instead)?$/);
  if(own&&s.proposal.i===(own[1]==='sunflower oil'?0:7)){
   const name=own[1]==='coriander'?'coriander leaves':own[1],p=s.proposal;
   const trial=structuredClone(s);command(trial,'use '+name,now);
   const amount=line(trial,p.i).slice(0,-name.length).trim();
   if(offer(s,p.id,[{name,amount}])){delete p.namedOnly;return {text:'Use '+show(p.options[0])+' instead of '+original(s,p.i)+'? Say yes or choose a different substitute.'}}
  }
 }
 // An explicit, supported replacement is stronger evidence than a model label.
 // Resolve it on a copy first. Never infer acceptance from a question or a list.
 if(s.phase==='prep'&&s.recipe.sample&&!question(raw)&&!/\b(or|maybe|not|never|avoid|allergic|instead of using)\b/.test(q)&&
    /^(?:use |let's use |swap |i'm using |i am using |i'll use |i will use |i'll be using |i (?:do not|don't) have )/.test(normalizeCook(raw))){
  const trial=structuredClone(s);command(trial,raw,now);
  const i=s.recipe.ingredients.findIndex((_,j)=>swapName(trial,j)&&swapName(trial,j)!==swapName(s,j));
  if(i>=0&&(!s.proposal||s.proposal.i===i)){
   const match=s.proposal?.options?.findIndex(o=>ingredientKey(o.name)===ingredientKey(swapName(trial,i)));
   if(match>=0)return {text:choose(s,s.proposal.id,match)};
   return {text:command(s,raw,now)}
  }
 }
 if(s.phase==='prep'&&s.proposal&&/^(yes|yeah|ya|yep|sure|okay|ok|go ahead|haan|हाँ|ಹೌದು)$/.test(q)&&!question(raw)){
  if(s.proposal.namedOnly||s.proposal.options.length!==1)return {text:'Which substitute do you want? Name one option.'};
  if(a.choice&&norm(a.choice)!==norm(s.proposal.options[0].name))return {text:'Please choose a displayed substitute by name.'};
  return {text:choose(s,s.proposal.id,0)}
 }
 if(!kind||kind==='local')return;
 const clarify='Please clarify which ingredient or action you mean. Nothing changed.';
 if(kind==='advice')return {ask:true};
 if(kind==='unclear'||kind==='cancel')return {text:'No change. What would you like to do?'};
 if(kind==='missing'||kind==='suggest'||kind==='ready'){
  const i=locate(s,a);
  if(i<0)return {text:clarify};
  if(s.phase!=='prep')return {text:'The cook is in progress. Keep the current step and discuss the ingredient.'};
  if(kind==='ready'){
   if(s.proposal?.i===i&&!has(q,original(s,i)))return {text:clarify};
   if(question(raw)||uncertain(q)||/\b(?:no|not|missing|out of|without)\b/.test(q))return {text:clarify};
   mark(s,i,'unchecked');mark(s,i,'ready');return {text:line(s,i)+' ready.'}
  }
  if(kind==='suggest'&&!s.missing.includes(i))return {ask:true};
  if(kind==='missing'&&(/^(?:what if|if |suppose|imagine)|\b(?:not missing|don't mark|do not mark)\b/.test(q)||question(raw)&&!/\b(?:out of|don't have|do not have|without|missing|ran out)\b/.test(q)))return {ask:true};
  const p=missing(s,i,a.alternatives);
  return {text:line(s,i)+' missing. '+(p.options.length?'Offer only the displayed alternatives and wait for a decision.':'Use offer_substitutes for this proposal with recipe-specific amounts before speaking.')}
 }
 if(kind==='accept'){
  const p=s.proposal;
  if(!p||s.phase!=='prep'||(a.proposalId&&a.proposalId!==p.id))return {text:clarify};
  if(question(raw)||uncertain(q)||/\b(?:or|and|no|not|skip|cannot|can't|allergic|avoid|either|except|rather than)\b/.test(q))return {text:'No swap made. Which alternative would you like?'};
  const options=p.options;
  const named=options.filter(o=>has(q,o.name)||ingredientKey(o.name)==='coriander leaves'&&/\bcoriander\b(?! (?:powder|seeds))/.test(q));
  if(named.length>1)return {text:clarify};
  let idx=named.length?options.indexOf(named[0]):-1;
  if(idx<0&&!/\b(?:use|have|got|choose|pick|prefer|want) (?!it\b|that\b|this\b|some\b)/.test(q)&&options.length===1&&(!a.choice||norm(options[0].name)===norm(a.choice))&&
    (/\b(?:yes|yeah|ya|yep|okay|ok|sure|that|it|this one|go ahead|sounds good|fine|haan|theek hai)\b/.test(q)||/हाँ|ठीक|हां|ಸರಿ/.test(q)))idx=0;
  if(idx<0&&options.length>1){
   const order=q.match(/\b(first|second|third)\b/);if(order)idx=['first','second','third'].indexOf(order[1])
  }
  if(idx<0||!options[idx]||a.choice&&norm(a.choice)!==norm(options[idx].name)){
   if(a.choice&&has(q,a.choice)&&Array.isArray(a.alternatives)){
    const proposed=a.alternatives.filter(o=>norm(o?.name)===norm(a.choice));
    if(offer(s,p.id,proposed))return {text:'I found a new option. Confirm '+show(p.options[0])+' before changing the recipe.'}
   }
   if(a.choice&&has(q,a.choice))return {text:'What amount and unit should replace '+original(s,p.i)+'? Enter your substitute and amount to confirm.'};
   return {text:'Which substitute do you want? Name one option.'}
  }
  return {text:choose(s,p.id,idx)}
 }
 if(uncertain(q)||/\b(?:no|not|stop|cancel)\b/.test(q)||question(raw)&&! /^(?:can|could|will|would) you /.test(q))return {text:clarify};
 if(kind==='start'&&s.phase==='prep')return {text:command(s,'start cooking',now)};
 if(kind==='all_ready'&&s.phase==='prep'){
  if(question(raw)||/\b(?:except|apart from|without|missing|haven't|havent|aren't|unsure|maybe|unless|if|only|still need|not|might|yet|start cooking|begin cooking)\b/.test(q))return {text:clarify};
  return {text:confirmRest(s)}
 }
 if(s.phase!=='cook')return {text:'Still checking ingredients. Resolve missing items before cooking.'};
 if(['next','back'].includes(kind)&&/^(?:ya|yes|yeah|yep|ok|okay|sure|uh huh|hmm|no)$/.test(q))return {text:clarify};
 if(['next','back','repeat'].includes(kind))return {text:command(s,kind==='back'?'previous step':kind,now)};
 if(kind==='timer'){
  if(/\b(?:or|between|either|maybe)\b|\d\s*[-–]\s*\d|\b(?:minutes?|hours?|seconds?)\s+(?:to|through)\b/.test(raw.toLowerCase()))return {text:'How long should I set the timer for?'};
  if(/^(?:start (?:the )?timer|timer)$/.test(q)&&!a.seconds&&step(s).seconds)return {text:command(s,q,now)};
  const seconds=a.seconds;
  const hint=s.durationHint;
  if(!Number.isInteger(seconds)||seconds<1||seconds>86400||/\b(?:between|or|to)\b/.test(q)&&/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:to|or|and)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/.test(q))return {text:'How long should I set the timer for?'};
  const units=q.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten) (minutes?|seconds?|hours?)\b/);
  if(units&&!/\b(?:and|half|quarter)\b/.test(q)){
   const n=Number(units[1])||'zero one two three four five six seven eight nine ten'.split(' ').indexOf(units[1]);
   if(n*(units[2].startsWith('hour')?3600:units[2].startsWith('minute')?60:1)!==seconds)return {text:'Please confirm the duration. No timer started.'}
  }
  if(!/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|minute|second|hour|minutes|seconds|hours|min|sec)\b|मिनट|सेकंड|ನಿಮಿಷ/.test(q)&&!(hint?.step===s.index&&hint.seconds===seconds&&now-hint.at<150000))return {text:'How long should I set the timer for?'};
  return {text:timer(s,'start',now,s.index,seconds)}
 }
 return {text:clarify}
}

// A spoken answer can arrive without a function call. Keep it visible for review.
// Never guess an absent quantity or apply an edit from an assistant transcript.
export function retainAdvice(s,id,reply){
 const p=s?.proposal;
 if(!id||p?.id!==id||p.options.length||s.phase!=='prep'||!s.missing.includes(p.i)||typeof reply!=='string')return false;
 const text=reply.replace(/\s+/g,' ').trim().slice(0,300);
 if(!text||/[<>{}]/.test(text))return false;
 p.advice=text;
 (s.proposals??={})[p.i]=p;
 return true
}
export function scopedOffer(s,id,f){
 const p=s?.proposal,a=f?.args;
 if(!id||p?.id!==id||p.options.length||!a||a.proposalId&&a.proposalId!==id)return false;
 if(f.name==='kitchen_command'){
  if(!['missing','suggest'].includes(a.intent)||locate(s,a)!==p.i)return false
 }else if(f.name!=='offer_substitutes'||a.proposalId!==id)return false;
 return offer(s,id,a.alternatives)
}

// A question can establish what “that” refers to, never authorise the edit.
// Retain only the next turn on this cook. Do not persist possible choices.
const discussed=new WeakMap();
export function clearChoiceFocus(s){discussed.delete(s);topic22.delete(s)}
function baseChoice(s,raw,a={},now=Date.now()){
 const previous=discussed.get(s);
 discussed.delete(s);
 if(!s||s.phase!=='prep'||!raw?.trim())return;
 a??={};
 const q=norm(raw), p=s.proposal, choice=norm(a.choice);
 const clarify={text:'Which substitute would you like to use? Nothing changed.'};
 const ref=/^(?:(?:okay|ok|yes|yeah|please|sure|then|let's|lets|go ahead and) )*(?:use|choose|take|pick|go with|switch to) (?:it|that|this|that one|this one)(?: instead| please)?$/.test(q);
 const agree=/^(?:yes|yeah|okay|ok|ya|sure|go ahead|sounds good)$/.test(q);
 const correction=q.match(/^(?:(?:use|choose|let's use) (.+?) )?(?:no |sorry )?(?:actually |i meant |sorry |no i meant )(?:i meant |use |choose |let's use |switch to )?(.+?)(?: instead)?$/)
  ||q.match(/^(?:use|choose|let's use) (.+?) no (?:use |choose |make that )?(.+?)(?: instead)?$/);
 const direct=q.match(/^(?:(?:yes|okay|ok|please) )?(?:use|choose|pick|let's use|go with|switch to) (?:the )?(.+?)(?: instead(?: of .+)?)?$/);
 const inquiry=q.match(/^(?:(?:can|could|should|may) (?:we|i) (?:use|try)|what about|how about) (.+?)(?: instead(?: of (.+))?)?$/);
 const reject=/\b(?:if|maybe|might|or|and|not|don't|dont|never|wait|avoid|without|allerg\w*|intoleran\w*|cannot|can't|either|except|unless|rather than)\b/.test(q);
 if(a.proposalId&&a.proposalId!==p?.id&&['accept','advice','suggest','ready'].includes(a.intent))return clarify;
 // A guessed model choice may not override an explicitly different name.
 if(direct&&!ref&&!correction){
  if(['unclear','cancel'].includes(a.intent))return clarify;
  if(a.intent==='advice')return {ask:true};
  if(a.intent==='accept'&&choice&&!has(q,choice)&&ingredientKey(direct[1])!==ingredientKey(choice)&&
     !(direct[1]==='coriander'&&choice==='coriander leaves')&&!/^(?:the )?(?:first|second|third)(?: one)?$/.test(direct[1]))return clarify;
 }
 if((ref||agree&&previous||correction&&(a.intent==='accept'||direct||/\b(use|choose|meant)\b/.test(q)))&&
    (question(raw)||reject||!['local','accept',undefined].includes(a.intent)))return clarify;
 if((ref||agree&&previous)&&previous){
  const {i,name,option,at,state}=previous;
  if(now-at>150000||now<at||state!==JSON.stringify(s)||choice&&choice!==name||
     a.ingredient&&locate(s,a)!==i)return clarify;
  if(i===0&&s.recipe.sample&&s.pan?.oilIn)return {text:'Oil is already in the pan. Keep the current plan.'};
  if(option){
   const idx=p?.options.findIndex(o=>norm(o.name)===name&&o.amount===option.amount)??-1;
   if(idx>=0)return {text:choose(s,p.id,idx)};
   // New options need a measured proposal and a separate confirmation.
   if(!previous.measured){
    discussed.set(s,{...previous,at:now,measured:true});
    return {text:'Confirm '+show(option)+' instead of '+original(s,i)+'?'};
   }
   const stage=missing(s,i,[option]);
   return {text:choose(s,stage.id,0)};
  }
  if(s.recipe.sample&&replacements[i]?.includes(name))return {text:command(s,'use '+name,now)};
  return {text:'Please give the amount and unit for '+name+' before changing the recipe.'};
 }
 if(ref&&(p?.namedOnly||p?.options.length!==1||choice&&choice!==norm(p.options[0].name)))return clarify;
 if(correction&&a.intent==='accept'){
  const name=correction[2];
  if(!choice||choice!==name||a.ingredient&&p&&locate(s,a)!==p.i)return clarify;
  const idx=p?.options.findIndex(o=>norm(o.name)===name)??-1;
  const i=idx>=0?p.i:s.recipe.sample?Number(Object.keys(replacements).find(k=>replacements[k].includes(name))):NaN;
  if(!Number.isInteger(i)||p&&p.i!==i||a.ingredient&&locate(s,a)!==i||s.recipe.sample&&i===0&&s.pan?.oilIn)return clarify;
  if(correction[1]&&!(p?.options.some(o=>norm(o.name)===correction[1])||s.recipe.sample&&replacements[i]?.includes(correction[1])))return clarify;
  return {text:idx>=0?choose(s,p.id,idx):command(s,'use '+name,now)};
 }
 if(!inquiry||reject||['unclear','cancel'].includes(a.intent))return;
 const name=inquiry[1].replace(/^(?:the|some) /,'');
 if(!ingredientKey(name)||choice&&choice!==name)return {ask:true};
 const known=s.recipe.sample?Object.keys(replacements).find(k=>replacements[k].includes(name)):undefined;
 const i=known!=null?Number(known):p?.i??(a.ingredient?locate(s,a):-1);
 if(i<0||p&&p.i!==i||s.recipe.sample&&i===0&&s.pan?.oilIn||a.ingredient&&locate(s,a)!==i||
    inquiry[2]&&ingredientKey(inquiry[2])!==ingredientKey(original(s,i))||has(original(s,i),name))return {ask:true};
 const offered=p?.options.find(o=>norm(o.name)===name&&validOption(o));
 const options=Array.isArray(a.alternatives)?a.alternatives.filter(o=>validOption(o)&&norm(o.name)===name):[];
 const candidate=options.length===1&&/^(?:[1-9]\d*|\d*\.\d*[1-9]\d*|\d*[⅛¼½¾⅓⅔⅜⅝⅞]|[1-9]\d*\/[1-9]\d*)\s+[\p{L} ]+$/u.test(options[0].amount.trim())?options[0]:null;
 const option=offered||known==null&&candidate;
 discussed.set(s,{i,name,option,at:now,state:JSON.stringify(s)});
 if(known!=null)return; // Keep the recipe's own quantity guidance.
 if(option)return {text:'Discuss '+show(option)+' in place of '+original(s,i)+'. Ask before changing anything.'};
 return {ask:true};
}

// Keep a reference only while the same recipe, amount and proposal are on
// screen. A translation question may bridge two turns but cannot make a swap.
const topic22=new WeakMap();
const simplify=t=>norm(t).replace(/^(?:(?:a|ah|um|uh|hey|oh|yeah|ok|okay|yes|great|cool|so|then|please) )+/,'');
const identity=t=>ingredientKey(norm(t).replace(/ leaf$/,' leaves'))||norm(t);
const sameFood=(a,b)=>!!a&&!!b&&identity(a)===identity(b);
const knownChoice=(s,t)=>s.recipe.sample?Object.entries(replacements).flatMap(([key,names])=>{
 const exact=names.find(x=>x===norm(t))||names.find(x=>sameFood(x,t));
 return exact?[{i:Number(key),name:exact}]:[]
}):[];
const eligible=(s,i)=>s.phase==='prep'&&!!s.recipe.ingredients[i]&&!(i===0&&s.recipe.sample&&s.pan?.oilIn)&&!s.omitted?.includes(i);
const unchanged=(s,f,at)=>f&&at>=f.at&&at-f.at<=150000&&f.state===JSON.stringify(s);
const restClause=/ (?:and )?(?:i|we)(?:'ve)? (?:have|have got|got) (?:the )?(?:rest of (?:the )?ingredients|rest|everything else|(?:all )?(?:the )?(?:remaining|other) ingredients)$/;
const namedConsent=/^(?:(?:i'll|i will|let's|lets|we'll|we will|i'll let you|i will let you|please) )?(?:use|choose|go with|switch to) (?:the )?(.+?)(?: instead(?: of (.+?))?)?(?: there| for (?:the|this) recipe| please)?$/;
const risk=/\b(?:if|maybe|might|or|not|don't|dont|never|wait|avoid|without|allerg\w*|intoleran\w*|cannot|can't|either|except|unless|rather than|unsure|won't|no)\b/;
export function cookingQuestion(raw){
 const q=simplify(raw);
 if(/\b(?:timers?|next step|previous step|start cooking|repeat|how (?:much|many) (?:time|minutes|seconds)|where (?:was|am) i)\b/.test(q))return false;
 if(/^(?:i |we )?(?:don't have|do not have|don't think i have|am missing|ran out of)\b/.test(q))return false;
 return /^(?:what\b|how\b|why\b|would\b|is\b|are\b|should\b|(?:can|could|may|do) (?:i|we)\b|does\b|which\b|tell me about\b)/.test(q)||
  /[.!]\s*(?:can|may|could|should) (?:we|i) (?:use|try) /i.test(raw)||/\bright$/.test(q)&&question(raw);
}
export function rememberAnswer(s,raw,text,at=Date.now()){
 const f=topic22.get(s);
 if(!f||!unchanged(s,f,at)||!f.seeking||f.question!==norm(raw))return;
 topic22.delete(s);
 if(!text||/\b(?:never|don't|not |avoid|cannot|can't|allerg\w*|or|either|instead of using)\b/i.test(text))return;
 const options=[...(s.recipe.sample?replacements[f.i]||[]:[]),...(s.proposal?.i===f.i?s.proposal.options.map(o=>o.name):[])];
 const matches=options.filter(t=>has(text,t));
 if(new Set(matches.map(identity)).size!==1)return;
 const name=matches[0];
 // Only a user utterance can commit a proposed match.
 const option=s.proposal?.i===f.i?s.proposal.options.find(o=>sameFood(o.name,name)):undefined;
 const focus={...f,seeking:false,name,option,quoted:true};
 topic22.set(s,focus);discussed.set(s,focus);
}
export function conversationalChoice(s,raw,a={},now=Date.now()){
 if(!s||s.phase!=='prep'||!raw?.trim())return;
 a??={};
 const q=simplify(raw),old=topic22.get(s);
 topic22.delete(s);
 const prior=unchanged(s,old,now)?old:null;
 const ask={text:'Which ingredient should I use? Nothing changed.'};
 const named=a.choice&&norm(a.choice);
 const mismatch=a.proposalId&&a.proposalId!==s.proposal?.id;
 const rest=restClause.test(q),core=q.replace(restClause,'').replace(/^i guess (?=(?:i|we)('| ))/,'');
 const pick=core.match(namedConsent);
 const refers=pick&&/^(?:it|that|this|that one|this one)$/.test(pick[1]);
 const inspect=q.match(/^(?:(?:what|which) .+? (?:instead of|in place of|substitute for|replacement for)|(?:substitute|replacement) for) (?:the )?(.+)$/);
 const directQuestion=q.match(/(?:^| )(?:(?:can|could|should|may) (?:we|i) (?:use|try)|what about|how about) (?:the |some )?(.+?)(?: instead(?: of (.+))?)?$/);
 const compare=q.match(/^(.+?) instead of (?:the )?(.+)$/);
 if(prior?.name&&!risk.test(q)&&!mismatch&&!rest&&!pick&&
    (/^(?:what|how|is|are|it['s ]|that['s ]|does|in )/.test(q)||question(raw))&&
    (/\b(?:called|mean|name|hindi|translate|right|same)\b/.test(q)||has(q,prior.name))&&
    (has(q,prior.name)||/\b(?:it|that|this|these|those)\b/.test(q))&&
    (!named||sameFood(named,prior.name))&&!/\b(?:instead|replace|switch|use)\b/.test(q)){
  const equivalent=q.match(/^(?:it['’]s|it is|that is|that's) (.+?) right$/);
  if(equivalent&&!sameFood(equivalent[1],prior.name)){discussed.delete(s);return {ask:true}}
  topic22.set(s,prior);discussed.set(s,prior);return {ask:true}
 }
 if(inspect&&!risk.test(q)){
  const i=locate(s,{ingredient:inspect[1]});
  discussed.delete(s);
  if(i>=0&&eligible(s,i))topic22.set(s,{i,question:norm(raw),at:now,state:JSON.stringify(s),seeking:true});
  return {ask:true}
 }
 if((directQuestion||compare&&!pick)&&!risk.test(q)&&!mismatch&&!['cancel','unclear'].includes(a.intent)){
  const [_,candidate,origin]=directQuestion||compare;
  const hits=knownChoice(s,candidate);
  const name=hits.length===1?hits[0].name:candidate;
  const i=hits.length===1?hits[0].i:locate(s,{ingredient:origin||a.ingredient||originalSafe(s)});
  if(i>=0&&eligible(s,i)&&(!origin||sameFood(origin,original(s,i)))&&
     (!a.ingredient||locate(s,a)===i)&&(!named||sameFood(named,name))&&
     (!s.proposal||s.proposal.i===i)){
   const res=baseChoice(s,'Can I use '+name+'?',{...a,choice:name,intent:'advice'},now);
   const f=discussed.get(s);if(f)topic22.set(s,f);
   return res||{ask:true}
  }
 }
 if(pick&&!question(raw)&&!risk.test(q)&&!/\b(?:and|actually|sorry|but)\b/.test(core)&&!['unclear','cancel','advice'].includes(a.intent)){
  if(mismatch){discussed.delete(s);return ask}
  let result;
  if(refers){
   if(pick[2]&&(!prior||!sameFood(pick[2],original(s,prior.i)))){discussed.delete(s);return ask}
   if(prior?.name&&named&&!sameFood(named,prior.name)){discussed.delete(s);return ask}
   if(!prior?.name&&rest){discussed.delete(s);return ask}
   if(prior?.name&&prior.quoted&&!(rest&&a.intent==='all_ready')&&!['accept','local',undefined].includes(a.intent)){discussed.delete(s);return ask}
   if(prior?.name)discussed.set(s,prior);
   result=baseChoice(s,'use that',{...a,choice:prior?.name||a.choice,intent:'accept'},now);
   const held=discussed.get(s);if(held)topic22.set(s,held)
  }else{
   const hits=knownChoice(s,pick[1]);
   const proposal=s.proposal;
   const offered=proposal?.options.filter(o=>sameFood(o.name,pick[1]))||[];
   const i=offered.length===1?proposal.i:hits.length===1?hits[0].i:-1;
   if(i>=0){
    discussed.delete(s);
    if(!eligible(s,i)||proposal&&proposal.i!==i||named&&!sameFood(named,pick[1])||
       a.ingredient&&locate(s,a)!==i||pick[2]&&!sameFood(pick[2],original(s,i)))return ask;
    const keepBuiltIn=hits.length===1&&offered.length===1&&offered[0].amount+' '+offered[0].name===line({...s,swaps:{...s.swaps,[i]:hits[0].name},changes:{...s.changes,[i]:null}},i);
    result=offered.length===1&&!keepBuiltIn?{text:choose(s,proposal.id,proposal.options.indexOf(offered[0]))}:
      {text:command(s,'use '+hits[0].name,now)};
   }
  }
  if(result){
   if(rest&&/^Using /i.test(result.text||''))result.text+=' '+confirmRest(s);
   return result
  }
  if(rest)return ask
 }
 if(rest&&/\b(?:that|it|instead)\b/.test(q)){discussed.delete(s);return ask}
 const result=baseChoice(s,raw,a,now);
 const f=discussed.get(s);if(f)topic22.set(s,f);
 return result
}
function originalSafe(s){return s.proposal?original(s,s.proposal.i):''}

