import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {parseRecipeHtml} from './app/import-model.mjs';
import {safeRecipeURL,youtubeId,parsePublicVideo,recipeCandidates,bindVideoRecipe,parseRecipeDescription,mediaForVideo} from './recipe-source-model.mjs';
export {safeRecipeURL,parsePublicVideo,recipeCandidates,bindVideoRecipe,parseRecipeDescription} from './recipe-source-model.mjs';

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
