#!/bin/sh
# ホームの絵 4 枚を描き直す：pip install bpy opencv-python-headless OpenEXR scipy →  sh promo/keyart/build.sh [harbor castle star jungle]
# W=640 S=24 で下描き（1 枚 1〜2 分）、既定は 1920・64（2 コアで 1 枚 5〜10 分）。仕上げだけなら python3 <名前>_c.py
cd "$(dirname "$0")" && mkdir -p out
for x in ${@:-harbor castle star jungle}; do W=${W:-1920} S=${S:-64} python3 $x.py && python3 ${x}_c.py; done
python3 - <<'P'
from PIL import Image; import os
for a, b in (('harbor', 'place-sea'), ('jungle', 'place-ruins'), ('castle', 'old-town-chase'), ('star', 'place-stars')):
    if os.path.exists(f'out/{a}.png') and Image.open(f'out/{a}.png').width == 1920: Image.open(f'out/{a}.png').convert('RGB').save(f'../../assets/lobby/{b}.webp', quality=78, method=6)
P
