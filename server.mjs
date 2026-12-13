import {demoAsset} from './stir-next/local-demo.mjs';
import {examples as curatedExamples,video as curatedVideo} from './cloudflare-examples.mjs';
import {classifyRecipeSource} from './app/import-model.mjs';
import {importPublicSource} from './recipe-source.mjs';
import {discoverIngredients} from './ingredient-discovery.mjs';
import {analyzeVideo} from './video-analysis.mjs';
import {liveModels} from './app/trace.mjs';
import { createServer } from 'node:http';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const freeKey=process.env.STIR_PUBLIC_ORIGIN?null:process.env.GEMINI_FREE_API_KEY?.trim();
const configured = k=>!!k&&k!=='replace_me';
const pins = new Map();
async function smallJSON(req){
 let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>600)throw Error('payload');}
 return JSON.parse(body);
}
const model = process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-3.8-live';
const liveVersion = process.env.GEMINI_LIVE_API_VERSION==='v1alpha'?'v1alpha':'v1beta';
const modelValid=/^[a-zA-Z0-9._-]{3,80}$/.test(model);
const paths = {
  '/':'index.html','/round.css':'round.css','/round.mjs':'round.mjs','/shak.mjs':'shak.mjs','/usage.mjs':'usage.mjs',
  '/narration.mjs':'narration.mjs','/trace.mjs':'trace.mjs','/live.mjs':'live.mjs','/voice.mjs':'voice.mjs','/hybrid-voice.mjs':'hybrid-voice.mjs','/cook-navigation.mjs':'cook-navigation.mjs','/clip-inspection.mjs':'clip-inspection.mjs','/mic-worklet.js':'mic-worklet.js',
  '/recovery.mjs':'recovery.mjs','/demo-script.mjs':'demo-script.mjs','/demo-cost.mjs':'demo-cost.mjs',
  '/dish-shakshuka.webp':'dish-shakshuka.webp','/dish-guacamole.webp':'dish-guacamole.webp','/vivid-shakshuka.webp':'vivid-shakshuka.webp','/vivid-guacamole.webp':'vivid-guacamole.webp','/vivid-cookies.webp':'vivid-cookies.webp','/vivid-banana.webp':'vivid-banana.webp','/vivid-caprese.webp':'vivid-caprese.webp','/vivid-hummus.webp':'vivid-hummus.webp','/vivid-pesto.webp':'vivid-pesto.webp','/vivid-bruschetta.webp':'vivid-bruschetta.webp','/vivid-pancakes.webp':'vivid-pancakes.webp','/vivid-fruit.webp':'vivid-fruit.webp','/hero-banana.webp':'hero-banana.webp','/hero-bruschetta.webp':'hero-bruschetta.webp','/hero-caprese.webp':'hero-caprese.webp','/hero-cookies.webp':'hero-cookies.webp','/hero-fruit.webp':'hero-fruit.webp','/hero-hummus.webp':'hero-hummus.webp','/hero-pancakes.webp':'hero-pancakes.webp','/hero-pesto.webp':'hero-pesto.webp',
  '/visual.mjs':'visual.mjs','/capsicum.svg':'capsicum.svg','/capsicum-photo.jpg':'capsicum-photo.jpg',
  '/import-ui.mjs':'import-ui.mjs','/turn-language.mjs':'turn-language.mjs','/ingredient-photos.mjs':'ingredient-photos.mjs',
  ...Object.fromEntries(['black','herb','onion','garlic','paprika','salt','avocado','roma','white-onion','lime','sea-salt','parsley','olive-oil','egg','bread','parmesan','butter','canned-tomatoes','breakfast-sausage','sugar'].map(x=>['/photo-'+x+'.jpg','photo-'+x+'.jpg'])),
  '/ingredient-match.mjs':'ingredient-match.mjs',
  '/timer-audio.mjs':'timer-audio.mjs',
  ...Object.fromEntries(['en','hi','kn'].map(x=>['/audio/timer-'+x+'.wav','audio/timer-'+x+'.wav'])),
  '/countdown.mjs':'countdown.mjs',
  '/step-video.mjs':'step-video.mjs',
  '/pan.svg':'pan.svg','/prep.svg':'prep.svg','/wells.svg':'wells.svg',
  ...Object.fromEntries(['setup','prep','veg','spice','sauce','eggs','serve','tip','done'].map(x=>['/audio/'+x+'.m4a','audio/'+x+'.m4a']))
};
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',svg:'image/svg+xml',m4a:'audio/mp4',jpg:'image/jpeg',webp:'image/webp',wav:'audio/wav'};
let tokenTimes=[],importRunning=false,importAt=0,analysisRunning=false,analysisCount=0;
const eligibleVideos=new Map();
const out=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
const safePost=req=>localHost.test(req.headers.host??'') && req.method==='POST' && req.headers.origin===`http://${req.headers.host}` && req.headers['sec-fetch-site']!=='cross-site';
let publishedOrigin=null;
if(process.env.STIR_PUBLIC_ORIGIN){
 const candidate=new URL(process.env.STIR_PUBLIC_ORIGIN);
 if(candidate.protocol!=='https:'||candidate.username||candidate.password||candidate.port||candidate.pathname!=='/'||candidate.search||candidate.hash||localHost.test(candidate.host))throw Error('STIR_PUBLIC_ORIGIN must be one bare HTTPS origin.');
 publishedOrigin=candidate;
}
const safeImportPost=req=>safePost(req)||(publishedOrigin&&req.method==='POST'&&req.headers.origin===publishedOrigin.origin&&
  ((req.headers.host??'')===publishedOrigin.host||req.headers['x-forwarded-host']===publishedOrigin.host)&&
  req.headers['sec-fetch-site']!=='cross-site');

const security = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'microphone=(self), camera=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self' wss://generativelanguage.googleapis.com; img-src 'self' blob: https://upload.wikimedia.org https://thumb.wikimedia.org https://i.ytimg.com https://natashaskitchen.com https://www.natashaskitchen.com; media-src 'self'; frame-src https://www.youtube-nocookie.com; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const server=createServer(async(req,res)=>{
  for(const [name,value] of Object.entries(security))res.setHeader(name,value);
  let path;
  try { path=new URL(req.url,'http://stir.local').pathname; } catch {return out(res,400,{error:'Invalid request.'});}
  try {
    if((req.method==='GET'||req.method==='HEAD')&&(path==='/stir'||path.startsWith('/stir/'))){
      const asset=await demoAsset(path);
      if(!asset)return out(res,404,{error:'Not found.'});
      const [mime,body]=asset;
      const teaching=path==='/stir/teach'||path==='/stir/teach/';
      res.setHeader('Permissions-Policy',teaching?'microphone=(self), camera=(), geolocation=()':'microphone=(), camera=(), geolocation=()');
      res.setHeader('Content-Security-Policy',teaching?"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; font-src data:; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
      res.writeHead(200,{'Content-Type':mime+(typeof body==='string'?'; charset=utf-8':''),'Content-Length':Buffer.byteLength(body),'Cache-Control':'no-cache'});
      res.end(req.method==='HEAD'?undefined:body);
      return;
    }
    if(path==='/api/status' && req.method==='GET'){
      const local=modelValid&&localHost.test(req.headers.host??'');
      const profiles={free:local&&configured(freeKey),paid:false};
      const timerVoicePacks=(await Promise.all(['en','hi','kn'].map(async l=>{try{await access(new URL('./app/audio/timer-'+l+'.wav',import.meta.url));return l;}catch{return null;}}))).filter(Boolean);
      return out(res,200,{timerVoicePacks,gemini:profiles.free||profiles.paid,profiles,model:local?model:null,models:local?Array.from(new Set([model,...liveModels])):[],version:local?liveVersion:null,paidDisabledReason:'no-enforced-spending-cap',build:'video-guide',videoAnalysis:local&&configured(freeKey)&&process.env.STIR_ENABLE_VIDEO_ANALYSIS==='1'});
    }
    if(path==='/api/ingredient-photos'){
      if(!safeImportPost(req))return out(res,403,{error:'Start photo matching from the local Stir page.'});
      let input;try{input=await smallJSON(req);}catch{return out(res,400,{error:'Invalid ingredient list.'});}
      if(!Array.isArray(input?.ingredients)||input.ingredients.length>6||input.ingredients.some(x=>typeof x!=='string'||x.length>160))return out(res,400,{error:'Invalid ingredient list.'});
      return out(res,200,{photos:await discoverIngredients(input.ingredients)});
    }
    if(path==='/api/import'){
      if(!safeImportPost(req))return out(res,403,{error:'Open Stir on its configured site before importing.'});
      if(importRunning||Date.now()-importAt<1500)return out(res,429,{error:'Wait a moment before trying another import.'});
      let input;try{input=await smallJSON(req);}catch{return out(res,400,{error:'Provide one public recipe link.'});}
      if(typeof input?.url!=='string')return out(res,400,{error:'Provide one public recipe link.'});
      importRunning=true;importAt=Date.now();
      try{
       const source=classifyRecipeSource(input.url);
       const fixture=source?.url===curatedVideo?curatedExamples.get('https://natashaskitchen.com/easy-shakshuka-recipe/'):curatedExamples.get(source?.url);
       const result=fixture?{kind:'recipe',recipe:fixture}:await importPublicSource(input.url);
       if(result.kind==='video-preview'&&Number.isInteger(result.durationSeconds)&&result.durationSeconds>=30&&result.durationSeconds<=900){
        if(eligibleVideos.size>=30)eligibleVideos.delete(eligibleVideos.keys().next().value);
        eligibleVideos.set(result.videoId,result);
       }
       return out(res,200,result);
      }
      catch{return out(res,422,{error:'Stir could not read a public structured recipe or video here. Try the publisher’s written recipe, or use the source directly.'});}
      finally{importRunning=false;}
    }
    if(path==='/api/video-analysis'){
      if(!safePost(req)||process.env.STIR_ENABLE_VIDEO_ANALYSIS!=='1'||!configured(freeKey))return out(res,403,{error:'Video analysis needs an enabled local Free project.'});
      let input;try{input=await smallJSON(req);}catch{return out(res,400,{error:'Choose one video to analyze.'});}
      const video=eligibleVideos.get(input?.videoId);
      if (!video||input?.confirmed!==true)return out(res,400,{error:'Preview this public video first, then explicitly confirm analysis.'});
      if(analysisRunning||analysisCount>=3)return out(res,429,{error:'Stir’s three-attempt local analysis limit is reached or an analysis is already running.'});
      analysisRunning=true;analysisCount++;
      try{
       const recipe=await analyzeVideo(video,freeKey);
       if(!recipe)return out(res,422,{error:'Gemini did not return enough source-backed ingredients and steps. Stir will not guess.'});
       return out(res,200,{kind:'recipe',recipe});
      }catch(e){return out(res,502,{error:e.providerStatus===429?'The configured Free project reported a quota limit. No paid backup was used.':'Gemini could not analyze this video. No paid backup was used.'});}
      finally{analysisRunning=false;}
    }
    if(path==='/api/token'){
      if(!safePost(req))return out(res,403,{error:'Start Live from the local Stir page.'});
      let input;try{input=await smallJSON(req);}catch{return out(res,400,{error:'Invalid local cook profile request.'});}
      const {cook,profile}=input??{};
      const chosen=input?.model??model;
      if(![model,...liveModels].includes(chosen))return out(res,400,{error:'Choose a supported Live model.'});
      if(typeof cook!=='string'||!(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(cook))||!['free','paid'].includes(profile))return out(res,400,{error:'Choose a valid local cook profile.'});
      if(profile!=='free')return out(res,403,{error:'Paid voice is disabled: this build cannot enforce a hard spending cap.',kind:'paid-disabled'});
      const pinned=pins.get(cook);
      const key=freeKey;
      if(!modelValid||!configured(key))return out(res,503,{error:'This profile does not have a configured key. Stir will not use the other profile automatically.',kind:'not-configured'});
      if(!pinned&&pins.size>=512)return out(res,429,{error:'Too many local cooks. Restart this local preview.',kind:'local-throttle'});
      pins.set(cook,profile);
      tokenTimes=tokenTimes.filter(x=>Date.now()-x<60000);
      if(tokenTimes.length>=4)return out(res,429,{error:'Too many Live connections. Wait one minute or use browser voice.',kind:'local-throttle'});
      tokenTimes.push(Date.now());
      const now=Date.now();
      let token;try{token=await fetch(`https://generativelanguage.googleapis.com/${liveVersion}/auth_tokens`,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{'x-goog-api-key':key,'content-type':'application/json'},
        body:JSON.stringify({uses:1,expireTime:new Date(now+10*60000).toISOString(),newSessionExpireTime:new Date(now+60000).toISOString()})
      });}catch{return out(res,502,{error:'Gemini could not be reached. The reason is not known.',kind:'upstream-unreachable'});}
      if(!token.ok)return out(res,502,{error:`Gemini rejected the local configuration (HTTP ${token.status}). Check model/key access or use browser voice.`,providerStatus:token.status});
      const data=await token.json();
      if(typeof data.name!=='string')return out(res,502,{error:'Token could not be provisioned. Use browser voice.'});
      return out(res,200,{token:data.name,model:chosen,version:liveVersion});
    }
    if((req.method==='GET'||req.method==='HEAD')&&Object.hasOwn(paths,path)){
      const file=paths[path];
      let content=await readFile(fileURLToPath(new URL('./app/'+file,import.meta.url)));
      if(file==='index.html')content=Buffer.from(content.toString().replace('<div id="test-content">','<p><a href="/stir/">Try the new Stir cooking guide</a></p><div id="test-content">'));
      res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Content-Length':content.length,'Cache-Control':'no-cache'});
      res.end(req.method==='HEAD'?undefined:content);
      return;
    }
    return out(res,404,{error:'Not found.'});
  } catch { return out(res,502,{error:'This service is unavailable. Try browser voice or use the built-in guide.'}); }
});
server.listen(Number(process.env.PORT)||3000,process.env.BIND_HOST||'127.0.0.1',()=>console.log('Stir is ready on http://localhost:'+(Number(process.env.PORT)||3000)));
