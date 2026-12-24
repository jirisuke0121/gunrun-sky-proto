#!/usr/bin/env python3
"""12/25（docs/DEVICE_FPS_2026-12-24.md の 8 章）：エンジンの画面いっぱいの 3 つ（噛まれた赤 #blood・追手の赤 #threat・暗転 #fade）の濃さを、screen-veil.js の
skyVeil から書く。毎コマ書くと、同じ層に載った HUD と縁の暗がりが、毎コマ画面ごと塗り直されていた。
index.html と canyon.html に当てる（temple.html は tools/temple/make-page.cjs で作り直す）。2 回当てても同じ。"""
import pathlib
SWAPS = [
    ('J("blood").style.opacity=String(Math.min(1,z.bloodT*1.2))', 'skyVeil(J("blood"),z.bloodT*1.2)'),
    ('J("threat").style.opacity=String(Math.min(1,z.threat*1.1))', 'skyVeil(J("threat"),z.threat*1.1)'),
    ('J("fade").style.opacity=String(Math.min(1,z.fadeT/.5))', 'skyVeil(J("fade"),z.fadeT/.5)'),
]
TAG = '<script src="./dom-quiet.js?v='   # この前で読む
root = pathlib.Path(__file__).resolve().parent.parent
for name in ('index.html', 'canyon.html'):
    p = root / name; s = before = p.read_text(encoding='utf-8')
    for old, new in SWAPS:
        if new in s: continue
        assert s.count(old) == 1, (name, old, s.count(old)); s = s.replace(old, new)
    if './screen-veil.js' not in s:
        assert s.count(TAG) == 1, (name, TAG); s = s.replace(TAG, '<script src="./screen-veil.js?v=20261225-hud-paint-v3"></script>\n' + TAG)
    if s != before: p.write_text(s, encoding='utf-8')
    print(name, '当てた' if s != before else 'もう当ててある')
