import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseTurnLanguage as lang,detectTurnLanguage,localizeTurnPrompt} from '../app/turn-language.mjs';
test('Hindi → English → Kannada → English uses the current utterance, not conversation history',()=>{
 const turns=['कितना नमक डालना है?','What should I add next?','ಇದಕ್ಕೆ ಎಷ್ಟು ಉಪ್ಪು ಹಾಕಬೇಕು?','How long do I simmer it?'];
 assert.deepEqual(turns.map(x=>lang(x,'en')),['hi','en','kn','en']);
 assert.equal(lang(turns[1],'hi'),'en');
 assert.equal(lang(turns[3],'kn'),'en');
});
test('clear explicit answer-language requests override script and embedded content',()=>{
 assert.deepEqual(detectTurnLanguage('इसमें कितना नमक? Reply in Kannada.'),{language:'kn',source:'explicit'});
 assert.equal(lang('ಇದು ಏನು? In English please.'),'en');
 assert.equal(lang('In English please.','kn'),'en');
 assert.equal(lang('ಕನ್ನಡದಲ್ಲಿ ಹೇಳಿ','hi'),'kn');
 assert.equal(lang('Hindi mein batao','kn'),'hi');
 assert.equal(lang('Please do not reply in Hindi.','kn'),'en');
 assert.equal(lang('What is coriander called in Hindi?','hi'),'en');
 assert.equal(lang('Reply in Hindi or Kannada','en'),'en');
});
test('common Roman Hindi/Kannada switch conservatively, preserving English frames around culinary loanwords',()=>{
 assert.equal(lang('Kitna namak daalna hai?','kn'),'hi');
 assert.equal(lang('Ab kya karna hai?','kn'),'hi');
 assert.equal(lang('Eshtu uppu haakbeku?','hi'),'kn');
 assert.equal(lang('Iga enu maadbeku?','hi'),'kn');
 assert.equal(lang('What does garam masala mean?','kn'),'en');
 assert.equal(lang('Can I add namak?','kn'),'en');
 assert.equal(lang('How much ಉಪ್ಪು should I put in?','hi'),'en');
});
test('ambiguous short terms, mixed languages, and unsupported languages use the explicit fallback',()=>{
 assert.deepEqual(detectTurnLanguage('oil','kn'),{language:'kn',source:'fallback'});
 assert.equal(lang('paprika','hi'),'hi');
 assert.equal(lang('नमक ಹಾಕಿ','en'),'en');
 assert.equal(lang('kitna namak, eshtu uppu','en'),'en');
 assert.equal(lang('124 🥄','kn'),'kn');
 assert.equal(lang('', 'fr'),'en');
});
test('local UI prompt options are independent of provider or previous language',()=>{
 assert.match(localizeTurnPrompt('timerDue','hi'),/टाइमर/);
 assert.match(localizeTurnPrompt('timerDue','kn'),/ಟೈಮರ್/);
 assert.match(localizeTurnPrompt('timerDue','en'),/timer/);
 assert.equal(localizeTurnPrompt('bad-key','kn'),'');
});
