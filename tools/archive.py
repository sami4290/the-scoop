#!/usr/bin/env python3
"""Back issues for The Scoop.

Every published issue is filed under docs/issues/<number>/ and is never removed.
docs/issues/index.html is the "Back issues" shelf and docs/issues/index.json lists the issues.

Usage:
  archive.py add <issue folder> <docs folder>   file one issue (index.html, issue.json, img/)
  archive.py shelf <docs folder>                rebuild the shelf page only
build_site.py calls add() automatically every week.
"""
import sys, os, json, shutil, re, html as H

def lead_of(d):
    """Cover line, picture and topic of the cover's top story."""
    try:
        tid, i = d['cover']['lead']
        t = next(t for t in d['topics'] if t['id'] == tid)
        a = t['articles'][i]
        img = (a.get('image') or {}).get('src', '')
        # the same words as the issue's cover (it shows coverLine, falling back to the headline)
        return a.get('coverLine') or a.get('headline', ''), img, t.get('name', '')
    except Exception:
        return '', '', ''

def clean_page(page, n, week):
    """Turn the live page into a stand-alone back issue."""
    # drop the app wrapper (manifest, app.js); the shelf banner is added instead
    page = re.sub(r'<!--app-head-->.*?(?=</head>)', '', page, flags=re.S)
    page = page.replace('<script src="app.js"></script>\n', '').replace('<script src="app.js"></script>', '')
    # quiz answers and game progress are kept separately for each back issue,
    # so going back never wipes this week's progress
    page = re.sub(r"QKEY='([^']+)'", lambda m: "QKEY='%s.i%d'" % (m.group(1), n), page, count=1)
    page = re.sub(r"GKEY='([^']+)'", lambda m: "GKEY='%s.i%d'" % (m.group(1), n), page, count=1)
    banner = ('<script>window.SCOOP_BACK_ISSUE={n:%d,week:%s}</script>'
              '<script src="../back-issue.js"></script>\n') % (n, json.dumps(week))
    return page.replace('</body>', banner + '</body>', 1)

def add(src, docs):
    src, docs = os.path.abspath(src), os.path.abspath(docs)
    d = json.load(open(src + '/issue.json', encoding='utf-8'))
    if d.get('status') != 'published':
        sys.exit('STOP: issue %r is not published, so it is not filed' % d.get('issue'))
    n = int(d['issue'])
    page = open(src + '/index.html', encoding='utf-8').read()
    refs = sorted(set(re.findall(r'img/[\w.-]+\.(?:jpg|jpeg|png|webp)',
                                 open(src + '/issue.json', encoding='utf-8').read() + page)))
    missing = [r for r in refs if not os.path.exists(src + '/' + r)]
    if missing: sys.exit('STOP: issue %d is missing pictures: %s' % (n, ', '.join(missing)))
    out = '%s/issues/%d' % (docs, n)
    if os.path.isdir(out): shutil.rmtree(out)   # same issue again = a correction to it
    os.makedirs(out + '/img')
    for r in refs: shutil.copy(src + '/' + r, out + '/' + r)
    shutil.copy(src + '/issue.json', out + '/issue.json')
    open(out + '/index.html', 'w', encoding='utf-8').write(clean_page(page, n, d.get('weekOf', '')))
    shelf(docs)
    print('Filed issue', n, 'in issues/%d (%d pictures)' % (n, len(refs)))

CSS = """
:root{--ink:#14123A;--sun:#FFD426;--paper:#FFF9EC;--pink:#FF2E88;--soft:#4B4870}
*{box-sizing:border-box}html,body{margin:0}
body{background:var(--paper);color:var(--ink);font:17px/1.45 "Atkinson Hyperlegible",Verdana,sans-serif;
 background-image:radial-gradient(rgba(20,18,58,.08) 1.2px,transparent 1.2px);background-size:22px 22px}
.wrap{max-width:980px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) 18px 60px}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.home{display:inline-flex;align-items:center;gap:8px;background:#fff;color:var(--ink);border:3px solid var(--ink);
 border-radius:999px;padding:9px 16px;min-height:44px;font-weight:700;text-decoration:none;box-shadow:4px 4px 0 var(--ink)}
h1{font:800 clamp(40px,9vw,72px)/.95 "Bricolage Grotesque",sans-serif;letter-spacing:-.02em;margin:18px 0 6px}
h1 span{background:var(--sun);padding:0 .15em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.lede{margin:0 0 26px;color:var(--soft);font-size:18px;max-width:52ch}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:22px}
.card{display:block;background:#fff;color:var(--ink);text-decoration:none;border:3px solid var(--ink);border-radius:20px;
 overflow:hidden;box-shadow:6px 6px 0 var(--ink);transition:transform .15s}
.card:hover,.card:focus-visible{transform:translate(-2px,-2px);box-shadow:8px 8px 0 var(--ink)}
.card:focus-visible{outline:4px solid var(--pink);outline-offset:3px}
.pic{position:relative;aspect-ratio:3/2;background:var(--sun) center/cover no-repeat;border-bottom:3px solid var(--ink)}
.num{position:absolute;left:12px;top:12px;background:var(--ink);color:var(--sun);font:800 15px/1 "Bricolage Grotesque",sans-serif;
 padding:8px 12px;border-radius:999px;letter-spacing:.04em;text-transform:uppercase}
.now{position:absolute;right:12px;top:12px;background:var(--pink);color:#fff;font:800 14px/1 "Bricolage Grotesque",sans-serif;
 padding:8px 12px;border-radius:999px;transform:rotate(3deg)}
.txt{padding:14px 16px 18px}.wk{font-size:14px;font-weight:700;color:var(--soft);text-transform:uppercase;letter-spacing:.05em}
.hd{font:800 21px/1.15 "Bricolage Grotesque",sans-serif;margin-top:6px}
.go{display:inline-block;margin-top:12px;font-weight:700;color:var(--ink);border-bottom:3px solid var(--sun)}
footer{margin-top:40px;padding-top:16px;border-top:3px dotted var(--ink);color:var(--soft);font-size:15px}
"""

def shelf(docs):
    docs = os.path.abspath(docs)
    base = docs + '/issues'
    os.makedirs(base, exist_ok=True)
    items = []
    for name in os.listdir(base):
        p = '%s/%s/issue.json' % (base, name)
        if name.isdigit() and os.path.exists(p):
            d = json.load(open(p, encoding='utf-8'))
            head, img, topic = lead_of(d)
            items.append({'issue': int(name), 'weekOf': d.get('weekOf', ''), 'headline': head,
                          'topic': topic, 'image': ('%s/%s' % (name, img)) if img else ''})
    items.sort(key=lambda x: -x['issue'])
    json.dump(items, open(base + '/index.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    newest = items[0]['issue'] if items else None
    cards = []
    for it in items:
        cur = it['issue'] == newest
        href = '../' if cur else '%d/' % it['issue']
        style = ' style="background-image:url(\'%s\')"' % H.escape(it['image']) if it['image'] else ''
        cards.append(
            '<a class="card" href="%s"><div class="pic"%s><span class="num">Issue %d</span>%s</div>'
            '<div class="txt"><div class="wk">%s</div><div class="hd">%s</div><span class="go">%s</span></div></a>'
            % (href, style, it['issue'], '<span class="now">This week</span>' if cur else '',
               H.escape(it['weekOf']), H.escape(it['headline']), 'Read this week\'s →' if cur else 'Open this issue →'))
    page = """<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Back issues · The Scoop</title><meta name="theme-color" content="#FFD426">
<link rel="icon" type="image/png" href="../icons/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Atkinson+Hyperlegible:wght@400;700&display=swap" rel="stylesheet">
<style>%s</style></head><body><main class="wrap">
<div class="top"><a class="home" href="../">← This week's Scoop</a></div>
<h1><span>Back issues</span></h1>
<p class="lede">Every issue of The Scoop lives here. Tap a cover to open it again. Issues you've opened stay saved on this device, so you can read them offline.</p>
<div class="grid">%s</div>
<footer>A back issue shows the news as it was that week, so some things will have changed since. Your quiz answers and game progress for each issue are kept separately.</footer>
</main></body></html>""" % (CSS, ''.join(cards))
    open(base + '/index.html', 'w', encoding='utf-8').write(page)

BACK_JS = r"""// Banner shown at the top of every back issue of The Scoop.
(function(){
  var b=window.SCOOP_BACK_ISSUE||{}; if(!b.n) return;
  var s=document.createElement('style');
  s.textContent='.scoop-back{position:sticky;top:0;z-index:9999;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;'+
   'background:#14123A;color:#fff;padding:10px 14px;padding-top:max(10px,env(safe-area-inset-top));font:700 15px/1.3 "Atkinson Hyperlegible",Verdana,sans-serif;text-align:center}'+
   '.scoop-back a{color:#14123A;background:#FFD426;border-radius:999px;padding:7px 14px;min-height:36px;display:inline-flex;align-items:center;text-decoration:none;font-weight:700}'+
   '.scoop-back a.alt{background:#fff}';
  document.head.appendChild(s);
  var d=document.createElement('div'); d.className='scoop-back'; d.setAttribute('role','note');
  d.innerHTML='<span>📚 You\'re reading Issue '+b.n+(b.week?' ('+String(b.week).replace(/^[A-Za-z]+day /,'')+')':'')+'</span>'+
    '<a href="../../">This week\'s Scoop →</a><a class="alt" href="../">All back issues</a>';
  document.body.insertBefore(d,document.body.firstChild);
})();
"""

def write_static(docs):
    os.makedirs(docs + '/issues', exist_ok=True)
    open(docs + '/issues/back-issue.js', 'w', encoding='utf-8').write(BACK_JS)

if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == 'add':
        write_static(os.path.abspath(sys.argv[3])); add(sys.argv[2], sys.argv[3])
    elif len(sys.argv) == 3 and sys.argv[1] == 'shelf':
        write_static(os.path.abspath(sys.argv[2])); shelf(sys.argv[2])
    else:
        sys.exit(__doc__)
