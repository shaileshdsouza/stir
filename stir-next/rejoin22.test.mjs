import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveVoice} from './live.mjs';
import {create,line,step,swapName,restore} from './plan.mjs';
import {conversationalChoice as choice,rememberAnswer,missing} from './intent.mjs';
import {verifySwapReport} from './handoff.mjs';
const settle=()=>new Promise(r=>setImmediate(r));

function session(t,failures=[]){
 t.mock.timers.enable({apis:['Date','setTimeout'],now:1700000000000});
 const events=[],sockets=[],requests=[],track={enabled:true,stop(){this.stopped=true}};
 class Socket{
  static OPEN=1;
  readyState=1;bufferedAmount=0;sent=[];
  constructor(){sockets.push(this)}
  send(m){this.sent.push(JSON.parse(m))}
  close(){this.closed=true}
  handshake(){this.onopen();this.onmessage({data:JSON.stringify({setupComplete:{}})})}
 }
 const original=globalThis.WebSocket;
 globalThis.WebSocket=Socket;
 t.after(()=>{globalThis.WebSocket=original});
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  assert.equal(url,'/api/token');requests.push(JSON.parse(body));
  const f=failures.shift();
  return f?Response.json(f,{status:f.code||429}):Response.json({profile:'free',model:'fake',token:'test-only',sessionExpiresAt:Date.now()+180000});
 });
 const voice=new LiveVoice({profile:'free',cookId:'cook',clock:()=>Date.now(),liveConfig:{phone:true,hosted:true},onDiagnostic:d=>events.push(d),onReplyStall:()=>{}});
 Object.assign(voice,{active:true,ready:true,phase:'listening',model:'fake',socket:new Socket(),stream:{getTracks:()=>[track],getAudioTracks:()=>[track]}});
 voice.bindSocket(voice.socket);
 voice.scheduleRenewal(180000);voice.sessionTimeout=setTimeout(()=>voice.expireGrant(),180000);
 t.after(()=>voice.close());
 const advance=async ms=>{t.mock.timers.tick(ms);await settle()};
 return {voice,advance,events,track,sockets,requests};
}
const busy=retryAfter=>({kind:'hosted-busy',retryAfter});
test('two back-to-back busy renewal windows rejoin without another mic tap or replay',async t=>{
 const {voice,advance,events,track,sockets,requests}=session(t,[busy(28),null,busy(28),null]);
 for(let k=0;k<2;k++){
  await advance(162000);
  assert.equal(requests.length,2*k+1);
  assert.equal(voice.socket,sockets[k]);assert.equal(track.enabled,true);
  await advance(17999);assert.equal(track.enabled,true);
  await advance(1);assert.ok(voice.rejoining);assert.equal(track.enabled,false);
  assert.equal(voice.send({realtimeInput:{text:'ignored'}}),false);
  assert.ok(sockets[k].closed);assert.equal(track.stopped,undefined);
  await advance(10179);assert.equal(requests.length,2*k+1);
  await advance(1);assert.equal(requests.length,2*k+2);
  sockets[k+1].handshake();
  assert.equal(voice.socket,sockets[k+1]);assert.ok(voice.ready&&voice.active&&track.enabled);
  assert.deepEqual(sockets[k+1].sent.map(x=>Object.keys(x)),[['setup']]);
 }
 assert.equal(events.filter(e=>e.event==='renewed').length,2);
 assert.equal(events.filter(e=>e.event==='ended').length,0);
 assert.ok(requests.every(x=>x.profile==='free'&&!x.paidConsent&&!x.autoBackupConsent));
});
test('brief contention renews before expiry and leaves capture uninterrupted',async t=>{
 const {voice,advance,track,sockets,events}=session(t,[busy(3)]);
 await advance(162000);await advance(3180);sockets[1].handshake();
 await advance(15000);
 assert.ok(voice.active&&track.enabled);assert.ok(sockets[0].closed);
 assert.equal(events.some(e=>e.event==='renew-paused'),false);
});
test('the prepared socket waits for a live reply and discards the old listeners',async t=>{
 const {voice,advance,sockets}=session(t);
 await advance(162000);voice.turnBusy=true;sockets[1].handshake();
 assert.equal(voice.socket,sockets[0]);
 voice.turnBusy=false;await advance(180);
 assert.equal(voice.socket,sockets[1]);assert.equal(sockets[0].onmessage,null);
});
test('mute while waiting tears down the stream and cancels all retries',async t=>{
 const {voice,advance,track,requests}=session(t,[busy(28)]);
 await advance(162000);await advance(18000);voice.close();
 await advance(45000);assert.ok(track.stopped);assert.equal(requests.length,1);assert.equal(voice.active,false)
});
test('provider allowance exhaustion cannot trigger preview retries or paid backup',async t=>{
 const {voice,advance,requests}=session(t,[{kind:'hosted-provider-quota',retryAfter:1}]);
 await advance(162000);await advance(18000);assert.equal(requests.length,1);assert.equal(voice.active,false)
});
test('temporary network failure retries once and keeps the same microphone',async t=>{
 const {voice,advance,track,sockets}=session(t,[{code:503}]);
 await advance(162000);await advance(2180);sockets[1].handshake();
 assert.ok(voice.active&&track.enabled&&!track.stopped)
});
test('repeated busy responses are bounded and stop the mic on failure',async t=>{
 const {voice,advance,track,requests}=session(t,[busy(28),busy(1),busy(1)]);
 await advance(162000);await advance(18000);await advance(10180);await advance(1180);await advance(1180);
 assert.equal(requests.length,3);assert.ok(track.stopped);assert.equal(voice.active,false)
});
test('one named choice amid multiple oils can be confirmed in natural language',()=>{
 const s=create();
 missing(s,0,[{name:'canola oil',amount:'1 tbsp'},{name:'sunflower oil',amount:'1 tbsp'}]);
 choice(s,'I have some sunflower oil. Can we use sunflower oil?',{intent:'advice',ingredient:'olive oil',choice:'sunflower oil'});
 assert.equal(swapName(s,0),null);
 choice(s,"Yes, let's use that for this recipe.",{intent:'accept',choice:'sunflower oil'});
 assert.equal(line(s,0),'1 tbsp sunflower oil')
});
test('explicit plural replacement persists through recipe reload',()=>{
 const s=create();
 choice(s,'Red onions instead of yellow onions.',{intent:'advice',choice:'red onion',ingredient:'yellow onions'});
 assert.equal(swapName(s,1),null);
 choice(s,"I'll let you use red onions there.",{intent:'accept',choice:'red onion',ingredient:'yellow onion'});
 const restored=restore(JSON.stringify(s));
 assert.equal(line(restored,1),'1 medium red onion');
 restored.phase='cook';restored.index=1;
 assert.match(step(restored).text,/red onion/i)
});
function herb(){
 const s=create(),q='What can we use instead of parsley?';
 choice(s,q,{intent:'advice'});rememberAnswer(s,q,'Try fresh cilantro for garnish.');
 choice(s,'What is cilantro called in Hindi?',{intent:'advice'});
 choice(s,"So it's coriander leaf, right?",{intent:'advice'});return s
}
test('an ingredient reference survives translation and accepts two linked decisions',()=>{
 const s=herb();
 assert.equal(swapName(s,7),null);
 choice(s,"Then I guess we'll use that. And I have the rest of the ingredients.",{intent:'all_ready'});
 assert.match(line(s,7),/cilantro|coriander leaves/);assert.equal(s.ready.length,9)
});
test('unrelated topics, conflicting choices and stale portions cannot authorize edits',()=>{
 for(const intervening of ['How much garlic?',null,'Is it sesame oil?']){
  const s=herb();
  if(intervening)choice(s,intervening,{intent:'advice'});else s.n=4;
  choice(s,'Use that for the recipe.',{intent:'accept'});
  assert.equal(swapName(s,7),null);
 }
 const s=herb();
 choice(s,'Use that for the recipe.',{intent:'accept',choice:'basil'});
 assert.equal(swapName(s,7),null);
});
test('a claim cannot substitute for an actual save or override a confirmed swap',()=>{
 const s=create();
 assert.match(verifySwapReport(s,'I have updated your recipe to use a red onion.'),/haven’t changed/);
 assert.equal(verifySwapReport(s,'You can use red onion.'),null);
 assert.equal(verifySwapReport(s,'Do you want to use sunflower oil?',true,'Using sunflower oil.'),'Using sunflower oil.')
});

