import test from 'node:test';
import assert from 'node:assert/strict';
import {safeRecipeURL,isPublicIPv4,parsePublicVideo} from '../recipe-source.mjs';
test('public importer allows HTTPS domain and rejects non-public or credential-bearing URLs',()=>{
 assert.equal(safeRecipeURL('https://natashaskitchen.com/easy-shakshuka-recipe/#ingredients').hash,'');
 for(const raw of ['https://localhost/a','https://127.0.0.1/','https://2130706433/','https://169.254.169.254/','https://private.internal/','https://a:b@publicrecipe.com/','https://publicrecipe.com:444/','http://publicrecipe.com/','file:///etc/hosts'])assert.throws(()=>safeRecipeURL(raw),raw);
 for(const ip of ['127.0.0.1','169.254.169.254','10.10.10.10','172.16.18.5','192.168.1.1','100.64.0.0','198.19.2.2','203.0.113.2'])assert.equal(isPublicIPv4(ip),false,ip);
 assert.equal(isPublicIPv4('8.8.8.8'),true);
});
test('public video descriptions can supply bounded publisher chapters, not ingredients',()=>{
 const id='QOUd3lvuhMM', title='Second source';
 const html='var ytInitialPlayerResponse = '+JSON.stringify({videoDetails:{videoId:id,title,lengthSeconds:'90',shortDescription:'TIMESTAMPS\n0:00 Prep\n0:20 Cook\n1:00 Serve'}})+';</script>';
 const data=parsePublicVideo(html,id);
 assert.deepEqual(data.chapters.map(c=>[c.startSeconds,c.endSeconds]),[[0,20],[20,60],[60,90]]);
 assert.equal(data.kind,'video-preview');assert.equal(data.ingredients,undefined);
 assert.equal(parsePublicVideo(html,'m5Kn9WmOCrw'),null);
});
import {cleanIngredientName,knownIngredientPhoto} from '../app/ingredient-match.mjs';
import {selectIngredientPhoto} from '../ingredient-discovery.mjs';
test('ingredient photos resolve independently of recipe, with provenance and conservative fallbacks',()=>{
 assert.equal(cleanIngredientName('2 large artichokes, trimmed'),'artichokes');
 assert.match(knownIngredientPhoto('1 clove garlic, minced').src,/photo-garlic/);
 assert.equal(knownIngredientPhoto('1 tsp garlic powder'),null);
 const ingredient={title:'File:Artichokes.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/x.jpg',extmetadata:{Artist:{value:'Example'},LicenseShortName:{value:'CC BY 4.0'},Categories:{value:'Food|Vegetables'}}}]};
 assert.equal(selectIngredientPhoto('artichokes',[ingredient]).licenseName,'CC BY 4.0');
 assert.equal(selectIngredientPhoto('artichokes',[{...ingredient,title:'File:Artichokes pie.jpg'}]),null);
 assert.equal(selectIngredientPhoto('artichoke',[{...ingredient,title:'File:Different food.jpg'}]),null);
});

import {bindVideoRecipe,recipeCandidates,parseRecipeDescription} from '../recipe-source.mjs';
test('video automatically binds only a reciprocal publisher recipe',()=>{
 const link='https://natashaskitchen.com/easy-shakshuka-recipe/';
 assert.deepEqual(recipeCandidates('RECIPE BELOW\n🖨 PRINT RECIPE HERE: '+link+'\nShop recipe tools https://amzn.to/abc\nSubscribe for more recipes https://youtube.com/watch?v=QOUd3lvuhMM\nMore recipes: https://something.com/else'),[link]);
 const video={videoId:'QOUd3lvuhMM',sourceUrl:'https://www.youtube.com/watch?v=QOUd3lvuhMM',chapters:[{title:'Add eggs',startSeconds:260,endSeconds:293}]};
 const recipe={title:'Breakfast',media:[{kind:'video',url:'https://www.youtube.com/embed/QOUd3lvuhMM?feature=oembed',chapters:[]}]};
 assert.equal(bindVideoRecipe(recipe,video).videoEntry,video.sourceUrl);
 assert.equal(bindVideoRecipe(recipe,{...video,videoId:'m5Kn9WmOCrw'}),null);
});
test('only a complete explicit description can become an authored guide',()=>{
 const source='https://www.youtube.com/watch?v=QOUd3lvuhMM';
 const recipe=parseRecipeDescription('Ingredients:\n- 1 sliced tomato\n- 2 tablespoons oil\n\nDirections:\n1. Heat the oil in a large pan.\n2. Add the tomato and stir until soft.',source,'A tomato recipe');
 assert.equal(recipe.steps.length,2);
 assert.equal(recipe.ingredients.length,2);
 assert.equal(recipe.steps[0].seconds,null);
 assert.equal(parseRecipeDescription('Ingredients:\nTomato\nOil\nDirections:\n1. Heat the oil in a large pan.\n2. Add the tomato and stir until soft.',source,'Pitch'),null);
 assert.equal(parseRecipeDescription('00:00 Intro\n01:00 Making eggs\n02:00 Serve',source,'Pitch'),null);
});

test('ingredient lookup rejects place names that happen to start with a food word',()=>{
 assert.equal(knownIngredientPhoto('1/2 tsp salt').src,'/photo-salt.jpg');
 assert.equal(knownIngredientPhoto('1/2 tsp garlic salt'),null);
 const temple={title:'File:Salt Lake Temple UT2.jpg',imageinfo:[{mime:'image/jpeg',thumburl:'https://upload.wikimedia.org/temple.jpg',extmetadata:{Artist:{value:'Acroterion'},LicenseShortName:{value:'CC BY-SA 4.0'},Categories:{value:'Salt Lake Temple|Salt Lake City'}}}]};
 assert.equal(selectIngredientPhoto('salt',[temple]),null);
});
