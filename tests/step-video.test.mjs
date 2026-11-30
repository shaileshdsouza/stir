import test from 'node:test';
import assert from 'node:assert/strict';
import {selectStepClip,stepVideoURL} from '../app/step-video.mjs';
const chapters=[{title:'Heat oil in a pan',startSeconds:20,endSeconds:32},{title:'Add the eggs',startSeconds:70,endSeconds:82}];
test('only exact publisher association creates source-matched boundaries for the active step',()=>{
 assert.equal(selectStepClip({title:'Heat oil in a pan.'},{chapters}).startSeconds,20);
 const eggs=selectStepClip({title:'Add the eggs'},{chapters});
 assert.equal(eggs.kind,'publisher');
 const url=new URL(stepVideoURL('QOUd3lvuhMM',eggs));
 assert.deepEqual([url.searchParams.get('start'),url.searchParams.get('end'),url.searchParams.get('mute')],['70','82','1']);
 assert.equal(selectStepClip({title:'Cook eggs and make sauce'},{chapters}),null);
 assert.equal(selectStepClip({title:'Add the eggs'},{chapters:[...chapters,chapters[1]]}),null);
});
test('estimated clips are separate from verified chapter evidence and full fallback has no bounds',()=>{
 assert.equal(selectStepClip({title:'Unavailable',candidateClip:{startSeconds:8,endSeconds:22}},{chapters:[]}).kind,'candidate');
 assert.equal(selectStepClip({title:'Unavailable',candidateClip:{startSeconds:8,endSeconds:2}},{chapters:[]}),null);
 assert.equal(new URL(stepVideoURL('m5Kn9WmOCrw')).searchParams.get('start'),null);
});

import {connectStepPlayer,isBeyondSourceQuestion} from '../app/step-video.mjs';
test('beyond-source suggestions pause without seeking, remounting, or auto-resume',async()=>{
 assert.equal(isBeyondSourceQuestion('Can I make it spicier?'),true);
 assert.equal(isBeyondSourceQuestion('How much paprika does the recipe say?'),false);
 let paused=0,played=0,destroyed=0,clock=43;
 const frame={isConnected:true};
 const controller=connectStepPlayer(frame,async()=>({Player:class {
  constructor(_frame,{events}){queueMicrotask(()=>events.onReady({target:this}));}
  pauseVideo(){paused++;}
  playVideo(){played++;}
  seekTo(n){clock=n;}
  destroy(){destroyed++;}
 }}));
 controller.pause();await new Promise(r=>setImmediate(r));
 assert.deepEqual([paused,played,destroyed,clock],[1,0,0,43]);
 controller.resume();assert.deepEqual([paused,played,clock],[1,1,43]);
});
test('a single shared action and ingredient ties differently worded source labels without guessing',()=>{
 const media={chapters:[{title:'Cooking breakfast sausage',startSeconds:103,endSeconds:145},{title:'Adding eggs, sausage & parsley',startSeconds:260,endSeconds:293},{title:'Cover and simmer',startSeconds:293,endSeconds:315}]};
 assert.equal(selectStepClip({text:'Brown the Sausage: Heat the pan and brown it.'},media)?.startSeconds,103);
 assert.equal(selectStepClip({title:'Add the Eggs: Crack five eggs into the wells.'},media)?.startSeconds,260);
 assert.equal(selectStepClip({title:'Simmer the Tomatoes'},media),null);
});
