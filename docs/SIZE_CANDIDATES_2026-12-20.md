# 容量の削減候補（2026-12-20）

本人：「容量ないなら、削減候補洗い出して」。スマホのトップ掲載 20MB に対して 19.83 MB（99%）。洗い出しだけで、まだ何も消していない。

| # | 何を | 減る量 | 危なさ | 中身 |
|---|---|---|---|---|
| 1 | 未圧縮の .glb 14 個を .glb.gz に | 約 0.53 MB | 低 | 銃・道具・はしご・手袋・ゾンビの軽い版など。`gz-unpack.js` の仕組みがすでにある。見た目は同じ |
| 2 | `zombie-base.js` の base64 埋め込みを `.glb.gz` に | 約 0.36 MB（531 → 175 KB） | 低〜中 | base64 は 3 割増し。読み込みを 1 つ非同期にする |
| 3 | 予備の人間モデル `assets/human-gunrun.glb` を消す | 約 0.46 MB | 低 | 動く人間（`human-gunrun-animated.glb.gz`）が読めなかったときだけ使う予備（`human-view.js` 150 行目） |
| 4 | 寺のホームの絵 `assets/lobby/temple.webp` | 約 0.16 MB | 低 | 12/13 から寺のホームは通らない。`temple.html` を直接開いた時だけ |
| 5 | `three-loader.js` の three.js 二重読み込みを 1 本に | 約 0.45 MB（推定） | 中〜高 | `three-loader.js`（546 KB）と `three-core.js`（473 KB）が、それぞれ three.js 本体を丸ごと持っている（どちらにも `WebGLRenderer=` がある）。ローダーだけを作り直す。全モデルの読み込みに関わる |
| 6 | 銃声・爆発の FLAC 30 本を圧縮音（AAC か Opus）に | 約 0.95 MB（1.2 MB → 0.25 MB） | 決まりの変更 | 今は「効果音は可逆の FLAC」の決まり（`docs/AUDIO_FLAC_2026-11-13.md`）。聞き比べが要る |
| 7 | BGM を 96 → 64 kbps に | 約 0.43 MB | 中 | 1.29 MB。聞き比べが要る |

- **決まりを変えずにできる 1〜4 で 約 1.5 MB**（99% → 約 92%）。5 まで入れて 約 2 MB。6・7 まで入れて 約 3.4 MB。
- 言語パック（5 言語で 約 0.6 MB）は選んだ 1 つしか読まないが、`size_check.sh` は全部を数える。測り方の問題で、消す物ではない。
- 測り方：`size_check.sh` は出荷する全ファイルの合計。CrazyGames の SDK を入れた場合は「ゲーム開始までのダウンロード量」なので、実際はもっと少ない。

## 12/20 夜：1〜4 を入れた（本人「進めて」）
- **19.83 MB → 18.36 MB（スマホのトップ掲載 20MB の 99% → 92%、残り 1.64 MB）**。見た目・動き・遊びの決まりは同じ。元のファイルは全部 `pool/assets/` に残した。
- 1：14 個を `.glb.gz` に。コードの名前は `.glb` のまま、`zombie-base.js` が `T2.GLTFLoader` の `load` に 1 か所で手を入れ、一覧（`window.SKY_GZ_GLB`）の物だけ `.gz` を取って `gz-unpack.js` で展開する（配信側が展開済みでも・DecompressionStream が無くても読める）。**新しい .glb を足すときは .glb.gz にしてこの一覧に足す。**
- 2：骨格は `assets/zombie-base.glb.gz`。`zombie-base.js` が取りに行き、ページは `window.__ZGLB_P` を待って読む（読めたら `body[data-sky-zombie-base=ready]`）。この骨格は Unity ゾンビが読めなかったときの代わりの体にだけ使うので、少し遅れて届いても遊びは変わらない。
- 3：予備の人間は無くし、動く人間の読み込みが失敗したら 1 回だけキャッシュを使わずに取り直す（2 回とも失敗なら、これまでどおり「人物を読み込めませんでした」）。
- 4：寺のホームの背景は、マップ一覧の寺の止め絵（`assets/lobby/post/temple.webp`）。
- 確かめたこと：3 ページ（旧市街・寺・入門）で、全モデルが読める・404 なし・エラーなし・骨格が読める、動く人間の 1 回めの失敗から取り直せる・2 回めは今までのエラー表示、`bench/*.test.cjs` 110 本、`start-readiness`・`map-go`・`home-map-post`・`start-unarmed`・`combat-feedback`・`ranked-spots`・`skill-tree` のブラウザ検査。
- 残りは 5（three.js の二重読み込み）・6（効果音の圧縮）・7（BGM）。
