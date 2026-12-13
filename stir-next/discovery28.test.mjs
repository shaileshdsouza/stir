import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const source=fs.readFileSync('discovery-server.mjs','utf8')
const groups=JSON.parse(fs.readFileSync('guide.mjs','utf8').split('const cuisines28=')[1].split(';')[0])
const [discover,budget,page,web]=Function('publisherUrl','publisherName','json2','loader','read2','parseRecipeHtml','signingKey','publicLink','publishers',source+';return [discover26,budget28,page28,web28]')(
 u=>new URL(u),h=>h.replace(/^www\./,''),(status,data)=>({status,...data}),get=>async(u,k,allowed)=>{assert.ok(allowed(u));return {url:u,body:await (await get(u.href,{signal:AbortSignal.timeout(3000)})).text()}},
 r=>r.text(),(body,url)=>body==='recipe'?{title:'Vegan laksa',sourceUrl:url,steps:[{text:'Stir.'}],ingredients:[{text:'Broth'}]}:null,()=> 'test',s=>s.startsWith('https:'),new Map([['known.com',true]]))
const env={VOICE_QUOTA:{getByName:()=>({fetch:async()=>({ok:true})})}}
test('Each browse category has a catalogue recipe with the network offline',async()=>{
 const names=Object.values(groups).flatMap(s=>s.split('|'))
 assert.equal(new Set(names).size,37)
 for(const name of names)assert.ok((await discover(name,async()=>{throw Error()})).results.length,name)
})
test('Rate cap is shared, bounded and resets',()=>{
 const kv=new Map();kv.put=kv.set
 for(let i=0;i<5;i++)assert.ok(budget(kv,i))
 assert.ok(!budget(kv,6));assert.ok(budget(kv,61000))
 kv.put('web',{day:0,used:60});assert.ok(!budget(kv,74000));assert.ok(budget(kv,86400000))
})
test('Exclude private, redirected, credentialed and parameterised addresses',async()=>{
 for(const addr of ['http://cook.com/pie/','https://127.0.0.1/pie','https://a@cook.com/pie','https://cook.com:111/pie','https://cook.local/pie','https://cook.com/../pie','https://cook.com/pie?secret','https://cook.com/wp-admin/'])assert.equal(page(addr),null,addr)
 assert.equal((await web({dish:'https://cook.com'},env)).status,400)
})
test('Google results never go to the publisher importer',async()=>{
 const calls=[]
 const r=await web({dish:'vegan laksa',mode:'google'},env,async(url,opts)=>{
  calls.push(url);assert.ok(JSON.parse(opts.body).tools[0].google_search)
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'answer'}]},groundingMetadata:{searchEntryPoint:{renderedContent:'<div>widget</div>'},groundingChunks:[{web:{uri:'https://ground.com/abc'}}]}}]})
 })
 assert.equal(calls.length,1);assert.equal(r.ground.answer,'answer')
})
test('On unavailable grounding, query new publishers and verify page content, dedup and preserve modifiers',async()=>{
 const calls=[]
 const r=await web({dish:'vegan laksa',mode:'google'},env,async(url,opts)=>{
  calls.push(url)
  if(url.includes('2.5-flash-lite'))return new Response('',{status:404})
  if(url.includes('3.5-flash-lite'))return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(['https://known.com/pie','https://newsite.com/laksa','https://newsite.com/soup','https://localhost/xx'])}]}}]})
  assert.ok(!opts.headers?.['x-goog-api-key'])
  if(url.includes('?s='))return new Response('<a href="/laksa/">bad</a><a href="/vegan-laksa/">good</a>')
  return new Response(url.endsWith('/vegan-laksa/')?'recipe':'missing')
 })
 assert.ok(r.fallback);assert.equal(r.results.length,1);assert.equal(r.results[0].url,'https://newsite.com/vegan-laksa/');assert.equal(calls.length,5)
})
test('Temporarily unavailable providers can recover, quota refusals are final',async()=>{
 let n=0
 const r=await web({dish:'vegan laksa'},env,async()=>++n===1?new Response('',{status:503}):Response.json({candidates:[{content:{parts:[{text:'[]'}]}}]}))
 assert.equal(n,2);assert.deepEqual(r.results,[])
 n=0
 const no=await web({dish:'vegan laksa'},env,async()=>{n++;return new Response('',{status:429})})
 assert.equal(n,1);assert.equal(no.code,'provider-429')
})
