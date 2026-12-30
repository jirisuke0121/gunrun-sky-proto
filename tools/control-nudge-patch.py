#!/usr/bin/env python3
"""操作の迷いの直しを、ページの本体に当てる（2026-12-30、docs/CONTROL_NUDGE_2026-12-30.md）。
  ・control-nudge.js を読む
  ・Q の空振り（掛ける先が無い）を skyControlNudge.hookMiss() へ知らせる。掛かる条件・動きは同じ
  ・左 Ctrl のスライドを外す（Ctrl を押したまま W を押すと、ブラウザのタブが閉じる）。E と C は同じ
  python3 tools/control-nudge-patch.py    index.html と canyon.html に当てる（当て済みなら何もしない）→ python3 tools/preload-hints.py → node tools/temple/make-page.cjs
"""
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
PAIRS = [
    ("Oe.KeyC||Oe.ControlLeft||", "Oe.KeyC||"),
    ('(t==="KeyC"||t==="ControlLeft")&&(c.crouchPressed=!0)', 't==="KeyC"&&(c.crouchPressed=!0)'),
    ("window.skyPressKeep?.hookWait(t);return t&&!(c.hookCD>0)", 'window.skyPressKeep?.hookWait(t);!t&&source==="key"&&window.skyControlNudge?.hookMiss();return t&&!(c.hookCD>0)'),
]
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf-8')
    if 'control-nudge.js' in s: print(name, '当て済み'); continue
    for old, new in PAIRS:
        assert s.count(old) == 1, (name, old); s = s.replace(old, new)
    s, n = re.subn(r'(<script src="\./first-ease\.js\?v=[\w.-]+"></script>)', r'\1<script src="./control-nudge.js?v=20261230-nudge1"></script>', s); assert n == 1, name
    path.write_text(s, encoding='utf-8'); print(name, '当てた')
