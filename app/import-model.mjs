// Bounded, deterministic parser for authored Schema.org Recipe metadata. No network/DOM access.
export const IMPORT_LIMITS=Object.freeze({html:2_000_000,json:240_000,scripts:32,nodes:1800,depth:20,items:72,steps:48,media:8,chapters:40});
const asArray=value=>Array.isArray(value)?value:value==null?[]:[value];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const read=(node,key)=>object(node)&&Object.hasOwn(node,key)?node[key]:undefined;
const ownType=(node,type,scoped)=>{
 const values=asArray(read(node,'@type'));
 return values.length<=8&&values.some(t=>t===('https://schema.org/'+type)||t===('http://schema.org/'+type)||((t===type||t==='schema:'+type)&&scoped));
};
const schemaContext=value=>{
 const values=asArray(value);
 return values.length<=8&&values.some(v=>typeof v==='string'&&/^https?:\/\/(?:www\.)?schema\.org\/?$/i.test(v)||
   object(v)&&[read(v,'@vocab'),read(v,'schema')].some(x=>typeof x==='string'&&/^https?:\/\/(?:www\.)?schema\.org\/?$/i.test(x)));
};
const publicLink=(value,base)=>{
 if(typeof value!=='string'||value.length>2048||/[\u0000-\u0020\u007f]/.test(value.trim()))return null;
 let u;try{u=base?new URL(value.trim(),base):new URL(value.trim());}catch{return null;}
 const host=u.hostname.toLowerCase().replace(/\.$/,'');
 if(u.protocol!=='https:'||u.username||u.password||u.port||!/^[a-z0-9](?:[a-z0-9.-]+)?\.[a-z][a-z0-9-]*$/i.test(host)||
  /(?:^|\.)(?:local|localhost|test|invalid|internal|lan|home|onion)$/i.test(host))return null;
 return u.href;
};
const yt=['youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','youtu.be'];
export function classifyRecipeSource(value){
 const url=publicLink(value);
 if(!url)return null;
 const u=new URL(url),host=u.hostname.replace(/\.$/,'');
 if(!yt.includes(host))return {kind:'recipe-page',url};
 let id=host==='youtu.be'?u.pathname.split('/').filter(Boolean)[0]:u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1];
 if(!/^[A-Za-z0-9_-]{11}$/.test(id??''))return null;
 return {kind:'youtube-video',url:'https://www.youtube.com/watch?v='+id};
}
const namedEntities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',frac12:'½',frac14:'¼',frac34:'¾',ndash:'–',mdash:'—'};
function text(value,max=700){
 if(typeof value!=='string'||value.length>max*3)return null;
 const chars=value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,11});/gi,(whole,name)=>{
  const lc=name.toLowerCase();
  if(lc.startsWith('#')){
   const n=lc.startsWith('#x')?Number.parseInt(lc.slice(2),16):Number(lc.slice(1));
   return Number.isInteger(n)&&n>31&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';
  }
  return Object.hasOwn(namedEntities,lc)?namedEntities[lc]:whole;
 });
 // Data remains plain text even when a publisher embeds formatting.
 const result=chars.replace(/<!--[\s\S]*?-->/g,' ').replace(/<\/?[a-z][^>]{0,240}>/gi,' ')
  .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim();
 return result&&result.length<=max&&!/[<>]/.test(result)?result:null;
}
const field=(node,key,max)=>text(read(node,key),max);
function duration(value){
 if(typeof value!=='string'||value.length>28)return null;
 // Only explicit fixed lengths; months/years are neither seconds nor useful in a cook.
 const m=value.match(/^P(?:(\d{1,2})D)?(?:T(?:(\d{1,4})H)?(?:(\d{1,4})M)?(?:(\d{1,5})(?:\.(\d{1,3}))?S)?)?$/);
 if(!m||m.slice(1).every(x=>x===undefined)||value.endsWith('T'))return null;
 const seconds=(Number(m[1]??0)*24+Number(m[2]??0))*3600+Number(m[3]??0)*60+Number(m[4]??0)+(m[5]?Number('0.'+m[5]):0);
 return seconds>0&&seconds<=7*86400?seconds:null;
}
const safeOffset=value=>(typeof value==='number'||typeof value==='string'&&/^\d{1,5}(?:\.\d{1,3})?$/.test(value))&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=86400?Number(value):null;
const portion=value=>{
 if(typeof value==='string')return text(value,220);
 if(typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=10000)return String(value);
 return null;
};
function pacedList(value,max){
 const items=asArray(value);
 if(items.length>max)return null;
 const positioned=items.map((value,index)=>({value,index,position:read(value,'position')}));
 return positioned.length>1&&positioned.every(x=>Number.isSafeInteger(x.position)&&x.position>0)&&new Set(positioned.map(x=>x.position)).size===positioned.length
  ?positioned.sort((a,b)=>a.position-b.position):positioned;
}
const typeScope=(value,parent)=>read(value,'@context')===undefined?parent:schemaContext(read(value,'@context'));
const pathKey=(key,path)=>path+'/'+key;
function parseDocument(doc,sourceUrl,prefix){
 const budget={nodes:IMPORT_LIMITS.nodes,left:()=>--budget.nodes>=0};
 const identifiers=new Map(), candidates=[], main=[];
 const urlId=id=>{
  if(typeof id!=='string'||id.length>1024||/[\u0000-\u0020]/.test(id))return null;
  try{return new URL(id,sourceUrl).href;}catch{return null;}
 };
 function index(value,path='',scope=false,depth=0,primary=false){
  if(depth>IMPORT_LIMITS.depth||!budget.left())return;
  if(Array.isArray(value)){if(value.length>IMPORT_LIMITS.items)return;value.forEach((item,i)=>index(item,pathKey(i,path),scope,depth+1,primary));return;}
  if(!object(value))return;
  const scoped=typeScope(value,scope),id=urlId(read(value,'@id'));
  if(id&&Object.keys(value).length>1&&!identifiers.has(id))identifiers.set(id,{value,path,scope:scoped});
  if(ownType(value,'Recipe',scoped))candidates.push({value,path,scope:scoped,primary});
  if(read(value,'@graph')!==undefined)index(value['@graph'],pathKey('@graph',path),scoped,depth+1,false);
  if(read(value,'mainEntity')!==undefined){const v=value.mainEntity;main.push(urlId(read(v,'@id')));index(v,pathKey('mainEntity',path),scoped,depth+1,true);}
 }
 index(doc,prefix);
 if(budget.nodes<0)return null;
 function resolve(value,path,scope){
  if(!object(value))return {value,path,scope};
  const entry=Object.keys(value).length===1?identifiers.get(urlId(read(value,'@id'))):null;
  return entry??{value,path,scope:typeScope(value,scope)};
 }
 function unpack(value,path,scope,keys,limit,depth=0){
  if(depth>IMPORT_LIMITS.depth||!budget.left())return null;
  const v=resolve(value,path,scope);value=v.value;path=v.path;scope=v.scope;
  if(value==null)return [];
  if(Array.isArray(value)){
   const list=pacedList(value,limit);if(!list)return null;
   const result=[];
   for(const item of list){const found=unpack(item.value,pathKey(item.index,path),scope,keys,limit,depth+1);if(found===null)return null;result.push(...found);if(result.length>limit)return null;}
   return result;
  }
  if(object(value)){
   for(const key of keys)if(ownType(value,'ListItem',scope)&&key==='item'||ownType(value,'ItemList',scope)&&key==='itemListElement'){
    const nested=read(value,key);if(nested!==undefined)return unpack(nested,pathKey(key,path),scope,keys,limit,depth+1);
   }
  }
  return [{value,path,scope}];
 }
 function extractIngredients(node,path,scope){
  const located=unpack(read(node,'recipeIngredient'),pathKey('recipeIngredient',path),scope,['item','itemListElement'],IMPORT_LIMITS.items);
  if(!located?.length)return null;
  const result=[];
  for(const r of located){
   let ingredient=text(r.value,600);
   if(!ingredient&&ownType(r.value,'PropertyValue',r.scope)){
    const n=field(r.value,'name',180),value=portion(read(r.value,'value')),unit=field(r.value,'unitText',50);
    if(n)ingredient=[value,unit,n].filter(Boolean).join(' ');
   }
   // Do not silently omit an ingredient from a cookbook import.
   if(!ingredient)return null;
   result.push({text:ingredient,sourcePath:r.path});
  }
  return result;
 }
 function extractSteps(value,path,scope,section=null,depth=0){
  if(depth>IMPORT_LIMITS.depth||!budget.left())return null;
  const items=unpack(value,path,scope,['item','itemListElement'],IMPORT_LIMITS.steps);
  if(!items?.length)return null;
  const out=[];
  for(const r of items){
   const x=r.value;
   if(ownType(x,'HowToSection',r.scope)){
    const nested=read(x,'itemListElement')??read(x,'steps');
    const key=read(x,'itemListElement')===undefined?'steps':'itemListElement';
    const more=extractSteps(nested,pathKey(key,r.path),r.scope,field(x,'name',160)??section,depth+1);
    if(more===null)return null;
    out.push(...more);
   }else{
    const narrative=typeof x==='string'?text(x,1500):ownType(x,'HowToStep',r.scope)?field(x,'text',1500):null;
    if(!narrative)return null;
    out.push({title:field(x,'name',160),text:narrative,section,
     seconds:duration(read(x,'performTime')),sourcePath:r.path,media:extractMedia(x,r.path,r.scope,'HowToStep')});
   }
   if(out.length>IMPORT_LIMITS.steps)return null;
  }
  return out;
 }
 const explicitUrl=(node,fields)=>fields.map(k=>publicLink(read(node,k),sourceUrl)).find(Boolean)??null;
 function clipRows(video,scope,seconds,path){
  const raw=pacedList(read(video,'hasPart'),IMPORT_LIMITS.chapters);
  if(!raw)return [];
  const out=[];
  for(const item of raw){
   const r=resolve(item.value,pathKey(item.index,path),scope),clip=r.value;
   if(!ownType(clip,'Clip',r.scope))continue;
   const title=field(clip,'name',160),startSeconds=safeOffset(read(clip,'startOffset'));
   const endField=read(clip,'endOffset'),endSeconds=endField===undefined?null:safeOffset(endField);
   if(!title||startSeconds===null||endField!==undefined&&endSeconds===null||endSeconds!==null&&endSeconds<=startSeconds||
    seconds!==null&&(startSeconds>=seconds||endSeconds!==null&&endSeconds>seconds)||out.some(x=>x.startSeconds===startSeconds))continue;
   out.push({title,startSeconds,endSeconds,url:explicitUrl(clip,['url']),sourcePath:r.path,evidence:'Schema.org VideoObject.hasPart Clip'});
  }
  return out;
 }
 function extractMedia(node,path,scope,subject='Recipe'){
  const output=[];
  for(const [fieldName,kind,schemaType] of [['image','image','ImageObject'],['video','video','VideoObject']]){
   const items=pacedList(read(node,fieldName),IMPORT_LIMITS.media);if(!items)continue;
   for(const item of items){
    if(output.length>=IMPORT_LIMITS.media)return output;
    let {value,path:sourcePath,scope:scoped}=resolve(item.value,pathKey(item.index,pathKey(fieldName,path)),scope);
    const stringImage=kind==='image'&&typeof value==='string';
    if(!stringImage&&!ownType(value,schemaType,scoped))continue;
    const url=stringImage?publicLink(value,sourceUrl):explicitUrl(value,['contentUrl','embedUrl','url']);
    if(!url||output.some(x=>x.url===url))continue;
    const seconds=kind==='video'?duration(read(value,'duration')):null;
    output.push({kind,url,title:field(value,'name',160),durationSeconds:seconds,chapters:kind==='video'?clipRows(value,scoped,seconds,pathKey('hasPart',sourcePath)):[],
     sourcePath,evidence:'Schema.org '+subject+'.'+fieldName+' (metadata only)'});
   }
  }
  return output;
 }
 candidates.sort((a,b)=>Number(b.primary||main.includes(urlId(read(b.value,'@id')))&&!!urlId(read(b.value,'@id')))-Number(a.primary||main.includes(urlId(read(a.value,'@id')))&&!!urlId(read(a.value,'@id'))));
 for(const {value:node,path,scope} of candidates){
  const title=field(node,'name',180);
  if(!title)continue;
  const ingredients=extractIngredients(node,path,scope);
  const steps=extractSteps(read(node,'recipeInstructions'),pathKey('recipeInstructions',path),scope);
  if(!ingredients||!steps)continue;
  return {title,sourceUrl,sourceKind:'schema.org/Recipe',sourcePath:path||'/',ingredients,steps,media:extractMedia(node,path,scope),
   timings:{prepSeconds:duration(read(node,'prepTime')),cookSeconds:duration(read(node,'cookTime')),totalSeconds:duration(read(node,'totalTime'))}};
 }
 return null;
}
export function parseRecipeJsonLd(doc,sourceUrl){
 const source=classifyRecipeSource(sourceUrl);
 if(!source)return null;
 return parseDocument(doc,source.url,'');
}
export function parseRecipeHtml(html,sourceUrl){
 const source=classifyRecipeSource(sourceUrl);
 if(!source||typeof html!=='string'||html.length>IMPORT_LIMITS.html)return null;
 const sanitized=html.replace(/<!--[\s\S]*?-->/g,' ');
 const scripts=sanitized.matchAll(/<script\b([^>]{0,2000})>([\s\S]*?)<\/script\s*>/gi);
 let i=0;
 for(const [,attrs,script] of scripts){
  if(i>=IMPORT_LIMITS.scripts)break;
  const type=attrs.match(/(?:^|\s)type\s*=\s*(?:"([^"]{0,120})"|'([^']{0,120})'|([^\s]{1,120}))/i);
  if(!type||String(type[1]??type[2]??type[3]).split(';')[0].trim().toLowerCase()!=='application/ld+json')continue;
  const index=i++;
  if(script.length>IMPORT_LIMITS.json)continue;
  let doc;try{doc=JSON.parse(script.trim());}catch{continue;}
  const recipe=parseDocument(doc,source.url,'/script['+index+']');
  if(recipe)return recipe;
 }
 return null;
}
