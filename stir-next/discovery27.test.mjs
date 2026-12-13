import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cover} from './intent.mjs'
const src=fs.readFileSync(new URL('./discovery-server.mjs',import.meta.url),'utf8')
const [discover,sites,dish,index,hosts]=Function('publisherUrl','publisherName','json2','loader','searchUrls',src+';return [discover26,sites27,dish27,index26,sources26]')(
 u=>new URL(u),host=>host.replace(/^www\./,''),(status,data)=>({status,...data}),fetcher=>fetcher,(_,host)=>[new URL('https://'+host+'/tteokbokki-spicy/'),new URL('https://'+host+'/tteokbokki/comment-page-2/')]
)
const offline=async()=>{throw Error('offline')}
test('Exact session request and common variants match the same publishers',async()=>{
 for(const q of ['Find tteokboki recipe','Tteokbokki','떡볶이','tteok-bokki','tteok bokki','Ddukbokki','topokki','Korean spicy rice cakes','teokbokki','Tteokboki']){
  assert.equal(dish(q),'tteokbokki')
  const r=await discover(q,offline)
  assert.equal(r.responded,0);assert.equal(new Set(r.results.slice(0,4).map(x=>new URL(x.url).host)).size,4)
  assert.equal(r.results.length,6)
 }
})
test('One query per selected site, with no raw sentence and no comment pages',async()=>{
 const calls=[]
 const r=await discover('Find tteokboki recipe',async(u,kind,allowed)=>{
  calls.push(u.hostname)
  assert.equal(u.searchParams.get('s'),'tteokbokki')
  assert.ok(allowed(u));assert.ok(!allowed(new URL('https://elsewhere.invalid/?s=tteokbokki')))
  return {body:'mock'}
 })
 assert.deepEqual(calls,hosts.slice(6,10));assert.equal(r.responded,4)
 assert.equal(r.matched,'tteokbokki')
 assert.ok(!r.results.some(x=>x.url.includes('comment-page')))
})
test('Keep modifiers and distinct dishes',async()=>{
 for(const q of ['vegetarian tteokboki','vegan tteokbokki','non-spicy tteokbokki','gluten free tteokboki','tteokbokki without fish'])assert.equal((await discover(q,offline)).results.length,0)
 assert.equal((await discover('rosé tteokboki',offline)).results[0].title,'Rosé tteokbokki')
 assert.equal((await discover('rabokki',offline)).results[0].title,'Rabokki')
 assert.equal(dish('rice cakes'),'rice cakes')
 assert.equal((await discover('https://example.net',offline)).status,400)
})
test('Source routing preserves the original Indian route and targets specialist cuisines',async()=>{
 assert.equal(hosts.length,28);assert.equal(index.length,67)
 for(const [q,i] of [['ramen',11],['pad thai',12],['mapo tofu',10],['bulgogi',6],['bibimbap',6]])assert.equal(sites(q,false)[0],i)
 assert.deepEqual(sites('dosa',true),[0,1,2,3])
 for(const q of ['paneer butter masala','masala dosa','hummus'])assert.ok((await discover(q,offline)).results.length)
})
test('Publisher photos must match the recipe origin',()=>{
 for(const site of hosts.slice(6)){
  const sourceUrl='https://'+site+'/dish/',url=sourceUrl+'food.webp'
  assert.equal(cover({sourceUrl,media:[{kind:'image',url}]}),url)
  assert.equal(cover({sourceUrl,media:[{kind:'image',url:'https://elsewhere.invalid/foo.jpg'}]}),'')
 }
})
