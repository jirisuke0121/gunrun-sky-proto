#!/usr/bin/env python3
"""12/29：走っていて引っかかる所の 2 回め（docs/TRAP_SPOTS_2026-12-29.md の 12 章）で、ページの本体に当てる 3 か所。index.html と canyon.html に当てる。temple.html は node tools/temple/make-page.cjs。2 回当てても変わらない。
  ladder：はしごに付いた直後のジャンプで後ろへ弾かれない（escape-routes.js の ladderPress を聞く）
  ghost ：当たりだけ外した箱（trap-spots.js の ghost）の絵を残す（前は、当たりの無い箱は絵も消えた）
  zip   ：背を向けて走っている人のジャンプでは、ジップの綱をつかまない（escape-routes.js の zipLeaving を聞く。12/30、同じ設計書の 14 章）"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
PAIRS = [
    ('let e=c.ladder,i=U.ladderSpeed;if(c.jumpBuf>0){c.edgeJump=!0,',
     'let e=c.ladder,i=U.ladderSpeed;if(c.jumpBuf>0&&window.skyEscapeRoutes?.ladderPress?.(e,t))c.jumpBuf=0;if(c.jumpBuf>0){c.edgeJump=!0,'),
    ('ue.add(a),n.mesh=a,n.off&&(a.visible=!1)}', 'ue.add(a),n.mesh=a,n.off&&!n.ghost&&(a.visible=!1)}'),
    ('if(dist>2.3||c.pos.y>y-.8||c.pos.y<y-3.4)continue;', 'if(dist>2.3||c.pos.y>y-.8||c.pos.y<y-3.4||window.skyEscapeRoutes?.zipLeaving?.(n))continue;'),
]
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    for old, new in PAIRS:
        if new in s: print(name, '当て済み'); continue
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:60]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new); print(name, '当てた')
    path.write_text(s, encoding='utf8')
