#!/usr/bin/env python3
"""Turn the live magazine (index.html, issue.json, img/) into the installable site.
Usage: build_site.py <source folder> <site folder>. Safe to re-run every week."""
import sys,os,json,shutil,hashlib,re
src,out=map(os.path.abspath,sys.argv[1:3])
issue=json.load(open(src+'/issue.json'))
if issue.get('status')!='published': sys.exit('STOP: issue.json status is %r, not published'%issue.get('status'))
html=open(src+'/index.html',encoding='utf-8').read()
refs=sorted(set(re.findall(r'img/[\w.-]+\.(?:jpg|jpeg|png|webp)',open(src+'/issue.json').read()+html)))
missing=[r for r in refs if not os.path.exists(src+'/'+r)]
if missing: sys.exit('STOP: missing pictures: '+', '.join(missing))
os.makedirs(out+'/img',exist_ok=True)
if src!=out:
    for f in os.listdir(out+'/img'): os.remove(out+'/img/'+f)
    for r in refs: shutil.copy(src+'/'+r,out+'/'+r)
shutil.copy(src+'/issue.json',out+'/issue.json')
HEAD='''<!--app-head--><meta name="description" content="The Scoop: a weekly news magazine for curious kids. Your week, served fresh.">
<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#FFD426">
<link rel="apple-touch-icon" href="icons/apple-180.png"><link rel="icon" type="image/png" href="icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="The Scoop"><meta name="apple-mobile-web-app-status-bar-style" content="default">
'''
html=html.replace('initial-scale=1"','initial-scale=1, viewport-fit=cover"',1).replace('</head>',HEAD+'</head>',1).replace('</body>','<script src="app.js"></script>\n</body>',1)
assert 'app.js' in html and 'manifest.webmanifest' in html
open(out+'/index.html','w',encoding='utf-8').write(html)
sw=open(os.path.dirname(os.path.abspath(__file__))+'/sw.template.js').read()
files=['./','issue.json','app.js','manifest.webmanifest','icons/icon-192.png']+refs
h=hashlib.sha256()
for f in ['index.html']+files[1:]: h.update(open(out+'/'+f,'rb').read())
open(out+'/sw.js','w').write(sw.replace('__VERSION__',h.hexdigest()[:12]).replace('__FILES__',json.dumps(files)))
open(out+'/.nojekyll','w').close()
print('Built issue',issue.get('issue'),'weekOf',issue.get('weekOf'),'-',len(refs),'pictures, version',h.hexdigest()[:12])

# File this issue on the Back issues shelf (docs/issues/<number>/). Old issues are never removed.
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import archive
archive.write_static(out); archive.add(src,out)
