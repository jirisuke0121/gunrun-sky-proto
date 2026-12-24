# pool/（素材置き場）

公開版（`index.html`／`canyon.html`）から外した素材の保管場所です。ゲームはここを読みません。`size_check.sh` の容量にも数えません（公開版に含める `assets/` の外にあります）。

置き方は `assets/` と同じです。戻すときは同じパスへ移します。

```
git mv pool/assets/zombie-hoodie.glb assets/zombie-hoodie.glb
```

ファイルを戻しても、読み込みコードは外してあるので自動では使われません。下の「戻すときに直す所」も必要です。

## 中身

| 区分 | ファイル | 約サイズ |
|---|---|---|
| Easy Weapons の武器モデル（Pistol・Shotgun・M4・Rail・Beam・Cluster・Rocket・M79） | `assets/easy-weapons-*.glb`（9個） | 6.5 MB |
| Easy Weapons の銃声・爆発音・装填音（`explosion_4` も 12/24 に外した。爆発は CC0 の `assets/sfx/impact/blast.m4a`） | `assets/sfx/easy-weapons/*` | 3.8 MB |

| 結果画面の使っていない絵（2026-12-01。どのコードからも読まれていなかった） | `assets/challenge-score/panel.webp`・`silver-medal.webp`・`skull-medal.webp`・`star.webp` | 0.28 MB |

| Meshy のはしご・フックの支点・滑車・HG の軽量化前（2026-12-01。`assets/` には三角形を減らした版を出荷） | `assets/meshy-original/*-meshy-low.glb`（4個） | 1.1 MB |

## 戻すときに直す所

- Meshy の4つ（はしご・支点・滑車・HG）：`cp pool/assets/meshy-original/X-meshy-low.glb assets/` で戻る（読み込みコードは同じ）。作り直しは `docs/MODEL_LOD_2026-12-01.md` の手順。

- Easy Weaponsの武器：`enhancements.js`のモデル読み込みと`EASY_FIRE`を再接続する必要がある。SG・SMG・MGは2026-10-28に`assets/`へ復帰済み。`weapon-drops.js`によるステージ内補給で取得し、ホームの武器選択は追加しない。
- 旧Meshyゾンビ4種は 2026-11-24 に `assets/` へ戻した（町の人ゾンビとして Unity ゾンビと混ぜて出す）。
- 2026-11-24 から、大きいゾンビのモデル（Unity標準・町の人4種と遠景用）と近距離の索引は `assets/` に gzip（`*.glb.gz`・`zombie-near-indices.json.gz`）で置き、ゲームが展開して読む（`index.html`／`canyon.html` の `zGz`、`zombie-near.js`）。元のファイルはここ（`pool/assets/`）にある。作り直したら `gzip -9 -n -c pool/assets/X.glb > assets/X.glb.gz`。`tools/build-zombie-near.mjs`・`tools/export-unity-zombie-lod.py` はここの元ファイルを使う。
- 以前のホーム画面は git の履歴（この変更の1つ前のコミット）で確認できます。
