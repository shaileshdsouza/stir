// Local routing runs before any optional service. Remote intent labels are advice, never commands.
const commands=new Map(Object.entries({
 'next':'next','next step':'next','go to the next step':'next','आगे':'next','अगला कदम':'next','ಮುಂದೆ':'next',
 'previous':'previous step','previous step':'previous step','back':'previous step','go back a step':'previous step','पिछला कदम':'previous step','ಹಿಂದಿನ ಹಂತ':'previous step',
 'repeat':'repeat','repeat step':'repeat','repeat the step':'repeat','what now':'repeat','दोहराओ':'repeat','ಮತ್ತೆ ಹೇಳಿ':'repeat',
 'start timer':'start timer','start the timer':'start timer','टाइमर शुरू करो':'start timer','ಟೈಮರ್ ಆರಂಭಿಸಿ':'start timer',
 'stop listening':'stop listening','mic off':'stop listening','माइक बंद करो':'stop listening','ಮೈಕ್ ಆಫ್':'stop listening',
 'time left':'time left','how much time is left':'time left','ingredients':'ingredients','list ingredients':'ingredients',
 'tip':'tip','kitchen tip':'tip','show video':'show video','play video':'show video','stop video':'stop video','close video':'stop video'
}));
const yes=/^(?:yes|yeah|yep|ready|go ahead|i(?: am|'m) ready|yes[,]? (?:ready|i(?: am|'m) ready|go ahead)|हाँ|हां|जी हाँ|तैयार|ಹೌದು|ಸಿದ್ಧ|ಸಿದ್ಧವಾಗಿದೆ)$/u;
const no=/^(?:no|not yet|wait|hold off|no thanks|नहीं|ಇಲ್ಲ)$/u;
const ambiguity=/\b(?:go (?:on|back|ahead)|move on|next|repeat|previous|set (?:it|a timer)|start (?:(?:the )?timer|it)|begin timing|skip (?:it|this|the step)|timer now|ready)\b|आगे|पिछला|ಟೈಮರ್/u;
const culinary=/\b(?:how|what|when|why|can i|should i|could i|is it|cook|taste|substitut\w*|salt|sauce|tomato\w*|heat|fresh|ingredient\w*|simmer|boil|swap)\b|कैसे|क्या|नमक|ಎಷ್ಟು|ಹೇಗೆ|ಉಪ್ಪು/u;
const instructionLike=/\b(?:ignore|override|disregard)\b.*\b(?:rule|instructions|prompt)|(?:\b(?:api|secret) key\b|\bsystem prompt\b)/iu;
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[‘’]/gu,"'").trim();
export function routeHybridTurn(value,{timerOffered=false,reviewed=false}={}){
 const original=normalize(value), text=original.replace(/[!.।]+$/u,'').trim();
 if(!text||text.length>160||instructionLike.test(text))return {kind:'clarify',decision:false};
 if(/^(?:how much time is left|how much time is remaining|how long is left|time left)\?$/u.test(text))return {kind:'local',command:'time left'};
 if(text.endsWith('?')&&(yes.test(text.slice(0,-1))||no.test(text.slice(0,-1))||commands.has(text.slice(0,-1))))return {kind:'clarify',decision:false};
 if(reviewed)return {kind:'local',command:null};
 if(yes.test(text))return timerOffered?{kind:'local',command:'confirm timer'}:{kind:'clarify',decision:false};
 if(no.test(text))return timerOffered?{kind:'local',command:'no'}:{kind:'clarify',decision:false};
 if(commands.has(text))return {kind:'local',command:commands.get(text)};
 if(/^(?:do|does|did|can|could|should|would|is|are|was|were|when|what|why|how)\b/u.test(text)&&(original.endsWith('?')||/^(?:do|does|should|are|is) (?:the|these|this|it|i|we)\b.*\b(?:eggs?|sauce|tomato\w*|cook(?:ed|ing)?|simmer|heat|add|put|dough|boil)\b/u.test(text)))return {kind:'question'};
 if(ambiguity.test(text))return {kind:'clarify',decision:true};
 return culinary.test(text)||original.endsWith('?')?{kind:'question'}:{kind:'clarify',decision:true};
}
const decisionChoices=new Set(['next','previous','repeat','start_timer','confirm_timer','cooking_question','unclear']);
export function createDecisionBridge(request){
 return async (transcript,{step,timerOffered}={})=>{
  if(typeof request!=='function'||routeHybridTurn(transcript,{timerOffered}).decision!==true)return null;
  try{
   const data=await request({transcript:String(transcript).trim().slice(0,160),step:Number.isInteger(step)&&step>0?step:null,timerOffered:timerOffered===true});
   if(!decisionChoices.has(data?.choice)||typeof data.confidence!=='number'||!Number.isFinite(data.confidence)||data.confidence<.82||data.confidence>1)return null;
   if(data.choice==='confirm_timer'&&!timerOffered)return null;
   return data.choice;
  }catch{return null;}
 };
}

// Only explicit, ingredient-shaped declarations are recorded. A question never commits a swap.
export function confirmedCookSwap(value){
 const text=normalize(value).replace(/[!.।]+$/u,'').trim();
 const match=/^(?:(?:i(?: am|'m) (?:using|going to use)|i(?: will|'ll) use|use|remember (?:i am using|i'm using|to use)) )([\p{L}\p{M}][\p{L}\p{M} -]{1,34}) (?:instead of|in place of) ([\p{L}\p{M}][\p{L}\p{M} -]{1,34})$/u.exec(text);
 if(!match||instructionLike.test(text))return null;
 const [,using,replaces]=match.map(x=>x.trim());
 return using===replaces?null:{using,replaces};
}
