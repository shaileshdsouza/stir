"""Browser media, permission fallback and local transport checks with no external traffic."""
from check import *
import subprocess,tempfile
sr="""window.SpeechRecognition=class{
 start(){this.onstart();this.t=setTimeout(()=>this.onresult({results:[[{transcript:window.phrase}]]}),100)}
 stop(){}abort(){clearTimeout(this.t)}
};"""
harness="""
import {localServer} from './start.mjs';
const fake=async(url,opts)=>{
 const parts=JSON.parse(opts.body).contents[0].parts,data=JSON.parse(parts[0].text);
 let out;
 if(data.phase){
   if(parts[1]){
    const v=parts[1].inlineData,bytes=Buffer.from(v.data,'base64');
    if(v.mimeType!=='audio/wav'||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'||bytes.readUInt32LE(24)!==16000||bytes.readUInt16LE(22)!==1||bytes.length<2000)throw Error('Audio');
    if(data.phase==='answer')out={heard:'ಮೊದಲು ಕಾವಲಿ ತಣ್ಣಗಾಗಲಿ.',language:'kn',action:'sayTip',value:'',speech:'',notes:[]};
    else out={heard:'ನಾನು ದೋಸೆ ಮಾಡುತ್ತೇನೆ. ತೆಳುವಾಗಿ ಹರಡಿ.',language:'kn',action:'tell',value:'',speech:'ಯಾವ ಕಾವಲಿ ಬಳಸುತ್ತೀರಿ?',notes:['','ತೆಳುವಾಗಿ ಹರಡಿ.','made up']}
   }else out={heard:data.text,language:data.language,action:data.text==='green light'?'approve':data.text==='begin a lesson'?'start':'unknown',value:'',speech:''};
 }else if(data.texts)out={translations:data.texts.map(x=>'Translated test text')};
 else{
   if(data.question==='Not available')return new Response('',{status:429});
   if(data.recipe.author||data.recipe.source||data.recipe.steps[1].authorNote!=='ತೆಳುವಾಗಿ ಹರಡಿ.'||data.stepId!=='S2')throw Error('Unexpected context');
   out={kind:'answer',text:'Exact test response.'}
 }
 return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(out)}]}}]})
};
(await localServer('stub',fake)).listen(0,'127.0.0.1',function(){console.log(this.address().port)})
"""
def check_voice(b):
 p,do,d,db,text,lang,shot,typein,ask,errors=setup(b,390,844,init=sr)
 def say(w):
  p.evaluate("w=>window.phrase=w",w)
  do('mic')
  if d('voiceConsent').count():do('voiceConsent')
  p.wait_for_timeout(225)
 say('Add a photo')
 p.wait_for_selector('#sheet[open]')
 p.set_input_files('#pick','assets/dosa.webp');d('attached').wait_for();do('attached')
 p.wait_for_function("()=>document.querySelector('#asset img')?.naturalWidth>0")
 do('close');p.reload();do('attached')
 p.wait_for_function("()=>document.querySelector('#asset img')?.naturalWidth>0");do('deleteMedia')
 say('Add a video')
 with tempfile.TemporaryDirectory() as tmp:
  clip=Path(tmp)/'test.webm'
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=green:s=160x120:d=1','-c:v','libvpx','-y',str(clip)],check=True)
  p.set_input_files('#pick',clip);d('attached').wait_for()
 do('attached');p.wait_for_function("()=>document.querySelector('#asset video')?.readyState>=1");do('close')
 say('ನಾನು ದೋಸೆ ಮಾಡುತ್ತೇನೆ')
 assert db()['sourceLang']=='kn' and db()['source']=='ನಾನು ದೋಸೆ ಮಾಡುತ್ತೇನೆ'
 say('ಎರಕಹೊಯ್ದ ಕಬ್ಬಿಣದ ಕಾವಲಿ');assert db()['phase']=='review'
 say('ಪಾಕವಿಧಾನ ಅನುಮೋದಿಸಿ');assert db()['approved']['lang']=='kn'
 say('ಅಡುಗೆ ಶುರು ಮಾಡು')
 p.wait_for_function("()=>document.querySelector('#mediaTile video')?.readyState>=1")
 say('Why does the batter tear when I spread it?')
 say('Share my question');say('Confirm share')
 assert db()['reports'][0]['outcome'] is None
 do('author');say('ತಿದ್ದುಪಡಿ');do('record')
 p.wait_for_selector('.recording');p.wait_for_timeout(750);p.click('.recording');p.wait_for_selector('audio')
 do('approveTip');d('replay').wait_for();do('replay');do('suggest')
 p.wait_for_selector('.authorTip audio');p.reload();do('learner');do('suggest')
 p.wait_for_selector('.authorTip audio')
 p.evaluate("()=>document.querySelector('audio').play()")
 p.wait_for_function("()=>document.querySelector('audio').currentTime>0")
 assert not errors
 print('PASS simulated voice actions, photo, video, real MediaRecorder (fake input), original replay and reload')
 p.close()
def check_follow(b):
 driver="""
 window.commands=['Here is my dosa recipe for two.','Cast iron tawa','Approve recipe.'];
 window.turns=0;
 window.SpeechRecognition=class{
  start(){this.onstart();window.turns++;this.t=setTimeout(()=>this.onresult({results:[[{transcript:window.commands.shift()}]]}),150)}
  stop(){}abort(){clearTimeout(this.t)}
 };
 Object.defineProperty(window,'speechSynthesis',{value:{
  getVoices:()=>[{localService:true,lang:'en-IN'}],
  speak(u){window.spoken.push(u.text);this.id=setTimeout(()=>u.onend(),80)},cancel(){clearTimeout(this.id)}
 }});
 window.spoken=[];
 window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
 """
 p,do,d,db,text,lang,shot,typein,ask,errors=setup(b,390,844,init=driver)
 do('mic');p.check('#follow');shot('permission');do('voiceConsent')
 d('start').wait_for(timeout=8000);assert db()['approved']['tools'][0]['name']=='Cast iron tawa'
 assert p.evaluate('window.turns')==3 and 'pan' in p.evaluate("window.spoken[0]").lower()
 assert not d('endVoice').count()
 do('start');do('timer')
 timer=db()['session']['timers'][0]
 ask('Next step?');assert db()['session']['index']==1 and db()['session']['timers'][0]==timer
 ask('Is my pan too hot?');do('observe-1');do('share');do('confirm');do('author')
 p.evaluate("window.commands=['Correct','Wait for the pan to cool.','Approve tip']")
 do('mic');d('replay').wait_for(timeout=8500)
 assert p.evaluate('window.turns')==6 and db()['tips'][0]['text']=='Wait for the pan to cool.'
 do('info');do('reset');do('wipe')
 p.evaluate("window.commands=['I make dosa for two.','a pan']")
 do('mic');d('cast').wait_for();do('endVoice')
 p.wait_for_timeout(850);assert p.evaluate('window.turns')==7
 assert db()['phase']=='pan' and not db()['approved'] and not errors
 print('PASS opt-in continuous voice with simulated speech, explicit approvals and stop, question guard')
 p.close()
def check_failed_mic(b):
 p,do,d,db,text,lang,shot,typein,ask,errors=setup(b,init="window.SpeechRecognition=class{start(){this.onerror()}abort(){}}")
 do('mic');do('voiceConsent');p.fill('#utterance','I make two dosas');p.keyboard.press('Enter');do('cast');do('approve');do('start')
 ask('Is my pan too hot?');do('observe-0');do('share');do('helped');do('confirm');do('author');do('why')
 typein('My pan holds heat for a long time.');do('approveTip');do('replay');do('suggest');do('observe-1')
 assert not p.locator('.authorTip').count()
 ask('Is my pan too hot?');do('observe-0');assert 'My pan holds heat' in text('.authorTip')
 assert not errors
 print('PASS blocked microphone fallback, single clarification, Add why and observation-specific match')
 p.close()
def check_server(b):
 server=subprocess.Popen(['node','--input-type=module','-e',harness],stdout=subprocess.PIPE,text=True)
 try:
  url='http://127.0.0.1:'+server.stdout.readline().strip()+'/'
  p,do,d,db,text,lang,shot,typein,ask,errors=setup(b,url=url)
  assert 'Gemini' in text('#build')
  do('mic')
  if d('voiceConsent').count():do('voiceConsent')
  p.wait_for_selector('[data-do=mic][aria-pressed=true]');p.wait_for_timeout(850);do('mic')
  d('cast').wait_for(timeout=8500)
  assert db()['sourceLang']=='kn' and db()['followProvider']=='Gemini'
  assert db()['notes']==['','ತೆಳುವಾಗಿ ಹರಡಿ.','']
  do('cast');typein('green light');p.wait_for_selector('#utterance')
  assert not db()['approved'];do('cancel');do('approve')
  typein('begin a lesson');d('suggest').wait_for()
  p.wait_for_function("()=>document.querySelector('.note')?.textContent.includes('Translated test text')")
  do('suggest');d('share').wait_for();assert 'Exact test response.' in text('.answer')
  do('share');do('confirm');do('author');do('history')
  assert 'Exact test response.' in text('dialog');do('close');do('agree');do('approveTip')
  do('replay');do('suggest');assert 'Exact test response.' in text('.authorTip')
  ask('Not available');d('share').wait_for()
  assert 'Gemini unavailable' in text('.answer')
  do('share');do('confirm');do('author');do('correct');do('mic')
  p.wait_for_selector('[data-do=mic][aria-pressed=true]');p.wait_for_timeout(780);do('mic')
  p.wait_for_selector('audio');assert 'ಮೊದಲು' in text('.fact')
  do('approveTip');d('replay').wait_for();do('replay');do('suggest')
  p.wait_for_function("()=>document.querySelector('.authorTip')?.innerText.includes('Translated test text')")
  p.wait_for_selector('.authorTip audio')
  assert db()['tips'][-1]['lang']=='kn' and db()['tips'][-1]['audioId']
  assert 'ಮೊದಲು' in db()['tips'][-1]['text']
  assert not errors
  print('PASS loopback Gemini adapter with mocked provider, WAV, language, intent, approval guard, translation, exact Q&A, Agree, fallback')
  p.close()
 finally:
  server.terminate();server.wait()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=boot(pw)
  for test in (check_follow,check_voice,check_failed_mic,check_server):test(b)
  b.close()

