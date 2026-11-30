import {estimate,usageSample} from './usage.mjs';
export const liveModels=['gemini-3.8-live','gemini-3.8-live-extended-thinking','gemini-3.1-flash-live-preview'];
export const thinkingLabel=model=>model==='gemini-3.8-live-extended-thinking'
 ?'Extended Thinking model; no override sent' : 'Provider default; no thinking override sent';
const ms=x=>Number.isFinite(x)&&x>=0?Math.round(x):null;
const routes=['browser speech','typed → local','local UI','local alert','Gemini Live','local setup fallback','local prepared narration','Gemini connection'];
function clean(value){
 return typeof value==='string'?value.replace(/\b(?:AIza[\w-]{20,}|sk-[\w-]{18,})\b/g,'[redacted]')
 .replace(/((?:access_token|api[_ -]?key|authorization|bearer)\s*[=:]?\s+|(?:access_token|api_key)=)\S+/gi,'$1[redacted]').slice(0,8192):null;
}
export function createTrace(onChange=()=>{}, clock=()=>performance.now(), date=()=>new Date().toISOString()){
 let enabled=false, rows=[], dropped=0, generation=0;
 const limit=500;
 function record(data={},start=clock(),at=date()){
  if(!enabled||!routes.includes(data.route))return;
  if(rows.length===limit){rows.shift();dropped++;}
  const model=liveModels.includes(data.model)?data.model:null;
  rows.push({at,route:data.route,model,profile:['free','paid'].includes(data.profile)?data.profile:null,
   thinking:model?thinkingLabel(model):null,input:clean(data.input),reply:clean(data.reply),purpose:clean(data.purpose),
   media:clean(data.media),status:clean(data.status)??'complete',fallback:clean(data.fallback),
   observedLatencyMs:Math.max(0,Math.round(clock()-start)),firstReplyMs:ms(data.timing?.firstReplyMs),firstAudioScheduledMs:ms(data.timing?.firstAudioScheduledMs),turnCompleteMs:ms(data.timing?.turnCompleteMs),timingBasis:clean(data.timing?.timingBasis),code:Number.isInteger(data.code)?data.code:null,
   rateLimited:data.code===429||data.code===1013||data.status==='provider go-away',
   providerUsage:data.usage?usageSample(data.usage):null,
   paidEquivalentUsd:data.usage?estimate(usageSample(data.usage),model):null});
  onChange();
 }
 return {get enabled(){return enabled;},get generation(){return generation;},setEnabled(value){enabled=Boolean(value);generation++;onChange();},
 clear(){rows=[];dropped=0;generation++;onChange();},record,rows:()=>rows.slice(),report:()=>({schema:2,retention:'Last 500 recorded entries in this tab until refresh, close or Clear. Exports stay wherever you save them.',usageNote:'Live usage is a provider snapshot received within the turn, not guaranteed to be per-turn or additive. Null means not available. Paid equivalents are not actual charges.',latencyNote:'firstReplyMs is elapsed to first reply text/audio, not a tool call. Gemini typed starts at WebSocket send; Gemini mic starts at the last locally detected speech frame sent (approximate). Local/browser starts when typed input or the final speech transcript reaches Stir, not at acoustic onset. firstAudioScheduledMs estimates the scheduled playback start, not actual audibility. turnCompleteMs is the provider completion signal. Null is unavailable. observedLatencyMs is a legacy observation-to-log duration, not a response latency.',dropped,rows:rows.slice()})};
}
