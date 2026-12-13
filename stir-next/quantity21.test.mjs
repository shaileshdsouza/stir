import test from 'node:test'
import assert from 'node:assert/strict'
import {create,sourceRecipe,servings,previewPortions,portionPrompt,applyPortions,undoPortions,editIngredient,undoIngredient,restore,line,step,recap,command,mark,ingredientWarning} from './plan.mjs'
import {choose,missing} from './intent.mjs'
import {route,facts,voiceSnapshot} from './handoff.mjs'
const imported=(ingredients,steps,recipeYield)=>create(sourceRecipe({title:'Dinner',recipeYield,ingredients:ingredients.map(text=>({text})),steps:steps.map(text=>({text}))}))
const salad=()=>imported(['2 cucumbers','1 lime','1 tsp salt'],['Slice 2 cucumbers.','Add 1 tsp salt and the juice of 1 lime.'])
function resize(s,n,opts){
 const p=previewPortions(s,n,opts);
 assert.ok(p.ok,p.error);assert.equal(applyPortions(s,p),true);
 for(const {i,after,skipped} of p.rows)if(!skipped)assert.equal(after,line(s,i),'Row '+i+' applied exactly')
 return p
}
const reload=s=>restore(JSON.stringify(s));
test('Cucumber regression, original, checklist, instruction, repeat, inventory question, recap, spoken facts, saved copy and undo',()=>{
 let s=salad();
 const original=JSON.stringify(s.recipe)
 assert.ok(editIngredient(s,2,'¼ tsp salt'))
 for(const state of [s,reload(s)]){
  assert.equal(line(state,2),'¼ tsp salt')
  assert.equal(command(state,'how much salt?'),'¼ tsp salt')
  command(state,'start cooking');command(state,'next')
  for(const c of [state,reload(state)]){
   assert.equal(facts(c).ingredients[2],'¼ tsp salt')
   const spoken=JSON.parse(voiceSnapshot(c,'review')).recipe;
   for(const result of [step(c).text,route(c,'repeat').text,command(c,'where was I?'),recap(c),facts(c).instruction,spoken.instruction]){
    assert.match(result,/Add ¼ tsp salt and the juice of 1 lime\./)
    assert.doesNotMatch(result,/1 tsp salt/)
   }
   assert.equal(JSON.stringify(c.recipe),original)
   c.phase='prep'
   assert.ok(undoIngredient(c,2))
   assert.equal(line(c,2),'1 tsp salt')
   assert.match(step(c).text,/Add 1 tsp salt/)
   assert.ok(!undoIngredient(c,2))
  }
 }
})
test('Direct restore of previous builds with unconverted manual edits also reconciles references',()=>{
 const s=salad();s.edit[2]='¼ teaspoon sea salt';s.index=1
 assert.equal(step(reload(s)).text,'Add ¼ teaspoon sea salt and the juice of 1 lime.')
})
test('A divided or duplicate quantity exposes a question, never an invented allocation',()=>{
 const s=imported(['1 cup milk, divided'],['Stir in ½ cup milk.','Add the remaining ½ cup milk.'])
 assert.ok(editIngredient(s,0,'¾ cup milk'))
 assert.match(ingredientWarning(s,0),/divide/)
 for(const index of [0,1]){
  const text=step({...s,index}).text
  assert.match(text,/¾ cup milk total/)
  assert.doesNotMatch(text,/½ cup|in ¾ cup|remaining ¾ cup/)
 }
 const d=imported(['1 cup milk','2 cups milk'],['Pour in 1 cup milk.'])
 assert.ok(editIngredient(d,0,'½ cup milk'))
 assert.match(step(d).text,/Check the split/)
})
test('Matching handles exactly one use with a unit alias and protects adjacent unrelated measurements',()=>{
 const s=imported(['1 tablespoon oil','2 limes'],['Warm 1 tbsp of oil for 2 minutes and squeeze 2 limes.'])
 assert.ok(editIngredient(s,0,'½ tbsp olive oil'));assert.ok(editIngredient(s,1,'1 lime'))
 assert.equal(step(s).text,'Warm ½ tbsp olive oil for 2 minutes and squeeze 1 lime.')
})
test('Single-skillet sample scales eggs and tomatoes but keeps a film of oil and conservative starting salt',()=>{
 const s=create(),before=structuredClone(s);
 const p=previewPortions(s,4)
 assert.deepEqual(s,before)
 assert.deepEqual([0,5,6,8].map(i=>p.rows[i].after),['1 tbsp olive oil','800 g chopped tomatoes','8 eggs','¼ tsp salt'])
 assert.match(p.notes.join(' '),/pan|well/i)
 assert.ok(applyPortions(s,p));assert.ok(!applyPortions(s,p))
 assert.match(step({...s,index:1}).text,/1 tbsp olive oil/)
 assert.match(step({...s,index:2}).text,/¼ tsp salt/)
 assert.match(step({...s,index:3}).text,/8 eggs/)
 assert.equal(command(s,'How much salt should I add?').includes('¼ tsp'),true)
 const r=reload(s);assert.ok(undoPortions(r));assert.equal(r.n,2);assert.equal(line(r,6),'4 eggs')
})
test('Multiple pans use separate coatings and conditional guidance. A single person gets a small sauce quantity',()=>{
 const s=create();
 resize(s,4,{batches:2})
 assert.equal(line(s,0),'2 tbsp olive oil');assert.match(step({...s,index:1}).tip,/2 batches/)
 resize(s,1)
 assert.equal(line(s,8),'⅛ tsp salt');assert.equal(line(s,0),'1 tbsp olive oil')
 assert.equal(line(s,1),'½ medium yellow onion');assert.equal(line(s,2),'1 clove garlic')
})
test('Unknown source yields, ranges and product counts need a user-supplied serving baseline',()=>{
 for(const value of [undefined,'3-4 servings','6 rolls','1 loaf','8 cups']){
  const s=salad();s.recipe.yieldText=value
  assert.equal(servings(s),null)
  assert.ok(!previewPortions(s,4).ok)
  assert.ok(!previewPortions(s,4,{from:0}).ok)
  resize(s,4,{from:2});assert.equal(line(s,0),'4 cucumbers');assert.equal(line(s,1),'2 limes')
  assert.equal(servings(reload(s)),4);assert.equal(step(s).text,'Slice 4 cucumbers.')
  assert.ok(undoPortions(s));assert.equal(servings(s),null)
 }
})
test('Repeat scaling from source avoids rounding drift and handles mixed ASCII and vulgar fractions',()=>{
 const s=imported(['1 1/2 cups flour','1½ cups milk','1/3 cup water','2 eggs','1-2 sprigs thyme','salt to taste'],['Stir 1 1/2 cups flour into 1½ cups milk.','Fold in 2 eggs.'],'Serves 4')
 assert.equal(servings(s),4)
 resize(s,8)
 assert.equal(step(s).text,'Stir 3 cups flour into 3 cups milk.')
 assert.equal(line(s,2),'⅔ cup water')
 assert.equal(line(s,4),'1-2 sprigs thyme');assert.equal(line(s,5),'salt to taste')
 resize(s,7);resize(s,2);resize(s,8)
 assert.equal(line(s,0),'3 cups flour');assert.equal(line(s,3),'4 eggs')
 resize(s,2);assert.equal(line(s,3),'1 egg')
 assert.match(step({...s,index:1}).text,/1 egg\./)
})
test('Changing servings after a swap keeps identity and uses the confirmed amount, including imported recipes',()=>{
 const s=create()
 command(s,'Use canola oil')
 resize(s,4);assert.equal(line(s,0),'1 tbsp canola oil');assert.match(step({...s,index:1}).text,/canola oil/)
 const r=salad(),p=missing(r,1,[{name:'lemon juice',amount:'1 tbsp'}])
 choose(r,p.id,0)
 resize(r,6,{from:2});assert.equal(line(r,1),'3 tbsp lemon juice')
 assert.match(step({...r,index:1}).text,/3 tbsp lemon juice/)
 mark(r,1,'unchecked');assert.equal(line(r,1),'3 limes')
})
test('Preview never accepts tampering, changed readiness, altered requests or stale swap IDs',()=>{
 const s=create()
 let p=previewPortions(s,4);p.rows[0].after='99 kg butter';assert.equal(applyPortions(s,p),false)
 p=previewPortions(s,4);mark(s,0,'ready');assert.equal(applyPortions(s,p),false)
 p=previewPortions(s,4);const offer=missing(s,0,[{name:'canola oil',amount:'1 tbsp'}]);assert.equal(applyPortions(s,p),false)
 resize(s,4)
 assert.equal(s.ready.length,0);assert.deepEqual(s.missing,[0]);assert.equal(s.proposal,undefined)
 choose(s,offer.id,0);assert.equal(line(s,0),'1 tbsp olive oil')
 s.pan={oilIn:true};assert.equal(previewPortions(s,3).ok,false);assert.ok(!undoPortions(s))
})
test('Review is validated as a single non-executing proposal and requires explicit apply',()=>{
 const s=create()
 const gemini={to:4,rows:[{i:0,amount:'¾ tbsp',reason:'Start with a light film.'}],notes:['Avoid crowding.']}
 const p=previewPortions(s,4,{gemini:JSON.stringify(gemini)})
 assert.ok(p.reviewed);assert.match(portionPrompt(s,p),/Shakshuka/);assert.equal(s.n,2)
 assert.equal(p.rows[0].after,'¾ tbsp olive oil');assert.ok(applyPortions(s,p));assert.equal(line(s,0),'¾ tbsp olive oil')
 assert.equal(command(s,'how much oil?').includes('¾ tbsp'),true)
 const row=gemini.rows[0]
 for(const invalid of [{amount:'9 tbsp'},{i:6,amount:'12'},{amount:'¾ cups'},{amount:'0 tbsp'},{amount:'eat flour'},{reason:'<b>unsafe</b>'}]){
  const bad=previewPortions(s,4,{gemini:{...gemini,rows:[{...row,...invalid}]}})
  assert.equal(bad.reviewed,false);assert.equal(bad.rows[0].after,'1 tbsp olive oil')
 }
})
test('Unit aliases, word forms and articles cannot leave two amounts in one sentence',()=>{
 for(const text of ['Add 1 tsp of fine salt.','Add one teaspoon salt.','Add a teaspoon of salt.']){
  const s=imported(['1 tsp salt'],[text])
  assert.ok(editIngredient(s,0,'¼ tsp salt'))
  assert.equal(step(s).text,'Add ¼ tsp salt.')
 }
 const s=imported(['1 egg'],['Crack an egg.'])
 assert.ok(editIngredient(s,0,'2 eggs'))
 assert.equal(step(s).text,'Crack 2 eggs.')
 const ranged=imported(['1 tsp salt'],['Use 1-2 tsp salt.'])
 assert.ok(editIngredient(ranged,0,'¼ tsp salt'))
 assert.doesNotMatch(step(ranged).text,/1-|2 tsp/)
 assert.match(step(ranged).text,/Check the split/)
})
test('A label and a tip with the old explicit measurement are regenerated too',()=>{
 const s=imported(['1 tsp salt'],['Add 1 tsp salt.'])
 s.recipe.steps[0].tip='Dissolve 1 tsp salt.'
 s.recipe.steps[0].title='Measure 1 tsp salt'
 assert.ok(editIngredient(s,0,'¼ tsp salt'))
 assert.equal(step(s).tip,'Dissolve ¼ tsp salt.')
 assert.equal(step(s).title,'Measure ¼ tsp salt')
})
test('A substitute measured in grams never changes the original oil into grams after reversal',()=>{
 const s=create();
 const p=missing(s,0,[{name:'butter',amount:'15 g'}])
 choose(s,p.id,0)
 resize(s,4)
 assert.equal(line(s,0),'15 g butter')
 mark(s,0,'unchecked')
 assert.equal(line(s,0),'1 tbsp olive oil')
})
test('Recipe amount is not changed by a hypothetical question',()=>{
 const s=create()
 assert.match(command(s,'How much oil for four?'),/1 tbsp olive oil/)
 assert.equal(s.n,2);assert.equal(s.portions,undefined)
})
test('A user-adjusted onion amount survives switching ingredient, scaling and then reverting the swap',()=>{
 const s=create();
 assert.ok(editIngredient(s,1,'2 medium yellow onions'))
 command(s,'Use purple onion')
 assert.equal(line(s,1),'2 medium purple onions')
 resize(s,1)
 assert.equal(line(s,1),'1 medium purple onion')
 mark(s,1,'unchecked')
 assert.equal(line(s,1),'1 medium yellow onion')
})
test('The review context contains the edited step and avoids stale source amounts',()=>{
 const s=salad()
 editIngredient(s,2,'¼ tsp salt')
 const p=previewPortions(s,4,{from:2})
 assert.match(portionPrompt(s,p),/Add ¼ tsp salt/)
 assert.doesNotMatch(portionPrompt(s,p),/Add 1 tsp salt/)
 mark(s,0,'ready')
 assert.equal(portionPrompt(s,p),'')
})
