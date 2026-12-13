import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {guide} from './provider.mjs';
export async function localServer(key='',fetcher=fetch){
 const sample=await readFile(new URL('./Stir-DOSA-03.html',import.meta.url),'utf8');
 const html=key?sample.replace('data-provider="sample"','data-provider="gemini"').replace("connect-src 'none'","connect-src 'self'"):sample;
 return createServer(async(req,res)=>{
  const host='127.0.0.1:'+req.socket.localPort;
  const send=(status,body='',type='text/plain')=>{
   res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), camera=(), geolocation=()','X-Content-Type-Options':'nosniff'});res.end(body)
  };
  if(req.headers.host!==host)return send(403);
  if(req.method==='GET'&&req.url==='/')return send(200,html,'text/html');
  if(req.url==='/favicon.ico')return send(204);
  if(!key||req.method!=='POST'||req.url!=='/api/guide')return send(404);
  if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403);
  try{
   let body='';req.setEncoding('utf8');
   for await(const piece of req){body+=piece;if(body.length>4000000)return send(413)}
   const result=await guide(JSON.parse(body),key,fetcher);send(200,JSON.stringify(result),'application/json')
  }catch{send(503)}
 });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const enabled=process.argv.includes('--gemini');
 const key=enabled?process.env.GEMINI_FREE_API_KEY?.trim():'';
 delete process.env.GEMINI_FREE_API_KEY;
 if(enabled&&!key)console.warn('Gemini key unavailable. Using labelled samples.');
 const port=key?4794:4793;
 const url='http://127.0.0.1:'+port+'/';
 const server=await localServer(key);
 server.on('error',()=>{console.error('Could not open '+url+' Close another Stir DOSA-03 instance and try again.');process.exitCode=1});
 server.listen(port,'127.0.0.1',()=>{
  console.log('Stir DOSA-03 · '+(key?'Gemini enabled':'Offline examples')+' · '+url);
  if(process.argv.includes('--open')&&process.platform==='darwin')spawn('open',[url],{stdio:'ignore'}).on('error',()=>console.log('Open '+url));
 });
}
