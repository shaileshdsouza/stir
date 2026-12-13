// Exercise the Docker preview's actual module boundaries without network access.
import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {demoAsset} from './local-demo.mjs';
assert.equal(await demoAsset('/stir/worker-update.mjs'),null);
assert.equal(await demoAsset('/stir/../server.mjs'),null);
const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try{
 const ctx=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 await ctx.route('**/*',async r=>{
  const url=new URL(r.request().url());
  const asset=url.origin==='https://local.test'&&url.pathname.startsWith('/stir/')?await demoAsset(url.pathname):null;
  if(!asset){errors.push(url.href);return r.abort()}
  return r.fulfill({contentType:asset[0],body:asset[1]});
 });
 const p=await ctx.newPage();
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(3500);
 const click=a=>p.locator('[data-a="'+a+'"]:visible').first().click();
 for(const [width,height] of [[390,844],[320,640],[1366,768],[660,375]]){
  await p.setViewportSize({width,height});
  await p.goto('https://local.test/stir/');
  await click('theme');await click('sample');
  for(let i=0;i<9;i++){
   await click('zoom:'+i);
   const box=p.locator('#largeFood .foodPlate');
   assert.equal(await box.getAttribute('data-cell'),String(i));
   const natural=await box.locator('img').evaluate(async e=>{await e.decode();return Math.min(e.naturalWidth,e.naturalHeight)});
   const rect=await box.boundingBox();
   assert.ok(natural/3>=rect.width&&rect.width>=Math.min(255,height*.46));
   assert.ok(Math.abs(rect.width-rect.height)<1);
   assert.ok(await p.locator('dialog[open]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   for(const q of ['#largeFood h2','dialog[open] .close']){
    const b=await p.locator(q).first().boundingBox();
    assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=width&&b.y+b.height<=height)
   }
   await click('close');
  }
  console.log('PASS 9 ingredient enlargements at '+width+' × '+height);
  await p.evaluate(()=>localStorage.clear());
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
