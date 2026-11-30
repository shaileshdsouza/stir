import test from 'node:test';
import assert from 'node:assert/strict';
import {createUsage,usageSample,estimate} from '../app/usage.mjs';
test('numeric allowlist, missing vs zero and eligible paid-equivalent snapshot',()=>{
 const v=usageSample({promptTokenCount:10,responseTokenCount:0,apiKey:'SECRET',transcript:'SECRET',promptTokensDetails:[{modality:'AUDIO',tokenCount:10,text:'SECRET'}],responseTokensDetails:[{modality:'TEXT',tokenCount:0}]});
 assert.equal(v.total,null);assert.equal(v.output,0);assert.ok(!JSON.stringify(v).includes('SECRET'));
 assert.equal(estimate(v,'gemini-3.8-live'),.00003);
 assert.equal(estimate({...v,cached:10},'gemini-3.8-live'),null);
 assert.equal(estimate({...v,outputByModality:null},'gemini-3.8-live'),null);
});
test('session preserves snapshots without aggregating and records raw-less audio metrics',()=>{
 const u=createUsage();const v=u.live('gemini-3.8-live','v1beta');
 v.ready();v.frame('in',.25);v.frame('out',.5);v.usage({promptTokenCount:20});v.turn();v.usage({promptTokenCount:40});v.end('socket closed',1006);
 const r=u.report().rows[0];
 assert.equal(r.requests,1);assert.equal(r.completedTurns,1);assert.equal(r.audioSecondsSent,.25);
 assert.equal(r.audioSecondsReceived,.5);assert.equal(r.closeCode,1006);
 assert.deepEqual(r.providerUsage.samples.map(x=>x.counts.input),[20,40]);
 assert.equal(r.providerUsage.last.input,40);assert.equal(r.actualBilledUsd,null);assert.equal(r.paidEquivalentUsd,null);
});
