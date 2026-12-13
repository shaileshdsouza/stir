from pathlib import Path
import base64,subprocess,sys,os,re
src=Path('index.html').read_text()
css=Path('style.css').read_text()
css=css.replace('url(assets/dosa.webp)','var(--dosa-img)')+'\n:root{--dosa-img:url(assets/dosa.webp)}'
if not Path('small/dosa.webp').exists():
 page=Path('Stir-DOSA-03.html').read_text()
 for file,data in zip(re.findall('url\(assets/([^)]+)\)',css),re.findall('url\(data:[^;]+;base64,([^)]+)\)',page)):
  assert file.endswith(('.ttf','.webp')) and Path(file).name==file
  Path('small',file).write_bytes(base64.b64decode(data))
for p in Path('small').glob('*'):
 if p.suffix=='.txt':
  css+='\n/* '+p.read_text().replace('*/','* /')+' */\n'
 else:
  mime='font/ttf' if p.suffix=='.ttf' else 'image/webp'
  css=css.replace('assets/'+p.name,'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode())
assert 'url(assets/' not in css
js=subprocess.check_output([os.getenv('ESBUILD_BINARY_PATH','esbuild'),'app.mjs','--bundle','--minify','--format=iife','--target=es2021','--log-level=error'],text=True)
result=src.replace('/*STYLES*/',css).replace('/*APP*/',js.replace('</script','<\\/script'))
Path('Stir-DOSA-03.html').write_text(re.sub(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>', '', result))

