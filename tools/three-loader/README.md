# three-loader.js の作り方（2026-12-20）

`three-loader.js` は `window.T2`（`AnimationMixer`・`Color`・`GLTFLoader`・`LoopOnce`・`LoopRepeat`・`clone`）を置く普通の script。
ゲームはこの 6 つしか使わない（`grep -rhoE "T2\??\.[A-Za-z]+"`）。

- three.js は **r160**（`three-core.js` と同じ版）。
- 前は `three/build/three.module.js` から作っていて、使わない WebGLRenderer など three.js のほぼ全部が入っていた（559 KB）。
  three.module.js は 1 つのファイルなので、esbuild では削れない。
- 今は `three-shim.js` で `three` の名前を `three/src/` の 1 つずつのファイルへ向けて作る（232 KB）。中身は同じ r160 のコード。

```
cd tools/three-loader && npm install && npm run build
```

- `three-shim.js` は GLTFLoader・SkeletonUtils・BufferGeometryUtils が `three` から読む名前（71 個）と、上の 4 つを、`three/src/` の元のファイルから出し直す一覧。three.js の版を上げたら作り直す。
- 作ったら `node bench/human-running.test.cjs` と、モデルが全部読めるかを見る（`docs/SIZE_CANDIDATES_2026-12-20.md`）。
