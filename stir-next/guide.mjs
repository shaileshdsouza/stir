import {canSwapLater,optionalItem} from './quantity21.mjs';
import {cookNavigation} from './cook-navigation.mjs';
import {servings,previewPortions,applyPortions,undoPortions,portionPrompt,editIngredient,undoIngredient,ingredientWarning} from './plan.mjs';
import {createExplorer} from './explore.mjs';
import {createImporter} from './bring.mjs';
import {canResume,endRequest,finalReport,journeyTurn,recap,checkCue} from './plan.mjs';
import {prepOptions,skipGarnish} from './prep.mjs';
import {timerSummary,timerQuery,voiceControl,resolveCheck} from './timers.mjs';
import {cookingQuestion,rememberAnswer,conversationalChoice,clearChoiceFocus,retainAdvice,scopedOffer,applyIntent,cover,missing,offer as offerOptions,choose} from './intent.mjs';
import {knownIngredientPhoto} from './ingredient-match.mjs';
import {ingredientKey,pantry} from './pantry.mjs';
import {itemKey} from './pantry-view.mjs';
import {thumb,otherNames,hydrate} from './pantry-view.mjs';
import {LiveVoice,outsideCookingScope} from './live.mjs';
import {diagnostics} from './diagnostics.mjs';
import {needsReason,route,KitchenLive,facts,voiceSnapshot,reviewSpeech,verifySwapReport,swapSnapshot} from './handoff.mjs';
import {lines} from './phrases.mjs';
import {mark,confirmRest,checklist,checklistReceipt,ingredientConfirmation,replyDuration,preferred,swapName,suggestedDish,homeIntent,sample,create,sourceRecipe,restore,line,step,timer,command,https} from './plan.mjs';
import {countdown} from './countdown.mjs';
import {createTimerAudio} from './timer-audio.mjs';
import {youtubeId} from './import-ui.mjs';
import {selectStepClip,stepVideoURL} from './step-video.mjs';
const $=id=>document.getElementById(id),page=$('page'),sheet=$('sheet'),audio=createTimerAudio();
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn=(a,t,c='')=>`<button data-a="${a}" class="${c}">${t}</button>`;
const link=(url,t='Original source →')=>https(url)?`<a target="_blank" rel="noopener noreferrer" href="${esc(https(url))}">${t}</a>`:'';
const key='stir.guide.v1',bookKey=key+'.book',video='https://www.youtube.com/watch?v=QOUd3lvuhMM',guac='https://natashaskitchen.com/best-guacamole-recipe/';
let s,book=[],home=true,active=false,rec,locale='en-IN',version=0,busy=false,storage=true;
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let lastCook=null;
const readBook=raw=>JSON.parse(raw||'[]').map(x=>restore(JSON.stringify(x))).filter(Boolean);
function recover(raw){const cook=restore(raw);return canResume(cook)?cook:null}
try{
 lastCook=localStorage.getItem(key);
 s=recover(lastCook);
 if(lastCook&&!s){localStorage.removeItem(key);lastCook=null}
 book=readBook(localStorage.getItem(bookKey))
}catch{storage=false}
function persist(){
 try{
  const next=s&&s.phase!=='finish'?JSON.stringify(s):null;
  if(next===lastCook)return;
  if(localStorage.getItem(key)!==lastCook){queueMicrotask(syncRecovery);return}
  if(next)localStorage.setItem(key,next);else localStorage.removeItem(key);
  lastCook=next
 }catch{storage=false;log("STORAGE_FAILED")}
}
function saveBook(){
 try{localStorage.setItem(bookKey,JSON.stringify(book))}catch{storage=false;log("STORAGE_FAILED")}
}
const live=new KitchenLive(true),clips=new Map(),playing=new Set();
let hybrid=false,ctx,until=0,spoken='',lastSound=0,started=false,stamp=null,lastEcho=-Infinity,delays=0;
let sessionInfo='',offer=null,networkTries=0,retryMic,waiting=false;
const shareKey='stir.qa.transcripts.v2';
function preference(){try{return localStorage.getItem(shareKey)}catch{return null}}
function shareText(enabled,auto=false){
 qa.share(enabled,auto);$('transcripts').checked=enabled;
 if(!auto)try{localStorage.setItem(shareKey,enabled?'allow':'off')}catch{}
}
const qa=diagnostics(()=>({screen:home?'home':s?.phase||'home',step:s?.phase==='cook'?s.index+1:0,timers:s?.timers.length||0,duration:Math.max(0,Math.min(999999,Math.ceil(((s?.timers.at(-1)?.end||0)-Date.now())/1000)))}),(id,state,err,lost)=>{
 sessionInfo=state+(lost?' · Some events lost':'')+(err?' · Last issue '+err:'');
 $('trace').textContent='Session '+id+' · '+(lost?'Log incomplete':state);
 if($('traceDetail'))$('traceDetail').textContent=sessionInfo
});
const log=qa.emit;live.headers=qa.headers;live.trace=log;
// A link may open sharing settings. Only the checkbox can grant consent.
const personal=location.hash==='#share-test';
$('testNotice').hidden=false;
function applyTestLink(){
 if(location.hash!=='#share-test')return;
 queueMicrotask(()=>$('trace').click());
 history.replaceState(null,'',location.pathname+location.search)
}
window.addEventListener('hashchange',applyTestLink);
$('transcripts').onchange=e=>shareText(e.target.checked);
if(preference()==='allow')shareText(true,true);if(personal)applyTestLink();
let direct=null,coachingPaused=false;
function setCoachingPaused(paused){
 coachingPaused=paused;syncVoice();if(paused)clearQueue("Question cancelled while coaching is paused.");
 if($('pauseVoice'))$('pauseVoice').hidden=paused||!started||!direct;
 clearChoiceFocus(s);
 $('resumeVoice').hidden=!paused;
 $('quiet').hidden=true;
 $('heard').textContent='';
 if(paused){
  direct?.clearAudio();
  if(direct){direct.localAnnouncement=null;direct.outText=''}
  window.speechSynthesis?.cancel();
  $('reply').textContent='Coaching paused. Say “resume coaching” or tap Resume. Timer alerts stay on.';
 }else $('reply').textContent=home?'Coaching resumed.':recap(s);
 meter('Listening');
}
const clarifyTime='Should I pause coaching or add time to a timer? No timer changed.';
const stopMic=q=>/^(?:stop listening|mic off|mute|turn (?:the )?mic off)[.!?।]*$/i.test(q.trim());
const useLive=new URLSearchParams(location.search).get('voice')!=='hybrid';
function homeRequest(text){
 const q=text.toLowerCase().replace(/[.!?,]+$/,'').trim();
 return /^(?:(?:let’s|let's|please) )?(?:start fresh|fresh start|(?:start )?(?:a )?new (?:cook|session|cooking session)|start over)(?: for (?:two|2))?$/.test(q)?'fresh':homeIntent(q,offer)
}
function adoptCook(next){
 importer.cancel();clearEarlyStep();alerts.clear();live.discard();live.history=[];
 s=next;offer=null;home=false;render()
}
// Choosing a recipe opens clean prep. Only Resume uses the saved step.
function chooseAtHome(choice){
 if(choice==='resume'){
  if(!canResume(s))return 'There’s no interrupted cook to resume.';
  importer.cancel();home=false;offer=null;render()
 }else if(choice==='guac'&&s?.recipe.sourceUrl!==guac){
  load(guac,s);return 'Loading Guacamole.'
 }else if(['sample','fresh','guac'].includes(choice)){
  adoptCook(create(choice==='sample'?sample:s?.recipe||sample))
 }else return '';
 log('SELECTED',choice==='fresh'?'sample':choice);
 return recap(s)
}
function resumePanel(){
 if(!canResume(s))return '';
 return `<section class="between wrap resume" aria-label="Unfinished cook"><div><b>${esc(s.recipe.title)}</b><br><small>${esc(status())}</small>${s.timers.length?'<p class="fine">Ending or starting a new cook stops these timers.</p>':''}</div><div class="row wrap">${btn('resume','Resume','primary')}${btn('endPrevious','End previous session')}</div></section>`
}
// Keep the same controls and shortcuts on the active recipe.
const paths={
 more:'M4 12h.1m7.9 0h.1m7.9 0h.1',
 chevron:'M6 9l6 6 6-6',
 text:'M4 5h16M12 5v14M8 19h8',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0',
 moon:'M20.8 14.6A9 9 0 0 1 9.4 3.2a9 9 0 1 0 11.4 11.4Z',
 search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
 arrow:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
 book:'M6 3.5h12a1 1 0 0 1 1 1V21l-7-4-7 4V4.5a1 1 0 0 1 1-1Z',
 options:'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
 wave:'M2 10v4m4-8v12M10 3v18m4-14v10m4-12v14m4-9v4',
 repeat:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
 play:'M7 4v16l13-8Z',clock:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 8v5l3 2M10 2h4',
 pause:'M8 5v14M16 5v14',stop:'M5 5h14v14H5Z',close:'M6 6l12 12M6 18 18 6',
 list:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 pen:'M4 16 16 4l4 4L8 20l-5 1Zm10-10 4 4'
};
function glyph(key){return '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>'}
function theme(mode,save=false){
 const light=mode==='light',button=document.querySelector('[data-a=theme]');
 document.documentElement.dataset.theme=light?'light':'dark';
 document.querySelector('meta[name=theme-color]').content=light?'#fffaf1':'#101310';
 button.innerHTML=glyph(light?'moon':'sun');
 button.title='Switch to '+(light?'dark':'light')+' mode';button.setAttribute('aria-label',button.title);
 if(save){
  fx.pop(button.querySelector('svg'));
  try{localStorage.setItem('stir.theme',mode)}catch{}
 }
}
// Animation never gates an action. Only animate changes to committed screen state.
function makeFeedback(){
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const ease='cubic-bezier(.18,.8,.2,1)',playingFX=new Set();
 function move(el,frames,duration=235,delay=0){
  if(!el?.animate||reduce.matches||document.hidden)return;
  const a=el.animate(frames,{duration,delay,easing:ease,fill:'backwards'});
  playingFX.add(a);
  a.oncancel=a.onfinish=()=>playingFX.delete(a)
 }
 function enter(el,y=6,delay=0){
  move(el,[{opacity:.36,transform:'translateY('+y+'px)'},{opacity:1,transform:'translateY(0)'}],230,delay)
 }
 function pop(el){
  move(el,[{transform:'scale(.88)'},{transform:'scale(1.075)',offset:.48},{transform:'scale(1)'}],300)
 }
 function trace(el){
  move(el,[{strokeDasharray:'1',strokeDashoffset:1},{strokeDasharray:'1',strokeDashoffset:0}],270)
 }
 function highlight(el){
  move(el,[{backgroundColor:'var(--wash)'},{backgroundColor:'transparent'}],680)
 }
 let prev=null;
 function draw(){
  const view=document.body.dataset.view, idx=s?.index, rows=Array.from(page.querySelectorAll('.prep .ingredient'));
  const inventory=rows.map(row=>({ready:row.querySelector('.checkItem')?.getAttribute('aria-pressed')==='true',label:row.querySelector('.itemLabel')?.textContent}));
  const changed=prev?.view!==view, direction=(idx??0)-(prev?.idx??0);
  const stepTrace=page.querySelector('.stepTrace');
  if(stepTrace){
   const fraction=(idx+1)/s.recipe.steps.length;
   stepTrace.style.transform='scaleX('+fraction+')';
   if(changed||direction){
    move(stepTrace,[{transform:'scaleX('+(changed?0:prev.fraction)+')'},{transform:'scaleX('+fraction+')'}],360);
    const from=changed?0:direction<0?-8:8;
    move(page.querySelector('.step'),[{opacity:.4,transform:'translate('+from+'px,'+(changed?6:0)+'px)'},{opacity:1,transform:'translate(0,0)'}],250);
    enter(page.querySelector('.stepFoods'),5,35);
    enter(page.querySelector('.currentStage span'),-3);
   }
  }else if(changed){
   if(view==='home'){
    enter(page.querySelector('.findBar'));
    page.querySelectorAll('.picks .hero').forEach((el,i)=>enter(el,7,35+i*40));
    enter(page.querySelector('.bring29'),5,65)
   }
   if(view==='prep'){enter(page.querySelector('.prep .picture'));enter(page.querySelector('.prep section'),6,30)}
   if(view==='finish'){
    enter(page.querySelector('.simple'));
    trace(page.querySelector('.finishMark .bowl'));
    page.querySelectorAll('.steam').forEach((el,i)=>move(el,[{transform:'translateY(6px)',opacity:0},{opacity:1,transform:'translateY(-1px)',offset:.65},{transform:'translateY(0)'}],520,115+i*75))
   }
  }
  if(!changed&&view==='prep'){
   let count=0;
   rows.forEach((row,i)=>{
    const old=prev.inventory[i], item=inventory[i];if(!old)return;
    if(item.ready!==old.ready){
     const b=row.querySelector('.checkItem');
     if(count++<8){
      pop(b);if(item.ready)trace(b?.querySelector('path'))
     }
    }
    if(old.label!==item.label)highlight(row)
   });
   if(count){pop(page.querySelector('.prep section .between b'));if(!page.querySelector('[data-a=rest]'))pop($('actions').querySelector('[data-a=start]'))}
  }
  prev={view,idx,inventory,fraction:stepTrace?(idx+1)/s.recipe.steps.length:0};
  const keyboard=document.querySelector('button[data-a=type]');
  keyboard.setAttribute('aria-expanded',String(!$('type').hidden));
  keyboard.title=$('type').hidden?'Type a question':'Close keyboard';
  keyboard.setAttribute('aria-label',keyboard.title)
 }
 const clocks=new Map();
 function times(sorted,now,replaced){
  const list=$('clocks').querySelectorAll('.clock');
  list.forEach((el,j)=>{
   const t=sorted[j],key=t.index,old=clocks.get(key),expired=t.end<=now;
   const left=Number.isFinite(t.start)&&t.end>t.start?Math.min(1,Math.max(0,(t.end-now)/(t.end-t.start))):null;
   const line=el.querySelector('.timeTrace');
   if(line){
    if(left===null)line.hidden=true;
    else if(line.dataset.at!==String(Math.ceil((t.end-now)/1000))){
     line.dataset.at=String(Math.ceil((t.end-now)/1000));line.style.transform='scaleX('+left+')'
    }
   }
   if(!replaced)return;
   if(!old)enter(el,7);
   else if(old.end!==t.end&&!expired){pop(el.querySelector('strong'));highlight(el.querySelector('.grow'))}
   else if(expired&&!old.expired)move(el,[{boxShadow:'inset 0 0 0 2px var(--gold)'},{boxShadow:'inset 0 0 0 2px transparent'}],780);
   clocks.set(key,{end:t.end,expired})
  });
  if(replaced)for(const key of clocks.keys())if(!sorted.some(t=>t.index===key))clocks.delete(key)
 }
 function observe(el,fn,options={childList:true}){new MutationObserver(fn).observe(el,options)}
 let lastText='',lastAt=-Infinity;
 observe($('reply'),()=>{
  const el=$('reply'),v=el.textContent;
  if(v&&!el.querySelector('.timerReceipt')&&v!==lastText&&(!lastText||!v.startsWith(lastText)&&performance.now()-lastAt>380)){
   enter(el,3);lastAt=performance.now()
  }
  lastText=v
 });
 observe($('heard'),()=>{
  const t=$('heard');
  if(!t.textContent){t.removeAttribute('role');t.removeAttribute('aria-label');t.removeAttribute('tabindex');return}
  t.setAttribute('role','button');t.tabIndex=0;t.setAttribute('aria-label','Edit request. '+t.textContent)
 });
 const attrs={attributes:true,attributeFilter:['hidden']};
 for(const key of ['type','timerDecision','recovery'])observe($(key),()=>{
  if(!$(key).hidden)enter($(key),5);
  if(key==='type'){
   const button=document.querySelector('button[data-a=type]');
   button.title=$('type').hidden?'Type a question':'Close keyboard';button.setAttribute('aria-label',button.title);
   button.setAttribute('aria-expanded',String(!$('type').hidden))
  }
 },attrs);
 observe(sheet,()=>{if(sheet.open)enter(sheet,matchMedia('(max-width:860px)').matches?14:6)}, {attributes:true,attributeFilter:['open']});
 document.addEventListener('toggle',e=>{
  if(e.target.tagName==='DETAILS'&&e.target.open)enter(e.target.querySelector('summary + *'),-4)
 },true);
 // The same phase and level indicators work for mic input and audible answers.
 const button=$('mic'), starts=new WeakMap();
 let raf=0,phase='off',lastRead=0,low=0,texture=0;
 function level(value){
  if(reduce.matches||document.hidden||!['hearing','speaking'].includes(phase))return;
  const target=Math.min(1,Math.sqrt(Math.max(0,value))*2.35);
  low=target>low?target:low*.52+target*.48;texture+=.67;
  button.classList.add('audioLevel');
  button.querySelectorAll('.voiceWave path').forEach((bar,j)=>{
   bar.style.setProperty('--peak',String((.17+low*(.72+.24*Math.sin(texture+j*1.18))).toFixed(2)))
  })
 }
 // Read a short window at the playback clock. Never open a second audio stream.
 function readOutput(now){
  raf=0;if(reduce.matches||phase!=='speaking'||document.hidden)return;
  if(now-lastRead>=45){
   lastRead=now;
   const nodes=direct?.sources||playing;
   if(nodes?.size){
    for(const node of nodes){
     const time=node.context?.currentTime-starts.get(node),buf=node.buffer;
     if(!buf||!(time>=0&&time<buf.duration))continue;
     const x=buf.getChannelData(0),at=Math.floor(time*buf.sampleRate),stop=Math.min(at+720,x.length);
     let sum=0,n=0;
     for(let i=at;i<stop;i+=6){sum+=x[i]*x[i];n++}
     if(n)level(Math.sqrt(sum/n));break
    }
   }
  }
  if((direct?.sources?.size||playing.size)&&phase==='speaking')raf=requestAnimationFrame(readOutput)
 }
 function voice(next){
  if(next===phase&&document.body.dataset.voice===next)return;
  phase=next;document.body.dataset.voice=next;
  cancelAnimationFrame(raf);raf=0;low=0;
  button.classList.remove('audioLevel');
  if(next==='speaking'&&!reduce.matches)raf=requestAnimationFrame(readOutput)
 }
 function playback(source,start){starts.set(source,start)}
 function stopFX(){
  for(const a of playingFX)a.cancel();playingFX.clear();
  cancelAnimationFrame(raf);raf=0;button.classList.remove('audioLevel')
 }
 reduce.addEventListener?.('change',stopFX);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFX()});
 voice('off');
 return {draw,enter,times,voice,level,playback,pop,highlight}
}

const fx=makeFeedback();
function setupHeader(){
 $('latency').setAttribute('role','status');
 $('latency').setAttribute('aria-atomic','true');
 for(const el of document.querySelectorAll('header [aria-label],dialog button.close'))el.title=el.getAttribute('aria-label')||'Close';

 const keyboard=document.querySelector('[data-a=type]');
 keyboard.lastChild.textContent='';
 keyboard.insertAdjacentHTML('beforeend','<span>Type</span>');
 keyboard.title='Type a question';
 const output=$('reply').parentElement;
 output.insertAdjacentHTML('beforeend','<button data-a="hideCaption" class="flat" aria-label="Dismiss response">'+glyph('close')+'</button>');
 const b=document.querySelector('header [data-a=book]');
 b.innerHTML=glyph('book')+'<span>Saved</span>';b.setAttribute('aria-label','Saved recipes');b.title='Saved recipes';
 b.insertAdjacentHTML('afterend',btn('theme','','flat square'));
 document.querySelector('header [data-a=settings]').innerHTML=glyph('options');
 let mode='dark';try{mode=localStorage.getItem('stir.theme')||mode}catch{}
 theme(mode)
}
function sessionControls(){
 return '<div class="row wrap sessionControls">'+btn('home',glyph('pause')+'Pause','flat gold')+btn('endCook',glyph('stop')+'End','flat')+'</div>'
}
function leaveCook(end){
 const hadTimers=!!s?.timers.length,owned=!!s;
 importer.cancel();stop();offer=null;home=true;
 if(end||!canResume(s)){s=null;alerts.clear()}
 $('cmd').value='';$('type').hidden=true;
 render(true,owned);$('reply').textContent=end?'Session ended.'+(hadTimers?' Timers stopped.':''):''
}
function completeCook(){
 // The optional notes screen doesn't own a live session or its timers.
 stop();offer=null;alerts.clear();s.timers=[];
 $('reply').textContent='';$('cmd').value='';$('type').hidden=true;
 render()
}
function syncRecovery(){
 try{
  book=readBook(localStorage.getItem(bookKey));
  const raw=localStorage.getItem(key);
  if(raw===lastCook)return;
  lastCook=raw;
  // Another tab can clear a pristine example on boot without closing
  // this tab's first untouched prep screen.
  if(!raw&&!home&&s?.phase==='prep'&&!canResume(s))return;
  if(sheet.open)sheet.close();
  importer.cancel();stop();offer=null;home=true;alerts.clear();
  s=recover(raw);$('reply').textContent='';render(true,false)
 }catch{storage=false}
}
window.addEventListener('storage',e=>{if(e.key===null||e.key===key||e.key===bookKey)syncRecovery()});
window.addEventListener('pageshow',e=>{if(e.persisted)syncRecovery()});
let repairText='',narrationRetry=null,voiceWait,queued,deviceFallback=false;
const memory=new WeakMap();
function showWait(until,kind){
 voiceWait={until,kind,last:$('reply').textContent};updateWait()
}
function updateWait(){
 const w=voiceWait;if(!w)return;
 if($('reply').textContent!==w.last){voiceWait=null;return}
 const n=Math.max(0,Math.ceil((w.until-Date.now())/1000));
 const prompt=w.kind==='question'?'Retry your question.':'Tap Talk to Stir to reconnect.';
 const reason=w.kind==='hosted-busy'||w.kind==='question'?'Preview busy':w.kind?.startsWith('pilot-')?'Preview limit reached':'Gemini rate limit';
 const t=n?reason+' · Retry in '+n+'s. '+(w.kind==='hosted-busy'?'Tap to check sooner. ':'')+'Recipe controls still work.':prompt;
 if(t!==w.last)$('reply').textContent=w.last=t;
 if(!n)voiceWait=null
}
function queueMessage(t){
 let el=$('followup');
 if(!el){el=document.createElement('div');el.id='followup';el.className='fine';el.setAttribute('role','status');$('reply').after(el)}
 el.hidden=!t;el.textContent=t||''
}
function clearQueue(msg){
 if(!queued)return;queued=null;queueMessage(msg)
}
function flushQuestion(){
 const q=queued;if(!q)return;
 if(q.cook!==s||q.home!==home||q.session!==direct||q.phase!==s?.phase||q.step!==s?.index||coachingPaused||q.until<Date.now()||sheet.open||document.hidden||q.version!==version){
  clearQueue('Question cancelled. Ask again when ready.');return
 }
 if(direct.phase==='hearing'||direct.localAnnouncement||direct.turnBusy||direct.pendingReply||direct.sources.size||!direct.ready)return;
 if(direct.askText(q.text)){clearQueue('');showHeard(q.text,true);log('ROUTE_GEMINI','question')}
}
function clearRecovery(){
 narrationRetry=null;
 $('recovery').replaceChildren();$('recovery').hidden=true
}
function showRecovery(text,allowQuestion=false,line=''){
 narrationRetry=line&&direct?{line,cook:s,phase:s?.phase,index:s?.index,version,session:direct}:null;
 repairText=String(text||'').slice(0,1200);
 $('recovery').innerHTML=(narrationRetry?btn('readReply','Hear reply'):'')+(allowQuestion&&repairText?btn('askAgain','Retry question'):'')+btn('fixWords',repairText?'Edit words':'Type instead')+btn('dismissRecovery','Dismiss','flat');
 $('recovery').hidden=false
}
function showHeard(t,typed=false){
 repairText=t;
 $('heard').textContent=(typed?'Typed “':'Heard “')+t+'”';
 if(!typed){$('heard').setAttribute('role','button');$('heard').tabIndex=0;$('heard').setAttribute('aria-label','Edit what Stir heard. '+t)}
}
$('heard').onclick=()=>{if($('heard').textContent&&repairText)editWords()};
$('heard').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();editWords()}};
function editWords(){
 clearRecovery();$('type').hidden=false;$('cmd').value=repairText;$('cmd').focus();
 $('cmd').select();$('cmd').scrollIntoView({block:'nearest'})
}
const adviceQuestion=q=>cookingQuestion(q)||/^(?:what\b|what['’]s|how (?!much time|long.*timer|many\b)|why\b|would\b|is\b|are\b|should\b|can (?:i|we)\b|could (?:i|we)\b|do (?:i|we)\b|does\b|which\b|tell me about\b)/i.test(q.trim())&&!/\b(?:timers?|next step|previous step|start cooking|repeat|how (?:much|many) (?:time|minutes|seconds)|where (?:was|am) i)\b/i.test(q);
const answerInstruction='Answer the cooking question directly, using the actual amounts and method. For too much or too little, give a starting amount and explain why. Compare substitutions by role, quantity and technique. Consider ingredients outside the list. When a sound could mean two things, ask one brief clarifying question. No recipe changes.';
function startDirect(){
 voiceWait=null;
 clearRecovery();
 if(direct)return;
 stop();active=true;started=false;
 let input='',output='',reported=false,playback=false,unconfirmed=false;
 let recent=(!home&&s&&memory.get(s))||[],sequence=0,contextCook=s,replyProposal,turnStart=null;
 let heldQuestion='',heldCook=null,viewerStart=null;
 function recoverableQuestion(){
  const q=(typedTurn?.raw||input||'').trim();
  return cookingQuestion(q)&&!confirmed&&!unconfirmed&&q.length<=1200?q:''
 }
 const audit=(code)=>{if([409,499].includes(code))log('PROVIDER_'+code,'direct')};
 const remember=()=>{
  if(input&&output&&s&&!home)rememberAnswer(s,input,output);
  if(input&&output)recent=[...recent.slice(-7),{question:input.slice(0,160),reply:output.slice(0,280)}];if(!home&&s&&contextCook===s)memory.set(s,recent);
  input=output='';reported=false;unconfirmed=false;stamp=null
 };
 let waitingHint,noWords,confirmed='',turnVersion=null,typedTurn=null;
 function clearWait(){clearTimeout(waitingHint);clearTimeout(noWords)}
 function waitForReply(progress=false){
  clearWait();if(progress||coachingPaused||!input||output||turnVersion!==version)return;
  waitingHint=setTimeout(()=>{if(direct===session&&!output&&!coachingPaused&&version===turnVersion&&!document.hidden)meter('Checking your question…')},950)
 }
 const seen=new Set();
 const session=new LiveVoice({
  profile:'free',language:'auto',cookId:crypto.randomUUID(),
  liveConfig:{phone:true,mediaOutput:new URLSearchParams(location.search).get('output')==='media',hosted:true,headers:qa.headers,
    onLevel:rms=>{if(direct===session&&!coachingPaused&&!session.rejoining&&session.phase==='hearing')fx.level(rms)},
    onPlayback:fx.playback},
  onReady(){
   if(direct!==session)return;
   started=true;mic();log('GEMINI_READY','direct');meter('Listening');
   $('reply').textContent=home?'Ask “What can we cook today?”':s?.phase==='prep'?(checklist(s).allReady?checklistReceipt(s):'Check your ingredients or say “start cooking”.'):'Say “repeat” or ask a cooking question.'
  },
  isQuiet:()=>coachingPaused,
  onReplyProgress(){if(direct===session){waitForReply(true);if(!playback&&!coachingPaused)meter('Preparing audio…')}},
  onReplyPreview(text){
   if(direct===session&&!coachingPaused&&turnVersion===version&&!sheet.open){
    $('reply').textContent=text;
    if(!playback)meter('Preparing audio…')
   }
  },
  onReplyStall({reason}){
   if(direct!==session||coachingPaused||document.hidden||turnVersion!==null&&turnVersion!==version)return;
   clearWait();log('RESPONSE_ERROR',reason?.replaceAll('-','_')||'direct');
   const text=typedTurn?.raw||input;
   let answer=confirmed&&!confirmed.includes('offer_substitutes')?confirmed:'';
   if(!answer&&input&&/\b(?:instead|substitute|missing|don't think i have|don't have|without)\b/i.test(input)&&
      !home&&s?.phase==='prep'&&s.proposal&&!s.proposal.options.length&&
      input.toLowerCase().includes(s.recipe.ingredients[s.proposal.i][0].toLowerCase())){
    const opts=prepOptions(s,s.proposal.i);
    if(opts.length&&offerOptions(s,s.proposal.id,opts)){
     if(s.proposal.i===7)s.proposal.namedOnly=true;
     render(false);answer='Recipe options include '+opts.map(o=>o.amount+' '+o.name).join(' or ')+'. Tell me what you have.';
    }
   }
   $('reply').textContent=answer||'The reply stalled. I’m still listening. Ask again or correct the words.';
   showRecovery(text,!answer&&adviceQuestion(text),answer);
   meter(answer?'Mic on · Reply saved':'Mic on · reply interrupted');
  },
  onHeard(t){
   if(coachingPaused){turnVersion=version;return}
   if(direct!==session)return;
   if(!input){viewerStart=viewerContext();confirmed='';turnVersion=version;turnStart=home?null:swapSnapshot(s)}typedTurn=null;clearRecovery();input=t;waitForReply();showHeard(t)
  },
  onReply(t){
   if(direct!==session||coachingPaused)return;
   clearWait();if(!output)replyProposal=s?.proposal?.id;output=t;$('reply').textContent=t;showViewerText(t);
  },
  onFinalInput(t){
   if(direct!==session||reported||unconfirmed)return;
   if(earlyStep&&!earlyAnswer(t))clearEarlyStep();
   if(!coachingPaused)relevantItem(t);
   const control=voiceControl(t);
   if(coachingPaused||control==='quiet'||control==='clarify'||stopMic(t)){
    session.onCommand(t,{timerTranscript:t,callId:'local-control-'+ ++sequence,local:true});return
   }
   if(localVisual(t)||!home&&s?.phase==='cook'&&mediaAction(t)){
    return session.onCommand(t,{timerTranscript:t,callId:'local-video-'+ ++sequence,local:true})
   }
   if(sheet.open)return;
   if(t?.trim()&&s&&(endRequest(t,home)||!home&&finalReport(s,t))){
    return session.onCommand(t,{timerTranscript:t,callId:'local-end-'+ ++sequence,local:true})
   }
   if(home){
    if(t?.trim()&&homeRequest(t))session.onCommand(t,{timerTranscript:t,callId:'local-final-'+ ++sequence,local:true});
    return
   }
   // Only use complete, paired user text. Never replay an interrupted or rejected tool.
   if(!s||!t.trim())return;
   if(earlyStep&&earlyAnswer(t)){
    return session.onCommand(t,{timerTranscript:t,callId:'timer-decision-'+ ++sequence,local:true})
   }
   if(cookingQuestion(t)){
    conversationalChoice(s,t,{intent:'advice'});
    return
   }
   const trial=structuredClone(s),check=resolveTurn(trial,t,{intent:'local'});
   if(!check.local&&JSON.stringify(trial)===JSON.stringify(s)){
    if(/timer|start cooking|next step|instead|don't have|i'm using/i.test(t))log('ACTION_MISSED','direct');
    return
   }
   session.onCommand(t,{timerTranscript:t,callId:'local-final-'+ ++sequence,local:true});
  },
  onCommand(_requested,{timerTranscript,callId,local=false,proposal,suggestions=false}){
   if(direct!==session)return 'Session closed.';
   const state=guidance=>{
    if(contextCook!==s){recent=[];contextCook=s}
    return voiceSnapshot(home?null:s,guidance,recent,timerTranscript||typedTurn?.raw||input,videoFacts())
   };
   const heard=timerTranscript?.trim()||'';
   const request=voiceControl(heard,proposal?.intent);
   const current=callId&&!seen.has(callId)&&!reported&&(turnVersion===null||version===turnVersion);
   if(current&&input?.length>1200){
    reported=true;seen.add(callId);return state('Ask for a shorter request. No changes were made.')
   }
   if(current&&stopMic(heard)){stop();return 'Microphone off.'}
   const source=heard||typedTurn?.raw||'';
   if(current&&!suggestions&&!coachingPaused&&source&&!request){
    relevantItem(source);
    const receipt=visualAction(source,proposal,viewerStart);
    if(receipt){
     seen.add(callId);reported=true;clearWait();confirmed=receipt;$('reply').textContent=receipt;
     return {result:state(receipt),silent:true,screenHandled:true}
    }
   }
   const localVideo=!home&&s?.phase==='cook'&&mediaAction(source);
   const media=localVideo||(videoIntents.has(proposal?.intent)?proposal.intent:null);
   if(current&&media&&!suggestions&&!coachingPaused&&source&&!stopMic(source)&&!request){
    seen.add(callId);reported=true;clearWait();
    if(heard){logStart(heard,true);log(local?'FINAL_RECOVERED':'LIVE_TOOL','direct')}
    const result=operateViewer(media,source,viewerStart);
    if(result.handled){
     confirmed=result.text;
     return {result:state(result.text+' The screen confirmed the action. End silently.'),silent:true,screenHandled:true}
    }
    return {result:state(result.text),readOnly:true}
   }
   if(current&&heard&&earlyStep&&!earlyAnswer(heard))clearEarlyStep();
   if(current&&heard&&sheet.open&&portionDraft&&!coachingPaused&&$('reviewStatus')){
    const utterance=heard.trim().toLowerCase().replace(/[.!।]+$/,'');
    if(/^(?:apply (?:the )?(?:amounts|servings|changes|reviewed amounts)|confirm servings)$/.test(utterance)){
     seen.add(callId);reported=true;
     if(portionDraft.pending||!portionDraft.plan.complete)return state('The review is not complete. Check the estimate and confirm on screen. Nothing changed.');
     commitPortions();return state(portionDraft?'Could not apply. Check the current preview.':'The confirmed amounts are on the list and affected steps.')
    }
    if(/^(?:cancel|never mind|close)$/.test(utterance)){sheet.close();seen.add(callId);reported=true;return state('Preview cancelled. Nothing changed.')}
   }
   if(current&&sheet.open&&heard&&!coachingPaused&&!mediaAction(heard)&&proposal?.intent==='advice'&&cookingQuestion(heard)){
    seen.add(callId);reported=true;
    const preview=portionDraft?.plan;
    return {readOnly:true,result:state('Read-only while '+sheet.querySelector('h2')?.textContent?.slice(0,100)+' is open. '+(preview?.ok?'Draft only for '+preview.to+' servings in '+preview.batches+' batches. ':'')+answerInstruction)}
   }
   if(current&&!heard&&typedTurn&&(!sheet.open||viewer())){
    seen.add(callId);reported=true;
    if(typedTurn.cook===s&&!home&&s)conversationalChoice(s,typedTurn.raw,{...proposal,intent:'advice'});
    return {result:state(answerInstruction),readOnly:true}
   }
   if(coachingPaused){
    if(current&&heard&&request==='resume'){
     seen.add(callId);reported=true;clearWait();setCoachingPaused(false);
     return state('Coaching resumed. Recap the current step briefly. No timer or recipe change.')
    }
    return 'Coaching paused. Ignore this input and stay silent. No action.'
   }
   if(current&&heard&&request==='quiet'){
    seen.add(callId);reported=true;clearWait();input=output='';replyProposal=null;confirmed='';
    setCoachingPaused(true);return 'Coaching paused. Stay silent until explicit resume. No timer or recipe change.'
   }
   if(current&&heard&&request==='clarify'){
    seen.add(callId);reported=true;confirmed=clarifyTime;clearChoiceFocus(s);
    $('reply').textContent=confirmed;return state(confirmed)
   }
   if(current&&!heard&&proposal?.intent==='advice'&&!sheet.open){
    seen.add(callId);reported=true;clearChoiceFocus(s);
    return {result:state('Read-only. '+answerInstruction),readOnly:true}
   }
   if(suggestions){
    if(explorer.receive(proposal))return {result:state('Options displayed. Do not change the recipe.'),silent:true};
    if(!s||home||!callId||seen.has(callId)||!proposal||sheet.open)return state('No new suggestions.');
    seen.add(callId);
    const ok=receiveOffers(s,proposal);
    if(ok&&s.proposal?.options?.length){
     confirmed='You can use '+s.proposal.options.map(o=>o.amount+' '+o.name).join(' or ')+'. Which would you like?';
     $('reply').textContent=confirmed;
    }
    return state(ok?'Describe only these displayed options. Ask which to use.':'No proposal changed. Ask the cook to clarify.')
   }
   // More than one tool can refer to one question. Never perform a
   // second action or turn a read-only follow-up into a failed command.
   if(reported&&callId&&!seen.has(callId)&&!heard&&!sheet.open&&turnVersion===version){
    seen.add(callId);
    if(confirmed)return state('Already handled. '+confirmed);
    if(cookingQuestion(input||typedTurn?.raw||''))return {result:state(answerInstruction),readOnly:true};
    return state('No further changes. Use the current recipe and wait for the cook.')
   }
   // current snapshot is rebuilt on every turn, including the first after renewal
   if((turnVersion!==null&&version!==turnVersion)||!callId||seen.has(callId)||!timerTranscript?.trim()||reported||(sheet.open&&!mediaAction(timerTranscript))){
    unconfirmed=true;log('LIVE_UNCONFIRMED','direct');
    return state('No action taken. Ask the cook to repeat or use touch.')
   }
   // Validate changes against current speech and the active recipe.
   seen.add(callId);reported=true;
   const raw=timerTranscript.trim();logStart(raw,true);log(local?'FINAL_RECOVERED':'LIVE_TOOL','direct');
   if(s&&endRequest(raw,home)){leaveCook(true);return {result:'Session ended.',silent:true}}
   let q=raw.toLowerCase().replace(/[.!।]+$/,'').trim();
   if(/^(?:start cooking(?:[, ]+|$))+$/.test(q)&&s?.phase==='prep'&&!home)q='start cooking';
   
   if(spokenPortions(raw)){
    confirmed='Serving review opened. Check the amounts and confirm before using them.';
    $('reply').textContent=confirmed;
    return {result:state('Serving preview requested for '+portionDraft.plan.to+'. No change to saved quantities yet. The screen shows the draft. End silently.'),silent:true,screenHandled:true}
   }
   const explicitReport=!home&&s?.phase==='prep'&&ingredientConfirmation(raw);
   const explicitAction=home?['sample','guac','fresh','resume'].includes(homeRequest(q)):finalReport(s,raw);
   if(!explicitAction&&(proposal?.intent==='unclear'&&!explicitReport&&!cookingQuestion(raw)||proposal?.intent==='cancel')&&!(earlyStep&&earlyAnswer(raw))){
    clearChoiceFocus(s);unconfirmed=true;
    confirmed=proposal.intent==='cancel'?'No changes made.':'Could you clarify what you mean? Nothing changed.';
    return state(confirmed)
   }
   if(home){
    const choice=homeRequest(q);
    if(s&&s.phase==='cook'){
     const report=timerQuery(s,raw);
     if(report){persist();tick();confirmed=report;$('reply').textContent=report;return state(report)}
    }

    if(choice==='choices'||!choice&&/^(?:what|suggest|recommend).*(?:cook|make|recipe|dinner|breakfast|lunch)/i.test(q)){
     presentOffer(null);return {result:state('Recommend a suitable dish based on the request. Do not load it.'),readOnly:true}
    }
    if(!choice)return {result:state('Answer the cooking question. Keep the current screen.'),readOnly:true};
    confirmed=chooseAtHome(choice);
    $('reply').textContent=confirmed;
    return state(confirmed)
   }
   const before=JSON.stringify(s),index=s.index,phase=s.phase;
   if(!explicitAction&&cookingQuestion(raw)&&(!/^how (?:much|many)\b/i.test(raw)||needsReason(raw)||proposal?.intent==='advice')){
    conversationalChoice(s,raw,{...proposal,intent:'advice'});
    return {result:state(answerInstruction),readOnly:true}
   }
   const result=resolveTurn(s,raw,proposal);
   const changed=before!==JSON.stringify(s);
   if(changed&&s.phase==='finish'&&phase!=='finish'){
    completeCook();return {result:'Session ended.',silent:true}
   }
   if(changed){
    if(index!==s.index||phase!==s.phase)delete s.durationHint;
    render(index!==s.index||phase!==s.phase);
    log('ACTION_APPLIED',intentTag(q))
   }else if(/start cooking|timer|next step|instead|don't have|i'm using|what.s next/i.test(q)){
    log(/which|duration|how long|still missing|please confirm|did you mean/i.test(result.text||'')?'ACTION_CLARIFY':/already|remaining/i.test(result.text||'')?'ACTION_UNCHANGED':'ACTION_REVIEW',intentTag(q))
   }
   if(!changed&&result.ask)return {result:state(answerInstruction),readOnly:proposal?.intent==='advice'||cookingQuestion(raw)};
   if(result.text&&!result.text.includes('offer_substitutes')&&!/Offer only the displayed/.test(result.text))confirmed=result.text;
   const changedSwap=turnStart&&turnStart!==swapSnapshot(s);
   const starting=phase==='prep'&&s.phase==='cook';
   if(changed&&(changedSwap||starting)){
    confirmed=starting&&!explicitReport?step(s).text:result.text;
    if(confirmed){
     $('reply').textContent=confirmed;log(starting?'STEP_CONFIRMED':'SWAP_CONFIRMED','direct');
     return state('Say exactly this confirmed result. Do not ask again. '+confirmed)
    }
   }
   if(s.phase==='prep'&&confirmed&&(explicitReport||proposal?.intent==='all_ready')&&checklist(s).remaining===0){
    $('reply').textContent=confirmed;
    return state('Acknowledge the saved checklist once. Ask only about unresolved items. '+confirmed)
   }
   if(changed&&s.phase==='prep'&&s.proposal?.options.length&&['missing','suggest'].includes(proposal?.intent)){
    confirmed='You can use '+s.proposal.options.map(o=>o.amount+' '+o.name).join(' or ')+'. Which would you like?';
    $('reply').textContent=confirmed;reveal(s.proposal.i);
    return state(confirmed)
   }
   if(result.text&&earlyStep?.text===result.text){
    $('reply').textContent=result.text;
    return state('Read this exact readiness question and wait. No step or timer has changed. '+result.text)
   }
   if(result.text)$('reply').textContent=result.text.includes('offer_substitutes')?'Looking for alternatives…':result.text;
   if(s.phase==='prep'&&s.proposal&&changed)reveal(s.proposal.i);
   if(/which timer|choose a timer/i.test(result.text||''))log('CLARIFY');
   if(!changed&&s.phase==='prep'&&/\b(start|timer|begin|next|continue|resume|let.s cook)\b/i.test(q)&&!result.text)
    return state(s.missing.length?'Cooking has not started. Resolve '+s.missing.map(i=>line(s,i)).join(', ')+'.':'Still on ingredients. Ask the cook to say “start cooking”.');
   return state(result.text||'No change. Answer only the question from current facts. Never advance or confirm an action.')
  },
  onFeedback(f){
   if(direct!==session)return;
   if(!coachingPaused&&!session.rejoining&&['hearing','processing','speaking','listening','connecting','off'].includes(f.phase))fx.voice(f.phase);
   if(f.phase==='disconnected'){
    clearChoiceFocus(s);coachingPaused=false;$('resumeVoice').hidden=true;
    clearWait();
    audit(f.providerStatus??f.code);direct=null;waiting=false;started=active=false;mic();$('quiet').hidden=true;
    log(f.kind==='hosted-busy'?'GEMINI_BUSY':f.reason==='microphone permission blocked'?'MIC_DENIED':f.reason==='session deadline reached'?'GEMINI_EXPIRED':'GEMINI_DISCONNECTED');
    log('CAPTURE_END');
    const blocked=f.reason==='microphone permission blocked',retry=Number(f.retryAfterSeconds)||0;
    clearQueue('Question cancelled when the microphone disconnected.');
    meter(blocked?'Microphone blocked':retry?'Voice busy · Mic off':'Mic off · Tap to reconnect');
    $('reply').textContent=blocked?'Allow microphone access in your browser’s site settings, then tap Talk to Stir. You can also type.':retry?'Try again in '+retry+' seconds. Your recipe and timers are saved.':f.message||'Voice disconnected. You can keep cooking or type.';
    if(retry)showWait(Date.now()+retry*1000,f.kind);
    showRecovery(input||typedTurn?.raw||'');return
   }
   if(coachingPaused||session.rejoining||session.localAnnouncement)return;
   if(f.missingAudio){meter('No voice reply · Read below or use touch');return}
   if(f.phase==='hearing'){meter('Hearing you');clearTimeout(noWords);if(!f.interim)log('SPEECH_START')}
   if(f.phase==='processing'&&f.reason?.startsWith('speech pause')&&!input&&!typedTurn&&!output&&!session.turnBusy){
    clearTimeout(noWords);
    const anchor=session.lastSpeech;
    noWords=setTimeout(()=>{
     if(direct!==session||input||typedTurn||output||session.pendingReply||session.turnBusy||session.lastSpeech!==anchor||session.phase!=='processing'||coachingPaused||document.hidden)return;
     log('NO_MATCH','direct');meter('Mic on · no words received');$('reply').textContent='I heard sound but couldn’t make out the words. Try again or type.';showRecovery('')
    },5400)
   }
   if(f.phase==='processing')meter(f.reason==='reply text received; waiting for audio'?'Preparing audio…':input?'Heard you…':'Listening…');
   if(f.phase==='speaking'){meter('Playing reply');$('quiet').hidden=false;playback=true}
   if(f.phase==='listening'){
    if(playback){log('AUDIO_ENDED');playback=false}
    $('quiet').hidden=true;meter('Listening')
   }
  },
  onDiagnostic(d){
   if(direct!==session)return;
   if(d.event==='token-backoff'){
    log('GEMINI_COOLDOWN','direct');
    if(d.retrying)meter('Voice busy · retrying in '+d.retryAfterSeconds+'s')
   }
   if(d.event==='renew-request'){log('RENEW_REQUEST','direct');meter(session.rejoining?'Reconnecting · mic paused':'Refreshing voice · Mic on')}
   if(d.event==='renew-wait'){
    log('RENEW_WAIT',d.busy?'capacity':'network',d.seconds*1000);
    if(!coachingPaused)meter(session.rejoining?'Reconnecting · mic paused':'Voice connected · renewal queued')
   }
   if(d.event==='renew-failed'){audit(d.code);log('RENEW_FAILED',d.kind==='hosted-busy'?'capacity':d.code===429?'provider':'network');meter('Voice renewal failed · Your cook is saved')}
   if(d.event==='renew-paused'){
    clearWait();log('RENEW_PAUSE','direct');session.wasPaused=true;waiting=true;mic();
    heldQuestion=recoverableQuestion();heldCook=s;
    if(!coachingPaused){
     meter('Reconnecting · mic paused');
     $('reply').textContent=confirmed||'Your cook is saved. Wait for the listening cue before speaking.';
     if(input||typedTurn?.raw)showRecovery(input||typedTurn.raw,!!heldQuestion)
    }
   }
   if(d.event==='provider-idle')log('PROVIDER_IDLE','direct');
   if(d.event==='renewed'){
    clearWait();log('RENEWED','direct');waiting=false;mic();
    const prior=heldQuestion||recoverableQuestion(),heard=input||typedTurn?.raw||'';
    const saved=confirmed,retained=!heldCook||heldCook===s;
    if(d.interrupted)input=output='';
    remember();seen.clear();playback=false;typedTurn=null;confirmed='';turnVersion=null;turnStart=null;
    heldQuestion='';heldCook=null;
    if(d.interrupted&&!coachingPaused){
     log('ACTION_REVIEW','direct');
     if(prior&&retained&&!sheet.open){
      $('reply').textContent='Voice is back. Retry the interrupted question or ask again.';
      showRecovery(prior,true)
     }else{
      $('reply').textContent=saved||'Voice is back. Check the current step before repeating.';
      if(heard&&!saved)showRecovery(heard)
     }
    }
    if(!coachingPaused&&session.wasPaused){
     session.tone('ready');session.suppressUntil=performance.now()+200;
     if(!d.interrupted)$('reply').textContent=home?'Voice is back.':recap(s)
    }
    session.wasPaused=false;
    meter(coachingPaused?'Quiet · mic on':'Listening')
   }
   if(d.event==='generated')log('GENERATION_END','cloud',d.durationMs);
   if(d.event==='boundary')log('TURN_END','cloud');
   if(d.event==='drained')log('AUDIO_DRAINED','cloud');
   if(d.event==='audio-cleared')log('AUDIO_CLEARED','cloud',d.remainingMs);
   if(d.event==='output-media')log('OUTPUT_MEDIA');
   if(d.event==='output-fallback')log('OUTPUT_FALLBACK');
   if(d.event==='authorized')log('ACK','fetch',d.elapsedMs);
   if(d.event==='connected'&&Number.isFinite(d.setupMs))log('ACK','provider',d.setupMs);
   if(d.event==='buffer-full')log('TEXT_ONLY','capacity');
   if(d.event==='connected'&&d.toneScheduled)log('CHIME_QUEUED');
   if(d.event==='capture-start')log('CAPTURE_START');
   if(d.event==='mic-streaming')log('MIC_STREAMING');
   if(d.event==='interruption'){typedTurn=null;turnStart=null;clearChoiceFocus(s);clearWait();confirmed='';turnVersion=null;log('AUDIO_INTERRUPTED');input=output='';reported=false;unconfirmed=false;playback=false}
   if(d.event==='turn'){
    clearWait();
    if(d.status==='renewing'||d.status==='renewed')return;
    if(d.firstReplyMs!==null&&Number.isFinite(d.firstReplyMs))log('ACK','cloud',d.firstReplyMs);
    if(typedTurn&&output&&!home&&typedTurn.cook===s)rememberAnswer(s,typedTurn.raw,output);
    if(typedTurn&&output)recent=[...recent.slice(-7),{question:typedTurn.raw.slice(0,160),reply:output.slice(0,280)}];if(!home&&s&&contextCook===s)memory.set(s,recent);
    typedTurn=null;
    if(d.status==='stalled'){turnStart=null;input=output='';turnVersion=null;confirmed='';reported=unconfirmed=false;replyProposal=null;return}
    if(coachingPaused){turnVersion=null;confirmed='';input=output='';replyProposal=null;remember();return}
    if(input&&d.status==='complete'&&!d.scheduledFrames&&!d.localSpoken&&version===turnVersion){
     const text=confirmed||output||(!home&&s?fallback(s):'Choose a recipe below or try Type.');
     $('reply').textContent=text;
     showRecovery(input,false,confirmed||output);
    }
    turnVersion=null;confirmed='';turnStart=null;
    if(home&&output&&d.status==='complete'){
     const dish=suggestedDish(output);
     if(dish&&/\b(?:try|recommend|suggest|let['’]s|would you like|shall we|how about)\b/i.test(output))presentOffer(dish)
    }
    if(input&&!reported)log('FINAL',intentTag(input),null,input);
    if(output)log('GEMINI_RESPONSE','cloud',null,output);
    if(!home&&!sheet.open&&replyProposal&&s?.proposal?.id===replyProposal&&!s.proposal.advice&&retainAdvice(s,replyProposal,output)){render(false);reveal(s.proposal.i)}
    replyProposal=null;
    if(d.scheduledFrames&&d.signal)log('REPLY_SIGNAL');
    if(d.scheduledFrames)log('AUDIO_QUEUED','cloud',d.firstAudioScheduledMs);
    if(d.missingAudio)log('TEXT_ONLY','cloud');
    if(s&&!home&&s.phase==='cook'&&output){
     const seconds=replyDuration(output);
     if(seconds!==null){s.durationHint={step:s.index,seconds,at:Date.now()};persist()}
     else if(input&&!/timer|how long|repeat/i.test(input)&&s.durationHint){delete s.durationHint;persist()}
     if(/\b(?:timer (?:is )?(?:started|set)|set a timer for you)\b/i.test(output)&&!s.timers.length)log('ACTION_MISSED','timer')
    }
    remember()
   }
  }
 });
 // Check only this guide's microphone turns. App-authored narration can stream.
 session.reviewReply=(text,heard)=>{
  if(direct!==session)return null;
  const current=home?null:s;
  if((home||current?.phase==='prep'||/\b(?:session|previous cook)\b/i.test(text))&&/\b(?:resume|continue|pick up)\b.{0,100}\b(?:start (?:fresh|over|a new)|new (?:cook|session))\b|\b(?:start (?:fresh|over|a new)|new (?:cook|session))\b.{0,100}\b(?:resume|continue)\b/i.test(text))
   return current?recap(current):'Choose a recipe to get started.';
  if(turnVersion!==null&&version!==turnVersion)return current?recap(current):'Choose a recipe.';
  if(current){
   const committed=turnStart!==null&&turnStart!==swapSnapshot(current);
   const fix=verifySwapReport(current,text,committed,confirmed);
   if(fix){log('ACTION_REVIEW','ingredients');return fix}
  }
  if(confirmed&&earlyStep?.text===confirmed){
   if(!validEarlyStep())return current?recap(current):'Choose a recipe.';
   if(text.trim()!==confirmed)return confirmed
  }
  if(current?.recipe.sample&&current.phase==='cook'&&current.index===3&&confirmed===checkCue(current)&&text.trim()!==confirmed)return confirmed;
  if(confirmed===clarifyTime&&text.trim()!==clarifyTime)return clarifyTime;
  if(confirmed&&(/overdue|ago|no timers|reminder dismissed|timer cancelled|timer stopped|didn.t start|minutes? total|time.*from now|which timer/i.test(confirmed))&&text.trim()!==confirmed)return confirmed;
  const correction=reviewSpeech(current,text);
  if(correction){log('ACTION_REVIEW',/timer/i.test(correction)?'timer':'other');return correction}
  if(unconfirmed||!text.trim()){
   log('LIVE_UNCONFIRMED','direct');
   return confirmed||(current?fallback(current):'Please repeat your request.')
  }
  return null
 };
 // The same state review runs at generation end and at turn completion.
 session.allowAdvicePlayback=()=>{
  const q=(typedTurn?.raw||input||'').trim();
  return !!q&&direct===session&&turnVersion===version&&!unconfirmed&&!confirmed&&!coachingPaused&&!document.hidden&&!sheet.open&&!earlyStep&&
    !voiceControl(q)&&!stopMic(q)&&!localVisual(q)&&!mediaAction(q)&&!endRequest(q,home)&&!outsideCookingScope(q)&&
    (home?!homeRequest(q):s&&!finalReport(s,q))&&cookingQuestion(q)
 };
 session.allowReviewedPlayback=()=>direct===session&&reported&&!!confirmed&&!unconfirmed&&
   turnVersion===version&&!sheet.open&&!coachingPaused&&!document.hidden;
 session.onPortionReview=args=>portionDraft?.receive?.(args)?'Review displayed. Wait for explicit confirmation.':'Review expired or invalid. No changes.';
 session.askText=question=>{
  if(direct!==session||!session.ready||session.rejoining||session.turnBusy||coachingPaused||session.pendingReply||session.sources.size)return false;
  const previous=recent.map(({question,reply})=>[question,reply]).slice(-6);
  if(!session.send({realtimeInput:{text:JSON.stringify({request:question,facts:questionFacts(home?null:s,question),previous})}}))return false;
  viewerStart=viewerContext();typedTurn={raw:question,cook:s};turnStart=home?null:swapSnapshot(s);turnVersion=version;confirmed='';reported=false;unconfirmed=false;output=input='';
  session.beginTrace(question,'app text → audio','typed cooking question');session.watchReply('typed');meter('Waiting for Stir…');return true
 };
 direct=session;mic();log('START_REQUEST','direct');log('ROUTE_GEMINI','direct');
 $('heard').textContent='';$('reply').textContent='Connecting to Gemini Live… Wait for the listening cue.';meter('Gemini Live · Connecting');
 session.start()
}

const intentTag=q=>home&&homeRequest(q)||(/timer|minutes?/i.test(q)?'timer':/repeat/i.test(q)?'repeat':/next/i.test(q)?'next':/egg|ingredient/i.test(q)?'ingredients':/start cooking/i.test(q)?'start':'other');
if(!Recognition&&!useLive)log('MIC_UNSUPPORTED');
if(!storage)log('STORAGE_FAILED');
const meter=t=>$('latency').textContent=direct?.rejoining?'Reconnecting · mic paused':coachingPaused?'Quiet · mic on':t;
const icon='<svg class="voiceWave" aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">'+[5,12,18,10,15,6].map((h,i)=>'<path style="--bar:'+i+'" d="M'+(2+i*4)+' '+(12-h/2)+'v'+h+'"/>').join('')+'</svg>';
function syncVoice(){
 if(coachingPaused)return fx.voice('quiet');
 if(!active)return fx.voice('off');
 if(waiting||direct?.rejoining)return fx.voice('retrying');
 if(!started)return fx.voice('connecting');
 fx.voice(['listening','hearing','processing','speaking'].includes(direct?.phase)?direct.phase:'listening')
}
function mic(){
 if($('pauseVoice'))$('pauseVoice').hidden=!direct||coachingPaused||!started;
 if(useLive&&$('voiceInfo'))$('voiceInfo').textContent='Talk to Stir sends live mic audio and recipe context to Google Gemini. Tap to mute anytime. ';
 const label=direct?.rejoining?'Reconnecting · Stop':direct&&!started?'Connecting · Stop':active?(waiting?'Reconnecting · Mute':started?(direct?'Mic on · Mute':'Listening · Mute'):'Mic on · Mute'):hybrid?'Turn on mic':'Talk to Stir';
 const b=$('mic');
 const compact=!home&&s?.phase==='cook';
 const short=active?(label.includes('Stop')?'Stop':'Mute'):label;
 if(!b.querySelector('.voiceWave'))b.innerHTML=icon+'<span></span>';
 b.querySelector('span').textContent=compact?short:label;b.setAttribute('aria-pressed',String(!!active));
 syncVoice();
 b.setAttribute('aria-label',label);b.title=label;
 $('mode').textContent=direct?'End voice':hybrid?'Hybrid · End':active?'Browser voice':'Voice options';
 $('mode').hidden=!hybrid&&!direct; $('notice').hidden=active||hybrid;
}
function arm(){try{ctx??=new AudioContext();if(ctx.state!=='running')ctx.resume().catch(()=>{})}catch{}}
function interrupt(){
 if(direct?.localAnnouncement)direct.localAnnouncement=null;
 if(playing.size||window.speechSynthesis?.speaking)log("AUDIO_INTERRUPTED");version++;for(const node of playing){try{node.stop()}catch{}}
 playing.clear();until=0;window.speechSynthesis?.cancel();$('quiet').hidden=true;
 live.discard();
}
function stop(keep=false){
 clearQueue('Question cancelled when voice stopped.');voiceWait=null;
 if(earlyStep)clearEarlyStep();
 clearRecovery();
 clearChoiceFocus(s);coachingPaused=false;$('resumeVoice').hidden=true;
 if(direct){const old=direct;direct=null;old.close();log('CAPTURE_END');}
 clearTimeout(retryMic);networkTries=0;waiting=false;if(active||hybrid)log(keep===true?"MUTE":"END");interrupt();active=hybrid=started=false;rec?.abort();rec=null;if(keep!==true){live.close();live.history=[];}mic();meter('');stamp=null;spoken='';
}
function logStart(raw,fromVoice){
 if(!queued&&$('followup'))queueMessage('');
 clearRecovery();repairText=raw;
 log(fromVoice?'FINAL':'TYPED',intentTag(raw),null,raw);
 const at=performance.now();
 stamp={at,heard:fromVoice&&lastSound&&at-lastSound<3500?lastSound:at,fromVoice,asr:!!(fromVoice&&lastSound&&at-lastSound<3500)};
 if(stamp.asr)log('ACK','local',Math.round(at-stamp.heard));lastSound=0;$('heard').textContent=(fromVoice?'Heard “':'Typed “')+raw+'”';
}
function timing(name,delay=0){
 if(!stamp)return;
 const t=stamp,ms=Math.max(0,Math.round(performance.now()+delay-t.heard));
 log(name.includes('text')?'TEXT_ONLY':/device|Browser/.test(name)?'DEVICE_STARTED':'AUDIO_QUEUED',name.includes('Gemini')?'cloud':'local',ms);
 meter(name==='Local · text'?'':name);
 stamp=null
}
const plain=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function recoverMic(){
 clearTimeout(retryMic);if(!active||!waiting||document.hidden)return;
 if(navigator.onLine===false){meter('Offline · Waiting for network');return}
 waiting=false;listen()
}
window.addEventListener('online',recoverMic);
function presentOffer(dish){

 offer=dish;
 const group=$('menuChoices');if(!group)return;
 group.hidden=false;group.querySelector('h2').textContent=dish==='sample'?'Try Shakshuka?':dish==='guac'?'Try Guacamole?':'Which dish?';
 group.querySelector('p').textContent=dish?'Say “yes” to open it, or choose a number.':'Say “one” or “two”, or tap a dish.';
 group.scrollIntoView({block:'start'});log('OFFER',dish||'choices')
}
function listen(){
 if(direct||!active||rec||waiting||(!hybrid&&window.speechSynthesis?.speaking)||document.hidden||!Recognition)return;
 const r=new Recognition();rec=r;r.lang=locale;try{r.maxAlternatives=3}catch{}r.continuous=false;r.interimResults=hybrid;
 log('START_REQUEST',hybrid?'hybrid':'browser');
 for(const [key,code] of Object.entries({audiostart:'CAPTURE_START',audioend:'CAPTURE_END',soundstart:'SOUND_START',soundend:'SOUND_END',nomatch:'NO_MATCH'}))r['on'+key]=()=>log(code);
 let partialSeen=false,unfinished='';
 r.onstart=()=>{if(rec===r){log("RECOGNIZER_READY");if(networkTries){log("RECOVERED");meter("Mic reconnected · Try again")}if(!started){started=true;mic()};if(!playing.size&&!window.speechSynthesis?.speaking)fx.voice("listening");if(hybrid&&home)getClip('Check ingredients and say “start cooking”.')}};
 r.onspeechstart=()=>{if(rec===r&&active)fx.voice('hearing');log('SPEECH_START');partialSeen=false;lastSound=0};
 r.onspeechend=()=>{if(rec===r&&active)fx.voice('processing');log('SPEECH_END');lastSound=performance.now()};
 const handled=new Map();
 r.onresult=e=>{
  if(rec!==r)return;
  const finals=[],partial=[];
  for(let i=e.resultIndex;i<e.results.length;i++){
   const item=e.results[i];
   if(item.isFinal===false)partial.push(item[0].transcript.trim());
   else{
    let best=item[0].transcript.trim();
    if(home&&offer&&item.length>1&&!['sample','guac'].includes(homeIntent(best,offer))&&/^[a-z ]{4,23}$/i.test(best)&&/^(?:sha|shuh|shak|shock|gua|waka)/i.test(best)){
     for(let j=1;j<item.length;j++){
      const alt=item[j].transcript.trim();
      if(['sample','guac'].includes(homeIntent(alt))){log('FINAL_ALT','other',null,best);best=alt;break}
     }
    }
    if(handled.get(i)===best)continue;handled.set(i,best);finals.push(best)
   }
  }
  const msg=(finals.length?finals:partial).join(' ').trim(),p=plain(msg);
  if(!p)return;unfinished=finals.length?'':msg;if(finals.length)networkTries=0;
  if(!finals.length&&!partialSeen){log('PARTIAL');partialSeen=true}
  if(hybrid){
   const speaking=playing.size||window.speechSynthesis?.speaking;
   if((speaking||performance.now()-lastEcho<450)&&(p===plain(spoken)||p.split(' ').length>=4)&&(' '+plain(spoken)+' ').includes(' '+p+' ')){log('ECHO_FILTERED','other',null,finals.length?msg:'');return}
   if(!(home&&offer)&&!s?.proposal&&/^(?:hmm|mm hmm|uh huh|mhm|okay|ok|yeah)$/.test(p)){log('IGNORED','other',null,finals.length?msg:'');return}
   if(!finals.length){
    if(speaking&&(/^(?:stop|wait|no|hold on|pause|mute)\b/.test(p)||p.split(' ').length>=3))interrupt();
    $('heard').textContent=msg+'…';return;
   }
  }
  if(finals.length){delays=0;logStart(msg,true);dispatch(msg)}
 };
 const fault=()=>{if(rec!==r)return;active=started=false;rec=null;mic();$('reply').textContent='Mic unavailable. Check browser permissions or use Type.'};
 r.onerror=e=>{if(rec!==r)return;log(({'not-allowed':'MIC_DENIED','service-not-allowed':'MIC_DENIED','audio-capture':'MIC_UNAVAILABLE','network':'MIC_NETWORK','no-speech':'MIC_SILENCE','aborted':'MIC_ABORTED','language-not-supported':'MIC_LANGUAGE'})[e.error]||'MIC_ERROR');if(['no-speech','aborted'].includes(e.error))return;
  if(e.error==='network'&&active){
   if(unfinished)log('PARTIAL_END','other',null,unfinished);unfinished='';
   rec=null;started=false;try{r.abort()}catch{}
   if(++networkTries<=2){
    waiting=true;log('RECOVERING');mic();meter('Speech connection lost · Retrying…');
    retryMic=setTimeout(recoverMic,networkTries*850);return
   }
   active=false;mic();log('MIC_RESTART_LIMIT');meter('Voice paused · Tap mic to retry');
   $('reply').textContent='Speech connection lost. Tap a recipe or use Type.';if(home)presentOffer(offer);return
  }
  fault()};
 const begin=performance.now();
 r.onend=()=>{if(unfinished&&rec===r)log('PARTIAL_END','other',null,unfinished);log('RECOGNIZER_END');if(rec===r){rec=null;delays=performance.now()-begin<350?delays+1:0;if(delays>4){log('MIC_RESTART_LIMIT');active=started=false;$('reply').textContent='Microphone paused. Tap to retry or use Type.'}if(!active)mic();else{setTimeout(()=>{if(active&&!rec){started=false;mic()}},900);setTimeout(listen,hybrid?120:350)}}};
 try{r.start()}catch{log('MIC_ERROR');fault()}
}
function play(bytes,hz,id,label){
 if(version!==id||ctx?.state!=='running'){if(version===id)log('AUDIO_SUSPENDED');return false}
 const samples=new Int16Array(bytes),buffer=ctx.createBuffer(1,samples.length,hz),out=buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++)out[i]=samples[i]/32768;
 const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);
 const start=Math.max(ctx.currentTime+.02,until);until=start+buffer.duration;
 node.onended=()=>{playing.delete(node);if(id===version&&!playing.size){log('AUDIO_ENDED');syncVoice();lastEcho=performance.now();$('quiet').hidden=true}};
 playing.add(node);$('quiet').hidden=false;node.start(start);fx.playback(node,start);fx.voice('speaking');timing(label,(start-ctx.currentTime)*1000);return true;
}
function getClip(text){
 const id=lines.indexOf(text);
 // Build 17 cached the sauce before it included salt. Never replay that phrase or a timer alert via the clip service.
 if(id<0||!hybrid||/\bsalt\b|timer ended/i.test(text))return Promise.resolve(null);
 if(!clips.has(id))clips.set(id,(async()=>{
  const path='/__stir/aoede-v2/'+id;
  try{
   const cache=await window.caches?.open('stir-aoede-v2').catch(()=>null);
   const hit=await cache?.match(path);if(hit)return {data:await hit.arrayBuffer(),label:'Local · cached'};
   const r=await fetch('/api/clip',{method:'POST',headers:{...qa.headers(),'Content-Type':'application/json'},body:JSON.stringify({id}),signal:AbortSignal.timeout(14500)});
   if(!r.ok){const cause=r.headers.get('X-Stir-Stage');if(cause)log('CLIP_STAGE',cause);throw Error()}
   const data=await r.arrayBuffer();if(data.byteLength<1000||data.byteLength%2)throw Error();
   cache?.put(path,new Response(data)).catch(()=>{});
   return {data,label:r.headers.get('X-Stir-Clip')==='fresh'?'Local · Aoede TTS':'Local · saved Aoede'};
  }catch{log('CLIP_FAILED');setTimeout(()=>clips.delete(id),60000);return null}
 })());
 return clips.get(id)
}
function prepare(){
 if(!hybrid||!s?.recipe.sample||home)return;
 const next=s.phase==='prep'?0:s.index+1;
 if(next<s.recipe.steps.length)getClip(step({...s,index:next}).text);
}
function textFallback(){
 timing('Local · text');meter('Audio unavailable · Read below or use touch controls')
}
function device(text,id,why){
 if(id!==version)return;
 if(hybrid&&!deviceFallback){textFallback();setTimeout(listen,200);return}
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){log('DEVICE_FAILED');textFallback();return}
 if(!hybrid){rec?.abort();rec=null;started=false;mic()}
 const u=new SpeechSynthesisUtterance(text);u.lang='en-IN';
 u.onstart=()=>{if(id===version){fx.voice('speaking');$('quiet').hidden=false;timing(why)}};
 u.onend=u.onerror=e=>{if(id===version){syncVoice();log(e.type==='error'?'DEVICE_FAILED':'DEVICE_ENDED');if(e.type==='error')textFallback();else timing('Local · text');lastEcho=performance.now();$('quiet').hidden=true;setTimeout(listen,180)}};
 try{speechSynthesis.speak(u)}catch{log('DEVICE_FAILED');textFallback()}
}
async function reply(text,talk=false){
 log('ROUTE_LOCAL','local',null,text);
 if(/which timer|how long should|what duration/i.test(text))log('CLARIFY');
 if(/I kept your place/.test(text))log('UNMATCHED');
 interrupt();const id=version;spoken=text;
 const output=$('reply');
 // The clock already shows this acknowledgement. Announce it once for screen readers.
 const timerReceipt=storage&&!home&&s?.phase==='cook'&&!$('heard').textContent&&s.timers.some(t=>
  (text.startsWith(t.name+' timer started. ')||text.startsWith(t.name+' timer extended. '))&&text.endsWith(' remaining.'));
 if(timerReceipt){
  const line=document.createElement('span');
  line.className='timerReceipt';line.textContent=text;output.replaceChildren(line)
 }else{
 output.textContent=(!home&&s&&(text===recap(s)||s.phase==='cook'&&text===step(s).text||s.phase==='finish'&&text.startsWith('Cook complete.'))?'':text)+(storage?'':' · This browser cannot save progress.');
 }
 if(direct){if(active&&started&&!coachingPaused)direct.cueSetup(text);return}
 if(!(active||hybrid||talk)){timing('Local · text');return}
 if(hybrid){
  stamp??={heard:performance.now()};meter('Local · preparing audio…');
  const cached=clips.has(lines.indexOf(text));
  const clip=await Promise.race([getClip(text),new Promise(res=>setTimeout(res,window.speechSynthesis?.getVoices().length?650:4500,null))]);
  if(id!==version)return;
  prepare();
  if(clip&&play(clip.data,24000,id,cached?'Local · Aoede':clip.label))return;
 }
 device(text,id,hybrid?'Local · device voice':'Browser voice')
}
// A readiness report can change both the step and the timer. Check the
// proposed transition on a copy. Never persist a pending yes/no across cooks.
let earlyStep=null;
const earlyAnswer=raw=>{
 const q=raw.toLowerCase().replace(/[’]/g,"'").replace(/[,.!।]/g,' ').replace(/\s+/g,' ').trim();
 if(/^(?:yes|yeah|yep|yes (?:it is|they are|move on|stop the timer)|stop (?:it|the timer) and (?:move on|continue))$/.test(q))return 'finish';
 if(/^(?:no|nope|not yet|keep cooking|no keep cooking|give it more time|stay here)$/.test(q))return 'stay';
 if(/^(?:next|move on|continue) (?:and |but )?keep (?:the )?timer(?: running)?$/.test(q))return 'parallel';
};
function clearEarlyStep(){
 earlyStep=null;$('timerDecision').replaceChildren();$('timerDecision').hidden=true
}
function validEarlyStep(){
 const e=earlyStep;
 return !!e&&s===e.cook&&!home&&s.phase==='cook'&&s.index===e.index&&
   Date.now()<e.expires&&s.timers.some(t=>t.index===e.index&&t.start===e.start&&t.end===e.end)
}
function resolveTurn(cook,q,a){
 if(cook!==s||home||cook?.phase!=='cook')return resolveCore(cook,q,a);
 const now=Date.now(),index=cook.index;
 const t=cook.timers.find(t=>t.index===index&&t.end>now);
 const decision=earlyAnswer(q);
 if(earlyStep&&decision){
  const e=earlyStep,valid=validEarlyStep()&&JSON.stringify(cook.pan)===e.pan;
  clearEarlyStep();
  if(!valid)return {text:'The step or timer changed. Check the current step again.',local:true};
  if(decision==='stay')return {text:'Keep cooking. The '+t.name.toLowerCase()+' timer is still running.',local:true};
  if(decision==='parallel')return {text:command(cook,'next',now)+' '+t.name+' timer is still running.',local:true};
  // Re-evaluate against current state. No network calls, no old state restore.
  const result=resolveCore(cook,e.raw,e.proposal);
  if(cook.index>index&&cook.timers.includes(t))result.text=[result.text,resolveCheck(cook,index,now)].filter(Boolean).join(' ');
  return result
 }
 if(earlyStep)clearEarlyStep();
 if(!t)return resolveCore(cook,q,a);
 const trial=structuredClone(cook);
 resolveCore(trial,q,a);
 if(trial.index<=index)return resolveCore(cook,q,a);
 const cue=cook.recipe.sample?checkCue(cook):'Is this step complete?';
 const text=t.name+' timer has '+countdown(t.end,now).spoken+'. '+cue+' Say yes to stop the timer and move on.';
 earlyStep={cook,index,start:t.start,end:t.end,expires:Math.min(t.end,now+45000),raw:q,proposal:a,pan:JSON.stringify(cook.pan),text};
 $('timerDecision').innerHTML=btn('earlyYes','Yes, move on','primary')+btn('earlyNo','Keep cooking')+btn('earlyParallel','Next, keep timer','flat');
 $('timerDecision').hidden=false;
 return {text,local:true}
}
function resolveCore(cook,q,a){
 if(cook?.phase==='prep'&&cook.recipe.sample&&/^(?:i|we) have (?:the )?(?:rest|remaining ingredients)[, ]+(?:but |and )?(?:swap|replace) (?:the )?(?:olive )?oil[.!]?$/i.test(q.trim())){
  const p=missing(cook,0,a?.alternatives);
  const receipt=confirmRest(cook);
  return {text:receipt+(p.options.length?' Choose a replacement for the oil.':' Ask for a measured alternative for the oil.'),local:true}
 }
 if(cook?.phase==='cook'&&['accept','suggest','missing'].includes(a?.intent))return {ask:true};
 if(cook?.phase==='prep'&&/^(?:(?:a|uh|yeah|great|okay|ok|then|please|so|well)[, ]+)*(?:let['’]s |let us )?start cooking(?: now)?[.!]*$/i.test(q.trim())&&!['unclear','cancel'].includes(a?.intent))return route(cook,'start cooking');
 if(voiceControl(q,a?.intent)==='clarify')return {text:clarifyTime,local:true};
 const choice=conversationalChoice(cook,q,a);if(choice)return choice;
 const answer=journeyTurn(cook,q);
 if(answer!==undefined)return {text:answer,local:true};
 // A model navigation label alone cannot supply the missing egg report.
 if(cook.phase==='cook'&&cook.recipe.sample&&cook.index===3&&!cook.pan?.eggsFirm&&a?.intent==='next'&&cookNavigation(q)!=='next')
  return {text:checkCue(cook),local:true};
 if(cook.phase==='cook'&&/^(?:what(?:’s|'s| is) next|can i go (?:back|on)|should i (?:skip|continue))\??$/i.test(q.trim()))return {text:cook.index+1<cook.recipe.steps.length?'Next is '+cook.recipe.steps[cook.index+1].title+'. You’re still on '+step(cook).title+'.':step(cook).text};
 if(a?.intent==='timer'&&/^(?:is|has|was|what|how|why|did|should|can i|could i|do i)\b/i.test(q.trim()))return {text:timerSummary(cook)};

 if(a?.intent==='timer'&&/\b(actually|make that|reset|change|i meant|sorry)\b/i.test(q))return route(cook,q);
 if(cook.phase==='cook'&&/^(?:finish cooking|finish recipe|complete cooking)[.!]*$/i.test(q.trim()))return route(cook,'finish cooking');
 if(cook.phase==='cook'&&/^(?:please )?(?:(?:can|could|will) you )?(?:set|start|initiate)\b.*\btimer\b/i.test(q)&&!/\b(or|either|maybe|between|not)\b/i.test(q)){
  const copy=structuredClone(cook),result=route(copy,q);
  if(JSON.stringify(copy.timers)!==JSON.stringify(cook.timers)){
   cook.timers=copy.timers;return result
  }
 }
 if(!a&&cook.proposal)a={intent:'local'};
 const result=applyIntent(cook,q,a);
 if(result)return result;
 if(cook.proposal&&/^(?:use |choose |pick |take |i'll use |i will use )/i.test(q)){
  const picked=applyIntent(cook,q,{intent:'accept',proposalId:cook.proposal.id});
  if(picked)return picked
 }
 const fallback=route(cook,q);
 if(cook.phase==='prep'&&cook.missing.length&&!cook.proposal&&!fallback.text&&!fallback.ask){
  const i=cook.missing.at(-1);missing(cook,i);return {text:'Request offer_substitutes for the current missing ingredient.'}
 }
 return fallback
}
// A conversation can point to an ingredient, but cannot change it through this view.
let focusItem=null;
function relevantItem(text){
 if(home||!s||sheet.open||!['prep','cook'].includes(s.phase)||!text)return;
 const words=v=>' '+String(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}0-9]+/gu,' ').trim()+' ';
 const q=words(text);
 const hits=[];
 s.recipe.ingredients.forEach(([name],i)=>{
  if(s.omitted?.includes(i))return;
  const key=itemKey(s,i),base=key?.split(' ').at(-1);
  const terms=[key,swapName(s,i)||name,...(pantry[key]||[])];
  if(['onion','tomatoes','cumin'].includes(base))terms.push(base,...(pantry[base]||[]));
  if(base==='tomatoes')terms.push('tomato',...pantry.tomato);
  if(base==='onion')terms.push('ಈರುಳ್ಳಿ');
  if(key==='garlic')terms.push('ಬೆಳ್ಳುಳ್ಳಿ');
  if(key==='egg')terms.push('ಮೊಟ್ಟೆ','ಮೊಟ್ಟೆಗಳು');
  if(terms.some(t=>t&&t.length>=3&&q.includes(words(t))))hits.push(i)
 });
 if(hits.length===1)reveal(hits[0]);
 else if(focusItem&&!/\b(it|this|that|instead|much|more)\b/i.test(text)){focusItem=null;refreshFocus()}
}
function refreshFocus(){
 page.querySelectorAll('.inFocus').forEach(el=>el.classList.remove('inFocus'));
 const slot=$('context29');if(slot)slot.replaceChildren();
 const f=focusItem;
 if(!f||home||f.cook!==s||f.phase!==s.phase||f.index!==s.index||s.omitted?.includes(f.i)||!s.recipe.ingredients[f.i])return;
 const i=f.i;
 if(s.phase==='prep'){
  const row=page.querySelector('[data-a="stock:'+i+'"]')?.closest('.ingredient');
  if(row){row.classList.add('inFocus');fx.highlight(row);row.scrollIntoView({block:row.offsetHeight>=$('cookView').clientHeight?'start':'nearest'})}
 }else if(slot){
  slot.innerHTML='<div class="item">'+zoomThumb(i)+'<button class="grow flat" data-a="zoom:'+i+'">'+esc(line(s,i))+'</button>'+
    (canSwapLater(s,i)?btn('explore:'+i,'Swap','flat gold'):'')+'<button aria-label="Dismiss ingredient" class="flat square" data-a="dismissItem">'+glyph('close')+'</button></div>';
  hydrate(slot);fx.enter(slot.firstElementChild,4);slot.scrollIntoView({block:'nearest'})
 }
}
function reveal(i){
 if(!s||home||!Number.isInteger(i))return;
 focusItem={i,cook:s,phase:s.phase,index:s.index};refreshFocus()
}
const explorer=createExplorer({modal,btn,esc,requestStructured,render,reply,sheet,current:()=>s});
function receiveOffers(cook,a){
 if(explorer.receive(a))return true;
 if(cook!==s||home||cook.proposal?.options?.length||!offerOptions(cook,a.proposalId,a.alternatives))return false;
 render(false);reveal(cook.proposal.i);log('ACTION_APPLIED','missing');
 $('reply').textContent='Choose a substitute for '+line(cook,cook.proposal.i)+'.';return true
}
function requestAlternatives(i){
 const options=navigator.onLine===false||active&&!direct&&!hybrid?prepOptions(s,i):[];
 const p=missing(s,i,options);if(!p)return;
 if(options.length){
  if(i===7)p.namedOnly=true;s.prepFocus=i;render(false);reveal(i);
  return reply((i===7?'You can skip this garnish, or use ':'You can use ')+p.options.map(o=>o.amount+' '+o.name).join(' or ')+'. Which works for you?')
 }
 render(false);reveal(i);
 const question='Call offer_substitutes now with proposalId '+p.id+' for '+line(s,i)+'. Include name and adjusted amount for each option. Wait for the cook to choose.';
 $('reply').textContent='Asking Gemini about '+line(s,i)+'…';
 if(direct){
  if(!started||direct.pendingReply||direct.turnBusy||direct.sources.size||!direct.send({realtimeInput:{text:JSON.stringify({request:question,facts:facts(s,question)})}}))$('reply').textContent='Voice is reconnecting. Tap Missing to retry.';
  return
 }
 ask(question,p.id)
}
function ask(question,onlyProposal=null,repair=false){
 if(viewer())showViewerText('Asking Stir…');
 clearRecovery();
 if(direct&&!onlyProposal){
  $('reply').textContent='Asking Stir…';
  if(!direct.askText(question)){
   if(!coachingPaused&&adviceQuestion(question)&&!outsideCookingScope(question)&&!queued&&!sheet.open){
    queued={text:question,session:direct,version,home,cook:s,phase:s?.phase,step:s?.index,until:Date.now()+45000};
    queueMessage('Up next · '+question.slice(0,135));return
   }
   $('reply').textContent=coachingPaused?'Resume coaching or mute the mic to ask by text.':'Finish the current turn, then retry your question.';
   showRecovery(question,true)
  }else log('ROUTE_GEMINI','question');
  return
 }
 log('ROUTE_GEMINI','question');
 if(home){offer=null;const choices=$('menuChoices');if(choices)choices.hidden=true}
 interrupt();const id=version;spoken='';const label=live.ready?'Gemini · warm':'Gemini · new';
 meter(active?label+' · waiting…':'');$('quiet').hidden=!active;$('reply').textContent='Asking Gemini…';
 const cook=home?null:s,initial=cook&&JSON.stringify(cook),previousSwaps=swapSnapshot(cook);
 let used=false,createdProposal,frames=[],frameSize=0;
 const initialViewer=viewerContext();let mediaReceipt='';
 live.ask(question,questionFacts(cook,question),{
  action(f){
   if(!used&&id===version&&!onlyProposal&&f.name==='kitchen_command'){
    const receipt=visualAction(question,f.args,initialViewer);
    if(receipt){used=true;mediaReceipt=receipt;return receipt}
   }
   if(!cook||cook!==s||home||id!==version||!f.args)return 'No change.';
   if(!onlyProposal&&f.name==='kitchen_command'&&videoIntents.has(f.args.intent)){
    if(used||JSON.stringify(cook)!==initial)return 'No further actions.';
    used=true;const outcome=operateViewer(f.args.intent,question,initialViewer);
    if(outcome.handled)mediaReceipt=outcome.text;
    return voiceSnapshot(cook,outcome.text,[],question,videoFacts())
   }
   if(sheet.open)return voiceSnapshot(cook,'Read-only. Explain the current screen.',[],question,videoFacts());
   if(onlyProposal){
    const ok=scopedOffer(cook,onlyProposal,f);
    if(ok){render(false);reveal(cook.proposal.i);log('ACTION_APPLIED','missing')}
    return voiceSnapshot(cook,ok?'Describe the displayed choices and wait.':'Call offer_substitutes with the current proposal ID and adjusted amounts. No edits allowed.')
   }
   if(f.name==='offer_substitutes'){
    const ok=receiveOffers(cook,f.args);
    return voiceSnapshot(cook,ok?'Describe the displayed choices and wait.':'Nothing changed.')
   }
   if(!onlyProposal&&f.name==='kitchen_command'&&adviceQuestion(question)){
    if(!used)conversationalChoice(cook,question,{...f.args,intent:'advice'});
    used=true;return voiceSnapshot(cook,answerInstruction,[],question,videoFacts())
   }
   if(used||f.name!=='kitchen_command'||JSON.stringify(cook)!==initial)return voiceSnapshot(cook,'Nothing changed. Use offer_substitutes for open proposals.');
   used=true;const before=cook.phase,idx=cook.index;
   const prev=cook.proposal?.id,result=resolveTurn(cook,question,f.args);
   if(prev!==cook.proposal?.id)createdProposal=cook.proposal?.id;
   if(JSON.stringify(cook)!==initial){render(before!==cook.phase||idx!==cook.index);log('ACTION_APPLIED',intentTag(question))}
   return voiceSnapshot(cook,result.text||'Answer only from these facts.',[],question,videoFacts())
  },
  caption(t){if(!mediaReceipt&&version===id&&!onlyProposal&&/[.!?।]$/.test(t.trim())){$('reply').textContent=verifySwapReport(cook,t,previousSwaps!==swapSnapshot(cook))||reviewSpeech(cook,t)||t}},
  audio(data,hz){if(version!==id||!active)return;frameSize+=data.length;if(frameSize<=2100000)frames.push([data,hz])},
  done(t,heard){if(id!==version)return;if(mediaReceipt){$('reply').textContent=mediaReceipt;meter('');return}
   const correction=verifySwapReport(cook,t||'',previousSwaps!==swapSnapshot(cook))||reviewSpeech(cook,t||'');
   if(correction){t=correction;frames=[]}
   if(frameSize>2100000||!t)frames=[];
   if(cook&&cook===s&&t&&!onlyProposal)rememberAnswer(cook,question,t);
   spoken=t||'No clear reply. Try asking again.';
   $('reply').textContent=spoken;showViewerText(spoken);heard=false;
   if(active)for(const [data,hz] of frames){
    const raw=atob(data),buf=Uint8Array.from(raw,c=>c.charCodeAt(0));
    if(buf.length&&buf.length%2===0&&play(buf.buffer,hz,id,label))heard=true
   }
   if(!active){meter('');stamp=null}
   log('GEMINI_RESPONSE','cloud',null,t);
   if(home){
    const dish=suggestedDish(t);
    if(dish&&/\b(?:try|recommend|suggest|let['’]s|would you like|shall we|how about)\b/i.test(t))presentOffer(dish)
   }
   if(!playing.size)$('quiet').hidden=true;onlyProposal??=createdProposal;if(onlyProposal){
    if(home||cook!==s||onlyProposal!==cook?.proposal?.id)return;
    if(!cook.proposal.options.length){
     if(!repair&&retainAdvice(cook,onlyProposal,t)){
      render(false);reveal(cook.proposal.i);
      if(!sheet.open)return ask('Call offer_substitutes now for proposalId '+onlyProposal+'. Include your previous suggestion with the adjusted amount and unit for this recipe. This is a display request only. No selection.',onlyProposal,true)
     }
     $('reply').textContent='Review the suggestion or enter your own substitute.';return
    }
   }if(!heard||ctx?.state!=='running'){if(t&&active)device(t,id,'Gemini · device voice');else if(active)timing('Gemini · audio unavailable')}else if(!t)$('reply').textContent='Ask a follow-up or say “repeat”.'},
  fail(t){if(version!==id||mediaReceipt)return;log('RESPONSE_ERROR','cloud',null,t);interrupt();
   if(onlyProposal&&cook===s&&s?.proposal?.id===onlyProposal&&!s.proposal.options.length){
    const fallback=prepOptions(s,s.proposal.i);
    if(fallback.length&&offerOptions(s,onlyProposal,fallback)){render(false);reveal(s.proposal.i);t+=' Recipe alternatives are shown below.'}
   }
   $('reply').textContent=t;showViewerText(t);if(live.blockedUntil>Date.now())showWait(live.blockedUntil,'question');stamp=null;meter('Gemini unavailable · local controls ready');if(!onlyProposal)showRecovery(question,adviceQuestion(question))}
 })
}
function choices(){
 modal('<h2>Talk to Stir</h2><p>Gemini Live sends microphone audio and current recipe context to Google while active. Stop at any time.</p>'+btn('direct','Talk to Stir','primary wide')+'<details><summary>Advanced voice options</summary><p>Allow microphone access, then say <strong>“Try Shakshuka”</strong> or ask a cooking question.</p><select id="language" aria-label="Browser recognition language"><option value="en-IN">English (India)</option><option value="hi-IN">हिन्दी</option><option value="kn-IN">ಕನ್ನಡ</option></select><p class="fine">Your browser may process speech online. Hybrid sends questions and recipe context to Google Gemini. Routine commands run in Stir. Hybrid uses recorded cues when available. Otherwise read the reply on screen.</p><label><input id="deviceFallback" type="checkbox" '+(deviceFallback?'checked':'')+'> Allow device speech if hybrid audio fails</label>'+(Recognition?btn('hybrid',icon+' Use hybrid voice','wide starttalk')+btn('listen','Use browser voice only','wide'):'<p>Speech recognition is unavailable here. Try Chrome or type below.</p>')+btn('typed','Type with Gemini instead','flat gold wide')+'<p class="fine">Hybrid connects on your first question. Live voice renews while active. Keep this tab open.</p></details>');
 if($('deviceFallback'))$('deviceFallback').onchange=e=>deviceFallback=e.target.checked
}
let viewerEpoch=0;
function modal(html){
 viewerEpoch++;
 const article=sheet.querySelector('article');article.innerHTML=html;
 const label=article.querySelector('h1,h2,h3');
 if(label){label.id='dialogTitle';sheet.setAttribute('aria-labelledby',label.id);label.tabIndex=-1}
 else{sheet.removeAttribute('aria-labelledby');sheet.setAttribute('aria-label','Stir')}
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
 label?.focus({preventScroll:true})
}
sheet.onclose=()=>{if(sheet.open)return;lookup?.abort();viewerEpoch++;clearTimeout(portionDraft?.timer);clearTimeout(portionDraft?.kick);portionDraft=null;explorer.close();sheet.querySelector('article').replaceChildren();setTimeout(listen,300)};
function status(){return s.phase==='prep'?'Checking ingredients'+(servings(s)?' · '+servings(s)+' servings':''):s.phase==='finish'?'Add a note':'Step '+(s.index+1)+' of '+s.recipe.steps.length+' · '+step(s).title}
function openPlan(next,approved=null){
 if(approved&&(!home||s!==approved))return false;
 adoptCook(next);reply(recap(s));return true
}
function source(){const r=s.recipe;return link(r.sourceUrl,esc(r.source)+' →')||esc(r.source)}
let portionDraft=null;
function portionBar(){
 const n=servings(s);
 return '<div class="between portionBar"><h3>Servings</h3><div class="row">'+(n?
  '<button data-a="minus" aria-label="Decrease servings" '+(n<=1?'disabled':'')+'>−</button><button data-a="portions" class="flat" id="portions" aria-label="Review '+n+' servings">'+n+'</button><button data-a="plus" aria-label="Increase servings" '+(n>=(100)?'disabled':'')+'>+</button>':btn('portions','Set servings'))+'</div></div>'+
  (s.portionUndo?btn('undoPortions','Undo serving change','flat gold'):'')+
  (s.portions?'<details><summary>Portion notes · '+(s.portions.checked?'Gemini checked '+s.portions.checked+' amounts':'Local estimate')+'</summary>'+s.portions.notes.map(x=>'<p>'+esc(x)+'</p>').join('')+'</details>':'')
}
function openPortions(to,from=servings(s),batches=s.portions?.batches||1){
 clearTimeout(portionDraft?.timer);clearTimeout(portionDraft?.kick);
 const p=previewPortions(s,to,{from,batches});
 const x=portionDraft={cook:s,plan:p};
 const field=(id,name,n,readonly=false)=>'<label>'+name+'<input type="number" min="1" max="100" id="'+id+'" value="'+(n||'')+'" '+(readonly?'readonly':'')+'></label>';
 modal('<h2>Review servings</h2><div class="row">'+field('baseYield','From',from,!!servings(s))+field('target','To',to)+field('batches','Batches',batches)+'</div>'+
  btn('recalculate','Update preview','wide')+'<p role="status" id="reviewStatus"></p><div id="portionRows"></div><div class="portionActions">'+
  (p.ok?btn('reviewPortions','Ask Gemini to review','wide')+btn('applyPortions','Apply local estimate','wide primary'):'')+'</div>');
 if(!p.ok){$('reviewStatus').textContent=p.error;return}
 const invalidate=()=>{
  clearTimeout(x.kick);clearTimeout(x.timer);x.invalid=true;
  $('reviewStatus').textContent='Update the preview to see the new amounts.';
  sheet.querySelectorAll('.portionActions button').forEach(el=>el.disabled=true)
 };
 for(const id of ['target','baseYield','batches'])$(id).oninput=invalidate;
 showPortions(p);
 $('reviewStatus').textContent='Local estimate. Gemini can check the amounts and method with your recipe.';
 if(s.recipe.sample||direct||hybrid||sessionStorageAllowed())x.kick=setTimeout(()=>{if(x===portionDraft&&sheet.open)requestReview()},650);
}
function sessionStorageAllowed(){try{return sessionStorage.getItem('stir.review')==='yes'}catch{return false}}
function showPortions(p){
 $('portionRows').innerHTML=p.notes.map(t=>'<p class="fine">'+esc(t)+'</p>').join('')+p.rows.map(r=>'<div class="portionRow"><b>'+esc(r.before===r.after?r.after:r.before+' → '+r.after)+'</b><small>'+esc([r.status,r.issue,r.reason||'Adjusted for the new serving size.'].filter(Boolean).join(' · '))+'</small></div>').join('')
}
function requestStructured(q,context,name,receive,unavailable){
 if(direct&&direct.ready&&!coachingPaused&&!direct.turnBusy&&!direct.pendingReply&&!direct.sources.size&&direct.send({realtimeInput:{text:JSON.stringify({request:q,facts:context})}}))return;
 if(direct||navigator.onLine===false){unavailable();return}
 let handled=false;
 live.ask(q,context,{
  structuredOnly:true,action(f){if(!handled&&f.name===name)handled=!!receive(f.args);return handled?'Review displayed. No changes.':'Review unavailable. Do not act.'},
  caption(){},audio(){},fail(){if(!handled)unavailable()},done(){if(!handled)unavailable()}
 })
}
function requestReview(){
 const x=portionDraft;
 if(!x||x.invalid||x.pending||!x.plan.ok||s!==x.cook||!sheet.open)return;
 clearTimeout(x.kick);
 if((direct&&(!direct.ready||direct.turnBusy||direct.pendingReply||direct.sources.size||direct.phase==='hearing')&&!coachingPaused)||(!direct&&live.job&&!live.job.discarded)){
  x.since??=Date.now();
  if(Date.now()-x.since<18000){$('reviewStatus').textContent='Gemini will check this after the current reply.';x.kick=setTimeout(()=>{if(portionDraft===x&&sheet.open)requestReview()},350);return}
 }
 x.pending=true;x.id=crypto.randomUUID();
 const original=x.plan,status=$('reviewStatus'),review=sheet.querySelector('[data-a=reviewPortions]');
 if(!review||!status)return;
 review.disabled=true;
 try{if(!s.recipe.sample)sessionStorage.setItem('stir.review','yes')}catch{}
 const current=()=>x===portionDraft&&!x.invalid&&s===x.cook&&x.pending&&status.isConnected&&sheet.open&&portionPrompt(s,original);
 const fail=()=>{if(!current())return;clearTimeout(x.timer);x.pending=false;status.textContent='Gemini couldn’t verify these amounts. Check the local estimate yourself or retry.';review.disabled=false};
 x.receive=args=>{
  if(!current()||args?.reviewId!==x.id)return false;
  const next=previewPortions(s,original.to,{from:original.from,batches:original.batches,gemini:args});
  if(!next.hasFeedback){fail();return false}
  x.plan=next;x.pending=false;clearTimeout(x.timer);showPortions(next);
  status.textContent=next.checked?'Gemini reviewed '+next.checked+' of '+next.rows.filter(r=>!r.skipped).length+' amounts. Check the remaining estimates before applying.':'Amounts are local estimates. Review the notes and flagged ingredients.';
  review.hidden=true;sheet.querySelector('[data-a=applyPortions]').textContent=next.complete?'Apply reviewed amounts':next.checked?'Apply these amounts':'Apply local estimate';return true
 };
 status.textContent='Gemini is checking the ingredients and cooking method. The local estimate is available below.';
 x.timer=setTimeout(fail,26000);
 requestStructured('Use review_portions only, with reviewId '+x.id+'. Review the draft in facts. Include a method note even if no changes are needed. No spoken JSON.',{review:portionPrompt(s,original)},'review_portions',x.receive,fail)
}
function commitPortions(){
 const draft=portionDraft;
 if(!draft||draft.invalid||!sheet.open||s!==draft.cook||!applyPortions(s,draft.plan)){
  if($('reviewStatus'))$('reviewStatus').textContent='The recipe changed. Update the preview and check again.';return
 }
 clearTimeout(draft.timer);clearTimeout(draft.kick);portionDraft=null;clearChoiceFocus(s);sheet.close();render(false);
 $('reply').textContent='List and steps updated for '+servings(s)+'.';
 queueMicrotask(()=>$('portions')?.focus({preventScroll:true}))
}
function servingTarget(raw){
 if(home||s?.phase!=='prep')return null;
 // A combined request must never commit an unreviewed serving change.
 const clause=raw.split(/(?:[,;.!]\s*|\s+(?:and|then|but)\s+)/i).map(t=>t.trim()).find(t=>/^(?:(?:then|and) )?(?:(?:set|change) (?:the )?(?:servings|portions) to|serves?|make it for) (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: people| servings?| portions?)?$/i.test(t));
 if(clause&&clause!==raw.trim()&&!/[?？]|\b(?:not|don't|never|if|maybe|or|instead|actually|sorry|could|should|would)\b/i.test(raw))raw=clause.replace(/^(?:and|then) /i,'');
 const m=raw.toLowerCase().replace(/[’]/g,"'").trim().match(/^(?:please )?(?:serves?|for|make (?:that|it)(?: for)?|(?:change|set) (?:the )?(?:servings|portions) to|we(?:'re| are)(?: cooking for)?|i(?:'m| am) cooking for|(?:(?:i|we) (?:want|need|would like) )?(?:to )?cook for) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)(?: people| servings?| portions?)?[.!]*$/);
 if(!m)return null;
 return Number(m[1])||'zero one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(m[1])
}
function spokenPortions(raw){
 const target=servingTarget(raw);
 if(target===null)return false;
 openPortions(target);return true
}

// Keep source text and timeline separate from tonight’s substitutions.
function times(r){
 const t=r.timings||{};
 return [['Prep',t.prepSeconds],['Cook',t.cookSeconds],['Total',t.totalSeconds]].filter(([,n])=>Number.isFinite(n)&&n>0).map(([k,n])=>k+' '+Math.ceil(n/60)+' min').join(' · ')
}
function sourceImage(r,media,alt){
 const url=cover({...r,media});
 return url?'<img class="sourcePhoto" referrerpolicy="no-referrer" loading="lazy" alt="'+esc(alt)+'" src="'+esc(url)+'">':''
}
document.addEventListener('error',e=>{
 if(e.target.matches?.('.sourcePhoto'))e.target.replaceWith(document.createTextNode('Photo unavailable · See original source.'))
},true);
function videoLink(r,media){
 const url=media?.find(m=>m.kind==='video'&&https(m.url))?.url;
 if(!url)return '';
 const id=youtubeId(url);
 if(id)return link('https://www.youtube.com/watch?v='+id,'Watch on YouTube ↗');
 return link(cover({...r,media:[{kind:'image',url}]})||r.sourceUrl,'Video on publisher’s site ↗')
}
function original(r){
 return '<div class="sourceRead"><div class="eyebrow">'+(link(r.sourceUrl,esc(r.source)+' ↗')||esc(r.source))+'</div><h2>'+esc(r.title)+'</h2>'+
 '<p class="fine">'+esc([r.yieldText?'Yield · '+r.yieldText:'',times(r)].filter(Boolean).join(' · '))+'</p>'+
 sourceImage(r,r.media,r.title)+videoLink(r,r.media)+'<p>'+esc(r.description)+'</p>'+
 '<h3>Original ingredients</h3><ul>'+r.ingredients.map(([name])=>'<li>'+esc(name)+'</li>').join('')+'</ul><h3>Instructions</h3>'+
 r.steps.map((st,i)=>'<section><b>'+esc([i+1,st.section,st.title!=='Step '+(i+1)&&st.title!==st.text?st.title:''].filter(Boolean).join(' · '))+'</b>'+
 '<p>'+esc(st.text)+'</p>'+sourceImage(r,st.media,'Step '+(i+1)+' · '+st.title)+videoLink(r,st.media)+
 (st.sourceTip?'<p class="cue">Tip · '+esc(st.sourceTip)+'</p>':'')+'</section>').join('')+
 (r.publisherNotes?'<h3>Publisher notes</h3><p>'+esc(r.publisherNotes)+'</p>':'')+
 '<p class="fine">Only details supplied with this recipe appear here. '+link(r.sourceUrl,'See full article and notes ↗')+'</p></div>'
}
const cuisines28={
 "South Asia": "Indian|Indo-Chinese|Pakistani|Bangladeshi|Sri Lankan",
 "East Asia": "Korean|Chinese|Japanese|Taiwanese",
 "Southeast Asia": "Thai|Vietnamese|Indonesian|Malaysian|Filipino",
 "Europe": "Italian|British|French|Spanish|Greek|German|Polish",
 "West Asia": "Turkish|Lebanese|Persian|Middle Eastern",
 "Africa": "Moroccan|Tunisian|Egyptian|Ethiopian|Nigerian|North African",
 "Americas": "American|Mexican|Brazilian|Peruvian|Caribbean",
 "Oceania": "Australian"
};
let lookup;
function displayGoogle28(out,g){
 const temp=document.createElement('template');
 temp.innerHTML=g.widget;
 for(const el of temp.content.querySelectorAll('*')){
  if(!/^(?:style|a|div|span|p|svg|g|path|circle|rect|br|b|strong|ul|li|defs|clipPath|title)$/i.test(el.localName))throw Error();
  for(const a of el.attributes){
   if(!/^(?:class|id|style|dir|lang|role|aria-[a-z-]+|tabindex|target|rel|href|xmlns|xmlns:xlink|version|width|height|viewBox|fill|fill-rule|clip-rule|clip-path|stroke|stroke-width|d|cx|cy|x|y|r|rx|ry|transform|focusable)$/i.test(a.name))throw Error();
   if(a.name==='href'&&(el.localName!=='a'||!/^https:\/\/(?:[\w-]+\.)*(?:google\.com|cloud\.google\.com)\//i.test(a.value)))throw Error()
  }
  if(el.localName==='a'){el.target='_blank';el.rel='noopener noreferrer'}
  if(/@import|url\s*\(\s*[^#]|\\/i.test(el.localName==='style'?el.textContent:el.getAttribute('style')||''))throw Error()
 }
 const panel=document.createElement('div'),shadow=panel.attachShadow({mode:'closed'});
 shadow.append(temp.content);
 out.innerHTML='<p class="fine">Gemini with Google Search · Open a source to read it.</p><div class="groundAnswer">'+esc(g.answer)+'</div><div class="groundLinks">'+g.links.map(x=>link(x.url,esc(x.title)+' ↗')).join(' ')+'</div>';
 out.append(panel)
}
function searchBox(initial='',mode='catalogue',previous=null){
 if(!home||sheet.open&&!$('dishSearch'))return;
 importer.cancel();lookup?.abort();offer=null;
 const cuisines=Object.values(cuisines28).flatMap(x=>x.split('|'));
 modal('<section id="dishSearch"><h2>Find a recipe</h2><form class="row"><input required maxlength="70" aria-label="Dish name" placeholder="Try tteokbokki" autocomplete="off"><button class="primary">Search</button></form>'+
 '<div class="row wrap" id="ideas28">'+['Masala dosa','Tteokbokki','Pad Thai'].map(t=>'<button class="flat gold" type="button">'+t+'</button>').join('')+'</div>'+
 '<details id="world28"><summary>Browse '+cuisines.length+' cuisines &amp; regions</summary>'+Object.entries(cuisines28).map(([region,list])=>'<h3>'+region+'</h3><div class="row wrap">'+list.split('|').map(t=>'<button type="button" class="flat gold">'+t+'</button>').join('')+'</div>').join('')+'</details>'+
 '<div class="row wrap web28"><button id="web28">Search web with Gemini</button><button class="flat gold" id="blogs28">More recipe sites</button></div>'+
 '<p class="fine">Web search sends the dish name to Gemini. More recipe sites checks independent publishers for ingredients and steps.</p><div id="searchResults" aria-live="polite"></div></section>');
 const box=$('dishSearch'),field=box.querySelector('input'),out=$('searchResults');
 let shown=[],snapshot;
 const valid=task=>task===lookup&&!task.signal.aborted&&home&&sheet.open&&box.isConnected;
 const post=async(path,body,task)=>{const res=await fetch('/api/'+path,{method:'POST',headers:{...qa.headers(),'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.any([task.signal,AbortSignal.timeout(path==='web-recipes'?48000:14000)])});
  if(!res.ok){
   if(path==='web-recipes'&&res.status===503){const {code}=await res.json();throw Error(code||'unavailable')}
   throw Error(String(res.status))
  }
  return res.json()};
 async function inspect(row){
  lookup?.abort();const task=lookup=new AbortController(),held=s;
  out.innerHTML='<p>Checking the publisher’s recipe…</p>';
  try{
   const data=row.recipe?{kind:'recipe',recipe:row.recipe}:await post('import',{url:row.url},task);
   if(!valid(task)||s!==held)return;
   if(data.kind!=='recipe'||!data.recipe.ingredients?.length||!data.recipe.steps?.every(st=>st.text?.trim()))throw Error();
   const r=sourceRecipe(data.recipe);
   modal('<div id="searchPreview">'+btn('findAgain','← Search results','flat gold')+original(r)+
    (canResume(held)?'<p class="warning">Replacing '+esc(held.recipe.title)+' will end that cook and stop its timers.</p>':'')+
    '<button id="chooseDish" class="primary wide">'+(canResume(held)?'Replace previous cook':'Use this recipe')+'</button></div>');
   $('chooseDish').onclick=()=>{if(home&&s===held&&sheet.open){sheet.close();openPlan(create(r))}};
   sheet.querySelector('[data-a="findAgain"]').onclick=()=>{sheet.close();searchBox(field.value,mode,snapshot)}
  }catch{if(valid(task)){out.innerHTML='<p>Couldn’t verify the written steps. '+link(row.url,'Open source ↗')+'</p>'+btn('paste','Paste instructions','wide')+'<button id="resultsBack">Other results</button>';$('resultsBack').onclick=()=>renderResults(snapshot);
   for(const next of shown.filter(x=>x.url!==row.url).slice(0,3)){
    const choice=document.createElement('button');choice.className='suggestion wide';
    choice.innerHTML='Try '+esc(new URL(next.url).hostname.replace(/^www\./,''))+'<small>'+esc(next.title)+'</small>';
    choice.onclick=()=>inspect(next);out.append(choice)
   }}}
 }
 function renderResults(data){
  snapshot=data;
  const {results,responded,matched,web,fallback}=data;
  const msg=web?(fallback?'Google Search unavailable. Checked independent sites instead. ':'')+(results.length?'Review the publisher’s written recipe before cooking.':'No matching recipe with readable ingredients and steps. Try a shorter name or another search.') :
   !results.length&&!responded?'Recipe sites didn’t respond. Try web search.':!results.length?'No catalogue matches. Try web search or paste a recipe.':responded?'Choose a link to preview the recipe.':'Showing selected recipes.';
  out.innerHTML=(matched?'<p>Showing results for <strong>'+esc(matched)+'</strong></p>':'')+'<p class="fine">'+esc(msg)+'</p>';
  shown=results;$('ideas28').hidden=true;
  for(const row of results){
   const u=new URL(row.url);if(!https(row.url))continue;
   const button=document.createElement('button');button.className='suggestion wide';
   button.innerHTML=esc(row.title)+'<small>'+esc(u.hostname.replace(/^www\./,'')+' · '+row.origin)+'</small>';
   button.onclick=()=>inspect(row);out.append(button)
  }
  if(!results.length)out.insertAdjacentHTML('beforeend',btn('paste','Paste instructions','wide'))
 }
 async function run(value,kind='catalogue'){
  field.value=value.trim();lookup?.abort();$('world28').open=false;
  if(!field.reportValidity())return;
  $('ideas28').hidden=true;
  mode=kind;
  const task=lookup=new AbortController(),web=kind!=='catalogue';
  out.innerHTML='<p>'+(kind==='google'?'Gemini is searching the web…':web?'Checking recipe pages beyond the catalogue…':'Searching recipe sites…')+'</p>';
  try{
   let data=await post(web?'web-recipes':'discover',web?{dish:field.value,mode:kind}:{dish:field.value},task);
   if(!valid(task))return;
   if(data.ground){
    try{return displayGoogle28(out,data.ground)}catch{
     // A changed Google widget must never inject markup or block site search.
     out.textContent='Checking independent recipe sites…';
     data=await post('web-recipes',{dish:field.value,mode:'sites'},task);
     data.fallback=true
    }
   }
   if(valid(task))renderResults(data)
  }catch(e){if(valid(task))out.textContent=e.message==='400'?'Enter just a dish name.':e.message==='429'?'Web search limit reached. Try the catalogue or come back later.':web?e.message==='provider-429'?'Gemini has reached its limit. Try the catalogue.':'Web search couldn’t finish ('+(/^(provider-\d{3}|format|connection|read|timeout|unavailable|\d{3})$/.test(e.message)?e.message:'interrupted')+'). Try the catalogue.':'Search couldn’t finish. Try just the dish name, or bring a recipe link from Home.'}
 }
 box.querySelector('form').onsubmit=e=>{e.preventDefault();run(field.value)};
 field.oninput=()=>{lookup?.abort();$('ideas28').hidden=!!field.value;out.replaceChildren()};
 $('web28').onclick=()=>run(field.value,'google');
 $('blogs28').onclick=()=>run(field.value,'sites');
 for(const b of box.querySelectorAll('#world28 button,#ideas28 button'))b.onclick=()=>{run(b.textContent);sheet.scrollTop=0};
 if(previous){field.value=initial;renderResults(previous)}
 else if(initial)run(initial,mode);else field.focus()
}
function magnify(i){
 const name=line(s,i),key=itemKey(s,i),aliases=otherNames(s,i).split(' · ').filter(v=>v&&v!==key);
 const details=aliases.length?'<details class="aliases"><summary>Other names</summary><p>'+esc(aliases.join(' · '))+'</p></details>':'';
 modal('<section id="largeFood"><h2>'+esc(name)+'</h2><div class="item zoomFood">'+thumb(s,i)+'</div><p class="fine" role="status"></p>'+details+btn('close','Back to recipe','primary wide')+'</section>');
 const pane=$('largeFood'),box=pane.querySelector('.zoomFood'),pending=box.querySelector('.pending'),status=pane.querySelector('[role=status]');
 const failed=()=>{
  if(!pane.isConnected)return;
  box.hidden=true;status.textContent='No image available for this ingredient.'
 };
 const watch=()=>{
  const img=box.querySelector('img');if(!img)return;
  img.alt=name;
  const ready=()=>{
   if(!img.naturalWidth)return failed();
   if(!box.querySelector('.foodPlate'))box.style.setProperty('--maxPhoto',Math.min(340,img.naturalWidth)+'px')
  };
  img.onerror=failed;img.onload=ready;if(img.complete)ready()
 };
 if(pending){
  if(!key)return failed();
  status.textContent='Loading an ingredient illustration…';
  hydrate(pane,ok=>{if(!ok)return failed();status.textContent='AI illustration for identification only.';watch()})
 }else{
  status.textContent=box.querySelector('.foodPlate')?'AI illustration · Use the amount shown above.':'Ingredient reference · Appearance may vary.';
  watch()
 }
}
function localVisual(raw){
 const q=raw.toLowerCase().trim().replace(/[.!?।]+$/,'').replace(/^(?:please |can you |could you )+/,'');
 if(home){
  if(!sheet.open||$('dishSearch')){
   const web=q.match(/^(?:search (?:the )?(?:web|internet)|google|search online|look online)(?: for)? (?:a |the )?(?:recipes? for )?(.+?)(?: recipes?)?$/);
   if(web)return {intent:'find_recipe',dish:web[1],web:true};
   const dish=q.match(/^(?:find|look up|search for|search|show me|get me) (?:a |the )?(?:(?:recipes? for )?(.+?) recipes?|recipes? for (.+))$/);
   if(dish)return {intent:'find_recipe',dish:dish[1]||dish[2]};
   if(/^(?:tt?e?o?k[- ]?bo[kc]{1,2}[iy]|ddukbokki|dukbokki|떡볶이)(?: recipe)?$/u.test(q))return {intent:'find_recipe',dish:q};
   const find=q.match(/^(?:look up|search for|find) (?:a |the )?([a-z '’-]{2,60})$/);
   if(find&&!/\b(?:my|me|your|timer|time|step|saved|ingredients?|session|previous|videos?|photos?|some|anything|something|other|more)\b/.test(find[1]))return {intent:'find_recipe',dish:find[1]};
  }
  return
 }
 if(!sheet.open&&s&&['cook','prep'].includes(s.phase)){
  if(/^(?:show (?:me )?|open |read )?(?:the |my |all )?ingredients?(?: list)?$|^what ingredients do (?:i|we) need$/.test(q))return {intent:'see_list'};
  if(s.phase==='cook'&&/^(?:back to (?:the )?(?:recipe|step)|show (?:the |my )?current step)$/.test(q))return {intent:'see_step'};
 }
 if(sheet.open&&$('largeFood')&&/^(?:close|hide|dismiss)(?: it| (?:the )?(?:photo|image|picture))?$/.test(q))return {intent:'close_photo'};
 const m=q.match(/^(?:(?:show(?: me)?|open|enlarge) (?:a |the )?(?:photo|image|picture) of (?:the )?|(?:show(?: me)?|open|enlarge) (?:the )?(.+?) (?:image|picture|photo)$|(?:zoom in on|enlarge) (?:the )?)(.*)$/);
 if(m)return {intent:'show_photo',ingredient:m[1]||m[2]}
}
function revealFoods(){
 const section=page.querySelector('.cook aside,.prep section');
 const all=section?.querySelector('details');if(all)all.open=true;
 if(section?.matches('aside'))page.querySelector('[data-a=seeList]')?.setAttribute('aria-expanded','true');
 section?.scrollIntoView({block:'start'})
}
function returnToInstruction(){
 focusItem=null;refreshFocus();
 const all=page.querySelector('.cook aside>details');if(all)all.open=false;
 page.querySelector('[data-a=seeList]')?.setAttribute('aria-expanded','false');
 $('cookView').scrollTo(0,0);
 page.querySelector('h1')?.focus({preventScroll:true})
}
function visualAction(raw,proposal,context){
 const a=localVisual(raw)||proposal;
 if(!['find_recipe','show_photo','close_photo','see_list','see_step'].includes(a?.intent))return;
 if(!raw?.trim()||!sameViewer(context)||outsideCookingScope(raw)||/\b(?:do not|never|don['’]t|what if|should i|how can i|how do i)\b/i.test(raw))return 'Screen unchanged.';
 if(a.intent==='find_recipe'){
  if(!home||sheet.open&&!$('dishSearch'))return 'Use Find a recipe on Home. Your cook hasn’t changed.';
  const dish=String(a.dish||'').trim();
  searchBox(/^[\p{L}\p{M}][\p{L}\p{M} ’'-]{1,69}$/u.test(dish)?dish:'',a.web===true||proposal?.web===true?'google':'catalogue');
  return 'Find a recipe is open. Choose a publisher to review the recipe.'
 }
 if(home||!s||!['prep','cook'].includes(s.phase))return 'Open a recipe to see ingredient photos.';
 if(!sheet.open&&a.intent==='see_list'){
  revealFoods();return 'Here are your ingredients. Tap a photo for a closer look.'
 }
 if(!sheet.open&&a.intent==='see_step'){
  returnToInstruction();return 'Back to the current step.'
 }
 if(a.intent==='close_photo'){
  if(!sheet.open||!$('largeFood'))return 'No ingredient photo is open.';
  sheet.close();return 'Back to the recipe.'
 }
 if(sheet.open&&!$('largeFood'))return 'Close the current panel first.';
 const key=ingredientKey(String(a.ingredient||'').toLowerCase());
 const ids=s.recipe.ingredients.flatMap((_,i)=>{
  const k=itemKey(s,i);return !s.omitted?.includes(i)&&key&&(k===key||k?.endsWith(' '+key)||key==='cumin'&&k==='cumin seeds')?[i]:[]
 });
 if(!ids.length&&!key&&Number.isInteger(a.position)&&s.recipe.ingredients[a.position-1]&&!s.omitted?.includes(a.position-1))ids.push(a.position-1);
 if(ids.length!==1)return 'Name one ingredient or tap its picture.';
 magnify(ids[0]);return 'Showing the reference for '+line(s,ids[0])+'.'
}

function picture(){const photo=cover(s.recipe);return `<div class="picture ${s.recipe.sample?'':s.recipe.sourceUrl===guac?'guac':'other'}">${photo?'<img class="dishCover" src="'+esc(photo)+'" referrerpolicy="no-referrer" alt="">':''}<div><span class="eyebrow">${source()}</span><h1>${esc(s.recipe.title)}</h1>${s.recipe.sample?'30 min · ':''}${s.recipe.steps.length} steps</div></div>`}
function optionButtons(i,inSheet=false){
 const p=s.proposals?.[i]||(s.proposal?.i===i?s.proposal:null);if(!p||p.i!==i)return '';
 const enter=inSheet?'':(optionalItem(s,i)?btn('omit:'+i,s.recipe.sample?'Skip garnish':'Skip optional item','flat gold'):'')+btn('manualswap:'+i,'Enter my own substitute','flat gold');
 if(!p.options.length)return '<div class="offers">'+(p.advice?'<p>'+esc(p.advice)+'</p>':'')+enter+'</div>';
 return '<div class="offers">'+p.options.map((o,j)=>btn('pick:'+i+':'+j,'Use '+esc(o.amount+' '+o.name)+(o.note?'<small>'+esc(o.note)+'</small>':''),'suggestion')).join('')+enter+'</div>'
}
function stockSheet(i){
 if(s.omitted?.includes(i))return modal('<h2>'+esc(s.recipe.ingredients[i][0])+' · Skipped</h2><p>This item is optional.</p>'+btn('restore:'+i,'Use this after all','primary wide'));
 const description=esc(line(s,i)),changed=swapName(s,i),absent=s.missing.includes(i);
 modal('<h2>'+description+'</h2>'+optionButtons(i,true)+(optionalItem(s,i)?btn('omit:'+i,s.recipe.sample?'Skip garnish':'Skip optional item','wide'):'')+
  (changed?btn('undo:'+i,'Undo replacement','wide'):btn('ready:'+i,s.ready.includes(i)?'Clear confirmation':'I have it','primary wide'))+
  (!absent?btn('explore:'+i,'See alternatives','wide'):'')+
  btn('missing:'+i,absent?'Ask for alternatives again':'I’m out of this','wide')+
  btn('manualswap:'+i,'Enter my own substitute','flat gold wide')+
  (!changed?btn('edit:'+i,'Edit ingredient','flat gold wide'):'')+
  (s.editUndo?.[i]&&!changed?btn('undoEdit:'+i,'Undo amount change','wide'):'')+
  (otherNames(s,i)?'<details><summary>Other names</summary>'+esc(otherNames(s,i))+'</details>':''))
}
// Per-item taps update silently until the last unchecked item. Never
// submit a second command just to tell Gemini the latest count.
function afterCheck(){
 clearRecovery();clearChoiceFocus(s);
 // If a checkbox changed while the last count was being read out,
 // discard the superseded cue without muting the next question.
 if(direct?.appNarration&&direct.pendingReply){
  direct.pendingReply.silent=true;
  direct.clearAudio()
 }
 const inventory=checklist(s);
 render(false);
 if(!inventory.remaining)return reply(checklistReceipt(s));
 version++;
 $('reply').textContent=checklistReceipt(s)
}
function zoomThumb(i){
 const raw=thumb(s,i);
 const open='<button class="zoomButton" data-a="zoom:'+i+'" aria-label="Enlarge picture of '+esc(line(s,i))+'">';
 if(raw.includes('class="photoInfo"'))return raw.replace('<img',open+'<img').replace('><button type="button"','></button><button type="button"');
 return open+raw+'</button>'
}
function list(prep=false){
 return s.recipe.ingredients.map(([name],i)=>{
  const ready=s.ready.includes(i),absent=s.missing.includes(i),swap=swapName(s,i);
  if(!prep&&s.omitted?.includes(i))return '';
  const state=s.omitted?.includes(i)?'Skipped':absent?'Missing':'Edit';
  const check=prep&&!s.omitted?.includes(i)?'<button class="checkItem" data-a="check:'+i+'" aria-label="'+esc((ready?'Uncheck ':'Mark ready ')+line(s,i))+'" aria-pressed="'+ready+'">'+'<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5.5 12.5 10 17 19 7.5"/></svg></button>':'';
  const control=prep?'<button class="stock '+(absent?'absent':ready?'checked':'')+'" data-a="stock:'+i+'" aria-haspopup="dialog" aria-label="'+esc(state+' · '+line(s,i))+'">'+state+' <span aria-hidden="true">⌄</span></button>':canSwapLater(s,i)?btn('explore:'+i,'Swap','flat gold'):'';
  return '<div class="ingredient"><div class="item">'+check+zoomThumb(i)+'<button class="grow itemLabel" data-a="'+(prep?'stockName:':'zoom:')+i+'">'+esc(s.omitted?.includes(i)?name:line(s,i))+
   (swap?'<small>Instead of '+esc(s.changes?.[i]?.original||name)+'</small>':'')+'</button>'+control+'</div>'+(prep?optionButtons(i)+(s.editUndo?.[i]&&!swap?btn('undoEdit:'+i,'Undo amount change','flat gold'):''):'')+'</div>'
 }).join('')||'<p>Check ingredients in the original recipe.</p>'
}
function fallback(cook){
 if(cook.phase==='prep')return cook.missing.length?'I couldn’t confirm that. Tap the missing item to choose a substitute or enter your own.':'Try “How many eggs?” or tap an ingredient. You can also start cooking.';
 if(cook.phase==='finish')return 'You can save a note, or finish without saving.';
 return 'I couldn’t confirm that. '+checkCue(cook)+' Tap a progress option or use Next step.'
}
function actionsForCook(){
 const p=s.pan||{},rows=[];
 if(s.recipe.sample){
  switch(s.index){
   case 0:
    if(!p.onionDiced)rows.push('Onion diced');
    if(!p.garlicMinced)rows.push('Garlic minced');
    rows.push('Prep done');break;
   case 1:
    if(!p.onionIn)rows.push('Onion is in');
    rows.push('Still firm','Onion is soft');break;
   case 2:
    if(!p.tomatoesIn&&!p.garlicIn)rows.push('Garlic and spices are in');
    if(!p.tomatoesIn)rows.push('Tomatoes are in');
    if(!p.eggsIn)rows.push('Still watery','Sauce is thick enough');break;
   case 3:
    if(!p.eggsIn)rows.push('Eggs are in');
    if(!p.covered)rows.push('Lid is on');
    rows.push('Whites still clear','Both are firm');break;
   case 4:
    if(!p.eggsFirm){rows.push('Whites still clear','Both are firm');break}
    if(!p.heatOff)rows.push('Heat is off');
    if(p.eggsFirm)rows.push('Served');break;
  }
 }
 if(!rows.length)return '';
 const actions=rows.map(t=>'<button data-a="report" data-say="'+esc(t)+'">'+esc(t)+'</button>').join('');
 return '<details class="progressChoices"><summary>Tell Stir how it’s going '+glyph('chevron')+'</summary><div class="updates"><div>'+actions+'</div></div></details>'
}

// Keep rare controls out of the reading path, without changing recipe state.
function cookMenu(){
 if(home||s?.phase!=='cook')return;
 const row=(key,ico,label)=>btn(key,glyph(ico)+esc(label),'flat');
 const hint=servings(s)?'Serves '+servings(s)+' · ':'';
 const next=s.recipe.steps[s.index+1];
 modal('<section class="cookMenu"><h2>'+esc(s.recipe.title)+'</h2><p class="fine">'+hint+'Step '+(s.index+1)+' of '+s.recipe.steps.length+
 (next?'<br>Up next: '+esc(step({...s,index:s.index+1}).title):'')+'</p>'+
 row('repeat','repeat','Repeat this step')+row('custom','clock','Set a custom timer')+
 (s.timers.length||s.timerHistory?.length?row('history','clock','Timer history'):'')+
 row('book','book','Saved recipes')+
 '<div class="preferences">'+row('theme',document.documentElement.dataset.theme==='light'?'moon':'sun',document.documentElement.dataset.theme==='light'?'Dark mode':'Light mode')+
 row('size','text',document.documentElement.style.fontSize?'Regular text':'Larger text')+'</div>'+
 row('settings','options','Settings')+
 '<div class="exitOptions">'+row('home','pause','Pause & leave')+row('endCook','stop','End session')+'</div></section>')
}

let renderId=0;
function render(top=true,save=true){
 document.body.dataset.view=home?'home':s.phase;
 if(top)focusItem=null;
 document.body.classList.toggle('firstStep',!home&&s.phase==='cook'&&s.index===0);
 if(sheet.open&&sheet.querySelector('.cookMenu'))sheet.close();
 if(s?.phase==='cook'&&!home)s.furthest=Math.max(s.furthest||0,s.index);
 if(top){clearRecovery();$('heard').textContent='';if(!home&&s?.phase==='cook')$('reply').textContent=''}
 const revision=++renderId;
 const prevFocus=document.activeElement?.dataset?.a;
 queueMicrotask(()=>{
  if(revision!==renderId)return;
  const controls=page.querySelector('.sessionControls');
  if(controls){controls.firstElementChild.setAttribute('aria-label','Pause & leave');controls.lastElementChild.setAttribute('aria-label','End session')}
  if(!home&&s?.phase==='cook'){
   const ingredients=page.querySelector('[data-a=seeList]');
   const detail=page.querySelector('.cook aside>details');
   if(ingredients&&detail){
    ingredients.setAttribute('aria-expanded',String(detail.open));
    ingredients.setAttribute('aria-controls','cookIngredients');
    detail.ontoggle=()=>ingredients.setAttribute('aria-expanded',String(detail.open))
   }
   const nextButton=page.querySelector('[data-a=next]');
   if(nextButton)nextButton.setAttribute('aria-label','Next step');
   for(const [name,k,label] of [['back','back','Previous step'],['timer','clock',''],['watch','play','']]){
    const b=page.querySelector('[data-a="'+name+'"]');if(!b)continue;
    if(label){b.setAttribute('aria-label',label);b.title=label;b.innerHTML=glyph(k)}
    else if(name==='timer'||b.classList.contains('watchStep'))b.innerHTML=glyph(k)+esc(b.textContent.replace(/^[◷▶]\s*/,''))
   }
  }
  refreshFocus();
  const pinned=page.querySelectorAll('.nav,.prepAction [data-a="catchup"],.prepAction [data-a="start"],.prepAction [data-a="resolve"],.simple [data-a="save"],.simple [data-a="skip"]');
  $('actions').replaceChildren(...pinned);
  fx.draw();
  if(sheet.open||$('cmd')===document.activeElement)return;
  const heading=page.querySelector('h1');
  if(top&&heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
  else if(prevFocus&&document.activeElement===document.body)document.querySelector('[data-a="'+CSS.escape(prevFocus)+'"]')?.focus({preventScroll:true})
 });


 queueMicrotask(()=>{hydrate(page);timerGuard();const image=page.querySelector('.dishCover');if(image){image.onerror=()=>image.remove();if(image.complete&&!image.naturalWidth)image.remove()}});
 if(save)persist();
 log('NAVIGATION','none',stamp?.asr?Math.round(performance.now()-stamp.heard):null);mic();tick();if(top)$('cookView').scrollTo(0,0);
 if(home){
 page.innerHTML=`${resumePanel()}<section hidden id="menuChoices"><h2>What shall we cook?</h2><div class="row wrap">${btn('sample','1 · Shakshuka','primary')} ${btn('guac','2 · Guacamole')}</div><p class="fine">Say the dish name or tap to choose.</p></section>
 <section class="findBar"><h1>What’s cooking?</h1><button class="wide" data-a="findDish">${glyph('search')}<span>Find a recipe</span>${glyph('arrow')}</button><a class="teach33" href="/teach"><svg width="26" height="24" viewBox="0 0 26 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" aria-hidden="true"><path d="M3 10v4m5-8v12m5-16v20m5-15v10m5-7v4"/></svg><span>Teach a recipe<small>Talk Stir through your dosa</small></span>${glyph('arrow')}</a></section>
 <div class="grid">
 <section class="kitchen29"><h2>Try a guided recipe</h2><div class="picks">
 <button class="hero" data-a="sample"><span><strong>${s?.recipe.sample?'New Shakshuka':'Shakshuka'}</strong><small>30 min · 5 steps</small></span>${glyph('arrow')}</button>
 <button class="hero guac" data-a="guac"><span><strong>Guacamole</strong><small>3 steps</small></span>${glyph('arrow')}</button></div>
 ${btn('video',glyph('play')+'Watch the Shakshuka recipe','flat gold film')}</section>
 <section class="bring29"><h2>Bring your own recipe</h2><form id="import"><input aria-label="Recipe link" id="url" placeholder="Recipe or video link" required maxlength="1000"><button class="primary">Import</button></form><p id="error" role="status"></p>${btn('paste',glyph('list')+'Paste instructions','flat gold')} <a class="fine" href="/index.html">Classic guide</a></section></div>`;
 importer.bindHome();return
 }
 const r=s.recipe;
 if(s.phase==='prep'){
 const inventory=checklist(s);
 page.innerHTML=`${sessionControls()}<div class="prep"><div class="sticky">${picture()}<div class="pad">${portionBar()}${r.sample?'<p class="fine">Lidded skillet, knife and spatula</p>':'<p class="fine">'+(r.yieldText?'Source yield · '+esc(r.yieldText)+' · ':'')+esc(times(r)||'Check source for timing')+'</p>'+btn('original','View original recipe','wide')}${s.note?'<p class="cue">Last time · '+esc(s.note)+'</p>':''}
 <div class="prepAction">${s.resumeAt&&!s.missing.length?btn('catchup','Continue from '+(s.resumeAt===1?'onion':'sauce'),'primary wide'):''}${s.missing.length?`<p class="warning">Decide before use · ${s.missing.map(i=>esc(line(s,i))).join(', ')}</p>${s.recipe.sample&&s.missing.length===1&&s.missing[0]===7?btn('start','Start without parsley →','primary wide'):''}${btn('resolve',s.missing.length===1?'Review '+esc(s.recipe.ingredients[s.missing[0]][0]):'Review missing items','wide')}${btn('copy','Copy missing items','flat gold')}`:btn('start',s.resumeAt?'Start from step 1':'Start cooking →',s.resumeAt?'wide':'primary wide')}</div></div></div>
 <section><div class="between"><h2>Ingredients</h2><b role="status">${inventory.checked} / ${inventory.total} checked${s.missing.length?' · '+s.missing.length+' missing':''}</b></div><p class="fine">${inventory.allReady?'All ingredients checked. Start when you’re ready.':inventory.missing&&!inventory.remaining?'Everything else is checked. Review the missing items.':'Check what you have. Tap Edit for swaps or amounts.'}</p>${inventory.remaining?btn('rest',s.missing.length||s.ready.length?'I have everything else':'I have all ingredients','wide'):''}${list(true)}</section></div>`;return
 }
 if(s.phase==='finish'){
 page.innerHTML=`<div class="simple">${picture()}<div class="finishTitle"><svg aria-hidden="true" class="finishMark" viewBox="0 0 48 48"><path class="bowl" pathLength="1" d="M4 23h40c-1 8-8 15-15 15H19C11 38 5 31 4 23Zm12 19h16"/><path class="steam" d="M15 17c-5-6 5-6 0-12"/><path class="steam" d="M24 17c-5-7 5-7 0-14"/><path class="steam" d="M33 17c-5-6 5-6 0-12"/></svg><h2 role="status">Session ended</h2></div><p>How did it go? Feedback and notes are optional.</p><div class="outcomes">${['Ready to eat','I need help','I stopped early'].map((label,i)=>'<button data-a="verdict:'+i+'" aria-pressed="'+(s.verdict===i)+'">'+label+'</button>').join('')}</div>${r.sample?btn('bland','Tastes bland?','flat gold'):''}<label>Note for next time<textarea id="note" maxlength="500" placeholder="A little less cumin next time…">${esc(s.note)}</textarea></label>${btn('save','Save recipe & note','primary wide')}${btn('skip','Back to home','wide')}</div>`;
 $('note').oninput=e=>{s.note=e.target.value};return
 }
 const st=step(s),last=s.index===r.steps.length-1,media=videoFor(s);
 const finishLabel=r.sample&&!s.pan?.eggsFirm?'Eggs firm · Finish':'Finish';
 const duration=st.seconds%60===0?st.seconds/60+' min':st.seconds<60?st.seconds+' sec':Math.floor(st.seconds/60)+'m '+st.seconds%60+'s';
 page.innerHTML=`<div class="cookTop"><i aria-hidden="true" class="stepTrace"></i><div class="currentStage" role="status"><b>${esc(r.title)}</b><span>Step ${s.index+1} of ${r.steps.length}</span></div>
 <button class="flat" data-a="cookMenu" title="Recipe and session options" aria-label="Recipe and session options" aria-haspopup="dialog">${glyph('more')}</button></div>
 <div class="cook"><section><div class="step"><h1>${esc(st.title)}</h1><div id="context29" aria-live="polite"></div><p>${esc(st.text)}</p>${sourceImage(r,st.media,'Step '+(s.index+1)+' · '+st.title)}
 ${st.text.includes(st.tip)?'':'<div class="cue">'+esc(st.tip)+'</div>'}
 <div class="stepTools">
 ${st.seconds?btn('timer',esc(duration)+' timer'):''}
 ${btn('watch',media?'Watch demo':'Step help',media?'watchStep':'')}
 ${btn('seeList',glyph('list')+'Ingredients','ingredientsLink')}</div>
 ${actionsForCook()}</div>
 <div id="timerGuard" hidden></div><div class="row nav">${s.index?btn('back',glyph('back'),'flat'):''}${btn(last?'finish':'next',last?finishLabel:'Next '+glyph('arrow'),'primary')}</div>
 </section><aside id="cookIngredients"><button class="flat gold returnStep" data-a="returnStep">↑ Current step</button><div class="eyebrow">${st.items?.length?'For this step':'Recipe checklist'}</div>${st.items?.length?'<div class="stepFoods">'+st.items.map(i=>'<div class="item">'+zoomThumb(i)+'<span>'+esc(line(s,i))+'</span></div>').join('')+'</div>':''}<details><summary>All ingredients</summary>${list()}</details><p class="fine ${r.sample?'sampleCredit':''}">${source()}</p>${r.sample?'':btn('original','View original recipe','wide')}</aside></div>`
}
const importer=createImporter({openPlan,create,sourceRecipe,modal,sheet,btn,esc,link,https,qa,log,setBusy:v=>{busy=v}});
function load(url,approved=null){return importer.load(url,approved)}
function dispatch(raw,talk=false){
 const q=raw.toLowerCase().trim().replace(/[.!।]+$/,'');
 if(!q)return;
 if(raw.length<=1200)relevantItem(raw);
 if(raw.length>1200){
  $('reply').textContent='Please split this into shorter requests so Stir can check each change. Nothing changed.';showRecovery(raw);return
 }
 if(s&&!sheet.open&&endRequest(raw,home))return leaveCook(true);
 if(earlyStep&&!earlyAnswer(raw))clearEarlyStep();
 if(hybrid&&!(home&&offer)&&!s?.proposal&&/^(okay|ok|hmm|mhm|yeah|uh huh|mm hmm)$/.test(q))return;
 if(hybrid){interrupt();stamp??={heard:performance.now()};}
 if(stopMic(q)&&q!=='mute')return dispatch('mute');
 const control=voiceControl(raw);
 if(direct&&control==='quiet')return setCoachingPaused(true);
 if(coachingPaused&&control==='resume')return setCoachingPaused(false);
 if(control==='clarify')return reply(clarifyTime);
 if(!direct&&control==='quiet'){stop(true);return reply('Voice paused. Timers continue. Tap the mic to resume.')}
 if(q==='mute'){stop(true);reply('Mic off. Touch controls still work.');return}
 const receipt=visualAction(raw,null,viewerContext());
 if(receipt){$('reply').textContent=receipt;return}
 if(!home&&s?.phase==='cook'&&mediaAction(raw)){
  const outcome=operateViewer(mediaAction(raw),raw,viewerContext());
  if(!outcome.handled){$('reply').textContent=outcome.text;showViewerText(outcome.text)}
  return
 }
 if(viewer()&&(!active||direct||hybrid)&&!outsideCookingScope(raw))return ask(raw);
 if(sheet.open){if(['close','close video','back to recipe'].includes(q))sheet.close();return}
 if(home){
  if(s?.phase==='cook'){
   const report=timerQuery(s,raw);
   if(report){persist();tick();return reply(report)}
  }
  const intent=homeRequest(q);
  const change=chooseAtHome(intent);if(change)return reply(change);
  if(intent==='choices'||/^(next|previous|start|set|repeat|stop|resume|mute|back|timer|time left|ingredients)\b/.test(q)){
   if(intent==='choices'&&(!active||hybrid||direct)&&/\b(?:suggest|recommend|should|tonight|dinner|breakfast|lunch|what can|what could)\b/i.test(raw))return ask(raw);
   presentOffer(null);
   return reply('Say “one” for Shakshuka or “two” for Guacamole. You can also bring your own recipe.')
  }
  if(offer&&/^[^?]{1,26}$/.test(q)&&!/^(how|why|what|can|could|is|are|do|does|would|should|which|tell|give|i |show|suggest|recommend)/.test(q)){
   log('CLARIFY');return reply('Say “one” for Shakshuka or “two” for Guacamole.')
  }
  if(hybrid||!active||direct)return ask(raw);
  return reply('Say “try Shakshuka”, “Guacamole” or tap a recipe.')
 }

 if(s.phase==='cook'&&/^(?:swap|replace|change) (?:the )?/i.test(raw)&&!/[?？]/.test(raw)){
  const name=q.replace(/^(?:swap|replace|change) (?:the )?/,'').split(/ (?:with|for) /)[0];
  const ids=s.recipe.ingredients.flatMap(([t],i)=>name.length>2&&(t.toLowerCase()===name||t.toLowerCase().endsWith(' '+name))?[i]:[]);
  if(ids.length===1){
   if(canSwapLater(s,ids[0])){explorer.open(ids[0]);return}
   return ask('How can I adapt this recipe if I need to '+raw+' and it may be in the pan? No edits.')
  }
 }
 if(s.phase==='finish'&&['save recipe','finish without saving'].includes(q))return done(q==='save recipe');
 const before=JSON.stringify(s),prev=s.index,was=s.phase;
 if(spokenPortions(raw))return;
 if(!finalReport(s,raw)&&(!active||direct||hybrid)&&adviceQuestion(raw)&&(!/^how (?:much|many)\b/i.test(raw)||needsReason(raw))&&!outsideCookingScope(raw))return ask(raw);
 const result=resolveTurn(s,raw,{intent:'local'});
 if(was!=='finish'&&s.phase==='finish')return completeCook();
 if(result.ask){
  if(hybrid||!active||direct)return ask(raw);
  return reply(fallback(s),talk)
 }
 if(result.ignore)return reply(s.phase==='cook'?recap(s):'Tell me which item or choice you mean.');
 if(result.silent){$('reply').textContent=result.text;timing('Local · paused');return}
 const text=result.text?.includes('offer_substitutes')?'Choose a substitute or enter one with its amount.':result.text||fallback(s);
 if(before!==JSON.stringify(s)){
  if(prev!==s.index||was!==s.phase)delete s.durationHint;
  render(prev!==s.index||was!==s.phase);
  if(s.phase==='prep'&&s.proposal){
   reveal(s.proposal.i);
   if(!direct&&(!active||hybrid)&&navigator.onLine!==false&&!s.proposal.options.length){
    return ask('Call offer_substitutes now for proposalId '+s.proposal.id+' and give measured alternatives for '+line(s,s.proposal.i)+'. No edits.',s.proposal.id)
   }
  }
 }
 reply(text,talk)
}
// Preppy Kitchen m5Kn9WmOCrw. Offsets follow the transcript, not publisher chapters.
const demoCues=[[7,34,'Dice an onion'],[186,201,'Soften the onion'],[339,381,'Simmer the tomatoes'],[454,481,'Make wells and add eggs'],[535,548,'Finish with fresh herbs']];
const clockLabel=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
function videoFor(cook){
 const st=step(cook),demo=cook.recipe.sample;
 const stepFilm=st.media?.find(x=>x.kind==='video'&&youtubeId(x.url));
 const m=demo?{url:'https://www.youtube.com/watch?v=m5Kn9WmOCrw'}:stepFilm||
  cook.recipe.media?.find(x=>x.kind==='video'&&youtubeId(x.url));
 if(!m||demo&&cook.index===4&&cook.omitted?.includes(7))return null;
 const match=selectStepClip(st,m);
 const cue=demo&&demoCues[cook.index];
 const clip=cue?{startSeconds:cue[0],endSeconds:cue[1],title:cue[2]}:match?.kind==='publisher'&&!match.match?match:null;
 const id=youtubeId(m.url);
 return {demo,stepFilm:!!stepFilm,clip,embed:stepVideoURL(id,clip,location.origin),
  url:'https://www.youtube.com/watch?v='+id+(clip?'&t='+clip.startSeconds+'s':''),
  label:stepFilm?'Watch step video':demo&&clip?'Watch demo · '+clockLabel(clip.startSeconds):demo?'Watch demo':clip?'Watch step':'Watch video'}
}
// Viewer state comes from the screen, never from a previous model reply.
function viewer(){
 return sheet.open?sheet.querySelector('article .videoGuide, article .stepHelp'):null
}
function videoFacts(){
 const cooking=!home&&s?.phase==='cook',v=cooking?videoFor(s):null,panel=viewer();
 return {photoOpen:!!(sheet.open&&$('largeFood')),searchOpen:!!(sheet.open&&$('dishSearch')),step:cooking?s.index+1:null,available:!!v,kind:!v?'none':v.clip||v.stepFilm?'step_clip':'recipe_video',
  open:!!panel?.classList.contains('videoGuide'),helpOpen:!!panel?.classList.contains('stepHelp'),
  canShow:cooking&&!!v&&!sheet.open,canClose:!!panel,otherDialog:sheet.open&&!panel}
}
function viewerContext(){
 return {cook:s,home,phase:s?.phase,index:s?.index,panel:sheet.open?sheet.querySelector('article').firstElementChild:null,epoch:viewerEpoch}
}
function sameViewer(c){
 return !!c&&c.cook===s&&c.home===home&&c.phase===s?.phase&&c.index===s?.index&&c.epoch===viewerEpoch&&
  c.panel===(sheet.open?sheet.querySelector('article').firstElementChild:null)
}
function questionFacts(cook,q){return {...facts(cook,q),video:videoFacts()}}
const videoIntents=new Set(['show_video','close_video','video_status']);
function mediaAction(text){
 const q=String(text||'').toLowerCase().trim().replace(/[.!?।]+$/,'').replace(/^(?:hey stir,? |please |can you |could you |would you )+/,'').replace(/ please$/,'');
 if(/^(?:close|stop|hide|dismiss) (?:the |this )?(?:step |recipe )?(?:demo|video|clip)$/.test(q)||
    viewer()&&/^(?:close|stop|hide|dismiss)(?: it)?$|^back to (?:the )?recipe$|^return to (?:the )?step$/.test(q))return 'close_video';
 return /^(?:watch|show me|(?:watch|play|open|show|show me|put on) (?:the |a |this )?(?:youtube |step |recipe )?(?:demo|video|clip)(?: for (?:this|the current) step)?|show me (?:how to do )?this step)$/.test(q)?'show_video':null
}
function operateViewer(intent,raw,context){
 const info=videoFacts();
 const no=text=>({text,handled:false});
 if(!sameViewer(context)||document.hidden)return no('The screen changed. No video action was taken.');
 if(info.otherDialog)return no('Another dialog is open. Leave it unchanged.');
 if(!info.step)return no('Step videos are available during cooking on steps with a linked video. Start a recipe first.');
 if(intent==='video_status')return no('Explain the current video options in the user’s language. Nothing changed.');
 if(!raw?.trim()||outsideCookingScope(raw)||/\b(?:don['’]?t|do not|never|should i|what if|how (?:can|do) i|timer|countdown|next step|previous step|end session)\b/i.test(raw))
  return no('No video action taken. Clarify the request if needed.');
 let text;
 if(intent==='close_video'){
  if(!info.canClose)return no('The viewer is already closed. You are on the same step.');
  sheet.close();text='Back to '+step(s).title+'.'
 }else if(intent==='show_video'){
  if(info.canClose)return no(info.open?'The video is already open.':'The step notes are open. This step has no linked video.');
  text=watch()
 }else return no('No video action taken.');
 log('ACTION_APPLIED',intent==='show_video'?'watch':'back');
 $('reply').textContent=text;
 return {text,handled:true}
}
function showViewerText(t){
 const target=viewer()?.querySelector('details [role=status]');if(target)target.textContent=t
}
function addViewerControls(){
 const pane=viewer();if(!pane)return;
 if((direct||hybrid)&&pane.classList.contains('videoGuide')){
  const hint=document.createElement('p');hint.className='fine';
  hint.textContent='Say “close the video” in your language to return to this step.';
  pane.append(hint)
 }
 if(!$('type').hidden){
  const details=document.createElement('details');
  details.innerHTML='<summary>Type a video request</summary><form class="row"><input aria-label="Video request" maxlength="1200" autocomplete="off" required><button>Ask</button></form><p class="fine" role="status"></p>';
  pane.append(details);
  details.querySelector('form').onsubmit=e=>{
   e.preventDefault();const box=details.querySelector('input'),q=box.value.trim();if(!q)return;
   box.value='';logStart(q,false);dispatch(q)
  }
 }
}
function watch(){
 const st=step(s),v=videoFor(s);
 if(!v){
  modal('<div class="stepHelp"><h2>'+esc(st.title)+'</h2><p>No video is linked to this step.</p><p>'+esc(st.tip)+'</p>'+link(s.recipe.sourceUrl)+btn('close','Return to step','wide')+'</div>');addViewerControls();
  return 'Step guidance is open. This recipe has no linked video.'
 }
 const title=v.demo?'Preppy Kitchen · '+v.clip.title+' ('+clockLabel(v.clip.startSeconds)+'–'+clockLabel(v.clip.endSeconds)+')':v.clip?'Publisher chapter · '+v.clip.title:v.stepFilm?'Publisher step video':'Full recipe video';
 const cue=v.demo?'Follow the technique in the clip. Use the quantities and timings in Stir.':v.clip||v.stepFilm?st.tip:'Full video from the beginning. '+st.tip;
 modal(`<div class="videoGuide"><div class="eyebrow">Step ${s.index+1} of ${s.recipe.steps.length}</div><h2>${esc(st.title)}</h2><p>${esc(cue)}</p><iframe class="frame" src="${esc(v.embed)}" title="${esc(title)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe><p class="fine">${esc(title)} · ${link(v.url,'Open on YouTube ↗')}</p>${btn('close','Return to step','primary wide')}</div>`);
 addViewerControls();
 return v.demo?'The demo for this step is open. Follow Stir’s quantities.':'The recipe video is open.'
}
function done(save){
 if(s?.phase!=='finish')return;
 if(s.timers.length){timerGuard();return reply('Review the remaining timers before closing this cook.')}
 if(save){
  const previous=book.find(x=>x.recipe.title===s.recipe.title&&x.recipe.sourceUrl===s.recipe.sourceUrl);
  const warning=previous?'Replace the saved recipe and note for '+s.recipe.title+'?':book.length>=20?'Saving will remove the oldest recipe and its note ('+book.at(-1).recipe.title+'). Continue?':'';
  if(warning&&!window.confirm(warning))return;
  book=[structuredClone(s),...book.filter(x=>x.recipe.title!==s.recipe.title||x.recipe.sourceUrl!==s.recipe.sourceUrl)].slice(0,20)}
 if(save)saveBook();
 s=null;offer=null;home=true;stop();render();if(save&&storage)fx.pop(document.querySelector('header [data-a=book] svg'));reply(save?(storage?'Saved on this device.':'Couldn’t save on this device.'):'Session ended.')
}
const alarmId=t=>t.index+'@'+t.end;
const alerts=new Set((s?.timers||[]).filter(t=>t.end<=Date.now()).map(alarmId));
function announceExpiry(expired){
 const line=expired.map(t=>t.name+' timer ended.').join(' ')+' '+checkCue(s,expired[0].index);
 log('TIMER_EXPIRED');
 audio.play(); // Immediate local chime. No TTS clip request and no new Live session.
 $('reply').textContent=line;
 if(!coachingPaused&&direct?.ready&&direct.active&&started&&!direct.turnBusy&&!direct.toolTurn&&direct.phase==='listening'&&
    !direct.sources.size&&!direct.localAnnouncement&&!direct.textOnly&&!document.hidden){
  direct.cueSetup(line,'timer expiry')
 }
}
function timerGuard(){
 const g=$('timerGuard');if(!g||!s)return;
 const show=s.phase==='cook'&&s.index===s.recipe.steps.length-1&&s.timers.length;
 g.hidden=!show;
 const text=show?s.timers.map(t=>esc(t.name)+' timer '+(t.end<=Date.now()?'needs checking':'is running')).join(' · ')+' '+btn('review','Review timer','gold'):'';
 if(g.innerHTML!==text)g.innerHTML=text
}
function tick(){
 updateWait();flushQuestion();
 if(earlyStep&&!validEarlyStep())clearEarlyStep();
 timerGuard();
 const timers=s?.timers||[];
 document.body.classList.toggle('hasStepTimer',!home&&s?.phase==='cook'&&timers.some(t=>t.index===s.index));
 const now=Date.now(),expired=timers.filter(t=>t.end<=now&&!alerts.has(alarmId(t)));
 for(const t of expired)alerts.add(alarmId(t));
 if(expired.length)announceExpiry(expired);
 const clocks=$('clocks'),sorted=timers.slice().sort((a,b)=>a.end-b.end);
 const layout=sorted.map(t=>alarmId(t)+':'+(t.end<=now)).join(',');
 const value=t=>{
  const overdue=t.end<=now,clock=overdue?countdown(now,t.end):countdown(t.end,now);
  const n=clock.remainingSeconds;
  const time=n<3600?clock.display:Math.floor(n/3600)+':'+String(Math.floor(n/60)%60).padStart(2,'0')+':'+clock.display.slice(-2);
  return overdue?'+'+time+' overdue':time
 };
 const replaced=clocks.dataset.layout!==layout;
 if(replaced){
  const prev=clocks.contains(document.activeElement)?document.activeElement.dataset.a:null;
  clocks.dataset.layout=layout;
  // Put elapsed tasks first. Each button remains bound to a named timer.
  clocks.innerHTML=sorted.map(t=>{
   const done=t.end<=now,label=esc(t.name);
   return '<div class="clock '+(done?'expired':'')+'"><i class="timeTrace" aria-hidden="true"></i><div class="grow"><small>'+label+(done?' · Check now':'<span class="dueTime"> · Due '+new Date(t.end).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})+'</span>')+'</small><br><strong>'+value(t)+'</strong></div>'+
    '<button data-a="add:'+t.index+'" aria-label="Add one minute to '+label+' timer">+1 min</button>'+
    '<button data-a="done:'+t.index+'" aria-label="'+(done?'Acknowledge ':'Stop ')+label+' timer">'+(done?'Got it':'Stop timer')+'</button></div>'+ (t===sorted.at(-1)?'<small class="fine">Keep Stir open for timer sounds.</small>':'')
  }).join('');
  if(prev)clocks.querySelector('[data-a="'+CSS.escape(prev)+'"]')?.focus({preventScroll:true});
  if(expired.length){clocks.scrollTop=0;document.querySelector('footer').scrollTop=0}
 }else if(timers.length){
  clocks.querySelectorAll('.clock strong').forEach((el,j)=>{const text=value(sorted[j]);if(el.textContent!==text)el.textContent=text})
 }
 fx.times(sorted,now,replaced);
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-a]');if(!el)return;
 const [a,arg]=el.dataset.a.split(':'),i=Number(arg);
 if(a==='cookMenu')return cookMenu();
 if(a==='hideCaption'){
  if(!earlyStep){$('reply').textContent='';$('heard').textContent='';$('mic').focus({preventScroll:true})}
  return
 }
 if(el.closest('.cookMenu'))sheet.close();
 if(a==='theme')return theme(document.documentElement.dataset.theme==='light'?'dark':'light',true);
 if(a==='seeList'){
  if(page.querySelector('.cook aside>details[open]'))return returnToInstruction();
  revealFoods();page.querySelector('.returnStep')?.focus({preventScroll:true});return
 }
 if(a==='returnStep')return returnToInstruction();
 if(a==='dismissItem'){focusItem=null;refreshFocus();return}
 if(a==='stockName')return stockSheet(i);
 if(a==='pauseVoice'&&direct){setCoachingPaused(true);return}
 if(a==='settings')return modal('<h2>Settings</h2><p>Live voice sends mic audio and recipe context to Google Gemini. Mute stops the mic. Quiet keeps listening and pauses spoken coaching.</p>'+btn('options','Voice options','wide')+btn('help','Voice guide','wide')+btn('session','Build 32 · Session & sharing','wide')+'<small>Share test text · '+(qa.shared?'On':'Off')+'</small>');
 if(a==='session'){
  modal('<small>Stir Next · Build 32</small><h2>Session '+qa.session+'</h2><p id="traceDetail"></p><p>Stir saves event codes, timings, step and timer counts for debugging. The team can look up this code. No microphone recordings are stored in diagnostics.</p><label><input type="checkbox" id="share"> Share speech recognition, typed commands and replies with the test team</label><p class="fine">Choice saved on this device. Only share non-sensitive test commands. Switch off to stop future sharing. Avoid private details. Records older than seven days are cleared when the next session connects.</p>'+btn('close','Done','primary'));
  $('traceDetail').textContent=sessionInfo;$('share').checked=qa.shared;$('share').onchange=e=>{shareText(e.target.checked);$('testNotice').hidden=false};return
 }
 log('TOUCH',a);if(a==='mic'||a==='hybrid'||a==='listen')log('TAP_MIC');audio.arm();if(hybrid)arm();
 if(a==='close')return sheet.close();
 if(a==='findDish'&&home)return searchBox();
 if(a==='original'&&s&&!home)return modal(original(s.recipe)+btn('close','Return to recipe','wide'));
 if(a==='zoom'&&s&&!home&&s.recipe.ingredients[i])return magnify(i);
 if(['earlyYes','earlyNo','earlyParallel'].includes(a)){
  if(!validEarlyStep())return clearEarlyStep();
  return dispatch({earlyYes:'yes',earlyNo:'keep cooking',earlyParallel:'next and keep timer'}[a])
 }
 if(a==='dismissRecovery')return clearRecovery();
 if(a==='fixWords')return editWords();
 if(a==='readReply'){
  const r=narrationRetry;
  if(!r||!direct||direct!==r.session||s!==r.cook||s?.phase!==r.phase||s?.index!==r.index||version!==r.version||$('reply').textContent!==r.line)return clearRecovery();
  if(coachingPaused||direct.rejoining||direct.pendingReply||direct.sources.size||direct.phase!=='listening'||!direct.cueSetup(r.line,'repeat saved narration')){
   meter(coachingPaused?'Resume coaching first':'Wait for the listening cue');return
  }
  return clearRecovery()
 }
 if(a==='askAgain'){const q=repairText;clearRecovery();return ask(q)}
 if(a==='manualswap')explorer.close();
 if(a==='stock')return stockSheet(i);
 if(a==='check'){
  if(!s||s.phase!=='prep'||!s.recipe.ingredients[i])return;
  if(s.ready.includes(i))s.ready=s.ready.filter(n=>n!==i);
  else mark(s,i,'ready');
  return afterCheck()
 }
 if(a==='credit'){
  const photo=knownIngredientPhoto(itemKey(s,i));
  if(photo)modal('<h2>Photo credit</h2><p>'+esc(photo.title)+'</p><p>'+esc(photo.credit)+'</p>'+link(photo.source,'Original photo')+' · '+link(photo.license,'License'));return
 }
 if(a==='pick'){
  if(sheet.open)sheet.close();
  const owner=s.proposals?.[i]||(s.proposal?.i===i?s.proposal:null);const msg=choose(s,owner?.id,Number(el.dataset.a.split(':')[2]));render(false);return reply(msg)
 }
 if(a==='manualswap'){
  if(sheet.open)sheet.close();modal('<h2>Replace '+esc(line(s,i))+'</h2><label>Alternative<input id="otherName" maxlength="72"></label><label>Amount and unit<input id="otherAmount" maxlength="48"></label><p id="swapError" role="status"></p>'+btn('manualapply:'+i,'Use substitute','primary wide'));return
 }
 if(a==='manualapply'){
  const value={name:$('otherName').value.trim(),amount:$('otherAmount').value.trim(),note:''};
  if(!value.name||!value.amount)return $('swapError').textContent='Add a name and amount.';
  if(s.phase!=='prep'&&!canSwapLater(s,i))return $('swapError').textContent='That step has changed. Check what is already in the pan.';
  const trial=structuredClone(s);trial.phase='prep';const p=missing(trial,i,[value]);if(!p?.options.length)return $('swapError').textContent='Use a different ingredient and a short amount.';
  if(s.phase==='cook'){
   const message=choose(trial,p.id,0);if(!trial.changes?.[i])return;
   s.changes=trial.changes;sheet.close();render(false);return reply(message)
  }
  sheet.close();missing(s,i,[value]);const msg=choose(s,s.proposal.id,0);render(false);return reply(msg)
 }
 if(a==='size'){textSize(!document.documentElement.style.fontSize);return}
 if(a==='resume-coaching'){if(coachingPaused&&direct)setCoachingPaused(false);return}
 if(a==='silence'){direct?.clearAudio();interrupt();stamp=null;fx.voice(active?'listening':'off');meter('Playback stopped');return}
 if(a==='end'){stop();return reply('Voice off.')}
 if(a==='options')return choices();
 if(a==='direct'){sheet.close();return startDirect()}
 if(a==='mic'){networkTries=0;
  if(active){stop(true);return reply('Mic off. Tap Talk to Stir to restart.')}
  if(useLive&&!hybrid)return startDirect();
  if(hybrid&&Recognition){arm();active=true;delays=0;listen();return}
  if(home&&Recognition){arm();hybrid=true;active=true;delays=0;mic();meter('Hybrid ready');$('reply').textContent='Ask “What can we cook?” or say “Try Shakshuka”.';listen();return}
  return choices()
 }
 if(['hybrid','typed','listen'].includes(a)){
  arm();locale=$('language').value;sheet.close();hybrid=a!=='listen';active=a!=='typed';delays=0;mic();
  $('reply').textContent=home?'Try “Shakshuka” or “Guacamole”.':'Try “How many eggs?” or ask a cooking question.';
  if(hybrid){meter('Hybrid ready');if(home)getClip('Check ingredients and say “start cooking”.');else prepare()}
  if(active)listen();else{$('type').hidden=false;$('cmd').focus()}return
 }
 if(a==='type'){$('type').hidden=!$('type').hidden;el.title=$('type').hidden?'Type a question':'Close keyboard';el.setAttribute('aria-label',el.title);el.setAttribute('aria-expanded',String(!$('type').hidden));if(!$('type').hidden){$('cmd').focus();$('cmd').scrollIntoView({block:'nearest'})}return}
 if(a==='help')return modal('<h2>Voice guide</h2><p>Talk to Stir uses Google Gemini Live by default. Allow microphone access and wait for Listening. Say “pause coaching” to keep the microphone on while Stir stays quiet. Timer chimes continue. Say “resume coaching” to return. Mute turns the microphone off. Say “Try Shakshuka”, “for one”, “missing parsley”, “use coriander”, then “start cooking”.</p><p>Try “how many eggs?”, “next step”, “how soft?”, “start timer”, “time left”, “repeat”, “back”, “where was I?” and “finish cooking”.</p><p>Hindi and Kannada navigation works with आगे, दोहराओ, ಮುಂದೆ and ಮತ್ತೆ ಹೇಳಿ. Responses are in English.</p><p>Keep this tab open for alerts. Pause &amp; leave keeps your place. After an interruption, tap Resume. End session stops timers and clears progress. Selecting a recipe starts fresh. Saved recipes stay in this browser.</p>');
 if(a==='home')return leaveCook(false);
 if(s&&(home?a==='endPrevious':a==='endCook'))return leaveCook(true);
 if(a==='sample'&&home)return dispatch('try Shakshuka');
 if(a==='omit'){
  const pos=Number.isInteger(i)?i:7;
  if(s.phase!=='prep'||!optionalItem(s,pos))return;
  if(sheet.open)sheet.close();
  if(s.recipe.sample){const msg=skipGarnish(s);render(false);return reply(msg)}
  mark(s,pos,'unchecked');mark(s,pos,'ready');s.omitted=[...new Set([...(s.omitted||[]),pos])];
  if(s.proposals)delete s.proposals[pos];if(s.proposal?.i===pos)delete s.proposal;
  render(false);return reply('Skipped '+s.recipe.ingredients[pos][0]+'.')
 }
 if(a==='report'){el.closest('details')?.removeAttribute('open');return dispatch(el.dataset.say)}
 if(a==='bland')return dispatch('It tastes bland');
 if(a==='returnDish'&&s?.phase==='finish'){sheet.close();s.phase='cook';s.index=Math.max(0,s.recipe.steps.length-1);render();return reply('Back at the last step. Ask about the dish, or go back a step.')}
 if(a==='verdict'){s.verdict=i;if(i===0)fx.pop(document.querySelector('.finishMark'));if(i===1){persist();return modal('<h2>What needs work?</h2><p>Return to your cook and ask about the flavour, texture or timing.</p>'+btn('returnDish','Back to the dish','primary wide')+btn('close','Stay here','flat wide'))}document.querySelectorAll('[data-a^="verdict:"]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));persist();return}
 if(a==='finish'&&s.recipe.sample&&!s.pan?.eggsFirm){
  (s.pan??={}).eggsFirm=true;return dispatch('finish cooking')
 }
 if(a==='history'){return modal('<h2>Timer history</h2><p>'+esc(timerSummary(s))+'</p>'+[...(s.timerHistory||[])].reverse().map(t=>'<p>'+esc(t.name)+' · '+esc(t.state)+' · '+new Date(t.closedAt).toLocaleTimeString()+'</p>').join('')+btn('close','Back to dinner','primary wide'))}
 if(a==='guac')return dispatch('Guacamole');
 if(a==='video')return load(video);
 if(a==='book')return modal('<h2>Saved recipes</h2>'+(book.map((b,j)=>btn('reopen:'+j,esc(b.recipe.title)+(servings(b)?' · '+servings(b)+' servings':''),'wide')+btn('delete:'+j,'Remove','flat')).join('')||'<p>Finish a cook to save your first recipe.</p>'));
 if(a==='delete'){
  if(!book[i])return;
  const [removed]=book.splice(i,1);saveBook();
  $('reply').textContent=storage?'Removed '+removed.recipe.title+'.':'Storage unavailable. Removal may not persist.';
  modal('<h2>Recipe removed</h2><p>'+esc(removed.recipe.title)+' and its note were removed.</p>'+btn('undoDelete','Undo removal','primary wide')+btn('close','Done','wide'));
  sheet.querySelector('[data-a=undoDelete]').onclick=()=>{
   book.splice(i,0,removed);saveBook();$('reply').textContent='Restored '+removed.recipe.title+'.';sheet.close()
  };return
 }
 if(a==='reopen'){sheet.close();const b=structuredClone(book[i]);for(const k of ['verdict','pan','pouredOil','proposals','timerHistory','timerEdit','prepFocus'])delete b[k];openPlan({...b,index:0,phase:'prep',ready:[],missing:[],timers:[],proposal:undefined,durationHint:undefined,resumeAt:undefined});return}
 if(a==='resume'&&home)return dispatch('resume');
 if(a==='paste')return importer.paste();
 if(a==='resolve')return stockSheet(s.missing[0]);
 if(a==='missing'){if(sheet.open)sheet.close();return requestAlternatives(i)}
 if(a==='later'){sheet.close();return leaveCook(false)}
 if(a==='restore'){sheet.close();mark(s,i,'ready');render(false);return reply('Restored '+line(s,i)+'.')}
 if(a==='review'){const target=document.querySelector('#clocks [data-a^="done:"]');target?.focus();target?.scrollIntoView({block:'nearest'});return}
 if(a==='copy'){const text=s.missing.map(j=>line(s,j)).join('\n');try{await navigator.clipboard.writeText(text);reply('Copied only the missing items.')}catch{modal('<h2>Missing items</h2><textarea readonly>'+esc(text)+'</textarea>')}return}
 if(a==='undoEdit'){
  if(undoIngredient(s,i)){if(sheet.open)sheet.close();render(false);$('reply').textContent='Restored '+line(s,i)+'.'}
  return
 }
 if(a==='explore')return explorer.open(i);
 if(a==='trySwap')return explorer.apply(i);
 if(a==='moreOptions')return explorer.search();
 if(a==='edit'){if(sheet.open)sheet.close();modal('<h2>Check the amount</h2><p>Include the ingredient and unit. '+esc(ingredientWarning(s,i))+'</p><label for="change">Amount and ingredient</label><input id="change" aria-label="Corrected amount and ingredient" maxlength="160" value="'+esc(line(s,i))+'">'+btn('correct:'+i,'Update list & steps','wide primary')+'<p id="editError" role="alert"></p>');return}
 if(a==='correct'){if(!editIngredient(s,i,$('change').value)){$('editError').textContent='Enter a different amount with the ingredient name. Keep whole eggs and check active timers.';return}
  sheet.close();render(false);$('reply').textContent=ingredientWarning(s,i)||'Updated the checklist and cooking instructions.';return}
 if(a==='catchup')return dispatch('Continue from the '+(s.resumeAt===1?'onion':'sauce')+' step');
 if(a==='rest'&&s?.phase==='prep'&&!home){confirmRest(s);return afterCheck()}
 if(['ready','undo'].includes(a)){
  if(sheet.open)sheet.close();
  const previous=a==='ready'&&s.ready.includes(i);
  const status=previous||a==='undo'?'unchecked':a;
  mark(s,i,status);
  if(a==='ready')afterCheck();else render(false);
  page.querySelector('[data-a="stock:'+i+'"]')?.focus({preventScroll:true});
  if(a==='undo')return reply(line(s,i)+' · '+status);
  return
 }
 if(a==='swap')return dispatch('use coriander');
 if(a==='minus'||a==='plus'||a==='portions'){
  const current=servings(s);
  return openPortions(current?Math.max(1,Math.min(100,current+(a==='plus'?1:a==='minus'?-1:0))):null)
 }
 if(a==='undoPortions'){if(undoPortions(s)){render(false);$('reply').textContent='Original amounts restored.'}else $('reply').textContent='Your ingredients changed. Review the amounts again.';return}
 if(a==='applyPortions')return commitPortions();
 if(a==='reviewPortions')return requestReview();
 if(a==='recalculate')return openPortions(+$('target').value,+$('baseYield').value,+$('batches').value);
 if(a==='watch')return watch();
 if(a==='custom'){const preset=step(s).seconds||60;modal('<h2>Set a timer</h2><p>'+esc(step(s).name)+'</p><div class="row"><label>Minutes<input id="mins" type="number" min="0" max="1440" value="'+Math.floor(preset/60)+'"></label><label>Seconds<input id="secs" type="number" min="0" max="59" value="'+(preset%60)+'"></label></div><p class="fine">Keep Stir open for sound. Use a phone alarm if you’ll lock your screen.</p><p id="timeErr" role="status"></p>' +btn('set','Start timer','primary wide'));return}
 if(['add','done','set'].includes(a)){
 const sec=a==='set'?60*Number($('mins').value)+Number($('secs').value):0;if(a==='set'&&(!$('mins').checkValidity()||!$('secs').checkValidity()||!Number.isInteger(sec)||sec<1||sec>86400))return $('timeErr').textContent='Choose 1 second to 24 hours. Seconds must be 0 to 59.';
 if(sheet.open)sheet.close();reply(timer(s,a==='set'?'start':a,Date.now(),a==='set'?s.index:i,sec));persist();tick();return
 }
 if(a==='save'||a==='skip')return done(a==='save');
 dispatch(({start:'start cooking',timer:'start timer',finish:'finish cooking'})[a]||a,a==='repeat')
});
$('type').onsubmit=e=>{e.preventDefault();audio.arm();const v=$('cmd').value.trim();if(!v)return;arm();$('cmd').value='';logStart(v,false);dispatch(v)};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else{tick();if(s&&!home)reply(status()+' · Mic off. Tap Talk to Stir to reconnect.')}})
window.addEventListener('pagehide',stop);
function textSize(big){
 document.documentElement.style.fontSize=big?'19px':'';
 document.querySelector('[data-a=size]').setAttribute('aria-pressed',String(big));
 try{localStorage.setItem('stir.large',String(big))}catch{}
}
try{textSize(localStorage.getItem('stir.large')==='true')}catch{}
setupHeader();render(true,false);setInterval(tick,500);
