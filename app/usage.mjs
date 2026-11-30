export const rate={asOf:'2026-11-30',currency:'USD',per:1000000,source:'https://ai.google.dev/gemini-api/docs/pricing/#gemini-3.8-live',in:{TEXT:.75,AUDIO:3,IMAGE:1,VIDEO:1},out:{TEXT:4.5,AUDIO:12}};
const count=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
const modalities=x=>Array.isArray(x)?x.slice(0,12).map(item=>({modality:['TEXT','AUDIO','IMAGE','VIDEO','DOCUMENT'].includes(item?.modality)?item.modality:'UNKNOWN',tokens:count(item?.tokenCount)})):null;
export function usageSample(x={}){
 return {input:count(x.promptTokenCount),output:count(x.responseTokenCount??x.candidatesTokenCount),total:count(x.totalTokenCount),thought:count(x.thoughtsTokenCount),cached:count(x.cachedContentTokenCount),toolInput:count(x.toolUsePromptTokenCount),inputByModality:modalities(x.promptTokensDetails),outputByModality:modalities(x.responseTokensDetails??x.candidatesTokensDetails)};
}
export function estimate(sample,model){
 const sum=x=>x.reduce((a,b)=>a+b.tokens,0);
 if(model!=='gemini-3.8-live'||!sample?.inputByModality?.length||!sample?.outputByModality?.length||sample.input===null||sample.output===null||sample.thought>0||sample.cached>0||sample.toolInput>0)return null;
 const a=sample.inputByModality,b=sample.outputByModality;
 if(!a.every(x=>x.tokens!==null&&x.modality in rate.in)||!b.every(x=>x.tokens!==null&&x.modality in rate.out)||sum(a)!==sample.input||sum(b)!==sample.output)return null;
 return (a.reduce((n,x)=>n+x.tokens*rate.in[x.modality],0)+b.reduce((n,x)=>n+x.tokens*rate.out[x.modality],0))/rate.per;
}
const elapsed=(t)=>Math.round(performance.now()-t);
const round=n=>Math.round(n*1000)/1000;
export function createUsage(onChange=()=>{}){
 let rows=[],droppedRows=0;const started=new Date().toISOString();
 function row(purpose,endpoint,modality,category){
  const r={at:new Date().toISOString(),purpose,endpoint,model:null,modality,category,requests:1,status:'starting',durationMs:null,audioSecondsSent:null,audioSecondsReceived:null,providerUsage:null,paidEquivalentUsd:null,actualBilledUsd:null};
  if(rows.length>=100){rows.shift();droppedRows++;}rows.push(r);onChange();return r;
 }
 function run(purpose,endpoint,modality,category,attrs={}){const r=row(purpose,endpoint,modality,category),t=performance.now();r.profile=attrs.profile??null;r.model=attrs.model??null;return (status,extra={})=>{Object.assign(r,{status,durationMs:elapsed(t)},extra);onChange();};}
 function live(model,version,profile=null,{textOnly=false}={}){
  const r=row(textOnly?'Ask Gemini a question':'Cook with Gemini','generativelanguage.googleapis.com/'+version+'/BidiGenerateContentConstrained',textOnly?'text input, audio reply':'audio, optional typed text and tool results',textOnly?'one-shot cooking Q&A':'cooking conversation');r.model=model;r.profile=profile;r.audioSecondsSent=0;r.audioSecondsReceived=0;r.frameCount={audioSent:0,audioReceived:0,textSent:0,toolResponses:0};r.completedTurns=0;r.providerUsage={basis:'snapshots; provider does not label cumulative vs delta here. Never sum or difference these automatically.',samples:[],droppedSamples:0,last:null};
  const t=performance.now();let sent=0,received=0,ready=false;
  return {
   ready(){ready=true;r.status='connected';onChange();},
   frame(direction,seconds){if(direction==='in'){sent+=seconds;r.audioSecondsSent=round(sent);r.frameCount.audioSent++;}else if(direction==='out'){received+=seconds;r.audioSecondsReceived=round(received);r.frameCount.audioReceived++;}else if(direction==='text')r.frameCount.textSent++;else if(direction==='tool')r.frameCount.toolResponses++;},
   usage(x){const sample=usageSample(x),u=r.providerUsage;
    if(u.samples.length>=100){u.samples.shift();u.droppedSamples++;}
    u.samples.push({at:new Date().toISOString(),completedTurnsAtReceipt:r.completedTurns,counts:sample,paidEquivalentUsdForThisSnapshot:estimate(sample,model)});
    u.last=sample;r.paidEquivalentUsd=estimate(sample,model);onChange();
   },
   turn(){r.completedTurns++;r.durationMs=elapsed(t);onChange();},
   end(status,code){r.status=status;r.closeCode=count(code);r.connected=ready;r.durationMs=elapsed(t);onChange();}
  };
 }
 return {run,live,rows:()=>rows,report:()=>({schema:1,cookStartedAt:started,exportedAt:new Date().toISOString(),droppedRows,providerUsageNote:'Null means missing or not measurable. WebSocket requests count connection attempts, not audio frames or turns. Paid equivalents are last eligible single-snapshot calculations, not sums or actual billing. YouTube embed loads do not expose provider playback requests or usage. Browser voice is not a separately wired Google API; Chrome does not report its provider internals.',rate,rows})};
}
