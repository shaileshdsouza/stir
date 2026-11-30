import {buildNarration, stepLesson} from './narration.mjs';
import {ingredients, initial, recipeURL, review, steps, timerConfirmation} from './shak.mjs';

const deepFreeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))deepFreeze(item);
  Object.freeze(value);
 }
 return value;
};
const translatedTimerPrompts={
 hi:{vegetables:'क्या प्याज़ और शिमला मिर्च पैन में हैं?',spices:'क्या लहसुन और मसाले पैन में हैं?',sauce:'क्या टमाटर धीमी आँच पर उबल रहे हैं?',eggs:'क्या सभी अंडे डाल दिए हैं और ढक्कन लगा है?'},
 kn:{vegetables:'ಈರುಳ್ಳಿ ಮತ್ತು ದಪ್ಪ ಮೆಣಸಿನಕಾಯಿ ಬಾಣಲೆಯಲ್ಲಿವೆಯೇ?',spices:'ಬೆಳ್ಳುಳ್ಳಿ ಮತ್ತು ಮಸಾಲೆ ಬಾಣಲೆಯಲ್ಲಿವೆಯೇ?',sauce:'ಟೊಮೆಟೊ ಈಗ ಮೆಲ್ಲಗೆ ಕುದಿಯುತ್ತಿದೆಯೇ?',eggs:'ಎಲ್ಲ ಮೊಟ್ಟೆ ಹಾಕಿ ಮುಚ್ಚಳ ಹಾಕಿದ್ದೀರಾ?'}
};
/** Assemble a self-contained, serializable script before setup. No meal state or provider call is changed. */
export function createPreparedScript(state=initial(),language='en'){
 const plan=buildNarration(state,language);
 const mode=state.dry?'dry-run':'real';
 return deepFreeze({
  ...plan,schema:2,title:'Shakshuka',recipeSource:recipeURL,reviewedOn:review,
  preparation:{route:'local reviewed recipe',model:null,providerCalls:0,supportsArbitraryImport:false},
  ingredientLanguage:'en',appliance:state.appliance||null,mode,oil:state.oil??'olive oil',
  ingredients:ingredients.filter(([id])=>!['pan','lid'].includes(id)).map(([id,name,quantity,note])=>({
   id,name:id==='oil'&&state.oil==='refined sunflower oil'?'Refined sunflower oil':name,quantity,note
  })),
  equipment:ingredients.filter(([id])=>['pan','lid'].includes(id)).map(([id,name,description,note])=>({id,name,description,note})),
  steps:plan.steps.map((row,index)=>{
   const authored=steps[index],timer=authored.timer;
   const prompt=timer?timerConfirmation({stage:'cook',step:index,timers:{},timerConfirmed:{}}):null;
   return {...row,lesson:stepLesson(row.id,plan.language),timer:timer?{
    id:timer.id,recipeSeconds:timer.seconds,demoSeconds:timer.seconds/60,
    start:'Only after a confirmation tied to this step or an explicit timer command; never on entry.',
    confirmation:translatedTimerPrompts[plan.language]?.[timer.id]??prompt?.line??null,
    expiryCheck:{text:timer.check,language:'en'},advancesOnExpiry:false
   }:null};
  })
 });
}
