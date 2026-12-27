# ホームの絵（4 枚）

難易度ごとの場所の絵を Blender（`bpy`・Cycles）で組んで描く。素材は、ゲームの人物と、ここで組んだ形だけ（外の絵・写真・モデルは使わない）。

- 描く：`pip install bpy opencv-python-headless OpenEXR scipy pillow` → `sh promo/keyart/build.sh [harbor castle star jungle]`。`assets/lobby/` の webp まで書き出す。`W=640 S=24` で下描き。
- `harbor`＝港町（`place-sea`）・`jungle`＝密林（`place-ruins`）・`castle`＝雲の城（`old-town-chase`。初回カードにも出る）・`star`＝星空（`place-stars`）。
- `<名前>.py` が形と光、`<名前>_c.py` が空・もや・にじみ・色。仕上げだけなら後ろの方だけ回す。`kit.py`・`parts.py`・`comp.py`・`noise2.py` は共通。`CROP='(x0,x1,y0,y1)'`（下から数えた割合）で一部だけ描ける（星空）。
- **4 枚とも、カメラ・人物の位置・光の中心は同じ**（切り替えたとき、場所だけが変わって見える）。動かすなら 4 枚とも。
- 人物：`promo/covers/stage-shot.cjs` を `EXPORT=1 DIFF=easy SEED=7` で回して姿勢を書き出し、`python3 dilate.py <フォルダ>` で `bodies/` へ。
- 同じ高さの面を重ねない（重なった所が真っ黒になる）。
- 絵を替えたら `boot-cover.js` の `PLACES`・`home-focus.js`・`onboarding.js`・各ページの先読みの `?v=` を上げる。**この番号にハイフンを入れない**（`tools/preload-hints.py` が読めず、先読みが古いまま残る）。
