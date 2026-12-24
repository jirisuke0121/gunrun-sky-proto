#!/usr/bin/env python3
"""Ships the chosen impact sounds. Usage: python3 tools/pick_impact_sfx.py CANDIDATE_DIR glass=a blast=c shock=a hook=a
CANDIDATE_DIR is the output of tools/build_impact_sfx.py. Copies the picks to assets/sfx/impact/ under their game names, encodes them
with tools/sfx_to_aac.py (masters go to pool/) and prints the playback gain each one needs for the loudness in impact-sfx.js."""
import shutil, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import bilinear, lfilter
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / 'assets/sfx/impact'
TARGET = {'glass': -21, 'blast': -14.7, 'shock': -18.5, 'hook-fire': -23, 'hook-reel': -32, 'hook-end': -29}   # dB(A), loudest 100 ms
def loudest(path, sr=48000):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
    w = [2 * np.pi * f for f in (20.598997, 107.65265, 737.86223, 12194.217)]
    den = np.polymul(np.polymul([1, 2 * w[3], w[3] ** 2], [1, 2 * w[0], w[0] ** 2]), np.polymul([1, w[2]], [1, w[1]]))
    b, a = bilinear([w[3] ** 2 * 10 ** (1.9997 / 20), 0, 0, 0, 0], den, sr)
    y = lfilter(b, a, np.r_[x, np.zeros(sr // 10)]); c = np.cumsum(np.r_[0, y * y]); n = sr // 10
    return 20 * np.log10(np.sqrt((c[n:] - c[:-n]) / n).max())
src, picks = Path(sys.argv[1]), dict(a.split('=') for a in sys.argv[2:])
OUT.mkdir(parents=True, exist_ok=True)
for kind, letter in picks.items():
    for part in (('_fire', '_reel', '_end') if kind == 'hook' else ('',)):
        shutil.copy(src / f'{kind}_{letter}{part}.flac', OUT / f'{kind}{part.replace("_", "-")}.flac')
subprocess.run([sys.executable, str(ROOT / 'tools/sfx_to_aac.py'), str(OUT)], check=True)
for f in sorted(OUT.glob('*.m4a')): print(f'{f.stem:10} {f.stat().st_size:6} B   gain {10 ** ((TARGET[f.stem] - loudest(f)) / 20):.3f}')
