#!/usr/bin/env python3
"""ページの先頭に置く「先に取りに行く物」の一覧を作る（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 4 章）。
モジュールが import するファイル（64 個、最大 5 段）は、親を読み終えるまでブラウザに見つからない。three-core.js（485 KB）も、ページの中ほどの
本体スクリプトまで進んで初めて取りに行っていた。先頭に書いておけば、最初の 1 回で全部頼める。
人物（2 MB）・ゾンビ・銃は、コードを頼み終わった所（<body> の終わり）で頼む：先頭で頼むと、細い回線でコードの方が待たされた。
  python3 tools/preload-hints.py           index.html・canyon.html の <!--preload--> と <!--late--> の間を書き直す（temple.html はこの後 make-page.cjs）
  python3 tools/preload-hints.py --check   今のページが、読む物と合っているか（合わないと二重に取る）。bench/preload-hints.test.cjs が回す
import を足した・?v= を変えた・モデルの名前を変えたら回す（tools/version-check.py --set は、ここの ?v= も一緒に直す）。"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ['index.html', 'canyon.html']
MARKS = [('<!--preload-->', '<!--/preload-->'), ('<!--late-->', '<!--/late-->')]
IMPORT = re.compile(r'''(?:^|[;\n}])\s*(?:import|export)\s*(?:[\w*{][^;'"()]*?\bfrom\s*)?["']\./([\w./-]+\.js)(\?[^"']*)?["']''')
DYNAMIC = [('auto-dodge.js', r"import\('\./(dodge-show\.js)(\?v=[\w.-]+)'\)")]   # いつも後から読む物（ほかの import() は、入口や開発用のときだけ）
# 開始ボタンが開くまでに要るモデル（start-readiness.js）。名前と番号は、読む側のコードからそのまま拾う
MODELS = [
    ('human-view.js', r"take\('(\./assets/human-gunrun-animated\.glb\.gz\?v=[\w.-]+)'"),
    ('human-view.js', r"take\('(\./assets/human-gunrun-animated\.json\?v=[\w.-]+)'"),
    ('zombie-near.js', r"take\?\.\('(\./assets/zombie-near-indices\.json\.gz\?v=[\w.-]+)'\)"),
]


def read(name): return (ROOT / name).read_text(encoding='utf-8')


def one(pattern, text, what):
    found = re.findall(pattern, text)
    if len(set(found)) != 1: sys.exit(f'{what}：読む側のコードに見つからない（{len(set(found))} 通り）')
    return found[0]


def modules(page, html):
    """タグに無く、import でだけ出てくるモジュール（出てくる順）。同じファイルを違う ?v= で読む所があれば、両方。"""
    tags = set(re.findall(r'<script\b[^>]*\bsrc="(\./[^"]+)"', html)); seen, order = set(), []
    def walk(name, version):
        url = f'./{name}{version}'
        if url in seen: return
        seen.add(url)
        if url not in tags: order.append(url)
        for child, v in IMPORT.findall(read(name)): walk(child, v)
        for f, p in DYNAMIC:
            if f == name: child, v = re.search(p, read(name)).groups(); walk(child, v)
    for body in re.findall(r'<script type="module">(.*?)</script>', html, re.S):
        for name, v in IMPORT.findall(body): walk(name, v)
    for name, v in re.findall(r'<script type="module" src="\./([^"?]+)(\?[^"]*)?"', html): walk(name, v)
    for f, p in DYNAMIC:
        if re.search(r'<script src="\./' + re.escape(f), html): child, v = re.search(p, read(f)).groups(); walk(child, v)
    return order


def blocks(page):
    html = read(page)
    picture = one(r"url\('(\./assets/lobby/old-town-chase\.webp\?v=\w+)'\)", read('home-focus.js'), '最初の絵')
    head = [f'<link rel="preload" as="image" fetchpriority="high" href="{picture}">'] + [f'<link rel="modulepreload" href="{u}">' for u in modules(page, html)]
    models = [one(p, read(f), f) for f, p in MODELS]
    models.append('./assets/zombie-gunrun-standard.glb' + one(r'fetch\(url\+"(\.gz\?v=[\w.-]+)"\)', html, page + ' のゾンビ'))
    if "loadDetail(key, `${key}-meshy-low.glb`" not in read('enhancements.js'): sys.exit('enhancements.js：ハンドガンの読み方が変わった')
    models.append('./assets/hg-meshy-low.glb.gz')
    for u in models:
        if not (ROOT / u.split('?')[0]).exists(): sys.exit('無いファイル ' + u)
    return ['\n'.join([MARKS[0][0], *head, MARKS[0][1]]), MARKS[1][0] + '<script>window.skyBoot?.late?.(' + str(models).replace("'", '"') + ')</script>' + MARKS[1][1]]


bad = 0; check = '--check' in sys.argv
for page in PAGES:
    html = read(page); before = html; new = blocks(page); wrong = []
    for (start, end), text in zip(MARKS, new):
        if html.count(start) != 1 or html.count(end) != 1: sys.exit(f'{page}：{start} の場所が 1 つではない')
        old = html[html.index(start):html.index(end) + len(end)]
        if old != text: wrong += [('今', x) for x in sorted(set(old.split('\n')) - set(text.split('\n')))] + [('正', x) for x in sorted(set(text.split('\n')) - set(old.split('\n')))]
        html = html.replace(old, text)
    # 進み具合の棒（boot-cover.js）の分母：このページが読むファイルの数
    files = len(set(re.findall(r'(?:src|href)="(\./[^"?]+\.(?:js|css))(?:\?[^"]*)?"', html))); mark = re.search(r'data-files="(\d+)"', html)
    if not mark: sys.exit(f'{page}：boot-cover.js の data-files が無い')
    if int(mark[1]) != files: wrong.append(('数', f'data-files {mark[1]} → {files}')); html = html.replace(mark[0], f'data-files="{files}"')
    if not wrong: print(page, '合っている', html.count('rel="modulepreload"'), '個のモジュール'); continue
    if check: bad = 1; print(page, '合っていない（python3 tools/preload-hints.py で直す）'); [print(' ', *x) for x in wrong]
    else: (ROOT / page).write_text(html, encoding='utf-8'); print(page, '書き直した', html.count('rel="modulepreload"'), '個のモジュール・ファイル', files)
if check:   # 寺のページは canyon.html から作る。先読みの行も同じ物が入っているか
    temple, canyon = read('temple.html'), read('canyon.html')
    if any(canyon[canyon.index(a):canyon.index(b)] not in temple for a, b in MARKS): bad = 1; print('temple.html：canyon.html と先読みが違う（node tools/temple/make-page.cjs）')
sys.exit(bad)
