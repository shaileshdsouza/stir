// Versioned review records. A publisher chapter locates the technique; it does
// not prove an individual frame or spoken line was independently checked.
const sourceUrl='https://natashaskitchen.com/easy-shakshuka-recipe/';
const videoId='QOUd3lvuhMM';
const videoUrl='https://www.youtube.com/watch?v='+videoId;
const safetyUrl='https://www.fda.gov/consumers/consumer-updates/what-you-need-know-about-egg-safety';
const reviewVersion='natasha-shakshuka-2026-11-30-v1';
const rows=[
 {names:['brown the sausage'],chapter:['Cooking breakfast sausage',103,145],type:'doneness',written:'Break the sausage up with a spatula while browning it over medium heat.',stir:'Brown color is the publisher’s visual cue, not a food-safety test.'},
 {names:['soften the onion','sauté the onion','saute the onion'],chapter:['Sauteing onion and garlic',145,170],type:'cut-and-doneness',written:'Use diced onion. Look for soft, golden pieces before adding the minced garlic. The publisher does not specify a dice size.'},
 {names:['simmer the tomatoes'],chapter:['Adding & seasoning peeled tomatoes',170,222],type:'heat-and-consistency',written:'Lower the heat and simmer uncovered. The sauce should no longer look watery and should hold a small well.',limit:'The chapter marks tomato addition and seasoning, not proof that it shows the final consistency.'},
 {names:['make wells and add eggs','add the eggs'],chapter:['Adding eggs, sausage & parsley',260,293],type:'shape',written:'Use the back of a spoon to make separate shallow wells, one for each egg.',limit:'This chapter also includes sausage and parsley; follow their order in the written recipe.'},
 {names:['cover and finish','finish and serve'],chapter:['Cover and simmer',293,315],type:'heat-and-doneness',written:'Cover and simmer on low. The publisher looks for set whites with soft yolks.',stir:'For this guide, cook until both whites and yolks are firm.',conflict:'Egg doneness: Stir’s food-safety guidance differs from the publisher’s soft-yolk preference.'},
];
const name=s=>String(s??'').normalize('NFKC').toLowerCase().trim().replace(/[:.!?]+$/u,'');
function exactRecipe(s){
 try{const u=new URL(s);return u.origin==='https://natashaskitchen.com'&&!u.username&&!u.password&&/^\/easy-shakshuka-recipe\/?$/u.test(u.pathname);}
 catch{return false;}
}
function exactVideo(s){
 try{const u=new URL(s);return !u.username&&!u.password&&(
 u.origin==='https://youtu.be'&&u.pathname==='/'+videoId||
 ['https://www.youtube.com','https://www.youtube-nocookie.com','https://youtube.com','https://m.youtube.com'].includes(u.origin)&&
 (u.pathname==='/watch'&&u.searchParams.getAll('v').length===1&&u.searchParams.get('v')===videoId||u.pathname==='/embed/'+videoId)
 );}catch{return false;}
}
/** Join a static source review once when an imported recipe enters the cook.
 * No downloading, hidden provider calls, or carrying review to unrelated URLs. */
export function inspectImportedRecipe(recipe){
 if(!recipe||!exactRecipe(recipe.sourceUrl)||!Array.isArray(recipe.steps)||
    !Array.isArray(recipe.media)||!recipe.media.some(x=>x?.kind==='video'&&exactVideo(x.url)))return recipe;
 return {...recipe,clipInspectionVersion:reviewVersion,steps:recipe.steps.map(step=>{
  const match=rows.filter(r=>r.names.includes(name(step?.title)));
  if(match.length!==1||recipe.steps.filter(s=>name(s?.title)===name(step?.title)).length!==1)return step;
  const row=match[0], [title,startSeconds,endSeconds]=row.chapter;
  return {...step,sourceInspection:{
   type:row.type,clip:{title,startSeconds,endSeconds,videoId,sourceUrl:videoUrl,evidence:'publisher-chapter',footageReviewed:false},
   written:{text:row.written,sourceUrl},...(row.limit&&{limitation:row.limit}),
   ...(row.stir&&{stir:{text:row.stir,...(row.conflict&&{sourceUrl:safetyUrl})}}),...(row.conflict&&{conflict:row.conflict})
  }};
 })};
}
