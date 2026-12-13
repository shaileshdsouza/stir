// Embedded in the Worker. All state changes run inside storage.transactionSync.
// Keep counters bounded and short-lived without retaining any recipe or audio.
export function reserveVoice(kv,x) {
 const {now,id,browser,network,cook,short,renew,modern}=x;
 const lane=short?'question':'mic';
 const all=(kv.get('active')||[]).filter(v=>v.expires>now);
 const pool=all.filter(v=>(v.lane||'mic')===lane);
 const parent=modern&&!short&&renew&&pool.find(v=>v.id===renew&&v.browser===browser&&v.cook===cook&&!v.pending);
 const slots=new Set(pool.map(v=>v.group||v.id));
 const wait=until=>Math.max(1,Math.ceil((until-now)/1000));
 if(parent){
  const other=pool.find(v=>v.group===parent.group&&v.id!==renew);
  if(other)return {kind:'hosted-busy',retryAfter:wait(other.expires)};
 }else if(slots.size>=2){
  const nearest=Math.min(...Array.from(slots,g=>Math.max(...pool.filter(v=>(v.group||v.id)===g).map(v=>v.expires))));
  return {kind:'hosted-busy',retryAfter:wait(nearest)};
 }
 const day=Math.floor(now/86400000);
 const spent=kv.get('voice-budget-25')||{};
 const count=spent.day===day?spent.count:0;
 // Includes rejected provider attempts. Releases and heartbeats do not issue credentials.
 if(count>=360)return {kind:'pilot-budget',retryAfter:wait((day+1)*86400000)};
 const window=(spent.recent||[]).filter(v=>v.at>now-60000);
 for(const [field,key,cap] of [['browser',browser,15],['network',network,45]]){
  const hits=window.filter(v=>v[field]===key);
  if(hits.length>=cap)return {kind:'pilot-burst',retryAfter:wait(hits[0].at+60000)};
 }
 kv.put('voice-budget-25',{day,count:count+1,recent:[...window,{at:now,browser,network}]});
 const deadline=now+(short?70000:190000);
 const expires=modern&&!short?now+55000:deadline;
 kv.put('active',[...all,{id,group:parent?.group||id,browser,cook:cook||'',lane,pending:true,keys:[],expires,deadline}]);
 return null
}
export function updateVoice(kv,{id,cook,browser,op},now){
 const active=(kv.get('active')||[]).filter(v=>v.expires>now);
 const row=active.find(v=>v.id===id&&v.browser===browser&&v.cook===cook);
 if(!row)return false;
 if(op==='release')kv.put('active',active.filter(v=>v.id!==id));
 else if(op==='pulse'&&!row.pending&&row.lane==='mic'){
  row.expires=Math.min(row.deadline,now+55000);
  kv.put('active',active)
 }else return false;
 return true
}
