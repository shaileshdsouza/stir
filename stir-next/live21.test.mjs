// No network, microphones, provider credentials or personal session data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {LiveVoice} from './live.mjs'

function fixture(t){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:10000})
  const packets=[],play=[],replies=[],previews=[],stalls=[],events=[],actions=[]
  const v=new LiveVoice({
    liveConfig:{phone:true,hosted:true},profile:'free',clock:()=>Date.now(),
    onReply:r=>replies.push(r),onReplyPreview:r=>previews.push(r),
    onReplyStall:r=>stalls.push(r),onDiagnostic:e=>events.push(e),
    onCommand(text,{proposal}){actions.push(text);return {result:'recipe snapshot',readOnly:proposal?.intent==='advice',silent:proposal?.intent==='quiet'}}
  })
  v.active=v.ready=true;v.phase='listening'
  v.socket={readyState:1,bufferedAmount:0,send:data=>packets.push(JSON.parse(data)),close(){}}
  v.reviewReply=text=>/timer|next step/i.test(text)?'Please check your cook.':null
  v.play=data=>{play.push(data);return true}
  const send=data=>v.message({data:JSON.stringify(data)})
  const emit=serverContent=>send({serverContent})
  const input=(text='Question')=>{
    send({voiceActivity:{type:'SPEECH_START'}})
    emit({inputTranscription:{text}})
  }
  const tool=(intent='advice',id='lookup')=>send({toolCall:{functionCalls:[{id,name:'kitchen_command',args:{command:'inspect',intent}}]}})
  const output=(text='This is a mild oil.',audio=true)=>emit({
    ...(text?{outputTranscription:{text}}:{}),
    ...(audio?{modelTurn:{parts:[{inlineData:{data:'AAEAAg==',mimeType:'audio/pcm;rate=24000'}}]}}:{})})
  const complete=()=>emit({turnComplete:true})
  const tick=n=>t.mock.timers.tick(n)
  t.after(()=>v.close())
  return {v,packets,play,replies,previews,stalls,events,actions,send,emit,input,tool,output,complete,tick}
}
test('reviewed read-only sentences release early and generation end never repeats PCM',t=>{
  const {input,tool,output,emit,complete,previews,replies,play,stalls,tick}=fixture(t)
  input();tool();output('This is a');assert.equal(previews.length,0)
  output(' mild oil.',false);assert.deepEqual(previews,['This is a mild oil.'])
  assert.equal(play.length,1);emit({generationComplete:true});assert.equal(play.length,1)
  complete();tick(5500);assert.equal(stalls.length,0)
  assert.equal(play.length,1);assert.deepEqual(replies,previews)
})
test('a timer claim cannot stream even when the provider labels the turn advice',t=>{
  const {input,tool,output,emit,complete,previews,play,replies,v}=fixture(t)
  v.cueSetup=()=>true
  input();tool();output('Timer started.');emit({generationComplete:true})
  assert.deepEqual(previews,[]);complete()
  assert.deepEqual(play,[]);assert.deepEqual(replies,['Please check your cook.'])
})
test('a state-changing turn remains gated through generation end',t=>{
  const {input,tool,output,emit,complete,previews,play}=fixture(t)
  input();tool('next');output('Soften the onion.');emit({generationComplete:true})
  assert.equal(play.length,0);assert.equal(previews.length,0);complete();assert.equal(play.length,1)
})
for(const boundary of [true,false])test('one timeout for a silent tool, boundary '+boundary,t=>{
  const {input,tool,output,complete,tick,stalls,v,play,actions,events}=fixture(t)
  input();tool();if(boundary)complete()
  tick(7999);assert.equal(stalls.length,0);tick(1)
  assert.deepEqual(stalls,[{reason:'tool-only',hasTool:true,hadOutput:false}])
  assert.ok(v.active&&v.ready&&!v.turnBusy)
  output('Late answer.');tool('next','obsolete');complete();tick(7000)
  assert.equal(stalls.length,1);assert.equal(play.length,0);assert.equal(actions.length,1)
  assert.equal(events.filter(e=>e.event==='turn'&&e.status==='stalled').length,1)
  input();tool('advice','current');output();complete();assert.equal(play.length,1)
})
test('a legitimate continuation resets the tool deadline without submitting twice',t=>{
  const {input,tool,output,complete,tick,stalls,play,actions}=fixture(t)
  input();tool();complete();tick(4900);output();tick(600);complete()
  assert.deepEqual(stalls,[]);assert.equal(play.length,1);assert.equal(actions.length,1)
})
test('a final transcript with no packets recovers with an active mic',t=>{
  const {input,tick,stalls,v}=fixture(t)
  input();tick(5001);assert.equal(stalls[0]?.reason,'no-reply');assert.ok(v.active&&!v.turnBusy)
})
test('empty completion immediately signals a missing reply once',t=>{
  const {input,complete,stalls,tick}=fixture(t)
  input();complete();assert.equal(stalls[0]?.reason,'empty-turn');tick(5500);assert.equal(stalls.length,1)
})
test('text without audio uses the regular fallback signal',t=>{
  const {input,tool,output,complete,events,stalls,replies}=fixture(t)
  input();tool();output('A mild oil.',false);complete()
  assert.deepEqual(replies,['A mild oil.']);assert.equal(stalls.length,0)
  assert.ok(events.some(e=>e.event==='turn'&&e.missingAudio))
})
test('discard incomplete audio without matching words',t=>{
  const {input,tool,output,complete,play,stalls}=fixture(t)
  input();tool();output('');complete();assert.equal(play.length,0);assert.equal(stalls[0]?.reason,'empty-turn')
})
test('one bounded recovery if packets never complete',t=>{
  const {input,tool,output,tick,play,stalls}=fixture(t)
  input();tool()
  for(let i=0;i<11;i++){tick(4000);output('A')}
  tick(4100);assert.equal(stalls[0]?.reason,'turn-limit')
  assert.equal(play.length,0);tick(5000);assert.equal(stalls.length,1)
})
test('generation released once even when the final boundary is lost',t=>{
  const {input,tool,output,emit,tick,complete,play,replies,stalls}=fixture(t)
  input();tool();output();emit({generationComplete:true});tick(5100);complete()
  assert.equal(play.length,1);assert.equal(replies.length,1);assert.equal(stalls.length,0)
})
test('interruption, stale output and the next question stay distinct',t=>{
  const {input,tool,output,emit,complete,tick,play,replies,stalls}=fixture(t)
  input();tool();output('Stale');emit({interrupted:true});output('old answer.');complete()
  input();tool('advice','new');output('Current answer.');complete();tick(6000)
  assert.deepEqual(replies,['Current answer.']);assert.equal(play.length,1);assert.equal(stalls.length,0)
})
test('intentional silence and quiet mode never trigger a fallback or speech',t=>{
  const {input,tool,output,emit,complete,tick,play,v,previews,stalls}=fixture(t)
  input();tool('quiet');tick(5100);assert.equal(stalls.length,0)
  v.isQuiet=()=>true;input();tool();output();emit({generationComplete:true});complete();tick(5100)
  assert.deepEqual([play,previews,stalls],[[],[],[]]);assert.equal(v.active,true)
})
test('mute cancels recovery and a new turn does not inherit the timeout',t=>{
  const {input,tool,tick,stalls,v}=fixture(t)
  input();tool();tick(4500);input();tick(600);v.close();tick(5100);assert.deepEqual(stalls,[])
})
test('a local announcement avoids double narration and fallback',t=>{
  const {v,input,tool,output,complete,play,stalls,tick}=fixture(t)
  v.onCommand=()=>({result:'Confirmed',localSpoken:true})
  input();tool();output();complete();tick(5500);assert.deepEqual(play,[]);assert.deepEqual(stalls,[])
})

const settle=()=>new Promise(r=>setImmediate(r))
async function rateLimit(t,header,body={}){
  t.mock.timers.enable({apis:['setTimeout','Date'],now:1700000000000})
  const events=[],feedback=[],requests=[]
  const old=Object.getOwnPropertyDescriptor(globalThis,'AudioContext')
  globalThis.AudioContext=class{async resume(){}close(){}}
  t.after(()=>{if(old)Object.defineProperty(globalThis,'AudioContext',old);else delete globalThis.AudioContext})
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'/api/token')
    requests.push(JSON.parse(options.body))
    return new Response(JSON.stringify({error:'Please wait.',...body}),{status:429,headers:header?{'Retry-After':header}:{}})
  })
  const v=new LiveVoice({profile:'free',liveConfig:{phone:true,hosted:true},textOnly:true,
    onDiagnostic:d=>{if(d.event==='token-backoff')events.push(d)},onFeedback:f=>feedback.push(f)})
  const done=v.start();await settle();assert.equal(requests.length,1)
  return {v,feedback,events,requests,done,tick:n=>t.mock.timers.tick(n)}
}
test('one free retry honors Retry-After, then surfaces the second limit',async t=>{
  const {events,requests,tick,done,feedback}=await rateLimit(t,'2')
  assert.ok(events[0].retrying);tick(1999);await settle();assert.equal(requests.length,1)
  tick(1);await done;tick(7000);assert.equal(requests.length,2);assert.equal(events[1].retrying,false)
  assert.equal(feedback.at(-1).retryAfterSeconds,2)
  assert.ok(requests.every(r=>!r.paidConsent&&!r.autoBackupConsent&&r.profile==='free'))
})
test('mute cancels a scheduled retry',async t=>{
  const {events,v,tick,requests,done}=await rateLimit(t,'2')
  assert.ok(events[0].retrying);v.close();tick(3000);await done;assert.equal(requests.length,1)
})
for(const header of ['45',null,'-1','nonsense','Tue, 14 Nov 2023 22:13:50 GMT'])test('no unsafe automatic retry for '+header,async t=>{
  const {requests,events,done,feedback}=await rateLimit(t,header)
  await done;assert.equal(requests.length,1);assert.equal(events[0].retrying,false)
  assert.equal(feedback.at(-1).retryAfterSeconds,header==='45'?45:header?.startsWith('Tue')?30:undefined)
})
test('single review_portions responds only via the review callback and never repeats a recipe action',t=>{
  const {v,send,complete,tick,stalls,actions,packets}=fixture(t)
  const proposals=[]
  v.onPortionReview=args=>{proposals.push(args);return 'Displayed review.'}
  send({toolCall:{functionCalls:[{id:'p1',name:'review_portions',args:{count:4}}]}})
  complete();tick(5500)
  assert.deepEqual(proposals,[{count:4}]);assert.deepEqual(actions,[]);assert.deepEqual(stalls,[])
  assert.equal(packets[0].toolResponse.functionResponses[0].response.result,'Displayed review.')
  send({toolCall:{functionCalls:[{id:'p2',name:'review_portions',args:{count:9}},{name:'review_portions'}]}})
  assert.equal(proposals.length,1)
})
test('a new real speech burst with input transcript can recover without a speech-start packet',t=>{
  const {v,input,emit,tool,tick,complete,play,output,stalls}=fixture(t)
  input();tool();tick(8200);output('Late.');complete();assert.equal(play.length,0)
  v.noteSpeech(new Float32Array([.5,.5,.5,.5]))
  emit({inputTranscription:{text:'Current question?'}});tool('advice','new');output();complete()
  assert.equal(play.length,1);assert.equal(stalls.length,1)
})
test('post-stall app text request reopens the channel for the requested review',t=>{
  const {v,input,tick,send,complete,stalls}=fixture(t)
  input();tick(5500)
  const proposals=[]
  v.onPortionReview=args=>{proposals.push(args);return 'Displayed review.'}
  v.send({realtimeInput:{text:'review this'}})
  send({toolCall:{functionCalls:[{id:'p1',name:'review_portions',args:{count:4}}]}})
  complete()
  assert.equal(proposals.length,1);assert.equal(stalls.length,1)
})
test('429 payload delay is rounded up and honored when headers are missing',async t=>{
  const {events,requests,tick,done}=await rateLimit(t,null,{retryAfter:'2.25s'})
  assert.equal(events[0].retryAfterSeconds,3)
  tick(2999);await settle();assert.equal(requests.length,1)
  tick(1);await done;assert.equal(requests.length,2)
})
test('429 header overrides a conflicting JSON delay',async t=>{
  const {events,requests,done}=await rateLimit(t,'20',{retryAfterSeconds:1})
  await done;assert.equal(events[0].retryAfterSeconds,20);assert.equal(requests.length,1)
})
test('a benign timer reference waits for final review even if app approved the text',t=>{
  const {v,input,tool,output,emit,complete,previews,play}=fixture(t)
  v.reviewReply=()=>null
  input();tool();output('Keep an eye on the timer.');emit({generationComplete:true})
  assert.equal(previews.length,0);assert.equal(play.length,0);complete();assert.equal(play.length,1)
})
test('post-timeout speech start alone does not admit a stale answer before the actual question',t=>{
  const {input,tool,tick,output,complete,send,emit,replies}=fixture(t)
  input();tool();tick(5100);send({voiceActivity:{type:'SPEECH_START'}})
  output('Old answer.');complete()
  emit({inputTranscription:{text:'Can I use this?'}});tool('advice','next');output('Current answer.');complete()
  assert.deepEqual(replies,['Current answer.'])
})

test('a single loud block cannot cancel a valid reply while a tool is pending',t=>{
 const {v,input,tool,tick,output,complete,play,events}=fixture(t)
 v.noteSpeech(new Float32Array([.5,.5,.5,.5]));input();tool();tick(700);
 v.noteSpeech(new Float32Array([.6,.3,.7,.2]));
 output('This oil works.');complete();
 assert.equal(play.length,1)
 assert.equal(events.some(e=>e.event==='interruption'),false)
})
test('new speech plus distinct words still interrupts a pending answer without combining commands',t=>{
 const {v,input,tool,tick,emit,output,complete,replies,events}=fixture(t)
 v.noteSpeech(new Float32Array([.5,.5,.5,.5]));input('First question');tool();tick(700);
 v.noteSpeech(new Float32Array([.6,.3,.7,.2]));emit({inputTranscription:{text:'Second question'}})
 assert.equal(v.inText,'Second question')
 tool('advice','second');output('New answer.');complete()
 assert.equal(events.filter(e=>e.event==='interruption').length,1)
 assert.deepEqual(replies,['New answer.'])
})
test('confirmed action plays the whole reviewed reply once before a slow final boundary',t=>{
  const {v,input,tool,output,emit,complete,play,stalls,tick,actions,replies}=fixture(t)
  v.allowReviewedPlayback=()=>true
  input('Done with prep.');tool('next')
  output('Soften the onion.');output(' Stir until translucent.')
  assert.equal(play.length,0);emit({generationComplete:true});assert.equal(play.length,2)
  tick(5300);complete();tick(5000)
  assert.deepEqual([play.length,actions.length,stalls.length],[2,1,0])
  assert.deepEqual(replies,['Soften the onion. Stir until translucent.'])
})
test('no release of contradicted actions or unfinished text on generation end',t=>{
  const {v,input,tool,output,emit,complete,play,stalls,tick}=fixture(t)
  v.allowReviewedPlayback=()=>true;v.cueSetup=()=>true
  input();tool('next');output('I started your timer.');emit({generationComplete:true});complete()
  input();tool('next','b');output('Keep stirring the');emit({generationComplete:true});tick(5200)
  assert.equal(play.length,0);assert.equal(stalls[0].reason,'partial-reply')
})
test('playback-length grace protects a long gated answer until the provider closes the turn',t=>{
  const {v,input,tool,emit,complete,play,stalls,tick,events}=fixture(t)
  input();tool('next')
  const part={inlineData:{data:Buffer.alloc(4*2*24000).toString('base64'),mimeType:'audio/pcm;rate=24000'}}
  emit({modelTurn:{parts:[part,part]},outputTranscription:{text:'Stir until translucent.'}})
  emit({generationComplete:true})
  assert.equal(events.find(e=>e.event==='generated').durationMs,8000)
  tick(8100);assert.deepEqual([stalls.length,play.length],[0,0])
  complete();assert.equal(play.length,2)
})
test('natural Web Audio drain and interrupted tail are distinct, including late onended callbacks',t=>{
  const {v,events}=fixture(t)
  delete v.play
  const nodes=[]
  v.context={state:'running',currentTime:0,destination:{},close:async()=>{},
    createBuffer:(_,size,hz)=>({duration:size/hz,getChannelData:()=>new Float32Array(size)}),
    createBufferSource:()=>{const n={connect(){},stop(){},start(at){this.at=at}};nodes.push(n);return n}}
  const frame=Buffer.alloc(24000).toString('base64')
  assert.ok(v.play(frame,24000));assert.ok(v.play(frame,24000));assert.equal(nodes[1].at,nodes[0].at+.5)
  v.context.currentTime=.525;nodes[0].onended();assert.equal(v.sources.size,1)
  v.context.currentTime=1.025;nodes[1].onended()
  assert.equal(events.filter(e=>e.event==='drained').length,1)
  assert.ok(v.play(frame,24000));v.context.currentTime=1.25;v.clearAudio()
  assert.equal(events.find(e=>e.event==='audio-cleared').remainingMs,300)
  nodes[2].onended()
  assert.equal(events.filter(e=>e.event==='drained').length,1)
})
test('reviewed answer to a paired question can play at generation end before a delayed turn boundary',t=>{
 const {v,input,output,emit,complete,tick,play}=fixture(t)
 v.allowAdvicePlayback=()=>true
 input('How much olive oil?');output('One tablespoon.')
 assert.equal(play.length,0);emit({generationComplete:true})
 assert.equal(play.length,1);tick(4100);complete();assert.equal(play.length,1)
})
test('unpaired, rejected and timer-related replies cannot take the early advice path',t=>{
 const {v,input,output,emit,complete,play}=fixture(t)
 v.allowAdvicePlayback=()=>false
 input();output('A mild oil.');emit({generationComplete:true});assert.equal(play.length,0);complete()
 v.allowAdvicePlayback=()=>true
 input();output('Your timer was stopped.');emit({generationComplete:true});assert.equal(play.length,1);complete();assert.equal(play.length,1)
})
