import {access,writeFile} from 'node:fs/promises';
import {timerVoiceModel,timerVoiceLines} from './app/timer-audio.mjs';
const key=process.env.STIR_CONFIRMED_FREE_KEY?.trim();
if(!key||process.env.STIR_TTS_USER_CONFIRMED!=='1'){
 console.error('Run the local voice-pack launcher and confirm your Free project.');process.exit(1);
}
for(const [language,text] of Object.entries(timerVoiceLines)){
 const target=new URL('./app/audio/timer-'+language+'.wav',import.meta.url);
 try{await access(target);console.log(language+': already present, left unchanged.');continue;}catch{}
 const res=await fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),
  headers:{'Content-Type':'application/json','x-goog-api-key':key},
  body:JSON.stringify({model:timerVoiceModel,input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style:'Warm and natural; a short calm kitchen reminder in '+({en:'English',hi:'Hindi',kn:'Kannada'})[language]+'. Read the supplied line exactly.'}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:'Kore'}]}})
 });
 if(!res.ok){console.error(language+': Google returned HTTP '+res.status+'. Stopping, no automatic retry.');process.exit(1);}
 const payload=await res.json();
 const audio=(payload.steps??[]).filter(x=>x.type==='model_output').flatMap(x=>x.content??[]).filter(x=>x.type==='audio').at(-1)?.data;
 if(typeof audio!=='string'||audio.length>950000){console.error(language+': no valid short audio; stopped.');process.exit(1);}
 const wav=Buffer.from(audio,'base64');
 if(wav.length<44||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE'){console.error(language+': response was not a playable WAV; stopped.');process.exit(1);}
 await writeFile(target,wav,{flag:'wx',mode:0o600});console.log(language+': clip saved; listen before demoing.');
}
