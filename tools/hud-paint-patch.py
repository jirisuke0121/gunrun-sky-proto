#!/usr/bin/env python3
"""12/25（docs/DEVICE_FPS_2026-12-24.md の 8 章）：エンジンの赤い縁 #threat の濃さを、0.02 刻みで・変わったときだけ書く。
画面いっぱいの部品の濃さを毎コマ書くと、同じ層に載った HUD と縁の暗がりが、毎コマ画面ごと塗り直されていた（濃さが 0.01 で見えない間も）。
index.html と canyon.html に当てる（temple.html は tools/temple/make-page.cjs で作り直す）。2 回当てても同じ。"""
import pathlib
OLD = 'J("threat").style.opacity=String(Math.min(1,z.threat*1.1))'
NEW = '(e=>{let v=Math.min(1,z.threat*1.1);v=v<.02?0:Math.round(v*50)/50;e.skyShown!==v&&(e.skyShown=v,e.style.opacity=String(v))})(J("threat"))'
root = pathlib.Path(__file__).resolve().parent.parent
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    if NEW in s: print(name, 'もう当ててある'); continue
    assert s.count(OLD) == 1, (name, s.count(OLD)); p.write_text(s.replace(OLD, NEW), encoding='utf-8'); print(name, '当てた')
