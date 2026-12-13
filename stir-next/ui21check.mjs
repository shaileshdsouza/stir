// Isolated responsive regression for the real guide. No network, microphone or storage from other sessions.
import c from '@sparticuz/chromium'
import {chromium} from 'playwright-core'
import {readFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'

const origin='https://stir-check.test'
const shots=process.env.STIR_TEST_SHOTS
if(shots)await mkdir(shots,{recursive:true})
const browser=await chromium.launch({executablePath:await c.executablePath(),args:c.args})
const failures=[]
try{
  const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'})
  page.setDefaultTimeout(4000)
  page.on('pageerror',e=>failures.push(e.message))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin)return route.abort()
    if(url.pathname==='/api/diagnostics')return route.fulfill({status:204})
    const file=url.pathname==='/'?'guide.html':url.pathname.slice(1)
    if(!/^(?:ingredients\/)?[a-z0-9.-]+$/i.test(file))return route.abort()
    const mime={mjs:'application/javascript',js:'application/javascript',css:'text/css',webp:'image/webp',html:'text/html'}
    try{await route.fulfill({body:await readFile(file),contentType:mime[file.split('.').pop()]||'application/octet-stream'})}
    catch{await route.fulfill({status:404})}
  })
  const button=key=>page.locator('[data-a="'+key+'"]:visible').first()
  const click=key=>button(key).click()
  await page.goto(origin+'/?voice=live')
  const check=async (name,required=[])=>{
    for(const [width,height,large] of [[320,640,false],[320,640,true],[360,800,false],[390,844,true],[1366,768,false]]){
      await page.setViewportSize({width,height})
      if((await page.locator('header [data-a=size]').getAttribute('aria-pressed')==='true')!==large){if(await button('cookMenu').isVisible())await click('cookMenu');await click('size')}
      await page.evaluate(()=>document.querySelector('#cookView').scrollTop=0)
      const problems=await page.evaluate(keys=>{
        const errors=[]
        for(const sel of ['html','body','#cookView','main','footer','#actions','#clocks']){
          const el=document.querySelector(sel)
          if(el&&el.scrollWidth>el.clientWidth+1)errors.push(sel+' overflow')
        }
        for(const key of keys){
          const el=[...document.querySelectorAll('[data-a="'+key+'"]')].find(n=>n.offsetWidth>0)
          if(!el){errors.push(key+' absent');continue}
          const r=el.getBoundingClientRect()
          const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
          if(!el.contains(hit)||r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.top<-.5)errors.push(key+' hidden')
          if(r.height<44||r.width<44)errors.push(key+' target')
        }
        if(document.querySelector('.nav')&&!document.querySelector('#actions .nav'))errors.push('unpinned navigation')
        if(getComputedStyle(document.querySelector('#mic')).transitionDuration!=='0s')errors.push('reduced motion')
        if(document.body.dataset.view==='cook'){
          const row=[...document.querySelectorAll('footer .nav button,footer #mic,footer [data-a=type]')].filter(el=>el.offsetHeight).map(el=>el.getBoundingClientRect()).sort((a,b)=>a.x-b.x)
          if(row.some((r,i)=>Math.abs(r.y+r.height/2-(row[0].y+row[0].height/2))>1||(i&&r.left<row[i-1].right-.5)))errors.push('cook controls out of line or overlapping')
        }
        return errors
      },required)
      const tag=[name,width,large?'large':'base'].join('-')
      if(shots)await page.screenshot({path:join(shots,tag+'.png')})
      if(problems.length)failures.push(tag+' '+problems.join(', '))
    }
    console.log('Checked',name,'at five viewport and type settings')
  }
  await check('home',['sample','settings','mic','type'])
  await click('sample')
  await check('prep',['start','mic','type','endCook'])
  await click('start')
  await check('prepStep',['next','mic','type'])
  await click('next')
  await check('onion',['next','mic','type','cookMenu'])
  await page.reload()
  await check('recovery',['resume','endPrevious','mic','type'])
  await click('resume')
  await click('timer')
  await check('clock',['next','mic','type','done:1'])
  await click('next');await click('earlyParallel');await click('cookMenu');await click('custom')
  await page.fill('#mins','8');await page.fill('#secs','0');await click('set')
  await check('twoClocks',['next','mic','type','done:1','done:2'])
  await click('done:1');await click('done:2')
  await click('next');await click('next')
  await check('herbs',['finish','mic','type','cookMenu'])
  await click('finish')
  await check('finish',['save','skip','mic','type'])
  assert.deepEqual(failures,[])
  console.log('PASS Responsive controls, overflow and reduced motion')
}finally{await browser.close()}
