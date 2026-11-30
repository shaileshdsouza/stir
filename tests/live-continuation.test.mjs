import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveVoice} from '../app/live.mjs';
import {createTrace} from '../app/trace.mjs';

function session(onCommand=()=>'Salt: half a teaspoon.'){
 let now=1000;const messages=[],diag=[],heard=[],replies=[],trace=createTrace(()=>{},()=>now);trace.setEnabled(true);
 const live=new LiveVoice({clock:()=>now,trace,onCommand,profile:'free',onHeard:t=>heard.push(t),onReply:t=>replies.push(t),onDiagnostic:e=>diag.push(e)});
 live.active=true;live.ready=true;live.model='gemini-3.8-live';live.touch=()=>{};
 live.send=x=>{messages.push(x);return true;};
 const send=(advance,m)=>{now+=advance;live.message({data:JSON.stringify(m)});};
 const content=(advance,serverContent)=>send(advance,{serverContent});
 const tool=(advance,command='How much salt?')=>send(advance,{toolCall:{functionCalls:[{name:'kitchen_command',id:'known-tool',args:{command}}]}});
 return {live,messages,diag,heard,replies,trace,send,content,tool};
}
test('one successful tool call merges its no-output boundary into matching later reply and preserves timing',()=>{
 const {live,content,tool,trace,diag}=session();
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(30);
 content(20,{turnComplete:true});
 assert.equal(trace.rows().length,0);
 content(450,{outputTranscription:{text:'Use half a teaspoon.'}});
 content(150,{turnComplete:true});
 const [row]=trace.rows();
 assert.equal(trace.rows().length,1);
 assert.equal(row.input,'How much salt?');
 assert.equal(row.reply,'Use half a teaspoon.');
 assert.match(row.purpose,/continued across a tool-only boundary/);
 assert.equal(row.observedLatencyMs,650);
 assert.equal(diag.filter(e=>e.event==='turn')[0].firstReplyMs,500);
 live.close();
});

test('unrelated neighboring turns without a tool response are never merged',()=>{
 const {live,content,trace}=session();
 content(0,{inputTranscription:{text:'How much salt?'},turnComplete:true});
 content(400,{outputTranscription:{text:'A little.'},turnComplete:true});
 assert.deepEqual(trace.rows().map(x=>[x.input,x.reply]),[['How much salt?',null],[null,'A little.']]);
 live.close();
});

test('new interim mic input after the split prevents a stale pairing',()=>{
 const {live,content,tool,trace}=session();
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(50);
 content(20,{turnComplete:true});
 content(300,{interimInputTranscription:{text:'When is it'}});
 content(200,{inputTranscription:{text:'When is it done?'}});
 content(100,{outputTranscription:{text:'When eggs are firm.'},turnComplete:true});
 assert.deepEqual(trace.rows().map(x=>[x.input,x.reply]),[['How much salt?',null],['When is it done?','When eggs are firm.']]);
 assert.match(trace.rows()[0].status,/not paired/);
 live.close();
});

test('duplicate already-spoken audio is muted for that tool continuation, not the next question',()=>{
 const {live,content,tool,trace,diag,messages,replies}=session(()=>({result:'Use half a teaspoon.',localSpoken:true}));
 const played=[];live.play=(...a)=>{played.push(a);return true;};
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(30);
 assert.match(messages[0].toolResponse.functionResponses[0].response.instruction,/already spoke/);
 assert.equal(messages[0].toolResponse.functionResponses[0].response.localSpoken,true);
 content(20,{turnComplete:true});
 const audio=[{inlineData:{data:'AAA=',mimeType:'audio/pcm;rate=24000'}}];
 content(450,{outputTranscription:{text:'Use half a teaspoon.'},modelTurn:{parts:audio},turnComplete:true});
 assert.deepEqual(replies,[]);assert.deepEqual(played,[]);
 assert.equal(trace.rows()[0].reply,'Use half a teaspoon.');
 assert.equal(diag.find(e=>e.event==='turn').missingAudio,false);
 content(700,{interimInputTranscription:{text:'Now what?'}});
 // The next provider audio is not suppressed even if the transcript arrives late.
 content(250,{outputTranscription:{text:'Stir.'},modelTurn:{parts:audio},turnComplete:true});
 assert.deepEqual(replies,['Stir.']);assert.equal(played.length,1);
 live.close();
});

test('duplicated final caption cannot discard a reply and completion that shares its message',()=>{
 const {live,content,tool,trace}=session();
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(20);content(20,{turnComplete:true});
 content(400,{inputTranscription:{text:'How much salt?'},outputTranscription:{text:'Half a teaspoon.'},turnComplete:true});
 assert.equal(trace.rows().length,1);
 assert.equal(trace.rows()[0].reply,'Half a teaspoon.');
 live.close();
});

test('uncorrelated late fragment after tool-only boundary is retained without forcing old pairing',()=>{
 const {live,content,tool,trace}=session();
 live.lastSpeech=980;
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(20);content(20,{turnComplete:true});
 content(150,{inputTranscription:{text:'Where are the tomatoes?'}});
 content(360,{outputTranscription:{text:'In the can.'},turnComplete:true});
 assert.deepEqual(trace.rows().map(x=>[x.input,x.reply]),[['How much salt?',null],['Where are the tomatoes?',null],[null,'In the can.']]);
 assert.match(trace.rows()[0].status,/uncertain late transcript/);
 live.close();
});

test('a provider cancellation clears the duplicate suppression window',()=>{
 const {live,content,tool,send,trace,replies}=session(()=>({result:'Half a teaspoon.',localSpoken:true}));
 content(0,{inputTranscription:{text:'How much salt?'}});
 tool(30);content(40,{turnComplete:true});
 send(70,{toolCallCancellation:{ids:['known-tool']}});
 content(150,{outputTranscription:{text:'Unrelated reply still available.'},turnComplete:true});
 assert.deepEqual(replies,['Unrelated reply still available.']);
 assert.match(trace.rows()[0].status,/provider canceled/);
 live.close();
});
