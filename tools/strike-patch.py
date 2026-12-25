#!/usr/bin/env python3
"""12/25：素手の一撃（strike.js、試作 `?strike=1`）の差し込み口と、技の回数が次のランへ持ち越される直し。docs/STRIKE_2026-12-25.md。
index.html と canyon.html に当て、temple.html は node tools/temple/make-page.cjs で作り直す。2 回当てても変わらない。"""
import pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
V = '20261225-strike-v1'
LOADER = ('<script>/[?&]strike=1(&|$)/.test(location.search)&&document.write(\'<script src="./strike.js?v=' + V + '"><\\/script>'
          '<script src="./strike-view.js?v=' + V + '"><\\/script>\')</script>')
EDITS = (
  # 射撃の押し：素手・弾切れなら先に一撃へ。残りが無ければナイフ
  ('function yr(n){if(!U.gunOn){n&&yo();return}', 'function yr(n){const sk=n&&window.skyStrike?.press?.();if(sk===!0)return;if(sk==="knife"||!U.gunOn){n&&yo();return}'),
  # 人の 1 歩の先頭
  ('window.skyWeaponDrops?.step(n);let controls=md();', 'window.skyWeaponDrops?.step(n);window.skyStrike?.step?.(n);let controls=md();'),
  # 決め技・乗り越えの技・走るだけの跳びの回数も、ランの始まりに 0 へ（同じページで続けて遊ぶと足されていた）
  ('Object.assign(ft,{jumps:0,vaults:0,mantles:0,slides:0,wallruns:0,walljumps:0,falls:0,catches:0,topSpeed:0})',
   'Object.assign(ft,{jumps:0,vaults:0,mantles:0,slides:0,wallruns:0,walljumps:0,falls:0,catches:0,topSpeed:0,gapTricks:0,gapAuto:0,leaps:0})'),
)
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'strike.js' in s: print(name, '当て済み'); continue
    for old, new in EDITS:
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:50]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    tag = re.findall(r'<script src="\./vault-switch\.js\?v=[^"]+"></script>', s)
    if len(tag) != 1: sys.exit(f'{name}: vault-switch.js の読み込みが {len(tag)} 個')
    s = s.replace(tag[0], tag[0] + LOADER)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
