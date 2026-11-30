// Associate publisher chapters by exact title or a single shared action + ingredient.
// Candidate timestamps derived by an analysis model remain visibly unverified.
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[.!?]+$/u,'').replace(/\s+/g,' ').trim();
const ACTIONS=[
 ['add',/\b(?:add|adding|crack|cracking|pour|pouring|place|placing)\b/u],
 ['saute',/\b(?:saut[eé](?:e?ing)?|fry(?:ing)?|pan-fry(?:ing)?)\b/u],
 ['brown',/\b(?:brown(?:ing)?)\b/u],
 ['cook',/\b(?:cook(?:ing)?)\b/u],
 ['simmer',/\b(?:simmer(?:ing)?)\b/u],
 ['prep',/\b(?:prep(?:ping)?|chop(?:ping)?|dice|dicing|slice|slicing)\b/u],
 ['cover',/\b(?:cover(?:ing)?|lid)\b/u]
];
const OBJECTS=['onion','egg','oil','garlic','sausage','rice','potato','pepper','tomato','ginger','chicken','tofu','noodle','water','butter','dough','carrot','paneer','cumin'];
const actionKey=s=>ACTIONS.filter(([,re])=>re.test(s.normalize('NFKD').replace(/\p{M}/gu,''))).map(([x])=>x);
const actionEquivalent=(a,b)=>a===b||a==='brown'&&b==='cook';
function sharedPublisherAction(step,chapter){
 const h=normalize(String(step.title??step.text??'').split(':')[0]),c=normalize(chapter.title);
 if(!h||h.length>130)return false;
 const actions=actionKey(h), candidates=actionKey(c);
 if(!actions.length||!actions.every(a=>candidates.some(b=>actionEquivalent(a,b))))return false;
 const has=(s,o)=>new RegExp('\\b'+o+'(?:es|s)?\\b','u').test(s);
 const objects=OBJECTS.filter(o=>has(h,o));
 return objects.length>0&&objects.every(o=>has(c,o));
}
export function selectStepClip(step,media){
 if(!step||!media)return null;
 const valid=c=>c&&Number.isInteger(c.startSeconds)&&Number.isInteger(c.endSeconds)&&c.startSeconds>=0&&c.endSeconds>c.startSeconds;
 const names=new Set([step.chapter,step.title,step.text].map(normalize).filter(x=>x.length>=8&&!/^step \d+$/.test(x)));
 const matches=(media.chapters??[]).filter(c=>valid(c)&&names.has(normalize(c.title)));
 if(matches.length===1)return {kind:'publisher',...matches[0]};
 if(!matches.length){
  const actionMatches=(media.chapters??[]).filter(c=>valid(c)&&sharedPublisherAction(step,c));
  if(actionMatches.length===1)return {kind:'publisher',match:'shared-action',...actionMatches[0]};
 }
 if(valid(step.candidateClip))return {kind:'candidate',...step.candidateClip};
 return null;
}
export function stepVideoURL(id,clip=null,origin=null){
 if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
 const params=new URLSearchParams({autoplay:'1',mute:'1',playsinline:'1',enablejsapi:'1'});
 if(origin&&/^https?:\/\/[^/]+$/.test(origin))params.set('origin',origin);
 if(clip&&Number.isInteger(clip.startSeconds)&&Number.isInteger(clip.endSeconds)&&clip.startSeconds>=0&&clip.endSeconds>clip.startSeconds){
  params.set('start',clip.startSeconds);params.set('end',clip.endSeconds);
 }
 return 'https://www.youtube-nocookie.com/embed/'+id+'?'+params;
}

export function isBeyondSourceQuestion(input){
 const q=String(input??'').toLowerCase();
 return /\b(?:substitut\w*|alternative\w*|instead(?: of)?|swap|more spicy|spicier|milder|add more|less spicy|skip (?:the|this)|don't have|do not have)\b|की जगह|और तीखा|ಬದಲಿಗೆ/u.test(q);
}
let youtubeApi;
function loadYoutubeAPI(){
 if(globalThis.YT?.Player)return Promise.resolve(globalThis.YT);
 if(youtubeApi)return youtubeApi;
 youtubeApi=new Promise(resolve=>{
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';
  const timer=setTimeout(()=>resolve(null),8000);
  globalThis.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(globalThis.YT?.Player?globalThis.YT:null);};
  script.onerror=()=>{clearTimeout(timer);resolve(null);};document.head.append(script);
 });
 return youtubeApi;
}
// Pausing never destroys, remounts, seeks, or changes the cooking state.
export function connectStepPlayer(frame,load=loadYoutubeAPI,{videoId,clip,onBlocked}={}){
 let player=null,ready=false,desired=null,closed=false,range=clip??null,pending=Boolean(clip),watch=null;
 const clear=()=>{if(watch!==null)clearInterval(watch);watch=null;};
 function guard(){
  if(watch!==null||!range)return;
  watch=setInterval(()=>{
   if(closed||!frame.isConnected){clear();return;}
   try{
    const current=player?.getCurrentTime?.();
    if(player?.getPlayerState?.()===1&&Number.isFinite(current)&&current>=range.endSeconds){player.pauseVideo();clear();}
   }catch{}
  },200);
 }
 function apply(){
  if(!ready||closed)return;
  try{
   if(desired==='paused'){player?.pauseVideo();clear();return;}
   if(pending&&range&&videoId&&typeof player?.loadVideoById==='function'){
    pending=false;player.mute?.();
    player.loadVideoById({videoId,startSeconds:range.startSeconds,endSeconds:range.endSeconds});
    guard();return;
   }
   if(desired==='playing'){player?.playVideo();guard();}
  }catch{onBlocked?.();}
 }
 load().then(YT=>{
  if(closed||!frame.isConnected)return;
  if(!YT?.Player){onBlocked?.();return;}
  try{player=new YT.Player(frame,{events:{
   onReady(event){player=event.target;ready=true;apply();},
   onAutoplayBlocked(){onBlocked?.();},
   onError(){onBlocked?.();},
   onStateChange(event){if(event.data===1)guard();else if(event.data===0)clear();},
  }});}catch{onBlocked?.();}
 }).catch(()=>{if(!closed)onBlocked?.();});
 return {
  get ready(){return ready&&!closed;},
  clip(next){range=next;pending=true;desired='playing';clear();apply();},
  pause(){desired='paused';apply();},
  resume(){desired='playing';apply();},
  destroy(){closed=true;clear();try{player?.destroy();}catch{}},
 };
}
