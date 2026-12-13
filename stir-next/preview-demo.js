// Standalone preview. Only run the exact example chosen. Never request microphone access.
let previewJob=null,spokenExamples=[],demoAudio=false;
const deviceVoice=()=>window.speechSynthesis?.getVoices().find(v=>v.localService&&/^en[-_]/i.test(v.lang));
function voiceExamples(){
 const examples=[];
 if(home){
  if(canResume(s))examples.push(['Resume my recipe','resume']);
  else examples.push(['Try Shakshuka','try Shakshuka'])
 }else if(s.phase==='finish'||earlyStep||s.timers?.some(t=>t.end<=Date.now())){
  return modal('<h2>Voice demo</h2><p>Finish the current choice or open another recipe to try a sample request. Live voice is available in the hosted app.</p>'+btn('close','Back to Stir','primary wide'))
 }else{
  if(s.recipe.sample&&!s.changes?.[6]){
   if(s.phase==='cook'&&s.index===1&&!s.changes?.[0])examples.push(['How much olive oil do I need?','How much olive oil do I need?']);
   examples.push(['How many eggs do I need?','How many eggs do I need?'])
  }
  if(s.phase==='cook'){
   examples.push(['Show me the ingredients','show ingredients']);
   if(s.index<s.recipe.steps.length-1&&!s.timers.length)examples.push(['Next step','next'])
   else examples.push(['Repeat this step','repeat'])
  }else{
   examples.push(['Show me the ingredients','show ingredients']);
   if(!s.missing.length)examples.push(['Start cooking','start cooking'])
  }
 }
 spokenExamples=examples;
 modal('<section class="voiceExamples"><div class="demoBadge">'+icon+'Voice demo</div><h2>Try a sample request</h2><p>Choose a phrase to try it in Stir. Your microphone stays off.</p>'+
  examples.map(([label],i)=>btn('previewVoice:'+i,'<span>“'+esc(label)+'”</span>'+glyph('play'),i?'wide':'wide primary')).join('')+
  (deviceVoice()?'<label><input id="narratePreview" type="checkbox" '+(demoAudio?'checked':'')+'> Read replies aloud on this device</label>':'<p class="fine">This visual demo runs offline. Live voice needs the hosted app.</p>')+'</section>')
}
function finishPreview(){
 const job=previewJob;if(!job)return;
 previewJob=null;
 clearTimeout(job.timeout);
 if(job.speaking)window.speechSynthesis?.cancel();
 if($('heard').textContent.startsWith('Sample ·'))$('heard').textContent='';
 meter('');mic();
 $('mic').removeAttribute('data-preview');
 if(job.oldReply!==undefined&&!job.delivered)$('reply').textContent=job.oldReply
}
function previewRequest(i){
 const choice=spokenExamples[i];if(!choice||!sheet.open||!sheet.querySelector('.voiceExamples'))return;
 demoAudio=!!$('narratePreview')?.checked;
 const device=demoAudio?deviceVoice():null;
 const [label,raw]=choice;
 const job=previewJob={oldReply:$('reply').textContent,cook:s,view:document.body.dataset.view,index:s?.index};
 sheet.close();$('type').hidden=true;
 const button=$('mic');
 function stage(phase,text){
  button.dataset.preview='true';button.setAttribute('aria-pressed','true');
  button.title='Stop demo';button.setAttribute('aria-label',button.title);
  button.querySelector('span').textContent=matchMedia('(max-width:360px)').matches?'Stop':'Stop demo';fx.voice(phase);meter('Demo · '+text)
 }
 function later(ms,fn){job.timeout=setTimeout(()=>{if(previewJob===job)fn()},ms)}
 $('reply').textContent='';$('heard').textContent='';
 stage('listening','Listening');
 later(490,()=>{
  stage('hearing','Hearing a request');
  $('heard').textContent='Sample · “'+label+'”';repairText=label;
  later(850,()=>{
   stage('processing','Checking the recipe');
   later(580,()=>{
    if(sheet.open||job.cook!==s||job.view!==document.body.dataset.view||job.index!==s?.index||earlyStep||s?.timers?.some(t=>t.end<=Date.now()))return finishPreview();
    job.delivered=true;
    dispatch(raw);
    if(!$('reply').textContent&&s?.phase==='prep'&&!home)$('reply').textContent='Here’s what you’ll need for '+s.recipe.title+'.';
    const text=$('reply').textContent||(home?'':s.phase==='cook'?step(s).text:'Here’s your ingredient list.');
    if(!text||sheet.open)return finishPreview();
    stage('speaking','Replying');
    if(device&&window.SpeechSynthesisUtterance){
     try{
      const line=new SpeechSynthesisUtterance(text);
      line.voice=device;line.lang=device.lang;line.rate=.97;
      job.speaking=true;
      line.onend=line.onerror=()=>{if(previewJob===job){job.speaking=false;later(320,finishPreview)}};
      later(25000,finishPreview);window.speechSynthesis.speak(line);return
     }catch{job.speaking=false}
    }
    later(Math.min(4200,Math.max(1700,text.length*32)),finishPreview)
   })
  })
 })
}
document.addEventListener('click',e=>{
 if(!previewJob)return;
 const cancel=e.target.closest('#mic');finishPreview();
 if(cancel){e.preventDefault();e.stopImmediatePropagation()}
},true);
document.addEventListener('keydown',e=>{if(previewJob&&e.key==='Escape')finishPreview()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishPreview()});
window.addEventListener('pagehide',finishPreview);
