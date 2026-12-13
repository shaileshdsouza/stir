import {cookNavigation} from './cook-navigation.mjs';
import {inspectImportedRecipe} from './clip-inspection.mjs';
import {knownIngredientPhoto} from './ingredient-match.mjs';
import {countdown,createCountdownDeadline} from './countdown.mjs';
import {selectStepClip,stepVideoURL,connectStepPlayer} from './step-video.mjs';
const $=id=>document.getElementById(id);
// One tab-local recovery slot. Never store microphone, playback, drafts or transcripts.
export const IMPORT_COOK_KEY='stir.import-cook.v1';
const MAX_RECOVERY_CHARS=256000, RECOVERY_AGE=7*24*60*60*1000;
export function parseImportedCookSnapshot(raw,now=Date.now()){
 if(typeof raw!=='string'||raw.length>MAX_RECOVERY_CHARS)return null;
 let data;try{data=JSON.parse(raw);}catch{return null;}
 const r=data?.recipe;
 if(data?.v!==1||!Number.isSafeInteger(data.savedAt)||data.savedAt>now||now-data.savedAt>RECOVERY_AGE
  ||typeof r?.title!=='string'||!r.title.trim()||!http(r.sourceUrl)
  ||!Array.isArray(r.steps)||!r.steps.length||r.steps.some(x=>typeof x?.text!=='string'||(x.title!=null&&typeof x.title!=='string'))
  ||!Array.isArray(r.ingredients)||r.ingredients.some(x=>typeof x?.text!=='string')
  ||!Array.isArray(r.media)||r.media.some(x=>typeof x?.url!=='string')
  ||!Number.isSafeInteger(data.index)||data.index<0||data.index>=r.steps.length)return null;
 const checked=Array.isArray(data.checked)?[...new Set(data.checked.filter(x=>Number.isSafeInteger(x)&&x>=0&&x<r.ingredients.length))]:[];
 const validTimer=t=>Number.isSafeInteger(t?.deadline)&&t.deadline>0&&t.deadline<=data.savedAt+RECOVERY_AGE
  &&Number.isSafeInteger(t.step)&&t.step>0&&t.step<=r.steps.length&&typeof t.dry==='boolean';
 const timer=validTimer(data.timer)?data.timer:null;
 const ended=validTimer(data.timerEnded)&&data.timerEnded.deadline<=now?data.timerEnded:null;
 return {recipe:r,index:data.index,checked,dry:data.dry===true,
  timer:timer&&timer.deadline>now?timer:null,timerEnded:timer&&timer.deadline<=now?timer:timer?null:ended};
}
const add=(box,tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;box.append(e);return e;};
const http=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}};
export function youtubeId(value){
 const u=http(value);if(!u)return null;
 const id=u.hostname==='youtu.be'?u.pathname.slice(1):['www.youtube.com','youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)?(u.pathname.startsWith('/embed/')?u.pathname.split('/')[2]:u.searchParams.get('v')):null;
 return /^[\w-]{11}$/.test(id??'')?id:null;
}
// Keep focus and scroll separate. Moving focus within the visible cook must not re-center it.
export function focusForCook(target,{reveal=true}={}){
 if(!target||!target.getClientRects().length)return;
 target.focus({preventScroll:true});
 if(!reveal)return;
 const {top,bottom}=target.getBoundingClientRect();
 const sticky=document.querySelector('#cook-strip:not([hidden])');
 const margin=sticky?Math.max(16,sticky.getBoundingClientRect().bottom+8):16;
 const visibleBottom=window.innerHeight-16;
 const dy=top<margin?top-margin:bottom>visibleBottom?Math.min(top-margin,bottom-visibleBottom):0;
 if(Math.abs(dy)<1)return;
 const short=Math.abs(dy)<Math.min(200,window.innerHeight*.38);
 window.scrollBy({top:dy,behavior:short&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
}
function importedStepClip(step,media){
 const checked=step?.sourceInspection?.clip;
 if(checked?.videoId===youtubeId(media?.url)&&checked?.evidence==='publisher-chapter'){
  return {kind:'publisher',...checked};
 }
 return selectStepClip(step,media);
}
export function createImportUI({speak,onImported,onStarted,onClear,onTimer,onStep,onEnded,getPreviewPhoto}={}){
 const root=$('import-output'),status=$('import-status'),form=$('import-form'),talk=$('import-talk');
 const voiceActions=talk?.querySelector('.actions'),voicePrimary=$('import-voice-toggle'),voiceState=$('import-voice-state');
 const restoreVoice=()=>{if(voicePrimary&&voiceState&&voiceActions&&!voiceActions.contains(voicePrimary))voiceActions.prepend(voicePrimary,voiceState);};
 const session={recipe:null,index:0,timer:null,timerEnded:null,photos:new Map(),started:false,prepping:false,checked:new Set(),dry:false,done:false,followVideo:false,voiceVideoOpened:false,videoHiddenByUser:false,timerOffer:null,heardTips:new Set()};
 let playStep=null, stopStep=null, pauseStep=null, sourceAdvice=null, activeVideo=null;
 let serial=0,analysisEnabled=false,pendingSavedCook=false;
 function clearSnapshot(){try{sessionStorage.removeItem(IMPORT_COOK_KEY);}catch{}}
 function saveSnapshot(){
  if(!session.recipe||!session.started||session.done)return;
  try{
   const {recipe,index,checked,dry,timer,timerEnded}=session;
   const raw=JSON.stringify({v:1,savedAt:Date.now(),recipe,index,checked:[...checked],dry,timer,timerEnded});
   if(raw.length<=MAX_RECOVERY_CHARS)sessionStorage.setItem(IMPORT_COOK_KEY,raw);else clearSnapshot();
  }catch{clearSnapshot();}
 }
 function restoreCook({offer=false}={}){
  if(session.recipe)return false;
  let raw;try{raw=sessionStorage.getItem(IMPORT_COOK_KEY);}catch{return false;}
  if(!raw)return false;
  const saved=parseImportedCookSnapshot(raw);
  if(!saved){clearSnapshot();return false;}
  if(offer){
   pendingSavedCook=true;
   root.hidden=false;
   const card=add(root,'section');card.className='actions import-resume-actions';card.setAttribute('aria-label','Saved cook');
   add(card,'p','Saved cook: '+saved.recipe.title+' · Step '+(saved.index+1)+'.'
    +(saved.timer?' Resume to see the timer; it won’t alert from Home.':saved.timerEnded?' The last timer ended.':'')).className='fine';
   button(card,'Resume saved cook',()=>{restoreCook();focusForCook($('import-step-title'));}).className='primary';
   const discard=button(card,saved.timer?'Discard saved cook and timer':'Discard saved cook',()=>{
    clearSnapshot();pendingSavedCook=false;card.remove();root.hidden=true;status.hidden=true;focusForCook($('import-url'));
   });discard.className='link';
   return true;
  }
  pendingSavedCook=false;
  Object.assign(session,saved,{started:true,checked:new Set(saved.checked)});
  root.hidden=false;showRecipe(saved.recipe);onImported?.();onStarted?.();
  status.hidden=false;status.textContent='Cook restored at step '+(session.index+1)+'. Microphone and video are off.'
   +(saved.timerEnded?' Your timer already ended. Check the food against the original instruction.':'');
  if(session.timer)tick();
  saveSnapshot();
  return true;
 }
 function link(box,title,value){
  const url=http(value);if(!url)return;
  const e=add(box,'a',title+' ↗');e.href=url.href;e.target='_blank';e.rel='noopener noreferrer';
 }
 function button(box,text,fn){const b=add(box,'button',text);b.type='button';b.onclick=fn;return b;}
 function preview(box,id,title,start=null,end=null,buttonLabel=null,withCover=false){
  if(!id)return null;
  const bounded=Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>start;
  const initialClip=bounded?{startSeconds:start,endSeconds:end}:null;
  let currentClip=initialClip;
  const pane=add(box,'div');pane.className='step-player';
  const tools=add(box,'div');tools.className='step-video-tools actions';
  let frame=null,close=null,resume=null,controller=null;
  let cover;
  if(withCover){
   pane.classList.add('step-player-feature');
   cover=add(pane,'img');cover.alt='';cover.referrerPolicy='no-referrer';
   cover.src='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';
   cover.onerror=()=>{cover.hidden=true;};
  }
  const play=button(pane,buttonLabel??(bounded?'Play publisher chapter':'Play original video'),()=>{
   if(bounded&&box.classList.contains('active-step-visual')){session.followVideo=true;session.videoHiddenByUser=false;}
   if(frame){if(controller?.ready)controller.clip(currentClip);else frame.src=stepVideoURL(id,currentClip,location.origin);return;}
   frame=add(pane,'iframe');frame.title=title;frame.allow='autoplay; encrypted-media';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.src=stepVideoURL(id,currentClip,location.origin);play.hidden=true;if(cover)cover.hidden=true;
   controller=connectStepPlayer(frame,undefined,{videoId:id,clip:currentClip,onBlocked:()=>{if(!currentClip||!frame?.isConnected)return;play.hidden=false;play.textContent='Play this step';}});
   close=button(tools,'Hide video',()=>{if(box.classList.contains('active-step-visual')){session.followVideo=false;session.videoHiddenByUser=true;}stop();focusForCook(play);});
  });
  function stop(){controller?.destroy();frame?.remove();close?.remove();resume?.remove();frame=null;close=null;resume=null;controller=null;play.hidden=false;if(cover)cover.hidden=!cover.naturalWidth;}
  function pauseForAdvice(){
   if(!controller)return;
   controller.pause();if(resume)return;
   resume=button(tools,'Resume video',()=>{controller?.resume();resume?.remove();resume=null;});
  }
  return {id,play:()=>play.click(),stop,pauseForAdvice,
   get ready(){return Boolean(controller?.ready);},get opened(){return Boolean(frame);},
   switchClip(clip){currentClip=clip;frame.title=clip.title;play.hidden=true;resume?.remove();resume=null;controller.clip(clip);},
  };
 }
 function projection(){return session.timer?countdown(session.timer.deadline):null;}
 function pendingTimer(){
  return Boolean(session.started&&!session.done&&!session.timer&&session.timerOffer?.step===session.index&&Date.now()<session.timerOffer.until);
 }
 function timerDuration(seconds){
  return seconds%60===0?seconds/60+'-minute':seconds+'-second';
 }
 function tick(){
  const t=session.timer;if(!t)return;const remaining=projection();const clock=$('import-timer');
  if(!remaining)return;
  if(!remaining.expired){
   const line=(t.dry?'Dry run · ':'')+remaining.display;
   if(clock){clock.hidden=false;if(clock.textContent!==line)clock.textContent=line;}
   if(clock)clock.setAttribute('aria-label',remaining.spoken);
   onTimer?.(remaining,t.dry);return;
  }
  session.timer=null;session.timerEnded=t;saveSnapshot();const line=(t.dry?'Dry run timer finished.':'Recipe timer finished. Check the food against the original instruction.');
  if(clock){clock.textContent=t.dry?'00:00 · Dry run complete':'00:00 · Check food against recipe';clock.setAttribute('aria-label',line);}
  if($('import-dry'))$('import-dry').disabled=false;
  onTimer?.(remaining,t.dry);speak?.(line,{timer:'recipe',dry:t.dry,locale:t.locale});
 }
 setInterval(tick,250);
 function fillPhoto(target,text){
  const photo=knownIngredientPhoto(text)??session.photos.get(text);
  const imageKey=photo?.src??'';
  if(target.dataset.photoShown===imageKey)return;
  target.dataset.photoShown=imageKey;target.replaceChildren();
  target.hidden=!photo;
  if(!photo)return;
  const control=add(target,'div');control.className='ingredient-photo-control';
  const trigger=add(control,'button');trigger.type='button';trigger.className='ingredient-photo-trigger';
  trigger.setAttribute('aria-label','View photo and credit for '+photo.title);
  trigger.setAttribute('aria-expanded','false');
  const thumbnail=add(trigger,'img');thumbnail.src=photo.src;thumbnail.alt=photo.alt;thumbnail.width=48;thumbnail.height=48;thumbnail.loading='lazy';
  thumbnail.onerror=()=>{target.hidden=true;};
  const detail=add(control,'div');detail.className='ingredient-photo-detail';detail.hidden=true;
  const larger=add(detail,'img');larger.alt=photo.alt;
  const credits=add(detail,'p',photo.credit+(photo.licenseName?' · '+photo.licenseName:''));credits.className='ingredient-credit';
  link(detail,'Photo source',photo.source);
  let pinned=false, pointerInside=false;
  const open=value=>{
   if(value&&!larger.getAttribute('src'))larger.src=photo.src;
   detail.hidden=!value;trigger.setAttribute('aria-expanded',String(value));
  };
  control.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){pointerInside=true;open(true);}});
  control.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){pointerInside=false;if(!pinned&&!control.contains(document.activeElement))open(false);}});
  control.addEventListener('focusin',e=>{if(e.target!==trigger||trigger.matches(':focus-visible'))open(true);});
  control.addEventListener('focusout',e=>{if(!control.contains(e.relatedTarget)){pinned=false;if(!pointerInside)open(false);}});
  trigger.onclick=()=>{pinned=!pinned;open(pinned);};
  control.onkeydown=e=>{if(e.key==='Escape'&&!detail.hidden){e.preventDefault();pinned=false;focusForCook(trigger,{reveal:false});open(false);}};

 }
 function dishPhoto(parent,r){
  const pic=getPreviewPhoto?.(r);
  if(!pic)return;
  const figure=add(parent,'figure');figure.className='import-dish-photo';
  const img=add(figure,'img');img.alt=pic.alt;img.src=pic.url;img.referrerPolicy='no-referrer';
  const caption=add(figure,'figcaption');
  const credit=pic.credit??'Image source', source=pic.source;
  function creditLink(text,url){
   caption.replaceChildren();
   const short=session.prepping||session.started;
   link(caption,short?'ⓘ':text,url);
   if(short&&caption.firstElementChild){
    caption.firstElementChild.classList.add('dish-credit-icon');
    caption.firstElementChild.textContent='ⓘ';
    caption.firstElementChild.title=text;
    caption.firstElementChild.setAttribute('aria-label','Image credit: '+text);
   }
  }
  creditLink(credit,source);
  img.onerror=()=>{
   if(pic.fallback&&img.getAttribute('src')!==pic.fallback.url){
    img.alt=pic.fallback.alt;img.src=pic.fallback.url;creditLink(pic.fallback.credit,pic.fallback.source);
   }else{
    // Keep the photo's existing frame; an unavailable image should not shove the recipe or its controls.
    figure.classList.add('import-photo-unavailable');img.style.visibility='hidden';
    caption.textContent='Photo unavailable';
   }
  };
 }
 async function discover(r){
  const unique=[...new Set(r.ingredients.map(x=>x.text))].slice(0,24);
  for(let i=0;i<unique.length;i+=3){
   if(session.recipe!==r)return;
   const chunk=unique.slice(i,i+3);
   let photos=[];
   try{
    const res=await fetch('/api/ingredient-photos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ingredients:chunk.map(x=>x.slice(0,125))})});
    if(res.ok)photos=(await res.json()).photos??[];
   }catch{}
   if(session.recipe!==r)return;
   for(const [j,t] of chunk.entries())session.photos.set(t,photos[j]??null);
   for(const row of root.querySelectorAll('[data-photo-name]'))fillPhoto(row,row.dataset.photoName);
  }
 }
 function showRecipe(r){
  const stepNow=r.steps[session.index],videoNow=r.media.find(m=>youtubeId(m.url)),clipNow=importedStepClip(stepNow,videoNow);
  const previous=root.querySelector(':scope > .active-import-step:not(.import-finish)');
  const priorPhase=root.dataset.cookPhase;
  const phase=session.done?'finish':session.started?'cook':session.prepping?'prep':'preview';
  root.dataset.cookPhase=phase;
  const phaseChanged=priorPhase!==phase;
  const stableCook=previous&&phase==='cook';
  const heldHeader=stableCook&&root.querySelector(':scope > header.import-cook-header');
  const heldList=stableCook&&root.querySelector(':scope > .import-source-details');
  const focused=document.activeElement;
  const replacingFocused=Boolean(previous?.contains(focused));
  const focusedKey=replacingFocused?focused.dataset.cookFocus:null;
  const restoreStepFocus=section=>{
   if(!stepChanged||!replacingFocused||document.activeElement!==document.body)return;
   if(focused.isConnected&&section.contains(focused)){focusForCook(focused,{reveal:false});return;}
   const next=focusedKey&&section.querySelector('[data-cook-focus="'+focusedKey+'"]:not(:disabled)');
   focusForCook(next||section.querySelector('#import-step-title'),{reveal:false});
  };
  const stepChanged=previous&&previous.dataset.stepIndex!==String(session.index);
  const keep=Boolean(previous&&session.started&&!session.done&&session.followVideo&&clipNow?.kind==='publisher'&&activeVideo?.ready&&activeVideo.id===youtubeId(videoNow?.url));
  if(!keep){stopStep?.();activeVideo=null;}
  restoreVoice();if(talk&&root.contains(talk))root.after(talk);
  for(const node of [...root.children])if(node!==heldHeader&&node!==heldList&&(!keep||node!==previous))node.remove();
  playStep=null;stopStep=null;pauseStep=null;sourceAdvice=null;
  const header=heldHeader||add(root,'header');if(!heldHeader){header.className=session.started?'import-cook-header':session.prepping?'import-prep-header':'recipe-preview-header';
  dishPhoto(header,r);
  const copy=add(header,'div');copy.className='import-dish-copy';
  if(!session.started){
   add(copy,'p',session.prepping?'PREP':'READY TO COOK').className='eyebrow';
   const title=add(copy,'h2',session.prepping?'Check your ingredients':r.title);title.id='import-recipe-title';title.tabIndex=-1;
   if(session.prepping)add(copy,'p',r.title).className='prep-intro';
  }else{
   add(copy,'p',session.done?'COOK COMPLETE':'The dish you’re making').className='eyebrow';
   add(copy,'p',r.title).className='import-cook-label';
  }
  const sourceRow=add(copy,'details');sourceRow.className='import-source-links';
  add(sourceRow,'summary','Recipe sources');
  link(sourceRow,'View original recipe',r.sourceUrl);if(r.videoEntry&&r.videoEntry!==r.sourceUrl)link(sourceRow,'Watch creator’s video',r.videoEntry);
  }
  if(phaseChanged&&phase!=='finish')header.dataset.stirArrive='';
  if(session.done){
   const finish=add(root,'section');finish.className='active-import-step import-finish';finish.dataset.stirArrive='';
   const title=add(finish,'h3','Cook complete');title.id='import-finish-title';title.tabIndex=-1;
   add(finish,'p','You worked through '+r.steps.length+' steps for '+r.title+'. Your microphone is off.');
   const actions=add(finish,'div');actions.className='actions';
   button(actions,'Cook another recipe',resetRecipe).className='primary';
   link(actions,'Return to original recipe',r.sourceUrl);
   return;
  }
  if(!session.started&&!session.prepping){
   add(header.querySelector('.import-dish-copy'),'p',r.ingredients.length+' ingredients · '+r.steps.length+' steps').className='fine';
   const advance=add(header.querySelector('.import-dish-copy'),'div');advance.className='preview-actions actions';
   const begin=button(advance,'Start guided cook',()=>{
    session.prepping=true;showRecipe(r);onStarted?.();
    focusForCook($('import-recipe-title'));
   });begin.className='primary';begin.id='start-import-cook';
   const exit=button(advance,'Use another link',()=>{
    resetRecipe();
   });exit.className='link';
  }
  const inPrep=session.prepping&&!session.started;
  const list=heldList||add(root,inPrep?'section':'details');if(!heldList){list.className=inPrep?'import-ingredient-checklist':'import-source-details';
  if(!inPrep)add(list,'summary','Ingredients · '+r.ingredients.length);
  const ul=add(list,'ul');
  for(const [i,{text}] of r.ingredients.entries()){
   const row=add(ul,'li');row.className='import-ingredient-row';
   if(inPrep){
    const label=add(row,'label');const check=add(label,'input');check.type='checkbox';check.checked=session.checked.has(i);
    check.onchange=()=>{if(check.checked)session.checked.add(i);else session.checked.delete(i);};
    add(label,'span',text);
   }else add(row,'span',text);
   const photo=add(row,'figure');
   if(i<24){photo.dataset.photoName=text;fillPhoto(photo,text);}
   else photo.hidden=true;
  }

  }
  const media=r.media.find(m=>youtubeId(m.url)), step=r.steps[session.index];
  if(session.started)onStep?.(step.title??'Step '+(session.index+1));
  if(!session.prepping&&!session.started&&r.videoEntry&&media?.chapters?.length){
   const list=add(root,'details');add(list,'summary','Publisher chapters');
   for(const c of media.chapters){const entry=add(list,'div');add(entry,'p',c.title);preview(entry,youtubeId(media.url),c.title,c.startSeconds,c.endSeconds);}
  }
  if(inPrep){
   const advance=add(root,'div');advance.className='import-prep-actions actions';
   const begin=button(advance,'Start cooking',()=>{
    session.prepping=false;session.started=true;saveSnapshot();showRecipe(r);onStarted?.();focusForCook($('import-step-title'));
   });begin.className='primary';begin.id='begin-import-cook';
   const back=button(advance,'Back to preview',()=>{session.prepping=false;showRecipe(r);onStarted?.();focusForCook($('import-recipe-title'));});back.className='link';
   status.textContent='';return;
  }
  if(!session.started){
   status.textContent=r.sourceKind==='gemini-video-draft'?'You reviewed this video-analysis draft.':'';
   return;
  }
  const section=add(root,'section');section.className='active-import-step';if(phaseChanged)section.dataset.stirArrive='';section.dataset.stepIndex=String(session.index);
  add(section,'p','STEP '+(session.index+1)+' OF '+r.steps.length).className='eyebrow';
  const stepTitle=add(section,'h3',step.title??'Step '+(session.index+1));stepTitle.id='import-step-title';stepTitle.tabIndex=-1;
  if(stepChanged)stepTitle.setAttribute('data-step-arrives','');
  const body=add(section,'div');body.className='guided-step-grid';
  const sourceVisual=add(body,'aside');sourceVisual.className='active-step-visual';
  const quickVoice=add(body,'div');quickVoice.className='cook-voice-quick';
  if(voicePrimary&&voiceState)quickVoice.append(voicePrimary,voiceState);
  add(quickVoice,'p','Ask a cooking question or say “next step”.').className='fine';
  const instruction=add(body,'div');instruction.className='import-step-instruction';
  const clockFeedback=add(instruction,'p');clockFeedback.id='import-cook-feedback';clockFeedback.className='sr-only';clockFeedback.setAttribute('role','status');
  const words=step.text.match(/^.{1,110}?(?:[.!?](?=\s|$)|$)/u)?.[0];
  if(words&&words!==step.text){
   add(instruction,'p',words).className='import-step-lead';
   const full=add(instruction,'details');add(full,'summary','Full instruction');add(full,'p',step.text);
  }else add(instruction,'p',step.text).className='import-step-lead';
  if(talk)instruction.append(talk);
  const remaining=projection();
  const timerSlot=add(instruction,'div');timerSlot.className='import-timer-slot';
  const ended=session.timerEnded;
  const endedLine=ended?(ended.dry?'00:00 · Dry run complete':'00:00 · Check food against recipe'):null;
  const clock=add(timerSlot,'p',remaining?(session.timer.dry?'Dry run · ':'')+remaining.display:endedLine??'No timer running.');
  clock.id='import-timer';clock.className='countdown-display';clock.hidden=!remaining&&!ended;clock.tabIndex=-1;clock.setAttribute('role','timer');
  if(remaining)clock.setAttribute('aria-label',remaining.spoken);
  else if(ended)clock.setAttribute('aria-label',ended.dry?'Dry run timer finished.':'Recipe timer ended. Check food against the original instruction.');
  const controls=add(instruction,'div');controls.className='actions import-persistent-controls';controls.setAttribute('aria-label','Cooking steps');
  const old=button(controls,'Back',()=>move('previous'));old.disabled=!session.index;old.dataset.cookFocus='back';
  button(controls,'Repeat',()=>say(command('repeat'))).dataset.cookFocus='repeat';
  const advance= session.index<r.steps.length-1?button(controls,'Next step',()=>move('next')):button(controls,'Finish cook',()=>{if(session.timer){finishNotice.hidden=false;focusForCook(finishNotice.querySelector('button'));}else finishCook();});
  advance.className='primary';advance.dataset.cookFocus='advance';
  const finishNotice=add(instruction,'div');finishNotice.className='actions import-finish-notice';finishNotice.hidden=true;
  add(finishNotice,'p','Your timer is still running.');
  button(finishNotice,'Finish and stop timer',finishCook);
  button(finishNotice,'Keep cooking',()=>{finishNotice.hidden=true;focusForCook(controls.querySelector('button:last-child'),{reveal:false});});
  if(step.seconds){
   const timerRow=add(instruction,'div');timerRow.className='import-timer-row';
   add(timerRow,'p',step.timerCue??'Ready to start timing?').className='fine';
   const human=step.seconds%60===0?step.seconds/60+' min':step.seconds+' sec';
   button(timerRow,'Start '+human+' timer',()=>say(command('start timer'))).className='import-start-timer';
  }
  if(step.sourceInspection){
   const review=step.sourceInspection;
   const details=add(instruction,'details');details.className='import-step-options';
   add(details,'summary','What to look for');
   add(details,'p',review.written.text);
   link(details,'Publisher’s written recipe',review.written.sourceUrl);
   link(details,'Publisher video chapter','https://www.youtube.com/watch?v='+review.clip.videoId+'&t='+review.clip.startSeconds+'s');
   add(details,'p',review.limitation??'Chapter marks the technique; footage was not independently checked.').className='fine';
   if(review.conflict)add(details,'p',review.conflict);
   if(review.stir){add(details,'p','Stir guidance: '+review.stir.text);if(review.stir.sourceUrl)link(details,'Egg safety guidance',review.stir.sourceUrl);}
  }
  if(step.tip){const tip=add(instruction,'aside');tip.className='import-kitchen-tip';add(tip,'strong','Kitchen tip');add(tip,'p',step.tip);}
  const options=add(instruction,'details');options.className='import-step-options';add(options,'summary','Timing options');
  const dryLabel=add(options,'label');dryLabel.className='fine';
  const dry=add(dryLabel,'input');dry.type='checkbox';dry.checked=session.dry;dry.disabled=!!session.timer;dry.id='import-dry';
  dryLabel.append(' Dry run: simulated timings');dry.onchange=()=>{session.dry=dry.checked;saveSnapshot();};
  if(keep){
   previous.dataset.stepIndex=String(session.index);
   const oldBody=previous.querySelector('.guided-step-grid'),oldAside=oldBody.querySelector('.active-step-visual');
   oldBody.querySelector('.cook-voice-quick').replaceWith(quickVoice);
   oldBody.querySelector('.import-step-instruction').replaceWith(instruction);
   previous.firstElementChild.replaceWith(section.firstElementChild);
   previous.querySelector('#import-step-title').replaceWith(stepTitle);
   section.remove();root.prepend(header);
   sourceAdvice=oldAside.querySelector('[data-source-advice]');if(sourceAdvice)sourceAdvice.hidden=true;
   const original=oldAside.querySelector('[data-chapter-link]');
   if(original)original.href='https://www.youtube.com/watch?v='+activeVideo.id+'&t='+clipNow.startSeconds+'s';
   playStep=activeVideo.play;stopStep=activeVideo.stop;pauseStep=activeVideo.pauseForAdvice;activeVideo.switchClip(clipNow);
   if(previous.nextElementSibling!==list)root.append(list);
   restoreStepFocus(previous);
   status.textContent='';return;
  }
  add(sourceVisual,'h4',media?'Watch the technique':'Source reference');
  sourceAdvice=add(sourceVisual,'p');sourceAdvice.hidden=true;sourceAdvice.dataset.sourceAdvice='true';sourceAdvice.setAttribute('role','status');
  if(media){
   const id=youtubeId(media.url),clip=importedStepClip(step,media);
   let player;
   if(clip){
    player=preview(sourceVisual,id,clip.title,clip.startSeconds,clip.endSeconds,clip.kind==='publisher'?'Play step chapter':'Play suggested step clip',true);
    add(sourceVisual,'p',clip.kind==='publisher'?'Publisher chapter':'Suggested clip · check against the source').className='fine';
   }else{
    player=preview(sourceVisual,id,media.title??'Original recipe video',null,null,'Play full original video',true);
    add(sourceVisual,'p','Full source video · no verified chapter for this step').className='fine';
   }
   playStep=player?.play??null;stopStep=player?.stop??null;pauseStep=player?.pauseForAdvice??null;
   if(clip?.kind==='publisher'){
    activeVideo=player;if(session.followVideo)playStep?.();
    link(sourceVisual,'Open this chapter on YouTube','https://www.youtube.com/watch?v='+id+'&t='+clip.startSeconds+'s');
    sourceVisual.lastElementChild.dataset.chapterLink='true';
   }else link(sourceVisual,'Open original video',media.url);
  }else{
   dishPhoto(sourceVisual,r);
   add(sourceVisual,'p','No source footage for this step.');
   link(sourceVisual,'Open publisher’s instructions',r.sourceUrl);
  }
  if(section.nextElementSibling!==list)root.append(list);
  restoreStepFocus(section);
  status.textContent='';
 }
 function resetRecipe(){
  ++serial;clearSnapshot();stopStep?.();restoreVoice();if(talk&&root.contains(talk))root.after(talk);
  Object.assign(session,{recipe:null,index:0,timer:null,timerEnded:null,started:false,prepping:false,done:false,followVideo:false,voiceVideoOpened:false,videoHiddenByUser:false,timerOffer:null});session.checked.clear();session.photos.clear();session.heardTips.clear();
  root.replaceChildren();delete root.dataset.cookPhase;activeVideo=null;root.hidden=true;status.hidden=true;onClear?.();focusForCook($('import-url'));
 }
 function finishCook(){
  clearSnapshot();session.timer=null;session.timerEnded=null;session.timerOffer=null;onTimer?.(null,false);session.done=true;session.followVideo=false;showRecipe(session.recipe);onEnded?.();focusForCook($('import-finish-title'));
 }
 function move(direction){const before=session.index;say(command(direction));if(before!==session.index&&document.activeElement===document.body)focusForCook($('import-step-title'),{reveal:false});}
 function say(text){if(text){const feedback=$('import-cook-feedback');if(session.started&&feedback)feedback.textContent=text;else status.textContent=text;speak?.(text);}}
 function command(raw,{locale}={}){
  if(!session.recipe||!session.started||session.done)return null;
  const utterance=String(raw).trim(),t=utterance.toLowerCase().replace(/[.!?]+$/,''),r=session.recipe;
  const navigation=cookNavigation(utterance);
  const confirm=!utterance.endsWith('?')&&/^(?:confirm timer|yes|yeah|yep|ready|i(?:’|'| a)m ready|go ahead|yes[, ]+(?:i(?:’|'| a)m ready|go ahead)|हाँ|हां|तैयार|ಹೌದು|ಸಿದ್ಧ)$/iu.test(t);
  if(confirm&&!pendingTimer())return null;
  if(pendingTimer()&&/^(?:no|not yet|wait|hold off|no thanks|नहीं|ಇಲ್ಲ)$/iu.test(t)){session.timerOffer=null;return 'Okay, I’ll leave the timer off for now.';}
  if(navigation==='next'){if(session.index<r.steps.length-1){session.timerOffer=null;session.index++;saveSnapshot();showRecipe(r);}else return 'This is the last step. Select Finish cook when you are done.';}
  else if(navigation==='previous step'){if(session.index>0){session.timerOffer=null;session.index--;saveSnapshot();showRecipe(r);}else return 'This is the first step.';}
  else if(/\b(?:time|minutes|seconds|long).*(?:left|remaining)\b|^time left$/.test(t)){return projection()?.spoken??(session.timerEnded?'The last timer ended.':'No timer is running.');}
  else if(confirm||/^(timer|start (?:the )?timer|set (?:the )?timer)$/.test(t)){
   if(session.timer)return 'A timer is already running; it has not been restarted.';
   const seconds=r.steps[session.index].seconds;
   if(!seconds)return 'There is no suggested timer for this step.';
   const deadline=createCountdownDeadline(seconds,{dry:session.dry});if(deadline===null)return 'This timer is unavailable.';
   session.timerOffer=null;session.timerEnded=null;session.timer={deadline,dry:session.dry,locale,step:session.index+1};saveSnapshot();if($('import-dry'))$('import-dry').disabled=true;
   tick();return (session.dry?'Dry run timer: ':'Recipe timer started. ')+(projection()?.spoken??'');
  }else if(/\b(?:ingredients|how much)\b/.test(t))return 'Source ingredients: '+r.ingredients.slice(0,12).map(x=>x.text).join('; ')+'.';
  else if(/^(?:tip|kitchen tip)$/.test(t))return r.steps[session.index].tip??'There is no prepared tip for this step.';
  else if(/^(?:stop|close|hide) (?:the )?(?:step )?(?:video|clip)$/.test(t)){session.followVideo=false;session.videoHiddenByUser=true;stopStep?.();return 'Video closed. Your cooking step and timer are unchanged.';}
  else if(/\b(?:clip|show me|video|watch)\b/.test(t)){
   if(playStep){playStep();return 'The source video is beside this step. If it does not start, use its Play control.';}
   return 'There is no playable source video for this step.';
  }
  else if(navigation!=='repeat')return null;
  const step=r.steps[session.index];const parts=[step.title,step.text];
  if(step.tip&&!session.heardTips.has(session.index)){session.heardTips.add(session.index);parts.push('Kitchen tip: '+step.tip);}
  if(step.seconds&&!session.timer){
   session.timerOffer={step:session.index,until:Date.now()+90000};
   parts.push((step.timerCue??'Ready to start timing?')+' I can start the '+timerDuration(step.seconds)+' timer when you’re ready.');
  }
  return parts.filter(Boolean).join(' ');
 }
 function enter(recipe){
  recipe=inspectImportedRecipe(recipe);clearSnapshot();session.timer=null;session.timerEnded=null;
  session.recipe=recipe;session.index=0;session.started=false;session.prepping=false;session.done=false;session.followVideo=false;session.voiceVideoOpened=false;session.videoHiddenByUser=false;session.timerOffer=null;session.heardTips.clear();session.checked.clear();session.dry=false;session.photos.clear();onTimer?.(null,false);
  root.hidden=false;showRecipe(recipe);onImported?.();discover(recipe);focusForCook($('import-recipe-title'));
 }
 function offerAnalysis(video,requestSerial){
  if(!analysisEnabled||!video.durationSeconds||video.durationSeconds<30||video.durationSeconds>900)return;
  const option=add(root,'section');
  add(option,'p','Optional: send this public video URL to Google for analysis. Use only a confirmed Free project. Check the draft against the video before cooking.');
  const b=button(option,'Analyze video with Gemini',async()=>{
   b.disabled=true;status.textContent='Analyzing the public video with Gemini…';
   try{
    const res=await fetch('/api/video-analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({videoId:video.videoId,confirmed:true})});
    const data=await res.json();if(serial!==requestSerial)return;
    if(!res.ok)throw Error(data.error??'Video analysis did not complete.');
    const draft=data.recipe;
    root.replaceChildren();
    add(root,'h3','Review video-analysis draft');
    add(root,'p','Gemini can misread a quantity or timestamp. Check the original first; Stir won’t start a cook until you confirm.');
    link(root,'Check the original video',video.sourceUrl);
    const ingredients=add(root,'ul');for(const item of draft.ingredients)add(ingredients,'li',item.text);
    const steps=add(root,'ol');for(const item of draft.steps)add(steps,'li',item.text);
    button(root,'I checked the draft · open guided cook',()=>enter(draft));
    status.textContent='Draft ready for review. No cooking or timer started.';
   }catch(e){if(serial===requestSerial){status.textContent=e.message;b.disabled=false;}}
  });
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(pendingSavedCook){status.hidden=false;status.textContent='Resume or discard the saved cook before opening a new one.';return;}
  const current=++serial,btn=$('import-submit');btn.disabled=true;
  status.hidden=false;status.textContent='Reading the public source…';
  try{
   const res=await fetch('/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:$('import-url').value})});
   const data=await res.json();if(serial!==current)return;
   if(!res.ok)throw Error(data.error??'This source could not be read.');
   if(data.kind==='recipe'){
    if(session.timer){status.textContent='Finish the current recipe timer before replacing this recipe.';return;}
    enter(data.recipe);
   }else{
    if(session.recipe){status.textContent='Kept the current recipe. This video does not provide a verifiable ingredient list and guided steps.';return;}
    root.replaceChildren();add(root,'h3',data.title);link(root,'Open original video',data.sourceUrl);preview(root,data.videoId,data.title);
    if(data.chapters?.length){
     const chapters=add(root,'details');add(chapters,'summary','Publisher chapters');
     for(const c of data.chapters){const entry=add(chapters,'div');add(entry,'p',c.title);preview(entry,data.videoId,c.title,c.startSeconds,c.endSeconds);}
    }
    offerAnalysis(data,current);
    status.textContent='Video preview only. Stir couldn’t verify ingredients and steps for this video. If the creator has a written recipe, paste its link instead.';
   }
   root.hidden=false;
  }catch(e){if(serial===current)status.textContent=e.message;}
  finally{if(serial===current)btn.disabled=false;}
 };
 return {get active(){return !!session.recipe;},get started(){return session.started&&!session.done;},get prepping(){return session.prepping;},get hasPendingTimer(){return pendingTimer();},command,restoreCook,
 startVideoForVoice(){
  if(!session.started||session.done||session.voiceVideoOpened)return;
  session.voiceVideoOpened=true;
  if(session.videoHiddenByUser)return;
  session.followVideo=true;
  if(activeVideo&&!activeVideo.opened)activeVideo.play();
 },
 showBeyondSource(){if(sourceAdvice){sourceAdvice.hidden=false;sourceAdvice.textContent='Stir suggestion · not from the video. The cook remains on this step.';}pauseStep?.();},
 context(){const r=session.recipe;if(!r)return null;const step=r.steps[session.index];return {source:r.sourceKind,step:session.index+1,title:step.title,instruction:step.text,ingredients:r.ingredients.slice(0,24).map(x=>x.text),activeTimer:session.timer?{step:session.timer.step,secondsRemaining:Math.max(0,Math.ceil((session.timer.deadline-Date.now())/1000)),dry:session.timer.dry}:null};},
 setAnalysisEnabled:v=>{analysisEnabled=v===true;}};
}
