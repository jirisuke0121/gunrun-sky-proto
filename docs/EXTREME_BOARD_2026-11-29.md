# 超ベリーハードの専用ランキング（2026-11-29）

## 何が起きていたか（「ランキングに登録・表示されない」）
- D1 の記録（11/21〜11/29）を見ると、本番のプレイはほぼ全部が **超ベリーハード（`extreme`）**。v16 の記録 13件はすべて `rankingEligible=0`。
- Worker は `ranked-rules.js` の `eligible()` で `easy/normal/hard` だけを順位対象にしていたため、超ベリーハードは**保存はされるが順位には一度も入らない**。
  得点の計算自体は正しい（12件を Worker と同じ式で検算して一致。最高 4,253 点は、ハード扱いなら共通ランキングの1位相当）。
- 一方、画面は超ベリーハードでも「全難易度共通」の順位表を開いていた（`rankingDifficulty('extreme') === 'all'`）。
  自分の記録が入らない表を見せるので、「登録されない・表示されない」に見えていた。
- さらに 11/28 の v16（開幕パラグライダー）で版が上がり、v16 の全難易度共通の順位表はまだ0件（イージー〜ハードのv16の記録が届いていない）。これは仕様どおり。

## 直したこと
- 超ベリーハードに**専用の順位表**（`difficulty=extreme`）。全難易度共通（イージー〜ハード）には混ぜない。
  - `ranked-rules.js`：`shared`（easy/normal/hard）、`separate`（`{ extreme: 'hard' }`）、`scoreAs(id)`。`eligible()` は extreme も受ける。
  - `server/worker.js`：extreme は**今の版（v16）からだけ**順位対象。得点はハードの倍率（×1.2）で検算（`scoreAs`）。`GET /` に `separateBoards: ["extreme"]`。
    `/ranking` と `/ghosts` は今の版で `difficulty=extreme` を受ける（古い版では 400）。
  - `challenge-difficulty.js`：`rankingDifficulty('extreme') = 'extreme'`。自己ベスト・ゴーストの保存先は前から extreme 専用なので変わらない。
  - `ranking.js`：区分に「超ベリーハード（試作）」。超ベリーハードで遊ぶとホームもリザルトもこの表を開く。
    Worker が古い（extreme を 400 で返す）間は「サーバーの更新後に表示されます」と出す（エラーにしない）。
  - `onboarding.js`：2回目以降の名前入力の対象に extreme を足した（順位表に名前が出るため）。
  - 文言：「ランキング対象外」→「専用ランキング」（ホームの難易度・セレクト・倍率の行）。6文言を5言語のパックに追加（id 979〜984）。
- ルール・点数・出現・ゾンビの挙動は変えない。共通ランキングの対象と版（v16）も変えない。

## 反映の順番（Worker が先）
1. `cd server && npx wrangler deploy` → `GET /` の `build` が `2026-11-29-extreme-board-v1`、`separateBoards` が `["extreme"]` になったことを確認。
2. Worker 更新前に届いた v16 の超ベリーハード 12件を順位対象にする（検算済み・1回だけ）：
   `npx wrangler d1 execute gunrun-runs --remote --file=extreme-board-backfill.sql`（戻し方はファイル先頭）。
3. Pages（`main`）へ反映。

## 検査
- `bench/extreme-board.test.cjs`（新規）：有効な extreme は専用の表に載る／ノーマルの倍率の extreme は弾く／v15 の extreme は対象外／共通の表に出ない／古い版で `difficulty=extreme` は 400／ゴーストの問い合わせが通る。
- `bench/shared-score.test.cjs`：「試作は順位対象外」を「専用の表に載り、共通の表には出ない」に更新。
- ブラウザ：超ベリーハードを選んだホームで、区分が「超ベリーハード（試作）」になり専用の表を読む。古い Worker（400）では更新待ちの文言。
