import test from 'node:test';
import assert from 'node:assert/strict';
import {routeHybridTurn,createDecisionBridge} from '../app/hybrid-voice.mjs';
import {onDeviceSpeechAvailability} from '../app/voice.mjs';

test('only exact complete commands are local, and readiness requires an active offer',()=>{
 assert.deepEqual(routeHybridTurn('Next step.'),{kind:'local',command:'next'});
 assert.deepEqual(routeHybridTurn('ಮುಂದೆ'),{kind:'local',command:'next'});
 assert.deepEqual(routeHybridTurn('How much time is left?'),{kind:'local',command:'time left'});
 assert.deepEqual(routeHybridTurn('I’m ready',{timerOffered:true}),{kind:'local',command:'confirm timer'});
 assert.deepEqual(routeHybridTurn('Not yet',{timerOffered:true}),{kind:'local',command:'no'});
 for(const text of ['yes?','ready for the next step','please start the timer when the water boils','no, do not go next'])assert.equal(routeHybridTurn(text,{timerOffered:true}).kind,'clarify',text);
 assert.equal(routeHybridTurn('Ready').kind,'clarify');
 assert.equal(routeHybridTurn('Can I use fresh tomatoes?',{reviewed:true}).kind,'local');
 assert.equal(routeHybridTurn('Can I use fresh tomatoes?').kind,'question');
});

test('optional classifier receives only bounded ambiguous context and cannot execute a returned label',async()=>{
 const calls=[];
 const route=createDecisionBridge(async data=>{calls.push(data);return {choice:'next',confidence:.9};});
 assert.equal(await route('next',{step:2}),null);
 assert.equal(await route('Can I use fresh tomatoes?',{step:2}),null);
 assert.equal(await route('maybe move on',{step:2,timerOffered:false,recipe:'not sent'}),'next');
 assert.deepEqual(calls,[{transcript:'maybe move on',step:2,timerOffered:false}]);
 assert.equal(await createDecisionBridge(async()=>({choice:'confirm_timer',confidence:.98}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(async()=>({choice:'repeat',confidence:.2}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(async()=>({choice:'cancel',confidence:.98}))('maybe move on',{}),null);
 assert.equal(await createDecisionBridge(()=>{throw Error('offline');})('maybe move on',{}),null);
});

test('only an installed, verified on-device recognizer passes readiness; no install call',async()=>{
 const calls=[];
 class Available {get processLocally(){return true;} static async available(args){calls.push(args);return 'available';}}
 class Missing extends Available {static async available(){return 'downloadable';}}
 class Failed extends Available {static async available(){throw Error('policy blocked');}}
 assert.equal(await onDeviceSpeechAvailability('en-IN',Available),'available');
 assert.deepEqual(calls,[{langs:['en-IN'],processLocally:true}]);
 assert.equal(await onDeviceSpeechAvailability('hi-IN',Missing),'not-installed');
 assert.equal(await onDeviceSpeechAvailability('kn-IN',Failed),'unavailable');
 assert.equal(await onDeviceSpeechAvailability('en-IN',class MissingFeature{}),'unsupported');
});
