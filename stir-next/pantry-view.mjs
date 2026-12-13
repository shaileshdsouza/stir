import {artwork,ingredientKey,pantry} from './pantry.mjs';
import {knownIngredientPhoto} from './ingredient-match.mjs';
import {line,swapName} from './plan.mjs';
const urls=new Map(),pending=new Map(),queue=[];
let running=0;
function processQueue(){
 while(queue.length&&running<2){
  const key=queue.shift();running++;
  fetch('/api/ingredient-image',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key}),signal:AbortSignal.timeout(30000)})
   .then(async r=>{
    if(!r.ok||r.headers.get('content-type')!=='image/jpeg')return;
    const url=URL.createObjectURL(await r.blob());urls.set(key,url);
    if(urls.size>180){const oldest=urls.keys().next().value;URL.revokeObjectURL(urls.get(oldest));urls.delete(oldest)}
    return url
   }).catch(()=>null).then(pending.get(key).resolve).finally(()=>{pending.delete(key);running--;processQueue()})
 }
}
function getImage(key){
 if(urls.has(key))return Promise.resolve(urls.get(key));
 if(!pending.has(key)){
  let resolve;const promise=new Promise(r=>resolve=r);
  pending.set(key,{resolve,promise});queue.push(key);processQueue()
 }
 return pending.get(key).promise
}
export function hydrate(page,done){
 for(const el of page.querySelectorAll('[data-pantry]')){
  const key=el.dataset.pantry;
  getImage(key).then(url=>{
   if(!el.isConnected)return;if(!url){done?.(false);return}
   const img=new Image();img.alt='';img.onload=()=>{el.replaceWith(img);done?.(true)};img.onerror=()=>done?.(false);img.src=url
  })
 }
}
export function itemKey(s,i){
 return ingredientKey(swapName(s,i)||(s.recipe.sample?(i===5?'canned tomatoes':s.recipe.ingredients[i][0]):line(s,i)))
}
// Uniform lighting, one shared sheet, identical crops for checklist and detail.
const plates=new Map(['olive oil','yellow onion','garlic','smoked paprika','ground cumin','canned tomatoes','egg','parsley','salt'].map((k,i)=>[k,i]));
function plate(cell){
 const left=(cell%3)*-100,top=Math.floor(cell/3)*-100;
 return '<span class="foodPlate" data-cell="'+cell+'"><img alt="" src="/ingredients/guide-food-32.webp" style="left:'+left+'%;top:'+top+'%"></span>'
}
export function thumb(s,i){
 const key=itemKey(s,i),a=artwork(key);
 if(plates.has(key))return plate(plates.get(key));
 if(a?.src)return '<img alt="" src="'+a.src+'">';
 if(a)return '<span class="dot pantry" aria-hidden="true" style="background-position:'+((a.square%4)*100/3)+'% '+(Math.floor(a.square/4)*100/3)+'%"></span>';
 const old=/^(?:unsalted butter|breakfast sausage|bread slices?|parmesan|roma tomatoes?|white onions?|red bell pepper|red capsicum|paprika|sweet paprika|sugar|granulated sugar|white sugar|sea salt|fine sea salt|table salt|iodized salt)$/.test(key)&&knownIngredientPhoto(key);
 if(old)return '<span class="photoInfo"><img alt="" src="'+old.src+'"><button type="button" data-a="credit:'+i+'" aria-label="Photo information for '+old.title+'" title="'+old.credit+'">i</button></span>';
 return '<span aria-hidden="true" class="dot pending" '+(key?'data-pantry="'+key+'"':'')+'>♧</span>'
}
export function otherNames(s,i){
 const key=itemKey(s,i),names=pantry[key];
 return names?.length?[key,...names].join(' · '):''
}
