// One independently addressable check per recipe step. Deadlines survive app suspension.
// No deadline, chime or acknowledgement is evidence that food is ready.
import {createCountdownDeadline,countdown,spokenRemaining} from './countdown.mjs';

const MAX_HISTORY=12, MAX_SECONDS=86400;
const valid=n=>Number.isSafeInteger(n);
const duration=n=>valid(n)&&n>0&&n<=MAX_SECONDS;
const say=n=>n?spokenRemaining(n).replace(' remaining',''):'0 seconds';
const since=(at,now)=>Math.max(0,Math.floor((now-at)/1000));
const ago=(at,now)=>since(at,now)?say(since(at,now))+' ago':'just now';
const label=t=>t.name+' timer';
const recent=s=>s.timerHistory||[];
const started=t=>valid(t.start);
const states=['cancelled','acknowledged','resolved','rechecked'];

export function restoreTimers(s){
 // Build 18 only persisted a deadline. Never infer the start from a recipe default.
 const seen=new Set();
 function clean(t,archived){
  if(!valid(t?.index)||!s.recipe.steps[t.index]||!valid(t.end))return [];
  const clock={index:t.index,name:s.recipe.steps[t.index].name,end:t.end};
  if(started(t)&&t.start<t.end)clock.start=t.start;
  if(archived){
   if(!states.includes(t.state)||!valid(t.closedAt))return [];
   clock.state=t.state;clock.closedAt=t.closedAt;
   if(valid(t.acknowledgedAt))clock.acknowledgedAt=t.acknowledgedAt;
  }else{
   if(seen.has(t.index))return [];
   seen.add(t.index);
  }
  return [clock]
 }
 s.timers=(Array.isArray(s.timers)?s.timers:[]).flatMap(t=>clean(t,false));
 s.timerHistory=(Array.isArray(s.timerHistory)?s.timerHistory:[]).slice(-MAX_HISTORY).flatMap(t=>clean(t,true));
 delete s.timerEdit;
 return s
}

function archive(s,t,state,now){
 s.timers=s.timers.filter(x=>x!==t);
 const entry={...t,state,closedAt:now};
 if(state==='acknowledged')entry.acknowledgedAt=now;
 s.timerHistory=[...recent(s),entry].slice(-MAX_HISTORY);
 delete s.timerEdit;
 return entry
}

export function resolveCheck(s,index,now=Date.now()){
 const t=s.timers.find(x=>x.index===index);
 if(t){
  archive(s,t,'resolved',now);
  return label(t)+(t.end>now?' stopped early.':' check complete.')
 }
 const last=recent(s).findLast(x=>x.index===index);
 if(last?.state==='acknowledged'){
  last.state='resolved';last.closedAt=now;
  return label(last)+' check complete.'
 }
}

function describe(t,now){
 const title=label(t);
 if(t.state==='cancelled')return title+' was cancelled '+ago(t.closedAt,now)+'.';
 if(t.state==='resolved'&&t.closedAt<t.end)return title+' stopped early with '+countdown(t.end,t.closedAt).spoken+'.';
 if(t.end>now)return title+' has '+countdown(t.end,now).spoken+'.';
 const end=title+' ended '+ago(t.end,now)+'.';
 if(t.state==='resolved')return end+' Check complete.';
 if(t.state==='acknowledged')return end+' Reminder dismissed. Check the food.';
 if(t.state==='rechecked')return end+' A new check was set.';
 return end+' Check the food.'
}

export function timerSummary(s,now=Date.now()){
 const active=[...s.timers].sort((a,b)=>a.end-b.end);
 if(active.length)return active.map(t=>describe(t,now)).join(' ');
 const last=recent(s).at(-1);
 return last?describe(last,now):'No timers running.'
}

export function timerFacts(s,now=Date.now()){
 return [...s.timers,...recent(s).slice(-3).reverse()].map(t=>{
  const at=t.closedAt??now;
  return {name:t.name,step:t.index+1,state:t.state||(t.end>now?'running':'overdue'),
   secondsLeft:t.state?0:countdown(t.end,now).remainingSeconds,
   elapsedSeconds:started(t)?since(t.start,at):null,
   overdueSeconds:t.state?0:since(t.end,now),
   ...(t.state?{closedSecondsAgo:since(t.closedAt,now),endedSecondsAgo:t.closedAt>=t.end?since(t.end,now):null}:{})}
 })
}

export function timer(s,action,now=Date.now(),index=s.index,sec){
 const st=s.recipe.steps[index],t=s.timers.find(x=>x.index===index);
 if(!st||!valid(now))return 'Choose a timer by name.';
 if(action==='start'||action==='add'&&t&&t.end<=now){
  if(t&&t.end>now)return label(t)+' already exists. '+countdown(t.end,now).spoken+'.';
  const seconds=action==='add'?sec||60:sec??st.seconds;
  if(!duration(seconds))return 'Choose a duration from 1 second to 24 hours.';
  const end=createCountdownDeadline(seconds,{now});
  if(end===null)return 'Choose a valid timer duration.';
  if(t)archive(s,t,'rechecked',now);
  delete s.timerEdit;
  const next={index,start:now,end,name:st.name};
  s.timers.push(next);
  return label(next)+' started. '+countdown(end,now).spoken+'.'
 }
 if(!t)return 'Choose a timer by name.';
 if(action==='add'){
  // The existing +1 min button passes zero when a duration was not entered.
  const amount=sec||60;
  const end=duration(amount)?createCountdownDeadline(amount,{now:t.end}):null;
  if(end===null||end-now>MAX_SECONDS*1000)return 'Choose a shorter extension. The timer is unchanged.';
  t.end=end;delete s.timerEdit;
  return label(t)+' extended. '+countdown(t.end,now).spoken+'.'
 }
 if(action==='ack'&&t.end>now)return describe(t,now);
 if(['done','ack','cancel'].includes(action)){
  const due=t.end<=now;
  archive(s,t,due?'acknowledged':'cancelled',now);
  return label(t)+(due?' reminder dismissed. Check the food.':' cancelled.')
 }
 return describe(t,now)
}

const tens={thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const numbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
function parseSeconds(text){
 const value=text.replace(/\b(?:a|an)\b/g,'one').replace(/\b(?:mins?|secs?|hrs?)\b/g,m=>({m:'minutes',s:'seconds',h:'hours'}[m[0]]));
 if(/^(?:half one minute|half minute)$/.test(value))return 30;
 if(/^one minute and one half$/.test(value))return 90;
 const pieces=value.replace(/\b([a-z]+|\d+) and one half minutes?$/,'$1 minutes 30 seconds').split(/ (?:and )?(?=(?:\d+|[a-z]+) (?:hour|minute|second))/);
 let last=3601,seconds=0;
 for(const part of pieces){
  const m=part.match(/^(\d{1,5}|[a-z]+) (hours?|minutes?|seconds?)$/);
  if(!m)return;
  const n=Number(m[1])||(Object.hasOwn(tens,m[1])?tens[m[1]]:numbers.indexOf(m[1]));
  const unit={h:3600,m:60,s:1}[m[2][0]];
  if(n<1||unit>=last)return;
  last=unit;seconds+=n*unit
 }
 return duration(seconds)?seconds:undefined
}

function adjust(s,t,seconds,basis,now){
 if(!duration(seconds))return 'Please give one duration from 1 second to 24 hours.';
 if(!basis&&(!started(t)||now-t.start>5000)){
  s.timerEdit={index:t.index,end:t.end,step:s.index,at:now,seconds};
  return label(t)+': '+say(seconds)+' total from the start, or from now? The timer is unchanged.'
 }
 if(basis==='total'&&!started(t)){
  s.timerEdit={index:t.index,end:t.end,step:s.index,at:now,seconds};
  return 'I only have the deadline. Say “from now” to time it from here.'
 }
 const origin=basis==='total'?t.start:now;
 const end=createCountdownDeadline(seconds,{now:origin});
 if(end===null)return 'That duration is unavailable. The timer is unchanged.';
 delete s.timerEdit;
 if(t.end<=now&&basis!=='total')return timer(s,'start',now,t.index,seconds);
 if(end===t.end)return describe(t,now);
 t.end=end;
 if(!started(t))t.start=origin;
 return end<=now?describe(t,now):label(t)+' reset with '+countdown(end,now).spoken+'.'
}

function normalize(raw){
 return String(raw??'').normalize('NFKC').toLowerCase().trim().replace(/[’']/g,'')
  .replace(/[?!.,।]+$/gu,'').replace(/[,;!—]+/g,' ').replace(/(\w)-(?=[a-z])/g,'$1 ')
  .replace(/\s+/g,' ').trim().replace(/^(?:(?:hey stir|stir|jack|please|okay|ok|actually|hey) )+/,'')
  .replace(/^(?:can|could|will|would) you (?:please )?/,'').replace(/ (?:please|for me)$/,'')
}

// Conversational controls never edit a clock. A duration alone cannot tell us
// whether the cook wants more cooking time or a break from coaching.
export function voiceControl(raw,intent){
 const q=normalize(raw);
 if(!q||/^(?:mic off|mute|stop listening|turn (?:the )?mic off)$/.test(q))return null;
 const request=q.replace(/^(?:just |please )+/,'').replace(/\. +/g,' ');
 const timeForMe=request.match(/^(?:give me|gimme|i need) (?:just )?(.+)$/);
 if(timeForMe&&(parseSeconds(timeForMe[1].replace(/^another /,'one ').replace(' more ',' '))||/^(?:a moment|a little time)$/.test(timeForMe[1])))return 'clarify';
 if(/^(?:dont|do not) (?:talk|speak|interrupt)(?:$| (?:until|while|for|again|yet)\b)/.test(request))return 'quiet';
 if(/^(?:dont|do not|never|should i|what if|how do i|can i|if)\b/.test(request))return null;
 if(/^(?:pause|hold on|wait|quiet|quiet mode|stop (?:talking|speaking|coaching)|pause (?:your |the )?(?:voice|guidance|coaching)|(?:be|keep|stay) (?:quiet|silent))(?:$| (?:until|while|for|im|i am|i need|a minute|a second)\b)/.test(request)||
    /^(?:give me (?:a|one|1) (?:minute|moment|second) )?(?:im|i am) (?:(?:talking|speaking) to (?:someone|somebody)|on (?:a call|the phone))\b/.test(request))return 'quiet';
 if(/\b(?:timer|timers|countdown|alarm|reminder)\b/.test(request)||/^(?:add|extend|set|start|give it|give them)\b/.test(request))return null;
 if(/^(?:resume|resume (?:your |the )?(?:voice|guidance|coaching)|start talking again|you can (?:talk|speak)(?: again| now)?|exit quiet mode|turn off quiet mode)$/.test(request))return 'resume';
 if(intent==='quiet')return 'quiet';
 if(intent==='resume_voice')return 'resume';
 return null
}

const explain='Give one duration, for example “set a timer for three minutes”. No timer changed.';
const basisOf=q=>/\b(?:in total|total|from the start|altogether)$/.test(q)?'total':/\b(?:from now|starting now)$/.test(q)?'now':undefined;
const stripBasis=q=>q.replace(/(?:^| )(?:in total|total|from the start|altogether|from now|starting now)$/,'');
const named=(s,q)=>{
 const indexes=[];
 for(const [index,step] of s.recipe.steps.entries()){
  const name=normalize(step.name);
  const terms=[name,'step '+(index+1)];
  if(name==='onion')terms.push('onions');
  if(name==='eggs')terms.push('egg');
  if(name==='sauce')terms.unshift('tomato sauce');
  const term=terms.find(a=>a&&(' '+q+' ').includes(' '+a+' '));
  if(term){indexes.push(index);q=(' '+q+' ').replace(' '+term+' ',' ').trim()}
 }
 // Allow both “an onion timer” and “a timer for the onions”.
 if(indexes.length===1)q=q.replace(/\ban timer\b/g,'a timer').replace(/ for(?: the| my)? for /,' for ').replace(/ for(?: the| my)?$/,'');
 return {indexes,q:q.replace(/\s+/g,' ')}
};

export function timerQuery(s,raw,now=Date.now()){
 if(!s||!Array.isArray(s.timers))return;
 const text=normalize(raw);
 if(!text)return;
 const control=voiceControl(raw);
 if(control==='clarify')return 'Do you want me to stay quiet or change a timer? No timer changed.';
 if(control)return;
 const edit=s.timerEdit;
 if(edit&&s.phase==='cook'&&edit.step===s.index&&now>=edit.at&&now-edit.at<=120000){
  const basis=basisOf(text),value=stripBasis(text);
  if(basis&&(!value||parseSeconds(value))){
   const target=s.timers.find(t=>t.index===edit.index&&t.end===edit.end);
   if(target)return adjust(s,target,value?parseSeconds(value):edit.seconds,basis,now)
  }
  if(/^(?:never mind|leave it|cancel that|no|forget it)$/.test(text)){
   delete s.timerEdit;return 'Timer unchanged.'
  }
 }
 const {indexes,q}=named(s,text);
 const selected=indexes[0];
 const active=s.timers.filter(t=>selected===undefined||t.index===selected);
 const past=recent(s).filter(t=>selected===undefined||t.index===selected);
 const last=past.at(-1);
 const hasTimer=/\b(?:timer|timers|countdown|alarm|alert|reminder)\b/.test(text);
 const subject=hasTimer||selected!==undefined;
 const history=/\b(?:last|previous|earlier|history|what happened to)\b/.test(text)&&hasTimer;
 const missed=/\b(?:miss(?:ed)? (?:it|anything|a timer|the timer|my timer|the alert|the alarm)|go off|gone off|went off|ring|rang|sound(?:ed)?)\b/.test(text);
 const elapsed=/\b(?:elapsed|how long (?:has|have|since|ago|did)|how much time has|time passed)\b/.test(text);
 const timeLeft=/\b(?:time|minutes?|seconds?|long)\b.*\b(?:remaining|left|to go|is up|been|passed)\b|^(?:time left|time up|is time up|remaining time|समय|कितना समय बचा है)$/.test(text);
 const pronoun=active.length>0&&/^(?:is it (?:done|over|up)(?: yet)?|has it finished|how long has it been|how long has it been running)$/.test(q);
 const status=history||missed||timeLeft||pronoun||/^(?:how long (?:on|for) (?:the )?timer|how long has it been|has the time run out)$/.test(q)
  ||subject&&(/^(?:timers?|timer done|timer status|status of (?:the )?timers?|countdown|time elapsed|elapsed time|is (?:the )?timer (?:done|up|over|running))$/.test(q)
   ||hasTimer&&(/^(?:did|do|does|is|are|was|were|has|have|what|whats|when|which|show|tell|check|how long (?:on|until)|how much (?:on|longer))\b/.test(q)||elapsed||/\b(?:done|finished|overdue|expired|running|ended|up|status)\??$/.test(q))
   ||elapsed&&/\b(?:been|running|ago|elapsed)\b/.test(q));
 if(status){
  const clocks=history?past.slice(/\b(?:timers|history)\b/.test(q)?-3:-1).reverse():[...active].sort((a,b)=>a.end-b.end);
  if(!history&&!clocks.length&&last)clocks.push(last);
  if(!clocks.length&&history)return 'No earlier timer recorded.';
  if(!clocks.length)return selected===undefined?'No timers running.':'No '+s.recipe.steps[selected].name+' timer recorded.';
  const lines=clocks.map(t=>{
   if(elapsed&&!/\b(?:ago|since .*end|overdue)\b/.test(q)){
    const time=started(t)?say(since(t.start,t.closedAt??now))+' elapsed.':'I don’t know when it started.';
    return label(t)+'. '+time+' '+(t.end>now&&!t.state?countdown(t.end,now).spoken+'.':describe(t,now))
   }
   return describe(t,now)
  });
  if(missed&&clocks.some(t=>t.end<=(t.closedAt??now)))lines.push('I can’t confirm whether the alarm sounded.');
  return lines.join(' ')
 }
 if(s.phase!=='cook')return;
 if(hasTimer&&/\b(?:maybe|or|either|between|do not|dont|never|not|should i|could i|can i|what if|if|might|would i|wait)\b|\d\s*[-–]\s*\d/.test(text))
  return /\b(?:or|either|between|maybe)\b/.test(text)?explain:'No timer changed. '+timerSummary(s,now);
 if(indexes.length>1&&/\b(?:timers?|minute|minutes|seconds?)\b/.test(text))return 'Please choose one timer. No timer changed.';
 const which=()=>active.length>1?'Which timer do you mean? '+active.map(t=>t.name).join(' or ')+'? Repeat the request with its name.':selected!==undefined?'No '+s.recipe.steps[selected].name+' timer is active.':'No timer is running. Say “set a timer for three minutes” to start one.';
 if(/^(?:pause|resume|freeze) (?:the |my )?timer$/.test(q))return 'Timer pausing is unavailable. '+timerSummary(s,now);
 const stop=q.match(/^(cancel|stop|clear|dismiss|silence|acknowledge)(?: (?:the|my|this))?(?: (?:timer|countdown|alarm|reminder|alert|check))?$/);
 if(stop&&(hasTimer||selected!==undefined||/^(?:dismiss|acknowledge) (?:the )?check$/.test(q))){
  const ack=['dismiss','silence','acknowledge'].includes(stop[1]);
  const targets=ack?active.filter(t=>t.end<=now):active;
  if(ack&&!targets.length)return 'No timer is due. '+timerSummary(s,now);
  return targets.length===1?timer(s,ack?'ack':'done',now,targets[0].index):which()
 }
 const add=q.replace(/^(?:(?:theyre|its|they are) )?still (?:firm|hard|not ready) /,'').replace(/ (?:to|on|for)(?: (?:the|my))?(?: timer)?$/,'');
 const extra=add.match(/^(?:add|extend (?:the )?timer by|give (?:me|it|them)) (.+)$/)||add.match(/^(.+ more (?:minutes?|seconds?))$/);
 if(extra){
  const amount=parseSeconds(extra[1].replace(/^another /,'one ').replace(' more ',' '));
  if(amount){
   if(selected===undefined&&active.length===1&&active[0].index!==s.index&&last?.index===s.index&&last.state==='acknowledged')
    return 'Which timer do you mean? Name the '+active[0].name+' timer or ask for a new '+last.name+' check.';
   if(!active.length&&last?.state==='acknowledged'&&(selected!==undefined||last.index===s.index))return timer(s,'start',now,last.index,amount);
   return active.length===1?timer(s,'add',now,active[0].index,amount):which()
  }
  if(hasTimer||/\b(?:minutes?|seconds?)\b/.test(add))return explain
 }
 const correction=q.match(/^(?:make (?:that|it)|(?:change|reset|set) (?:the |my )?(?:timer|it) to) (.+)$/);
 if(correction){
  const value=stripBasis(correction[1]);
  if(/^(?:[a-z]+|\d+)$/.test(value)&&!basisOf(q)&&parseSeconds(value+' minutes')&&active.length===1&&started(active[0])&&(active[0].end-active[0].start)%60000===0){
   const t=active[0],seconds=parseSeconds(value+' minutes');
   s.timerEdit={index:t.index,end:t.end,step:s.index,at:now,seconds};
   return label(t)+': '+say(seconds)+' total from the start, or from now? The timer is unchanged.'
  }
  const amount=parseSeconds(value);
  if(!amount)return hasTimer||/\b(?:minutes?|seconds?)\b/.test(q)?explain:undefined;
  if(active.length!==1)return which();
  return adjust(s,active[0],amount,basisOf(q)||(/^reset /.test(q)?'now':undefined),now)
 }
 const request=q.match(/^(?:start|set|initiate|begin)(?: (?:a|the|my))?(?: timer)?(?: for)? (.+)$/);
 if(!request||!hasTimer&&!/\b(?:minutes?|seconds?|hours?)\b/.test(q))return;
 if(selected!==undefined&&selected!==s.index)return active.length?describe(active[0],now):'Start the timer from the '+s.recipe.steps[selected].name+' step.';
 if(/^(?:start|set|initiate|begin) (?:the |a |my )?timer(?: for (?:it|that))?$/.test(q)){
  if(selected!==undefined)return timer(s,'start',now,selected);
  return; // Keep the existing current-step duration hint and default handling.
 }
 const parts=request[1].replace(/ timer$/,'').split(/ (?:no|actually|sorry|i meant|i mean) /);
 if(parts.length>2||parts.length===2&&!parseSeconds(parts[0].replace(/ timer$/,'')))return explain;
 const seconds=parseSeconds(parts.at(-1).replace(/^make (?:that|it) /,''));
 return seconds?timer(s,'start',now,s.index,seconds):explain
}
