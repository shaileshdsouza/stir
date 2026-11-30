export function safeRecipeURL(raw){
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1200||!/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/i.test(u.hostname)||/^\d+(?:\.\d+)+$/.test(u.hostname)||/\.(?:local|localhost|internal|lan|test|invalid|example|onion)$/i.test(u.hostname))throw Error('Use a public HTTPS recipe or video link.');
 u.hash='';return u;
}
export const youtubeId=u=>{
 const id=u.hostname==='youtu.be'?u.pathname.split('/')[1]:['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)?(u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1]):null;
 return id??null;
};
export function recipeCandidates(description){
 const links=[];
 for(const line of String(description??'').slice(0,18000).split(/\r?\n/)){
  // Follow only links explicitly published as the recipe, not store, channel or social links.
  if(!/\b(?:recipe|ingredients and instructions)\b/i.test(line)||/\b(?:subscribe|more recipes|other recipes|cookbook|buy|shop)\b/i.test(line))continue;
  for(const match of line.matchAll(/https:\/\/[^\s<>"'”]+/g)){
   try{
    const u=safeRecipeURL(match[0].replace(/[),.;!?]+$/,''));
    if(u.pathname==='/'||youtubeId(u)||/(?:^|\.)(?:amazon\.[a-z.]+|amzn\.to|amzlink\.to|facebook\.com|instagram\.com|tiktok\.com|pinterest\.com|youtu\.be|youtube\.com)$/i.test(u.hostname))continue;
    if(!links.includes(u.href))links.push(u.href);
   }catch{}
   if(links.length===3)return links;
  }
 }
 return links;
}
export function parseRecipeDescription(description,sourceUrl,title){
 const text=String(description??'').slice(0,18000), lines=text.split(/\r?\n/);
 let mode=null,ordered=1;const ingredients=[],steps=[];
 for(const l of lines){
  const line=l.trim();if(!line)continue;
  if(/^ingredients:?$/i.test(line)){if(mode||ingredients.length)return null;mode='ingredients';continue;}
  if(/^(?:directions|instructions|method|steps):?$/i.test(line)){if(mode!=='ingredients')return null;mode='steps';continue;}
  if(mode==='ingredients'){
   const item=line.replace(/^[-*•]\s*/,'');
   if(!/^(?:[0-9¼½¾⅓⅔⅛]|salt to taste|pepper to taste)\s*[^\n]*[a-z\p{L}]/iu.test(item)||/^https?:/i.test(item)||item.length>220||ingredients.length>=24)return null;
   ingredients.push({text:item});
  }else if(mode==='steps'){
   const m=line.match(/^(?:step +)?(\d+)[.):]\s*(\S.{7,400})$/i);
   if(!m){if(steps.length>=2)break;return null;}
   if(Number(m[1])!==ordered++||steps.length>=24||m[2].includes('http'))return null;
   steps.push({title:'Step '+m[1],text:m[2],seconds:null});
  }
 }
 if(ingredients.length<2||steps.length<2)return null;
 return {sourceKind:'publisher-video-description',sourceUrl,title,ingredients,steps,media:[]};
}
export const mediaForVideo=video=>({kind:'video',url:video.sourceUrl,title:video.title,chapters:video.chapters,evidence:'Publisher video-description chapters; footage not independently reviewed'});
export function bindVideoRecipe(recipe,video){
 if(!recipe||!video||!Array.isArray(recipe.media))return null;
 const match=recipe.media.find(m=>m.kind==='video'&&youtubeId(new URL(m.url))===video.videoId);
 if(!match)return null;
 return {...recipe,videoEntry:video.sourceUrl,media:[{...match,...mediaForVideo(video),chapters:match.chapters?.length?match.chapters:video.chapters},...recipe.media.filter(x=>x!==match)]};
}
function outerObject(html,key){
 const marker=key+' = ',i=html.indexOf(marker);if(i<0)return null;
 const text=html.slice(i+marker.length);let depth=0,string=false,escape=false;
 for(let j=0;j<text.length;j++){
  const ch=text[j];
  if(string){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')string=false;continue;}
  if(ch==='"')string=true;
  else if(ch==='{')depth++;
  else if(ch==='}'&&--depth===0){try{return JSON.parse(text.slice(0,j+1));}catch{return null;}}
 }
 return null;
}
export function parsePublicVideo(html,id,{details=false}={}){
 const d=outerObject(html,'ytInitialPlayerResponse')?.videoDetails;
 if(!d||d.videoId!==id||typeof d.title!=='string')return null;
 const description=typeof d.shortDescription==='string'?d.shortDescription.slice(0,18000):'';
 const duration=Number(d.lengthSeconds)||null;const chapters=[];
 for(const line of description.split(/\r?\n/)){
  const m=line.match(/^\s*[-•]?\s*((?:\d{1,2}:)?\d{1,3}:[0-5]\d)\s*(?:[-–—|]\s*)?(.+?)\s*$/);
  if(!m)continue;
  const start=m[1].split(':').reduce((a,n)=>a*60+Number(n),0);
  if((chapters.at(-1)?.startSeconds??-1)>=start||duration&&start>=duration)continue;
  chapters.push({title:m[2].slice(0,120),startSeconds:start});if(chapters.length===30)break;
 }
 // Publisher chapters indicate positions, not independently reviewed footage or extracted steps.
 const usable=chapters.length>=3&&chapters[0].startSeconds===0?chapters.map((c,i)=>({...c,endSeconds:chapters[i+1]?.startSeconds??duration})): [];
 return {kind:'video-preview',title:d.title.slice(0,150),videoId:id,sourceUrl:'https://www.youtube.com/watch?v='+id,durationSeconds:duration,chapters:usable,...(details?{description}: {})};
}
