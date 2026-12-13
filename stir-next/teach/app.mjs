import {BUILD,KEY,fresh,localized,approve,openCook,saveCook,scope,match,share,makeTip,publish,sampleReply,step,timer,countdown,createTimerAudio} from './model.mjs';
import {icon as I} from './icons.mjs';
import {attachAudio,record,forget,stopCapture,forgetAll,persistClip,putBlob,getBlob,stageAudio} from './audio.mjs';
import {langs,word,food,norm,telling,knownTranslation,detect,keyOf} from './languages.mjs';
import {intent,validate} from './commands.mjs';
import {read,silence,listen,finishMic,cancelMic,listening,recognitionAvailable} from './voice.mjs';

const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const B=(a,text,cls='',extra='')=>`<button type="button" data-do="${a}" class="${cls}" ${extra}>${text}</button>`;
const live=document.documentElement.dataset.provider==='gemini'&&(location.protocol==='https:'||location.hostname==='127.0.0.1');
let db=fresh(),persistent=true;
try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x?.build===BUILD)db=x;localStorage.setItem(KEY,JSON.stringify(db))}catch{persistent=false}
let role='author',cook=openCook(db),activeReport=db.reports.at(-1)?.id,turn=null,composing='',draftTip=null,pending=0,state='',error='',autoSpeak=false,consent=false,mediaURL,readText='',drawer='',result=null,nowReading=false,typing=false,entry='',alerted=null,alertTime,recording=false;
let handsFree=false,continueVoice=false,relistenTimer,voiceRound=0,turnFromMic=false;
function stopConversation(){
 clearTimeout(relistenTimer);voiceRound++;continueVoice=false;turnFromMic=false;
 $('endVoice').hidden=true
}
function queueVoice(){
 const serial=voiceRound;
 const title=phase();
 const resume=()=>{
  if(serial!==voiceRound||!continueVoice||!handsFree||document.hidden||state||drawer||recording||typing||title!==phase())return;
  playVoice(true)
 };
 const delay=()=>{if(serial===voiceRound)relistenTimer=setTimeout(resume,450)};
 if(!speak(readText,L(),false,delay))relistenTimer=setTimeout(resume,2200)
}
function followSetting(){
 return `<label class="verify"><input type="checkbox" id="follow" ${handsFree?'checked':''}><b>${W('followUp')}</b></label><p class="fine">${W('followInfo')}</p>`
}
const alarm=createTimerAudio(),translations=new Map(),inFlight=new Set();
let lastTranslation=null,attachedPlayers=Promise.resolve();
const L=()=>role==='author'?db.authorLang:db.learnerLang;
const W=k=>word(L(),k),F=i=>food[L()][i];
const btn=(a,key=a,cls='outline',ico='',attr='')=>B(a,(ico?I(ico):'')+esc(W(key)),cls,attr);
const act=(a,key=a,ico='arrow')=>B(a,esc(W(key))+I(ico),'primary');
const current=()=>db.reports.find(x=>x.id===activeReport)||db.reports.at(-1);
const reportTip=()=>current()&&match(db,current());
const authorPhase=()=>!db.approved?(db.phase==='capture'?'welcome':db.phase==='review'?'review':'pan'):draftTip?'preview':composing?'answer':reportTip()?'saved':current()?'question':'ready';
const phase=()=>role==='author'?authorPhase():result!==null?'confirm':turn?.clarification&&!turn.answer?'clarify':'cook';
const sampleLabel=p=>p==='Gemini'?'Gemini':p==='Fallback'?W('sample')+' · Gemini unavailable':W('sample');
const speaker=l=>langs[l]?.[0]||l;
const translatedLabel=(from,to)=>`<small class="translated">${W('translated')} · ${speaker(from)} → ${speaker(to)}</small>`;
function save(){if(persistent)try{localStorage.setItem(KEY,JSON.stringify(db))}catch{persistent=false}}
function toast(msg){clearTimeout(alertTime);$('toast').hidden=false;$('toast').textContent=msg;alertTime=setTimeout(()=>$('toast').hidden=true,3200)}
function hush(){silence();nowReading=false;document.body.classList.remove('speaking');for(const a of document.querySelectorAll('audio,video'))a.pause()}
function cancel(){stopConversation();pending++;hush();cancelMic();stopCapture();recording=false;state='';error='';entry='';typing=false;$('toast').hidden=true;close()}
function discardTip(){if(draftTip?.audioId)forget(draftTip.audioId);draftTip=null;composing=''}
function close(){if($('sheet').open)$('sheet').close();$('modal').replaceChildren();drawer=''}
function sheet(title,contents,name='page'){
 stopConversation();drawer=name;$('modal').innerHTML=`${B('close',I('x'),'round close','aria-label="Close"')}<h2>${esc(title)}</h2>${contents}`;
 if(!$('sheet').open)$('sheet').showModal();$('sheet').scrollTop=0;attachAudio()
}
function speak(text=readText,l=L(),warn=true,onDone){
 hush();if(!text)return false;
 const ok=read(text,l,()=>{hush();updateSpeech();onDone?.()});nowReading=ok;
 if(ok)document.body.classList.add('speaking');else if(warn)toast(W('voiceOff'));
 updateSpeech();return ok
}
function updateSpeech(){
 document.querySelectorAll('[data-do=read]').forEach(b=>{b.innerHTML=I(nowReading?'stop':'sound')+' '+esc(W(nowReading?'quiet':'read'))})
}
function chooseRole(next){
 if(next===role)return;
 cancel();role=next;turn=null;result=null;draw(true);
 if(autoSpeak)speak(readText,L(),false)
}
function changeLanguage(lang){
 if(!langs[lang])return;
 cancel();if(role==='author')db.authorLang=lang;else db.learnerLang=lang;
 turn=null;result=null;save();draw(true)
}
async function api(input){
 const res=await fetch(location.protocol==='https:'?'/api/teach':'/api/guide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(25500)});
 if(!res.ok)throw Error('Unavailable');
 return res.json()
}
// The source, approved recipe and exchange remain in their actual language.
// Only the display is localized. A translation never participates in tip matching.
const trKey=(s,from,to)=>JSON.stringify([s,from,to]);
function tx(s,from,to=L()){
 if(!s||from===to)return s;
 return knownTranslation(s,to)??translations.get(trKey(s,from,to))??s
}
function showText(s,from){
 const t=tx(s,from);if(from===L()||!s)return esc(s);
 return t!==s?`${esc(t)}<details class="tiny"><summary>${W('original')} · ${speaker(from)}</summary><p class="verbatim">${esc(s)}</p></details>`:
 `${esc(s)} <small class="sourceLabel">${speaker(from)} · ${W('original')}</small>`
}
function visibleRecipe(original){
 const l=L(),r=localized(l,tx(original.tools[0].name,original.lang),original.steps.map(x=>tx(x.authorNote,original.lang)));return r
}
function translateVisible(){
 if(!live)return;
 const to=L(),list=new Map(),jobs=[];
 function add(s,from){
  if(!s||from===to||!langs[from]||knownTranslation(s,to)!=null||s.length>1600||translations.has(trKey(s,from,to)))return;
  if(!list.has(from))list.set(from,new Set());list.get(from).add(s)
 }
 const r=db.approved||db.draft;
 if(r?.lang){add(r.tools[0].name,r.lang);r.steps.forEach(x=>add(x.authorNote,r.lang))}
 if(role==='learner'&&turn?.tip){add(turn.tip.text,turn.tip.lang);if(turn.tip.action==='why'){const e=db.reports.find(x=>x.id===turn.tip.reportId);add(e.reply,e.lang)}}
 if(role==='author'&&current()){
  if(draftTip?.text)add(draftTip.text,draftTip.lang);
  const e=current();add(e.originalQuestion,e.lang);add(e.reply,e.lang);add(e.observation,e.lang);
  if(reportTip())add(reportTip().text,reportTip().lang)
 }
 for(const [from,set] of list){
  const texts=[...set].slice(0,8),key=JSON.stringify([texts,from,to]);if(inFlight.has(key))continue;inFlight.add(key);
  const recipeContext=db;
  jobs.push(api({kind:'translate',from,lang:to,texts}).then(({translations:out})=>{
   if(recipeContext!==db)return;
   texts.forEach((s,i)=>translations.set(trKey(s,from,to),out[i]));
   }).catch(()=>{}).finally(()=>inFlight.delete(key)))
 }
 if(jobs.length){
  const here=role,view=turn,ctx=db;
  const job=Promise.all(jobs);lastTranslation=job;
  job.then(()=>{
   if(lastTranslation===job)lastTranslation=null;
   if(here!==role||ctx!==db||view!==turn||to!==L()||typing||drawer||listening()||recording||state||$('question')?.value||Array.from(document.querySelectorAll('audio, video')).some(a=>!a.paused))return;
   draw(false,true)
  })
 }
}
function hearLabel(){
 if(state==='listen')return W('listen');
 if(state)return W('thinking');
 if(error)return error;
 return ''
}
function micBar(compact=false){
 return `<div class="talkLine ${compact?'compact':''}">
 ${B('mic',I(state==='listen'?'stop':'mic')+esc(state==='listen'?W('stop'):state?W('thinking'):W('talk')),'talk',`aria-pressed="${state==='listen'}" ${state&&state!=='listen'?'disabled':''}`)}
 ${state?btn('cancel','cancel','flat'):role==='author'&&authorPhase()!=='welcome'?btn('type','type','flat','keyboard'):''}
 </div>`
}
function textbox(){
 return typing?`<form class="typeBox" id="message"><textarea id="utterance" aria-label="${W('say')}" rows="3" maxlength="3500" placeholder="${W('say')}" required>${esc(entry)}</textarea><div class="row spread">${btn('cancel','cancel','flat')}<button class="primary">${W('send')} ${I('send')}</button></div></form>`:''
}
function attachment(){
 const name=db.media?.name;
 if(!name)return '';
 return B('attached',I(db.media.video?'video':'photo')+esc(W('attached')),'flat')
}
function langMenu(){
 return `<label class="lang">${I('globe')}<select id="lang" aria-label="${role} language">${Object.entries(langs).map(([k,[n]])=>`<option lang="${k}" value="${k}" ${L()===k?'selected':''}>${n}</option>`).join('')}</select></label>`
}
function header(){
 $('header').innerHTML=`<div class="identity"><a class="brand" aria-label="Stir home" href="${location.protocol==='file:'?'#':location.pathname.startsWith('/stir/')?'/stir/':'/'}">stir<span>.</span></a></div>
 <div class="roles" role="group" aria-label="Demo role">${['author','learner'].map(r=>btn(r,r,'','',`aria-pressed="${role===r}"`)).join('')}</div>
 <div class="prefs">${langMenu()}${B('info',I('more'),'flat more','aria-label="Preview settings and reset"')}</div>`
}
function timeline(r){
 const rows=r.steps.map((s,i)=>`<li><code>${s.id}</code><div><b>${esc(s.title)}</b><p>${esc(s.text)} ${esc(s.cue)}</p>${s.authorNote?`<p class="note">${esc(s.authorNote)}</p>`:''}<small>${s.ingredients.concat(s.tools).map(esc).join(' · ')}</small></div></li>`).join('');
 return `<div class="structure"><div class="ingredients"><div><h3>${W('ingredients')}</h3><ul>${r.ingredients.map(x=>`<li><code>${x.id}</code><span>${esc(x.name)}</span><b>${x.quantity} ${x.unit}</b></li>`).join('')}</ul></div>
 <div><h3>${W('tools')}</h3><ul>${r.tools.map(t=>`<li><code>${t.id}</code>${esc(t.name||'—')}</li>`).join('')}</ul></div></div>
 <h3>${W('method')}</h3><ol>${rows}</ol></div>`
}
function recipe(original=false){
 const src=db.approved||db.draft,r=original?src:visibleRecipe(src);
 if(!src.lang)return;
 sheet(r.title,`<p>${esc(W('serves'))} · v1 · ${db.approved?'✓':W('unapproved')} · ${speaker(original?src.lang:L())}</p>
 ${src.lang!==L()&&!original?translatedLabel(src.lang,L()):''}
 ${original?'':timeline(r)}
 <details ${original?'open':''}><summary>${W('original')} · ${speaker(db.sourceLang)}</summary><p class="verbatim">${esc(db.source)}</p>${db.panSpoken?`<p>${esc(db.panSpoken)}</p>`:''}</details>
 <div class="row spread">${btn('close','cancel','flat')}${!db.approved&&db.phase==='review'?act('approve','approve','check'):btn('readRecipe','read','soft','sound')}</div>`,'recipe')
}
function exchangeOriginal(){
 const e=current();if(!e)return;
 const captions=word.bind(null,e.lang);
 sheet(W('history'),`<small>${esc(e.stepTitle)} · ${speaker(e.lang)}</small><h3>${esc(e.originalQuestion)}</h3>
 ${e.clarification?`<p>${esc(e.clarification)}</p><p>${esc(e.observation)}</p>`:''}
 <p><b>${captions('suggest')} · ${sampleLabel(e.provider)}</b></p><p class="verbatim">${esc(e.reply)}</p><p>${outcome(e)} · ${new Date(e.at).toLocaleTimeString()}</p>
 ${btn('readHistory','read','soft','sound')}`,'history')
}
const outcome=e=>W(e.outcome==='Helped'?'helped':e.outcome==='Still stuck'?'still':'none');
function tipMarkup(t){
 const e=db.reports.find(v=>v.id===t.reportId);
 return `${t.action==='why'?`<div>${showText(e.reply,e.lang)}</div><small>${W('why')}</small>`:''}
 ${t.text?`<div class="verbatim">${showText(t.text,t.lang)}</div>`:''}
 ${t.example?`<small>${W('sample')}</small>`:''}
 ${t.audioId?`<div class="recorded" data-clip="${t.audioId}"><small>${I('wave')} ${W('original')} · ${speaker(t.lang)}</small></div>`:''}`
}
function authorView(){
 const p=authorPhase(),event=current(),tip=reportTip(),r=visibleRecipe(db.approved||db.draft);
 const more=`<div class="voiceOptions">${p==='welcome'?btn('type','type','flat','keyboard'):btn('read','read','flat','sound')}${p!=='welcome'?btn('recipe','recipe','flat','note'):''}
 ${!db.approved&&!db.media?btn('media','media','flat','photo'):attachment()}</div>`;
 let title='',lead='',card='',choices='',foot='',label='';
 if(p==='welcome'){
  title=W('intro');lead=W('opening');
  foot=B('try',`<span class="miniPhoto"></span><span><small>${W('demo')}</small><b>${W('try')}</b></span>${I('arrow')}`,'demo');
 }else if(p==='pan'){
  title=db.followLang===L()?db.follow:W('nextPan');label=sampleLabel(db.followProvider);
  lead=W('speakHelp');choices=B('cast',esc(F(1)),'outline');
 }else if(p==='review'){
  title=W('draft');lead=W('panAdded')+' '+r.tools[0].name+'. '+W('nextPrompt');
  card=`<div class="changeBar">${I('check')} ${esc(r.tools[0].name)} ${btn('change','change','flat','pen')}</div>`;
  choices=act('approve','approve','check')
 }else if(p==='ready'){
  title=W('ready');lead=W('askready');choices=act('start')+btn('stuck')
 }else if(p==='question'){
  title=tx(event.originalQuestion,event.lang);label=W('step')+' '+event.stepId.slice(1)+' · '+esc(r.steps.find(x=>x.id===event.stepId)?.title)+' · '+esc(outcome(event));
  lead=W('advice');card=`<div class="fact"><div class="byline">${I('wave')} ${W('suggest')}<small>${sampleLabel(event.provider)}</small></div>
  ${event.observation?`<small>${esc(tx(event.observation,event.lang))}</small>`:''}<div>${showText(event.reply,event.lang)}</div></div>`;
  choices=['agree','correct','why'].map(k=>btn(k,k,k==='correct'?'primary':'outline',({agree:'check',correct:'pen',why:'bulb'})[k])).join('');
 }else if(p==='answer'){
  title=W(composing==='why'?'reason':'advice');lead=tx(event.originalQuestion,event.lang);
  if(!recording)choices=btn('record','record','outline','mic')+(composing==='correct'&&event.issueKey==='seed:16'&&event.stepId==='S2'?btn('example','example','flat'):'')+btn('cancel','cancel','flat');
  card='<div id="record"></div>'
 }else if(p==='preview'||p==='saved'){
  const t=p==='preview'?draftTip:tip;title=W(p==='preview'?'preview':'saved');lead=p==='preview'?W('tipPrompt'):tx(event.originalQuestion,event.lang);
  card=`<div class="fact good"><div class="byline">${I(p==='preview'?'pen':'check')} ${esc(t.author)} · ${t.stepId} · ${esc(W(t.action))}</div>${tipMarkup(t)}</div>`;
  choices=p==='preview'?act('approveTip','approveTip','check')+btn('edit','edit','flat'):act('replay')+btn('remove','remove','flat danger')
 }
 if(db.approved&&event){
  foot=`<div class="historyLinks">${btn('history','history','flat','chat')}${db.reports.length>1?`<select aria-label="Exchange" id="report">${db.reports.map((e,i)=>`<option value="${e.id}" ${event.id===e.id?'selected':''}>#${i+1} · ${e.stepId}</option>`).join('')}</select>`:''}</div>`;
 }
 const extra=p==='question'?W('suggest')+'. '+tx(event.reply,event.lang)+'. '+outcome(event):['preview','saved'].includes(p)?tx((draftTip||tip)?.text,(draftTip||tip)?.lang):'';
 readText=[title,extra,lead].filter(Boolean).join(' ');
 return `<section class="conversation ${p==='welcome'?'welcome':p}" aria-live="polite">
 ${p==='welcome'?'<div class="steam" aria-hidden="true">'+[11,22,36,54,41,27,40,64,46,33,21,12,21,31,26,16,8].map((v,i)=>`<i style="--h:${v}px;--d:${i*-.098}s"></i>`).join('')+'</div>':''}
 ${label?`<div class="eyebrow accent">${label}</div>`:''}
 <h1>${esc(title)}</h1>${card}
 <p class="lead">${esc(lead)}</p>
 ${error?`<p class="warning">${esc(error)}</p>`:''}
 ${state?`<div class="running">${I('wave')} ${esc(hearLabel())}</div>`:''}
 ${recording?'':typing?textbox():micBar()}
 ${!state&&!typing&&!recording?`<div class="row actions">${choices}</div>${more}${foot}`:''}
 ${!db.approved&&db.source&&!db.example?`<small class="fixedNote">${esc(W('fixed'))}</small>`:''}
 </section>`
}
function learnerView(){
 if(!cook){readText=W('blocked');return `<section class="empty">${I('lock')}<h2>${W('blocked')}</h2>${btn('author','author','primary')}</section>`}
 const r=visibleRecipe(db.approved),idx=cook.index,st=step(openCook({...db,approved:r})),src=r.steps[idx];
 const names=src.tools.map(id=>r.tools.find(t=>t.id===id).name).join(' · ');
 const list=src.ingredients.map(id=>{const i=r.ingredients.find(x=>x.id===id);return `<div class="pair"><span>${esc(i.name)}</span><b>${esc(src.amounts?.[id]||i.quantity+' '+i.unit)}</b></div>`}).join('');
 let answer='',recall=db.reports.filter(e=>e.stepId===src.id&&match(db,e)).at(-1);
 const q=recall?(recall.issueKey.startsWith('seed:')?tx(recall.originalQuestion,recall.lang):recall.originalQuestion):idx===1?F(16):F(25);
 readText=[st.title,st.text,st.tip,src.authorNote].filter(Boolean).join('. ');
 if(state)answer=`<div class="running">${I('wave')} ${esc(hearLabel())}</div>`;
 else if(turn){
  const t=turn.tip,a=turn.answer;
  answer=`<div class="asked"><span>${esc(turn.question)}</span>${B('dismiss',I('x'),'round','aria-label="Close"')}</div>`;
  if(t){
   readText=[t.action==='why'?tx(db.reports.find(e=>e.id===t.reportId).reply,db.reports.find(e=>e.id===t.reportId).lang):'',tx(t.text,t.lang)].filter(Boolean).join('. ');
   answer+=`<div class="answer authorTip"><div class="byline">${I('check')} ${W('from')}<small>${esc(t.author)} · ${t.stepId}</small></div>${tipMarkup(t)}</div>`
  }else if(a){
   readText=a.text;
   answer+=`<div class="answer"><div class="byline">${I('wave')} ${W('suggest')}<small>${sampleLabel(a.provider)}</small></div><p class="verbatim">${esc(a.text)}</p>
   ${turn.reportId?`<div class="shared">${I('check')} ${W('shared')} ${btn('author','author','flat','arrow')}</div>`:result!==null?`<div class="confirm"><h3>${W('checkShare')}</h3><p class="fine">${W('step')} ${idx+1} · ${esc(st.title)}</p>
   ${turn.observation?`<p>${esc(turn.clarification)} · ${esc(turn.observation)}</p>`:''}<p>${W('consent')}</p><small>${W('optional')}</small>
   <div class="row">${['helped','still'].map(k=>btn(k,k,'outline','',`aria-pressed="${result===k}"`)).join('')}</div><div class="row">${btn('cancel','cancel','flat') }${act('confirm','confirm','share')}</div></div>`:btn('share','share','flat share','share')}</div>`;
   if(result!==null)readText=W('checkShare')+' '+W('consent')
  }else if(turn.clarification){
   readText=turn.clarification;
   answer+=`<div class="answer"><small>${sampleLabel(turn.promptSource)}</small><h3>${esc(turn.clarification)}</h3><div class="row">${(turn.choices||[]).map((v,i)=>B('observe-'+i,esc(v),'outline')).join('')}</div></div>`
  }
 }else answer=`<h3 class="askTitle">${I('wave')} ${W('ask')}</h3>${B('suggest',esc(q)+I('arrow'),'suggest','data-q="'+esc(q)+'"')}`;
 const last=idx===2;
 return `<div class="cookTop"><div class="currentStage"><b>${esc(r.title)}</b><span>${W('step')} ${idx+1} / 3</span></div>${btn('recipe','recipe','flat','note')}<i class="stepTrace" style="--progress:${(idx+1)*100/3}%"></i></div>
 <div class="cook"><section class="step"><h1>${esc(st.title)}</h1>
 ${L()!==db.approved.lang?translatedLabel(db.approved.lang,L()):''}
 <p class="instruction">${esc(st.text)}</p>${st.tip?`<div class="cue">${I('bulb')}<span>${esc(st.tip)}</span></div>`:''}
 ${src.authorNote?`<p class="note">${esc(src.authorNote)}</p>`:''}
 <div class="stepTools">${st.seconds&&!cook.timers.length?btn('timer','timer','soft','timer'):''}${btn('read','read','flat','sound')}${attachment()}</div>
 <div id="askPanel" aria-live="polite">${answer}</div>
 ${error?`<p class="warning">${esc(error)}</p>`:''}
 <div class="questions">${micBar(true)}
 ${result===null&&!state?`<form class="inputRow" id="askForm"><input id="question" autocomplete="off" maxlength="450" value="${esc(entry)}" aria-label="${W('ask')}" placeholder="${esc(W('ask'))}" required><button class="primary" aria-label="${W('send')}">${I('send')}</button></form>`:''}</div></section>
 <aside id="cookIngredients">${db.media?'<div id="mediaTile"></div>':'<div class="photo" role="img" aria-label="Dosa"></div>'}<div class="sideBody"><h3>${W('forstep')}</h3>${list}<p class="toolList">${esc(names)}</p><div class="byMeera">${I('note')} ${esc(r.author)} · v1</div></div></aside></div>
 <div class="nav"><div>${idx?btn('prev','prev','flat','back'):''}</div><div class="dots">${r.steps.map((x,i)=>`<i class="${idx===i?'here':''}"></i>`).join('')}</div>${act(last?'done':'next',last?'done':'next',last?'check':'arrow')}</div>`
}
function draw(top=false,translated=false){
 $('endVoice').textContent=W('endVoice');$('endVoice').hidden=!continueVoice;
 $('toast').hidden=true;
 document.body.dataset.role=role;document.body.dataset.state=state;document.documentElement.lang=L();header();
 $('view').innerHTML=role==='author'?authorView():learnerView();
 $('build').textContent=(live?'Gemini · '+W('private'):W('demo')+' · '+W('private'))+'  /  '+BUILD+(persistent?'':' · Session only');
 if(top){window.scrollTo({top:0,behavior:'instant'});$('view').focus({preventScroll:true})}
 if(typing){$('utterance')?.focus()}
 attachedPlayers=attachAudio();clock();updateSpeech();if(!translated)translateVisible();
 if($('mediaTile'))showAsset($('mediaTile'),true)
}
function prompt(top=false){
 draw(top);
 if(role==='learner'&&turn)requestAnimationFrame(()=>$('askPanel')?.scrollIntoView({block:'nearest'}));
 if(continueVoice&&turnFromMic&&['pan','review','answer','preview','clarify'].includes(phase())&&!state&&!error){
  turnFromMic=false;
  return queueVoice()
 }
 if(continueVoice)stopConversation();
 if(autoSpeak&&!state&&!error){
  const token=pending,here=turn,screen=role;
  const current=()=>token===pending&&turn===here&&role===screen&&!state&&!drawer&&!document.hidden&&!typing&&!recording&&!listening();
  if(turn?.tip?.audioId&&L()===turn.tip.lang){
   attachedPlayers.then(()=>{
    const player=document.querySelector('#askPanel audio');if(!player||!current())return;
    player.play().catch(()=>{})
   });return
  }
  if(live&&turn?.tip&&lastTranslation&&L()!==turn.tip.lang){
   lastTranslation.then(()=>{if(current()&&tx(turn.tip.text,turn.tip.lang)!==turn.tip.text)speak(readText,L(),false)});
   return
  }
  if(!turn?.tip||L()===turn.tip.lang||tx(turn.tip.text,turn.tip.lang)!==turn.tip.text)speak(readText,L(),false)
 }
}
function clock(){
 const t=cook?.timers[0],el=$('clock');
 if(!t){el.hidden=true;el.replaceChildren();el.removeAttribute('data-deadline');el.dataset.id='';return}
 const info=countdown(t.end),id=t.end+'-'+info.expired+'-'+L();
 if(el.dataset.id!==id){
  el.hidden=false;el.dataset.id=id;el.dataset.deadline=t.end;
  el.innerHTML=`${I('timer')}<b>${F(0)}</b><span id="time"></span>${B('extend','+1 min','flat')}${B('stopTimer',info.expired?'✓':I('stop'),'flat','aria-label="Stop timer"')}`
 }
 const label=info.expired?'00:00 ✓':info.display;
 if($('time').textContent!==label)$('time').textContent=label;
 if(info.expired&&alerted!==t.end){alerted=t.end;alarm.play();toast(F(11))}
}
function setTimer(action){
 if(!cook||action==='start'&&(cook.index!==1||cook.timers.length))return;
 alarm.arm();timer(cook,action,Date.now(),cook.timers[0]?.index??cook.index);saveCook(db,cook);save();clock();
 if(role==='learner'&&!state)draw()
}
async function showAsset(host,tile=false){
 const media=db.media;
 if(!media)return;
 try{
  const blob=await getBlob(media.id);
  if(!host.isConnected||db.media!==media||!blob)return;
  if(!mediaURL)mediaURL=URL.createObjectURL(blob);
  const el=document.createElement(media.video?'video':'img');el.src=mediaURL;
  if(media.video){el.controls=true;el.playsInline=true;el.preload='metadata'}else{el.alt=media.name;if(tile)el.onclick=()=>attachmentSheet()}
  el.onerror=()=>{host.textContent='This format can’t be displayed on this device.'};
  host.replaceChildren(el);
 }catch{host.textContent='Attachment unavailable'}
}
function releaseMedia(){if(mediaURL)URL.revokeObjectURL(mediaURL);mediaURL=null}
function attachmentSheet(){
 hush();const m=db.media;
 sheet(m?W('attached'):W('media'),`<div id="asset"></div><p class="fine">${m?esc(m.name)+' · ':''}JPEG / PNG / WebP / MP4 / WebM / MOV · 24 MB</p><p>${I('lock')} ${W('private')} · ${W('deviceMedia')}</p>
 ${!db.approved?`<div class="row spread">${m?B('deleteMedia','Remove','flat danger'):''}${act('pick','choose','photo')}</div>`:''}`,'attachment');
 if(m)showAsset($('asset'))
}
$('pick').onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';
 if(!f||db.approved||role!=='author')return;
 if(!['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'].includes(f.type)||f.size>24*1024*1024||!f.size)return toast('Choose a supported file up to 24 MB.');
 const before=db;try{
  const id=await putBlob(new Blob([await f.arrayBuffer()],{type:f.type}));if(before!==db||db.approved||role!=='author'){forget(id);return}
  if(db.media)forget(db.media.id);releaseMedia();db.media={name:f.name,id,video:f.type.startsWith('video')};save();close();draw()
 }catch{close();toast('Device storage unavailable. You can continue without media.')}
};
function changeStep(i){
 if(!cook||i<0||i>2)return;
 cancel();turn=null;result=null;cook.index=i;saveCook(db,cook);save();prompt(true)
}
async function ask(q,obs=''){
 if(role!=='learner'||!cook||!norm(q))return;
 const idx=cook.index,l=L(),r=visibleRecipe(db.approved),s=scope(r,idx,q,obs);
 const previous=obs?turn:null;result=null;
 turn={...s,stepTitle:r.steps[idx].title,question:q,lang:l,observation:obs,clarification:previous?.clarification||null};
 const tip=match(db,s);
 if(tip){turn.tip=tip;prompt();return}
 const conditional=!obs&&db.tips.find(t=>t.status==='approved'&&t.observationKey!==keyOf('')&&t.issueKey===s.issueKey&&t.stepId===s.stepId&&t.recipeId===s.recipeId&&t.version===s.version);
 if(conditional){
  const e=db.reports.find(e=>e.id===conditional.reportId);
  turn.clarification=tx(e.clarification,e.lang);turn.promptSource=e.provider;turn.choices=e.issueKey==='seed:19'?[F(21),F(22)]:[tx(e.observation,e.lang)];return prompt()
 }
 let out=sampleReply(r,idx,q,obs),provider='Sample';
 if(live){
  const id=++pending;state='think';draw();
  try{
   const a=await api({kind:'ask',lang:l,recipe:db.approved,question:q,stepId:s.stepId,...(obs?{observation:obs,clarification:turn.clarification}:{})});
   out=a.kind==='clarify'?{clarify:a.text}:{text:a.text};provider='Gemini'
  }catch{provider='Fallback'}
  if(id!==pending)return;state=''
 }
 if(out.clarify)Object.assign(turn,{clarification:out.clarify,promptSource:provider,choices:out.choices});
 else turn.answer={kind:'suggestion',text:out.text,provider};
 prompt()
}

function intake(words,l,out={},example=false){
 db.authorLang=l;db.source=words;db.sourceLang=l;db.example=example;db.notes=out.notes||[];
 db.draft=localized(l,null,db.notes);db.phase='pan';db.follow=out.speech||word(l,'nextPan');
 db.followLang=l;db.followProvider=out.speech?'Gemini':live&&!example?'Fallback':'Sample';save();prompt(true)
}
function setPan(pan,raw=pan){
 if(!pan.trim()||pan.length>100)return fallback(W('badPan'));
 db.panSpoken=raw;db.draft=localized(db.sourceLang,knownTranslation(pan,db.sourceLang)||pan,db.notes);db.phase='review';save();prompt(true)
}
function previewTip(text='',id=null,example=false,language=L()){
 const e=current();if(!e||!composing)return;
 draftTip=makeTip(db,e,composing,text,id);draftTip.example=example||composing==='agree'&&e.provider!=='Gemini';
 draftTip.lang=composing==='agree'?e.lang:language;prompt(true)
}
function fallback(message){
 stopConversation();state='';error=message||W('micOff');typing=role==='author';draw();if(role==='learner')$('question')?.focus()
}
function playVoice(resuming=false){
 if(listening()){finishMic();return}
 if(state||recording)return;
 hush();autoSpeak=true;error='';typing=false;
 if(!live&&!recognitionAvailable())return fallback(W('micOff'));
 if(!consent){
  sheet(W('talk'),`<p>${W(live?'liveVoice':'demoVoice')}</p>${followSetting()}
  <div class="row spread">${btn('type','type','flat')}${act('voiceConsent','talk','mic')}</div>`,'mic');return
 }
 if(!resuming)stopConversation();
 continueVoice=handsFree;
 const id=++pending;
 state='opening';draw();
 listen(L(),live,()=>{if(id!==pending)return;state='listen';draw()},(data,clip)=>{
  if(id!==pending)return;state='';turnFromMic=true;run(data,clip)
 },()=>{if(id===pending)fallback(W('micOff'))},handsFree)
}
async function run(input,clip){
 if(state||recording)return;
 const phaseAtStart=phase(),lang=L(),id=++pending;
 let out=null,typed=input.text?.trim()||'';
 error='';typing=false;entry='';hush();
 if(live&&!(typed&&['cook','clarify'].includes(phaseAtStart))){
  state='think';draw();
  try{out=await api({kind:'turn',phase:phaseAtStart,lang,...input})}
  catch{if(id!==pending)return;if(!typed)return fallback(W('noAudio'))}
  if(id!==pending)return;state=''
 }
 const text=out?.heard||typed;if(!text)return fallback();
 const l=out?.language||detect(text,lang);
 let action=validate(phaseAtStart,out?.action||intent(phaseAtStart,text),text);
 if(!live&&phaseAtStart==='welcome'&&['try','media','photo','video','read'].includes(intent('welcome',text)))action=intent('welcome',text);
 // New narration can establish the author's language. A learner keeps their selected output language.
 if(role==='author'&&!db.approved&&phaseAtStart==='welcome'&&l!==lang){db.authorLang=l;save()}
 if(action==='tell')return intake(text,l,out||{});
 if(action==='pan')return setPan(out?.value||text,text);
 if(action==='sayTip')return previewTip(text,clip?stageAudio(clip):null,false,l);
 if(action==='ask')return ask(text);
 if(action==='observe')return ask(turn.question,text);
 if(action==='unknown')return fallback(W('unknown'));
 if(role==='author'&&phaseAtStart==='answer'&&action==='cancel')return dispatch('cancel');
 if(continueVoice&&!['agree','correct','why','change','example','suggest'].includes(action))stopConversation();
 if(state==='')draw();
 return dispatch(action)
}
async function dispatch(a,b){
 if(a!=='read'&&a!=='mic')hush();
 if(a==='close'){close();return}
 if(a==='endVoice'){cancel();draw();return}
 if(a==='info'){
  if(state||recording){cancel();draw()}
  return sheet(W('private'),`<p><b>Stir · DOSA-03</b></p>
  <p>${live?'Stir uses Gemini for this conversation. Tap Talk to record one turn, then Done speaking. Each voice turn and typed message goes to Gemini. A turn stops at 74 seconds.':'This preview uses sample recipe text, replies and local commands. Browser dictation may use its own online service. Use the local Gemini launcher for direct voice turns.'}</p>
  <p>Choose a language for each role. The dosa quantities, timings and steps are fixed. The author supplies the pan. The sample has four language versions. ${"Custom text "+(live?'can be translated by Gemini.':'stays in its original language without Gemini.')}</p>
  <p>Read aloud uses an available device voice. Record original voice keeps the clip in this browser. In Gemini mode a dictated correction includes your actual audio in the preview. Approval saves it for the next cook. Photos and videos stay local. Anyone using the same profile can switch roles.</p>
  ${followSetting()}<label class="verify"><input type="checkbox" id="auto" ${autoSpeak?'checked':''}>${W('read')} · Use device voice after each turn</label>
  <div class="row spread">${B('reset',I('reset')+' Reset demo','flat danger')}${B('close',I('check')+' OK','primary')}</div>`,'settings')
 }
 if(a==='reset')return sheet('Reset this demo?',`<p>Clear this demo’s recipe, timer, tips, local clips and media on this device?</p><div class="row spread">${btn('close','cancel','flat')}${B('wipe','Reset demo','primary')}</div>`);
 if(a==='wipe'){cancel();discardTip();db=fresh();cook=null;result=null;turn=null;role='author';activeReport=null;translations.clear();releaseMedia();save();draw(true);await forgetAll();return}
 if(a==='author'||a==='learner')return chooseRole(a);
 if(a==='mic')return playVoice();
 if(a==='voiceConsent'){handsFree=$('follow').checked;close();consent=true;return playVoice()}
 if(a==='cancel'){
  const busy=!!state||typing;cancel();if(!busy){if(result!==null)result=null;else if(composing)discardTip();else turn=null}return draw()
 }
 if(a==='extend'||a==='stopTimer')return setTimer(a==='extend'?'add':'done');
 if(state||recording)return;
 error='';
 if(a==='type'){close();typing=true;entry='';draw();return}
 if(a==='read'){if(nowReading){hush();updateSpeech()}else speak();return}
 if(a==='original'||a==='recipe')return recipe(a==='original');
 if(a==='readRecipe'){const r=visibleRecipe(db.approved||db.draft);speak([r.title,...r.ingredients.map(i=>i.quantity+' '+i.unit+' '+i.name),...r.tools.map(t=>t.name),...r.steps.flatMap(s=>[s.text,s.cue,s.authorNote])].filter(Boolean).join('. '));return}
 if(a==='media'||a==='photo'||a==='video'||a==='attached'){if(a==='attached'&&!db.media)return;return attachmentSheet()}
 if(a==='pick'){$('pick').click();return}
 if(a==='deleteMedia'&&!db.approved){forget(db.media.id);delete db.media;releaseMedia();save();close();return draw()}
 if(a==='try'&&!db.approved)return intake(telling(L()),L(),{},true);
 if(a==='cast')return setPan(F(1));
 if(a==='change'&&!db.approved){db.phase='pan';db.draft=localized(db.sourceLang,null,db.notes);save();return prompt()}
 if(a==='approve'&&db.phase==='review'){
  close();approve(db);cook=openCook(db);save();return prompt(true)
 }
 if(a==='start'||a==='replay'){
  if(a==='replay'&&current()){cook.index=db.approved.steps.findIndex(s=>s.id===current().stepId);saveCook(db,cook);save()}
  return chooseRole('learner')
 }
 if(a==='timer')return setTimer('start');
 if(a==='next'||a==='prev')return changeStep(cook.index+(a==='next'?1:-1));
 if(a==='done')return sheet(F(0)+' ✓',`<p>${W('done')}</p>${btn('again','start','primary')}`);
 if(a==='again')return changeStep(1);
 if(a==='suggest')return ask(b.dataset.q);
 if(a.startsWith('observe-'))return ask(turn.question,turn.choices[+a.split('-')[1]]);
 if(a==='dismiss'){turn=null;result=null;return draw()}
 if(a==='share'&&!turn?.answer){toast(W('ask'));return}
 if(a==='share'&&turn?.answer&&!turn.reportId){result='';return prompt()}
 if(a==='helped'||a==='still'){if(result!==null)result=result===a?'':a;return draw()}
 if(a==='confirm'&&result!==null&&turn?.answer&&!turn.reportId){
  const e=share(db,turn,result==='helped'?'Helped':result==='still'?'Still stuck':null);
  discardTip();activeReport=turn.reportId=e.id;result=null;save();return draw()
 }
 if(a==='stuck'){
  if(!current()){if(autoSpeak)speak(W('noQuestions'));toast(W('noQuestions'));return}
  const e=current(),r=visibleRecipe(db.approved),idx=r.steps.findIndex(s=>s.id===e.stepId);
  const text=[r.steps[idx].title,tx(e.originalQuestion,e.lang),outcome(e),W('suggest'),tx(e.reply,e.lang)].join('. ');
  sheet(W('stuck'),`<p>${esc(text)}</p><small>${W('savedExchange')} · ${sampleLabel(e.provider)}</small><div>${btn('history','history','soft')}</div>`);if(autoSpeak)speak(text,L(),false);return
 }
 if(a==='history')return exchangeOriginal();
 if(a==='readHistory'){const e=current();return speak(e.originalQuestion+' '+e.reply,e.lang)}
 if(['agree','correct','why'].includes(a)&&current()){
  discardTip();composing=a;
  if(a==='agree')return previewTip();
  return prompt(true)
 }
 if(a==='example')return previewTip(F(18),null,true);
 if(a==='record'){
  recording=true;draw();
  const token=++pending;
  await record(id=>{recording=false;if(token!==pending){if(id)forget(id);return}if(!id)return fallback();previewTip('',id)});
  const stop=document.querySelector('.recording');if(stop)stop.textContent=W('stop');
  return
 }
 if(a==='edit'&&draftTip){
  const value=draftTip.action!=='agree'?draftTip.text:'';
  const old=draftTip.action;discardTip();
  if(old!=='agree'){composing=old;entry=value;typing=!!value}
  return draw(true)
 }
 if(a==='approveTip'&&draftTip){
  const tip=draftTip;if(tip.audioId&&persistent){
   const token=++pending;state='think';draw();
   try{await persistClip(tip.audioId)}catch{state='';error='Could not save clip. '+W('type');draw();return}
   if(tip!==draftTip||token!==pending){if(tip!==draftTip)forget(tip.audioId);return}state=''
  }
  publish(db,tip);draftTip=null;composing='';save();return prompt(true)
 }
 if(a==='remove')return sheet(W('remove')+'?',`<div class="row spread">${btn('close','cancel','flat')}${btn('removeYes','remove','primary')}</div>`);
 if(a==='removeYes'){
  const t=reportTip();if(!t)return;if(t.audioId)forget(t.audioId);t.status='removed';t.text='';t.audioId=null;
  translations.clear();save();close();return draw()
 }
}
document.addEventListener('submit',e=>{
 e.preventDefault();stopConversation();const v=$(e.target.id==='message'?'utterance':'question').value.trim();if(v)run({text:v})
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.id==='utterance'){e.preventDefault();$('message').requestSubmit()}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(!b||b.disabled)return;if(continueVoice&&b.dataset.do!=='mic'&&!state)stopConversation();dispatch(b.dataset.do,b)});
document.addEventListener('change',e=>{
 if(e.target.id==='lang')changeLanguage(e.target.value);
 if(e.target.id==='auto')autoSpeak=e.target.checked;
 if(e.target.id==='follow'&&drawer==='settings')handsFree=e.target.checked;
 if(e.target.id==='report'){cancel();discardTip();activeReport=e.target.value;draw()}
});
function hide(){stopConversation();hush();if(listening()||recording){cancel();draw()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else clock()});
window.addEventListener('pagehide',hide);
$('sheet').onclose=()=>{if(!$('sheet').open){drawer='';$('modal').replaceChildren();hush();updateSpeech()}};
setInterval(clock,400);draw();

