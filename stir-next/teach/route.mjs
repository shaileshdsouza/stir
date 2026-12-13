import {guide} from './provider.mjs'
const heads={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=(), geolocation=()','X-Stir-Teach':'DOSA-03'};
const reply=(status,data)=>new Response(data?JSON.stringify(data):null,{status,headers:{...heads,'Content-Type':'application/json; charset=utf-8'}});
export async function handle(request,env,packed){
 const url=new URL(request.url);
 if(url.pathname==='/teach'||url.pathname==='/teach/'){
  if(!['GET','HEAD'].includes(request.method))return reply(405);
  const stream=new Blob([Uint8Array.from(atob(packed),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));
  let html=await new Response(stream).text();
  if(env.STIR_HOSTED_GEMINI_FREE_API_KEY&&env.VOICE_QUOTA) html=html.replace('data-provider="sample"','data-provider="gemini"').replace("connect-src 'none'","connect-src 'self'");
  html=html.replace('<title>','<link rel="manifest" href="/stir-next.webmanifest"><link rel="apple-touch-icon" href="/stir-next-192.png"><title>');
  return new Response(request.method==='HEAD'?null:html,{headers:{...heads,'Content-Type':'text/html; charset=utf-8'}})
 }
 if(request.method!=='POST'||request.headers.get('origin')!==url.origin||request.headers.get('content-type')!=='application/json')return reply(403);
 if(!env.STIR_HOSTED_GEMINI_FREE_API_KEY||!env.VOICE_QUOTA)return reply(503);
 if(+request.headers.get('content-length')>3800000)return reply(413);
 try{
  const reader=request.body.getReader();let size=0,parts=[];
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>3800000){await reader.cancel();return reply(413)}parts.push(value)}
  const data=JSON.parse(await new Blob(parts).text());
  if(!['turn','translate','ask'].includes(data.kind))return reply(400);
  const reserve=await env.VOICE_QUOTA.getByName('stir-teach-dosa03').fetch('https://quota.invalid/web28',{method:'POST'});
  if(!reserve.ok)return reply(429);
  return reply(200,await guide(data,env.STIR_HOSTED_GEMINI_FREE_API_KEY.trim()))
 }catch{return reply(503)}
}
