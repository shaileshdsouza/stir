import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVideoDraft,analyzeVideo,videoAnalysisModel} from '../video-analysis.mjs';
const video={title:'Recipe',sourceUrl:'https://www.youtube.com/watch?v=gwARagISNxU',durationSeconds:469,chapters:[]};
const recipe={title:'Test recipe',complete:true,ingredients:[{name:'cumin',quantity:'1 tsp',evidenceSecond:22},{name:'onion',quantity:'1 medium',evidenceSecond:32}],steps:[{title:'Prepare',text:'Prepare the ingredients.',startSecond:40,endSecond:60},{title:'Cook',text:'Cook until the onion is soft.',startSecond:60,endSecond:110}]};
test('analysis uses a public video URL and returns a review-only draft, not auto timers',async()=>{
 const fetched=await analyzeVideo(video,'synthetic',async (url,options)=>{
  assert.match(url,new RegExp(videoAnalysisModel));
  const body=JSON.parse(options.body);
  assert.equal(body.contents[0].parts[0].fileData.fileUri,video.sourceUrl);
  assert.equal(body.tools,undefined);
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(recipe)}]}}]});
 });
 assert.equal(fetched.sourceKind,'gemini-video-draft');
 assert.equal(fetched.steps[0].seconds,null);
 assert.equal(fetched.steps[0].candidateClip.startSeconds,40);
});
test('incomplete or uncertain analysis cannot invent a guide',async()=>{
 assert.equal(normalizeVideoDraft({...recipe,complete:false},video),null);
 assert.equal(normalizeVideoDraft({...recipe,ingredients:[...recipe.ingredients.slice(0,1),{name:'onion',quantity:'not specified in video',evidenceSecond:1}]},video),null);
 assert.equal(await analyzeVideo({...video,sourceUrl:'https://evil.test/'},'synthetic',()=>{throw Error('unreachable');}),null);
});
