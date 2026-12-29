#!/usr/bin/env python3
"""12/29：はしごに付いた直後のジャンプで後ろへ弾かれない（escape-routes.js の ladderPress、docs/TRAP_SPOTS_2026-12-29.md の 12-2）。呼び出しを index.html と canyon.html に当てる。temple.html は node tools/temple/make-page.cjs。2 回当てても変わらない。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
OLD = 'let e=c.ladder,i=U.ladderSpeed;if(c.jumpBuf>0){c.edgeJump=!0,'
NEW = 'let e=c.ladder,i=U.ladderSpeed;if(c.jumpBuf>0&&window.skyEscapeRoutes?.ladderPress?.(e,t))c.jumpBuf=0;if(c.jumpBuf>0){c.edgeJump=!0,'
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if NEW in s: print(name, '当て済み'); continue
    if s.count(OLD) != 1: sys.exit(f'{name}: 「{OLD[:60]}」が {s.count(OLD)} 個（1 個のはず）')
    path.write_text(s.replace(OLD, NEW), encoding='utf8'); print(name, '当てた')
