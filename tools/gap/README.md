# tools/gap — 跳び移りの測定

設計書：`docs/GAP_LEAP_2026-12-24.md`。実ゲームのページを自動操作のブラウザで開き、**追手のいない町**で、縁と行き先を調べて、入力を変えて走らせる。
結果は `tools/gap/out/` に出る（リポジトリには入れない）。12/24 に測った結果は `data/` にある。

同じフォルダの別の道具（決め技の設計書 `docs/GAP_TRICK_2026-12-24.md` の物）：`scan.cjs`＝決め技の測定（17 章）、`shots.cjs`・`spots.json`＝決め技の連続写真（15・16 章）。**この README の地形の洗い出しは `sites.cjs`**。

## 流れ

1 マップ 約 60 分（12/24：2 コアの機械で 2 マップを並べて、旧市街 64 分・寺 55 分。並べるときは `PORT=` を変える）。`town`＝旧市街（`index.html`）、`temple`＝寺。

```
node tools/gap/sites.cjs town      # 1) 地形：縁の点 × 16 方向 → 場所（縁と着く床の組）        out/sites-town.json
node tools/gap/gadgets.cjs town    #    仕掛けと場所の名前（図に使う）                          out/gadgets-town.json
node tools/gap/sim.cjs town        # 2) 場所ごとに、入力を変えて走らせる（いちばん長い）          out/sim-town.json
node tools/gap/recheck.cjs town    # 3) 「深く落ちた」走りを、踏み切った所からの落差で見直す       out/recheck-town.json
node tools/gap/chains.cjs town     # 4) 前を押すだけで続く区間                                 out/chains-town.json
node tools/gap/walk.cjs town 60    # 5) 押さない人の模型（20 秒 × 60 回 × 7 設定。戻り・輪の先回りも切って開く）  out/walk-town.json
node tools/gap/zcheck.cjs town     # 6) 追手も渡れるか（道のり）                               out/zcheck-town.json
node tools/gap/brake.cjs town      # 7) 行き先が直前で消えても、縁で止まれるか                   out/brake-town.json
SAVE=trick QUERY='&gapTrick=1' ONLY=lip,e1 node tools/gap/sim.cjs town   # 8) 本物の決め技で、手で押す 2 通り（設計書 4.12）  out/trick-town.json
node tools/gap/falls.cjs           # 実プレイの落下を、当時の地図に当てる（旧市街だけ）           out/falls-old.json
node tools/gap/jumps.cjs           # 実プレイのジャンプを、当時の地図に当てる                    out/jumps-old.json
python3 tools/gap/stats.py         # 集計                                                    out/stats.json
python3 tools/gap/report.py        # 図と一覧のページ                                          out/pub/index.html
python3 tools/gap/doc.py           # 設計書（数字を入れ直す）                                   out/GAP_LEAP_2026-12-24.md
```

- `LIMIT=30 node tools/gap/sim.cjs town`：先頭 30 か所だけ（道具の確かめ）。`FROM=500 LIMIT=20`：500 番めから 20 か所。`EVERY=5`：5 か所に 1 つ（切り替えの効き目を抜き取りで見る。12/24 は `QUERY='&vault=0' EVERY=5` で乗り越えの技あり・なしを比べた）。
- `QUERY='&vault=0' node tools/gap/sim.cjs town`：URL に切り替えを足す（全部の `.cjs` に効く）。
- `OUT=/tmp/gap-b node tools/gap/sim.cjs town`：結果の置き場所を変える（`.cjs` も `.py` も同じ）。先に `sites-<マップ>.json` をそこへ作る（か、写す）。
- `ONLY=r0,r15,r-15,r30,r-30 node tools/gap/sim.cjs town`：その入力だけ走らせて、前の結果に足す。**足した後は `recheck.cjs` をやり直す。**
- `REOPEN=120`（既定）：`sim.cjs` は 120 か所ごとにページを開き直す（開いたままだと重くなる。結果は変わらない）。
- 地図を変えたら 1) からやり直す（場所の番号が変わる）。
- **走らせている間は `page.js`・`lib.cjs` を書き換えない**（`sim.cjs` は開き直すたびに `page.js` を読む。途中から別の決まりで走ることになる）。

## 同じ結果になる（12/24 に直した）

同じ版のゲームなら、**いつ・どの順番で・何回走らせても、1 本も違わない**。

- 仮想の時計（`tools/loop-bot/steady.cjs`・`virtual-clock.js`）。時間は、進めたコマの分だけ進む。機械が混んでいても同じ。
- 走りごとに、ゲーム自身の「最初から」（`startGame`）を通してから走者を置く（`page.js` の `place`）。前の走りの世界（扉・武器箱・体の覚え）を持ち越さない。
- 乱数は毎回同じ列。DASH の輪・ジャンプ弾・武器箱は出さない（拾った走りだけ速くなる、を無くす）。
- 道具の側の覚え（跳ぶ予定・縁のブレーキを切る印）も、走りごとに消す。

直す前は、走らせる順番で結果が変わった（寺の何も無い縁で 1,416 本中 105 本）。確かめ方と数は、設計書の冒頭。

**前の結果と比べる**

```
python3 tools/gap/base.py unpack /tmp/gap-base        # 12/24 の結果（data/base-2026-12-24/）を広げる
python3 tools/gap/compare.py /tmp/gap-base             # それと out/ を、場所ごと・入力ごとに比べる（違った走り・仕分けが変わった場所）。違いがあれば終了コード 1
python3 tools/gap/compare.py /tmp/a /tmp/b             # 2 つのフォルダを比べる。RAW=1 で recheck の見直しを入れない（recheck が片方に無い時は自動）・LIST=100 で書き出す件数
```

足場・仕掛け・跳び方を変えた後は、`sites.cjs` → `sim.cjs` → `recheck.cjs` を回して `compare.py`：**違った走りは、全部が変更のせい**（測るたびの揺れは無い）。1 件ずつ理由を言えること。

道具（`page.js`・`sim.cjs`・`lib.cjs`）を直したら、同じ結果になるかを確かめ直す：同じ所を 2 回（`FROM=0 LIMIT=40` を 2 つのフォルダへ）・途中から（`FROM=20 LIMIT=20`）・別の測定と同時に。`compare.py` が 0 本になること。

## 入力の名前（`sim.cjs`）

| 名前 | 中身 |
|---|---|
| `none` | 押さない（自動も切）。歩いて進める所・止まる所を分ける |
| `auto` `a15` `a-15` `a30` `a-30` | 今の自動（`flow-feel.js`、12/22）を全員に。±15°・±30° ずらして入る |
| `lip` `e1` | 手で押す：縁の 0.25 m 手前／1 m 手前 |
| `fast` | 縁で 7.5 m/s にして、ふつうに跳ぶ |
| `plan` | 手で縁から押す＋着く所を決める（ふつうの高さの弧） |
| `q0` `q±15` `q±30` | 案 A：走るだけ・ふつうの高さの弧（仕掛け・梁の決まりなし） |
| `r0` `r±15` `r±30` | **案 B：走るだけ・走りの速さの弧＋仕掛けの道・途中の梁を避ける（設計書の本体）** |
| `j12` `j03` | ジャスト：縁の 1.2 m／0.3 m 手前で押す（決め技の簡易な試作。速さだけ） |

## 結果の言葉（`why`）

`cross` 決めた床に着いた／`level` 同じ高さの別の床／`lower` 3.2 m までの下の床／`up` 上の床／`deep` 3.2 m より深い／`void` 町の外（9 m 以上落ちた・落下の数が増えた）／`stay` 縁で止まった／`gadget:*` 仕掛けに乗った／`walked`・`walk` 歩いて進んだ／`no-runup` 助走が取れない。

- `deep`・`void`・`air` は、`recheck.cjs` が長めに走らせ直して、**踏み切った所からの落差**で付け直す（段を歩いて降りてから跳んだ走りを、落下と数えないため）。`classify.py` がそれを読む。
- 何も無い縁（`sim-*.json` の `voids`）の `stay` には、縁に沿って先へ進んだ走りも入る（宙に出ていない・高さが同じ。`endAlong` が 1 m より大きい物）。

## 仕分け（`classify.py`）

G＝走るだけで渡る／B＝走るだけで降りる（どちらも `r0` で着いた）／Y＝押して渡る・降りる（`r0` は止まる・`lip` か `plan` は着く）／O＝届かない／X＝数えない（`none` で進める・助走が取れない）。

## 12/24 の結果（`data/`）

- 版：`sim` などは main `06f9f39`（`0ad2df2`・`fc6e17d` でも、10 か所に 1 つの抜き取りで同じ）。`trick` は `fc6e17d`（`?gapTrick=1`）。
- `base-2026-12-24/*.json.gz`：測ったままの結果（`sites`・`gadgets`・`sim`・`recheck`・`chains`・`walk`・`zcheck`・`brake`・`trick`・`falls`・`jumps`）。`base.py unpack <フォルダ>` で広げると、`OUT=<フォルダ> python3 tools/gap/stats.py` から先（集計・ページ・設計書）を、ブラウザなしで作り直せる。
- `stats-2026-12-24.json`：集計（設計書の数字の元）。
- `sites-<マップ>-2026-12-24.csv`：場所の一覧。縁の位置・向き・幅・高さの差・仕分け・入力ごとの結果。`r0_*` は、案 B がまっすぐ入った時に決めた向き（寄せた角度）と着く点。`zombie_path` は追手の道のり。
- `falls-y8.txt`・`jumps-y8.txt`：実プレイの位置。
- 測り直したら `python3 tools/gap/stats.py && python3 tools/gap/base.py pack <日付>` で `data/` に置く。

## 本番の部品ができたら

走るだけの跳びは、決め技の `planGap`（`gap-trick.js`）を元に作る（設計書 5.1・5.4）。できたら、`page.js` の `propose2`・`after2`（試作）の代わりに本物を呼ぶ入力を `sim.cjs` に足し、`r*` と同じ表を出す。決め技は、もう本物で走らせられる（上の 8）。合格の線は設計書の 8 章。

## 注意

- `page.js` の試作（`PROP`・`P2`）は、エンジンの外から毎コマ速さを直す**測るための写し**。本番のコードではない。
- 実プレイの位置（`data/*.txt`）は D1 から 1 回だけ抜いた物（位置・向き・速さだけ）。道具は D1 を読まない（読み取りは 1 日 500 万行まで。AGENTS.md 1 章）。ページから外への通信は、開く部品（`tools/temple/harness.cjs`）が全部その場で返す＝記録サーバーへは何も送らない。
- 追手は入れていない。逃げ切りやすさは `tools/chase-respite.cjs`・`tools/loop-bot/` で別に測る。
