import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {parseRecipeHtml} from './app/import-model.mjs';

const blocked=[[0,0],[10,10],[100,100],[127,127],[169,169],[172,172],[192,192],[198,198],[203,203],[224,255]];
export function isPublicIPv4(address){
 const a=String(address).split('.').map(Number);
 if(a.length!==4||a.some(x=>!Number.isInteger(x)||x<0||x>255))return false;
 const [x,y,z]=a;
 if(x===100)return y<64||y>127;
 if(x===169)return y!==254;
 if(x===172)return y<16||y>31;
 if(x===192)return y!==168&&!(y===0&&(z===0||z===2))&&!(y===88&&z===99);
 if(x===198)return y!==18&&y!==19&&!(y===51&&z===100);
 if(x===203)return !(y===0&&z===113);
 return !blocked.some(([low,high])=>x>=low&&x<=high);
}
export function safeRecipeURL(raw){
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1200||!/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/i.test(u.hostname)||/^\d+(?:\.\d+)+$/.test(u.hostname)||/\.(?:local|localhost|internal|lan|test|invalid|example|onion)$/i.test(u.hostname))throw Error('Use a public HTTPS recipe or video link.');
 u.hash='';return u;
}
const MAX=3_500_000;
async function page(u, signal){
 const {address}=await lookup(u.hostname,{family:4});
 if(!isPublicIPv4(address))throw Error('The source is not publicly reachable.');
 return new Promise((resolve,reject)=>{
  const req=request(u,{agent:false,signal,lookup:(_,opt,cb)=>opt.all?cb(null,[{address,family:4}]):cb(null,address,4),headers:{'User-Agent':'Stir Recipe Preview/1.0','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'}},res=>{
   const status=res.statusCode;
   if(status>=300&&status<400){res.resume();return resolve({redirect:res.headers.location});}
   if(status!==200||!/^text\/html|^application\/xhtml\+xml/i.test(String(res.headers['content-type']??''))||Number(res.headers['content-length'])>MAX){res.resume();return reject(Error('The source did not return a readable recipe page.'));}
   let size=0;const parts=[];
   res.on('data',chunk=>{size+=chunk.length;if(size>MAX){req.destroy(Error('The source page is too large.'));return;}parts.push(chunk);});
   res.on('end',()=>resolve({html:Buffer.concat(parts).toString('utf8')}));
   res.on('error',reject);
  });
  req.on('error',reject);req.end();
 });
}
const youtubeId=u=>{
 const id=u.hostname==='youtu.be'?u.pathname.split('/')[1]:['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)?(u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1]):null;
 return id??null;
};
export function recipeCandidates(description){
 const links=[];
 for(const line of String(description??'').slice(0,18000).split(/\r?\n/)){
  // Follow only links explicitly published as the recipe, not store, channel or social links.
  if(!/\b(?:recipe|ingredients and instructions)\b/i.test(line)||/\b(?:subscribe|more recipes|other recipes|cookbook|buy|shop)\b/i.test(line))continue;
  for(const match of line.matchAll(/https:\/\/[^\s<>"'”]+/g)){
   try{
    const u=safeRecipeURL(match[0].replace(/[),.;!?]+$/,''));
    if(u.pathname==='/'||youtubeId(u)||/(?:^|\.)(?:amazon\.[a-z.]+|amzn\.to|amzlink\.to|facebook\.com|instagram\.com|tiktok\.com|pinterest\.com|youtu\.be|youtube\.com)$/i.test(u.hostname))continue;
    if(!links.includes(u.href))links.push(u.href);
   }catch{}
   if(links.length===3)return links;
  }
 }
 return links;
}
export function parseRecipeDescription(description,sourceUrl,title){
 const text=String(description??'').slice(0,18000), lines=text.split(/\r?\n/);
 let mode=null,ordered=1;const ingredients=[],steps=[];
 for(const l of lines){
  const line=l.trim();if(!line)continue;
  if(/^ingredients:?$/i.test(line)){if(mode||ingredients.length)return null;mode='ingredients';continue;}
  if(/^(?:directions|instructions|method|steps):?$/i.test(line)){if(mode!=='ingredients')return null;mode='steps';continue;}
  if(mode==='ingredients'){
   const item=line.replace(/^[-*•]\s*/,'');
   if(!/^(?:[0-9¼½¾⅓⅔⅛]|salt to taste|pepper to taste)\s*[^\n]*[a-z\p{L}]/iu.test(item)||/^https?:/i.test(item)||item.length>220||ingredients.length>=24)return null;
   ingredients.push({text:item});
  }else if(mode==='steps'){
   const m=line.match(/^(?:step +)?(\d+)[.):]\s*(\S.{7,400})$/i);
   if(!m){if(steps.length>=2)break;return null;}
   if(Number(m[1])!==ordered++||steps.length>=24||m[2].includes('http'))return null;
   steps.push({title:'Step '+m[1],text:m[2],seconds:null});
  }
 }
 if(ingredients.length<2||steps.length<2)return null;
 return {sourceKind:'publisher-video-description',sourceUrl,title,ingredients,steps,media:[]};
}
const mediaForVideo=video=>({kind:'video',url:video.sourceUrl,title:video.title,chapters:video.chapters,evidence:'Publisher video-description chapters; footage not independently reviewed'});
export function bindVideoRecipe(recipe,video){
 if(!recipe||!video||!Array.isArray(recipe.media))return null;
 const match=recipe.media.find(m=>m.kind==='video'&&youtubeId(new URL(m.url))===video.videoId);
 if(!match)return null;
 return {...recipe,videoEntry:video.sourceUrl,media:[{...match,...mediaForVideo(video),chapters:match.chapters?.length?match.chapters:video.chapters},...recipe.media.filter(x=>x!==match)]};
}
function outerObject(html,key){
 const marker=key+' = ',i=html.indexOf(marker);if(i<0)return null;
 const text=html.slice(i+marker.length);let depth=0,string=false,escape=false;
 for(let j=0;j<text.length;j++){
  const ch=text[j];
  if(string){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')string=false;continue;}
  if(ch==='"')string=true;
  else if(ch==='{')depth++;
  else if(ch==='}'&&--depth===0){try{return JSON.parse(text.slice(0,j+1));}catch{return null;}}
 }
 return null;
}
export function parsePublicVideo(html,id,{details=false}={}){
 const d=outerObject(html,'ytInitialPlayerResponse')?.videoDetails;
 if(!d||d.videoId!==id||typeof d.title!=='string')return null;
 const description=typeof d.shortDescription==='string'?d.shortDescription.slice(0,18000):'';
 const duration=Number(d.lengthSeconds)||null;const chapters=[];
 for(const line of description.split(/\r?\n/)){
  const m=line.match(/^\s*[-•]?\s*((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\s*(?:[-–—|]\s*)?(.+?)\s*$/);
  if(!m)continue;
  const start=m[1].split(':').reduce((a,n)=>a*60+Number(n),0);
  if((chapters.at(-1)?.startSeconds??-1)>=start||duration&&start>=duration)continue;
  chapters.push({title:m[2].slice(0,120),startSeconds:start});if(chapters.length===30)break;
 }
 // Publisher chapters indicate positions, not independently reviewed footage or extracted steps.
 const usable=chapters.length>=3&&chapters[0].startSeconds===0?chapters.map((c,i)=>({...c,endSeconds:chapters[i+1]?.startSeconds??duration})): [];
 return {kind:'video-preview',title:d.title.slice(0,150),videoId:id,sourceUrl:'https://www.youtube.com/watch?v='+id,durationSeconds:duration,chapters:usable,...(details?{description}: {})};
}
async function followPublic(u,signal){
 let url=u;
 for(let n=0;n<=2;n++){
  const result=await page(url,signal);
  if(result.redirect){url=safeRecipeURL(new URL(result.redirect,url).href);continue;}
  return {url,html:result.html};
 }
 throw Error('The source redirected too many times.');
}
export async function importPublicSource(raw){
 let url=safeRecipeURL(raw),id=youtubeId(url);
 if(id&&!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error('This YouTube link is not a single public video.');
 if(id)url=safeRecipeURL('https://www.youtube.com/watch?v='+id);
 const signal=AbortSignal.timeout(12000);
 const {url:resolved,html}=await followPublic(url,signal);
 if(id){
  const full=parsePublicVideo(html,id,{details:true});
  if(!full)return {kind:'video-preview',title:'Source video',sourceUrl:url.href,videoId:id,chapters:[]};
  const {description,...video}=full;
  for(const candidate of recipeCandidates(description)){
   try{
    const linked=await followPublic(safeRecipeURL(candidate),AbortSignal.any([signal,AbortSignal.timeout(3500)]));
    const recipe=bindVideoRecipe(parseRecipeHtml(linked.html,linked.url.href),video);
    if(recipe)return {kind:'recipe',recipe};
   }catch{}
  }
  const authored=parseRecipeDescription(description,video.sourceUrl,video.title);
  if(authored)return {kind:'recipe',recipe:{...authored,videoEntry:video.sourceUrl,media:[mediaForVideo(video)]}};
  return video;
 }
 const recipe=parseRecipeHtml(html,resolved.href);
 if(recipe)return {kind:'recipe',recipe};
 throw Error('No readable structured recipe was found. Try the publisher’s written recipe page.');
}
