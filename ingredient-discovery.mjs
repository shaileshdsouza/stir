import {cleanIngredientName,knownIngredientPhoto} from './app/ingredient-match.mjs';

const store=new Map();
let searches=0;
const licenses=/^(?:CC BY(?:-SA)? [234]\.0|CC0|Public domain|PDM)/i;
function plain(value){return String(value??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim().slice(0,140);}
function imageURL(value){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname))return null;u.search='';u.hash='';return u.href;}catch{return null;}}
const singular=x=>x.length>4?x.replace(/(ch|sh|ss|x|z|o)es$/,'$1').replace(/(?<!s)s$/,''):x;
const tokenise=s=>(s.toLowerCase().match(/[a-z0-9]+/g)??[]).map(singular);
export function selectIngredientPhoto(name,pages){
 const target=tokenise(name);if(!target.length)return null;
 for(const p of pages??[]){
  const data=p?.imageinfo?.[0], m=data?.extmetadata;
  const filename=String(p?.title??'').replace(/^File:/i,'').replace(/\.[a-z0-9]{2,5}$/i,'');
  const title=tokenise(filename);
  const hasExact=target.every((word,i)=>title[i]===word);
  const bad=/\b(?:cream|cake|pie|soup|salad|drink|logo|brand|poster|festival|cartoon|illustration|diagram|stamp|temple|church|cathedral|mosque|monument|building|skyline|mountain|lake|bridge|plantation|harvest|tree|factory|packaging)\b/i;
  const categories=plain(m?.Categories?.value);
  if (/\b(?:categories of buildings|architecture|churches|temples|skylines|cityscapes|monuments)\b/i.test(categories))continue;
  const exactCategory=categories.split('|').some(c=>tokenise(c).join(' ')===target.join(' '));
  const food=/\b(?:food|fruit|vegetable|culinary|cooking|spice|seed|meat|ingredient|grain|dairy|legume|herb|beans|garlic|pepper|eggs|milk|salt)\b/i;
  const credit=plain(m?.Artist?.value), licenseName=plain(m?.LicenseShortName?.value);
  const src=imageURL(data?.thumburl??data?.url);
  if(!hasExact||bad.test(filename)||(!exactCategory&&!food.test(categories))||!src||!/^image\/(?:jpeg|png|webp)$/.test(data?.mime??'')||!licenses.test(licenseName)||(!credit&&!/^(?:public domain|cc0|pdm)/i.test(licenseName)))continue;
  const source='https://commons.wikimedia.org/wiki/'+encodeURIComponent(p.title.replace(/ /g,'_'));
  return {title:name,alt:'Photo of '+name,src,credit:credit||'Wikimedia Commons contributor',licenseName,source};
 }
 return null;
}
async function findOne(name){
 const key=String(name).toLowerCase();
 if(store.has(key))return store.get(key);
 if(searches>=12)return null;searches++;
 try{
  const u=new URL('https://commons.wikimedia.org/w/api.php');
  u.search=new URLSearchParams({action:'query',generator:'search',gsrsearch:'intitle:"'+tokenise(name).join(' ')+'" filetype:bitmap',gsrnamespace:'6',gsrlimit:'7',prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:'400',format:'json',formatversion:'2',iiextmetadatafilter:'LicenseShortName|Artist|Categories'});
  const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(3500),headers:{'User-Agent':'Stir Recipe Preview/1.0 (public ingredient photo lookup)','Accept':'application/json'}});
  if(!r.ok)return null;
  const body=await r.text();if(body.length>750000)return null;
  const selected=selectIngredientPhoto(name,JSON.parse(body)?.query?.pages);
  if(store.size>=100)store.delete(store.keys().next().value);
  store.set(key,selected);return selected;
 }catch{return null;}
 finally{searches--;}
}
export async function discoverIngredients(values){
 return Promise.all(values.map(async input=>knownIngredientPhoto(input)??(cleanIngredientName(input)?await findOne(cleanIngredientName(input)):null)));
}
