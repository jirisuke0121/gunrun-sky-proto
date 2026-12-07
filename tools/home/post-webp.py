#!/usr/bin/env python3
"""「今夜の持ち場」の絵を webp にする（docs/TONIGHT_POST_2026-12-07.md STEP 2）。
  python3 tools/home/post-webp.py <post-shots.cjs の出力フォルダ>
1920×1080 の png → 960×540 の webp（assets/lobby/post/）。1 枚 50 KB 以内に収まる一番高い画質を選ぶ。"""
import io, sys
from pathlib import Path
from PIL import Image

LIMIT, SIZE = 50_000, (960, 540)
src = Path(sys.argv[1]); out = Path(__file__).resolve().parents[2] / 'assets' / 'lobby' / 'post'
out.mkdir(parents=True, exist_ok=True)
total = 0
for png in sorted(src.glob('*-[1-3].png')):
    if png.stem.rsplit('-', 1)[0] not in ('old-town', 'temple'): continue
    im = Image.open(png).convert('RGB').resize(SIZE, Image.LANCZOS)
    for q in range(86, 40, -2):
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() <= LIMIT: break
    else: raise SystemExit(f'{png.name}: 画質 42 でも {buf.tell()} バイト')
    (out / (png.stem + '.webp')).write_bytes(buf.getvalue()); total += buf.tell()
    print(f'{png.stem}.webp  q{q}  {buf.tell() / 1000:.1f} KB')
print(f'合計 {total / 1000:.1f} KB')
