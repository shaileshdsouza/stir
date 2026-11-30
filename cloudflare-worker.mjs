import {importHostedSource} from './cloudflare-recipe-import.mjs';
import {hostedVoice,liveMetadata,hostedToken,hostedRemaining,paidEnabled,paidAutoEnabled} from './cloudflare-live.mjs';
export {StirVoiceQuota} from './cloudflare-live.mjs';
import {examples,video} from './cloudflare-examples.mjs';
import {classifyRecipeSource} from './app/import-model.mjs';
import {knownIngredientPhoto} from './app/ingredient-match.mjs';

const H={
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin',
 'Permissions-Policy':'microphone=(self), camera=(), geolocation=()',
 'Content-Security-Policy':"default-src 'self'; connect-src 'self' wss://generativelanguage.googleapis.com; img-src 'self' blob: https://upload.wikimedia.org https://thumb.wikimedia.org https://i.ytimg.com https://natashaskitchen.com https://www.natashaskitchen.com https://recipetineats.com https://www.recipetineats.com https://sallysbakingaddiction.com https://www.sallysbakingaddiction.com https://loveandlemons.com https://www.loveandlemons.com https://budgetbytes.com https://www.budgetbytes.com; media-src 'self'; frame-src https://www.youtube-nocookie.com; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',wav:'audio/wav',m4a:'audio/mp4'};
const assets=new Set(('index.html round.css round.mjs shak.mjs usage.mjs narration.mjs trace.mjs live.mjs voice.mjs mic-worklet.js recovery.mjs demo-script.mjs demo-cost.mjs visual.mjs capsicum.svg capsicum-photo.jpg import-ui.mjs turn-language.mjs ingredient-photos.mjs ingredient-match.mjs timer-audio.mjs countdown.mjs step-video.mjs pan.svg prep.svg wells.svg photo-black.jpg photo-herb.jpg photo-onion.jpg photo-garlic.jpg photo-paprika.jpg photo-salt.jpg dish-shakshuka.webp dish-guacamole.webp photo-avocado.jpg photo-roma.jpg photo-white-onion.jpg photo-lime.jpg photo-sea-salt.jpg photo-parsley.jpg photo-olive-oil.jpg photo-sugar.jpg photo-breakfast-sausage.jpg photo-canned-tomatoes.jpg photo-butter.jpg photo-parmesan.jpg photo-bread.jpg photo-egg.jpg audio/timer-en.wav audio/timer-hi.wav audio/timer-kn.wav audio/setup.m4a audio/prep.m4a audio/veg.m4a audio/spice.m4a audio/sauce.m4a audio/eggs.m4a audio/serve.m4a audio/tip.m4a audio/done.m4a').split(' '));
const sites=[...examples.keys()];
const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...H,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
async function limited(message,cap){
 if(Number(message.headers.get('content-length')||0)>cap||!message.body)throw Error('Invalid body');
 const reader=message.body.getReader(),decoder=new TextDecoder();let count=0,out='';
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>cap)throw Error('Body limit');out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}
 catch(error){try{await reader.cancel();}catch{}throw error;}
}
function sampleFor(raw){
 const source=classifyRecipeSource(raw);if(!source)return null;
 if(source.kind==='youtube-video')return source.url===video?{page:sites[1],video}:null;
 const u=new URL(source.url);if(!['natashaskitchen.com','www.natashaskitchen.com'].includes(u.hostname))return null;
 const page='https://natashaskitchen.com'+u.pathname.replace(/\/?$/,'/');
 return sites.includes(page)?{page}:null;
}
async function importRecipe(raw){
 const sample=sampleFor(raw);if(sample)return json(200,{kind:'recipe',recipe:examples.get(sample.page)});
 try{return json(200,await importHostedSource(raw));}catch(error){
  const message=typeof error?.message==='string'&&/^(?:Paste a public|This recipe site|Stir couldn|The recipe page|The source didn)/.test(error.message)?error.message:'Stir couldn’t read this link. Try the publisher’s written recipe or one of the examples.';
  return json(422,{error:message});
 }
}
export default {async fetch(request,env){
 const u=new URL(request.url),p=u.pathname,method=request.method;
 if(p==='/api/status'&&method==='GET'){const free=hostedVoice(env);return json(200,{gemini:free,profiles:{free,paid:false},model:null,models:[],version:null,...(free?{...liveMetadata,voiceSessionsRemaining:await hostedRemaining(request,env).catch(()=>null)}:{}),hostedGemini:free,paidBackupAvailable:free&&paidEnabled(env),paidBackupAuto:free&&paidAutoEnabled(env),videoAnalysis:false,timerVoicePacks:[],build:'video-guide',preview:'cloudflare-recipe-import'});}
 if(p==='/api/video-analysis'||(p==='/api/token'&&!hostedVoice(env)))return json(403,{error:'This option is not available on the hosted preview.'});
 if(p==='/api/import'||p==='/api/ingredient-photos'||p==='/api/token'){
  if(method!=='POST'||request.headers.get('origin')!==u.origin||request.headers.get('sec-fetch-site')==='cross-site'||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))return json(403,{error:'Use the Stir preview on this origin.'});
  let body;try{body=JSON.parse(await limited(request,1200));}catch{return json(400,{error:'A small JSON request is required.'});}
  if(p==='/api/token'){try{const response=await hostedToken(request,env,body);const h=new Headers(response.headers);for(const [k,v] of Object.entries(H))h.set(k,v);return new Response(response.body,{status:response.status,headers:h});}catch{return json(503,{error:'The Gemini session limit could not be checked. Guided Cook is still available.',kind:'hosted-unavailable'});}}
  if(p==='/api/import')return typeof body?.url==='string'?importRecipe(body.url):json(400,{error:'Provide one public recipe link.'});
  if(!Array.isArray(body?.ingredients)||body.ingredients.length>6||body.ingredients.some(x=>typeof x!=='string'||x.length>160))return json(400,{error:'Invalid ingredient list.'});
  return json(200,{photos:body.ingredients.map(x=>knownIngredientPhoto(x)??null)});
 }
 const name=p==='/'?'index.html':p.slice(1);
 if(!['GET','HEAD'].includes(method)||!assets.has(name))return json(404,{error:'Not found.'});
 const upstream=await env.ASSETS.fetch(new Request(new URL(p,u),{method,headers:request.headers}));
 const h=new Headers(upstream.headers);for(const [key,value] of Object.entries(H))h.set(key,value);
 if(name==='index.html'&&method==='GET'&&upstream.ok){
  const body=(await upstream.text()).replace('<!-- hosted-import-note -->', '<p class="hosted-preview-scope" id="hosted-import-note">Use a YouTube video or a recipe from a supported site.</p>').replace('id="import-url"', 'id="import-url" aria-describedby="hosted-import-note"').replace('<!-- hosted-source-list -->', '<details class="hosted-site-list"><summary>Browse recipe sites</summary><ul><li><a href="https://sallysbakingaddiction.com/" target="_blank" rel="noopener noreferrer">Sally’s Baking ↗</a></li><li><a href="https://www.budgetbytes.com/" target="_blank" rel="noopener noreferrer">Budget Bytes ↗</a></li><li><a href="https://natashaskitchen.com/" target="_blank" rel="noopener noreferrer">Natasha’s Kitchen ↗</a></li></ul><p>Some pages or videos may not have readable recipe details.</p></details>');
  h.delete('content-length');h.delete('etag');
  return new Response(body,{status:200,headers:h});
 }
 if(upstream.ok)h.set('content-type',types[name.split('.').at(-1)]);
 return new Response(upstream.body,{status:upstream.status,headers:h});
}};
