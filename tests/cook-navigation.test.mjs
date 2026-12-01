import test from 'node:test';
import assert from 'node:assert/strict';
import {cookNavigation,confirmedCookNavigation} from '../app/cook-navigation.mjs';
import {routeHybridTurn} from '../app/hybrid-voice.mjs';
import {confirmedHostedAction,LiveVoice} from '../app/live.mjs';

test('recognizes the same reviewed step controls in all five demo languages',()=>{
 const languages=[
  ["Let’s go on to the next one.",'go back a step','repeat step'],
  ['अगले स्टेप पर चलें।','पिछला कदम','फिर से बताइए'],
  ['ಮುಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗೋಣ','ಹಿಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗಿ','ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ'],
  ['తర్వాతి స్టెప్‌కి వెళ్దాం!', 'మునుపటి దశ', 'ఈ దశను మళ్లీ చెప్పండి'],
  ['次のステップに進んでください。','前のステップに戻って','もう一度言ってください']
 ];
 for(const phrases of languages)for(const [i,action] of ['next','previous step','repeat'].entries()){
  const phrase=phrases[i];
  assert.equal(cookNavigation(phrase),action,phrase);
  assert.deepEqual(routeHybridTurn(phrase,{timerOffered:true}),{kind:'local',command:action},phrase);
  assert.equal(confirmedHostedAction(action,phrase),action,phrase);
 }
});
test('questions, negation, unsupported wording and model-only guesses do not move the cook',()=>{
 for(const phrase of ['next step?','अगला कदम?','ಮುಂದಿನ ಹಂತ?','తదుపరి దశ?','次のステップ？','Wait, not the next step','अगले कदम पर मत जाओ','次のステップに進まないで','次のステップは何ですか','skip two steps','next and start the timer','yes','please','']){
  assert.equal(cookNavigation(phrase),null,phrase);
  assert.equal(confirmedHostedAction('next',phrase),null,phrase);
  assert.notEqual(routeHybridTurn(phrase).command,'next',phrase);
 }
 assert.equal(confirmedHostedAction('next','もう一度'),null);
 assert.equal(confirmedHostedAction('start timer','次のステップ',{allowImportedTimer:true}),null);
 assert.equal(confirmedHostedAction('confirm timer','次のステップ',{allowImportedTimerConfirmation:true}),null);
});
test('Live gives movement only one current matching transcript per turn, not absent or duplicate callbacks',()=>{
 for(const hosted of [true,false]){
  let now=1000;
  const actions=[];
  const live=new LiveVoice({clock:()=>now,liveConfig:{hosted},onCommand:(tool,meta)=>{
   actions.push(confirmedCookNavigation(tool,meta.navigationTranscript));
   return 'Result';
  }});
  live.active=true;live.ready=true;live.touch=()=>{};live.send=()=>true;
  const msg=data=>{now+=20;live.message({data:JSON.stringify(data)});};
  const start=()=>msg({voiceActivity:{type:'ACTIVITY_START'}});
  const transcript=text=>msg({serverContent:{inputTranscription:{text}}});
  const tool=(command='next')=>msg({toolCall:{functionCalls:[{id:'one',name:'kitchen_command',args:{command}}]}});
  const complete=()=>msg({serverContent:{outputTranscription:{text:'Done'},turnComplete:true}});
  tool();
  start();transcript('次のステップに進んで');tool();tool();complete();
  start();transcript('తదుపరి దశకు వెళ్దాం?');tool();complete();
  start();transcript('అదే');tool();complete();
  start();transcript('తదుపరి దశకు వెళ్దాం');tool();complete();
  start();transcript('ಮತ್ತೆ ಹೇಳಿ');tool('repeat');complete();
  assert.deepEqual(actions,[null,'next',null,null,null,'next','repeat']);
  live.close();
 }
});
