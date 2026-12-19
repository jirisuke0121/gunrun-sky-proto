#!/usr/bin/env python3
"""12/19：スマホのフック。印（「タップ」）が出ている間は、印から外れた所をタップしても、その印の支点へ掛ける。
index.html と canyon.html に当て、temple.html は node tools/temple/make-page.cjs で作り直す。docs/PERF_CONTROLS_2026-12-19.md。
実プレイ 248 本：印が出ている間のタップは、成功 26 回に対して外れ 69 回（印から 104〜128 px より遠い）。
  タップの近くに別の掛けられる支点があればそちら（今までどおり）。左のスティックの指のタップ・印が出ていないときは今までどおり外れ。
  ?hookTapAny=0 で前（rule-flags.js の RULE）。2 回当てても変わらない。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
EDITS = (
  ('function yd(n,t,preferred){', 'function yd(n,t,preferred,stick){'),
  ('let e=preferred?(getSkyHookAssist().valid(preferred)?preferred:null):G_(n,t);if(e){window.skyTelemetryProbe.hookAttempt({...base,result:"queued",anchor:us.indexOf(e)});',
   'let e=preferred?(getSkyHookAssist().valid(preferred)?preferred:null):G_(n,t),any=!1;if(!e&&!preferred&&!stick&&Hn&&yd.any!==!1&&(e=bh()))any=!0;if(e){window.skyTelemetryProbe.hookAttempt({...base,result:"queued",anchor:us.indexOf(e),...any?{any:1}:{}});'),
  ('&&yd(t.x,t.y,t.hook),', '&&yd(t.x,t.y,t.hook,n.pointerId===Ot.id),'),
  ('function W_(n){', 'yd.any=!/[?&]hookTapAny=0(&|$)/.test(location.search);function W_(n){'),
)
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'yd.any=' in s: print(name, '当て済み'); continue
    for old, new in EDITS:
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:50]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
