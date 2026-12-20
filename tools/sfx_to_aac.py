#!/usr/bin/env python3
"""Shipped sound effects: FLAC (lossless master) -> AAC 96 kbit/s in .m4a (12/21, owner's choice after a blind listening test).
Usage: python3 tools/sfx_to_aac.py [dir ...]   (default: assets)
For every *.flac under the given folders: encode .m4a next to it (ffmpeg's AAC, 96 kbit/s, same rate and channels),
check that it decodes no shorter than the master (-1 ms) and at most one AAC frame longer (the encoder pads the tail with silence) and that it is not shifted in time (cross-correlation lag within 1 ms;
the mp4 edit list hides the encoder's leading silence. A threshold onset would count AAC's pre-echo as a shift), then move the FLAC to pool/<same path> as the master.
To change a sound: build the WAV, run tools/wav_to_flac.py on it, then this script. Needs ffmpeg and numpy.
BGM (assets/music) is not touched: it is AAC already."""
import shutil, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE_KBPS = 96

def pcm(path):
    info = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels',
                           '-of', 'csv=p=0', str(path)], capture_output=True, text=True, check=True).stdout.strip().split(',')
    rate, ch = int(info[0]), int(info[1])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(ch), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, ch), rate

def lag(a, b):
    a, b = a.mean(axis=1), b.mean(axis=1)
    n = min(len(a), len(b), 8000) - 200
    return int(np.argmax([np.dot(a[100:n], b[100 + k:n + k]) for k in range(-100, 101)])) - 100

def main(dirs):
    before = after = count = 0
    for d in dirs:
        for flac in sorted(Path(d).rglob('*.flac')):
            m4a = flac.with_suffix('.m4a')
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(flac), '-map', '0:a:0', '-c:a', 'aac', '-b:a', f'{RATE_KBPS}k',
                            '-movflags', '+faststart', str(m4a)], check=True)
            a, rate = pcm(flac); b, rate_b = pcm(m4a)
            if rate != rate_b or not (-rate / 1000 <= len(b) - len(a) <= 1024) or abs(lag(a, b)) > rate / 1000:
                m4a.unlink(); print('MISMATCH, kept FLAC:', flac, len(a), len(b), lag(a, b)); sys.exit(1)
            before += flac.stat().st_size; after += m4a.stat().st_size; count += 1
            master = ROOT / 'pool' / flac.resolve().relative_to(ROOT)
            master.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(flac), master)
    print(f'{count} files: {before/1024:.0f} KB FLAC -> {after/1024:.0f} KB AAC {RATE_KBPS}k (saved {(before-after)/1024:.0f} KB); masters in pool/')

if __name__ == '__main__':
    main(sys.argv[1:] or [str(ROOT / 'assets')])
