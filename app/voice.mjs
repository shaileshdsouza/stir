export async function onDeviceSpeechAvailability(lang,Recognition=globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition){
  if(!Recognition||typeof Recognition.available!=='function'||!('processLocally' in Recognition.prototype))return 'unsupported';
  try{return await Recognition.available({langs:[lang],processLocally:true})==='available'?'available':'not-installed';}
  catch{return 'unavailable';}
}
export function createBrowserVoice({setStatus,onCommand,getLang,onVoiceEvent,onFeedback,toneEnabled}) {
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const synth=window.speechSynthesis;
  let deviceLocale=null;
  const supported=!!(Recognition&&synth&&window.SpeechSynthesisUtterance);
  let audio=null, wasListening=false, mode='browser';
  let rec=null, active=false, speaking=false, queued=null, rearm=null, idle=null, generation=0, watchdog=null,player=null;
  const report=(message, live=false)=>setStatus(message,{active,speaking,live});
  const tone=on=>{if(!toneEnabled?.()||!audio||audio.state!=='running')return;try{
    const t=audio.currentTime;const notes=on?[530,760]:[730,460];
    for(let i=0;i<notes.length;i++){const o=audio.createOscillator(), g=audio.createGain(), start=t+.08*i;o.frequency.value=notes[i];g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(.04,start+.012);g.gain.exponentialRampToValueAtTime(.0001,start+.075);o.connect(g);g.connect(audio.destination);o.start(start);o.stop(start+.08);}
  }catch{}};

  const haltPlayer=()=>{if(player){player.onended=null;player.onerror=null;player.pause();player=null;}};
  const haltRec=()=>{const old=rec;rec=null;if(old)try{old.abort();}catch{}};
  const schedule=(delay=250)=>{
    clearTimeout(rearm);
    if(active&&!rec&&!speaking&&!document.hidden) rearm=setTimeout(listen,delay);
  };
  const touch=()=>{clearTimeout(idle);if(active)idle=setTimeout(()=>stop('Microphone paused after three minutes of inactivity.'),180000);};
  function stop(message='Microphone off.') {
    if(wasListening)tone(false);wasListening=false;
    active=false; speaking=false; queued=null; generation++;
    clearTimeout(rearm);clearTimeout(idle);clearTimeout(watchdog);
    haltRec();haltPlayer();synth?.cancel();report(message);onFeedback?.({phase:/paused|fail|couldn.t|stopped/i.test(message)?'disconnected':'off',reason:message});
  }
  function listen(){
    if(!active||rec||speaking||document.hidden)return;
    const session=new Recognition();
    rec=session;session.lang=mode==='device'&&deviceLocale?deviceLocale:getLang();session.continuous=false;session.interimResults=true;
    if(mode==='device'){
      try{session.processLocally=true;if(session.processLocally!==true)throw Error();}
      catch{stop('On-device recognition is unavailable. Choose browser voice, Gemini, or typing.');return;}
    }
    session.onstart=()=>{if(rec===session){if(!wasListening)tone(true);wasListening=true;report('Listening…',true);onFeedback?.({phase:'listening'});}};
    session.onresult=e=>{
      if(rec!==session||!active)return;
      const heard=e.results[e.resultIndex??0];
      const text=heard?.[0]?.transcript?.trim().slice(0,160);
      if(!text)return;
      if(heard.isFinal===false){onFeedback?.({phase:'hearing',text,interim:true});return;}
      touch();onFeedback?.({phase:'processing',text,interim:false});onCommand(text,{mode});
    };
    session.onerror=e=>{
      if(rec!==session||e.error==='no-speech')return;
      const reason={'not-allowed':'Microphone permission was blocked. Allow it or type below.','service-not-allowed':'Browser speech unavailable. Try desktop Chrome or type below.','audio-capture':'No usable microphone. Connect one or type below.',network:'The browser voice service couldn’t connect. Try again or type below.'};
      onVoiceEvent?.({purpose:'speech recognition',media:'browser recognizer',status:String(e.error)});
      stop(mode==='device'&&e.error!=='not-allowed'&&e.error!=='audio-capture'?'On-device recognition stopped. Choose another voice mode or type.':reason[e.error]??'Recognition stopped. Try again or type below.');
    };
    session.onend=()=>{if(rec===session){rec=null;report('Getting ready to listen…');schedule();}};
    try{session.start();}catch{stop('Couldn’t start the microphone. Try typing instead.');}
  }
  function start({recognition='browser',locale=null}={}){
    if(!supported)return report('Browser voice unavailable here. Use desktop Chrome or type.');
    if(active)return;
    mode=recognition==='device'?'device':'browser';deviceLocale=locale;
    active=true;try{audio??=new window.AudioContext();audio.resume().catch(()=>{});}catch{} touch();report('Opening microphone…');onFeedback?.({phase:'connecting'});listen();
  }
  function speak(text,lang='en-IN',{important=false,clip=null}={}){
    if(!active||!text)return;
    if(speaking&&important){queued={text,lang,clip};return;}
    if(!important)touch();
    const g=++generation;
    haltRec();clearTimeout(rearm);clearTimeout(watchdog);haltPlayer();synth.cancel();speaking=true;
    report('Speaking…');onFeedback?.({phase:'speaking'});
    const u=new SpeechSynthesisUtterance(text);
    const voices=synth.getVoices().filter(v=>mode!=='device'||v.localService===true);
    const voice=voices.find(x=>x.lang.toLowerCase()===lang.toLowerCase())??voices.find(x=>x.lang.toLowerCase().startsWith(lang.slice(0,2)));
    if(voice)u.voice=voice;
    u.lang=voice?.lang??lang;u.rate=.95;
    const done=(failed=false)=>{
      if(g!==generation)return;
      clearTimeout(watchdog);speaking=false;
      if(failed){report('Couldn’t play spoken audio. The reply is still visible.');onFeedback?.({phase:'listening',missingAudio:true});schedule();return;}
      if(queued){const next=queued;queued=null;speak(next.text,next.lang,{clip:next.clip});return;}
      report('Getting ready to listen…');schedule();
    };
    u.onend=()=>done();u.onerror=()=>done(true);
    watchdog=setTimeout(()=>{synth.cancel();done(true);},45000);
    const fallback=()=>{if(g!==generation)return;if(mode==='device'&&!voice){done(true);return;}if(clip)onVoiceEvent?.({purpose:'reply playback',media:'browser synthesis',fallback:'Prepared audio was unavailable'});haltPlayer();try{synth.speak(u);}catch{done(true);}};
    onVoiceEvent?.({purpose:'reply playback requested',status:'requested; audibility unverified',reply:text,media:clip?'prepared local audio':'browser synthesis'});
    if(clip){player=new Audio(clip);player.onended=()=>{haltPlayer();done();};player.onerror=fallback;player.play().catch(()=>{if(player)fallback();});}
    else fallback();
  }
  function interrupt(){
    if(!active||!speaking)return;
    generation++;clearTimeout(watchdog);speaking=false;haltPlayer();synth.cancel();queued=null;
    touch();report('Reply interrupted. Getting ready to listen…');schedule(80);
  }
  return {start,stop,speak,interrupt,supported,get mode(){return mode;},get active(){return active;}};
}
