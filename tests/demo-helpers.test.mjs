import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreparedScript} from '../app/demo-script.mjs';
import {DEMO_RATE_CARD,estimateDemoCost,estimateUsageSnapshot} from '../app/demo-cost.mjs';
import {initial} from '../app/shak.mjs';
import {usageSample} from '../app/usage.mjs';

const one=(modality,tokens)=>[{modality,tokens}];
const accounted={thoughtTokens:0,cachedTokens:0,toolInputTokens:0};
const audio={
 model:'gemini-3.8-live',inputTokens:100151,outputTokens:26528,
 inputByModality:one('AUDIO',100151),outputByModality:one('AUDIO',26528),...accounted
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,String(a));

test('prepared plan is six complete steps, 12 ingredients, equipment and four guarded timers before cooking',()=>{
 const state=initial(), before=JSON.stringify(state);
 for(const lang of ['en','hi','kn']){
  const snapshot=createPreparedScript(state,lang);
  assert.equal(snapshot.language,lang);
  assert.equal(snapshot.preparation.providerCalls,0);
  assert.equal(snapshot.preparation.model,null);
  assert.equal(snapshot.ingredients.length,12);
  assert.equal(snapshot.equipment.length,2);
  assert.deepEqual(snapshot.steps.map(x=>x.id),['prep','veg','spice','sauce','eggs','serve']);
  assert.equal(snapshot.steps.filter(x=>x.timer).length,4);
  assert.ok(snapshot.steps.every(x=>x.lesson&&x.line&&x.source));
  for(const step of snapshot.steps.filter(x=>x.timer)){
   assert.ok(step.timer.confirmation&&step.timer.recipeSeconds>0&&step.timer.expiryCheck.text);
   assert.equal(step.timer.advancesOnExpiry,false);
   assert.equal(step.timer.recipeSeconds,step.timer.demoSeconds*60);
  }
  assert.equal(Object.isFrozen(snapshot.steps[0]),true);
  assert.equal(JSON.parse(JSON.stringify(snapshot)).schema,2);
 }
 assert.equal(JSON.stringify(state),before);
});

test('prepared script uses known appliance and selected substitution without requiring a live model',()=>{
 const snapshot=createPreparedScript({...initial(),appliance:'induction',dry:true,oil:'refined sunflower oil'});
 assert.equal(snapshot.mode,'dry-run');
 assert.match(snapshot.steps[1].line,/refined sunflower oil/);
 assert.match(snapshot.steps[1].cue,/hob’s medium setting/);
 assert.equal(snapshot.ingredients.find(x=>x.id==='oil').name,'Refined sunflower oil');
});

test('published pricing stays model and modality specific',()=>{
 const live=estimateDemoCost(audio);
 assert.equal(live.status,'estimated');
 near(live.usd,.618789);
 assert.equal(live.asOf,DEMO_RATE_CARD.asOf);
 assert.match(live.scope,/not actual billing/);
 const inMix=[{modality:'AUDIO',tokens:10_000},{modality:'TEXT',tokens:90_151}];
 const mixed=estimateDemoCost({...audio,inputByModality:inMix,outputByModality:one('TEXT',26528)});
 near(mixed.usd,(10_000*3+90_151*.75+26528*4.5)/1e6);
 const text=estimateDemoCost({...audio,model:'gemini-3.1-flash-lite',inputByModality:one('TEXT',100151),outputByModality:one('TEXT',26528)});
 near(text.usd,(100151*.25+26528*1.5)/1e6);
 const tts=estimateDemoCost({...audio,model:'gemini-3.8-flash-lite-tts',inputByModality:one('TEXT',100151)});
 near(tts.usd,(100151*.5+26528*6)/1e6);
});

test('unknown metadata, unknown models, impossible modalities, and expired pricing are not zero',()=>{
 for(const payload of [
  {...audio,model:'gemini-missing'},{...audio,model:'__proto__'}, {...audio,inputTokens:null},
  {...audio,inputByModality:null},{...audio,inputByModality:one('AUDIO',1)},
  {...audio,outputByModality:one('IMAGE',26528)},{...audio,toolInputTokens:8},{...audio,thoughtTokens:null}
 ]) assert.equal(estimateDemoCost(payload).usd,null);
 const extras=estimateDemoCost({...audio,thoughtTokens:null});
 assert.equal(extras.status,'unavailable');
 near(extras.baseUsd,.618789);
 const expired=estimateDemoCost({...audio,model:'gemini-3.8-flash-lite-tts',inputByModality:one('TEXT',100151)},{onDate:'2027-01-01'});
 assert.equal(expired.usd,null);
 assert.match(expired.reason,/expired/);
 const realZero=estimateDemoCost({...audio,inputTokens:0,outputTokens:0,inputByModality:null,outputByModality:null});
 assert.equal(realZero.usd,0);assert.equal(realZero.status,'estimated');
});

test('existing normalized app usage adapts without inventing missing counts',()=>{
 const raw={promptTokenCount:100,candidatesTokenCount:50,
  promptTokensDetails:[{modality:'TEXT',tokenCount:100}],
  candidatesTokensDetails:[{modality:'AUDIO',tokenCount:50}],
  cachedContentTokenCount:0,toolUsePromptTokenCount:0,thoughtsTokenCount:0};
 near(estimateUsageSnapshot('models/gemini-3.8-live',usageSample(raw)).usd,.000675);
 delete raw.thoughtsTokenCount;
 assert.equal(estimateUsageSnapshot('gemini-3.8-live',usageSample(raw)).usd,null);
});
