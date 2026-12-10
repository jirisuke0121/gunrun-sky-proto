# 素手で始める・ハンドガンも拾う・自動射撃は廃止（2026-12-10）

## 本人の判断

- 「開始時ってハンドガン不要では。ハンドガンも拾うアイテムにした方がコンセプトに合うのでは」
- 「自動射撃ではなく、射撃ボタンで射撃の方がいいのでは。自動エイムはデフォルトで良い」
- 「ランキング版は変えない」

## 入れたもの

| 何 | どこ | 戻し方 |
|---|---|---|
| 素手（ナイフだけ）で始める。開幕の武器箱に **HG の箱を 1 つ** 足す（桃色の柱）。拾うと今までと同じ 装填 8／予備 24 | `weapon-drops.js`（`seedOpening`・`openingHandgun`） | `?startGun=1` |
| 素手の間は自動の爆破（樽）も出ない | `blast-barrels.js`（`startAuto`） | 同上 |
| 一時停止・再開でも銃は戻らない | `challenge-difficulty.js`（`applySettings`） | 同上 |
| PC（マウス視点）は手動射撃が既定。照準は自動のまま。スマホは**選べる**が既定は自動射撃（画面の向きへ倒す既定の操作でも選べる） | `manual-fire-option.js`（保存は `'1'`＝手動／`'0'`＝自動、`?manualFire=0|1`） | 操作設定の「手動で撃つ」 |
| 操作の表示が銃の有無・手動に合わせて変わる（`射撃`） | `enhancements.js`（`setHints`）、`tools/i18n`（5 言語） | — |

## ランキングの版は変えていない

- `ranked-rules.js` の固定設定（`gunOn: true`・`reserveAmmo: 24`）はそのまま。記録の `challenge.fixedSettings` は `begin()` の時点（開幕の前）の写しなので `gunOn: true` のまま、`skyRankedRules.eligible` も true（`bench/start-unarmed-browser.cjs` で確認）。
- 素手になるのは `U.gunOn` を実行中だけ `false` にするため（`weapon-drops.js` の `unarmed()` が真のあいだ、`applySettings` が `gunOn` を書き戻さない）。メニューに戻ると元に戻る。保存される設定（`settingsForStorage`）には入らない。
- **同じ版の中で、素手で始まる記録と、銃を持って始まった古い記録が混ざる**。分けたければ版を上げる（Worker が先）。本人の判断。

## 素手になる条件（安全側）

- 開幕（輸送機 → 降下。`paraglider-opening.js`）があって、HG の箱が置けたときだけ。開幕が無い所（自動テスト・`?start=default`・`?paraglider=0`・練習場・入門・ミッション）は今までどおり銃を持つ。
- HG の箱は、待っている追手が一番薄い所のうち、降下の中心から 34 m 以内。ほかの 3 つの箱（MG・SMG・SG）とは 12 m 以上離す。

## 測ったこと・測っていないこと

- 開幕の箱の位置（旧市街・ノーマル・12 通りの乱数、降下は操作せずすぐ離した場合）：いちばん近い箱は着地点から中央値 18.4 m、着地点の 10 m 以内の追手は中央値 0 体。HG の箱は中央値 41 m（28〜46 m）で、いちばん近いのは 12 回中 1 回。操作せず離した降下は実際より遠くへ着くので上限の目安（降下中は時計も追手も止まっていて、箱の柱が見えて操縦できる）。
- **測っていない**：①降下を操縦して箱へ着けた場合の素手の秒数、②手動射撃での弾の持ち（`diagnostics.gun`）、③手動射撃で「止まって撃つ」が 2 分持つ場所が増えないか（自動で測った数字は手動より強いので悪化はしないはずだが、数字は無い）、④スマホの既定を手動にすること（親指の模型 `bench/control-model.cjs` は向きの操作の比較で、射撃ボタンは測れない。右手はジャンプとスキルで忙しいので、実機の PlaytestCloud で見る）、⑤寺。
- 自動テスト・検査ツールは自動射撃のまま動く（既定の手動射撃は自動操作のブラウザでは出ない。`?manualFire=1` で手動）。

## 検査

- `node bench/start-unarmed-browser.cjs`：素手で始まる／箱が 1 つ／記録の固定設定が `gunOn: true`・ランキング対象のまま／一時停止でも銃が戻らない／撃たれない／HG を拾うと 8＋24／クリックで 1 発／`?startGun=1`／開幕なしは銃のまま。
- 通した：`paraglider-opening.test`・`auto-fire-gate.test`・`survival-score.test`・`record-integrity.test`・`shared-score.test`・`i18n-packs.test`、ブラウザ `player-clarity`・`easy-controls`。
- 直したもの：`challenge-difficulty.js` の `applySettings` で `else if` の付け先を間違えかけて `shared-score.test` が落ちた（直して通過）。

## 追記（同日）：スマホで選べるようにした・射撃ボタンが出ない不具合を直した

- スマホは「画面の向きへ倒す」既定の操作でも「手動で撃つ」を選べる（照準が自動なので、要るのは右下のボタンだけ）。**既定は自動射撃のまま**。
- **直したもの**：手動射撃のスマホのボタン（`#tFire`）は、ページの HUD 更新（`Av`）が毎フレーム `hidden = true` に戻していたので、出てもすぐ消えていた。HUD の式に `window.skyManualFire?.fireButton` を足した（`index.html`・`canyon.html`・`temple.html`。`make-page.cjs` は canyon から作るので同じ）。
- 素手の間、スマホには「ナイフ」ボタンが出る（もとからある挙動）。HG を拾って手動にしていると射撃の絵のボタンに替わる。
- `bench/start-unarmed-browser.cjs` の 4 番：844×390 のスマホで、ナイフのボタン → HG → 射撃ボタン（76×76）、ほかの 3 つのボタンと重ならない、タップで 1 発。通過（旧市街・寺）。

## 追記 2（同日）：自動射撃は廃止

- **本人**：「いやいや、自動射撃は廃止する。だって、射撃なくても逃げることはできるから。それでよければ公開」。
- 実際に遊ぶ人は、PC・スマホ・どの操作・入門コースでも手動で撃つ（PC は左クリック、スマホは右下の射撃ボタン。照準だけ自動）。「手動で撃つ」の設定項目は無くなった（`#manualFireOption` は隠したまま）。自動のナイフは残す。
- 自動操作のブラウザ（検査・測定の道具）は自動射撃のまま（`?manualFire=1` で手動）。`?manualFire=0` は人でも自動射撃（開発用）。`auto-fire-gate.js` はそのためだけに残る（消さない：`bench/auto-fire-ammo-browser.cjs`・止まって撃つの測定が使う）。
- 旧 `bench/manual-fire-browser.cjs`（選択式の検査）は消した。`bench/start-unarmed-browser.cjs` が PC・PC のかんたん操作（自動カメラ）・スマホで「自分では撃たない・押すと 1 発」を見る。
- **居座りの測定について**：`tools/camp-scan.cjs`・`bench/camp-rush*.cjs` は自動射撃で測った数字。実際の遊びは手動になるので、止まって撃つだけで 2 分持つ場所は、人が押し続けない限り増えない（弾が尽きるのも早い）。手動の数字は未測定。
- 変えていないもの：ランキングの版・追手の数と速さ・弾の数。


## 素手の姿勢（12/10 夜）

本人「武器持ってないのに、武器構えてるモーションのままになってる」。原因は、立ち（idle）・歩き・横／後ろ走りの元のクリップが全部 `*_Weapons_Up`（銃を構えた姿勢）で、銃を外しても姿勢はそのままだったこと。`human-view.js` で `U.gunOn` が false の間だけ、立ちはジャンプの最初のコマ（腕を下ろした立ち。`unarmedIdle` を実行時に作る）、動きはどの向き・速さでも `parkourRun`（腕を振る走り）にし、体は進む向きへ向ける（真後ろへ動くときも）。見た目だけ。`?unarmedPose=0` で前。確認：立ち＝`jump_000`、前・後ろ・左へ動く＝`parkourRun_*`（`?unarmedPose=0` は `idle_*`・`runBack_*`・`runLeft_*`）。`bench/human-view-running.test.cjs`・`human-running-browser.cjs` は通る。実機での見え方（歩きの足の運び）は未確認。
