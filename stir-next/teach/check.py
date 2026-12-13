from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys,json
FILE=Path('Stir-DOSA-03.html').resolve()
D=Path('../dosa03shots');D.mkdir(exist_ok=True)
K="stir.private.dosa02.v1"
def boot(pw):
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 return b
def setup(b,w=1280,h=830,url=FILE.as_uri(),init=''):
 p=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce');p.set_default_timeout(3500)
 errors=[];p.on('pageerror',lambda e: (print('ERROR',str(e)[:155],flush=True),errors.append(str(e))))
 p.on('console',lambda m:print('Console',m.text[:140]) if m.type=='error' else None)
 if init:p.add_init_script(init)
 p.goto(url)
 def d(name):return p.locator('[data-do="'+name+'"]:visible').first
 def do(name):
  d(name).click()
  assert not errors, errors
 def text(q='body'):return p.locator(q).first.inner_text()
 def db():return p.evaluate('k=>JSON.parse(localStorage.getItem(k))',K)
 def lang(l):p.select_option('#lang',l)
 def shot(name):
  p.evaluate('()=>document.fonts.ready')
  p.screenshot(path=D/(str(w)+'-'+name+'.png'))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,name)
  assert not errors,errors
 def typein(msg):do('type');p.fill('#utterance',msg);p.keyboard.press('Enter')
 def ask(msg):p.fill('#question',msg);p.keyboard.press('Enter')
 return p,do,d,db,text,lang,shot,typein,ask,errors
if __name__=='__main__':
 with sync_playwright() as pw:
  b=boot(pw)
  for w,h,al,ll in [(1280,830,'en','kn'),(390,844,'kn','en'),(320,690,'hi','te'),(768,900,'te','hi')]:
   p,do,d,db,text,lang,shot,typein,ask,errors=setup(b,w,h)
   p.evaluate("localStorage.setItem('stir.guide.v1','original');localStorage.setItem('stir.private.dosa01.v1','old-demo')")
   lang(al);shot('start');do('learner');assert not d('mic').count();do('author')
   do('try');shot('pan');do('cast');shot('draft')
   do('recipe');assert p.locator('.structure ol li').count()==3;assert db()['sourceLang']==al and db()['approved']==None
   shot('review');do('close');do('learner');assert 'Step 2' not in text()
   do('author');do('approve');approved=db()['approved'];assert approved['lang']==al
   do('start');lang(ll);shot('cook');do('timer');timer=db()['session']['timers'][0];assert timer
   def stable():
    assert db()['approved']==approved and db()['session']['index']==1 and db()['session']['timers'][0]==timer
    assert int(p.locator('#clock').get_attribute('data-deadline'))==timer['end']
   q=d('suggest').get_attribute('data-q');do('suggest');stable()
   ans=text('.answer p');assert q not in str(db()['reports'])
   do('share');shot('share');assert len(db()['reports'])==0;do('cancel')
   do('share');do('still');do('confirm');stable();r=db()['reports'][0]
   assert r['lang']==ll and r['originalQuestion']==q and r['reply']==ans and r['outcome']=='Still stuck'
   do('author');shot('question');do('history');assert q in text('dialog') and ans in text('dialog');do('close')
   do('correct');do('example');shot('preview');assert not db()['tips']
   do('learner');ask(q);assert ans in text('.answer')
   do('author');do('approveTip');assert db()['tips'][0]['status']=='approved'
   do('replay');do('suggest');stable();shot('tip');assert p.locator('.authorTip').count()==1
   assert ans not in text('.authorTip')
   lang(al);do('suggest');assert db()['tips'][0]['text'] in text('.authorTip');lang(ll);do('suggest')
   stable();ask('How much oil do I need?');assert not p.locator('.authorTip').count()
   do('prev');ask(q);assert not p.locator('.authorTip').count()
   do('next');stable();p.reload();stable();do('history');assert ans in text('dialog');do('close')
   do('learner');do('suggest');assert p.locator('.authorTip').count()==1
   do('author');do('remove');do('removeYes');do('learner');do('suggest');assert ans in text('.answer');stable()
   assert p.evaluate("localStorage.getItem('stir.guide.v1')==='original'&&localStorage.getItem('stir.private.dosa01.v1')==='old-demo'")
   assert not errors
   print('PASS',w,al,ll,'cross-language share, correction, replay, isolation, timer, reload, removal',flush=True)
   p.close()
  b.close()
