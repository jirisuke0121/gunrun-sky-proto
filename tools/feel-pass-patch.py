#!/usr/bin/env python3
"""12/22：命綱（fall-save.js）の差し込み口と、キーのフックが正面に無いときの「まわりのフック」。docs/FEEL_PASS_2026-12-22.md。
index.html と canyon.html に当て、temple.html は node tools/temple/make-page.cjs で作り直す。2 回当てても変わらない。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
EDITS = (
  ('if(window.skyTowerTunnel?.step?.(n))return;', 'if(window.skyFallSave?.step?.(n))return;if(window.skyTowerTunnel?.step?.(n))return;'),
  ('window.skyRescue?.reset?.(),', 'window.skyRescue?.reset?.(),window.skyFallSave?.reset?.(),'),
  ('(getSkyHookAssist().valid(n)?n:null):bh(),source=', '(getSkyHookAssist().valid(n)?n:null):bh()||(c.hookCD>0?null:getSkyHookAssist().around?.()||null),source='),
  ('<script src="./free-hook.js?v=20261220-skills-v1"></script>', '<script src="./free-hook.js?v=20261220-skills-v1"></script><script src="./fall-save.js?v=20261222-v1"></script>'),
  ('hook-targeting.js?v=20261218-temple-reach', 'hook-targeting.js?v=20261222-around-v1'),
)
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'fall-save.js' in s: print(name, '当て済み'); continue
    for old, new in EDITS:
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:50]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
