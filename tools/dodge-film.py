#!/usr/bin/env python3
"""Encodes the frames from tools/dodge-film.cjs into one MP4 (960x540, 30 fps, H.264).
For each move: the player's view at real speed (from 0.5 s before the bite to 1.5 s after landing), then the side view at
1/2 speed around the move. A caption names the move and the view; the last line of each side view gives the measured gap.
  python3 tools/dodge-film.py [OUT]   (OUT=browser-evidence/dodge-film)"""
import json, os, subprocess, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else 'browser-evidence/dodge-film'
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
NAMES = {'wall': '壁キック宙返り', 'crowd': '群れ（頭を踏む）', 'chain': '足がかり ×3（倒立越え → 頭 → 頭）', 'over': '倒立越え（正面から）', 'kick': '蹴って後方宙返り（横から）',
         'roll': '飛び込み前転（後ろから）', 'slide': 'スライディング'}
ENC = ['-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30']


def text(s, y, size=30):
    s = s.replace(':', r'\:').replace("'", r"\'")
    return f"drawtext=fontfile={FONT}:text='{s}':x=24:y={y}:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=10"


def scene(name, pattern, start, count, captions):
    tmp, final = f'{OUT}/_scene_{name}.tmp.mp4', f'{OUT}/_scene_{name}.mp4'
    vf = ','.join(['scale=960:540'] + [text(c, 24 + i * 52, 30 if i == 0 else 24) for i, c in enumerate(captions)])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-start_number', str(start), '-i', pattern,
                    '-frames:v', str(count), '-vf', vf] + ENC + [tmp], check=True)
    os.replace(tmp, final)
    return final


scenes = []
for kind in ['wall', 'crowd', 'over', 'kick', 'roll', 'slide', 'chain']:
    meta = f'{OUT}/{kind}.json'
    if not os.path.exists(meta):
        continue
    d = json.load(open(meta))
    log, run = d['log'], d['run']
    trig = next((i for i, l in enumerate(log) if l[1]), None)
    if trig is None:
        continue
    land = next((i for i in range(trig, len(log)) if not log[i][2]), len(log) - 1)
    chosen = 'chain' if kind == 'chain' else run['trig']['kind']
    nf = len([f for f in os.listdir(f'{OUT}/{kind}') if f.startswith('f-')])
    a = max(0, (trig - 30) // 2)
    scenes.append(scene(f'{kind}_f', f'{OUT}/{kind}/f-%04d.jpg', a, nf - a,
                        [f'{NAMES.get(chosen, chosen)}　プレイ画面（等速）']))
    s0 = max(0, trig - 24)
    s1 = min(len(log), land + 40)
    gap = run.get('landed') or {}
    hurt = run.get('hurt')
    note = f"着地時いちばん近い追手 {gap.get('near', 0):.1f} m"
    note += f"／その場で止まると {hurt - run['trig']['t']:.1f} 秒後に噛まれる" if hurt else '／その後も噛まれず'
    scenes.append(scene(f'{kind}_s', f'{OUT}/{kind}/s-%04d.jpg', s0, s1 - s0,
                        [f'{NAMES.get(chosen, chosen)}　横から（1/2倍速）', note]))

lst = f'{OUT}/_scenes.txt'
with open(lst, 'w') as f:
    for s in scenes:
        f.write(f"file '{os.path.abspath(s)}'\n")
tmp, final = f'{OUT}/auto-dodge-film.tmp.mp4', f'{OUT}/auto-dodge-film.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', tmp], check=True)
os.replace(tmp, final)
print(final)
