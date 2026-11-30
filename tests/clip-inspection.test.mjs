import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectImportedRecipe} from '../app/clip-inspection.mjs';

const sourceUrl='https://natashaskitchen.com/easy-shakshuka-recipe/';
const videoUrl='https://www.youtube.com/watch?v=QOUd3lvuhMM';
const input={sourceUrl,steps:['Brown the Sausage','Sauté the Onion','Simmer the Tomatoes','Add the Eggs','Finish and Serve','Unreviewed step'].map(title=>({title})),media:[{kind:'video',url:videoUrl}]};
test('joins only exact publisher recipe, exact video and explicit step names',()=>{
 const r=inspectImportedRecipe(input);
 assert.equal(r.steps[5],input.steps[5]);
 assert.equal(input.steps[0].sourceInspection,undefined);
 assert.deepEqual(r.steps.slice(0,5).map(x=>[x.sourceInspection.clip.startSeconds,x.sourceInspection.clip.endSeconds]),[[103,145],[145,170],[170,222],[260,293],[293,315]]);
 assert.ok(r.steps.slice(0,5).every(x=>x.sourceInspection.clip.evidence==='publisher-chapter'&&!x.sourceInspection.clip.footageReviewed));
 assert.match(r.steps[2].sourceInspection.limitation,/not proof/);
 assert.match(r.steps[4].sourceInspection.conflict,/doneness/i);
 assert.match(r.steps[4].sourceInspection.written.text,/soft yolks/);
 assert.match(r.steps[4].sourceInspection.stir.text,/firm/);
});
test('no cue for impersonating host, other video, or ambiguous step title',()=>{
 for(const unsafe of [
  {...input,sourceUrl:'https://fake.example/easy-shakshuka-recipe/'},
  {...input,sourceUrl:sourceUrl.replace('https://','https://person@')},
  {...input,media:[{kind:'video',url:'https://www.youtube.com/watch?v=m5Kn9WmOCrw'}]},
  {...input,media:[{kind:'video',url:videoUrl+'&v=m5Kn9WmOCrw'}]},
 ])assert.equal(inspectImportedRecipe(unsafe),unsafe);
 const duplicated={...input,steps:[...input.steps,input.steps[0]]};
 assert.equal(inspectImportedRecipe(duplicated).steps[0].sourceInspection,undefined);
});
