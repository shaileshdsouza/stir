import {recipeURL,videoId} from './shak.mjs';
export const ingredientVisuals=Object.freeze({
 pepper:{title:'Red bell pepper (capsicum / shimla mirch)',copy:'Look for a broad, blocky pepper with glossy skin and a green stem. It is hollow, with pale seeds inside. It is not the long, narrow hot chilli.',src:'/capsicum-photo.jpg',alt:'Whole red bell pepper with glossy red skin and a short green stem',credit:'Renée Comet / U.S. National Cancer Institute · Public domain',source:'https://commons.wikimedia.org/wiki/File:RedBellPepper.jpg'}
});
export function visualIntent(input){
 const s=String(input).toLowerCase().trim();
 const look=/\b(?:what does|what do|looks? like|how does|show|picture|photo|image|identify|recognize)\b|कैस[ाी] दिख|दिखा|ಹೇಗಿದೆ|ತೋರಿಸು/u;
 const pepper=/\b(?:capsicums?|(?:red |green )?bell peppers?|shimla mirch)\b|शिमला मिर्च|ದಪ್ಪ ಮೆಣಸಿನಕಾಯಿ/u;
 if(look.test(s)&&pepper.test(s))return {type:'ingredient-visual',id:'pepper'};
 if(/\bshow me how to\b/.test(s))return {type:'show'};
 if(/(?:show|play|open|see|watch).*(?:step clip|clip|this step|(?:video.*(?:step|eggs|onion|sauce)))/.test(s))return {type:'show'};
 return null;
}
// Only enter bounds after reviewing the exact source footage, including its ending.
export const verifiedClips=Object.freeze({});
export function clipFor(step){
 const c=verifiedClips[step];return c?.verified===true&&Number.isInteger(c.start)&&Number.isInteger(c.end)&&c.start>=0&&c.end>c.start?c:null;
}
export function embedFor(clip){
 return 'https://www.youtube-nocookie.com/embed/'+videoId+(clip?'?start='+clip.start+'&end='+clip.end:'');
}

// Locally bundled, credited recipe illustrations are independent of remote publisher media.
const examplePaths=Object.freeze({shak:'/dish-shakshuka.webp',guac:'/dish-guacamole.webp'});
export function examplePhotoURL(key){
 return Object.hasOwn(examplePaths,key)?examplePaths[key]:null;
}
