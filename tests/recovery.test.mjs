import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyFailure,decideRecovery} from '../app/recovery.mjs';

const support={browserSpeechAvailable:true,paidConfigured:true,externalConfigured:true};

test('normal shutdown, visibility, inactivity and 499 do not authorize a network backup',()=>{
 for(const [observation,kind] of [
  [{reason:'user stopped',code:1000},'normal-end'],
  [{reason:'visibility pause'},'paused'],
  [{reason:'idle timeout'},'idle'],
  [{reason:'socket closed',code:1000,clean:true},'normal-end'],
  [{reason:'token rejected',providerStatus:499,httpStatus:502},'client-cancel'],
  [{code:499},'client-cancel']]){
  const outcome=decideRecovery(observation,{...support,requestedRoute:'paid',userConfirmed:true});
  assert.equal(outcome.failure.kind,kind);
  assert.equal(outcome.selected,'local');
  assert.equal(outcome.allowed.external,false);
  assert.equal(outcome.keepCook,true);
  assert.equal(outcome.autoNetworkRetry,false);
 }
});
test('local and provider quotas are differentiated; unknown 502 and bare 429 cannot unlock backup',()=>{
 assert.equal(classifyFailure({reason:'token rejected',httpStatus:429}).kind,'local-limit');
 assert.equal(classifyFailure({reason:'token rejected',providerStatus:429,httpStatus:502}).kind,'provider-quota');
 for(const observation of [{reason:'token rejected',code:429},{reason:'token rejected',httpStatus:502},{reason:'socket closed',code:1013}]){
  assert.equal(decideRecovery(observation,support).allowed.paid,false);
 }
});
test('verified upstream service failure permits a distinct deliberate route choice but never auto-selects it',()=>{
 for(const o of [{providerStatus:503,httpStatus:502},{reason:'socket closed',code:1012}]){
  assert.equal(decideRecovery(o,support).failure.kind,'provider-unavailable');
  assert.equal(decideRecovery(o,support).selected,'local');
  assert.equal(decideRecovery(o,{...support,requestedRoute:'paid'}).confirmationRequired,true);
  assert.equal(decideRecovery(o,{...support,requestedRoute:'paid'}).confirmationRoute,'paid');
  assert.equal(decideRecovery(o,{...support,requestedRoute:'paid',userConfirmed:true}).selected,'paid');
  assert.equal(decideRecovery(o,{...support,requestedRoute:'external',userConfirmed:true}).selected,'external');
  assert.equal(decideRecovery(o,{requestedRoute:'external',userConfirmed:true}).selected,'local');
 }
});
test('transport, access, missing audio, timeout and provider go-away are not broad outage or quota evidence',()=>{
 for(const [o,kind] of [
  [{reason:'socket closed',code:1006},'transport'],
  [{reason:'socket closed',code:1008},'socket-policy'],
  [{reason:'socket closed',code:1013},'transport'],
  [{providerStatus:403,httpStatus:502},'provider-access'],
  [{reason:'provider go-away'},'provider-ending'],
  [{reason:'missing audio'},'missing-audio'],
  [{reason:'setup timeout'},'connection-timeout']]){
   const r=decideRecovery(o,{...support,requestedRoute:'external',userConfirmed:true});
   assert.equal(r.failure.kind,kind);
   assert.equal(r.selected,'local');
 }
});
test('browser speech can be explicitly selected; arbitrary strings and inherited keys cannot become routes',()=>{
 const o={reason:'socket closed',code:1006};
 assert.equal(decideRecovery(o,support).activeRoute,'local');
 assert.equal(decideRecovery(o,{...support,requestedRoute:'browser-speech'}).selected,'browser-speech');
 assert.equal(decideRecovery(o,{requestedRoute:'browser-speech'}).selected,'local');
 assert.equal(decideRecovery(o,{requestedRoute:'constructor'}).selected,'local');
 assert.equal(decideRecovery(null,null).selected,'local');
});
