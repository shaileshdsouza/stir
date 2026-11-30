import test from 'node:test';
import assert from 'node:assert/strict';
import {routeHybridTurn,createDecisionBridge} from '../app/hybrid-voice.mjs';
import {LiveVoice} from '../app/live.mjs';
import {onDeviceSpeechAvailability} from '../app/voice.mjs';

test('only exact complete commands are local, and readiness requires an active offer',()=>{
 assert.deepEqual(routeHybridTurn('Next step.'),{kind:'local',command:'next'});
 assert.deepEqual(routeHybridTurn('ಮುಂದೆ'),{kind:'local',command:'next'});
 assert.deepEqual(routeHybridTurn('How much time is left?'),{kind:'local',command:'time left'});
 assert.deepEqual(routeHybridTurn('I’m ready',{timerOffered:true}),{kind:'local',command:'confirm timer'});
 assert.deepEqual(routeHybridTurn('Not yet',{timerOffered:true}),{kind:'local',command:'no'});
 for(const text of ['yes?','ready for the next step','please start the timer when the water boils','no, do not go next'])assert.equal(routeHybridTurn(text,{timerOffered:true}).kind,'clarify',text);
 assert.equal(routeHybridTurn('Ready').kind,'clarify');
 assert.equal(routeHybridTurn('Can I use fresh tomatoes?',{reviewed:true}).kind,'local');
 assert.equal(routeHybridTurn('Can I use fresh tomatoes?').kind,'question');
 assert.equal(routeHybridTurn('Do the eggs go in next?').kind,'question');
 assert.equal(routeHybridTurn('Do the eggs go in next').kind,'question');
 assert.deepEqual(routeHybridTurn('next step?'),{kind:'clarify',decision:false});
});

test('optional classifier receives only bounded ambiguous context and cannot execute a returned label',async()=>{
 const calls=[];
 const route=createDecisionBridge(async data=>{calls.push(data);return {choice:'next',confidence:.9};});
 assert.equal(await route('next',{step:2}),null);
 assert.equal(await route('Can I use fresh tomatoes?',{step:2}),null);
 assert.equal(await route('maybe move on',{step:2,timerOffered:false,recipe:'not sent'}),'next');
 assert.deepEqual(calls,[{transcript:'maybe move on',step:2,timerOffered:false}]);
 assert.equal(await createDecisionBridge(async()=>({choice:'confirm_timer',confidence:.98}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(async()=>({choice:'repeat',confidence:.2}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(async()=>({choice:'cancel',confidence:.98}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(()=>{throw Error('offline');})('maybe move on',{}),null);
});

test('only an installed, verified on-device recognizer passes readiness; no install call',async()=>{
 const calls=[];
 class Available {get processLocally(){return true;} static async available(args){calls.push(args);return 'available';}}
 class Missing extends Available {static async available(){return 'downloadable';}}
 class Failed extends Available {static async available(){throw Error('policy blocked');}}
 assert.equal(await onDeviceSpeechAvailability('en-IN',Available),'available');
 assert.deepEqual(calls,[{langs:['en-IN'],processLocally:true}]);
 assert.equal(await onDeviceSpeechAvailability('hi-IN',Missing),'not-installed');
 assert.equal(await onDeviceSpeechAvailability('kn-IN',Failed),'unavailable');
 assert.equal(await onDeviceSpeechAvailability('en-IN',class MissingFeature{}),'unsupported');
});

test('text-only Gemini uses output audio without acquiring a microphone and closes after one answer',async t=>{
 const sent=[], ready=[], tracks=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(url,'/api/token');assert.equal(JSON.parse(opts.body).autoBackupConsent,false);
  return Response.json({model:'gemini-3.8-live',version:'v1beta',token:'auth_tokens/test'});
 });
 const before={AudioContext:globalThis.AudioContext,WebSocket:globalThis.WebSocket};
 Object.assign(globalThis,{AudioContext:class{resume(){} close(){} createMediaStreamSource(){tracks.push('capture');throw Error('unexpected capture');}},WebSocket:class{
  static OPEN=1;readyState=1;bufferedAmount=0;binaryType='';send(x){sent.push(JSON.parse(x));}close(){}
 }});
 t.after(()=>{Object.assign(globalThis,before);});
 const phases=[],live=new LiveVoice({textOnly:true,profile:'free',onReady:()=>{
  ready.push('available');assert.ok(live.send({realtimeInput:{text:'How long to simmer?'}}));
  assert.equal(live.send({realtimeInput:{text:'Second input'}}),false);
  assert.equal(live.send({realtimeInput:{audio:{data:'fake'}}}),false);
 },onFeedback:(phase)=>phases.push(phase)});
 await live.start();
 live.socket.onmessage({data:JSON.stringify({setupComplete:{}})});
 assert.deepEqual(ready,['available']);assert.deepEqual(tracks,[]);
 const part={stop(){}};live.sources.add(part);
 live.socket.onmessage({data:JSON.stringify({serverContent:{outputTranscription:{text:'Look for a gentle simmer.'},turnComplete:true}})});
 assert.equal(live.active,true,'finishing reply audio before closing');live.sources.delete(part);live.finishTextAnswer();
 assert.equal(live.active,false);assert.equal(phases.at(-1).reason,'question answered');
 assert.deepEqual(sent,[{realtimeInput:{text:'How long to simmer?'}}]);
});

test('only explicit declarations commit an ingredient swap',async()=>{
 const {confirmedCookSwap}=await import('../app/hybrid-voice.mjs');
 assert.deepEqual(confirmedCookSwap('I’ll use fresh tomatoes instead of canned tomatoes.'),{using:'fresh tomatoes',replaces:'canned tomatoes'});
 assert.equal(confirmedCookSwap('Can I use fresh tomatoes instead of canned tomatoes?'),null);
 assert.equal(confirmedCookSwap('Use fresh tomatoes instead of fresh tomatoes'),null);
 assert.equal(confirmedCookSwap('Use fresh tomatoes instead of canned tomatoes?'),null);
});
