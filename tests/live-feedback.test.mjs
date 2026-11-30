import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveVoice} from '../app/live.mjs';
import {createTrace} from '../app/trace.mjs';
const cook=opts=>{
 const seen=[],events=[],history=createTrace();history.setEnabled(true);
 const live=new LiveVoice({trace:history,profile:'free',onHeard(){},onReply(){},onFeedback:e=>seen.push(e),onDiagnostic:e=>events.push(e),...opts});
 live.active=true;live.model='gemini-3.8-live';live.launchAt=performance.now();live.touch=()=>{};
 const send=serverContent=>live.message({data:JSON.stringify({serverContent})});
 return {live,send,seen,events,history};
};
test('interim text appears without being mistaken for final transcript; missing audio is reported',()=>{
 const {live,send,seen,events,history}=cook();
 send({interimInputTranscription:{text:'How much'}});
 assert.deepEqual(seen.at(-1),{phase:'hearing',text:'How much',interim:true});
 send({inputTranscription:{text:'How much salt?'}});
 assert.deepEqual(seen.at(-1),{phase:'processing',text:'How much salt?',interim:false});
 send({outputTranscription:{text:'Half a teaspoon.'},turnComplete:true});
 assert.equal(seen.at(-1).missingAudio,true);
 assert.equal(events.at(-1).audioFrames,0);
 assert.equal(history.rows()[0].input,'How much salt?');
 assert.match(history.rows()[0].fallback,/no audio frames/);
 live.close();
});
test('scheduled audio does not produce false missing-audio warning',()=>{
 const {live,send,seen,events}=cook();
 live.play=()=>true;
 send({inputTranscription:{text:'Next'}});
 send({outputTranscription:{text:'Vegetables.'},modelTurn:{parts:[{inlineData:{data:'AAA=',mimeType:'audio/pcm;rate=24000'}}]},turnComplete:true});
 assert.equal(seen.some(x=>x.missingAudio),false);
 assert.equal(events.at(-1).scheduledFrames,1);
 live.close();
});
test('unmatched input after a completed reply is retained as unpaired',()=>{
 const {live,send,events,history}=cook();
 send({outputTranscription:{text:'Use parsley.'},turnComplete:true});
 send({inputTranscription:{text:'What goes on top?'}});
 assert.deepEqual(history.rows().map(x=>[x.input,x.reply]),[[null,'Use parsley.'],['What goes on top?',null]]);
 assert.equal(events.at(-1).event,'unpaired-transcript');
 live.close();
});
test('ready/end signal tracks real readiness and socket closure with code; no setup-failed end sound',()=>{
 const {live,seen,events}=cook();
 const tones=[];live.tone=kind=>{tones.push(kind);return 0;};live.capture=()=>{};
 live.message({data:JSON.stringify({setupComplete:{}})});
 assert.deepEqual(tones,['ready']);
 assert.equal(seen.at(-1).phase,'listening');
 live.close('WebSocket closed','socket closed',1006,{clean:false});
 assert.deepEqual(tones,['ready','end']);
 assert.deepEqual(seen.at(-1),{phase:'disconnected',reason:'socket closed',code:1006,wasReady:true,clean:false,endedUnexpectedly:true});
 assert.equal(events.at(-1).clean,false);
 const failed=cook();failed.live.tone=()=>{throw Error('tone before readiness');};
 failed.live.close('Not allowed','microphone permission blocked');
 assert.equal(failed.seen.at(-1).wasReady,false);
});
test('intentional mic stop is not reported as an unexpected disconnect',()=>{
 const {live,seen}=cook();
 live.ready=true;live.tone=()=>0;live.close('Off','user stopped');
 assert.equal(seen.at(-1).phase,'off');
 assert.equal(seen.at(-1).endedUnexpectedly,false);
});
test('exports exact send to first reply, distinct scheduled audio, and completion with a monotonic clock',()=>{
 let now=100;
 const {live,send,history}=cook({clock:()=>now});
 live.socket={readyState:WebSocket.OPEN,bufferedAmount:0,send(){}};
 assert.equal(live.send({realtimeInput:{text:'Question'}}),true);
 live.beginTrace('Question','typed text → audio');
 now=350;send({outputTranscription:{text:'Here'}});
 live.play=()=>{live.playbackScheduledAt=425;return true;};
 now=400;send({modelTurn:{parts:[{inlineData:{data:'AAA=',mimeType:'audio/pcm;rate=24000'}}]}});
 now=700;send({turnComplete:true});
 const row=history.rows()[0];
 assert.deepEqual([row.firstReplyMs,row.firstAudioScheduledMs,row.turnCompleteMs],[250,325,600]);
 assert.match(row.timingBasis,/WebSocket text sent/);
});
test('voice latency uses the last detected sent speech frame and stays unavailable without a start',()=>{
 let now=500;
 const {live,send,history}=cook({clock:()=>now});
 live.lastSpeech=300;
 send({inputTranscription:{text:'Salt?'}});
 send({outputTranscription:{text:'Taste before adding.'},turnComplete:true});
 assert.equal(history.rows()[0].firstReplyMs,200);
 assert.match(history.rows()[0].timingBasis,/approx/);
 now=650;send({outputTranscription:{text:'Another'},turnComplete:true});
 assert.equal(history.rows()[1].firstReplyMs,null);
});
