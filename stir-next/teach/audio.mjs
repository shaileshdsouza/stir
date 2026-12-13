import {icon as I} from './icons.mjs';
// Keep unapproved audio in memory. Persist only on explicit author approval.
const memory=new Map();
let active,token=0;
function vault(mode,operation){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('stir.local.dosa02.audio',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('clips');
  request.onerror=request.onblocked=()=>reject(Error('Storage unavailable'));
  request.onsuccess=()=>{
   const db=request.result;const tx=db.transaction('clips',mode);
   const result=operation(tx.objectStore('clips'));
   tx.oncomplete=()=>{db.close();resolve(result.result)};
   tx.onabort=tx.onerror=()=>{db.close();reject(Error('Storage error'))}
  }
 })
}
export async function persistClip(id){
 if(id&&memory.has(id))await vault('readwrite',store=>store.put(memory.get(id),id))
}
export function forget(id){if(id){memory.delete(id);vault('readwrite',store=>store.delete(id)).catch(()=>{})}}
export async function forgetAll(){memory.clear();await vault('readwrite',store=>store.clear()).catch(()=>{})}
export const supported=()=>!!(window.MediaRecorder&&navigator.mediaDevices?.getUserMedia);
export const recordButton=id=>id?`<div class="recorded" data-clip="${id}"><small>Recording draft</small></div><button type="button" data-do="dropAudio" class="flat">Discard clip</button>`:
 supported()?`<button type="button" data-do="record" class="flat">${I('mic')} Record reply</button>`:'<small>Recording unavailable. Type a reply.</small>';
const urls=new Map();
export function attachAudio(){
 for(const [a,url] of urls)if(!a.isConnected){a.pause();URL.revokeObjectURL(url);urls.delete(a)}
 return Promise.all([...document.querySelectorAll('[data-clip]:not([data-bound])')].map(async host=>{
  host.dataset.bound='true';
  try{
   const id=host.dataset.clip,blob=memory.get(id)||await vault('readonly',store=>store.get(id));
   if(!blob?.size)throw Error();
   if(!host.isConnected)return;
   const audio=document.createElement('audio');audio.controls=true;audio.preload='metadata';
   audio.setAttribute('aria-label','Play author recording');
   const url=URL.createObjectURL(blob);urls.set(audio,url);audio.src=url;
   audio.onerror=()=>{host.textContent='This browser could not play the clip.'};
   host.append(audio)
  }catch{host.textContent='The local clip is unavailable.'}
 }))
}
export function stopCapture(){
 ++token;
 if(!active)return;
 clearTimeout(active.timeout);
 if(active.rec.state==='recording')active.rec.stop();
 active.stream.getTracks().forEach(t=>t.stop());active=null
}
export async function record(done){
 if(active){stopCapture();return}
 const host=document.getElementById('record'),n=++token;
 host.innerHTML='<small>Waiting for microphone permission…</small>';
 let stream;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  if(n!==token||!host.isConnected||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
  const rec=new MediaRecorder(stream),chunks=[];
  rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  const release=()=>{stream.getTracks().forEach(t=>t.stop());if(n===token){clearTimeout(active?.timeout);active=null}};
  rec.onstop=()=>{
   release();if(n!==token||!host.isConnected)return;
   if(!chunks.length){done(null);return}
   const id=crypto.randomUUID();memory.set(id,new Blob(chunks,{type:rec.mimeType||chunks[0].type}));done(id)
  };
  rec.onerror=()=>{release();if(n===token){token++;done(null)}};
  rec.start();
  const finish=()=>{if(rec.state==='recording')rec.stop();release()};
  active={rec,stream,timeout:setTimeout(finish,30000)};
  host.innerHTML=`<button type="button" class="outline recording">${I('stop')} Stop recording</button> <small>30 sec max</small>`;
  host.querySelector('button').onclick=finish;
  const preview=document.querySelector('[data-do=preview]');if(preview)preview.disabled=true;
 }catch{stream?.getTracks().forEach(t=>t.stop());if(n===token)done(null)}
}
export const putBlob=async(blob)=>{
 const id=crypto.randomUUID();
 await vault('readwrite',store=>store.put(blob,id));return id
}
export const getBlob=id=>vault('readonly',store=>store.get(id));
export function stageAudio(blob){const id=crypto.randomUUID();memory.set(id,blob);return id}

