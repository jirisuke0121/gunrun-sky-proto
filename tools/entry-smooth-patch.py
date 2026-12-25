#!/usr/bin/env python3
"""ページの中のエンジンへの直し（2026-12-25、docs/ENTRY_SMOOTH_2026-12-25.md の 5 章）。index.html と canyon.html に同じ物を当てる（temple.html はこの後 make-page.cjs）。
起動のたびに町ぜんたいで数十万回呼ぶ「箱の一覧・体が入るか・まっすぐの当たり」を、答えを変えずに速くする。
  zn  箱の一覧     … 1 マス（4 m）に収まる問い合わせは、重なりを除く印付けをせずに返す（1 マスに同じ箱は 1 つしか無い）
  oe  体が入るか   … 一覧の配列を作らず、当たる箱が 1 つ見つかった所でやめる
  cs  床の高さ     … 覚えた答えを 1 回で引く
  xs  まっすぐの当たり … 線分を囲む箱と重ならない箱は、計算の前に飛ばす（余裕 1e-6）
答えが同じことは bench/engine-query-browser.cjs（道の網ぜんぶと、でたらめな問い合わせ）で見る。何度当てても同じ。"""
import pathlib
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
for page in ('index.html', 'canyon.html'):
    path = ROOT / page; html = path.read_text(encoding='utf-8'); done = 0
    for old, new in EDITS:
        if html.count(new) == 1 and old not in html: continue
        assert html.count(old) == 1, (page, html.count(old), old[:60])
        html = html.replace(old, new); done += 1
    if done: path.write_text(html, encoding='utf-8')
    print(page, f'{done} か所を当てた' if done else '当て済み')
