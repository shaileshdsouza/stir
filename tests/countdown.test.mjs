import test from 'node:test';
import assert from 'node:assert/strict';
import {COUNTDOWN_LIMITS,countdown,createCountdownDeadline,spokenRemaining} from '../app/countdown.mjs';

test('remaining time is ceiling of absolute deadline distance, with zero-padded minutes and seconds',()=>{
 const start=1720000000000;
 const end=createCountdownDeadline(70,{now:start});
 assert.equal(end,start+70_000);
 assert.deepEqual(countdown(end,start),{remainingSeconds:70,display:'01:10',spoken:'1 minute and 10 seconds remaining',expired:false});
 assert.equal(countdown(end,start+1).display,'01:10');
 assert.equal(countdown(end,start+1_000).display,'01:09');
 assert.equal(countdown(end,end-1).display,'00:01');
 assert.deepEqual(countdown(end,end),{remainingSeconds:0,display:'00:00',spoken:'No time remaining',expired:true});
 assert.deepEqual(countdown(end,end+999),countdown(end,end));
});

test('dry mode uses one simulated second per published minute and never expires earlier because of rounding',()=>{
 const start=2000;
 assert.equal(createCountdownDeadline(720,{now:start,dry:true}),14000);
 assert.equal(createCountdownDeadline(720,{now:start}),722000);
 assert.equal(createCountdownDeadline(30,{now:start,dry:true}),2500);
 assert.equal(countdown(2500,2499).display,'00:01');
 assert.equal(countdown(2500,2500).expired,true);
 assert.equal(createCountdownDeadline(.001,{now:start,dry:true}),2001);
});

test('source-verified maximum is finite in dry and real modes; invalid values stay unknown',()=>{
 for(const dry of [false,true]){
  const max=dry?COUNTDOWN_LIMITS.drySeconds:COUNTDOWN_LIMITS.realSeconds;
  const end=createCountdownDeadline(COUNTDOWN_LIMITS.sourceSeconds,{now:0,dry});
  assert.equal(end,max*1000);
  assert.equal(countdown(end,0).remainingSeconds,max);
  assert.equal(createCountdownDeadline(COUNTDOWN_LIMITS.sourceSeconds+1,{now:0,dry}),null);
 }
 for(const invalid of [null,undefined,NaN,Infinity,'20',-20,0])assert.equal(createCountdownDeadline(invalid,{now:0}),null);
 for(const invalid of [null,undefined,NaN,Infinity,'20'])assert.equal(countdown(invalid,0),null);
 assert.equal(countdown(0,NaN),null);
});

test('spoken form handles singular, plural, and large minute displays without wraparound',()=>{
 assert.equal(spokenRemaining(1),'1 second remaining');
 assert.equal(spokenRemaining(60),'1 minute remaining');
 assert.equal(spokenRemaining(3661),'1 hour, 1 minute and 1 second remaining');
 assert.equal(spokenRemaining(7200),'2 hours remaining');
 assert.equal(spokenRemaining(null),null);
 assert.equal(countdown(7200000,0).display,'120:00');
});
