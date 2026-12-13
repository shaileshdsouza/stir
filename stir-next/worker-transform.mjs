// Build 32, personal preview only. Preserve older client version gates.
export function transform32(head){
 function patch(a,b){
  if(head.split(a).length!==2)throw Error('Unexpected worker version near '+a.slice(0,60));
  head=head.replace(a,()=>b)
 }
 for(const n of [21,22,25,26]){
  const old=Array.from({length:29-n},(_,i)=>String(i+n));
  patch(JSON.stringify(old)+'.includes(request.headers.get("X-Stir-Client"))',JSON.stringify([...old,'32'])+'.includes(request.headers.get("X-Stir-Client"))')
 }
 patch('b.clientBuild===28 ? "laptop-live-28"','b.clientBuild===32 ? "laptop-live-32" : b.clientBuild===28 ? "laptop-live-28"');
 patch('h.set("X-Stir-Build", "laptop-live-28")','h.set("X-Stir-Build", "laptop-live-32")');
 patch("ingredients/pantry.webp stir-next.webmanifest","ingredients/pantry.webp ingredients/guide-food-32.webp stir-next.webmanifest");
 return head
}
