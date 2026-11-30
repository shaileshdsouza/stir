/* Planning estimate only. Never calls Gemini or represents an invoice. */
const pricing='https://aistudio.google.com/docs/pricing';
const rate=(anchor,input,output,validThrough=null)=>Object.freeze({source:pricing+'#'+anchor,validThrough,input:Object.freeze(input),output:Object.freeze(output)});
const live=rate('gemini-3.8-live',{TEXT:.75,AUDIO:3,IMAGE:1,VIDEO:1},{TEXT:4.5,AUDIO:12});
const flash=rate('gemini-3.8-flash',{TEXT:.75,AUDIO:.75,IMAGE:.75,VIDEO:.75},{TEXT:3.75},'2026-12-31');
const lite=rate('gemini-3.1-flash-lite',{TEXT:.25,AUDIO:.50,IMAGE:.25,VIDEO:.25},{TEXT:1.50});
const tts=rate('gemini-3.8-flash-lite-tts',{TEXT:.50},{AUDIO:6},'2026-12-31');
export const DEMO_RATE_CARD=Object.freeze({
 asOf:'2026-11-30',currency:'USD',unit:1_000_000,
 models:Object.freeze({
  'gemini-3.8-live':live,'gemini-3.8-live-extended-thinking':live,'gemini-3.1-flash-live-preview':live,
  'gemini-3.8-flash':flash,'gemini-3.1-flash-lite':lite,'gemini-3.8-flash-lite-tts':tts
 })
});
const validCount=x=>Number.isSafeInteger(x)&&x>=0;
const validRate=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
function counted(rows,expected,prices){
 if(!validCount(expected)||!prices)return {reason:'Missing input or output token total'};
 // Missing breakdown is only resolvable when the matching total was explicitly zero.
 if(!Array.isArray(rows))return expected===0?{cost:0}:{reason:'Missing modality breakdown'};
 let sum=0,cost=0;
 for(const row of rows){
  if(!row||typeof row.modality!=='string'||!validCount(row.tokens))return {reason:'Invalid modality token count'};
  const key=row.modality.toUpperCase();
  if(!Object.hasOwn(prices,key)||!validRate(prices[key]))return {reason:'Modality not priced for this model: '+key};
  sum+=row.tokens;cost+=row.tokens*prices[key];
 }
 return sum===expected?{cost}:{reason:'Modality token counts do not match the reported total'};
}
/** Estimate one accounted usage snapshot. usd is null whenever coverage is incomplete; baseUsd then may cover only known ordinary tokens. */
export function estimateDemoCost(input={}, {rateCard=DEMO_RATE_CARD, onDate=rateCard.asOf}={}){
 const {model,inputTokens,outputTokens,inputByModality,outputByModality,thoughtTokens,cachedTokens,toolInputTokens}=input;
 const canonical=typeof model==='string'?model.trim().replace(/^models\//,''):null;
 const entry=canonical&&Object.hasOwn(rateCard.models??{},canonical)?rateCard.models[canonical]:null;
 const meta={model:canonical,asOf:rateCard.asOf,source:entry?.source??null,currency:'USD',scope:'Paid-equivalent estimate, not actual billing'};
 const unknown=(reason,baseUsd=null)=>({...meta,usd:null,baseUsd,status:'unavailable',reason});
 if(!entry||rateCard.currency!=='USD'||!validRate(rateCard.unit)||rateCard.unit===0)return unknown('No rate for this model');
 if(entry.validThrough&&onDate>entry.validThrough)return unknown('Rate card is expired for this model and date');
 const a=counted(inputByModality,inputTokens,entry.input),b=counted(outputByModality,outputTokens,entry.output);
 if(a.reason||b.reason)return unknown(a.reason??b.reason);
 const baseUsd=(a.cost+b.cost)/rateCard.unit;
 if(!Number.isFinite(baseUsd))return unknown('Token estimate is out of range');
 const extras=[thoughtTokens,cachedTokens,toolInputTokens];
 if(extras.some(x=>x===null||x===undefined))return unknown('Thinking, cache, or tool token counts are not all known',baseUsd);
 if(extras.some(x=>!validCount(x)||x!==0))return unknown('Thinking, cache, or tool tokens need separate pricing and allocation',baseUsd);
 return {...meta,usd:baseUsd,baseUsd,status:'estimated',reason:null};
}
export function estimateUsageSnapshot(model,sample,options){
 return estimateDemoCost({model,inputTokens:sample?.input,outputTokens:sample?.output,
  inputByModality:sample?.inputByModality,outputByModality:sample?.outputByModality,
  thoughtTokens:sample?.thought,cachedTokens:sample?.cached,toolInputTokens:sample?.toolInput
 },options);
}
