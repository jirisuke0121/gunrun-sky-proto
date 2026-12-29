#!/usr/bin/env python3
"""カメラの居場所（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md 4 章）の差し込み口を、本編の自動の照準（index.html・canyon.html の lkT・zd）に当てる。temple.html は make-page.cjs で作り直す。
カメラが壁の向こうに居る間は、狙う相手が見えるか・届くかを、カメラからではなく人の胸から調べる（skyHumanView.aimEye。ほかの間は今までどおりカメラの位置）。"""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
PAIRS = [
 ('const origin=rear?autoAimOrigin.set(c.pos.x,c.pos.y+1.3,c.pos.z):Se.position;',
  'const origin=rear?autoAimOrigin.set(c.pos.x,c.pos.y+1.3,c.pos.z):window.skyHumanView?.aimEye||Se.position;'),
 ('w.range<30&&Math.hypot(lk.pos.x-Se.position.x,lk.pos.y+(lk.dog?.5:1.1)-Se.position.y,lk.pos.z-Se.position.z)>w.range)',
  'w.range<30&&(E=>Math.hypot(lk.pos.x-E.x,lk.pos.y+(lk.dog?.5:1.1)-E.y,lk.pos.z-E.z))(window.skyHumanView?.aimEye||Se.position)>w.range)'),
 ('shotOrigin=lk&&window.skyHumanView?.canAimBehind?autoAimOrigin.set(c.pos.x,c.pos.y+1.3,c.pos.z):Se.position;',
  'shotOrigin=lk&&window.skyHumanView?.canAimBehind?autoAimOrigin.set(c.pos.x,c.pos.y+1.3,c.pos.z):lk&&window.skyHumanView?.aimEye||Se.position;'),
]
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    for old, new in PAIRS:
        if new in s: print(name, '済み'); continue
        assert s.count(old) == 1, (name, s.count(old), old[:60])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8'); print(name, 'OK')
