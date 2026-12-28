#!/usr/bin/env python3
"""壁走りで落ちない（wall-catch.js、docs/TRAP_SPOTS_2026-12-29.md 6 章）の差し込み口を、本編の壁走りの 1 歩（index.html・canyon.html の K_）に当てる。temple.html は make-page.cjs で作り直す。"""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
PAIRS = [
 # 止められて速さ 0 になったら：段に登る（"ledge"）・脇を抜ける・走る向きを覚えておいて前が空いたら続ける（壁へ押す速さは wp）
 ('c.onGround){c.state="normal";return}let l=Math.max(o,U.wallRunSpeed);c.vel.x=r/o*l-e.x*1.5,c.vel.z=a/o*l-e.z*1.5,',
  'c.onGround){c.state="normal";return}let wc=window.skyWallCatch?.corner(n,r,a,e);if(wc==="ledge")return;wc&&([r,a]=wc,o=1);let l=Math.max(o,U.wallRunSpeed),wp=wc?.[2]??1.5;c.vel.x=r/o*l-e.x*wp,c.vel.z=a/o*l-e.z*wp,'),
]
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    for old, new in PAIRS:
        if new in s: print(name, '済み'); continue
        assert s.count(old) == 1, (name, s.count(old), old[:60])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8'); print(name, 'OK')
