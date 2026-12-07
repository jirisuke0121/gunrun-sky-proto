#!/usr/bin/env python3
"""前後を上下に並べた動画を作る（上＝前の動き、下＝新しい動き）。tools/dodge-film.cjs で撮った 2 つのフォルダから。
同じ場面・同じ追手で、かわした後に追いつかれるまでの違いを見る（設計書 17 章）。等速のあとに 1/2 倍速をもう一度。

  QUERY="dodgeSlow=0&dodgePlan=old" SIDE=0 AFTER=3 OUT=old node tools/dodge-film.cjs pack ledge
  QUERY="dodgeSlow=0"               SIDE=0 AFTER=3 OUT=new node tools/dodge-film.cjs pack ledge
  python3 tools/dodge-compare.py out.mp4 pack=old/pack:new/pack ledge=old/ledge:new/ledge
"""
import json, os, subprocess, sys

FONT = next((f for f in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf',
                         '/usr/share/fonts/truetype/fonts-japanese-gothic.ttf'] if os.path.exists(f)), '')
NAMES = {'wall': '壁キック', 'crowd': '頭を踏む', 'over': '倒立越え', 'kick': '蹴り', 'roll': '前転', 'slide': 'スライディング'}
TITLES = {'pack': '群れ（正面に 3 体）', 'ledge': '段のそば（3 体）'}
ENC = ['-c:v', 'libx264', '-crf', '21', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30']


def text(s, y, size=26, color='white'):
    s = s.replace(':', r'\:').replace("'", r"\'").replace('%', r'\%')
    return f"drawtext=fontfile={FONT}:text='{s}':x=232:y={y}:fontsize={size}:fontcolor={color}:box=1:boxcolor=black@0.6:boxborderw=8"


def info(folder):
    d = json.load(open(folder + '.json'))
    run = d['run']
    n = len([f for f in os.listdir(folder) if f.startswith('f-')])
    return run, n


def caption(tag, run):
    kind = NAMES.get(run['trig']['kind'], run['trig']['kind']) if run.get('trig') else 'かわしが出ない'
    up = run.get('dy') or 0
    where = f'・{up:+.1f} m の段へ' if abs(up) > .5 else ''
    gap = run.get('gap')
    after = '着地から 3 秒たっても追いつかれない' if gap is None else ('着地した時点で、もう噛める距離に追手がいる' if gap < .1 else f'着地から {gap:.1f} 秒で追いつかれる')
    return f'{tag}：{kind}{where}', after


def scene(out, name, old, new, slow):
    (ro, no), (rn, nn) = info(old), info(new)
    n = max(no, nn)
    rate = 15 if slow else 30
    title = TITLES.get(name, name) + ('・1/2 倍速' if slow else '・等速')
    parts = []
    for i, (folder, run, count, tag, color) in enumerate([(old, ro, no, '前', 'white'), (new, rn, nn, '新', '0x9cf5c8')]):
        a, b = caption(tag, run)
        pad = f',tpad=stop_mode=clone:stop_duration={(n - count) / rate + .6:.2f}'
        # 左の欄（かわしの確認）と上の HUD に重ならない位置。
        lines = [text(a + (f'　［{title}］' if i == 0 else ''), 66, 26, color), text(b, 110, 24, color)]
        parts.append(f"[{i}:v]scale=960:540{pad},{','.join(lines)}[v{i}]")
    graph = ';'.join(parts) + ';[v0][v1]vstack=inputs=2[v]'
    tmp = f'{out}.{name}.{"s" if slow else "n"}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(rate), '-i', f'{old}/f-%04d.jpg', '-framerate', str(rate), '-i', f'{new}/f-%04d.jpg',
                    '-filter_complex', graph, '-map', '[v]'] + ENC + [tmp], check=True)
    return tmp


out, pairs = sys.argv[1], sys.argv[2:]
clips = []
for pair in pairs:
    name, rest = pair.split('=')
    old, new = rest.split(':')
    clips += [scene(out, name, old, new, False), scene(out, name, old, new, True)]
lst = out + '.txt'
with open(lst, 'w') as f:
    for c in clips:
        f.write(f"file '{os.path.abspath(c)}'\n")
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out], check=True)
for c in clips + [lst]:
    os.remove(c)
print(out, os.path.getsize(out) // 1024, 'KB')
