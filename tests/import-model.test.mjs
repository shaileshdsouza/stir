import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyRecipeSource,parseRecipeHtml,parseRecipeJsonLd,IMPORT_LIMITS} from '../app/import-model.mjs';

const source='https://example.com/recipes/tomato-toast';
const script=(doc)=>'<script type="application/ld+json">'+JSON.stringify(doc)+'</script>';
const toast={
 '@context':'https://schema.org',
 '@type':['Recipe','HowTo'],
 name:'Tomato Toast',
 recipeIngredient:['2 slices of bread','&frac12; cup diced tomato'],
 recipeInstructions:[
  {'@type':'HowToStep',name:'Toast the bread',text:'Toast the bread for about 4 minutes.'},
  {'@type':'HowToStep',name:'Top the toast',text:'<p>Add the tomato and serve.</p>',performTime:'PT30S'},
 ],
 prepTime:'PT3M',cookTime:'PT4M',totalTime:'PT7M',image:['/staged/toast.jpg']
};
test('imports a second authored recipe from HTML, retaining quantities and guessing no narrative durations',()=>{
 const html='<html><script type="application/ld+json">{bad</script>'+script(toast)+'</html>';
 const recipe=parseRecipeHtml(html,source);
 assert.equal(recipe.title,'Tomato Toast');
 assert.equal(recipe.sourceUrl,source);
 assert.equal(recipe.sourceKind,'schema.org/Recipe');
 assert.equal(recipe.sourcePath,'/script[1]');
 assert.deepEqual(recipe.ingredients.map(r=>r.text),['2 slices of bread','½ cup diced tomato']);
 assert.deepEqual(recipe.steps.map(r=>r.text),['Toast the bread for about 4 minutes.','Add the tomato and serve.']);
 assert.deepEqual(recipe.steps.map(r=>r.seconds),[null,30]);
 assert.deepEqual(recipe.timings,{prepSeconds:180,cookSeconds:240,totalSeconds:420});
 assert.equal(recipe.media[0].url,'https://example.com/staged/toast.jpg');
});

test('flattens Schema.org graphs and nested ordered recipe sections with source paths',()=>{
 const graph={'@context':'https://schema.org','@graph':[
  {'@type':'WebPage',mainEntity:{'@id':'#preferred'}},
  {...toast,'@id':'#other','@context':undefined,name:'Other'},
  {...toast,'@id':'#preferred','@context':undefined,name:'Preferred',recipeIngredient:{
    '@type':'ItemList',itemListElement:[{'@type':'ListItem',position:3,item:{'@type':'PropertyValue',name:'tomatoes',value:2}},{'@type':'ListItem',position:1,item:'1 loaf of bread'}]
   },
   recipeInstructions:[{'@type':'HowToSection',name:'Pan',itemListElement:[
    {'@type':'ListItem',position:2,item:{'@id':'#second'}},
    {'@type':'ListItem',position:1,item:{'@type':'HowToStep',text:'Put bread in the pan.'}}
   ]}]
  },
  {'@type':'HowToStep','@id':'#second',name:'Top',text:'Add tomatoes.'}
 ]};
 const recipe=parseRecipeJsonLd(graph,source);
 assert.equal(recipe.title,'Preferred');
 assert.deepEqual(recipe.ingredients.map(x=>x.text),['1 loaf of bread','2 tomatoes']);
 assert.deepEqual(recipe.steps.map(r=>[r.text,r.section,r.sourcePath]),[['Put bread in the pan.','Pan','/@graph/2/recipeInstructions/0/itemListElement/1/item'],['Add tomatoes.','Pan','/@graph/3']]);
});

test('only clips explicitly attached to recipe video evidence are timed; public video alone does not supply a recipe',()=>{
 const watch='https://www.youtube.com/watch?v=V9Hv8pj0Ty0';
 const recipe=parseRecipeJsonLd({...toast,video:{
  '@type':'VideoObject',name:'Tomato toast public recipe video',embedUrl:watch,duration:'PT2M',
  hasPart:[
   {'@type':'Clip',name:'Toast bread',startOffset:15,endOffset:36},
   {'@type':'Clip',name:'Top before serving',startOffset:61},
   {'@type':'Clip',name:'Beyond runtime',startOffset:130,endOffset:135},
   {'@type':'Clip',name:'Backward',startOffset:49,endOffset:14},
   {'@type':'HowToStep',name:'Not a clip',startOffset:48,endOffset:50},
   {'@type':'Clip',name:'Invalid typed end',startOffset:80,endOffset:'soon'},
  ]
 }},source);
 const video=recipe.media.find(x=>x.kind==='video');
 assert.deepEqual(video.chapters.map(x=>[x.title,x.startSeconds,x.endSeconds]),[['Toast bread',15,36],['Top before serving',61,null]]);
 assert.deepEqual(classifyRecipeSource('https://youtu.be/V9Hv8pj0Ty0?t=3s'),{kind:'youtube-video',url:watch});
 assert.equal(classifyRecipeSource('https://www.youtube.com/playlist?list=testing'),null);
 assert.equal(parseRecipeHtml(script({'@context':'https://schema.org','@type':'VideoObject',name:'Cooking video',url:watch}),watch),null);
});
test('malformed, misleading, commented, over-budget and unsafe URL inputs do not become imports',()=>{
 assert.equal(parseRecipeJsonLd({...toast,'@context':'https://not-schema.example/'},source),null);
 assert.equal(parseRecipeJsonLd({...toast,recipeInstructions:[]},source),null);
 assert.equal(parseRecipeJsonLd({...toast,recipeIngredient:['onion','']},source),null);
 assert.equal(parseRecipeJsonLd({...toast,recipeInstructions:[{text:'Unscoped, not a typed HowToStep.'}]},source),null);
 assert.equal(parseRecipeHtml('<!--'+script(toast)+'-->',source),null);
 assert.equal(parseRecipeHtml('a'.repeat(IMPORT_LIMITS.html+1),source),null);
 assert.equal(parseRecipeJsonLd({...toast,recipeIngredient:Array(IMPORT_LIMITS.items+1).fill('salt')},source),null);
 for(const unsafe of ['http://example.com','https://localhost','https://127.0.0.1','https://user@example.com','https://local.internal/r','javascript:alert(1)']){
  assert.equal(classifyRecipeSource(unsafe),null);
  assert.equal(parseRecipeJsonLd(toast,unsafe),null);
 }
 const uncovered=parseRecipeJsonLd({...toast,prepTime:'5 minutes',cookTime:'P2M',totalTime:'PT0S',image:['javascript:alert(1)']},source);
 assert.deepEqual(uncovered.timings,{prepSeconds:null,cookSeconds:null,totalSeconds:null});
 assert.deepEqual(uncovered.media,[]);
});

test('fully-qualified Recipe types work without dereferencing any context or script',()=>{
 const recipe=parseRecipeJsonLd({'@type':'https://schema.org/Recipe',name:'Plain title',recipeIngredient:'1 apple',recipeInstructions:'Slice the apple.'},source);
 assert.equal(recipe.steps[0].seconds,null);
 assert.equal(recipe.steps[0].text,'Slice the apple.');
});
