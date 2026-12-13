// All hosts are intercepted. Neither pasted recipes nor remote URLs leave the mock page.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {parseRecipeBlock} from './bring.mjs';

const sample='Cucumber salad\nServes 4\nIngredients:\n• 2 cucumbers\n• 1 lime\n• 1 tsp salt\nInstructions:\n1. Slice 2 cucumbers.\n2. Add 1 tsp salt and the juice of 1 lime.';
const parsed=parseRecipeBlock(sample);
assert.equal(parsed.yieldText,'4');
assert.equal(parsed.ing,'2 cucumbers\n1 lime\n1 tsp salt');
assert.equal(parsed.steps,'Slice 2 cucumbers.\nAdd 1 tsp salt and the juice of 1 lime.');
const rich=parseRecipeBlock('## Sauce · Serves 3\r\n**Ingredients:**\r\n1.5 tbsp oil\r\n1 onion, diced\r\n**Method:**\r\nStep 1: Soften onion.');
assert.deepEqual([rich.title,rich.yieldText,rich.ing,rich.steps],['Sauce','3','1.5 tbsp oil\n1 onion, diced','Soften onion.']);
const unheaded=parseRecipeBlock('Salad\n\n1 avocado\n1 lime\n\nMash avocado.\nAdd lime.');
assert.equal(unheaded.steps,'Mash avocado.\nAdd lime.');
const b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try{
 const p=await b.newPage({viewport:{width:320,height:640}});
 p.setDefaultTimeout(3000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 let posts=0,respond='retry',slow;
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='https://stir-check.test')return route.abort();
  if(u.pathname==='/api/import'){
   posts++;const recipe={title:'Verifiable soup',recipeYield:'5 servings',ingredients:[{text:'5 tomatoes'}],steps:[{text:'Blend.'}]};
   if(respond==='slow')await new Promise(resolve=>{slow=resolve});
   if(respond==='retry')return route.fulfill({status:503,body:'Busy'});
   return route.fulfill({json:{kind:'recipe',recipe}})
  }
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/guide.css">
    <form id="import"><input id="url"><button>Import</button></form><p id="error"></p>
    <dialog id="sheet"><article></article></dialog>
    <script type="module">
    import {createImporter} from './bring.mjs';
    import {sourceRecipe,create,https} from './plan.mjs';
    const sheet=document.querySelector('dialog');
    window.plans=[];
    window.importer=createImporter({sourceRecipe,create,https,sheet,qa:{headers:()=>({})},log:()=>{},esc:v=>v,
     btn:(id,label)=>'<button data-a="'+id+'">'+label+'</button>',link:(v,label)=>https(v)?'<a href="'+https(v)+'">'+label+'</a>':'',
     modal:html=>{sheet.querySelector('article').innerHTML=html;sheet.showModal()},
     openPlan:plan=>{if(window.refused)return false;window.plans.push(plan);return true}
    });
    importer.bindHome()
    </script>`});
  if(!/^\/[\w.-]+\.(mjs|css)$/.test(u.pathname))return route.abort();
  const file=u.pathname.slice(1);
  return route.fulfill({body:await readFile(file),contentType:file.endsWith('.mjs')?'application/javascript':'text/css'})
 });
 await p.goto('https://stir-check.test/');
 const paste=()=>p.evaluate(()=>importer.paste()),plans=()=>p.evaluate(()=>plans.length);
 await paste();await p.fill('#recipeBlock',sample);
 assert.equal(await p.inputValue('#title'),'Cucumber salad');
 assert.equal(await p.inputValue('#ing'),parsed.ing);
 assert.equal(await p.inputValue('#steps'),parsed.steps);
 assert.equal(await p.inputValue('#yieldText'),'4');
 await p.fill('#ing','1 cucumber\n1 lime\n¼ tsp salt');
 await p.fill('#recipeBlock',sample+'\nServe.');
 assert.match(await p.inputValue('#ing'),/¼ tsp/);
 await p.keyboard.press('Escape');
 await p.fill('#url','https://example.org/recipe');await p.click('#import button');
 await p.waitForSelector('#retryImport');
 assert.equal(await p.getAttribute('#error a','href'),'https://example.org/recipe');
 await paste();assert.match(await p.inputValue('#ing'),/¼ tsp/);
 await p.evaluate(()=>window.refused=true);await p.click('#manual button');
 assert.equal(await plans(),0);assert(await p.locator('dialog').isVisible());
 await p.evaluate(()=>window.refused=false);await p.click('#manual button');assert.equal(await plans(),1);
 assert.equal(await p.evaluate(()=>plans[0].recipe.ingredients.at(-1)[0]),'¼ tsp salt');
 assert.equal(await p.evaluate(()=>plans[0].recipe.yieldText),'4');
 assert.equal(posts,1);
 respond='ok';await p.click('#retryImport');await p.waitForFunction(()=>plans.length===2);
 assert.equal(await p.evaluate(()=>plans[1].recipe.sourceUrl),'https://example.org/recipe');
 assert.equal(await p.evaluate(()=>plans[1].recipe.yieldText),'5 servings');
 await p.fill('#url','javascript:alert(1)');await p.click('#import button');
 assert.equal(await p.locator('#error a').count(),0);assert.equal(posts,2);
 respond='slow';await p.fill('#url','https://example.org/slow');await p.click('#import button');
 await p.click('#cancelImport');slow();
 assert.equal(await p.inputValue('#url'),'https://example.org/slow');
 assert(await p.locator('#import button').isEnabled());
 await paste();assert.equal(await p.inputValue('#title'),'');
 await p.fill('#title','Manual');await p.fill('#steps','Serve');await p.click('#manual button');
 assert.equal(await plans(),3);assert.equal(await p.evaluate(()=>plans[2].recipe.title),'Manual');
 assert.deepEqual(errors,[]);
 console.log('PASS · one-paste parsing, local edits, rejected replacement, link failure, cancellation, retry, source attribution and manual entry');
}finally{await b.close()}
