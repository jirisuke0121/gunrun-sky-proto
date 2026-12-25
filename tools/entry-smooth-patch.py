#!/usr/bin/env python3
"""入口の待ち時間の直し（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md）を、公開中のページに当てる。index.html と canyon.html に同じ物（temple.html はこの後 make-page.cjs）。
何度当てても同じ。main と合わせてページがぶつかったら、main の側のページを取ってから、これを当て直す：
  git checkout --theirs index.html canyon.html && python3 tools/entry-smooth-patch.py && python3 tools/version-check.py --set <番号> && python3 tools/preload-hints.py && node tools/temple/make-page.cjs
(1) ページの先頭：読み込み中の 1 枚（boot-cover.js）を一番最初に読む・<body> の直後に出す・先に取りに行く物の置き場所（tools/preload-hints.py が中を書く）・shader-load.js
(2) エンジンの部品：起動のたびに町ぜんたいで数十万回呼ぶ 4 つを、答えを変えずに速くする
  zn  箱の一覧     … 1 マス（4 m）に収まる問い合わせは、重なりを除く印付けをせずに返す（1 マスに同じ箱は 1 つしか無い）
  oe  体が入るか   … 一覧の配列を作らず、当たる箱が 1 つ見つかった所でやめる
  cs  床の高さ     … 覚えた答えを 1 回で引く
  xs  まっすぐの当たり … 線分を囲む箱と重ならない箱は、計算の前に飛ばす（余裕 1e-6）
  答えが同じことは bench/engine-query-browser.cjs（道の網ぜんぶと、でたらめな問い合わせ）で見る。"""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
EDITS = [
    ('function zn(n,t,e,i){Hc++;let s=[];for(let r=Math.floor(n/ki);r<=Math.floor(e/ki);r++)for(let a=Math.floor(t/ki);a<=Math.floor(i/ki);a++){',
     'function zn(n,t,e,i){let s=[],R0=Math.floor(n/ki),R1=Math.floor(e/ki),A0=Math.floor(t/ki),A1=Math.floor(i/ki);if(R0===R1&&A0===A1){let o=Pa.get(ud(R0,A0));if(o)for(let l of o)l.off||s.push(l);return s}Hc++;for(let r=R0;r<=R1;r++)for(let a=A0;a<=A1;a++){'),
    ('function oe(n,t,e,i,s){for(let r of zn(n-i,e-i,n+i,e+i))if(n-i<r.maxX&&n+i>r.minX&&t<r.maxY&&t+s>r.minY&&e-i<r.maxZ&&e+i>r.minZ)return!1;return!0}',
     'function oe(n,t,e,i,s){let X0=n-i,X1=n+i,Z0=e-i,Z1=e+i,Y1=t+s,R1=Math.floor(X1/ki),A0=Math.floor(Z0/ki),A1=Math.floor(Z1/ki);for(let r=Math.floor(X0/ki);r<=R1;r++)for(let a=A0;a<=A1;a++){let o=Pa.get(ud(r,a));if(o)for(let l of o)if(!l.off&&X0<l.maxX&&X1>l.minX&&t<l.maxY&&Y1>l.minY&&Z0<l.maxZ&&Z1>l.minZ)return!1}return!0}'),
    ('if(Gc.has(s))return Gc.get(s);let r=[];', 'let kept=Gc.get(s);if(kept)return kept;let r=[];'),
    ('function xs(n,t,e,i,s,r,a,o=0){let l=a,h=null;for(let f of jn){if(f.off)continue;',
     'function xs(n,t,e,i,s,r,a,o=0){let l=a,h=null,X=n+i*a,Y=t+s*a,Z=e+r*a,m=o+1e-6,X0=(n<X?n:X)-m,X1=(n<X?X:n)+m,Y0=(t<Y?t:Y)-m,Y1=(t<Y?Y:t)+m,Z0=(e<Z?e:Z)-m,Z1=(e<Z?Z:e)+m;for(let f of jn){if(f.off||f.minX>X1||f.maxX<X0||f.minY>Y1||f.maxY<Y0||f.minZ>Z1||f.maxZ<Z0)continue;'),
    # 先に頼んである素材を受け取る（boot-cover.js の late・take）
    ('  fetch(url+".gz?v=20261124-gz-v1").then(', '  (window.skyBoot?.take?.(url+".gz?v=20261124-gz-v1")||fetch(url+".gz?v=20261124-gz-v1")).then('),
]
TAG = '20261225-smooth-v1'


def top(page, html):
    """(1) ページの先頭と終わり。"""
    if 'boot-cover.js' in html: return html, 0
    def swap(old, new):
        nonlocal html
        assert html.count(old) == 1, (page, html.count(old), old[:70]); html = html.replace(old, new)
    # 本番へ移る途中の棒・マップの名前は boot-cover.js が出す
    swap('html.sky-go body::after{content:"";visibility:visible;position:fixed;left:50%;top:60%;width:220px;height:4px;margin-left:-110px;border-radius:2px;background:linear-gradient(90deg,#ffffff22 0 35%,#e8805a 35% 55%,#ffffff22 55%) 0 0/300% 100%;animation:sky-go-wait 1.4s linear infinite}@keyframes sky-go-wait{from{background-position:100% 0}to{background-position:0 0}}', '')
    a = html.index('e.classList.add("sky-go");d.addEventListener("DOMContentLoaded",function(){if(d.getElementById("homeGoCover"))return;'); b = html.index('d.body.appendChild(c)})', a) + len('d.body.appendChild(c)})')
    html = html[:a] + 'e.classList.add("sky-go")' + html[b:]
    first = re.search(r'<script src="\./guided-preferences\.js\?v=[^"]+"></script>', html)[0]; swap(first, f'<script src="./boot-cover.js?v={TAG}" data-files="230"></script>' + first)
    sheet = re.search(r'<link rel="stylesheet" href="\./screen-vignette\.css\?v=[^"]+">', html)[0]; swap(sheet, '<!--preload--><!--/preload-->\n' + sheet)
    swap('</head><body>\n', '</head><body><script>window.skyBoot?.mount()</script>\n')
    idle = re.search(r'<script src="\./render-idle\.js\?v=[^"]+"></script>', html)[0]; swap(idle, idle + f'<script src="./shader-load.js?v={TAG}"></script>')
    if page == 'canyon.html':   # 小さな輪だけの覆いは、行き先つきの 1 枚に置き換え（背景の色は、1 枚が出る前のために残す）
        a = html.index('html.sky-learn-booting body::after{'); html = html[:a] + html[html.index('@keyframes sky-learn-cover-fallback', a):]
        swap('html.sky-learn-booting body::before{content:"";position:fixed;inset:0;z-index:2147483646;', 'html.sky-learn-booting body::before{content:"";position:fixed;inset:0;z-index:2147480000;')
    end = html.rindex('</body></html>'); return html[:end] + '<!--late--><!--/late-->\n' + html[end:], 1


for page in ('index.html', 'canyon.html'):
    path = ROOT / page; html, done = top(page, path.read_text(encoding='utf-8'))
    for old, new in EDITS:
        if html.count(new) == 1 and (old not in new and old not in html or old in new): continue
        assert html.count(old) == 1, (page, html.count(old), old[:60])
        html = html.replace(old, new); done += 1
    if done: path.write_text(html, encoding='utf-8')
    print(page, f'{done} か所を当てた' if done else '当て済み')
