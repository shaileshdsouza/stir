import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises'
const b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try {
const p=await b.newPage({viewport:{width:1366,height:816}})
const failures=[];p.on('pageerror',e=>failures.push(e.message))
p.setDefaultTimeout(3500)
await p.route('**/*',async r=>{
 const url=new URL(r.request().url())
 if(url.origin!=='https://stir-check.test')return r.abort();
 if(url.pathname==='/api/diagnostics')return r.fulfill({status:204})
 const file=url.pathname==='/'?'guide.html':url.pathname.slice(1);
 try{await r.fulfill({body:await readFile(file),contentType:file.endsWith('.mjs')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('webp')?'image/webp':'text/html'})}catch{console.log('missing resource',file);await r.fulfill({status:404})}
})
const visit=()=>p.goto('https://stir-check.test/?voice=live',{waitUntil:'domcontentloaded'});
const el=a=>p.locator('[data-a="'+a+'"]:visible').first(),click=a=>el(a).click(),say=async q=>{if(!await p.locator('#cmd').isVisible())await click('type');await p.fill('#cmd',q);await p.press('#cmd','Enter');console.log(q,await p.innerText('#reply'))};
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('stir.guide.v1')));
const check=(b,m)=>{if(!b)throw Error(m);console.log('PASS',m)};
await visit();await click('sample');await click('minus')
check((await saved()).n===2,'One serving preview leaves the original unchanged')
await click('applyPortions')
check((await p.innerText('.prep')).includes('⅛ tsp salt'),'One serving shows one eighth tsp salt')
await say("I don't have olive oil");await say('I have sunflower oil');check((await saved()).missing.includes(0)&&!!(await saved()).proposal,'Availability stages a choice without changing the oil')
await say('Ya');check((await saved()).changes[0].name==='sunflower oil','Ya confirms the pending oil choice')
await say("I don't have parsley");if(await p.isVisible('#cmd'))await click('type');await click('manualswap:7')
await p.fill('#otherName','coriander leaves');await click('manualapply:7')
check((await p.innerText('#swapError')).includes('amount'),'Manual swap requires an amount')
await p.fill('#otherAmount','½ handful');await click('manualapply:7')
await click('start')
for(const [i,offset] of [7,186,339,454,535].entries()){
 for(const width of [360,390,1366]){
  await p.setViewportSize({width,height:844})
  if(!await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.getElementById('cookView').scrollWidth<=innerWidth))throw Error('Overflow step '+i+' width '+width)
 }
 await click('watch')
 const src=new URL(await p.locator('iframe').getAttribute('src'))
 const link=await p.locator('.videoGuide a').getAttribute('href')
 check(Number(src.searchParams.get('start'))===offset&&Number(src.searchParams.get('end'))>offset&&link.endsWith('&t='+offset+'s'),'Shakshuka step '+(i+1)+' time range & external link, 3 viewport widths')
 await click('close');if(i!==4)await click('next')
}
check((await p.innerText('.step p')).includes('coriander leaves'),'Garnish uses substitution')
await click('finish');await click('skip');await click('paste');await p.fill('#title','A second recipe');await p.fill('#ing','1 tbsp olive oil');await p.fill('#steps','Measure oil\nServe');await p.locator('#manual button').click();await click('start')
check((await saved()).recipe.ingredients.length===1&&!(await p.innerText('.step')).includes('salt'),'No salt added to custom recipes')
await click('watch');check(await p.locator('iframe').count()===0,'No invented chapter for recipes without media')
await click('close')
await click('cookMenu');await click('custom');await p.fill('#mins','0');await p.fill('#secs','1');await click('set')
await p.locator('.expired').waitFor();await click('cookMenu');await click('custom');await p.fill('#mins','4');await p.fill('#secs','0');await click('set');check((await saved()).timers.length===1&&(await saved()).timers[0].end>Date.now()+220000,'Custom recipe timer restarts after expiry')
check(!failures.length,'No uncaught UI errors')
}finally{await b.close()}
