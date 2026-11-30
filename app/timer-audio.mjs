export const timerVoiceModel='gemini-3.8-flash-lite-tts';
export const timerVoiceLines=Object.freeze({
 en:'Timer’s up. Check the food.',
 hi:'टाइमर पूरा हुआ। खाना जाँच लें।',
 kn:'ಟೈಮರ್ ಮುಗಿದಿದೆ. ಆಹಾರವನ್ನು ಪರಿಶೀಲಿಸಿ.'
});
// Uses only prepared local audio at runtime, never an API key or browser robot voice.
export function createTimerAudio(){
 let ctx=null,packs=new Set(),playback=null;
 function arm(){
  try{
   ctx??=new AudioContext();
   if(ctx.state!=='running')ctx.resume().catch(()=>{});
  }catch{}
 }
 function chime(){
  if(!ctx||ctx.state!=='running')return;
  const start=ctx.currentTime+.01;
  for(const [i,hz] of [540,740].entries()){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),t=start+i*.17;
   osc.type='sine';osc.frequency.value=hz;
   gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.18,t+.028);gain.gain.exponentialRampToValueAtTime(.001,t+.15);
   osc.connect(gain);gain.connect(ctx.destination);osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start(t);osc.stop(t+.16);
  }
 }
 function play(locale){
  if(!packs.has(locale)||typeof Audio!=='function'){chime();return;}
  try{
   if(playback&&!playback.ended){chime();return;}
   const audio=new Audio('/audio/timer-'+locale+'.wav');playback=audio;
   let fallbackUsed=false;const fallback=()=>{if(fallbackUsed)return;fallbackUsed=true;chime();};
   audio.onerror=fallback;audio.play().catch(fallback);
  }catch{chime();}
 }
 return {arm,play,setPacks:values=>{packs=new Set(Array.isArray(values)?values.filter(x=>Object.hasOwn(timerVoiceLines,x)):[]);}};
}
