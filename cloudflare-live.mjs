import {makeLiveSetup} from './app/live.mjs';
const model='gemini-3.8-live',version='v1beta';
const maxMs=180000, joinMs=30000, slotMs=maxMs+10000;
const browserLimit=5, networkLimit=6, totalLimit=12, maxAttempts=18, maxActive=2;
const paidMax=3,paidMs=600000,permitMs=120000;
const cookieName='__Host-stir-voice', encoder=new TextEncoder();
const json=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const problem=(status,error,kind)=>json(status,{error,kind});
const signingKey=env=>typeof env.STIR_HOSTED_GEMINI_FREE_API_KEY==='string'?env.STIR_HOSTED_GEMINI_FREE_API_KEY.trim():'';
const keyShape=value=>/^[!-~]{30,512}$/.test(value);
const paidKey=env=>typeof env.STIR_HOSTED_GEMINI_PAID_BACKUP_API_KEY==='string'?env.STIR_HOSTED_GEMINI_PAID_BACKUP_API_KEY.trim():'';
export const hostedVoice=env=>Boolean(keyShape(signingKey(env))&&env.VOICE_QUOTA);
export const paidEnabled=env=>env.STIR_HOSTED_PAID_BACKUP_ENABLED==='1'&&keyShape(paidKey(env))&&paidKey(env)!==signingKey(env);
export const paidAutoEnabled=env=>paidEnabled(env)&&env.STIR_HOSTED_PAID_BACKUP_AUTO==='1';
export const liveMetadata={model,models:[model],version,sessionMinutes:3,browserLimit};
const validId=id=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id??'');
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
async function signed(key,text){
 const cryptoKey=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',cryptoKey,encoder.encode(text)));
}
const ctEqual=(a,b)=>{if(a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;};
export function networkPrefix(ip){
 if(/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip??'')&&ip.split('.').every(x=>+x<=255))return 'ipv4:'+ip;
 if(!ip||!ip.includes(':')||!/^[\da-f:]{2,39}$/i.test(ip))return null;
 const halves=ip.toLowerCase().split('::');
 if(halves.length>2)return null;
 const left=halves[0]?halves[0].split(':'):[],right=halves[1]?halves[1].split(':'):[];
 const missing=8-left.length-right.length;
 if((halves.length===1&&missing!==0)||(halves.length===2&&missing<1)||[...left,...right].some(x=>!/^[\da-f]{1,4}$/.test(x)))return null;
 return 'ipv6:'+left.concat(Array(missing).fill('0'),right).slice(0,4).map(x=>x.padStart(4,'0')).join(':');
}
function readCookie(request){
 const header=request.headers.get('cookie')??'';
 return header.length>4000?null:header.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
}
export async function hostedRemaining(request,env){
 const key=signingKey(env),[browser,mac]=String(readCookie(request)??'').split('.');
 if(!validId(browser)||!/^[a-f0-9]{64}$/.test(mac??'')||!ctEqual(mac,await signed(key,'stir-voice-visitor:'+browser)))return browserLimit;
 const result=await env.VOICE_QUOTA.getByName('stir-judge-voice-v1').fetch('https://quota.invalid/remaining',{
  method:'POST',body:JSON.stringify({browser})
 });
 if(!result.ok)return null;
 const {remaining}=await result.json();
 return Number.isInteger(remaining)&&remaining>=0&&remaining<=browserLimit?remaining:null;
}
export async function hostedToken(request,env,body){
 if(!hostedVoice(env))return problem(403,'Gemini Live is not enabled. Guided Cook is available without it.','hosted-disabled');
 if(!['free','paid'].includes(body?.profile)||(body.model!=null&&body.model!==model)||!validId(body.cook)||body.consent!==true)
  return problem(400,'Choose the Free Gemini demo and confirm you want to share mic audio with Google.','invalid-session');
 if(body.profile==='paid'&&body.paidConsent!==true)return problem(400,'Confirm paid backup before starting.','paid-consent-required');
 if(body.profile==='paid'&&!paidEnabled(env))return problem(403,'Paid backup is not enabled. Guided Cook is available.','paid-disabled');
 const network=networkPrefix(request.headers.get('CF-Connecting-IP'));
 if(!network)return problem(503,'Voice could not verify the connection. Guided Cook is still available.','hosted-unavailable');
 const key=signingKey(env), [prior,mac]=String(readCookie(request)??'').split('.');
 const kept=validId(prior)&&/^[a-f0-9]{64}$/.test(mac??'')&&ctEqual(mac,await signed(key,'stir-voice-visitor:'+prior));
 const browser=kept?prior:crypto.randomUUID();
 const result=await env.VOICE_QUOTA.getByName('stir-judge-voice-v1').fetch('https://quota.invalid/token',{
  method:'POST',body:JSON.stringify({browser,profile:body.profile,autoBackupConsent:body.autoBackupConsent===true,network:await signed(key,'stir-voice-network:'+network)})
 });
 const headers=new Headers(result.headers);
 if(!kept)headers.set('set-cookie',cookieName+'='+browser+'.'+await signed(key,'stir-voice-visitor:'+browser)+'; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict');
 return new Response(result.body,{status:result.status,headers});
}
export async function provisionToken(key,now,fetcher=fetch,opts={}){
 const expiry=now+(opts.paid?paidMs:maxMs);
 const response=await fetcher('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
  method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{'x-goog-api-key':key,'content-type':'application/json'},
  body:JSON.stringify({uses:1,expireTime:new Date(expiry).toISOString(),newSessionExpireTime:new Date(now+(opts.paid?15000:joinMs)).toISOString(),
   bidiGenerateContentSetup:makeLiveSetup(model)})
 });
 if(!response.ok){
  let quota=false;
  if(response.status===429)try{
   const error=(await response.json()).error;
   quota=error?.status==='RESOURCE_EXHAUSTED'&&(
    (Array.isArray(error.details)&&error.details.some(d=>String(d?.['@type']??'').endsWith('google.rpc.QuotaFailure')&&d.violations?.length>0))||
    /\b(?:quota|rate limit)\b/i.test(String(error.message??'').slice(0,300))
   );
  }catch{}
  opts.onStatus?.(response.status,quota);
  return null;
 }
 const token=(await response.json()).name;
 return typeof token==='string'&&token.length>8&&token.length<=2048?{token,model,version,sessionExpiresAt:expiry}:null;
}
export class StirVoiceQuota {
 constructor(ctx,env){this.storage=ctx.storage;this.env=env;}
 async fetch(req){
  if(!hostedVoice(this.env)||req.method!=='POST')return problem(403,'Gemini Live preview is not enabled.','hosted-disabled');
  const {browser,network,profile,autoBackupConsent}=await req.json();
  if(new URL(req.url).pathname==='/remaining'){
   if(!validId(browser))return problem(400,'Invalid voice session.','invalid-session');
   const used=this.storage.kv.get('browser:'+browser)??0;
   return json(200,{remaining:Math.max(0,browserLimit-used)});
  }
  const paid=profile==='paid';
  if(!['free','paid'].includes(profile)||(paid&&!paidEnabled(this.env)))return problem(403,'This voice provider is unavailable.','paid-disabled');
  if(!validId(browser)||!/^[\da-f]{64}$/.test(network??''))return problem(400,'Invalid voice session.','invalid-session');
  const now=Date.now(), id=crypto.randomUUID(), storage=this.storage, kv=storage.kv;
  const keys=['browser:'+browser,'network:'+network,'all'],permit='paidPermit:'+browser;
  const decision=storage.transactionSync(()=>{
   const active=(kv.get('active')??[]).filter(v=>v.expires>now);
   const limits=[browserLimit,networkLimit,totalLimit];
   const used=keys.map(k=>kv.get(k)??0);
   const pending=keys.map(k=>active.filter(v=>v.pending&&v.keys.includes(k)).length);
   const attempts=kv.get('attempts')??0;
   if(used[0]+pending[0]>=limits[0])return 'browser';
   if(used[1]+pending[1]>=limits[1])return 'network';
   if(used[2]+pending[2]>=limits[2]||(!paid&&attempts>=maxAttempts))return 'pilot';
   const paidAttempts=kv.get('paid-attempts')??0;
   if(paid&&((kv.get(permit)??0)<=now||paidAttempts>=paidMax))return 'paid';
   if(active.length>=maxActive)return 'busy';
   if(paid){kv.delete(permit);kv.put('paid-attempts',paidAttempts+1);}
   else kv.put('attempts',attempts+1);
   kv.put('active',active.concat({id,expires:now+(paid?paidMs+10000:slotMs),pending:true,keys}));
   return null;
  });
  if(decision){
   const copy={browser:'You’ve used all five Gemini preview starts in this browser. Guided Cook is still available.',network:'The shared network’s Gemini preview allowance is used up. Guided Cook is still available.',pilot:'The Gemini preview has used its shared allowance. Guided Cook is still available.',busy:'Both Gemini Live slots are in use. Try again in a few minutes, or keep using Guided Cook.',paid:'Paid backup was not offered for this request, has expired, or has reached its demo limit.'};
   return problem(429,copy[decision],'hosted-'+decision);
  }
  let grant=null,quota=false,providerStatus=null;
  try{grant=await provisionToken(paid?paidKey(this.env):signingKey(this.env),now,fetch,{paid,onStatus:(s,q)=>{providerStatus=s;quota=!paid&&s===429&&q===true;}});}catch{}
  const remaining=storage.transactionSync(()=>{
   const active=kv.get('active')??[];
   if(!grant){
    kv.put('active',active.filter(v=>v.id!==id));
    if(quota&&paidEnabled(this.env)&&(kv.get('paid-attempts')??0)<paidMax){kv.put(permit,now+permitMs);return 'offer';}
    return null;
   }
   if(!active.some(v=>v.id===id&&v.pending))return null;
   for(const key of keys)kv.put(key,(kv.get(key)??0)+1);
   kv.put('active',active.map(v=>v.id===id?{id,expires:v.expires,pending:false}:v));
   return browserLimit-kv.get(keys[0]);
  });
  if(remaining==='offer'&&autoBackupConsent===true&&paidAutoEnabled(this.env)){
   // Reuse the same atomic gate: one paid attempt, no further provider retry.
   return this.fetch(new Request('https://quota.invalid/token',{method:'POST',body:JSON.stringify({browser,network,profile:'paid'})}));
  }
  if(remaining==='offer')return problem(429,'Google’s Free allowance is unavailable. You can choose a short paid backup session or continue with Guided Cook.','hosted-free-quota');
  if(remaining===null&&quota)return problem(429,'Google’s Free allowance is unavailable. Guided Cook is still available.','hosted-provider-quota');
  if(remaining===null&&providerStatus===499)return json(502,{error:'Google reported a canceled voice request (499). The cause is not known. Guided Cook is still available.',kind:'hosted-provider-canceled',providerStatus});
  if(remaining===null&&paid)return problem(502,'Paid backup did not connect. It won’t retry automatically. Guided Cook is still available.','hosted-paid-provider');
  if(remaining===null)return problem(502,'Gemini couldn’t issue a session. This didn’t use a browser session. Guided Cook is still available.','hosted-provider');
  return json(200,{...grant,remaining,profile});
 }
}
