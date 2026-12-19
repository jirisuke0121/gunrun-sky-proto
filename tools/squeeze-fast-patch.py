#!/usr/bin/env python3
"""12/19：挟み撃ちの候補探し（td）を、同じ答えのまま軽くする差し込み。index.html と canyon.html に当て、
temple.html は node tools/temple/make-page.cjs で作り直す。docs/PERF_CONTROLS_2026-12-19.md。
2 回当てても変わらない（当て済みなら何もしない）。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
OLD_TD = 'function td(n,t,e,i,s,r,a){let o=c.pos.y+1.5,l=null,h=1e9,f=!1;for(let u of lt.nodes){let d=u.x-n.x,p=u.z-n.z,x=Math.hypot(d,p);if(x<s||x>r||Math.abs(u.y-n.y)>3||!(Vn[u.id]<1/0)||i*(d*t+p*e)/x<.55)continue;let y=ys(u.x,u.y+1.6,u.z,c.pos.x,o,c.pos.z)!==!!a;(y&&!f||y===f&&x<h)&&(l=u,h=x,f=y)}return l}'
# td0＝前の実装（検査 bench/squeeze-pick-browser.cjs が同じ入力で比べる）。
# td＝安い条件で候補を集め、近い順に見通しを調べて最初に合った点で止める（前は候補の全部に見通しの線を引いていた）。
#   合う点が無ければ一番近い点。同じ距離なら点の並びの早い方（並べ替えは安定）＝前と同じ答え。
#   見通しは 1 回の計画（lp）の間は同じ点で同じ答えなので td.m に覚える（lp の先頭で捨てる）。
NEW_TD = OLD_TD.replace('function td(', 'function td0(') + 'function td(n,t,e,i,s,r,a){let o=c.pos.y+1.5,l=null,h=1e9,q=[],M=td.m;for(let u of lt.nodes){let d=u.x-n.x,p=u.z-n.z,x=Math.hypot(d,p);if(x<s||x>r||Math.abs(u.y-n.y)>3||!(Vn[u.id]<1/0)||i*(d*t+p*e)/x<.55)continue;q.push({x,u});x<h&&(l=u,h=x)}q.sort((A,B)=>A.x-B.x);for(let k of q){let u=k.u,y=M.get(u);y===void 0&&M.set(u,y=ys(u.x,u.y+1.6,u.z,c.pos.x,o,c.pos.z));if(y!==!!a)return u}return l}td.m=new Map;'
OLD_LP = 'function lp(n,t,e){if(window.skyZombieSearch?.suppressSpawns())return null;'
NEW_LP = 'function lp(n,t,e){td.m.clear();if(window.skyZombieSearch?.suppressSpawns())return null;'
# 挟み撃ちの予測の辺の値段を、最初の試行の前に少しずつ埋める（challenge-difficulty.js の leadWarm）。
OLD_TM = 'function TM(n){if(window.skyZombieSearch?.suppressSpawns()){'
NEW_TM = 'function TM(n){window.skyChallenge.leadWarm?.(td.o||(td.o={nav:lt,enemyCost:RM,playerCost:CM}));if(window.skyZombieSearch?.suppressSpawns()){'
OLD_INT = 'escapeLead:qa,'
NEW_INT = 'escapeLead:qa,squeezePick:td,squeezePickRef:td0,'
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'function td0(' in s: print(name, '当て済み'); continue
    for old, new in ((OLD_TD, NEW_TD), (OLD_LP, NEW_LP), (OLD_TM, NEW_TM), (OLD_INT, NEW_INT)):
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:50]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
