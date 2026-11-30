import test from 'node:test';
import assert from 'node:assert/strict';
import {visualIntent,clipFor,embedFor,ingredientVisuals} from '../app/visual.mjs';
test('ingredient visual questions resolve on-device in multiple languages',()=>{
 for(const q of ['What does capsicum look like?','Show me a picture of red bell pepper','शिमला मिर्च कैसी दिखती है?','ದಪ್ಪ ಮೆಣಸಿನಕಾಯಿ ಹೇಗಿದೆ?']){
  assert.deepEqual(visualIntent(q),{type:'ingredient-visual',id:'pepper'});
 }
 assert.equal(visualIntent('How much capsicum?'),null);
 assert.match(ingredientVisuals.pepper.credit,/National Cancer Institute/);
});
test('shows local technique help without inventing a clip, supports verified bounded embeds',()=>{
 assert.deepEqual(visualIntent('Show me this step'),{type:'show'});
 assert.equal(clipFor('eggs'),null);
 assert.match(embedFor({start:10,end:20}),/\?start=10&end=20$/);
 assert.doesNotMatch(embedFor(null),/start|end/);
});
