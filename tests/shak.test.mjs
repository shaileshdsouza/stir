import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,apply,parse,steps,ingredients,cues,setupPrompt} from '../app/shak.mjs';
const run=(s,t,now=1000)=>apply(s,typeof t==='string'?parse(t,s):t,now);
function next(s,...cmds){for(const cmd of cmds)s=run(s,cmd).state;return s;}
function cooking(mode=false,appliance='induction'){return next(initial(),'use the video','all ingredients ready',appliance,'beginner',...(mode?['dry run']:[]),'start prep','prep is done');}
test('setup requires confirmed checklist, stovetop and an explicit pre-heat confirmation',()=>{
 let s=next(initial(),'use the video','start prep');assert.equal(s.stage,'check');
 s=next(s,'all ingredients ready','air fryer','start prep');assert.equal(s.stage,'check');
 s=next(s,'gas','beginner','start prep','next');assert.equal(s.stage,'prep');assert.equal(s.step,0);
 const heat=run(s,'prep is done');assert.match(heat.reply,/medium flame/);assert.equal(heat.state.stage,'cook');
 assert.equal(ingredients.find(x=>x[0]==='paprika')[2],'1 tbsp');
});
test('same reviewed timer is 12 min by default and 12 sec in explicit dry run; deadlines cannot change',()=>{
 const real=run(cooking(),'action done'), dry=run(cooking(true),'action done');
 assert.equal(real.state.timers.vegetables.end,721000);assert.equal(dry.state.timers.vegetables.end,13000);
 assert.match(dry.reply,/estimate 12 minutes; simulated countdown 12 seconds/);
 const denied=run(dry.state,'real cooking');
 assert.equal(denied.state.timers.vegetables.end,13000);assert.equal(denied.state.dry,true);
 assert.equal(run(cooking(),'start eggs timer').state.timers.eggs,undefined);
});
test('independent timers, cross-step context and queued expiry survive technique and video overlays',()=>{
 let s=cooking(true);
 s=next(s,'action done','next','action done','next','action done','show me');
 assert.equal(s.overlay,cues.sauce?.reviewed?'video':'card');
 assert.deepEqual(Object.keys(s.timers),['vegetables','spices','sauce']);
 const first=run(s,{type:'tick'},17000).state;
 assert.equal(first.overlay,s.overlay);assert.equal(first.step,3);
 assert.deepEqual(first.alerts.map(x=>x.id),['spices','vegetables']);
 assert.match(first.alerts[0].check,/spice/);assert.ok(first.alerts.every(x=>x.dry));
 s=next(first,'back','acknowledge check','open video','back');
 assert.equal(s.overlay,null);assert.equal(s.step,3);assert.ok(s.timers.sauce);
 assert.equal(s.alerts[0].id,'vegetables');
});
test('a tip is skippable and suppressed by a soon-due timer or unacknowledged alert',()=>{
 const s=cooking(true);
 const active=run(s,'action done').state;
 assert.equal(run(active,{type:'due-tip'}).state.tip,'unseen');
 const expired=run(active,{type:'tick'},13000).state;
 assert.equal(run(expired,{type:'due-tip'},15000).state.tip,'unseen');
 const quiet=next(expired,'acknowledge check','next','next');
 const shown=run(quiet,{type:'due-tip'},16000).state;
 assert.equal(shown.tip,'offered');assert.equal(next(shown,'skip tip').tip,'dismissed');
});
test('no egg timer can auto-confirm food safety or finish the recipe',()=>{
 let s=next(cooking(true),'next','next','next','action done');
 s=run(s,{type:'tick'},30000).state;
 assert.equal(s.step,4);assert.equal(s.eggConfirmed,false);
 assert.equal(next(s,'next','done').stage,'cook');
 const confirmed=run(s,'both are firm');assert.match(confirmed.reply,/simulated/);
 assert.equal(next(confirmed.state,'next','done').stage,'done');
});
test('vetted swaps and visual inputs do not silently confirm inventory',()=>{
 let s=next(initial(),'use the video');
 assert.match(run(s,'substitute for capsicum').reply,/Yellow, orange or green/);
 assert.deepEqual(run(s,'substitute for capsicum').state.checks,{});
 s=next(s,'i have capsicum');assert.equal(s.checks.pepper,true);
});

test('conversational setup asks one missing confirmation at a time',()=>{
 let s=next(initial(),'use the video');
 assert.equal(setupPrompt(s).id,'appliance');
 s=next(s,'yes');assert.equal(s.appliance,'');
 s=next(s,"I’m using induction".replace('’',"'"));
 assert.equal(setupPrompt(s).id,'detail');
 s=next(s,'step by step');assert.equal(setupPrompt(s).id,'groceries');
 s=next(s,'yes');assert.equal(setupPrompt(s).id,'pan');assert.equal(s.checks.pan,undefined);
 s=next(s,'not sure');assert.equal(setupPrompt(s).id,'pan');
 s=next(s,'yes');assert.equal(setupPrompt(s).id,'lid');assert.equal(s.checks.lid,undefined);
 s=next(s,'yes','dry run');assert.equal(setupPrompt(s).id,'ready');assert.equal(s.dry,true);
 assert.equal(next(s,'start prep').stage,'prep');
});
