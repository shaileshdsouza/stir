import test from 'node:test';
import assert from 'node:assert/strict';
import {importHostedSource} from '../cloudflare-recipe-import.mjs';
const page='https://natashaskitchen.com/moms-chicken-fettuccine-alfredo/';
const id='LPPcNPdq_j4',youtube='https://www.youtube.com/watch?v='+id;
const html=(body,status=200,more={})=>new Response(body,{status,headers:{'content-type':'text/html',...more}});
const json=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
const recipe=(v=id)=>'<script type="application/ld+json">'+JSON.stringify({
 '@context':'https://schema.org','@type':'Recipe',name:'Chicken Fettuccine Alfredo',
 recipeIngredient:['1 onion','2 cups cream'],recipeInstructions:[{'@type':'HowToStep',text:'Cook the pasta until tender.'},{'@type':'HowToStep',text:'Fold the pasta through the cream sauce.'}],
 video:{'@type':'VideoObject',name:'Chicken Fettuccine Alfredo',embedUrl:'https://www.youtube.com/embed/'+v},
})+'</script>';
const player=description=>'<script>var ytInitialPlayerResponse = '+JSON.stringify({videoDetails:{title:'Chicken Fettuccine Alfredo',videoId:id,lengthSeconds:'400',shortDescription:description}})+';</script>';

test('loads fresh structured recipe metadata and drops URL tracking',async()=>{
 const calls=[];
 const result=await importHostedSource(page+'?source=test#recipe',async (url,options)=>{calls.push(url);assert.equal(options.redirect,'manual');return html(recipe());});
 assert.deepEqual(calls,[page]);
 assert.equal(result.recipe.steps.length,2);
 assert.equal(result.recipe.media[0].url,'https://www.youtube.com/embed/'+id);
});
test('imports a fresh YouTube link only when publisher recipe corroborates video',async()=>{
 const calls=[];
 const fetcher=async url=>{calls.push(url);return url===youtube?html(player('Full recipe: '+page)):html(recipe());};
 const result=await importHostedSource('https://youtu.be/'+id,fetcher);
 assert.deepEqual(calls,[youtube,page]);
 assert.equal(result.kind,'recipe');
 assert.equal(result.recipe.videoEntry,youtube);
});
test('tries official video metadata and a publisher recipe with exact video match when watch HTML has no description',async()=>{
 const expectedTitle="Moms Chicken Fettuccine Alfredo";
 const calls=[];
 const result=await importHostedSource(youtube,async url=>{
  calls.push(url);
  if(url===youtube)return html('no player response');
  if(url.startsWith('https://www.youtube.com/oembed?'))return json({title:expectedTitle,author_name:"Natasha's Kitchen"});
  if(url===page)return html(recipe());
  throw Error('Unexpected request');
 });
 assert.equal(calls.length,3);
 assert.equal(result.recipe.videoEntry,youtube);
});
test('declines sources and redirects outside approved publishers without fetching the destination',async()=>{
 const calls=[];
 await assert.rejects(importHostedSource('https://unlisted.example/recipe/',async u=>{calls.push(u);throw Error('Unexpected request');}),/isn’t supported/);
 await assert.rejects(importHostedSource(page,async u=>{calls.push(u);return html(null,302,{location:'https://unlisted.example/recipe/'});}),/could not read/);
 assert.deepEqual(calls,[page]);
});
test('never invents steps when YouTube recipe linkage cannot be verified',async()=>{
 const result=await importHostedSource(youtube,async url=>{
  if(url===youtube)return html(player('Full recipe: '+page));
  if(url.startsWith('https://www.youtube.com/oembed'))return json({title:'Chicken Fettuccine',author_name:'Unrecognized creator'});
  return html(recipe('abcdefghijk'));
 });
 assert.equal(result.kind,'video-preview');
 assert.equal(result.videoId,id);
 assert.equal(result.recipe,undefined);
});
test('uses an exact primary publisher video when a verified recipe omits Recipe.video',async()=>{
 const jsonRecipe=recipe().replace(/,"video":\{[^{}]*\}/,'');
 const provided='<head><meta property="og:video" content="https://www.youtube.com/embed/'+id+'"></head>'+jsonRecipe;
 const result=await importHostedSource(youtube,async url=>url===youtube?html(player('Full recipe: '+page)):html(provided));
 assert.equal(result.recipe.videoEntry,youtube);
});
