// Hand-written demo summaries based on the two linked publisher recipes.
// Ingredient quantities are facts; steps are Stir's own short summaries.
const prefix='https://natashaskitchen.com/';
export const video='https://www.youtube.com/watch?v=QOUd3lvuhMM';
const labels={
 'best-guacamole-recipe':['Mash the avocado','Add fresh lime','Fold together and season'],
 'easy-shakshuka-recipe':['Brown the sausage','Soften the onion','Simmer the tomatoes','Make wells and add eggs','Cover and finish'],
};
const shakSteps=[
 {seconds:300,timerCue:'Sausage in the pan?',tip:'Breaking sausage into small pieces lets more of it touch the hot pan.',chapter:'Cooking breakfast sausage'},
 {seconds:240,timerCue:'Onion in the butter?',tip:'Softening onions before adding garlic gives the onions a head start without scorching the garlic.',chapter:'Sauteing onion and garlic'},
 {seconds:900,timerCue:'Tomatoes at a gentle simmer?',tip:'Simmering uncovered lets water evaporate so the sauce can hold wells for the eggs.',chapter:'Adding & seasoning peeled tomatoes'},
 {tip:'Make the wells before cracking the eggs so the whites stay where you want them.',chapter:'Adding eggs, sausage & parsley'},
 {seconds:300,timerCue:'Lid on and heat turned low?',tip:'Use the timer as a reminder to check the egg whites, not as a guarantee they are set.',chapter:'Cover and simmer'},
];
const guacTips=['Leave a few chunks for texture; you can mash more later.','Lime adds acidity and slows avocado browning.','Taste before adding more salt; chips can already be salty.'];
const sample=(path,title,ingredients,steps,media=[],videoEntry=null)=>({
 sourceUrl:prefix+path+'/',title,ingredients:ingredients.map(text=>({text})),
 steps:steps.map((text,i)=>({title:labels[path][i],text,seconds:null,...(path==='easy-shakshuka-recipe'?shakSteps[i]:{tip:guacTips[i]})})),media,videoEntry,
});
const videoSource=(url,title,durationSeconds,chapters=[])=>({kind:'video',url,title,durationSeconds,chapters});
const recipes=[
 sample('best-guacamole-recipe','Best Guacamole Recipe',[
  '3 ripe avocados','1 Roma tomato, seeded and diced (optional)','1/2 medium white onion, diced',
  '1/2 cup chopped cilantro','3 Tbsp lime juice','1/2 tsp sea salt','1/4 tsp black pepper',
 ],[
  'Mash the pitted avocado flesh in a bowl. Leave a few chunks.',
  'Squeeze fresh lime over the avocado.',
  'Fold in the onion, cilantro and optional tomato. Season with salt and pepper, then serve.',
 ],[{kind:'image',url:'https://natashaskitchen.com/wp-content/uploads/2023/04/Guacamole-4-768x768.jpg'},videoSource('https://www.youtube.com/watch?v=23tGra9KBa0','Guacamole | Natasha’s Kitchen',659)]),
 sample('easy-shakshuka-recipe','Easy Breakfast Shakshuka Recipe',[
  '1 Tbsp olive oil','1/2 lb breakfast sausage','4 Tbsp unsalted butter','1 medium onion (about 1 cup chopped)',
  '28 oz canned whole peeled tomatoes, with juice','1/2 tsp salt','1/4 tsp sugar','4 cloves garlic, minced',
  '1/4 cup chopped parsley','5 large eggs','Parmesan, to serve','Sliced bread, buttered and toasted',
 ],[
  'Brown the sausage in the oil, breaking it into pieces as it cooks. Move it to a plate.',
  'Soften the onion in butter, then briefly stir in the garlic.',
  'Crush the tomatoes in the pan with their juices. Add salt and sugar and simmer until the sauce can hold a well.',
  'Make five wells in the sauce. Crack an egg into each and season lightly.',
  'Return the sausage and add parsley. Cover and cook on low until the egg whites set. Serve with Parmesan and toast.',
 ],[{kind:'image',url:'https://natashaskitchen.com/wp-content/uploads/2021/09/Breakfast-Shakshuka-SQ-1.jpg'},videoSource(video,'Breakfast Shakshuka | Natasha’s Kitchen',537,[
  {title:'Cooking breakfast sausage',startSeconds:103,endSeconds:145},
  {title:'Sauteing onion and garlic',startSeconds:145,endSeconds:170},
  {title:'Adding & seasoning peeled tomatoes',startSeconds:170,endSeconds:222},
  {title:'Adding eggs, sausage & parsley',startSeconds:260,endSeconds:293},
  {title:'Cover and simmer',startSeconds:293,endSeconds:315},
 ])],video),
];
export const examples=new Map(recipes.map(recipe=>[recipe.sourceUrl,recipe]));
