import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const tmp=await mkdtemp(join(tmpdir(),'stir-smoke-'));
const origin=process.env.STIR_TEST_ORIGIN??'http://127.0.0.1:3002/';
const app=spawn(process.env.STIR_CHROME_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[...(process.env.STIR_CHROME_NO_SANDBOX==='1'?['--no-sandbox']:[]),'--headless','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','--disable-sync','--no-first-run','--remote-debugging-port=0','--user-data-dir='+tmp,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws,port;
try{
 for(let i=0;i<80&&!port;i++){try{port=Number((await readFile(join(tmp,'DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{await sleep(125);}}
 assert.ok(port,'isolated Chrome started');
 let target;
 for(let i=0;i<60&&!target;i++){target=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'&&x.url==='about:blank');if(!target)await sleep(450);}
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
 let id=0;const pending=new Map();const errs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [res,rej]=pending.get(m.id);pending.delete(m.id);m.error?rej(m.error):res(m.result);}if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails);};
 const cmd=(method,params={})=>new Promise((res,rej)=>{const n=++id;pending.set(n,[res,rej]);ws.send(JSON.stringify({id:n,method,params}));});
 if(process.env.STIR_VERIFIED_COVER_TEST){
  const fileMap={
   'https://natashaskitchen.com/wp-content/uploads/2021/09/Breakfast-Shakshuka-SQ-1.jpg':process.env.STIR_SHAK_COVER_FIXTURE??'/tmp/stir-shak-original-dish.jpg',
   'https://i.ytimg.com/vi/QOUd3lvuhMM/hqdefault.jpg':'/tmp/stir-shak-creator.jpg'
  };
  const sources=Object.fromEntries(await Promise.all(Object.entries(fileMap).map(async([url,path])=>[url,(await readFile(path)).toString('base64')])));
  const prior=ws.onmessage;
  ws.onmessage=e=>{
   prior(e);
   const m=JSON.parse(e.data);
   if(m.method==='Fetch.requestPaused'){
    const {requestId,request}=m.params;
    void cmd('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/jpeg'}],body:sources[request.url]});
   }
  };
  await cmd('Fetch.enable',{patterns:Object.keys(sources).map(urlPattern=>({urlPattern}))});
 }
 await cmd('Runtime.enable');
 await cmd('Page.enable');
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.__speech=[];
    if(${Boolean(process.env.STIR_SMOKE_FOLLOW_PLAYER)}){
     window.__chapters=[];window.__paused=0;
     window.YT={Player:class{
      constructor(frame,cfg){window.__videoFrame=frame;queueMicrotask(()=>cfg.events.onReady({target:this}));}
      mute(){} loadVideoById(p){window.__chapters.push(p);} pauseVideo(){window.__paused++;}
      getCurrentTime(){return 0;} getPlayerState(){return 1;} destroy(){window.__videoFrame=null;}
     }};
    }
    if(${Boolean(process.env.STIR_SMOKE_ANALYSIS)}){
      const fetchOrig=window.fetch.bind(window);window.__analysis=0;
      window.fetch=(url,opt)=>{
       if(url==='/api/import')return Promise.resolve(Response.json({kind:'video-preview',title:'Keema',durationSeconds:469,videoId:'gwARagISNxU',sourceUrl:'https://www.youtube.com/watch?v=gwARagISNxU',chapters:[]}));
       if(url==='/api/video-analysis'){window.__analysis++;return Promise.resolve(Response.json({kind:'recipe',recipe:{title:'Reviewed draft',sourceUrl:'https://www.youtube.com/watch?v=gwARagISNxU',sourceKind:'gemini-video-draft',ingredients:[{text:'1 onion'},{text:'2 tomatoes'}],steps:[{title:'Prep',text:'Dice the onion and tomatoes.'},{title:'Cook',text:'Follow the heat checks in the video.'}],media:[]}}));}
       if(url==='/api/ingredient-photos')return Promise.resolve(Response.json({photos:[null,null]}));
       return fetchOrig(url,opt);
      }
    }
    if(${Boolean(process.env.STIR_SMOKE_EDITORIAL)}){
     const original=window.fetch.bind(window);window.__editorialImports=[];
     window.fetch=(url,opts)=>{
      if(url==='/api/import'){
       const sourceUrl=JSON.parse(opts.body).url;
       window.__editorialImports.push(sourceUrl);
       return Promise.resolve(Response.json({kind:'recipe',recipe:{title:'Guacamole fixture',sourceUrl,ingredients:[{text:'1 avocado'}],steps:[{title:'Mix',text:'Fold together.'}],media:[]}}));
      }
      if(url==='/api/ingredient-photos')return Promise.resolve(Response.json({photos:[null]}));
      return original(url,opts);
     };
    }
    if(${Boolean(process.env.STIR_SMOKE_IMPORT)}){
      window.__playerState={pause:0,resume:0,destroy:0,position:27};
      window.YT={Player:class{constructor(_f,o){queueMicrotask(()=>o.events.onReady({target:this}));}pauseVideo(){window.__playerState.pause++;}playVideo(){window.__playerState.resume++;}destroy(){window.__playerState.destroy++;}}};
      const ofetch=window.fetch.bind(window);
      window.fetch=(url,opt)=>{
       if(url==='/api/import'){
        const v=JSON.parse(opt.body).url;
        if(v.includes('unreadable'))return Promise.resolve(Response.json({error:'No readable structured recipe.'},{status:422}));
        if(v.includes('youtu'))return Promise.resolve(Response.json({kind:'video-preview',title:'Public video',videoId:'QOUd3lvuhMM',sourceUrl:v,chapters:[{title:'Add eggs',startSeconds:260,endSeconds:293}]}));
        return Promise.resolve(Response.json({kind:'recipe',recipe:{title:'New Website Recipe',sourceUrl:v,ingredients:[{text:'1 onion'}],steps:[{title:'Sauté onion',text:'Follow the publisher steps.',seconds:30},{title:'Serve with bread',text:'Serve with bread.'}],media:[{url:'https://www.youtube.com/watch?v=QOUd3lvuhMM',chapters:[{title:'Sauté onion',startSeconds:20,endSeconds:40},{title:'Serve with bread',startSeconds:50,endSeconds:70}]}]}}));
       }
       if(url==='/api/ingredient-photos')return Promise.resolve(Response.json({photos:[{title:'Yellow onion',credit:'Photo credit',source:'https://commons.wikimedia.org/wiki/File:YellowOnions.jpg',src:'/photo-onion.jpg',alt:'Yellow onion'}]}));
       return ofetch(url,opt);
      }
    }
    if(${Boolean(process.env.STIR_SMOKE_RECOVERY)}){
      const originalFetch=window.fetch.bind(window);window.__authCalls=[];
      window.fetch=(url,opt)=>{if(url==='/api/token'){const body=JSON.parse(opt.body);window.__authCalls.push(body.profile);const providerStatus=window.__authCalls.length===1?429:503;return Promise.resolve(Response.json({providerStatus},{status:502}));}return originalFetch(url,opt);};
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
      window.AudioContext=class {constructor(){this.audioWorklet={addModule:async()=>{}};} resume(){return Promise.resolve();} close(){return Promise.resolve();}};
    }
    if(${Boolean(process.env.STIR_SMOKE_PAID_BACKUP||process.env.STIR_SMOKE_AUTO_BACKUP)}){
      const automatic=${Boolean(process.env.STIR_SMOKE_AUTO_BACKUP)};
      if(automatic)window.WebSocket=class{close(){}};
      const originalFetch=window.fetch.bind(window);window.__paidCalls=[];window.__micCalls=0;
      window.fetch=(url,opt)=>{
       if(url==='/api/status')return Promise.resolve(Response.json({gemini:true,hostedGemini:true,paidBackupAuto:automatic,profiles:{free:true,paid:false},model:'gemini-3.8-live',models:['gemini-3.8-live'],version:'v1beta'}));
       if(url==='/api/token'){
        const body=JSON.parse(opt.body);window.__paidCalls.push([body.profile,body.paidConsent]);
        if(automatic){window.__autoConsent=body.autoBackupConsent;return Promise.resolve(Response.json({remaining:1,profile:'paid',version:'v1beta',model:'gemini-3.8-live',token:'auth_tokens/fake-credential',sessionExpiresAt:Date.now()+600000}));}
        return Promise.resolve(body.profile==='free'?Response.json({kind:'hosted-free-quota',error:'Google’s Free allowance is unavailable.'},{status:429}):Response.json({kind:'hosted-paid-provider',error:'Simulated paid failure'},{status:502}));
       }
       return originalFetch(url,opt);
      };
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{window.__micCalls++;return {getTracks:()=>[{stop(){}}]};}}});
      window.AudioContext=class {constructor(){this.audioWorklet={addModule:async()=>{}};} resume(){return Promise.resolve();} close(){return Promise.resolve();}};
    }
    class MockRecognition {
      start(){window.__rec=this;queueMicrotask(()=>this.onstart?.());}
      abort(){}
    }
    window.SpeechRecognition=MockRecognition;
    window.__voice=(text,final=true)=>window.__rec?.onresult?.({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:final})]});
    speechSynthesis.speak=u=>{window.__speech.push(u.text);queueMicrotask(()=>u.onend?.());};
    speechSynthesis.cancel=()=>{};
 `});
 await cmd('Page.navigate',{url:origin});
 async function js(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
 const viewport=(width,height=900)=>cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 async function checkFit(width){
  const a=await js('({width:innerWidth,client:document.documentElement.clientWidth,max:document.documentElement.scrollWidth,body:document.body.scrollWidth})');
  assert.equal(a.width,width);assert.ok(a.max<=a.client&&a.body<=a.client,JSON.stringify(a));
 }
 const go=(exp)=>js('(()=>{const d=document,$=id=>d.getElementById(id), click=x=>d.querySelector(x).click(), type=s=>{$("typed").value=s;$("command").requestSubmit()}, show=id=>!$(id).hidden;'+exp+'})()');
 let ready=false;
 for(let i=0;i<60&&!ready;i++){ready=await go('return $("checks")?.children.length===14');if(!ready)await sleep(100);}
 assert.ok(ready,JSON.stringify(errs));
 if(process.env.STIR_SMOKE_EDITORIAL){
  assert.equal(await go('return $("hero-copy").textContent'),'Your voice-guided cooking companion');
  assert.equal(await go('return $("hero-title").tagName'),'H1');
  assert.equal(await go('return $("import-submit").disabled'),false);
  assert.equal(await go('return $("import-submit").getAttribute("aria-label")'),'Open recipe');
  await viewport(1240,900);
  await go('click("#stir-replay");return true');
  await sleep(160);
  const entrance=await go('return {wave:Number(getComputedStyle(d.querySelector(".stir-intro-wave")).opacity),words:Number(getComputedStyle($("hero-copy")).opacity),food:Number(getComputedStyle(d.querySelector(".stir-slide.is-current")).opacity),form:!$("import-submit").disabled}');
  assert.ok(entrance.wave>.6&&entrance.words<.1&&entrance.food<.1&&entrance.form,JSON.stringify(entrance));
  if(process.env.STIR_SCREENSHOT_BASE){
   const shot=await cmd('Page.captureScreenshot',{format:'png',fromSurface:true});
   await writeFile(process.env.STIR_SCREENSHOT_BASE+'-wave.png',Buffer.from(shot.data,'base64'));
  }
  await sleep(900);
  const promise=await go('return {words:Number(getComputedStyle($("hero-copy")).opacity),food:Number(getComputedStyle(d.querySelector(".stir-slide.is-current")).opacity)}');
  assert.ok(promise.words>.48&&promise.food<.1,JSON.stringify(promise));
  if(process.env.STIR_SCREENSHOT_BASE){
   const shot=await cmd('Page.captureScreenshot',{format:'png',fromSurface:true});
   await writeFile(process.env.STIR_SCREENSHOT_BASE+'-promise.png',Buffer.from(shot.data,'base64'));
  }
  for(let i=0;i<70&&(await go('return $("hero").classList.contains("stir-intro-once")'));i++)await sleep(50);
  assert.equal(await go('return $("hero").classList.contains("stir-intro-once")'),false);
  assert.equal(await go('return getComputedStyle($("hero-title")).color'),'rgb(255, 249, 244)');
  assert.equal(await go('return $("stir-slide-name").textContent'),'Shakshuka');
  assert.equal(await go('return $("stir-try").dataset.url'),'https://www.youtube.com/watch?v=QOUd3lvuhMM');
  for(const [suffix,w,h] of [['desktop',1240,900],['mobile',390,844],['compact',320,720]]){
   await viewport(w,h);await checkFit(w);
   await go('d.activeElement?.blur();return true');
   const frame=await go('return {bottom:$("import-submit").getBoundingClientRect().bottom,images:[...d.querySelectorAll("[data-hero-slide][src]")].every(i=>i.complete&&i.naturalWidth>0)}');
   assert.ok(frame.bottom<h&&frame.images,JSON.stringify(frame));
   if(process.env.STIR_SCREENSHOT_BASE){
    const shot=await cmd('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile(process.env.STIR_SCREENSHOT_BASE+'-'+suffix+'.png',Buffer.from(shot.data,'base64'));
   }
  }
  await go('click("#stir-rotation");return true');
  assert.equal(await go('return $("stir-rotation").textContent'),'Play');
  await go('const b=$("stir-next");b.focus();b.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));return true');
  assert.equal(await go('return $("stir-slide-name").textContent'),'Guacamole');
  assert.equal(await go('return d.querySelectorAll("[data-hero-slide]").length'),10);
  assert.equal(await go('return [...d.querySelectorAll("[data-hero-slide][data-src]")].every(x=>!x.hasAttribute("src"))'),true);
  await go('click("#stir-next");return true');
  for(let i=0;i<40&&(await go('return $("stir-slide-name").textContent'))!=='Chocolate chip cookies';i++)await sleep(30);
  assert.equal(await go('return $("stir-try").dataset.url'),'https://sallysbakingaddiction.com/chewy-chocolate-chip-cookies/');
  assert.equal(await go('return d.querySelector("[data-hero-slide].is-current").naturalWidth>0'),true);
  await go('click("#stir-prev");return true');
  assert.match(await go('return $("stir-slide-announcement").textContent'),/Guacamole, slide 2 of 10/);
  assert.equal(await go('return $("stir-slide-credit").textContent'),'AI-generated illustration');
  await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await go('return getComputedStyle(d.querySelector(".stir-slide")).transitionDuration'),'0s');
  for(let i=0;i<10&&!(await go('return $("stir-replay").disabled'));i++)await sleep(40);
  assert.equal(await go('return $("stir-replay").disabled'),true);
  assert.equal(await go('return getComputedStyle($("hero-copy")).opacity'),'1');
  assert.equal(await go('return window.__rec == null && !d.querySelector("#voice-consent[open]")'),true);
  await go('click("#stir-try");return true');
  for(let i=0;i<60&&!(await go('return show("import-output")'));i++)await sleep(40);
  assert.equal(await go('return show("import-output")&&!show("hero")'),true);
  assert.deepEqual(await js('window.__editorialImports'),['https://natashaskitchen.com/best-guacamole-recipe/']);
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Editorial carousel verified at 1240/390/320px, recipe form above fold, keyboard, pause, reduced motion, source attribution, correct Try import and no mic activation.');
 }else if(process.env.STIR_SMOKE_SAMPLE){
  await viewport(1240,880);await checkFit(1240);
  assert.equal(await go('return show("import-pane")&&!show("stir-sidebar")&&!show("hero-art")&&!$("test-tools").open'),true);
  const record=process.env.STIR_SCREENSHOT_BASE;
  async function screenshot(suffix){if(record){const p=await cmd('Page.captureScreenshot',{format:'png',fromSurface:true});await writeFile(record+'-'+suffix+'.png',Buffer.from(p.data,'base64'));}}
  for(let i=0;i<30&&!(await go('return [...d.querySelectorAll(".recipe-example img")].every(x=>x.complete&&x.naturalWidth>0)'));i++)await sleep(50);
  assert.equal(await go('return [...d.querySelectorAll(".recipe-example img")].every(x=>x.complete&&x.naturalWidth>0)'),true);
  assert.equal(await go('return !$("try-sample").getBoundingClientRect().height'),true);
  const checkRails=async()=>{
   const rails=await go('const a=d.querySelector(".mast .brand").getBoundingClientRect(),b=$("import-pane").getBoundingClientRect();return [a.left,b.left]');
   assert.ok(Math.abs(rails[0]-rails[1])<2,JSON.stringify(rails));
  };
  await checkRails();await screenshot('desktop');
  assert.equal(await go('click("#open-test-tools");return $("test-tools").open&&$("usage").open'),true);
  assert.equal(await go('click("#close-test-tools");return $("test-tools").open'),false);
  assert.equal(await go('return d.querySelectorAll(".recipe-example").length'),2);
  assert.equal(await go('return d.querySelectorAll(".more-examples .example-import").length'),10);
  await viewport(390,844);await checkFit(390);await checkRails();await screenshot('mobile');
  await go('click("#open-test-tools");return $("test-tools").open');
  const coords=await go('const b=$("try-sample"),r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,visible:r.width>0&&r.height>0}');
  assert.equal(coords.visible,true);
  await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:coords.x,y:coords.y,button:'left',clickCount:1});
  await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:coords.x,y:coords.y,button:'left',clickCount:1});
  assert.equal(await go('return show("check-pane")&&$("hero-title").textContent==="Shakshuka."'),true);
  assert.equal(await go('return $("inline-phase").textContent'),'Mic off');
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Visible sample button opens Shakshuka setup without starting microphone.');
 }else if(process.env.STIR_SMOKE_ANALYSIS){
  const waitFor=async(str)=>{for(let i=0;i<60;i++){const v=await go('return $("import-output").textContent');if(v.includes(str))return;await sleep(50);}throw Error('Did not see '+str);};
  const press=text=>go('Array.from($("import-output").querySelectorAll("button")).find(b=>b.textContent==='+JSON.stringify(text)+').click();return true');
  await go('$("import-url").value="https://www.youtube.com/watch?v=gwARagISNxU";$("import-form").requestSubmit();return true');
  await waitFor('Analyze video with Gemini');
  assert.equal(await js('window.__analysis'),0);
  await press('Analyze video with Gemini');await waitFor('Review video-analysis draft');
  assert.equal(await js('window.__analysis'),1);
  assert.doesNotMatch(await go('return $("import-output").textContent'),/Start guided cook/);
  await press('I checked the draft · open guided cook');await waitFor('Start guided cook');
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Chrome checked no automatic Gemini request, explicit click, review gate and guided cook with mocked response.');
 }else if(process.env.STIR_SMOKE_AUTO_BACKUP){
  await viewport(390,850);
  await go('click(".recipe-example[data-url*=youtube]")');
  for(let i=0;i<50;i++){if(await go('return !!$("start-import-cook")'))break;await sleep(100);}
  await go('click("#start-import-cook");click("#begin-import-cook")');
  const step=await go('return $("import-step-title").textContent');
  await go('$("import-voice-toggle").focus();click("#import-voice-toggle")');
  assert.equal(await go('return $("voice-consent").open&&d.activeElement.id==="voice-consent-cancel"'),true);
  assert.equal(await go('return $("voice-consent").getAttribute("aria-labelledby")'),"voice-consent-title");
  assert.match(await go('return $("voice-consent-free").textContent'),/Ask cooking questions out loud.*Up to 5 starts per browser.*up to 3 minutes per start[\s\S]*may be used to improve Google/);
  assert.deepEqual(await go('return [window.__micCalls,window.__paidCalls.length]'),[0,0]);
  assert.equal(await go('return show("voice-consent-auto-paid")'),true);
  assert.match(await go('return $("voice-consent-auto-paid").textContent'),/quota.*up to 10 minutes.*Stir’s demo credits/);
  await go('click("#voice-consent-start")');
  for(let i=0;i<50;i++){if(await go('return show("import-voice-route")'))break;await sleep(100);}
  assert.deepEqual(await go('return window.__paidCalls'),[['free',false]]);
  assert.equal(await go('return window.__autoConsent'),true);
  assert.match(await go('return $("import-voice-route").textContent'),/Paid backup.*Stir’s credits/);
  assert.equal(await go('return $("import-step-title").textContent'),step);
  assert.equal(await go('return window.__micCalls'),1);
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Browser mock: one initial consent, no second click or checkout, visible backup label, same recipe step.');
 }else if(process.env.STIR_SMOKE_PAID_BACKUP){
  await viewport(390,850);
  await go('click(".recipe-example[data-url*=youtube]")');
  for(let i=0;i<50;i++){if(await go('return !!$("start-import-cook")'))break;await sleep(100);}
  await go('click("#start-import-cook");click("#begin-import-cook")');
  assert.equal(await go('return show("import-paid-backup")'),false);
  await go('$("import-voice-toggle").focus();click("#import-voice-toggle")');
  assert.equal(await go('return $("voice-consent").open&&d.activeElement.id==="voice-consent-cancel"'),true);
  assert.equal(await go('return $("voice-consent").getAttribute("aria-labelledby")'),"voice-consent-title");
  assert.match(await go('return $("voice-consent-free").textContent'),/Ask cooking questions out loud.*Up to 5 starts per browser.*up to 3 minutes per start[\s\S]*may be used to improve Google/);
  assert.deepEqual(await go('return [window.__micCalls,window.__paidCalls.length]'),[0,0]);
  assert.equal(await go('return show("voice-consent-auto-paid")'),false);
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await go('return !$("voice-consent").open&&d.activeElement.id==="import-voice-toggle"'),true);
  assert.deepEqual(await go('return [window.__micCalls,window.__paidCalls.length]'),[0,0]);
  await go('click("#import-voice-toggle");click("#voice-consent-start")');
  for(let i=0;i<50;i++){if(await go('return show("import-paid-backup")'))break;await sleep(100);}
  assert.equal(await go('return show("import-paid-backup")'),true);
  assert.deepEqual(await go('return window.__paidCalls'),[['free',false]]);
  const step=await go('return $("import-step-title").textContent');
  await go('click("#import-paid-backup")');
  assert.equal(await go('return $("voice-consent").open&&show("voice-consent-paid")&&!show("voice-consent-free")'),true);
  assert.match(await go('return $("voice-consent-paid").textContent'),/up to 10 minutes.*Stir’s demo credits, not yours/);
  await go('click("#voice-consent-cancel")');
  assert.equal(await go('return $("voice-consent").open'),false);
  assert.equal(await go('return window.__micCalls'),1);
  assert.deepEqual(await go('return window.__paidCalls'),[['free',false]]);
  await go('click("#import-paid-backup");click("#voice-consent-start")');
  for(let i=0;i<50;i++){if(await go('return window.__paidCalls.length===2'))break;await sleep(100);}
  assert.deepEqual(await go('return window.__paidCalls'),[['free',false],['paid',true]]);
  assert.equal(await go('return $("import-step-title").textContent'),step);
  assert.equal(await go('return window.__micCalls'),2);
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Browser mock: Free attempted first, paid offered only after provider quota response, decline did nothing, explicit paid opt-in preserved the recipe step.');
 }else if(process.env.STIR_SMOKE_TIMER_OFFER){
  assert.equal(await go('return $("open-test-tools").hidden&&!$("test-tools").open'),true);
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',code:'Period',key:'>',modifiers:9});
  await cmd('Input.dispatchKeyEvent',{type:'keyUp',code:'Period',key:'>',modifiers:9});
  assert.equal(await go('return $("test-tools").open'),true);
  await go('click("#close-test-tools")');
  await go('click(".recipe-example[data-url*=youtube]")');
  for(let i=0;i<70;i++){if(await go('return !!$("start-import-cook")'))break;await sleep(100);}
  await go('click("#start-import-cook");click("#begin-import-cook")');
  assert.equal(await go('return !d.querySelector(".active-step-visual iframe")'),true);
  await go('click("#import-voice-toggle")');
  async function listen(){
   for(let i=0;i<30;i++){if(await go('return $("import-voice-state").textContent==="Listening"&&window.__speech.length>0'))return;await sleep(100);}
   assert.fail(await go('return $("import-voice-state").textContent'));
  }
  const say=async t=>{await listen();await go('window.__voice('+JSON.stringify(t)+')');await sleep(350);};
  await listen();
  assert.equal(await go('return !!d.querySelector(".active-step-visual iframe")'),true);
  assert.match(await go('return window.__speech.join(" ")'),/Sausage in the pan\?.*5-minute timer/);
  assert.equal(await go('return $("import-timer").hidden'),true);
  await say('not yet');assert.equal(await go('return $("import-timer").hidden'),true);
  await say('yes');assert.equal(await go('return $("import-timer").hidden'),true);
  await say('repeat');await say("I'm ready");
  assert.equal(await go('return !$("import-timer").hidden'),true);
  assert.match(await go('return $("import-timer").textContent'),/0[45]:/);
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Local keyboard tools and browser-speech timer readiness checked: ask aloud, no timer on initial/decline or stale yes, start only after a renewed affirmative.');
 }else if(process.env.STIR_SMOKE_RECIPE_FINISH){
  for(const width of [1240,390]){
   await sleep(1550);
   await viewport(width);
   await go('click(".recipe-example[data-url*=youtube]")');
   for(let i=0;i<70;i++){if(await go('return !!$("start-import-cook")'))break;await sleep(100);}
   await go('click("#start-import-cook");click("#begin-import-cook")');
   await checkFit(width);
   assert.match(await go('return $("import-output").textContent'),/STEP 1 OF 5.*Start 5 min timer/is);
   assert.match(await go('return d.querySelector(".import-kitchen-tip").textContent'),/sausage/i);
   assert.equal(await go('return !!d.querySelector(".dish-credit-icon")&&d.querySelector(".import-persistent-controls button").disabled'),true);
   const oldSlot=await go('return d.querySelector(".import-timer-slot").getBoundingClientRect().height');
   const timerScroll=await go('click("[data-cook-focus=repeat]");click(".import-start-timer");return scrollY');
   await sleep(160);
   assert.ok(Math.abs(timerScroll-await go('return scrollY'))<2);
   assert.ok(Math.abs(oldSlot-await go('return d.querySelector(".import-timer-slot").getBoundingClientRect().height'))<1);
   assert.match(await go('return $("import-timer").textContent'),/0[45]:/);
   if(width===1240){
    await go('window.__originalNow=Date.now;Date.now=()=>window.__originalNow()+301000;return true');
    await sleep(310);
    assert.equal(await go('return $("import-timer").getAttribute("aria-label")'),'Recipe timer finished. Check the food against the original instruction.');
    assert.match(await go('return $("import-timer").textContent'),/Check food against recipe/);
    await go('Date.now=window.__originalNow;click(".import-start-timer");return true');
   }
   const timerBefore=await go('return $("import-timer").textContent');
   assert.match(await go('return d.querySelector(".active-step-visual").textContent'),/Play step chapter/);
   assert.equal(await go('return !d.querySelector(".active-step-visual iframe")'),true);
   await go('click(".active-step-visual .step-player button")');
   if(process.env.STIR_SMOKE_FOLLOW_PLAYER)await sleep(100);
   assert.equal(await go('return d.querySelector(".guided-step-grid").firstElementChild.matches(".active-step-visual")'),true);
   const voicePosition=await go('const v=$("import-voice-toggle"),m=d.querySelector(".active-step-visual");return {quick:v.parentElement.matches(".cook-voice-quick"),top:v.getBoundingClientRect().top,mediaTop:m.getBoundingClientRect().top,mediaRight:m.getBoundingClientRect().right,voiceLeft:v.getBoundingClientRect().left}');
   assert.equal(voicePosition.quick,true);
   if(width===390)assert.ok(voicePosition.top<voicePosition.mediaTop&&voicePosition.top<844,JSON.stringify(voicePosition));
   else assert.ok(voicePosition.voiceLeft>voicePosition.mediaRight&&voicePosition.top<844,JSON.stringify(voicePosition));
   assert.equal(await go('return !d.querySelector(".active-step-visual .step-player > .step-video-tools")&&!!d.querySelector(".step-video-tools button")'),true);
   assert.match(await go('return d.querySelector(".active-step-visual iframe").src'),/start=103&end=145/);
   const scrollBefore=await go('window.__stableHeader=d.querySelector(".import-cook-header");window.__stableIngredients=d.querySelector(".import-source-details");const b=d.querySelector("[data-cook-focus=advance]");b.focus({preventScroll:true});b.click();return scrollY');
   assert.equal(await go('return d.querySelector(".import-cook-header")===window.__stableHeader&&d.querySelector(".import-source-details")===window.__stableIngredients&&d.activeElement.dataset.cookFocus==="advance"'),true);
   await sleep(180);
   assert.ok(Math.abs(scrollBefore-await go('return scrollY'))<2);
   assert.match(await go('return $("import-output").textContent'),/STEP 2 OF 5/);
   if(process.env.STIR_SMOKE_FOLLOW_PLAYER){
    assert.equal(await go('return d.querySelector(".active-step-visual iframe")===window.__videoFrame'),true);
    assert.deepEqual(await go('return window.__chapters.at(-1)'),{videoId:'QOUd3lvuhMM',startSeconds:145,endSeconds:170});
   }else assert.match(await go('return d.querySelector(".active-step-visual iframe").src'),/start=145&end=170/);
   assert.equal(await go('return !$("import-timer").hidden&&$("import-status").textContent===""'),true);
   assert.ok(timerBefore);
   if(process.env.STIR_SMOKE_FOLLOW_PLAYER){
    await go('click("#import-voice-toggle")');
    for(let i=0;i<30;i++){if(await go('return $("import-voice-state").textContent==="Listening"'))break;await sleep(100);}
    await sleep(375);
    const route=[['अगले स्टेप पर चलें',3,170,222],['ಹಿಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗಿ',2,145,170],['తదుపరి దశకు వెళ్దాం',3,170,222],['前のステップに戻ってください',2,145,170],['next',3,170,222]];
    const seconds=display=>{const [m,s]=display.split(':').map(Number);return m*60+s;};
    const timerAtSpeech=seconds(await go('return $("import-timer").textContent'));
    const talk=async text=>{
     await go('window.__voice('+JSON.stringify(text)+')');
     for(let i=0;i<40;i++){
      if(await go('return $("import-voice-state").textContent==="Listening"'))break;
      await sleep(25);
     }
    };
    for(const [phrase,step,startSeconds,endSeconds] of route){
     await talk(phrase);
     assert.match(await go('return $("import-output").textContent'),new RegExp('STEP '+step+' OF 5'));
     assert.deepEqual(await go('return window.__chapters.at(-1)'),{videoId:'QOUd3lvuhMM',startSeconds,endSeconds});
     assert.equal(await go('return d.querySelector(".active-step-visual iframe")===window.__videoFrame'),true);
    }
    const chapterCount=await go('return window.__chapters.length');
    for(const phrase of ['もう一度言ってください','次のステップ？','अगले कदम पर मत जाओ']){
     await talk(phrase);
     assert.match(await go('return $("import-output").textContent'),/STEP 3 OF 5/);
     assert.equal(await go('return window.__chapters.length'),chapterCount);
    }
    await sleep(1100);
    const timerAfterSpeech=seconds(await go('return $("import-timer").textContent'));
    assert.ok(timerAfterSpeech<timerAtSpeech&&timerAfterSpeech>timerAtSpeech-20,'same active timer kept counting down across navigation');
    await go('click("#import-voice-toggle");click(".import-persistent-controls button:first-child")');
   }
   await go('click(".import-persistent-controls button:first-child")');
   assert.match(await go('return $("import-output").textContent'),/STEP 1 OF 5/);
   for(let i=0;i<4;i++)await go('click(".import-persistent-controls button:last-child")');
   assert.match(await go('return $("import-output").textContent'),/STEP 5 OF 5.*Finish cook/is);
   await go('click(".step-video-tools button")');
   assert.equal(await go('return !d.querySelector(".active-step-visual iframe")&&show("import-output")'),true);
   await go('click(".import-persistent-controls button:last-child")');
   assert.match(await go('return d.querySelector(".import-finish-notice").textContent'),/timer is still running/i);
   await go('click(".import-finish-notice button:first-of-type")');
   assert.equal(await go('return !!$("import-finish-title")&&!show("import-talk")&&!$("import-timer")'),true);
   await go('click(".import-finish .primary")');
   assert.equal(await go('return show("import-form")&&d.activeElement.id==="import-url"'),true);
  }
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Desktop and mobile: pinned navigation and focus, steady timer slot, verified clip offsets, timer across step changes, explicit finish and original expiry warning.');
 }else if(process.env.STIR_SMOKE_HOSTED_IMPORT){
  const links=JSON.parse(process.env.STIR_SMOKE_HOSTED_IMPORT);
  for(const [link,title] of links){
   await viewport(1240);
   await go('$("import-url").value='+JSON.stringify(link)+';$("import-form").requestSubmit()');
   for(let i=0;i<300;i++){if(await go('return !$("import-submit").disabled'))break;await sleep(100);}
   const result=await go('return {title:d.querySelector(".recipe-preview-header h2")?.textContent,error:$("import-status").textContent}');
   assert.ok(result.title?.toLowerCase().includes(title.toLowerCase()),JSON.stringify(result));
   assert.equal(await go('return show("start-import-cook")'),true);
   await go('click("#start-import-cook")');
   assert.equal(await go('return !!d.querySelector(".import-ingredient-checklist")'),true);
   await cmd('Page.navigate',{url:origin});
   for(let i=0;i<70;i++){if(await go('return $("checks")?.children.length===14'))break;await sleep(100);}
  }
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Pasted non-curated written recipe and video URLs through the real app form; verified both open guided prep.');
 }else if(process.env.STIR_SMOKE_VIDEO_LINK){
  const screenshot=async suffix=>{
   const base=process.env.STIR_SCREENSHOT_BASE;if(!base)return;
   await go('window.scrollTo(0,0)');await sleep(150);
   const p=await cmd('Page.captureScreenshot',{format:'png',fromSurface:true});
   await writeFile(base+'-'+suffix+'.png',Buffer.from(p.data,'base64'));
  };
  const clickAt=async(sel)=>{
   const xy=await go('const el=d.querySelector('+JSON.stringify(sel)+');el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]');
   await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:xy[0],y:xy[1],button:'left',clickCount:1});
   await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:xy[0],y:xy[1],button:'left',clickCount:1});
  };
  for(const width of [1240,390]){
   await viewport(width);
   if(width!==1240){
    await sleep(1600);
    await cmd('Page.navigate',{url:origin});
    for(let i=0;i<60;i++){if(await go('return $("checks")?.children.length===14'))break;await sleep(70);}
   }
   await clickAt('.recipe-example[data-url*="youtube.com"]');
   let title='';
   for(let i=0;i<100;i++){title=await go('return $("import-recipe-title")?.textContent??$("import-status").textContent');if(/Shakshuka Recipe|could not read/.test(title))break;await sleep(180);}
   assert.match(title,/Easy Breakfast Shakshuka Recipe/);
   await checkFit(width);
   assert.equal(await go('return !$("start-import-cook").hidden&&show("hero")===false&&show("import-form")===false&&show("cook-strip")===false&&show("stir-sidebar")===false&&!$("import-step-title")'),true);
   assert.match(await go('return $("import-output").textContent'),/12 ingredients · 5 steps/);
   assert.match(await go('return $("import-output").textContent'),/Publisher chapters/);
   assert.equal(await go('return d.activeElement.id'),'import-recipe-title');
   assert.equal(await go('return !!d.querySelector(".recipe-preview-header .import-dish-photo img")'),true);
   assert.equal(await go('return getComputedStyle($("import-pane")).boxShadow'),'none');
   await screenshot('preview-'+width);
   await clickAt('#start-import-cook');
   assert.equal(await go('return $("import-recipe-title").textContent==="Check your ingredients"&&d.querySelectorAll(".import-ingredient-checklist input").length===12&&!!$("begin-import-cook")&&!$("import-step-title")&&!show("import-talk")'),true);
   assert.match(await go('return d.querySelector(".import-ingredient-checklist").textContent'),/sausage/i);
   assert.equal(await go('return !!d.querySelector(".import-prep-header .import-dish-photo img")'),true);
   const photoSel='.import-ingredient-checklist .ingredient-photo-trigger';
   const point=await go('const p=d.querySelector('+JSON.stringify(photoSel)+');p.scrollIntoView({block:"center"});const q=p.getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]');
   assert.equal(await go('return d.querySelector(".import-ingredient-checklist .ingredient-photo-detail").hidden'),true);
   await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:point[0],y:point[1]});
   assert.equal(await go('const p=d.querySelector(".import-ingredient-checklist .ingredient-photo-detail");return !p.hidden&&p.textContent.includes("Photo source")&&p.querySelector("img").getBoundingClientRect().width>43'),true);
   await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:4,y:4});
   assert.equal(await go('return d.querySelector(".import-ingredient-checklist .ingredient-photo-detail").hidden'),true);
   await go('click('+JSON.stringify(photoSel)+')');
   assert.equal(await go('return !d.querySelector(".import-ingredient-checklist .ingredient-photo-detail").hidden'),true);
   await go('click('+JSON.stringify(photoSel)+')');
   assert.equal(await go('return d.querySelector(".import-ingredient-checklist .ingredient-photo-detail").hidden'),true);
   await screenshot('prep-'+width);
   await clickAt('#begin-import-cook');
   assert.equal(await go('return !show("stir-sidebar")&&!show("cook-strip")&&show("import-talk")&&$("import-voice-state").textContent==="Mic off"&&!$("start-import-cook")'),true);
   assert.match(await go('return $("import-output").textContent'),/STEP 1 OF 5.*Brown the sausage/is);
   assert.equal(await go('return !!d.querySelector(".import-cook-header .import-dish-photo img")&&$("import-talk").closest(".import-step-instruction")!==null&&!!d.querySelector(".step-player-feature")'),true);
   await screenshot('cook-'+width);
   assert.equal(await go('return d.activeElement.id'),'import-step-title');
   await clickAt('#import-voice-toggle');
   assert.match(await go('return $("import-voice-toggle").textContent'),/Turn mic off/);
   await clickAt('#import-voice-toggle');
   assert.equal(await go('return $("import-voice-state").textContent'),'Mic off');
   await clickAt('#import-type-toggle');
   assert.equal(await go('return show("command")&&d.activeElement.id==="typed"'),true);
   await checkFit(width);
  }
  assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Desktop and mobile pointer: tested YouTube card opens a quiet preview, one Start action, then correct first cooking step with mic off. Real publisher data; no mic, playback or Gemini request.');
 }else if(process.env.STIR_SMOKE_IMPORT){
  const imported=async (url)=>go('$("import-url").value='+JSON.stringify(url)+';$("import-form").requestSubmit();return true');
  const waitText=async(re)=>{for(let i=0;i<30;i++){const s=await go('return $("import-status").textContent');if(re.test(s))return s;await sleep(30);}throw Error('Import status did not match '+re);};
  await imported('https://unreadable.example.com/');await waitText(/No readable/);
  await imported('https://www.youtube.com/watch?v=QOUd3lvuhMM');await waitText(/Video preview only/);
  assert.match(await go('return $("import-output").textContent'),/Add eggs/);
  await imported('https://publisher.example.com/example');await waitText(/ready to cook/);
  assert.equal(await go('return !show("cook-strip")&&!$("import-step-title")'),true);
  await go('click("#start-import-cook");click("#begin-import-cook");return true');
  for(let i=0;i<30&&!(await go('return !!$("import-output").querySelector("figure img")'));i++)await sleep(40);
  assert.equal(await go('return $("import-output").querySelector("figure img").getAttribute("src")'),'/photo-onion.jpg');
  await go('Array.from($("import-output").querySelectorAll("button")).find(b=>b.textContent==="Start timer").click();return true');
  assert.match(await go('return $("import-timer").textContent'),/00:[0-9]{2}/);
  const play=()=>go('Array.from($("import-output").querySelectorAll("button")).find(b=>b.textContent==="Play step chapter").click();return $("import-output").querySelector(":scope > section iframe").src');
  let clip=new URL(await play());
  assert.equal(clip.searchParams.get('start'),'20');assert.equal(clip.searchParams.get('end'),'40');
  await go('type("Can I make it spicier?");return true');await sleep(150);
  assert.deepEqual(await js('window.__playerState'),{pause:1,resume:0,destroy:0,position:27});
  assert.match(await go('return $("import-output").textContent'),/not from the video/);
  assert.match(await go('return $("import-timer").textContent'),/00:[0-9]{2}/);
  assert.equal(await go('Array.from($("import-output").querySelectorAll("button")).find(b=>b.textContent==="Next").click();return $("import-output").querySelector(":scope > section h3").textContent'),'Serve with bread');
  clip=new URL(await play());
  assert.equal(clip.searchParams.get('start'),'50');assert.equal(clip.searchParams.get('end'),'70');
  assert.match(await go('return $("import-timer").textContent'),/00:[0-9]{2}/);
  await viewport(320);await checkFit(320);assert.equal(errs.length,0,JSON.stringify(errs));
  console.log('Chrome verified rejection, video chapters, third-party recipe import, automatic attributed ingredient photo, and stable timer through step navigation (mock endpoints).');
 }else{
 await viewport(1240);
 await checkFit(1240);
 assert.equal(await go('return show("import-pane")&&!show("stir-sidebar")&&$("hero-title").textContent==="Cook something."'),true);
 await viewport(320);await checkFit(320);await viewport(1240);
 assert.equal(await go('return $("voice-lang").value'),'auto');
 assert.equal(await go('click("[value=voice]");return show("check-pane")'),true);
 await sleep(450);
 assert.match(await js('window.__speech[0]'),/what kind of stovetop are you using/i);
 await go('window.__voice("induc",false);return true');
 assert.equal(await go('return $("inline-phase").textContent'),'Hearing you');
 assert.match(await go('return $("heard-preview").textContent'),/induc/);
 assert.equal(await go('return $("appliance").value'),'');
 await go('window.__voice("induction");return $("appliance").value');
 assert.match(await go('return $("setup-prompt").textContent'),/beginner guidance/);
 await go('type("beginner");type("yes");return $("check-onion").checked');
 assert.equal(await go('return $("check-capsicum")?.checked??$("check-pepper").checked'),true);
 assert.equal(await go('return $("check-pan").checked'),false);
 await go('type("yes");type("yes");$("demo").click();$("mic").click();type("start prep");return true');
 assert.equal(await go('return $("step-title").textContent'),'Prep before heat');
 assert.equal(await go('type("prep is done");return $("step-title").textContent'),'Soften the vegetables');
 assert.match(await go('return $("timer-how").textContent'),/Say “yes”/);
 assert.match(await go('return $("reply").textContent'),/gentle sizzle softens the onion/);
 assert.match(await go('return $("strip-timer").textContent'),/No active timers/);
 await go('click("#mic");return true');
 await sleep(330);
 await go('window.__voice("yes");return true');
 assert.match(await go('return $("heard").textContent'),/You: yes/);
 assert.match(await go('return $("reply").textContent'),/simulated countdown 12 seconds/);
 await go('click("#mic");return true');
 assert.match(await go('return $("strip-timer").textContent'),/Vegetables · 00:[0-9]{2}/);
 assert.equal(await go('return $("conversation").parentElement.id'),'cook-talk-slot');
 if(process.env.STIR_SMOKE_RECOVERY){
  assert.equal(await go('return show("live")'),true);
  const step=await go('return $("step-title").textContent');
  const stamp=await go('return d.querySelector("#timer-list li")?.textContent');
  await go('click("#live");return true');
  for(let i=0;i<30&&!(await go('return show("voice-recovery")'));i++)await sleep(50);
  assert.match(await go('return $("recovery-message").textContent'),/quota.*timer is still running/i);
  assert.equal(await go('return $("step-title").textContent'),step);
  assert.match(stamp,/vegetables/i);
  assert.match(await go('return $("strip-timer").textContent'),/Vegetables/);
  assert.deepEqual(await js('window.__authCalls'),['free']);
  await go('click("#retry-voice");return true');
  for(let i=0;i<30&&!(await go('return /service failure/.test($("recovery-message").textContent)'));i++)await sleep(50);
  assert.match(await go('return $("recovery-message").textContent'),/service failure.*timer is still running/i);
  assert.deepEqual(await js('window.__authCalls'),['free','free']);
  assert.equal(await go('click("#recover-guide");return [show("voice-recovery"),d.activeElement.id].join("|")'),'false|step-title');
  assert.equal(await go('return $("step-title").textContent'),step);
  assert.match(await go('return $("strip-timer").textContent'),/Vegetables/);
 }

 assert.equal(await go('return d.querySelector(".step-extras").open'),false);
 await viewport(390,844);await checkFit(390);
 await viewport(320,740);await checkFit(320);
 assert.equal(await go('click("#ask-step");return d.activeElement.id'),'typed');
 await go('$("trace-on").click();type("Can I use sunflower oil?");return true');
 assert.match(await go('return $("reply").textContent'),/sunflower oil/);
 assert.match(await go('return $("reply-source").textContent'),/not part of the original/);
 assert.match(await go('return $("resume-context").textContent'),/Soften the vegetables.*Vegetables timer is still running/);
 assert.match(await go('return $("strip-timer").textContent'),/Vegetables/);
 assert.equal(await go('click("#resume-step");return d.activeElement.id'),'step-title');
 await go('type("What does capsicum look like?");return true');
 assert.match(await go('return $("overlay-title").textContent'),/capsicum/);
 assert.equal(await go('return show("step-pane")&&$("guide-image").getAttribute("src")'),'/capsicum-photo.jpg');
 for(let i=0;i<30&&!(await go('return $("guide-image").complete&&$("guide-image").naturalWidth>0'));i++)await sleep(50);
 assert.equal(await go('return $("guide-image").complete&&$("guide-image").naturalWidth>0'),true);
 assert.match(await go('return $("strip-timer").textContent'),/Vegetables/);
 assert.equal(await go('type("close visual");return show("overlay")'),false);
 assert.equal(await go('return $("step-title").textContent'),'Soften the vegetables');
 assert.equal(await go('return show("step-source-slot")&&$("step-source-slot").textContent.includes("No source clip is verified")'),true);
 assert.equal(await go('return $("start-step-timer").disabled'),true);
 assert.equal(await go('click("#strip-timer");return d.activeElement.id'),'timing-title');
 assert.equal(await go('type("next");return $("step-title").textContent'),'Stir in garlic and spices');
 assert.equal(await go('type("action done");type("next");type("show me");return [show("overlay"),$("overlay-title").textContent,$("timer-list").children.length].join("|")'),'true|A gentle simmer|2');
 await sleep(2500);
 assert.match(await go('return $("alerts").textContent'),/spices timer finished.*Dry run/s);
 assert.equal(await go('type("back");return show("step-pane")&&$("step-title").textContent'), 'Reduce the tomato sauce');
 assert.equal(await go('type("open video");return Boolean(document.querySelector("iframe"))'),false);
 assert.equal(await go('click("#play-visual");return document.querySelector("iframe").src'),'https://www.youtube-nocookie.com/embed/m5Kn9WmOCrw?autoplay=1');
 assert.equal(await go('click("#visual-fallback");return $("overlay-title").textContent'),'A gentle simmer');
 assert.equal(await go('type("back");type("next");return $("next").disabled'),true);
 assert.match(await go('return $("reply").textContent'),/Crack one egg.*lid on.*Are all the eggs/s);
 assert.match(await go('type("yes");return $("reply").textContent'),/simulated countdown 12 seconds/);
 assert.match(await go('return $("timer-list").textContent'),/eggs/);
 await sleep(12800);
 assert.match(await go('return $("alerts").textContent'),/spices timer finished.*eggs timer finished/s);
 assert.equal(await go('type("both are firm");type("next");click("#finish");return show("done-pane")'),true);
 assert.match(await go('return $("usage-list").textContent'),/Open recipe video/);
 assert.equal(await go('click("#open-test-tools");return $("test-tools").open&&$("usage").open'),true);
 assert.match(await go('$("trace-search").value="sunflower";$("trace-search").dispatchEvent(new Event("input"));return $("trace-list").textContent'),/You: Can I use sunflower oil.*Stir:.*sunflower oil/s);
 await checkFit(320);
 assert.equal(errs.length,0,JSON.stringify(errs));
 console.log('Chrome checked 1240/390/320px, mocked spoken setup, cooking instruction with one lesson and an affirmative-triggered timer, a running timer across oil substitution and focus-based return, visible source cue, searchable trace, context and timers across help, egg gate and Done. No real microphone, playback or Gemini used.');
 }
}finally{ws?.close();app.kill();await sleep(300);await rm(tmp,{recursive:true,force:true}).catch(()=>{});}
