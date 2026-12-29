#!/usr/bin/env python3
"""12/29：押しを覚える（press-keep.js、docs/PRESS_KEEP_2026-12-29.md）の呼び出しを index.html と canyon.html に当てる。temple.html は node tools/temple/make-page.cjs。2 回当てても変わらない。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
EDITS = (
  ('let controls=md();window.skyBite?.lockInput(controls);', 'let controls=md();window.skyPressKeep?.read(n);window.skyBite?.lockInput(controls);'),
  ('c.vel.set(t.dx*i,0,t.dz*i),c.onGround=!0}c.ledge=null}}', 'c.vel.set(t.dx*i,0,t.dz*i),c.onGround=!0}c.ledge=null;window.skyPressKeep?.climbed()}}'),
  ('if(c.state==="hook"||c.state==="ledge")return window.skyTelemetryProbe.hookAttempt({...base,result:"blocked_state"}),!1;',
   'if(c.state==="hook"||c.state==="ledge"){let kept=c.state==="ledge"&&!stick?G_(n,t):null,ok=!!kept&&!!window.skyPressKeep?.hookTap(kept);return window.skyTelemetryProbe.hookAttempt({...base,result:ok?"queued":"blocked_state",...ok?{anchor:us.indexOf(kept)}:{}}),ok}'),
  ('c.skyHookSource=null;return t&&!(c.hookCD>0)?', 'c.skyHookSource=null;t&&c.hookCD>0&&window.skyPressKeep?.hookWait(t);return t&&!(c.hookCD>0)?'),
)
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'skyPressKeep' in s: print(name, '当て済み'); continue
    for old, new in EDITS:
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:60]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    tag = '<script src="./wall-kicks.js' if s.count('<script src="./wall-kicks.js') == 1 else '<script src="./hook-targeting.js'
    if s.count(tag) != 1: sys.exit(f'{name}: 読み込む所 {tag} が {s.count(tag)} 個')
    s = s.replace(tag, '<script src="./press-keep.js?v=20261229-keep-v1"></script>' + tag)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
