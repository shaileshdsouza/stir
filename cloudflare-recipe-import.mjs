// The public Worker only fetches reviewed publisher domains, never arbitrary user hosts.
import {classifyRecipeSource,parseRecipeHtml} from './app/import-model.mjs';
import {parsePublicVideo,recipeCandidates,bindVideoRecipe,parseRecipeDescription,mediaForVideo} from './recipe-source-model.mjs';

const publishers=new Map([
 ['natashaskitchen.com',/natasha(?:’|')?s kitchen/i],
 ['recipetineats.com',/recipe\s*tin\s*eats/i],
 ['sallysbakingaddiction.com',/sally(?:’|')?s baking(?: addiction| recipes)?/i],
 ['loveandlemons.com',/love (?:and|&) lemons/i],
 ['budgetbytes.com',/budget bytes/i],
]);
const maxRead=2_000_000;
const publisherName=host=>host.toLowerCase().replace(/^www\./,'');
function publisherUrl(raw){
 let url;try{url=new URL(raw);}catch{return null;}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!publishers.has(publisherName(url.hostname))||!/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\/?$/i.test(url.pathname)||url.pathname.length>200)return null;
 if(/(?:^|\/)(?:wp-admin|wp-json|wp-login|feed|comments|xmlrpc)(?:\/|$)/i.test(url.pathname))return null;
 url.search='';url.hash='';return url;
}
const youtubeWatch=url=>url.protocol==='https:'&&url.hostname==='www.youtube.com'&&url.pathname==='/watch'&&/^[a-zA-Z0-9_-]{11}$/.test(url.searchParams.get('v')??'')&&!url.username&&!url.password&&!url.port;
const previewFor=(sourceUrl,videoId,title='Source video')=>({kind:'video-preview',title,sourceUrl,videoId,chapters:[]});

async function read(response,max=maxRead){
 if(!response.body||Number(response.headers.get('content-length')||0)>max){await response.body?.cancel();throw Error('The recipe page is too large.');}
 const decoder=new TextDecoder(),reader=response.body.getReader();let total=0,result='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)throw Error('The recipe page is too large.');result+=decoder.decode(value,{stream:true});}
  return result+decoder.decode();
 }catch(error){try{await reader.cancel();}catch{}throw error;}
}
function loader(fetcher){
 const deadline=AbortSignal.timeout(11000);let left=7;
 return async function get(start,kind,allowed){
  let url=new URL(start);
  for(let hop=0;hop<2;hop++){
   if(!allowed(url)||left--<=0||deadline.aborted)throw Error('Stir could not read a supported recipe at that link.');
   const response=await fetcher(url.href,{method:'GET',redirect:'manual',signal:AbortSignal.any([deadline,AbortSignal.timeout(url.hostname==='www.youtube.com'?3000:4500)]),headers:{'Accept':kind==='json'?'application/json':'text/html,application/xhtml+xml','Accept-Language':'en-US,en;q=0.8'}});
   if([301,302,303,307,308].includes(response.status)){
    await response.body?.cancel();
    const target=response.headers.get('location');if(!target)break;
    url=new URL(target,url);continue;
   }
   if(!response.ok||!(kind==='json'?/^application\/json\b/i:/^(?:text\/html|application\/xhtml\+xml)\b/i).test(response.headers.get('content-type')??'')){
    await response.body?.cancel();break;
   }
   return {url,body:await read(response,kind==='json'?24000:maxRead)};
  }
  throw Error('The source didn’t return a readable recipe page.');
 };
}
function searchUrls(html,host,terms){
 const found=[];
 for(const match of html.matchAll(/\bhref\s*=\s*["']([^"'<>\s]{1,400})["']/gi)){
  let candidate;try{candidate=publisherUrl(new URL(match[1],`https://${host}/`));}catch{}
  if(!candidate||publisherName(candidate.hostname)!==host)continue;
  const slug=candidate.pathname.toLowerCase().split('/').filter(Boolean).at(-1)??'';
  const overlap=terms.filter(t=>slug.split('-').includes(t)).length;
  if(overlap<Math.min(2,terms.length)||found.some(x=>x.url.href===candidate.href))continue;
  found.push({url:candidate,overlap});
  if(found.length>=24)break;
 }
 return found.sort((a,b)=>b.overlap-a.overlap).slice(0,3).map(x=>x.url);
}
// Some publishers include their main video in Open Graph instead of Recipe.video.
function matchPublisherVideo(recipe,video,html){
 const linked=bindVideoRecipe(recipe,video);
 if(linked||!recipe||recipe.media.some(item=>item.kind==='video'))return linked;
 const head=html.slice(0,120000).split(/<\/head\s*>/i)[0];
 const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)].map(x=>[x[1].toLowerCase(),x[3]]));
 const videos=new Set();
 for(const tag of head.matchAll(/<meta\b[^<>]{0,1200}>/gi)){
  const item=attrs(tag[0]);
  if(!/^og:video(?::(?:url|secure_url))?$/i.test(item.property??''))continue;
  const value=classifyRecipeSource(item.content?.replace(/&amp;/g,'&'));
  if(value?.kind==='youtube-video')videos.add(value.url);
 }
 if(videos.size!==1||!videos.has(video.sourceUrl))return null;
 return {...recipe,videoEntry:video.sourceUrl,media:[mediaForVideo(video),...recipe.media]};
}
function titleTerms(title){
 return (title.toLowerCase().match(/[a-z0-9]+/g)??[]).filter(t=>t.length>2&&!/^(?:the|and|with|recipe|best|easy|how|make|this|you|your|for|homemade|simple)$/.test(t)).slice(0,7);
}
export async function importHostedSource(raw,fetcher=fetch){
 const source=classifyRecipeSource(raw);
 if(!source)throw Error('Paste a public HTTPS recipe or YouTube video link.');
 const get=loader(fetcher);
 const tryRecipe=async (url,domain)=>{
  const fetched=await get(url,'html',value=>Boolean(publisherUrl(value))&&publisherName(value.hostname)===domain&&!value.search);
  return {recipe:parseRecipeHtml(fetched.body,fetched.url.href),html:fetched.body};
 };
 if(source.kind==='recipe-page'){
  const url=publisherUrl(source.url);
  if(!url)throw Error('This recipe site isn’t supported yet. Try a recipe from Natasha’s Kitchen, RecipeTin Eats, Sally’s Baking, Love & Lemons, or Budget Bytes.');
  const {recipe}=await tryRecipe(url,publisherName(url.hostname));
  if(!recipe)throw Error('Stir couldn’t find a structured recipe on that page. Try the publisher’s written recipe.');
  return {kind:'recipe',recipe};
 }
 const id=new URL(source.url).searchParams.get('v');
 let full;try{full=parsePublicVideo((await get(source.url,'html',youtubeWatch)).body,id,{details:true});}catch{}
 let video=previewFor(source.url,id);
 if(full){
  const {description,...info}=full;video=info;
  for(const url of recipeCandidates(description).map(publisherUrl).filter(Boolean).slice(0,2)){
   try{const got=await tryRecipe(url,publisherName(url.hostname));const recipe=matchPublisherVideo(got.recipe,video,got.html);if(recipe)return {kind:'recipe',recipe};}catch{}
  }
  const authored=parseRecipeDescription(description,video.sourceUrl,video.title);
  if(authored)return {kind:'recipe',recipe:{...authored,videoEntry:video.sourceUrl,media:[mediaForVideo(video)]}};
 }
 // If the public player page withholds its description, use official oEmbed metadata
 // to find the creator's written recipe. Never accept a title match without the exact video ID.
 try{
  const oembed=new URL('https://www.youtube.com/oembed');
  oembed.searchParams.set('url',source.url);oembed.searchParams.set('format','json');
  const metadata=JSON.parse((await get(oembed,'json',u=>u.href===oembed.href)).body);
  if(typeof metadata.title!=='string'||typeof metadata.author_name!=='string')return video;
  if(!full)video=previewFor(source.url,id,metadata.title.slice(0,150));
  const host=[...publishers].find(([,matcher])=>matcher.test(metadata.author_name))?.[0];
  const title=metadata.title.slice(0,180);
  const terms=titleTerms(title);
  if(!host||!terms.length)return video;
  const slug=(title.split(/\s+[-–—|]\s+/)[0].replace(/\s+recipe$/i,'').toLowerCase().replace(/[’']/g,'').match(/[a-z0-9]+/g)??[]).join('-');
  if(slug.length>3&&slug.length<=100){
   const guessed=publisherUrl('https://'+host+'/'+slug+'/');
   try{const got=await tryRecipe(guessed,host);const recipe=matchPublisherVideo(got.recipe,video,got.html);if(recipe)return {kind:'recipe',recipe};}catch{}
  }
  const search=new URL('https://'+host+'/');search.searchParams.set('s',terms.slice(0,4).join(' '));
  const query=search.search;
  const result=await get(search,'html',u=>u.protocol==='https:'&&['www.'+host,host].includes(u.hostname)&&u.pathname==='/'&&u.search===query&&!u.username&&!u.password&&!u.port);
  for(const url of searchUrls(result.body,host,terms)){
   try{const got=await tryRecipe(url,host);const recipe=matchPublisherVideo(got.recipe,video,got.html);if(recipe)return {kind:'recipe',recipe};}catch{}
  }
 }catch{}
 return video;
}
