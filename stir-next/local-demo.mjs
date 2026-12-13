// Serve only runtime files. The hosted Worker handles real microphone and network requests.
import { readFile } from 'node:fs/promises';
const root=new URL('./',import.meta.url);
const text=name=>readFile(new URL(name,root),'utf8');
const modules=new Set(('guide bring cook-navigation countdown diagnostics explore handoff import-ui ingredient-match ingredient-photos '+
 'intent live pan pantry-view pantry phrases plan prep quantity21 step-video timer-audio timers clip-inspection').split(' ').map(x=>x+'.mjs'));
const images=new Set(['kitchen.webp','guac.webp','ingredients/pantry.webp','ingredients/guide-food-32.webp',
 ...['canned-tomatoes','cilantro','egg','garlic','olive-oil','onion','parsley'].map(x=>'ingredients/'+x+'-food.webp')]);
const prefix='/stir/';
const replaceAssets=s=>s.replaceAll('href="/teach"','href="/stir/teach"').replaceAll('/ingredients/',prefix+'ingredients/').replaceAll('url(/kitchen.webp)','url(/stir/kitchen.webp)').replaceAll('url(/guac.webp)','url(/stir/guac.webp)');
async function makePreview(source){
 const rules=JSON.parse(await text('preview-rules.json'));
 const demo=await text('preview-demo.js');
 for(const [key,value] of rules){
  if(!source.includes(key))throw new Error('Preview and client need updating together');
  source=source.replaceAll(key,()=>value.replace('{{voiceDemo}}',()=>demo));
 }
 return "window.fetch=async u=>new Response(null,{status:u==='/api/diagnostics'?204:503});navigator.sendBeacon=()=>false;\n"+source;
}
export async function demoAsset(path){
 if(path==='/stir/teach'||path==='/stir/teach/')return ['text/html',await text('teach/Stir-DOSA-03.html')];
 if(path==='/stir'||path===prefix){
  const html=(await text('guide.html')).replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>/g,'')
    .replaceAll('="/guide.', '="/stir/guide.')
    .replace(/<p class="disclosure">[^<]*<\/p>/,'<p class="disclosure">Offline preview · Tap Talk to Stir for a voice demo. Your microphone stays off.</p>');
  return ['text/html',html];
 }
 const name=path.slice(prefix.length);
 if(images.has(name))return ['image/webp',await readFile(new URL(name,root))];
 if(name==='guide.css')return ['text/css',replaceAssets(await text(name))];
 if(!modules.has(name))return null;
 const code=await text(name);
 return ['text/javascript',replaceAssets(name==='guide.mjs'?await makePreview(code):code)];
}
