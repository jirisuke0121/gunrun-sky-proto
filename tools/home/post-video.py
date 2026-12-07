#!/usr/bin/env python3
"""ホームのマップ一覧の「見渡しの動画」を作る（docs/TONIGHT_POST_2026-12-07.md 2 章）。
  python3 tools/home/post-video.py <post-flight.cjs の出力フォルダ>
<フォルダ>/<マップ>/f0001.png …（960×540、24 コマ/秒）→ assets/lobby/post/<マップ>.mp4（640×360、H.264、音なし）と
<マップ>.webp（動画の 1 コマめ。動画が届く前・再生できない端末・動きを減らす設定で見せる止め絵）。
動画は 1 本 450 KB 以内に収まる一番高い画質を選ぶ（ffmpeg と libx264 が要る）。"""
import io, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

VIDEO_LIMIT, STILL_LIMIT, FPS = 450_000, 50_000, 24
src = Path(sys.argv[1]); out = Path(__file__).resolve().parents[2] / 'assets' / 'lobby' / 'post'
out.mkdir(parents=True, exist_ok=True)
total = 0
for name in ('old-town', 'temple'):
    frames = src / name
    if not (frames / 'f0001.png').exists(): continue
    with tempfile.TemporaryDirectory() as tmp:
        for crf in range(26, 40):
            mp4 = Path(tmp) / f'{crf}.mp4'
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', str(FPS), '-i', str(frames / 'f%04d.png'), '-vf', 'scale=640:360:flags=lanczos',
                            '-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', '-an', str(mp4)], check=True)
            if mp4.stat().st_size <= VIDEO_LIMIT: break
        else: raise SystemExit(f'{name}: crf 39 でも {mp4.stat().st_size} バイト')
        (out / f'{name}.mp4').write_bytes(mp4.read_bytes()); size = mp4.stat().st_size
    im = Image.open(frames / 'f0001.png').convert('RGB')
    for q in range(86, 40, -2):
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() <= STILL_LIMIT: break
    (out / f'{name}.webp').write_bytes(buf.getvalue()); total += size + buf.tell()
    print(f'{name}.mp4  crf {crf}  {size / 1000:.0f} KB   {name}.webp  q{q}  {buf.tell() / 1000:.1f} KB')
print(f'合計 {total / 1000:.0f} KB')
