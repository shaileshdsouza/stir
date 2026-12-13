import {codes,word,norm,food} from './languages.mjs';
export const allowed={
 welcome:['tell','try','media','photo','video','read'],
 pan:['pan','media','read','photo','video','recipe'],
 review:['change','approve','recipe','media','read','photo','video','original'],
 ready:['start','stuck','recipe','read','original'],
 question:['agree','correct','why','stuck','history','start','recipe','read'],
 answer:['sayTip','example','history','record','read','cancel'],
 preview:['approveTip','edit','read','history','cancel'],
 saved:['replay','history','stuck','read','start','recipe'],
 cook:['ask','next','prev','timer','recipe','read','attached','share','author'],
 clarify:['observe','read','cancel'],
 confirm:['confirm','cancel','still','helped','read']
};
const extra={try:['try the example','use example','sample dosa','demo'],photo:['add a photo','add photo','add an image','attach a picture','ಫೋಟೋ ಸೇರಿಸಿ','फ़ोटो जोड़ें','फोटो जोड़ो','ఫోటో జోడించండి'],video:['add video','add a video','ವೀಡಿಯೊ ಸೇರಿಸಿ','वीडियो जोड़ें','వీడియో జోడించండి'],
 recipe:['show me the recipe','show the recipe','review the recipe','show me what you wrote','show recipe','show the written version','ರೆಸಿಪಿ ತೋರಿಸು','रेसिपी दिखाओ','రెసిపీ చూపించు'],
 read:['read it to me','read it back','repeat','read this step','ಓದಿ','पढ़ो','చదువు'],approve:['approve the recipe','i approve the recipe','ಮಂಜೂರು ಮಾಡಿ','रेसिपी मंजूर करो','రెసిపీని ఆమోదించు'],
 change:['change the pan'],start:['start cook mode','open cook mode','ಅಡುಗೆ ಪ್ರಾರಂಭಿಸಿ','शुरू करो','వంట మొదలు పెట్టండి'],
 stuck:['what did stir say','where did they get stuck and what did stir say','what did they ask','what did stir tell them'],
 approveTip:['approve tip','approve the tip','approve as a step tip','ಸಲಹೆ ಒಪ್ಪಿ','सलाह मंज़ूर करें','సలహా ఆమోదించు'],
 timer:['start timer','start a two minute timer','start the timer','start a timer','ಟೈಮರ್ ಪ್ರಾರಂಭಿಸಿ','टाइमर लगाओ','టైమర్ పెట్టండి'],
 share:['share question','share this with the author','share my question','share this question','ಪ್ರಶ್ನೆ ಹಂಚಿ','सवाल साझा करें','ప్రశ్న పంచుకోండి'],
 next:['next','ಮುಂದೆ','आगे','ముందుకు'],prev:['go back','previous step','ಹಿಂದಿನ ಹಂತ','पीछे'],
 correct:['i want to correct that','correct that','ತಿದ್ದುಪಡಿ','सुधार','సరిదిద్దు'],why:['explain why'],agree:['i agree'],
 confirm:['confirm sharing','yes share it'],author:['switch to author'],original:['original recipe','show original'],history:['show the original exchange']};
export function intent(phase,raw){
 const q=norm(raw),actions=allowed[phase]||[];
 if(/[?？]\s*$/u.test(raw)&&phase==='cook')return 'ask';
 if(/[?？]\s*$/u.test(raw)&&['review','preview','confirm','question'].includes(phase)&&!['recipe','read','stuck','history','original'].some(k=>[...codes.map(l=>word(l,k)),...extra[k]||[]].some(v=>norm(v)===q)))return 'unknown';
 for(const k of actions){
  if([...codes.map(l=>word(l,k)),...extra[k]||[]].some(v=>q===norm(v)))return k;
 }
 return {welcome:'tell',pan:'pan',answer:'sayTip',cook:'ask',clarify:'observe'}[phase]||'unknown'
}
export function validate(phase,choice,raw){
 const pick=intent(phase,raw);
 if(['approve','approveTip','confirm','timer','next','prev','agree'].includes(choice)&&choice!==pick)return 'unknown';
 if(['cook','clarify'].includes(phase)&&['ask','observe'].includes(pick)&&!['ask','observe','photo','video','attached','read','recipe','share'].includes(choice))return pick;
 return allowed[phase]?.includes(choice)?choice:pick
}

