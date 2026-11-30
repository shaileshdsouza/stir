// Lightweight, local intent-language detection; no provider calls, user identity or turn memory.
export const TURN_LANGUAGES=Object.freeze(['en','hi','kn']);
const supported=x=>TURN_LANGUAGES.includes(x)?x:'en';
const names=Object.freeze({
 english:'en',अंग्रेज़ी:'en',अंग्रेजी:'en',इंग्लिश:'en',ಇಂಗ್ಲಿಷ್:'en',
 hindi:'hi',हिंदी:'hi',हिन्दी:'hi',हिंदीमे:'hi',ಹಿಂದಿ:'hi',
 kannada:'kn',कन्नड़:'kn',कन्नड:'kn',ಕನ್ನಡ:'kn'
});
const localeTokens=Object.freeze({
 hi:new Set('aap aapko apne chaiye chahiye kaise kaisey kaisa kitna kitni kitne kya kyaa mujhe mere meri mera namak nahi nahin samajh bataiye bataye batao bolo pakana paka karein karen karna karo rakho likho dalna daalna daalein dalo daalo dheere abhi dhanyavaad shukriya aage wapas jaldi nahi hain kijiye thoda thodi zyada garam'.split(' ')),
 kn:new Set('nanu naanu naavu neevu nivu nimage nanage nange beku beda eshtu esthu yeshtu yestu yen yenu enu ennu hege heg hend heli maadi madi maadodu madodu madbeku maadbeku haaki haki haakbeku hakbeku uppu kudiyutte bisi saaku sakagutte saaku mundhe munde mundina gottilla gothilla banni nodi nanu ivaga eega iga illa ide swalpa tumba'.split(' ')),
 en:new Set('i me my you your we our they their he she it this that there here these those can could should would will do does did is are was were was not with for before after how what which when why where next now first please thanks hello add put take reduce keep start stop use have want need all some because recipe says much many simmer boiling heat temperature amount substitute say tell show explain cook timer measure minutes until'.split(' '))
});
const morph=(set,text)=>text.reduce((n,t)=>n+(set.has(t)?1:0),0);
const normalize=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[‘’]/gu,"'");
const tokenise=x=>x.match(/\p{L}[\p{L}\p{M}]*/gu)??[];
const englishFrame=/\b(?:(?:how|what|which|when|where|why)\s+(?:much|many|long|does|do|is|are|should|can|could|to|next)|(?:can|could|should|would|do|did|will)\s+(?:i|you|we)|(?:please\s+)?(?:tell|show|explain)\s+me|i\s+(?:need|have|want|am)|(?:you|we)\s+(?:can|should|have))\b/u;
const clearEnglishSolo=/^(?:yes|no|next|repeat|stop|thanks|thank you|help|start prep|start cooking|start timer)[.!?, ]*$/u;
const hindiFrame=/\b(?:(?:kitn[aei]|kaise|kaisey|ky+a)\s+\p{L}+|(?:mujhe|humko|humein|aapko)\s+\p{L}+|\p{L}+\s+(?:chahiye|chaiye)|(?:bataiye|bataye|batao)\s+\p{L}+|\p{L}+\s+(?:daalna|dalna|karein|kijiye)|(?:ab|phir)\s+(?:kya|kaise|kitna))\b/u;
const kannadaFrame=/\b(?:(?:eshtu|esthu|yeshtu|yestu|hege|yenu|enu)\s+\p{L}+|\p{L}+\s+(?:eshtu|esthu|yeshtu|yestu|hege|yenu|enu|beku|beda|gottilla)|(?:nanage|nange|nimage)\s+\p{L}+|(?:haaki|haakbeku|hakbeku|maadi|maadbeku|madbeku)\b)\b/u;
const hasDev=/\p{Script=Devanagari}/u;
const hasKan=/\p{Script=Kannada}/u;
const hasLat=/\p{Script=Latin}/u;
const langKey=Object.keys(names).map(x=>x.replace(/[.*+?^$(){}|[\]\\]/gu,'\\$&')).join('|');
const mention=new RegExp('(?:^|[^\\p{L}\\p{M}])('+langKey+')(?=$|[^\\p{L}\\p{M}]|(?:ನಲ್ಲಿ|ದಲ್ಲಿ|లో|में|मे|alli|dalli|nalli))','giu');
// Only clear answer-language directives are selected; mentioning a language in
// an ingredient/meaning/translation request isn't itself a reply-language opt-in.
function explicitOverride(text){
 const mentions=[...text.matchAll(mention)];
 if(!mentions.length)return null;
 // A choice, such as "reply in Hindi or Kannada", does not select either.
 if(mentions.some((m,i)=>i>0&&/^\s*(?:or|and(?:\/or)?|या|ಅಥವಾ)\s*$/u.test(text.slice(
    (mentions[i-1].index??0)+mentions[i-1][0].length,(m.index??0)+(m[0].length-m[1].length)))))return null;
 let selected=null;
 for(const m of mentions){
  const begin=(m.index??0)+m[0].length-m[1].length,end=begin+m[1].length;
  const before=text.slice(0,begin), after=text.slice(end);
  const clause=before.slice(Math.max(before.lastIndexOf('.'),before.lastIndexOf(';'),before.lastIndexOf('?'),before.lastIndexOf(','))+1);
  if(/(?:\b(?:do not|don't|dont|not|never|no need to)\b|\bmat\b|नहीं\s|ಬೇಡ\s)[^,;.?!]{0,38}$/u.test(clause))continue;
  const intro=/(?:\b(?:reply|respond|answer|speak|say (?:that|it)|tell me|explain|continue|switch)(?:\s+(?:to me|to|in|with|please)){0,3}\s*)$/u.test(before);
  const suffix=/^\s*(?:(?:please|pls|mein|me|alli|dalli|nalli|only|instead)(?:\b|$)|(?:में|मे|ನಲ್ಲಿ|ದಲ್ಲಿ)(?:\s|$))/u.test(after);
  const localAction=/^(?:\s*(?:में|मे|mein|me|ನಲ್ಲಿ|ದಲ್ಲಿ|dalli|nalli|alli))?\s*(?:बताओ|बताइए|बोलो|समझाओ|कहिए|जवाब\s+(?:दो|दें|दीजिए)|उत्तर\s+(?:दो|दें|दीजिए)|ಹೇಳಿ|ಮಾತಾಡಿ|ತಿಳಿಸಿ|ಉತ್ತರಿಸಿ|ವಿವರಿಸಿ|heli|maataadi|batao|bataye|bolo)(?=$|[\s,!.?])/u.test(after);
  const terminal=/^[\s!?.]*$/u.test(after)&&/(?:^|[;,.]\s*)(?:(?:please|in|switch to)\s+)?$/u.test(before);
  const politeEnd=suffix&&/^\s*(?:please|pls|instead)[\s!?.]*$/u.test(after)
     &&!/(?:\b(?:in|word|called|ingredient|mean(?:s|ing)?|translation|translate)\b[^,;.?!]{0,40})$/u.test(clause);
  const prepositionRequest=/^\s*(?:in|please in)\s*$/u.test(clause)&&/^\s*(?:(?:please|pls)\s*)?[!?.,]*$/u.test(after);
  if(intro||localAction||terminal||politeEnd||prepositionRequest)selected=names[m[1]];
 }
 return selected;
}
function found(language,source){return {language,source};}
export function detectTurnLanguage(text,fallback='en'){
 const fallbackLanguage=supported(fallback), t=normalize(text);
 const override=explicitOverride(t);
 if(override)return found(override,'explicit');
 const words=tokenise(t);
 if(!words.length)return found(fallbackLanguage,'fallback');
 const scripts={hi:0,kn:0,en:0};
 for(const w of words){
  if(hasDev.test(w))scripts.hi++;
  else if(hasKan.test(w))scripts.kn++;
  else if(hasLat.test(w))scripts.en++;
 }
 const romanWords=words.filter(w=>hasLat.test(w));
 const hi=morph(localeTokens.hi,romanWords),kn=morph(localeTokens.kn,romanWords),en=morph(localeTokens.en,romanWords);
 const frameEn=englishFrame.test(t), frameHi=hindiFrame.test(t),frameKn=kannadaFrame.test(t);
 // A single embedded script word is often only an ingredient name. Prefer clear
 // English framing around it, but a full native-clause signal outranks a loanword.
 if(scripts.hi||scripts.kn){
  if(scripts.hi&&scripts.kn){
   if(scripts.hi>=3*scripts.kn&&scripts.hi>=3)return found('hi','script');
   if(scripts.kn>=3*scripts.hi&&scripts.kn>=3)return found('kn','script');
   return found(fallbackLanguage,'fallback');
  }
  const lang=scripts.hi?'hi':'kn', count=scripts[lang];
  if(frameEn&&count===1&&scripts.en>1)return found('en','english');
  if(frameEn&&count>=2&&scripts.en>=count*2)return found(fallbackLanguage,'fallback');
  if(count>1||!scripts.en||scripts.en===1||lang==='hi'&&hi>1||lang==='kn'&&kn>1)return found(lang,'script');
  if(en>=2&&hi===0&&kn===0)return found('en','english');
  return found(fallbackLanguage,'fallback');
 }
 if(frameEn&&en>=2&&(!frameHi&&!frameKn||en>=hi+kn+2))return found('en','english');
 const strongHi=hi>=2&&(hi>kn+1||kn===0)||frameHi&&hi>=1;
 const strongKn=kn>=2&&(kn>hi+1||hi===0)||frameKn&&kn>=1;
 if(strongHi&&strongKn)return found(fallbackLanguage,'fallback');
 if(strongHi&&(!frameEn||hi>=en))return found('hi','transliteration');
 if(strongKn&&(!frameEn||kn>=en))return found('kn','transliteration');
 if((en>=2&&!strongHi&&!strongKn)||clearEnglishSolo.test(t))return found('en','english');
 return found(fallbackLanguage,'fallback');
}
export function chooseTurnLanguage(text,fallback='en'){
 return detectTurnLanguage(text,fallback).language;
}
const prompts=Object.freeze({
 askToRepeat:['Could you say that again?','क्या आप फिर से कहेंगे?','ಮತ್ತೊಮ್ಮೆ ಹೇಳುತ್ತೀರಾ?'],
 keepCooking:['You can keep cooking with text or taps.','आप लिखकर या बटन दबाकर खाना बनाना जारी रख सकते हैं।','ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಬಟನ್ ಒತ್ತಿ ಅಡುಗೆ ಮುಂದುವರಿಸಬಹುದು.'],
 textFallback:['I have a written reply, but no voice audio played.','जवाब लिखा है, लेकिन आवाज़ नहीं चली।','ಉತ್ತರ ಬರಹದಲ್ಲಿದೆ, ಆದರೆ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ.'],
 timerDue:['The timer is up. Check the food.','टाइमर पूरा हुआ। खाना जाँच लें।','ಟೈಮರ್ ಮುಗಿದಿದೆ. ಆಹಾರವನ್ನು ಪರಿಶೀಲಿಸಿ.'],
 askStovetop:['Are you using gas, electric, or induction?','आप गैस, इलेक्ट्रिक या इंडक्शन इस्तेमाल कर रहे हैं?','ನೀವು ಗ್ಯಾಸ್, ಎಲೆಕ್ಟ್ರಿಕ್ ಅಥವಾ ಇಂಡಕ್ಷನ್ ಬಳಸುತ್ತಿದ್ದೀರಾ?'],
 askToConfirm:['Has it gone into the pan?','क्या आपने इसे पैन में डाल दिया?','ಅದನ್ನು ಬಾಣಲೆಗೆ ಹಾಕಿದ್ದೀರಾ?']
});
export function localizeTurnPrompt(key, language='en'){
 if(!Object.hasOwn(prompts,key))return '';
 return prompts[key][TURN_LANGUAGES.indexOf(supported(language))];
}


// Small, reviewed bilingual set for deterministic recipe answers.
// Untranslated source answers retain their original wording rather than asking a model to invent one.
const recipeReplies={
 hi:{
 'sauce-time':'लिखी हुई रेसिपी में लगभग 20 मिनट हैं। उबाल आने पर आँच कम करें। छोटे बुलबुले और थोड़ी गाढ़ी चटनी देखें। चटनी को सूखने न दें।',
 'sauce-ready':'चटनी थोड़ी गाढ़ी और नम होनी चाहिए, सूखा पेस्ट नहीं। फिर हरी पार्सली या हरा धनिया डालें।',
 herb:'लिखी हुई विधि में चटनी और ऊपर डालने के लिए ताज़ी पार्सली है। सामग्री की सूची में हरा धनिया भी दिया है।',
 'spice-amounts':'एक बड़ा चम्मच पाप्रिका, दो छोटे चम्मच पिसा जीरा, एक छोटा चम्मच हल्का चिली पाउडर मिश्रण, आधा छोटा चम्मच कोशर नमक और आधा छोटा चम्मच पिसी काली मिर्च लें। चम्मच समतल भरें।',
 capsicum:'यहाँ कैप्सिकम का मतलब मीठी शिमला मिर्च है, तीखी मिर्च नहीं। रेसिपी में लाल शिमला मिर्च है।'
 },
 kn:{
 'sauce-time':'ಬರೆದ ಪಾಕವಿಧಾನದಲ್ಲಿ ಸುಮಾರು 20 ನಿಮಿಷ. ಕುದಿ ಬಂದ ಮೇಲೆ ಉರಿ ಕಡಿಮೆ ಮಾಡಿ. ಸಣ್ಣ ಗುಳ್ಳೆಗಳು ಮತ್ತು ಸ್ವಲ್ಪ ದಪ್ಪವಾದ ಸಾಸ್ ನೋಡಿ. ಸಾಸ್ ಒಣಗಲು ಬಿಡಬೇಡಿ.',
 'sauce-ready':'ಸಾಸ್ ಸ್ವಲ್ಪ ದಪ್ಪವಾಗಿದ್ದರೂ ತೇವ ಉಳಿದಿರಲಿ; ಒಣ ಪೇಸ್ಟ್ ಆಗಬಾರದು. ನಂತರ ತಾಜಾ ಪಾರ್ಸ್ಲಿ ಅಥವಾ ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು ಹಾಕಿ.',
 herb:'ಬರೆದ ವಿಧಾನದಲ್ಲಿ ಸಾಸ್‌ಗೆ ಮತ್ತು ಮೇಲೆ ಹಾಕಲು ತಾಜಾ ಪಾರ್ಸ್ಲಿ ಇದೆ. ಪದಾರ್ಥಗಳ ಪಟ್ಟಿಯಲ್ಲಿ ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪೂ ಇದೆ.',
 'spice-amounts':'ಒಂದು ದೊಡ್ಡ ಚಮಚ ಪಾಪ್ರಿಕಾ, ಎರಡು ಸಣ್ಣ ಚಮಚ ಜೀರಿಗೆ ಪುಡಿ, ಒಂದು ಸಣ್ಣ ಚಮಚ ಸೌಮ್ಯ ಚಿಲ್ಲಿ ಪುಡಿ ಮಿಶ್ರಣ, ಅರ್ಧ ಸಣ್ಣ ಚಮಚ ಕೋಷರ್ ಉಪ್ಪು ಮತ್ತು ಅರ್ಧ ಸಣ್ಣ ಚಮಚ ಕಾಳುಮೆಣಸಿನ ಪುಡಿ. ಚಮಚಗಳನ್ನು ಸಮವಾಗಿ ತುಂಬಿ.',
 capsicum:'ಕ್ಯಾಪ್ಸಿಕಂ ಎಂದರೆ ಸಿಹಿಯಾದ ದಪ್ಪ ಮೆಣಸಿನಕಾಯಿ, ಖಾರವಾದ ಮೆಣಸಿನಕಾಯಿ ಅಲ್ಲ. ಈ ಪಾಕವಿಧಾನಕ್ಕೆ ಕೆಂಪು ಕ್ಯಾಪ್ಸಿಕಂ ಬೇಕು.'
 }};
export function localRecipeReply(topic, language, fallback){
 return recipeReplies[language]?.[topic]??fallback;
}
