import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../cloudflare-worker.mjs';

const origin='https://stir.example';
const env={ASSETS:{fetch:async()=>new Response('<main>Stir<input id="import-url"><!-- hosted-import-note --></main>',{headers:{'content-type':'text/html'}})}};
const invoke=(path,options={})=>worker.fetch(new Request(origin+path,options),env);
const post=(path,data,from=origin)=>invoke(path,{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(data)});

test('hosted preview is clearly labeled, keyless, and blocks unrelated asset paths',async()=>{
 const page=await invoke('/');
 const body=await page.text();
 assert.match(body,/This preview supports the two examples below/);
 assert.match(body,/aria-describedby="hosted-import-note"/);
 assert.doesNotMatch(body,/Hosted demo|<!-- hosted-import-note -->/);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal((await (await invoke('/api/status')).json()).gemini,false);
 for(const path of ['/api/token','/api/video-analysis'])assert.equal((await invoke(path)).status,403);
 for(const path of ['/import-model.mjs','/.env','/cloudflare-examples.mjs'])assert.equal((await invoke(path)).status,404);
});

test('hosted imports are limited to two reviewed examples and stay same-origin',async()=>{
 for(const [url,n,s] of [['https://youtu.be/QOUd3lvuhMM',12,5],['https://natashaskitchen.com/best-guacamole-recipe/',7,3]]){
  const response=await post('/api/import',{url});
  assert.equal(response.status,200);
  const {recipe}=await response.json();
  assert.equal(recipe.ingredients.length,n);
  assert.equal(recipe.steps.length,s);
 }
 for(const url of ['https://publisher.example/foo','https://natashaskitchen.com/other-recipe/','https://www.youtube.com/watch?v=gwARagISNxU'])assert.equal((await post('/api/import',{url})).status,422);
 assert.equal((await post('/api/import',{url:'https://youtu.be/QOUd3lvuhMM'},'https://different.example')).status,403);
 const photo=await (await post('/api/ingredient-photos',{ingredients:['1/2 tsp salt']})).json();
 assert.equal(photo.photos[0].src,'/photo-salt.jpg');
});
