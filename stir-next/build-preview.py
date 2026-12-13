from pathlib import Path
import base64,re,subprocess,sys,os
def uri(name):
 return 'data:image/webp;base64,'+base64.b64encode(Path(name).read_bytes()).decode()
css=Path("guide.css").read_text()
for name in ['ingredients/pantry.webp','guac.webp','kitchen.webp']:
 css=css.replace('url(/'+name+')','url('+uri(name)+')')
t=Path('guide.mjs').read_text()
import json
for key,val in json.loads(Path('preview-rules.json').read_text()):
 assert key in t,key
 t=t.replace(key,val.replace('{{voiceDemo}}',Path('preview-demo.js').read_text()))
js=subprocess.run([os.getenv('ESBUILD_BINARY_PATH','esbuild'),'--bundle','--format=iife','--log-level=error','--sourcefile=guide.mjs'],input=t,text=True,stdout=subprocess.PIPE,check=True).stdout
pics={x.name.split('-food')[0]:uri(x) for x in Path('ingredients').glob('*-food.webp')}
js='''const builtInPics='''+json.dumps(pics)+''';\n'''+js
js=re.sub(r'"/ingredients/" \+ originals\[key2\] \+ "-food.webp"',r'builtInPics[originals[key2]]',js)
assert 'previewRequest' in js and 'voiceExamples' in js
assert 'builtInPics[originals' in js
assert '/ingredients/guide-food-32.webp' in js
js=js.replace('/ingredients/guide-food-32.webp',uri('ingredients/guide-food-32.webp'))
js=js.replace('</script','<\\/script')
ht=Path('guide.html').read_text()
ht=re.sub(r'<link [^>]+>','',ht)
ht=ht.replace('<title>',"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'"><style>"""+css+'</style><title>Offline preview · ')
ht=ht.replace('Google Gemini processes live mic audio, questions and recipe context. Mute stops mic input.','Offline preview · Tap Talk to Stir for a voice demo. Your microphone stays off.')
ht=ht.replace('<script type="module" src="/guide.mjs"></script>',"""<script>window.fetch=async u=>new Response(null,{status:u==='/api/diagnostics'?204:503});navigator.sendBeacon=()=>false;</script><script>"""+js+'</script>')
Path(sys.argv[1] if len(sys.argv)>1 else 'Stir-32-Preview.html').write_text(ht,encoding='utf-8')
