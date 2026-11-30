import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {liveModels} from '../app/trace.mjs';
import {createServer} from 'node:net';
const pm=Buffer.from(`
const fake={ 'synthetic-free-private': 'free', 'synthetic-paid-private':'paid' };
globalThis.fetch=async (url, options)=>{
 if(!url.endsWith('/auth_tokens'))throw Error('Only fake auth expected');
 const profile=fake[options.headers['x-goog-api-key']];
 if(!profile)throw Error('Unrecognized synthetic key');
 return profile==='free'?new Response('',{status:429}):Response.json({name:'fake-ephemeral-paid'});
};
`).toString('base64');
test('server exposes no keys and hard-blocks every paid token request even on verified Free quota',async()=>{
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const server=spawn(process.execPath,['--import','data:text/javascript;base64,'+pm,'server.mjs'],{env:{...process.env,BIND_HOST:'127.0.0.1',PORT:String(port),GEMINI_FREE_API_KEY:'synthetic-free-private',GEMINI_PAID_API_KEY:'synthetic-paid-private'}});
 const origin='http://127.0.0.1:'+port;
 const req=(cook,profile,model)=>fetch(origin+'/api/token',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({cook,profile,model})});
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server did not start')})]);
  const s=await(await fetch(origin+'/api/status')).json();
  assert.deepEqual(s.profiles,{free:true,paid:false});
  assert.equal(s.paidDisabledReason,'no-enforced-spending-cap');
  assert.ok(!JSON.stringify(s).includes('synthetic-'));
  assert.deepEqual(s.models,liveModels);
  assert.equal((await req(crypto.randomUUID(),'free','not-a-live-model')).status,400);
  const id=crypto.randomUUID();
  const k=await req(id,'free');
  assert.equal(k.status,502);assert.equal((await k.json()).providerStatus,429);
  assert.equal((await req(id,'paid',liveModels[1])).status,403);
  assert.equal((await req(id,'free',liveModels[1])).status,502);
  const result=await req(crypto.randomUUID(),'paid',liveModels[2]);assert.equal(result.status,403);
  const payload=await result.json();assert.equal(payload.token,undefined);assert.equal(payload.kind,'paid-disabled');assert.ok(!JSON.stringify(payload).includes('synthetic-'));
 }finally{server.kill();await once(server,'exit').catch(()=>{});}
});
