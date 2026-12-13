import {transform32} from './worker-transform.mjs';
// Rebuild the preview Worker offline from the matching Build 28 module.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [file,out]=process.argv.slice(2);
if(!file||!out)throw Error('Usage: node worker-update.mjs input-worker.js new-worker.js');
const main=readFileSync(file,'utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const manifest=JSON.parse(readFileSync(new URL('./build.json',import.meta.url),'utf8'));
if(sha(main)!==manifest.workerBaselineSHA256)throw Error('Expected the exact raw Build 28 module.');
const key='const delta=', end=';\nfunction deltaResponse';
const start=main.indexOf(key),stop=main.lastIndexOf(end);
if(start<0||stop<=start)throw Error('Unexpected Worker layout');
const delta=JSON.parse(main.slice(start+key.length,stop));
for(const {name,beforeSHA256,afterSHA256} of manifest.files){
 const src=readFileSync(new URL('./'+name,import.meta.url),'utf8');
 if(sha(delta[name]??'')!==beforeSHA256||sha(src)!==afterSHA256)throw Error('Content mismatch for '+name);
 delta[name]=src;
}
const art=readFileSync(new URL('./ingredients/guide-food-32.webp',import.meta.url));
if(sha(art)!==manifest.artSHA256)throw Error('Ingredient image mismatch');
delta['ingredients/guide-food-32.webp']=art.toString('base64');
let head=main.slice(0,start);
head=transform32(head);
const updated=head+key+JSON.stringify(delta)+main.slice(stop);
if(manifest.workerSHA256&&sha(updated)!==manifest.workerSHA256)throw Error('Result differs from Build 32. Check the source version.');
writeFileSync(out,updated,{flag:'wx'});
console.log('Wrote Build 32 to',out,'SHA-256',sha(updated));
