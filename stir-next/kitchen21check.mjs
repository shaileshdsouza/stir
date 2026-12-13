// Replay release blockers against the real UI with a local-only test origin.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {facts} from './handoff.mjs'
import {step,line,recap,restore} from './plan.mjs'

const browser=await chromium.launch({args:c.args,executablePath:await c.executablePath()})
try{
 const p=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
 const root='https://stir-check.test',errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(url.origin!==root)return r.abort()
   if(url.pathname==='/api/diagnostics')return r.fulfill({status:204})
   if(url.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{error:'Offline check'}})
   const file=url.pathname==='/'?'guide.html':url.pathname.slice(1)
   if(!/^(?:ingredients\/)?[a-z0-9.-]+$/i.test(file))return r.abort()
   const mime={mjs:'application/javascript',js:'application/javascript',css:'text/css',webp:'image/webp',html:'text/html'}
   try {await r.fulfill({body:await readFile(file),contentType:mime[file.split('.').pop()]||'application/octet-stream'})}
   catch{await r.fulfill({status:404})}
 })
 p.setDefaultTimeout(4500)
 const el=name=>p.locator('[data-a="'+name+'"]:visible').first()
 const click=async(...names)=>{for(const name of names)await el(name).click()}
 const read=key=>p.evaluate(k=>JSON.parse(localStorage.getItem('stir.guide.v1'+k)),key)
 const saved=()=>read(''),book=()=>read('.book')
 const check=(ok,m)=>{assert.ok(ok,m);console.log('PASS',m)}
 const inView=name=>el(name).evaluate(e=>{
   const r=e.getBoundingClientRect()
   return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth &&
    [[r.left+6,r.top+12],[r.right-6,r.bottom-12]].every(([x,y])=>e.contains(document.elementFromPoint(x,y)))
 })
 const state=async()=>restore(JSON.stringify(await saved()))
 const salt='¼ tsp salt'
 const assertSalt=async(msg)=>{
   const s=await state()
   const texts=[line(s,2),step(s).text,recap(s),facts(s).ingredients[2],facts(s).instruction,await p.innerText('.step p')]
   for(const text of texts){
     assert.ok(text.includes(salt),JSON.stringify({msg,text}))
     assert.doesNotMatch(text,/1 tsp salt/)
   }
   assert.doesNotMatch(await p.innerText('#reply'),/1 tsp salt/)
   assert.equal(s.recipe.ingredients[2][0],'1 tsp salt')
   console.log('PASS',msg)
 }
 await p.goto(root+'/?voice=live')
 await click('paste')
 await p.fill('#recipeBlock','Cucumber salad\nServes 2\nIngredients\n2 cucumbers\n1 lime\n1 tsp salt\nSteps\nSlice 2 cucumbers.\nAdd 1 tsp salt and the juice of 1 lime.')
 assert.equal(await p.inputValue('#title'),'Cucumber salad')
 assert.match(await p.inputValue('#ing'),/1 tsp salt/)
 await p.locator('#manual button').click()
 await click('plus')
 assert.equal(Number(await p.inputValue('#baseYield')),2)
 assert.equal(Number(await p.inputValue('#target')),3)
 assert.equal(line(await saved(),0),'2 cucumbers')
 await p.fill('#target','4')
 assert.ok(await el('applyPortions').isDisabled(),'Changing the yield invalidates the previous preview')
 await click('recalculate','applyPortions')
 const resized=await saved()
 check(line(resized,0)==='4 cucumbers'&&line(resized,2)==='1 tsp salt'&&Number(await p.innerText('#portions'))===4,
   'Pasted source yield supports review, non-linear seasoning and explicit approval')
 await click('undoPortions')
 check(line(await saved(),0)==='2 cucumbers','Reverting the review restores the source')
 const edit=async()=>{
   await click('stock:2','edit:2')
   await p.fill('#change',salt)
   await click('correct:2')
   check(line(await saved(),2)===salt,'Checklist contains the edited salt amount')
 }
 await edit()
 if(!await el('undoEdit:2').isVisible())await click('stock:2')
 await click('undoEdit:2')
 if(await p.isVisible('dialog'))await click('close')
 check(line(await saved(),2)==='1 tsp salt','Undo restores the source quantity')
 await edit()
 await click('start','next')
 await assertSalt('Pasted recipe keeps the same salt in list, step, recap and Gemini context')
 await p.reload()
 await click('resume')
 await assertSalt('The same quantity survives reload')
 assert.equal(await p.evaluate(()=>document.activeElement.tagName),'H1','Resume focuses the active heading')
 await click('finish','verdict:1','returnDish')
 await assertSalt('Asking for help returns to the correct edited step')
 await click('finish')
 const note='The lime was enough.'
 await p.fill('#note',note)
 check(await inView('save')&&await inView('skip'),'Finish lets you save or leave without scrolling')
 await click('save','book','delete:0')
 assert.equal((await book()).length,0)
 check(!/Saved on this device/i.test(await p.innerText('#reply')),'Removed recipe no longer claims to be saved')
 await click('undoDelete')
 if(!await el('reopen:0').isVisible())await click('book')
 await click('reopen:0')
 check((await saved()).note===note&&line(await saved(),2)===salt,'Undo restores note and confirmed edits')
 await click('start','next')
 await assertSalt('Cook again restores the same recipe throughout')
 await click('finish','skip')
 await p.clock.install({time:new Date('2026-01-01T00:00:00Z')})
 await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
 for(const [width,height,large] of [[360,800,false],[320,640,true]]){
  console.log('Concurrent timers',width,height,large?'Aa':'default')
  await p.evaluate(()=>localStorage.clear())
  await p.setViewportSize({width,height})
  await p.goto(root+'/?voice=live')
  if(large)await click('size')
  await click('sample','start','next')
  const timer=async(min,sec)=>{
    await click('cookMenu');await click('custom');await p.fill('#mins',String(min));await p.fill('#secs',String(sec));await click('set')
  }
  await timer(0,5)
  await click('next','earlyParallel')
  await timer(8,0)
  const [onion,sauce]=(await saved()).timers
  assert.deepEqual([onion.name,sauce.name],['Onion','Sauce'])
  await click('next')
  await el('done:2').focus()
  await p.clock.fastForward(5500)
  check(await inView('done:1')&&await inView('done:2'),'Both timer controls visible at expiry')
  check(await el('done:2').evaluate(e=>document.activeElement===e),'Expiry preserves keyboard focus on Sauce')
  check(/onion/i.test(await el('done:1').getAttribute('aria-label'))&&/sauce/i.test(await el('done:2').getAttribute('aria-label')),'Each timer action names its own task')
  check(await inView('earlyParallel'),'Next with timer remains visible beside two timers')
  await click('earlyParallel')
  check(await inView('done:1')&&/got it|acknowledge/i.test(await el('done:1').innerText()),'Onion acknowledgement persists when advancing')
  await click('done:1')
  const remaining=(await saved()).timers
  check(remaining.length===1&&remaining[0].end===sauce.end&&remaining[0].name==='Sauce','Acknowledging Onion leaves Sauce and its exact deadline intact')
  await p.clock.fastForward(480000)
  check(await inView('done:2')&&await p.locator('.clock.expired').count()===1,'Sauce expires independently')
  await click('done:2')
  assert.equal((await saved()).timers.length,0)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
