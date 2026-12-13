import {langs} from './languages.mjs';
let active=null,player=null;
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
export const recognitionAvailable=()=>!!SR;
export function silence(){speechSynthesisSafe()?.cancel();player=null}
function speechSynthesisSafe(){return window.speechSynthesis}
function voice(l){
 const list=speechSynthesisSafe()?.getVoices()||[];
 const all=list.filter(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===l);
 return all.find(v=>v.lang===langs[l][1])||all[0];
}
export function read(text,l,done){
 silence();const v=voice(l);if(!v||!text)return false;
 const u=new SpeechSynthesisUtterance(text);u.lang=v.lang;u.voice=v;u.rate=.98;
 player=u;
 u.onend=u.onerror=()=>{if(player===u){player=null;done()}};
 speechSynthesisSafe().speak(u);return true
}
speechSynthesisSafe()?.getVoices();
export function cancelMic(){let a=active;active=null;a?.cancel?.()}
export function finishMic(){active?.finish?.()}
export function listening(){return !!active}
async function toWav(blob){
 const ctx=new AudioContext();
 try{
  const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());
  const n=Math.min(Math.ceil(decoded.duration*16000),16000*75);
  const off=new OfflineAudioContext(1,n,16000);
  const node=off.createBufferSource();node.buffer=decoded;node.connect(off.destination);node.start();
  const pcm=(await off.startRendering()).getChannelData(0);
  const wav=new DataView(new ArrayBuffer(44+pcm.length*2));
  const word=(pos,t)=>[...t].forEach((ch,i)=>wav.setUint8(pos+i,ch.charCodeAt(0)));
  const w16=(pos,v)=>wav.setUint16(pos,v,true),w32=(pos,v)=>wav.setUint32(pos,v,true);
  word(0,'RIFF');w32(4,wav.byteLength-8);word(8,'WAVEfmt ');w32(16,16);w16(20,1);w16(22,1);w32(24,16000);w32(28,32000);w16(32,2);w16(34,16);word(36,'data');w32(40,pcm.length*2);
  pcm.forEach((v,i)=>wav.setInt16(44+2*i,Math.max(-1,Math.min(1,v))*32767,true));
  const bytes=new Uint8Array(wav.buffer);let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s)
 }finally{ctx.close()}
}
export async function listen(l,live,on,complete,fail,follow=false){
 cancelMic();silence();
 const a={};active=a;
 let timeout;
 const clean=()=>clearTimeout(timeout);
 const send=(data,clip)=>{if(active===a){clean();active=null;complete(data,clip)}};
 const error=()=>{if(active===a){cancelMic();fail()}};
 if(!live){
  if(!SR)return error();
  try{
   const rec=new SR();rec.lang=langs[l][1];rec.interimResults=false;rec.continuous=false;
   a.cancel=()=>{clean();try{rec.abort()}catch{}};
   a.finish=()=>{try{rec.stop()}catch{error()}};
   rec.onstart=()=>{if(active===a)on()};
   rec.onresult=e=>{const text=e.results[0][0].transcript.trim();if(text)send({text});else error()};
   rec.onend=rec.onerror=error;timeout=setTimeout(error,60000);rec.start();
  }catch{error()}
  return
 }
 let stream,rec,ctx,anim,firstFrame,lastSpeech,voiced=0;
 const release=()=>{clean();if(anim)cancelAnimationFrame(anim);stream?.getTracks().forEach(t=>t.stop());if(ctx?.state!=='closed')ctx?.close().catch(()=>{})};
 try{
  a.cancel=release;
  stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  if(active!==a||document.hidden){release();return error()}
  rec=new MediaRecorder(stream);
  const chunks=[];
  a.cancel=()=>{if(rec.state==='recording')rec.stop();release()};
  a.finish=()=>{if(rec.state==='recording')rec.stop();release()};
  rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  rec.onerror=error;
  rec.onstop=async()=>{
   release();if(active!==a)return;
   try{const original=new Blob(chunks,{type:rec.mimeType});const audio=await toWav(original);send({audio},original)}catch{error()}
  };
  rec.start();on();timeout=setTimeout(a.finish,74000);
  ctx=new AudioContext();const meter=ctx.createAnalyser();meter.fftSize=512;
  ctx.createMediaStreamSource(stream).connect(meter);const data=new Uint8Array(512);
  const measure=()=>{if(active!==a||rec.state!=='recording')return;
   meter.getByteTimeDomainData(data);let energy=0;for(const x of data)energy+=(x-128)**2;
   const level=Math.sqrt(energy/512);
   document.body.style.setProperty('--level',Math.min(1,level/32));
   if(follow){
    const now=performance.now();firstFrame??=now;
    if(level>2.8){voiced++;if(voiced>5)lastSpeech=now}
    if(lastSpeech&&now-lastSpeech>2300){a.finish();return}
    if(!lastSpeech&&now-firstFrame>12000){error();return}
   }
   anim=requestAnimationFrame(measure)
  };measure();
 }catch{release();error()}
}
