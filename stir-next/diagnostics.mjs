// Shared allowlist. Text fields require transcript sharing.
export const codes=new Set(('OPEN ACTION_APPLIED ACTION_MISSED ACTION_REVIEW ACTION_CLARIFY ACTION_UNCHANGED FINAL_RECOVERED GENERATION_END TURN_END AUDIO_DRAINED AUDIO_CLEARED RENEW_REQUEST RENEW_WAIT RENEW_PAUSE SWAP_CONFIRMED STEP_CONFIRMED RENEW_FAILED RENEWED PROVIDER_IDLE PROVIDER_409 PROVIDER_499 IDLE_CLOSE OUTPUT_MEDIA OUTPUT_FALLBACK CHIME_QUEUED REPLY_SIGNAL MIC_STREAMING LIVE_TOOL LIVE_UNCONFIRMED CLIP_STAGE ACK DEFAULT_ON OFFER SELECTED RECOVERING RECOVERED FINAL_ALT PARTIAL_END RESPONSE_ERROR HIDE SHOW ONLINE OFFLINE SHARE_ON SHARE_OFF TAP_MIC MUTE END START_REQUEST RECOGNIZER_READY CAPTURE_START CAPTURE_END SOUND_START SOUND_END SPEECH_START SPEECH_END PARTIAL FINAL NO_MATCH RECOGNIZER_END MIC_DENIED MIC_UNAVAILABLE MIC_NETWORK MIC_SILENCE MIC_ABORTED MIC_LANGUAGE MIC_ERROR MIC_RESTART_LIMIT MIC_UNSUPPORTED ECHO_FILTERED IGNORED TYPED TOUCH INPUT ROUTE_LOCAL ROUTE_GEMINI GEMINI_READY GEMINI_BUSY GEMINI_COOLDOWN GEMINI_EMPTY GEMINI_TIMEOUT GEMINI_DISCONNECTED GEMINI_CONNECT_FAILED GEMINI_REQUEST_FAILED GEMINI_PROTOCOL GEMINI_RESPONSE GEMINI_EXPIRED GEMINI_CANCELLED CLIP_FAILED AUDIO_QUEUED DEVICE_STARTED DEVICE_ENDED DEVICE_FAILED AUDIO_ENDED AUDIO_INTERRUPTED AUDIO_SUSPENDED TEXT_ONLY STORAGE_FAILED IMPORT_FAILED JS_ERROR ASYNC_ERROR NAVIGATION TIMER_EXPIRED CLARIFY UNMATCHED').split(' '));
export const tags=new Set('none capacity tool_only empty_turn turn_limit partial_reply no_reply direct fetch provider parse missing decode cache type mic options session minus plus missing done set add watch silence custom help end typed choices guac sample resume timer next back repeat ingredients start other question local cloud cached device browser hybrid home cook prep finish permission granted denied prompt unknown'.split(' '));
export function diagnostics(snapshot,notify){
 const session=crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),start=performance.now();
 let seq=0,turn=0,sharing=false,busy=false,timeout,retry=0,pending=[],last='',lost=false;
 function report(status){notify(session,status,last,lost)}
 function schedule(ms){clearTimeout(timeout);timeout=setTimeout(()=>flush(),ms)}
 async function flush(hiding=false){
  if(!pending.length||busy&&!hiding)return;
  const rows=pending.slice(0,8);
  const body=JSON.stringify({session,clientBuild:32,rows});
  if(hiding&&navigator.sendBeacon?.('/api/diagnostics',new Blob([body],{type:'application/json'})))return;
  if(busy)return;
  busy=true;
  try{
   const res=await fetch('/api/diagnostics',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true,signal:AbortSignal.timeout(8000)});
   if(!res.ok||res.status!==204)throw Error();
   pending=pending.filter(r=>r.seq>rows.at(-1).seq);retry=0;report(pending.length?'Syncing':'Saved')
  }catch{retry=Math.min(30000,retry?retry*2:1500);report('Sync pending')}
  finally{busy=false;if(pending.length)schedule(retry||100)}
 }
 function emit(event,detail='none',latency=null,words=''){
  if(!codes.has(event))return;
  if(/FAILED|ERROR|DENIED|BUSY|TIMEOUT|UNAVAILABLE|TEXT_ONLY|UNMATCHED|NO_MATCH|DISCONNECTED|LIMIT|UNSUPPORTED|NETWORK|PROTOCOL|EMPTY/.test(event))last=event;
  if(['FINAL','TYPED','TOUCH'].includes(event))turn++;
  const row={...snapshot(),seq:++seq,elapsed:Math.round(performance.now()-start),turn,event,detail:tags.has(detail)?detail:'other',latency};
  if(sharing&&words&&['FINAL','TYPED','IGNORED','ECHO_FILTERED','PARTIAL_END','FINAL_ALT','RESPONSE_ERROR','ROUTE_LOCAL','GEMINI_RESPONSE'].includes(event)){row.sharing=true;row.text=String(words).slice(0,1000)}
  if(pending.length>=300){pending.shift();lost=true}
  pending.push(row);if(pending.length===1)report('Syncing');if(!busy&&(pending.length===1||pending.length===8))schedule(pending.length===1?350:5);
 }
 window.addEventListener('error',()=>emit('JS_ERROR'));
 window.addEventListener('unhandledrejection',()=>emit('ASYNC_ERROR'));
 window.addEventListener('offline',()=>emit('OFFLINE'));
 window.addEventListener('online',()=>{emit('ONLINE');flush()});
 document.addEventListener('visibilitychange',()=>{emit(document.hidden?'HIDE':'SHOW');flush(document.hidden)});
 window.addEventListener('pagehide',()=>flush(true));
 report('Syncing');emit('OPEN');
 return {emit,session,headers:()=>({'X-Stir-Client':'32','X-Stir-Session':session,'X-Stir-Turn':String(turn)}),get shared(){return sharing},share(on,auto=false){sharing=!!on;emit(auto?'DEFAULT_ON':on?'SHARE_ON':'SHARE_OFF')}};
}
