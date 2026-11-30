import {countdown} from './countdown.mjs';
export const videoId='m5Kn9WmOCrw';
export const recipeURL='https://preppykitchen.com/shakshuka/';
export const review='2026-11-30';
export const safetyURL='https://www.fda.gov/media/82227/download';
export const prepURL='https://theicn.org/cicn/mise-en-place/';
export const ingredients=[
 ['oil','Olive oil','3 tbsp','Stir suggestion, not from the recipe: refined sunflower oil works for sautéing here, using the same amount. It tastes more neutral than olive oil.'],
 ['onion','Onion','1 large, diced','No tested substitution in this guide.'],
 ['pepper','Red bell pepper / capsicum','1 large, diced','Yellow, orange or green bell pepper also works; the flavour will differ.'],
 ['garlic','Garlic','4 cloves, grated','No tested substitution in this guide.'],
 ['paprika','Paprika','1 tbsp','Use the written recipe card: the third-party transcript says 1 tsp. Do not mix the two.'],
 ['cumin','Ground cumin','2 tsp','Whole cumin is not the same measure.'],
 ['chili','Mild chili powder blend','1 tsp','Not the same as pure ground hot chilli.'],
 ['salt','Kosher salt','½ tsp','No tested volume conversion for other salt types.'],
 ['black','Black pepper','½ tsp, ground','No tested substitution in this guide.'],
 ['tomato','Whole peeled tomatoes','1 × 28 oz can (about 794 g)','Fresh peeled tomatoes need longer cooking; no exact timing verified.'],
 ['herb','Cilantro / coriander leaves or parsley','¼ cup, plus garnish','Cilantro or parsley are both listed on the recipe card.'],
 ['egg','Large eggs','6','No tested egg substitute for this recipe.'],
 ['pan','Wide stovetop pan','10-inch skillet or large sauté pan','Confirm it is stable on your hob; use a compatible pan on induction.'],
 ['lid','Fitting lid','1','Confirm it fits before you heat the pan.']
];
export const steps=[
 {id:'prep',name:'Prep before heat',line:'Dice the onion and capsicum, grate the garlic, measure the spices and herbs, and open the tomatoes. Leave the hob off until these are ready.',cue:'Set out the spoon and fitting lid, too.',why:'Having everything in reach lets you stir the spices instead of stopping to measure them beside a hot pan.',source:prepURL},
 {id:'veg',name:'Soften the vegetables',line:'Heat the olive oil over medium heat. Add the onion and capsicum, then stir occasionally.',cue:'Look for very tender vegetables with light browning.',why:'Softening the onion and capsicum first gives them time to cook before the tomatoes go in.', timer:{id:'vegetables',seconds:720,check:'Check whether the onion and capsicum are tender and lightly browned.'}},
 {id:'spice',name:'Stir in garlic and spices',line:'Add the garlic, paprika, ground cumin, chili blend, salt and black pepper. Stir constantly.',cue:'Stay by the pan while you stir.',why:'Constant stirring helps keep the garlic and spices from scorching.',timer:{id:'spices',seconds:120,check:'Check the spice mixture and get ready to add the tomatoes.'}},
 {id:'sauce',name:'Reduce the tomato sauce',line:'Add the tomatoes and break them up with a spoon. Once bubbling, lower the heat and simmer. Stir in the herbs once the sauce has reduced a little.',cue:'Look for small bubbles and a slightly thicker sauce.',why:'Simmering evaporates water, which thickens the sauce so it can hold shallow wells.',timer:{id:'sauce',seconds:1200,check:'Check whether the tomato sauce has thickened slightly.'}},
 {id:'eggs',name:'Make wells and cover the eggs',line:'Press six shallow hollows into the sauce with the back of a spoon. Crack one egg into each hollow, then put the lid on.',cue:'For this guide, check that both the whites and the yolks are firm; the original recipe serves softer yolks.',why:'The wells give the eggs room. Covering the pan holds in steam while the eggs cook.',timer:{id:'eggs',seconds:720,check:'Check whether both whites and yolks are firm. Keep cooking and recheck if not.'},source:safetyURL},
 {id:'serve',name:'Garnish and serve',line:'Once the eggs are cooked, turn off the heat. Top with herbs and serve.',cue:'Keep the hot pan on a stable surface.',why:'Adding the garnish at the end keeps it fresh.'}
];
export const cards={
 prep:{title:'Mise en place',copy:'Prepare and measure before turning on the hob. Put ingredients in the order you will use them.',source:prepURL},
 veg:{title:'What tender looks like',copy:'Stir the onion and capsicum occasionally. Look for soft pieces and some light browning, not dark or burnt edges.',source:recipeURL},
 sauce:{title:'A gentle simmer',copy:'Lower the heat after the sauce starts to bubble. Watch for small bubbles and some thickening, rather than a hard boil.',source:recipeURL},
 eggs:{title:'Make a place for each egg',copy:'Press a shallow well with the back of a spoon. Crack into a small bowl first if you want to catch bits of shell before the egg goes in.',source:recipeURL}
};
// Only a footage-verified cue with reviewed=true can trigger a timed embed.
export const cues=Object.freeze({});
export const facts=[
 {title:'Why the sauce thickens',text:'Small bubbles still let water escape. As the sauce reduces it is more likely to hold the wells for the eggs.',source:recipeURL},
 {title:'Where the dish is eaten',text:'Shakshuka is popular across North Africa and the Middle East. Its precise origin is debated.',source:recipeURL}
];
export const initial=()=>({stage:'source',checks:{},step:0,timers:{},timerConfirmed:{},alerts:[],overlay:null,eggConfirmed:false,tip:'unseen',appliance:'',detail:'beginner',detailConfirmed:false,dry:false,oil:'olive oil'});
const ingredientAliases={'frying pan':'pan','skillet':'pan','saute pan':'pan','sauté pan':'pan','wide pan':'pan','matching lid':'lid','fitting lid':'lid','capsicum':'pepper','bell pepper':'pepper','coriander':'herb','coriander leaves':'herb','eggs':'egg'};
const matchIngredient=(v='')=>{const name=v.trim().toLowerCase().replace(/^(?:a|an|the) /,'');return name&&ingredients.find(([id,label])=>id===(ingredientAliases[name]??name)||label.toLowerCase().includes(name));};
export const BOIL_OVER_ADVICE='Turn the heat off now if you can safely reach the control without leaning over the pot. Step back from splashes and leave the hot pot where it is.';
const ingredientAmount=id=>ingredients.find(([key])=>key===id)?.[2]??'';
const timerIdFor=name=>({veg:'vegetables',vegetable:'vegetables',vegetables:'vegetables',spice:'spices',spices:'spices',sauce:'sauce','tomato sauce':'sauce',egg:'eggs',eggs:'eggs'})[name];
const timerNames='(veg|vegetables?|spices?|(?:tomato )?sauce|eggs?)';
const timerRequest=new RegExp('^(?:(?:can|could|would|will) you |please )?(?:start|set|confirm|begin) (?:(?:the|my|a|an|this) )?'+timerNames+' timer(?: for me)?(?: please)?$');
const cancelRequest=new RegExp('^(?:(?:can|could|would|will) you |please )?(?:cancel|stop|clear) (?:(?:the|my|this) )?'+timerNames+' timer(?: for me)?(?: please)?$');
const groceryIds=ingredients.filter(([id])=>id!=='pan'&&id!=='lid').map(([id])=>id);
export function setupPrompt(s){
 if(s.stage!=='check')return null;
 if(!s.appliance||s.appliance==='unsupported')return {id:'appliance',line:'First, what kind of stovetop are you using? Gas, induction, or electric?'};
 if(!s.detailConfirmed)return {id:'detail',line:'Would you like beginner guidance or just the steps?'};
 if(groceryIds.some(id=>!s.checks[id]))return {id:'groceries',line:'Do you have all the listed ingredients? Say yes if you’ve checked, or tell me what you have or what’s missing.'};
 if(!s.checks.pan)return {id:'pan',line:'Do you have a wide skillet or sauté pan that works on your hob?'};
 if(!s.checks.lid)return {id:'lid',line:'Do you have a lid that fits that pan?'};
 return {id:'ready',line:'Would you like a dry run or real cooking? Say dry run or real cooking, then say Start prep when you’re ready.'};
}
const timerQuestions={
 vegetables:'Are the onion and capsicum in the pan?',
 spices:'Are the garlic and spices in the pan?',
 sauce:'Are the tomatoes simmering now?',
 eggs:'Are all the eggs in and the lid on?'
};
export function timerConfirmation(s){
 const id=s?.stage==='cook'?steps[s.step]?.timer?.id:null;
 if(!id||s.timerConfirmed?.[id]||s.timers?.[id]||s.overlay)return null;
 return {id,line:timerQuestions[id]};
}
const actionStarted={
 vegetables:/^(?:(?:yes|yep) )?(?:(?:(?:the )?onions? and (?:the )?(?:capsicum|(?:bell )?peppers?|(?:they're )?both)) (?:are |is )?(?:now )?in(?: the pan)?|(?:i (?:just |already )?|i've |i have )?(?:put|added) (?:in )?(?:the )?(?:onions? and (?:the )?(?:capsicum|(?:bell )?peppers?)|vegetables)(?: in(?: the pan)?)?)$/,
 spices:/^(?:(?:yes|yep) )?(?:(?:the )?garlic and (?:the )?spices (?:are )?(?:now )?in(?: the pan)?|(?:i (?:just |already )?|i've |i have )?(?:put|added) (?:in )?(?:the )?garlic and (?:the )?spices(?: in(?: the pan)?)?)$/,
 sauce:/^(?:(?:yes|yep) )?(?:(?:the )?(?:tomatoes|sauce|tomato sauce) (?:are|is|have started|has started) (?:now )?(?:to )?simmer(?:ing)?(?: now)?|it(?:'s| is) simmering(?: now)?)$/,
 eggs:/^(?:(?:yes|yep) )?(?:(?:all )?(?:the )?eggs (?:are )?(?:all )?(?:now )?in(?: the pan)?(?:,? and|,)? (?:the )?lid (?:is )?on|(?:i (?:just |already )?|i've |i have )?(?:added|put in) all (?:the )?eggs (?:and|then) (?:covered (?:the )?(?:pan|eggs)|put (?:the )?lid on))$/
};
export function parse(text,s,{timerPromptId=null}={}){
 const q=String(text).toLowerCase().trim().replace(/[’‘]/g,"'").replace(/\bstove top\b/g,'stovetop').replace(/^(yes|no), */,'$1 ').replace(/[.!?]+$/,'');
 let m;
 // This narrow, high-priority cue covers only a milk boil-over.
 if(/\bmilk\b/.test(q)&&/\b(?:boil(?:s|ing|ed)? over|(?:foam(?:ing)?|ris(?:e|es|ing|en)|reach(?:es|ing|ed)) (?:up |to )?(?:the )?(?:top|rim)|overflow(?:s|ing|ed)?|spill(?:ing|s)? over)\b/.test(q)&&!/\b(?:fire|flame|burnt|smoke|gas leak)\b/.test(q))return {type:'advice',topic:'milk-boil-over'};
 const isCooking=s?.stage==='cook', current=isCooking?steps[s.step]?.id:null;
 const isPrep=s?.stage==='prep';
 if(isCooking&&current==='spice'&&/\b(?:how much (?:should|do) i (?:put|add|use)|(?:whole|entire) bottle|(?:recipe|exact) measurements?|what (?:the|are the) measurements? (?:are|for)|how much of each)\b/.test(q)&&!/\b(?:salt|paprika|cumin|pepper|chilli|chili)\b/.test(q))return {type:'advice',topic:'spice-amounts'};
 if(current==='spice'&&/\b(?:couldn.t|can.t|cannot|didn.t) find (?:it|them|the (?:amounts|measurements)) (?:in|on) the recipe\b/.test(q))return {type:'advice',topic:'spice-amounts'};
 if((current==='sauce'||isPrep)&&/\b(?:chop|cut) (?:the )?(?:tomatoes|tomato)\b.*\b(?:before|first|adding|in)\b/.test(q)&&/\b(?:do i (?:need to|have to)|should i|must i|how)\b/.test(q))return {type:'advice',topic:'tomato-prep'};
 if(current==='sauce'&&/\b(?:how long|how many minutes|how much time)\b.*\b(?:simmer|reduce|sauce|tomatoes)\b/.test(q))return {type:'advice',topic:'sauce-time'};
 if(current==='sauce'&&/\b(?:how (?:do|can|should) i (?:know|tell)|when (?:do i know|is .*ready)|desired consistency|dry tomato paste|burn off all the water)\b/.test(q)&&/\b(?:done|ready|consistency|tomatoes|tomato paste|water|next step)\b/.test(q))return {type:'advice',topic:'sauce-ready'};
 if(current==='eggs'&&/\b(?:when did you tell me to put the eggs|where do (?:the )?eggs go|(?:how|where) (?:do|should) i (?:put|add|crack) (?:the )?eggs|you never told me to do that)\b/.test(q))return {type:'repeat'};
 if(current==='eggs'&&/\b(?:how do i check (?:that|them)|how (?:do|can|should) i (?:know|tell|check).*(?:egg|whites|yolks|done|ready|cooked)|eggs timer (?:has )?(?:run out|finished)|(?:can|should) i (?:start |already )?(?:eat|serve)(?:ing)?)\b/.test(q))return {type:'advice',topic:'eggs-check'};
 if(current==='veg'&&/\b(?:should i (?:keep )?stirring|should i (?:keep )?stir|what (?:do|should) i check now)\b/.test(q))return {type:'advice',topic:'veg-ready'};
 if(s?.stage==='check'&&/^(?:i(?:'m| am) using |(?:it(?:'s| is)|i have) )?(?:a |the )?stovetop$/.test(q))return {type:'advice',topic:'stovetop-kind'};
 if(s?.stage==='check'&&/\b(?:what do you call these in hindi|what(?:'s| is) (?:the )?other name.*in india)\b/.test(q))return {type:'advice',topic:'ingredient-names-hi'};
 if(current==='sauce'&&/\b(?:are there (?:any )?substitutes? for it|what can i use instead)\b/.test(q))return {type:'advice',topic:'sauce-swap-clarify'};
 const measuring=/\b(?:how (?:do|should|can) (?:i|we) measure|how (?:much|many)|what (?:amount|quantity|measurements?)|measurements? for|should i (?:add|put|use)|do i (?:add|put|use)|teaspoons?|tablespoons?)\b/.test(q);
 if(measuring){
  const named=[['salt',/\bsalt\b/],['paprika',/\bpaprika\b/],['cumin',/\bcumin\b/],['chili',/\b(?:chilli|chili)(?: powder| blend)?\b/],['black',/\bblack pepper\b/]].filter(([,pattern])=>pattern.test(q));
  if(named.length>1||/\bspices?|seasonings?\b/.test(q)&&named.length===0)return {type:'advice',topic:'spice-amounts'};
  if(named.length===1)return {type:'advice',topic:named[0][0]+'-amount'};
 }
 if(/(?:sunflower oil|olive oil)/.test(q)&&/(?:sunflower oil|substitut|swap|don.t have|do not have)/.test(q)){
  if(/^(?:use|i.ll use|let.s use|yes use) (?:the )?(?:refined )?sunflower oil$/.test(q))return {type:'accept-oil'};
  return {type:'advice',topic:'oil'};
 }
 if(/\b(herbs?|parsley|cilantro|coriander leaves)\b/.test(q)&&/\b(what|which|suggest|instead|substitute|can i|could i)\b/.test(q)&&!/\bwhat.s next\b/.test(q)&&!/^i have /.test(q))return {type:'advice',topic:/\b(video|youtube|timestamp|footage)\b/.test(q)?'herb-video':'herb'};
 if(/^(?:what(?: is|'s| does) |what do you mean by |define |tell me what )/.test(q)){
  const terms={capsicum:/\b(capsicum|bell pepper)\b/,simmer:/\bsimmer(?:ing)?\b/,well:/\bwells?\b/,cilantro:/\b(cilantro|coriander leaves)\b/,paprika:/\bpaprika\b/};
  for(const [topic,pattern] of Object.entries(terms))if(pattern.test(q))return {type:'advice',topic};
 }
 const prompt=timerConfirmation(s);
 const pending=prompt&&prompt.id===timerPromptId;
 if(pending&&/^(?:yes|yep|yeah|yes i did|yes i have|i did|i have|yes they are|yes it is|yes they're in|yes it's simmering)$/.test(q))return {type:'confirm-action',id:prompt.id};
 if(pending&&/^(?:no|nope|not yet|no not yet|not sure|i'm not sure|i don't know)$/.test(q))return {type:'timer-not-ready',id:prompt.id};
 if(prompt){
  const clauses=q.split(/[.!;]+|\bwhat (?:do|should) i do next\b/).map(t=>t.trim().replace(/^[, ]+|[, ]+$/g,''));
  if(!/\b(?:not|haven.t|don.t|didn.t|only|maybe|isn.t)\b/.test(q)&&clauses.some(part=>actionStarted[prompt.id].test(part)))return {type:'confirm-action',id:prompt.id};
 }
 if(s?.stage==='check'){
  const p=setupPrompt(s)?.id;
  if(/^(yes|yep|yes i do|i do|yes i have|i have all of them|i have everything|everything is ready|all ingredients)$/.test(q))return {type:'setup-yes',step:p};
  if(/^(no|nope|not yet|i don.t|i don.t know|i.m not sure|not sure)$/.test(q))return {type:'setup-no',step:p};
  if(/^(all the ingredients|groceries) (are )?ready$/.test(q))return {type:'setup-yes',step:'groceries'};
  if(/^(?:i.m using |i have |i am using |on )?(?:an? )?(gas|induction|electric)(?: hob| stove| cooktop| stovetop)?$/.test(q))return {type:'appliance',value:q.match(/gas|induction|electric/)[0]};
  if(/^(?:i.m a |i am a |i.d like |i want |i would prefer (?:to have )?|i.d prefer (?:to have )?)?(?:the )?(beginner|beginner guidance|step by step|more detail|concise|just the steps|quick steps)(?: please)?$/.test(q))return {type:'detail',value:/beginner|step by step|more detail/.test(q)?'beginner':'concise'};
 }
 if(/^(show|check|use|add|take) (?:a |my |the )?(photo|picture)(?: of .+)?$/.test(q))return {type:'photo'};
 if(/^(use|bring|load)( the)? (video|recipe|shakshuka)$/.test(q))return {type:'use'};
 if(/^(dry run|use dry run|demo mode)$/.test(q))return {type:'mode',value:true};
 if(/^(real cooking|normal mode|use real time)$/.test(q))return {type:'mode',value:false};
 if(/^(gas|induction|electric|oven|air fryer)( hob| stove)?$/.test(q))return {type:'appliance',value:/^gas/.test(q)?'gas':/^induction/.test(q)?'induction':/^electric/.test(q)?'electric':'unsupported'};
 if(/^(beginner|teach me|concise|just the steps)$/.test(q))return {type:'detail',value:/beginner|teach/.test(q)?'beginner':'concise'};
 if(/^(ready to cook|start cooking|start prep)$/.test(q))return {type:'prep'};
 if(/^(prep (is )?done|i('m| am) ready for heat|ready for heat|(?:i've |i have )?finished prep|everything is (?:chopped|prepped)|(?:the )?prep is ready)$/.test(q))return {type:'heat'};
 if(s?.stage==='prep'&&(/^(?:i'm |i am )?(?:done prepping|ready to start cooking)$/.test(q)||/^(?:(?:okay|ok|yes|yep)[,. ]+)?(?:so )?(?:that's|it is|it's) all done(?:[., ]+(?:what(?:'s| is) next|what do i do next))?$/.test(q)))return {type:'heat'};
 if(/^(all ingredients ready|all items checked)$/.test(q))return {type:'all'};
 if((m=q.match(/^(?:i have|check off) (.+)$/)))return {type:'confirm',item:m[1]};
 if((m=q.match(/^(?:i (?:don't|do not) have|substitute for|swap) (.+)$/)))return {type:'swap',item:m[1]};
 if(/^(show me|show me how|show (the )?(video|technique)|how do i do that)$/.test(q))return {type:'show'};
 if(/^(show (the )?source|open (the )?video)$/.test(q))return {type:'video'};
 if(/^(go )?back$|^close (the )?(video|visual|guide)$/.test(q))return {type:'back'};
 if(/^previous( step)?$/.test(q))return {type:'previous'};
 if(/^what (?:am i|are we) doing (?:now|right now)$/.test(q))return {type:'repeat'};
 if(/^(?:(?:could|can|would) you |please )?(?:(?:let's |i'm ready to )?(?:go |move |take me )?(?:on |to |on to )?(?:(?:the )?next(?: step)?|continue)|ready for (?:the )?next(?: step)?|what(?:'s| is) next|what (?:do|should) i do next)(?: please)?$/.test(q))return {type:'next'};
 if(/^(repeat|status|where am i|say that again)$/.test(q))return {type:'repeat'};
 if(/^why\b/.test(q))return {type:'why'};
 if(/^(skip|dismiss)( the)? (tip|fact)$/.test(q))return {type:'dismiss-tip'};
 if(/^(tip|give me a tip|tell me a tip|tell me a fact)$/.test(q))return {type:'show-tip'};
 if(/^where did .*originate|^tell me (the )?history/.test(q))return {type:'history'};
 if(/^(stop listening|turn off (the )?mic)$/.test(q))return {type:'mute'};
 if(/^(?:(?:yes|yep)[, ]+)?(?:the )?(?:egg )?(?:(?:whites and (?:the )?yolks|yolks and (?:the )?whites)(?: are)?(?: both)?|both(?: are)?) (?:firm|set)$/.test(q)||/^(?:the )?eggs are (?:firm|set)$/.test(q))return {type:'firm'};
 if(/^not (done|ready|firm)$|^still (soft|runny)$/.test(q))return {type:'not-ready'};
 if(/^acknowledge( check)?$/.test(q))return {type:'ack'};
 if((m=q.match(new RegExp('^acknowledge (?:the )?'+timerNames+'(?: timer| check| timer check)?$'))))return {type:'ack',id:timerIdFor(m[1])};
 if((m=q.match(cancelRequest)))return {type:'cancel',id:timerIdFor(m[1])};
 if(/^(?:(?:can|could|would|will) you |please )?(?:cancel|stop|clear) (?:(?:the|my|this) )?timer(?: for me)?(?: please)?$/.test(q)){const ids=Object.keys(s?.timers??{});return ids.length===1?{type:'cancel',id:ids[0]}:ids.length?{type:'cancel-which'}:{type:'timers'};}
 if(/^(?:how much )?time left$|^(?:which |what )?timers?(?: are running)?$|^status of timers$/.test(q))return {type:'timers'};
 if(/\b(?:how much time|how many (?:minutes|seconds)|how long).*(?:left|remaining)\b|^(?:remaining time|time left)$/.test(q))return {type:'timers'};
 if(/^(?:how long(?: (?:should i|do i|does this|is the timer|should this|to) .*)?|(?:is there|do i need|should i start) (?:a|the) timer(?: for this)?)$/.test(q))return {type:'ask-timer'};
 if((m=q.match(timerRequest)))return {type:'timer',id:timerIdFor(m[1])};
 if(/^(?:(?:can|could|would|will) you |please )?(?:start|set|begin) (?:(?:the|my|a|this) )?timer(?: now| for me)?(?: please)?$|^(?:action done|i(?:'ve| have) started this step)$/.test(q))return {type:'timer'};
 if(/^(?:finish(?: cooking| the recipe)?|done(?: cooking)?|(?:i'm|i am) done cooking|mark (?:it|this) done|ready to serve)$/.test(q))return {type:'done'};
 return {type:'unknown'};
}
export const stepLine=(s,step)=>step.line.replace('the olive oil','the '+(s.oil??'olive oil'));
const result=(state,reply='',clip)=>({state,reply,clip});
export function heatCue(step,appliance){
 if(step==='veg')return appliance==='gas'?'Start with a medium flame that stays beneath the pan. Lower it if the vegetables brown too fast.':appliance==='induction'?'Start at the hob’s medium setting, then adjust to the pan. Look for a gentle sizzle, not rapid browning.':'Start at medium, then adjust to maintain a gentle sizzle.';
 if(step==='spice')return 'Keep stirring. Lower the heat if the garlic darkens quickly.';
 if(step==='sauce')return 'After the sauce starts to boil, turn the heat down. Maintain small, occasional bubbles, not a rolling boil.';
 if(step==='eggs')return 'Keep the tomato base at a gentle simmer under the lid. Look for firm whites and yolks before serving.';
 return '';
}
export function apply(old,a,now=Date.now()){
 const s={...old,timers:{...old.timers},timerConfirmed:{...old.timerConfirmed},checks:{...old.checks},alerts:[...old.alerts]};const step=steps[s.step];
 const fail=(reply)=>result(old,reply);
 switch(a.type){
  case 'advice':{
   const help={
    oil:ingredients[0][3]+(s.stage==='check'?' If yours is refined, say “Use sunflower oil” if you want me to update your checklist.':''),
    herb:'The written recipe uses fresh parsley in the sauce and on top. Its ingredient list also allows cilantro, or fresh coriander leaves, if that’s what you have.',
    'herb-video':'I haven’t verified which herb appears in the video. The written recipe’s method uses parsley, and its ingredient list also allows cilantro.',
    'milk-boil-over':BOIL_OVER_ADVICE,
    'sauce-time':'John Kanell’s written recipe calls for about 20 minutes. Turn the heat down after it boils, then look for small bubbles and a slightly thicker sauce. Don’t cook it dry. A dry-run countdown is only a simulation.',
    'sauce-ready':'Look for a slightly thicker sauce that still looks moist. The tomatoes can have small pieces; it shouldn’t be dry paste. Stir in fresh parsley or cilantro once it’s reduced.',
    'tomato-prep':'No need to chop the canned whole peeled tomatoes. Add them with their juices and break them into pieces with a spoon. If yours are fresh instead, peel them first and expect a longer cook; judge by the sauce, not a fixed time.',
    'stovetop-kind':'What heats your stovetop: a gas flame, induction, or another electric burner?',
    'ingredient-names-hi':'If you mean the recipe ingredients: red bell pepper is red shimla mirch, and cilantro is hara dhaniya. Paprika is ground dried sweet red pepper; ordinary hot lal mirch is not the same amount or heat. The recipe uses kosher salt; pink salt is not a volume-for-volume match.',
    'sauce-swap-clarify':'If you mean the herbs, the recipe allows fresh cilantro in place of parsley. If you have neither, leaving the herbs out is a Stir adaptation. If you meant another ingredient, tell me which one.',
    'veg-ready':'Stir occasionally. The onion and capsicum should be very tender and lightly browned; a gentle sizzle is enough.',
    'eggs-check':s.dry?'This is a dry run, so the timer can’t confirm doneness. In a real cook, both the whites and yolks need to be firm before serving. If you’re sure, say “Both are firm.”':'The timer is a reminder to check. Both the whites and the yolks need to be firm before serving. If either is still runny, keep cooking and check again. When you’re sure, say “Both are firm.”',
    'spice-amounts':'For this shakshuka, measure '+ingredientAmount('paprika')+' paprika, '+ingredientAmount('cumin')+' ground cumin, '+ingredientAmount('chili')+' mild chili powder blend, '+ingredientAmount('salt')+' kosher salt, and '+ingredientAmount('black').split(',')[0]+' ground black pepper. Use level measuring spoons.',
    'salt-amount':'For this shakshuka, use '+ingredientAmount('salt')+' of kosher salt when you add the spices. Stir tip: If your tomatoes are already salted, start with less. Taste a cooled spoonful of the cooked tomato sauce before adding the eggs, then adjust a little at a time. Fine table salt is not a volume-for-volume swap.',
    'paprika-amount':'Use '+ingredientAmount('paprika')+' of paprika from the written recipe. That’s a tablespoon, not a teaspoon; use a level measuring spoon.',
    'cumin-amount':'Use '+ingredientAmount('cumin')+' of ground cumin, measured with level teaspoons. Whole cumin isn’t a direct swap.',
    'chili-amount':'Use '+ingredientAmount('chili')+' of mild chili powder blend, measured level. Don’t use that amount of pure ground hot chilli.',
    'black-amount':'Use '+ingredientAmount('black').split(',')[0]+' of ground black pepper, measured level.',
    capsicum:'Capsicum here means a sweet bell pepper, not a hot chilli. The recipe calls for red, but other colours work too.',
    simmer:'A gentle simmer means small bubbles breaking the surface now and then, not a rolling boil.',
    well:'A well is a shallow dip in the sauce. Press one with the back of a spoon so an egg has a place to sit.',
    cilantro:'Cilantro means the fresh coriander leaves and tender stems, not ground coriander seeds.',
    paprika:'Paprika is ground dried red pepper. Sweet paprika is milder than hot paprika; don’t swap in a tablespoon of hot chilli powder.'
   };return fail(help[a.topic]??'I don’t have a reviewed answer for that.');
  }
  case 'accept-oil':
   if(s.stage!=='check')return fail('You can use refined sunflower oil in the same amount for this sauté. The setup checklist is already closed.');
   s.oil='refined sunflower oil';s.checks.oil=true;return result(s,'Refined sunflower oil noted. I’ve checked off the oil only.');
 }

 switch(a.type){
 case 'use':if(s.stage!=='source')return fail('This recipe is already open.');s.stage='check';return result(s,'Shakshuka is ready to set up. Check your ingredients, wide pan and lid.','setup');
 case 'appliance':if(s.stage!=='check'||!['gas','induction','electric','unsupported'].includes(a.value))return fail('Choose the appliance before starting prep.');s.appliance=a.value;return result(s,a.value==='unsupported'?'I haven’t checked an oven or air-fryer version. Do you have a stovetop?':a.value==='induction'?'Induction, got it.':a.value==='gas'?'Gas, got it.':'Electric, got it.');
 case 'detail':if(s.stage!=='check'||!['beginner','concise'].includes(a.value))return fail('Choose your level of detail before starting prep.');s.detail=a.value;s.detailConfirmed=true;return result(s,a.value==='beginner'?'I’ll explain the heat and what to look for.':'I’ll keep instructions brief and retain safety checks.');
 case 'mode':if(s.stage!=='check')return fail('Choose dry run or real cooking before prep. Existing timer deadlines are unchanged.');s.dry=a.value===true;return result(s,s.dry?'Dry run selected. A recipe minute becomes one simulated second. Never use demo timers for cooking.':'Real cooking time selected.');
 case 'setup-yes':{
  if(s.stage!=='check')return fail('Setup is not active.');
  const prompt=setupPrompt(s);
  if(prompt.id!==a.step)return fail(prompt.line);
  if(a.step==='groceries'){for(const id of groceryIds)s.checks[id]=true;return result(s,'Ingredients confirmed.');}
  if(a.step==='pan'||a.step==='lid'){s.checks[a.step]=true;return result(s,a.step==='pan'?'Pan confirmed.':'Fitting lid confirmed.');}
  return fail(prompt.line);
 }
 case 'setup-no':{
  if(s.stage!=='check')return fail('Setup is not active.');
  const p=setupPrompt(s);
  if(p.id==='groceries')return fail('Tell me which ingredient is missing, or confirm each one as you find it.');
  if(p.id==='pan'||p.id==='lid')return fail('Let’s verify that first. Say “Add a photo” if a local picture would help, or use the checklist when you’re sure.');
  return fail(p.line);
 }
 case 'all':if(s.stage!=='check')return fail('The checklist is only available before cooking.');for(const [id] of ingredients)s.checks[id]=true;return result(s,'All listed items marked ready on your confirmation.');
 case 'confirm':{if(s.stage!=='check')return fail('The checklist is only available before cooking.');const item=a.id?ingredients.find(x=>x[0]===a.id):matchIngredient(a.item);if(!item)return fail('I didn’t recognize that item. Check the list for its name.');s.checks[item[0]]=a.value!==false;return result(s,a.value===false?'Item unmarked.':item[1]+' confirmed.');}
 case 'swap':{const item=matchIngredient(a.item);return fail(item?item[3]: 'I don’t have a reviewed swap for that item. Check the recipe source or source the original ingredient.');}
 case 'prep':if(s.stage!=='check'||ingredients.some(([id])=>!s.checks[id]))return fail('Confirm your ingredients, wide pan and lid first.');if(!s.appliance||s.appliance==='unsupported')return fail('Choose a supported stovetop appliance before prep.');if(!s.detailConfirmed)return fail('Choose beginner or concise guidance before prep.');s.stage='prep';return result(s,steps[0].line,'prep');
 case 'heat':if(s.stage!=='prep')return fail('Confirm the checklist and finish prep first.');s.stage='cook';s.step=1;s.overlay=null;return result(s,s.detail==='beginner'?stepLine(s,steps[1])+' '+heatCue('veg',s.appliance):stepLine(s,steps[1]),s.detail==='concise'&&s.oil==='olive oil'?'veg':null);
 case 'next':if(s.stage!=='cook')return fail('Finish setup before moving to a cooking step.');if(s.step===4&&!s.eggConfirmed)return fail('Check and confirm both egg whites and yolks are firm before serving.');if(s.step>=steps.length-1)return fail('This is the last step. Choose Done when you finish.');s.step++;s.overlay=null;return result(s,s.detail==='beginner'?stepLine(s,steps[s.step])+' '+heatCue(steps[s.step].id,s.appliance):stepLine(s,steps[s.step]),s.detail==='concise'&&!(s.step===1&&s.oil!=='olive oil')?steps[s.step].id:null);
 case 'previous':if(s.stage!=='cook'||s.step<=1)return fail('No previous cooking step.');s.step--;s.eggConfirmed=false;return result(s,s.detail==='beginner'?stepLine(s,steps[s.step])+' '+heatCue(steps[s.step].id,s.appliance):stepLine(s,steps[s.step]),s.detail==='concise'&&!(s.step===1&&s.oil!=='olive oil')?steps[s.step].id:null);
 case 'back':if(s.overlay){s.overlay=null;return result(s,'Back to the same step. Your timers are still running.');}return fail('There is no guide open. Use Previous step to go back in the recipe.');
 case 'why':return fail(step.why);
 case 'repeat':return fail(s.stage==='source'?'Bring the reviewed Preppy Kitchen video to begin.':s.stage==='check'?setupPrompt(s).line:s.stage==='done'?'The recipe is finished.':stepLine(s,step));
 case 'show':if(!['prep','cook'].includes(s.stage))return fail('Choose a recipe step first.');s.overlay=cues[step.id]?.reviewed?'video':'card';return result(s,s.overlay==='video'?'Here’s the reviewed clip.':'No verified video moment for this step. Here’s the reviewed technique guide.');
 case 'video':s.overlay='full-video';return result(s,'Here’s the original video from the beginning, not a matched clip.');
 case 'card':s.overlay='card';return result(s);
 case 'ask-timer':return fail(s.stage==='cook'&&step.timer?'About '+step.timer.seconds/60+' minutes. '+(s.timers[step.timer.id]?'The '+step.timer.id+' timer is already running.':timerConfirmation(s)?'I haven’t started it. '+timerConfirmation(s).line:'It isn’t running. Say “Start the '+step.timer.id+' timer” to start it again.'):'There is no reviewed timer for this step.');
 case 'timer-not-ready':return fail('No timer started. Tell me when that’s done.');
 case 'confirm-action':if(timerConfirmation(old)?.id!==a.id)return fail('That confirmation isn’t needed right now.'); // fall through: this confirmation starts the timer
 case 'timer':{const t=step.timer;if(s.stage!=='cook'||!t||a.id&&t.id!==a.id)return fail('Confirm a timer from its own cooking step.');if(s.timers[t.id])return fail('That timer is already running. Cancel it before restarting.');const sec=s.dry?t.seconds/60:t.seconds;s.timerConfirmed[t.id]=true;s.timers[t.id]={...t,dry:s.dry,end:now+sec*1000};return result(s,s.dry?`${t.id}: recipe estimate ${t.seconds/60} minutes; simulated countdown ${sec} seconds. Not a cooking or doneness check.`:`${t.id} timer started for ${sec/60} minutes. I’ll remind you to check, not assume it’s done.`);}
 case 'cancel-which':return fail('Which timer should I stop? Say “Cancel the '+Object.keys(s.timers)[0]+' timer” or name another running timer.');
 case 'cancel':if(!s.timers[a.id])return fail('That timer isn’t running.');delete s.timers[a.id];return result(s,a.id+' timer cancelled.');
 case 'timers':return fail(Object.values(s.timers).map(t=>t.id+' timer: '+(countdown(t.end,now)?.spoken??'time unavailable')).join('. ')||'No timers are running.');
 case 'tick':{const due=Object.values(s.timers).filter(t=>t.end<=now).sort((a,b)=>a.end-b.end);if(!due.length)return result(old);for(const t of due){delete s.timers[t.id];s.alerts.push(t);}return result(s);}
 case 'ack':{
  const ix=a.id?s.alerts.findIndex(alert=>alert.id===a.id&&(a.end===undefined||alert.end===a.end)):0;
  if(ix<0||!s.alerts.length)return fail('No matching check alert to acknowledge.');
  s.alerts.splice(ix,1);return result(s,'Check acknowledged.');
 }
 case 'firm':if(s.stage!=='cook'||step.id!=='eggs')return fail('Confirm egg doneness at the egg step.');s.eggConfirmed=true;return result(s,s.dry?'Dry run: firmness confirmation simulated. No food was checked.':'Firm whites and yolks noted. Move to garnish and serve.');
 case 'not-ready':return fail('Keep cooking and check again. You can restart the relevant named timer at its step.');
 case 'due-tip':if(!['prep','cook'].includes(s.stage)||s.tip!=='unseen'||s.overlay||s.alerts.length||Object.values(s.timers).some(t=>t.end-now<=15000))return result(old);s.tip='offered';return result(s,'Quick tip: '+facts[0].text+' You can skip the tip.','tip');
 case 'dismiss-tip':s.tip='dismissed';return result(s,'Tip skipped.');
 case 'show-tip':if(s.alerts.length)return fail('Check the timer alert first.');s.tip='offered';return result(s,facts[0].text,'tip');
 case 'history':if(s.alerts.length)return fail('Check the timer alert first.');return fail(facts[1].text);
 case 'done':if(s.stage!=='cook'||s.step!==steps.length-1||!s.eggConfirmed)return fail('Finish the recipe and confirm the eggs before marking it done.');s.stage='done';s.overlay=null;{const active=Object.keys(s.timers);return result(s,active.length?'Cooking is done. Still running: '+active.join(', ')+'.':'Cooking is done. No timers are running.',active.length?null:'done');}
 default:return fail('I don’t have a reviewed answer for that. Try “Repeat”, “Why?”, or “Show me”.');
 }
}
