// Keep edits in the current page only. Do not send pasted drafts to the importer.
const $=id=>document.getElementById(id);
const fields=['title','yieldText','ing','steps'];
const lines=s=>s.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
const objects=s=>lines(s).map(text=>({text}));
const empty=()=>({title:'',yieldText:'',ing:'',steps:'',recipeBlock:''});
const numbered=/^(?:step\s*)?\d{1,2}[.)\-:]\s+/i;
const amount=/^(?:\d+(?:[ /.,]\d+)*|[⅛¼⅓⅜½⅝⅔¾⅞])(?:\s|[¼½¾]|(?:g|kg|oz|ml|lb|tsp|tbsp)\b)/i;

// Keep ambiguous lines intact for review. In particular, "2 tomatoes, chopped"
// is one ingredient and "1.5 tbsp" is a measurement, never a step number.
export function parseRecipeBlock(text){
 const result=empty(),before=[],ingredients=[],method=[];
 let section='before',blank=false,hasHeadings=false;
 for(let line of text.replace(/\r\n?/g,'\n').split('\n')){
  line=line.trim().replace(/^#{1,6}\s*/,'').replace(/^[-•*–▪]\s+/,'').replace(/^\*\*(.+?)\*\*:?$/,'$1').trim();
  if(!line){blank=true;continue}
  const yieldLine=/^(?:serves?|servings?|yield|makes|portions?)\s*[:–-]?\s*(\d.*)$/i.exec(line)||/^(\d+(?:\s*[-–]\s*\d+)?\s+(?:servings?|people|portions?))$/i.exec(line);
  if(yieldLine&&section==='before'&&!result.yieldText){
   result.yieldText=yieldLine[1];continue
  }
  const heading=/^(ingredients?(?:\s+list)?|what you(?:'|’)ll need|steps?|method|instructions?|directions?|preparation|how to make it)\s*(?::\s*(.*))?$/i.exec(line);
  if(heading){
   hasHeadings=true;
   section=/^(ing|what)/i.test(heading[1])?'ingredients':'steps';
   line=heading[2]||'';if(!line)continue
  }
  if(section==='before'){
   before.push({line,blank});blank=false;continue
  }
  (section==='steps'?method:ingredients).push(line);
 }
 if(before.length&&!amount.test(before[0].line)&&!numbered.test(before[0].line)){
  result.title=before.shift().line.replace(/^(?:title|recipe)\s*:\s*/i,'');
  const suffix=/\s+(?:[·|–—-]\s*|\()serves\s+(\d+)\)?$/i.exec(result.title);
  if(suffix&&!result.yieldText){result.title=result.title.slice(0,suffix.index);result.yieldText=suffix[1]}
 }
 // No section headings? Look for an explicit step number, then the first
 // paragraph break after ingredients. Otherwise present all lines for editing.
 let split=before.findIndex(x=>numbered.test(x.line));
 if(split<0&&!hasHeadings)split=before.findIndex((x,i)=>i>0&&x.blank);
 if(split<0&&!hasHeadings&&before.length===1&&!amount.test(before[0].line))split=0;
 const pending=before.map(x=>x.line);
 if(split>=0)method.unshift(...pending.splice(split));
 ingredients.unshift(...pending);
 result.ing=ingredients.map(x=>x.replace(numbered,'')).join('\n');
 result.steps=method.map(x=>x.replace(numbered,'')).join('\n');
 return result
}

export function createImporter({openPlan,create,sourceRecipe,modal,sheet,btn,esc,link,https,qa,log,setBusy=()=>{}}){
 let draft=empty(),urlDraft='',pending=null;
 function cancel(){
  if(!pending)return;
  const task=pending;pending=null;
  task.controller.abort();setBusy(false);
  task.form.removeAttribute('aria-busy');task.submit.disabled=false;
  task.error.textContent='Import cancelled. Your recipe link is still here.';
 }
 function bindHome(){
  cancel();
  const input=$('url');
  input.value=urlDraft;
  input.oninput=()=>{urlDraft=input.value;cancel();$('error').replaceChildren()};
  $('import').onsubmit=e=>{e.preventDefault();load(input.value.trim())}
 }
 function failed(error,url,message){
  log('IMPORT_FAILED');
  error.innerHTML=esc(message)+' '+link(url,'Original source ↗')+
   '<span class="row wrap">'+(https(url)?'<button type="button" id="retryImport">Try again</button>':'')+btn('paste','Paste recipe','flat gold')+btn('sample','Try Shakshuka','flat gold')+'</span>';
  const retry=$('retryImport');if(retry)retry.onclick=()=>load(url)
 }
 async function load(url,approved=null){
  const form=$('import'),error=$('error');
  if(!form||!error)return;
  cancel();
  const parsed=https(url);
  if(!parsed)return failed(error,url,'Enter an https:// recipe link or paste the written recipe.');
  const controller=new AbortController(),submit=form.querySelector('button');
  const task=pending={controller,form,error,submit};
  setBusy(true);form.setAttribute('aria-busy','true');submit.disabled=true;
  error.innerHTML='Reading '+esc(new URL(parsed).hostname)+'… <button type="button" id="cancelImport">Cancel</button>';
  $('cancelImport').onclick=()=>{cancel();$('url')?.focus()};
  const timeout=setTimeout(()=>controller.abort(),14000);
  const video=/^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)$/i.test(new URL(parsed).hostname);
  let issue=video?'We couldn’t verify a written recipe for this video. Paste the ingredients and steps from its description.':'We couldn’t verify the steps. Paste the written recipe or try another link.';
  try{
   const res=await fetch('/api/import',{method:'POST',headers:{...qa.headers(),'Content-Type':'application/json'},body:JSON.stringify({url:parsed}),signal:controller.signal});
   if(task!==pending||!form.isConnected)return;
   const data=await res.json(),r=data?.recipe;
   if(!res.ok){
    if(!video&&/support/i.test(data?.error||''))issue='This site is not supported yet. Paste the recipe to review the ingredients and steps.';
    throw Error()
   }
   if(video&&data.kind!=='recipe')issue=data.description?'The description didn’t provide verified cooking steps. Paste and review the written instructions.':'No verified written steps came back with this video. Paste a recipe or try the publisher’s link.';
   if(task!==pending||!form.isConnected)return;
   if(data.kind!=='recipe'||!Array.isArray(r?.steps)||!r.steps.length||
      !r.steps.every(x=>typeof x?.text==='string'&&x.text.trim())||
      !Array.isArray(r.ingredients||[])||!(r.ingredients||[]).every(x=>typeof x?.text==='string'&&x.text.trim()))throw Error();
   const next=create(sourceRecipe({...r,sourceUrl:https(r.sourceUrl)||parsed}));
   pending=null;setBusy(false);
   error.textContent='';
   if(openPlan(next,approved)!==false&&urlDraft.trim()===url)urlDraft='';
  }catch{
   if(task===pending&&form.isConnected)failed(error,url,controller.signal.aborted?'Import timed out. Your link is still here.':issue);
  }finally{
   clearTimeout(timeout);
   if(task===pending){pending=null;setBusy(false)}
   if(!pending||pending.form!==form){form.removeAttribute('aria-busy');submit.disabled=false}
  }
 }
 function paste(){
  cancel();
  modal(`<h2>Bring a recipe</h2>
   <label for="recipeBlock">Paste a whole recipe</label>
   <textarea id="recipeBlock" rows="4" placeholder="Dish name, servings, ingredients and steps"></textarea>
   <p class="fine">Headings and separate lines work best. Check the fields below or fill them in yourself.</p>
   <button id="fillRecipe" type="button" hidden>Fill from pasted text</button>
   <div id="msg" role="status" class="fine"></div>
   <form id="manual">
    <label for="title">Dish name</label><input id="title" required>
    <label for="yieldText">Original servings or yield <small>· optional</small></label>
    <input id="yieldText" placeholder="e.g. 4 servings">
    <label for="ing">Ingredients · one per line</label><textarea id="ing" rows="4"></textarea>
    <label for="steps">Steps · one per line</label><textarea id="steps" rows="5" required></textarea>
    <button class="primary wide">Review recipe</button>
   </form>`);
  const form=$('manual'),fill=$('fillRecipe'),block=$('recipeBlock'),msg=$('msg');
  let edited=fields.some(id=>draft[id]);
  fill.hidden=!draft.recipeBlock.trim();
  const sync=()=>{for(const id of [...fields,'recipeBlock'])draft[id]=$(id).value};
  for(const id of [...fields,'recipeBlock'])$(id).value=draft[id];
  const parse=()=>{
   const review=parseRecipeBlock(block.value);
   for(const id of fields)$(id).value=review[id];
   sync();edited=false;fill.hidden=true;
   msg.textContent=review.steps?'Check each amount and step before you continue.':'Check the ingredients and add the steps below.';
  };
  form.oninput=()=>{sync();edited=true;msg.textContent='';fill.hidden=!draft.recipeBlock.trim()};
  block.oninput=()=>{
   sync();
   if(!edited&&block.value.trim())parse();
   else fill.hidden=!block.value.trim()
  };
  fill.onclick=()=>{
   if(edited&&!confirm('Replace the fields below with your pasted recipe?'))return;
   parse();$('title').focus()
  };
  form.onsubmit=e=>{
   e.preventDefault();sync();
   if(!draft.title.trim())return issue('title','Give your dish a name.');
   if(draft.title.trim().length>150)return issue('title','Shorten the dish name to 150 characters.');
   if(draft.yieldText.trim().length>70)return issue('yieldText','Use up to 70 characters for the yield.');
   const ingredients=objects(draft.ing),steps=objects(draft.steps);
   if(ingredients.length>72)return issue('ing','Include up to 72 ingredients.');
   if(!steps.length||steps.length>48)return issue('steps','Include 1 to 48 cooking steps.');
   const next=create(sourceRecipe({title:draft.title.trim(),recipeYield:draft.yieldText.trim(),ingredients,steps}));
   if(openPlan(next)===false)return;
   draft=empty();sheet.close()
  };
  function issue(id,text){msg.textContent=text;$(id).focus();$(id).setCustomValidity(text);$(id).reportValidity();$(id).setCustomValidity('')}
 }
 return {load,paste,bindHome,cancel}
}
