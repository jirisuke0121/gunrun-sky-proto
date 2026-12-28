#!/usr/bin/env python3
"""ロープ（ジップ）の終わりで、体が箱の中へ入る前に手を離す（2026-12-28）。
旧市街の西のロープの終点 (-36, 2.3, 8) は、赤い積み荷 [-36.6〜-34.8, 高さ 1.3] の中にある。体が箱に埋まったまま離すので、床の外（14 m 東の x -21.7）へ押し出されていた。
終点に体が入らないロープだけ、終わりの 4 割で、次の 1 歩に体が入らなくなったら、その手前で離す（途中で足場の角をかすめて、先の台に着くロープはそのまま。練習場のロープがそう）。index.html・canyon.html に当てる（temple.html は make-page.cjs で作り直す）。くり返し当てても同じ。"""
import pathlib
OLD = " c.pos.set(ax+(bx-ax)*c.zipT,ay+(by-ay)*c.zipT-1.95,az+(bz-az)*c.zipT);\n"
NEW = " let px=ax+(bx-ax)*c.zipT,py=ay+(by-ay)*c.zipT-1.95,pz=az+(bz-az)*c.zipT;\n if(dir>0&&c.zipT>.6&&!oe(px,py,pz,ke,sn)&&oe(c.pos.x,c.pos.y,c.pos.z,ke,sn)&&!oe(bx,by-1.95,bz,ke,sn)){c.vel.set(vx*speed,vy*speed,vz*speed);finish();return}\n c.pos.set(px,py,pz);\n"
for name in ('index.html', 'canyon.html'):
    p = pathlib.Path(__file__).resolve().parent.parent / name; s = p.read_text(encoding='utf-8')
    if NEW in s: print(name, 'already'); continue
    s = s.replace(NEW.replace('&&!oe(bx,by-1.95,bz,ke,sn)', ''), OLD)
    assert s.count(OLD) == 1, name; p.write_text(s.replace(OLD, NEW), encoding='utf-8'); print(name, 'patched')
