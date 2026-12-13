import assert from 'node:assert/strict';
import {create,line,step} from './plan.mjs';
import {missing} from './intent.mjs';
import {createExplorer} from './explore.mjs';
let s=create(),html='',pending,commits=0;
const sheet={open:false,close(){this.open=false},querySelector(){return {dataset:{explore:html.match(/data-explore="([^"]+)"/)?.[1]}}}};
const e=createExplorer({
 modal(t){sheet.open=true;html=t},btn:(a,t)=>a+' '+t,esc:v=>v,
 requestStructured(prompt,ctx,name,receive,fail){assert.equal(name,'offer_substitutes');pending={id:ctx.proposal.id,receive,fail}},
 render(){commits++},reply(){},sheet,current:()=>s
});
const extra=id=>({proposalId:id,alternatives:[{name:'rice bran oil',amount:'1 tbsp',note:'Mild flavour.'}]});
const old=missing(s,1,[{name:'shallot',amount:'1 medium'}]);
const base=JSON.stringify(s);
e.open(0);assert.match(html,/canola oil/);
assert.equal(JSON.stringify(s),base);
e.search();assert(!e.receive(extra('unrelated')));assert.equal(JSON.stringify(s),base);
sheet.close();e.close();assert(!pending.receive(extra(pending.id)));
e.open(0);e.search();pending.fail();assert.match(html,/Try again/);assert.equal(JSON.stringify(s),base);
e.search();assert(pending.receive(extra(pending.id)));assert.match(html,/rice bran oil/);
assert.equal(JSON.stringify(s),base);assert(e.apply(2));assert.equal(commits,1);
assert.equal(s.proposal.id,old.id);assert.equal(line(s,0),'1 tbsp rice bran oil');
assert.match(step({...s,index:1}).text,/rice bran oil/);
assert(!e.apply(2));assert.equal(commits,1);
e.open(0);s.n=4;assert(!e.apply(0));assert.equal(commits,1);
e.close();
console.log('PASS · read-only browsing, scoped Gemini choices, dismissed requests, manual recovery, explicit apply and protection against stale actions');
