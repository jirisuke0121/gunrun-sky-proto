## 2026-12-28：itch.io からの記録を受ける

許可一覧（`ALLOWED_ORIGINS`）に `https://*.itch.zone`（itch.io のゲームが動く枠のドメイン。itch.io 自体は要らない）、記録の `source` に `itch` を足した（`/telemetry`・`/runs` の集計・管理画面の絞り込み）。DB スキーマ変更なし。`GET /` の `build` は `2026-12-28-itch-origin`。**itch.io へ公開する前に Worker を更新する。**検査 `node bench/origins.test.cjs`・`node bench/itch-browser.cjs`。

## 2026-12-29：素手のランも順位に入る（build `2026-12-29-bare-ranked`）

12/10 から素手で始まり、銃は拾う物になったのに、順位の条件（`ranked-rules.js` の `eligible`）は「`gunOn` が `true` のまま」を求めていた。そのため、素手のまま終わったラン（`settings.gunOn: false`）と、その次に始めたラン（開始の控え `challenge.fixedSettings.gunOn: false`）が `rankingEligible: false` になっていた（12/29 の時点で直近 200 本中 61 本）。`gunOn` は値を問わず、真偽値であることだけを見る。ほかの設定・得点の検算は同じ。ランキングの版・D1 は変えていない。過去の記録も同じ日に対象にした（本人「そうして」。12/10〜12/28 の 507 本・144 人・逃げ切り 29 本。`bare-ranked-backfill.sql`、`$.rankingBackfill` の印で戻せる）。上位 9 人の順位は変わらず、108 人が新しく載った。

**決まり**：順位の固定設定に入れてよいのは、ランの間に変わらない物だけ。遊びの中で変わる値（銃を持っているか・武器）を入れない。検査は `bench/shared-score.test.cjs`（点はあり得る点にする。あり得ない点だと `plausible` で落ちて、条件を確かめたことにならない）。

## 2026-12-22：遊んだ人とプレイ回数（`GET /stats/plays`）

旧市街と寺の、届いた全プレイ（`owner_runs`。途中でやめた回も数え、検証版は入らない）から、遊んだ人（端末の数）とプレイ回数を全体・マップごとに返し、`days` は日本時間の直近 14 日の回数。ホーム画面ウィジェット「空中回廊 記録」が読む。`owner_runs` を全行読むので `rank_cache` に 30 分ためる（`map='stats'`）。端末ID・名前は返さない。DB スキーマ変更なし。`GET /` の `playStats: 1`、`build` は `2026-12-22-play-stats-v1`。検査 `node bench/recent-plays.test.cjs`。

## 2026-12-22：ランキングは届いた記録だけを足す・管理画面とクリア率もためる（D1 の読み取りの節約 2 回め）

**きっかけ**：12/20 の対策の後も、12/21（UTC）の 1 日の読み取りが無料枠 500 万行の 90% になった。

**原因**（本番 D1 とコードで確認。クエリごとの実績は見られないので、合計の内訳は推定）
- ためた結果を、記録が 1 件届くたびに捨てて板の全記録から作り直していた。旧市街で 1 回 3,505 行 × 1 日 305 件。同時に来た呼び出しは、それぞれが作り直す。
- 12/06 に入れた管理画面の 5 分のためおきが、GitHub に入らないまま後のデプロイで消えていた。
- `/stats/clear` の 1 時間のためおきは効いていなかった（workers.dev では Cache API が効かない。6 秒後の 2 回めも `countedAt` が変わった）。Y8 の古い版はまだ呼ばないので 12/21 の主因ではないが、次の版を出すと 1 回 約 800 行 × 読み込みの数だけ増えるところだった。

**作り**
- `/ranking`・`/ghosts`：`rank_cache` に端末ごとの最高記録（順位の順）と、どこまで読んだか（`seen`）を残す。世代 `rank_gen` が進んでいたら、`seen` の 5 分前から後に届いた記録だけを `runs_received` の索引で読んで混ぜる。本番で測ると 1 回 約 120 行（14 件が窓に入った混んだ時）。全部からの作り直しは 1 日 1 回（2,511 行）。
- `/stats/clear`：同じ表に 1 時間（`map='stats'`）。
- `/admin/players`・`/admin/player`・`/admin/overview`：同じ条件は 5 分（`map='admin'`、認証の後だけ、`fresh=1` で数え直す、古い物は次に書くとき消す）。`/admin/records`・`/admin/replay` はためない（届いた記録がすぐ見える）。
- 応答の形・順位・表示は同じ。乱数の記録で、前の Worker とランキング 9,900 通り・ゴースト 15,617 通りが一致。

**決まり**：**`runs` の過去の記録を手で直した・消したときは、`DELETE FROM rank_cache;` も流す**（流さないと最長 24 時間、前の順位が残る）。表の形は 12/20 のまま（SQL の適用は不要。`rank-cache-schema.sql` の注記の「6 時間」は 24 時間に読み替える）。鍵は `v2|…` なので、前の Worker に戻しても混ざらない。`GET /` の `rankCache: 2`・`adminCache: 1`。検査は `node bench/rank-cache.test.cjs`。

**残り**：板の行は端末の数だけ増える（1 人 約 200 バイト。D1 の 1 行の上限は 2 MB なので 1 万人ほどまで）。`/recent` の `playNumber` は端末の過去のプレイ数 × 行数を数える（12/22 で 30 件 約 2,600 行）。

## 2026-12-20 その 2：ランキングのためた結果（D1 の読み取りの節約）

D1 の無料枠（1 日 500 万行の読み取り）の 83% に達したと Cloudflare から通知（12/20 20:46）。原因は `/ranking`：1 回の計算で板の記録を全部読み（旧市街で約 2,400 行）、ゲームは 1 ランごとにリザルト・待ち合わせ・送信の確認・ホームで 5 回ほど読む（12/20 は 136 ラン・ホーム 791 回）。

**作り**：板（`mode|map|difficulty|rules`）ごとの計算結果を `rank_cache` にためる。`/runs` に終わったラン（time・caught・fell で得点あり）が届くと、そのマップの `rank_gen` の世代を +1 し、次の `/ranking` で 1 回だけ計算し直す。世代は計算の前に読むので、計算中に届いた記録を落とした結果は残らない。中断（quit）・別のマップでは計算し直さない。6 時間たった結果も計算し直す（手で D1 を直したときの保険）。`/ghosts/<id>` も同じ結果で順位入りを確かめる。応答の中身は前と同じ（ランダムな 900 記録 × 864 通りの問い合わせ・ゴースト 1,344 件で、前の Worker と一致を確認）。キャッシュ当たりは 2 行の読み取り。

**表**：`rank-cache-schema.sql`（`schema.sql` にも同じ物）。12/20 に本番 D1 へ適用済み。表が無い・壊れているときは、前と同じく毎回計算する（記録の保存は止まらない）。`GET /` の `rankCache: 1`。検査 `node bench/rank-cache.test.cjs`（`db-efficiency.test.cjs` も 2 回めは計算しないことを見る）。

## 2026-12-21：「最近のプレイ」に何回目のプレイと平均FPS（`GET /recent`）

`/recent` の各行に `playNumber`（その端末の、記録が届いたプレイの通算何回目か。`owner_runs` を全マップ通しで数える。検証版は入らない）と `averageFps`（そのプレイの平均FPS、小数1桁。計測の無いプレイは `null`）を足した。ホーム画面ウィジェット「空中回廊 記録」がこの名前で読む（「12プレイ目 · 平均58FPS」）。DBスキーマ変更なし。本番の直近40件で読み取りは約 900 行／回（回数の数え上げ 688 行＋名前 210 行。12/21 計測）。`build` は `2026-12-21-recent-play-fps-v1`。検査 `node bench/recent-plays.test.cjs`。

## 2026-12-20：Worker の自動デプロイ（GitHub Actions）

`main` に push すると、Worker が読むファイルが変わっていたときだけ、`.github/workflows/deploy-worker.yml` が Worker を更新する（本人「毎回ターミナルは面倒」。画面だけの直しでは動かない）。

**動く条件**：`server/worker.js`・`origins.js`・`player-facts.js`・`players.js`・`telemetry.js`・`telemetry-range.js`・`wrangler.toml`、共有の `replay-data.js`・`replay-detail.js`・`ranked-rules.js`・`survival-score.js`・`player-name.js`。Worker に import を足したら、このファイルの `paths` にも足す（一覧が足りないと更新されない）。

**中身**：Secrets の確認 → D1 の SQL が同じ push に無いか → Worker 用の単体テスト 13 本 → `wrangler deploy` → `node tools/worker-verify.cjs`（本番の `GET /` が、このコミットの `build`・`rankedRules`・`templeRankedRules` と同じになるまで最大 40 秒待つ）。どれかが赤なら本番は更新されない（テスト・SQL の段で止まる）か、更新後に「版が違う」と赤く出る。**Worker を直したら `server/worker.js` の `build` 文字列も日付つきで変える**（確認はこの文字列で行う）。

**最初に 1 回だけ（iPhone のブラウザでできる）**
1. Cloudflare：右上のアイコン → マイプロフィール → API トークン → トークンを作成 → 「カスタムトークン」。権限は **アカウント ／ Workers スクリプト ／ 編集** だけ。アカウントのリソースは自分のアカウント 1 つだけ。作ったトークンの値は 1 度しか出ない。
2. Cloudflare：ダッシュボードの URL（`dash.cloudflare.com/` のあとの 32 文字）が **アカウント ID**。
3. GitHub：リポジトリ → Settings → Secrets and variables → Actions → New repository secret で、`CLOUDFLARE_API_TOKEN`（1 のトークン）と `CLOUDFLARE_ACCOUNT_ID`（2 の ID）を入れる。Claude にはトークンの値を見せない。
4. 権限が足りないと最初のデプロイが赤くなり、エラー文に足りない権限が出る。その権限を足す。

**使い分け**
- 普通の直し：`main` へ push するだけ。Actions の「Deploy Worker」が緑になれば本番は新しい。
- **ランキングの版を上げるとき（Worker が先）**：作業用ブランチへ push →「Deploy Worker」を Actions の「Run workflow」で **そのブランチを選んで** 実行（緑を待つ）→ `main` へ入れる。`main` へ先に入れると Pages（ゲーム本体）が Worker より先に出てしまう。
- **D1 の SQL（`server/*.sql`）を変えるとき**：先に `wrangler d1 execute` で適用。同じ push に SQL があると自動デプロイは止まる（赤）ので、適用してから「Run workflow」で手動実行する。
- 手動実行はどのブランチでも本番の Worker を更新する。試し打ちには使わない。

検査：`node tools/worker-verify.cjs <URL>`（一致で 0・不一致で 1。ローカルの模擬サーバーで一致・遅れて一致・不一致を確認済み）、`cd server && npx wrangler@4 deploy --dry-run --outdir /tmp/x`（認証なしで組み立てだけ確かめる。77.8 KiB で通る）。

## 2026-12-19 公開の「最近のプレイ」（`GET /recent`）

`GET /recent?limit=30&map=old-town` は、順位に入らないプレイも含めた最近のプレイを受信の新しい順に返す（誰でも）。`owner_runs` から読み、端末 ID・記録 ID・都道府県・再生データは出さない（名前はその端末の最新のニックネーム、国は2文字コード）。`GET /` の `recentPlays: 1` で有無を確かめられる。DBスキーマ変更なし。Worker を先に更新（`cd server && npx wrangler deploy`）してから、これを読むクライアント（ホーム画面ウィジェット）を出す。検査 `node bench/recent-plays.test.cjs`。

## 2026-12-13 暁鐘の寺の秘密通路

秘密通路を含む寺の順位を `corridor-balanced-score-v17-temple` に分ける。旧市街と従来の寺は引き続き v16 を参照できる。DBスキーマ変更なし。Worker を先に更新し、GET / の `templeRankedRules` を確認してから Pages へ反映する。

## 2026-12-12：管理画面の全プレイ一覧（`/admin/records`）とデータ修正

- `GET /admin/records`（`ADMIN_TOKEN` 要）。`owner_runs` と `runs` を結び、新しい順 50 件＋`nextCursor`。絞り込み：`days`／`from`・`to`、`map`、`difficulty`、`place`（`kanagawa`・`jp_other`・`abroad`・`region_unknown`）、`source`、`ranked=1`、`replay=1`、`q`、`exclude`（匿名IDのカンマ区切り）。本文は返さない。スキーマ変更なし。**Worker を先に更新**（`cd server && npx wrangler deploy`）。
- 本番 D1 の直し（12/12 実施）：①`owner_runs.difficulty` が `unknown` だった超ベリーハード 96 件を `extreme` に。②寺の記録（`$.map.id='temple_v1'`）が旧市街になっていた 76 件（`runs.json` の `mapKey` と `owner_runs.map` 64 件）を `temple` に。原因は 04a313c より前の `recordMap` が `temple_v1` を知らなかったこと。旧市街ランキングに入っていた寺の順位対象 22 件は寺のランキングへ移った。戻すときは `map.id='temple_v1'` かつ `mapKey='temple'` で 12/12 03:43Z より前の行を `old-town` に（ただし該当行には元から寺だった行も混ざらない前提のため、戻す前に件数 76 を確かめる）。
- 失われたもの：寺の記録のうち ghost が検証で捨てられた 63 件以上は再生できない。

# プレイ記録サーバー（Cloudflare Workers + D1）

## 2026-12-12：都道府県（地域）の保存

記録の受信時に、Cloudflareが付ける `request.cf.region`（日本では都道府県名、例 Kanagawa）と `regionCode`（例 14）を、保存する記録のJSON（`runs.json` の `$.region`・`$.regionCode`）へ入れる。IPからの推定なので VPN・モバイル回線では外れる。ゲームからの本文の値は使わず上書きする。公開APIには出さない（管理用の `/run/:id` のみ）。D1のスキーマ変更はなし＝Workerを `cd server && npx wrangler deploy` するだけ。過去の記録には入らない。県別に見るには `json_extract(json,'$.region')`。

## 2026-11-28：パラグライダー開幕の規則v16

`corridor-balanced-score-v16`へ移行。得点配分はv14・v15と同じで、開幕が「飛行機→パラグライダーで好きな場所に着地」になり、生存時間と追跡が着地から始まり、開幕の武器箱がゾンビの多い場所に置かれるため順位を分離。キャッシュ済みv15の保存・検証・順位・ゴーストは維持する（許可の一覧にv15を足した）。DBスキーマ変更なし。Workerを先に更新し、GET /のrankedRulesがv16であることを確認してからPagesを公開する。

## 2026-11-17：振り子・閃光玉の規則v15

`corridor-balanced-score-v15`へ移行。得点配分はv14と同じで、閃光玉・振り子の挙動変更のため順位を分離。キャッシュ済みv14の保存・検証・順位・ゴーストは維持する。DBスキーマ変更なし。Workerを先に更新し、GET /のrankedRulesがv15であることを確認してからPagesを公開する。

## スコア配分（v14以降）

生存点は毎秒15点（30秒ごとに450点×難易度倍率を加算。秒数に比例し、途中終了時も精算）。ダメージ×2点、撃破×30点、各項への難易度倍率、銃撃・撃破なしの完走はパルクールクリアとして合計×1.3、と切り捨ては維持します。120秒の生存点は1,800 / 1,980 / 2,160点。旧自己ベスト・順位とは `corridor-balanced-score-v14` で分離します。公開時はWorkerの更新が先に必要です。[検討・算出式・検証](../docs/SCORE_BALANCE_2026-11-02.md)。

## 2026-11-02：プレイヤー管理

`player-schema.sql` と `player-backfill.sql` をD1へ適用後、Workerを更新（`playerConsole:1`）。更新後にbackfillをもう一度適用する。どちらも再実行可能。元の記録値は変更せず、軽量メタデータと既存匿名IDの対応を追加する。[仕様・認証・検証・公開順序](../docs/PLAYER_OWNER_CONSOLE.md)。

## 2026-11-02：DB負荷監査

`ranking-index.sql` をD1へ適用してからWorkerを更新する。索引の追加のみで既存記録の値は変更しない。順位・総数・自己順位は1回の計算を共有し、管理集計は7種類のSQLを1バッチで実行する。端末環境の更新は変更がある場合だけ。受信の重複防止・保存確認は保持。[監査結果と測定条件](../docs/DB_EFFICIENCY_AUDIT_2026-11-02.md)。


## 2026-11-02：国・端末環境と任意の日付範囲

追加の `telemetry-environment-schema.sql` をD1へ適用してからWorkerを更新する。国は受信時のCloudflare情報、端末環境はブラウザが申告した取得可能な項目を保存する。既存の記録や順位は変更しない。任意期間は `GET /admin/overview?from=YYYY-MM-DD&to=YYYY-MM-DD`（日本時間、終了日を含む）。[仕様・検証・運用](../docs/ENVIRONMENT_ANALYTICS.md)。

## 2026-11-02：管理画面のChatGPTログイン

通常の管理画面は [本人専用のログイン式ページ](https://sky-corridor-owner.jirisuke.chatgpt.site/) 。`OWNER_OVERVIEW_TOKEN` をWorkerとSitesの秘密設定に登録し、Sitesのサーバーから集計だけを読む。既存の `ADMIN_TOKEN` は保持し、個別記録への権限を専用キーへ与えない。D1の変更は不要。[運用手順](../docs/OWNER_LOGIN.md)。

## 2026-11-01：生存時間と戦闘の得点（v11）

脅威ポイントを廃止し、生存時間×毎秒120点、実ダメージ×2点、撃破×100点の各得点に難易度倍率（1.0/1.1/1.2）を適用。ポーズ中は停止。全難易度の共通順位は維持し、新ルール `corridor-time-score-v11` で旧記録と分離します。Worker更新が先に必要です。[仕様と確認範囲](../docs/TIME_SCORE_2026-11-01.md)。以下の得点式は過去の仕様です。

## 2026-11-01：全難易度共通スコア（公開前）

- 新ルール `corridor-shared-score-v9`。`GET /ranking?map=old-town&rules=corridor-shared-score-v9&mode=score&difficulty=all` はEasy/Normal/Hard全体の最高スコアを端末ごとに1件返す。難易度やクリア状態で順位を優先せず、得点順で比較する。各行には実際に挑戦した難易度を残す。星は0。`/ghosts/<id>` も同じクエリで、その順位の記録だけを返す。
- クライアントは実際の固定条件を `challenge.fixedSettings` に記録する。Workerは共有の `ranked-rules.js` と、記録中の設定差分を検査する。異なる条件や必要な条件情報がない場合も結果を保存し、`receipt.ranked:false` で通常順位から除外する。クライアントが付けた `rankingEligible` は信頼しない。
- 容量対策で診断やゴーストを省く場合も `challenge` の条件情報は保持する。記録プロトコル2・重複防止・既存ルールの読み取り・自由調整は維持。スキーマ変更なし。
- 公開時はWorkerを先に更新し、`GET /` の `rankedRules:corridor-shared-score-v9` を確認してからPagesを反映する。本変更は未公開。

## 2026-10-31：記録と送信の整合性

| 段階 | 正とするデータ・条件 |
| --- | --- |
| プレイ確定 | `clientRunId`（UUID）、結果、難易度 `challenge.id`、ルール `challenge.version`、`mapKey` を固定する。旧 `Z.saved` は保存成功の意味を持たないため、収集終了フラグ `Z.sealed` へ変更。 |
| 端末保存 | 送信前に `gunrun-run-outbox-v1` に保管する。直近50件の結果と配送状態は `gunrun-run-history-v1`。容量不足時もゴースト等の付属情報より結果を優先する。 |
| サーバー保存 | `/runs` が保存後にDBから同じ行を読み直し、`id` と結果の `receipt` を返した場合だけ成功。ゴースト不正で結果まで捨てない。 |
| 再送 | `clientRunId` を行の主キーとして同じプレイを重複登録しない。送信結果不明時は `recordProtocol:2` を確認して再送。旧サーバーには不明な送信を自動再送しない。 |
| ランキング | 同じ `mapKey`・難易度・ルールで読み直す。送信成功と順位確認を区別する。最高記録以外のプレイも保存されるが、順位表は端末ごとの自己ベストだけ。 |

`run-records.js` が両マップの端末保存・送信・確認を担当する。端末IDは既存の `gunrun-pid` を継承し、記録送信オフを勝手にオンにしない。練習場の一時設定は本番設定へ保存しない。ミッション・途中終了・検証版とランキングの条件は従来通り区別する。

Workerの修正にはスキーマ変更は不要。`node bench/record-integrity.test.cjs` とブラウザ検証後、`server/` で `npx wrangler deploy` が必要。GitHub Pagesへの反映だけではWorkerは更新されない。未反映の間はクライアントが旧プロトコルとして扱う。

本番の公開API検証では `channel:dev`、`build` の `-dev` 接尾辞を付けた2分・2401サンプルのデータを使い、HTTP 200とIDの返却を確認した。テストデータを本番ランキングに含めていない。この確認は、ユーザー端末の送信状態や管理者限定のDB・ログを読んだことを意味しない。

ゲームが1プレイ終わるごとに、記録（結果・操作・画面サイズなど）をここへ送ります。
個人名・メールなどは送りません。端末ごとのランダムID（`gunrun-pid`）だけが付きます。

## 2026-10-31：3段階のチャレンジ

新しい `corridor-three-v7` はeasy/normal/hardの3段階。ランキングとゴーストはこの版だけを対象にし、クリア順位はハード→ノーマル→イージー。同じ難易度は同順位、スコアは得点順。v7でexpert/master/ultraを指定すると400を返します。旧corridor-crowd6-v6等のAPIは従来の6段階を維持し、過去のデータを変更しません。DBスキーマの変更は不要です。公開時はWorker→ゲームの順で反映します。今回の変更は未公開です。

## 2026-10-27：チャレンジ難易度別の記録

`GET /ranking?map=old-town&difficulty=normal&rules=corridor-crowd6-v6` と `GET /ghosts/<id>?map=old-town&difficulty=normal&rules=corridor-crowd6-v6` は同じ難易度の記録に絞ります。`easy` / `normal` / `hard` / `expert` / `master` / `ultra` は指定した `challenge.version` の記録が対象です。`rules` は `corridor-crowd6-v6`、`corridor-health-v5`、`corridor-cap12-v4`、`corridor-score-v3`、`corridor-v2`、前案の `unity-v1` に対応し、省略時は前案互換の `unity-v1`。`legacy` または難易度省略では従来の記録・自由調整の記録を返します。過去の記録を新しいNormalへ移すことはありません。

記録JSONの `challenge: {id, version}` を既存のJSON列へ保存し、DBスキーマ変更はありません。Workerを先に更新してからゲームを公開します。

## 2026-10-26：ランキングからのゴースト閲覧

- `GET /ranking?map=old-town` / `map=rock-canyon` はマップごとの最高記録と、再生可能な記録の `replayId` と記録日時 `playedAt`（ISO 8601）を返します。省略時は旧市街です。
- 12/18：`top` の各行に `countryCode`（2文字の大文字。例 `JP`）を足した。その記録を送ったときの接続元の国（Cloudflare の `req.cf.country`、記録時に `runs.json` の `$.country` へ保存済み）で、不明・`XX`・形が合わないときは `null`。古い記録で国を持たないものも `null`。`me` には付けない。D1 のスキーマ変更は無し（Worker だけ更新）。都道府県などの地域は引き続き管理画面だけ。
- `GET /ghosts/<replayId>?map=...` はランキングに採用されたそのプレイの移動だけを返します。記録日時 `playedAt` も返します。以前の記録に日時がない・不正な場合は受信日時を使います。完全な診断記録を読む `/runs` は引き続き管理者専用です。
- 今後のプレイでは位置・向き・上下の視線・移動状態・ライフ・復帰時の切れ目を最大20回/秒で保存します。既存のJSON列を使い、テーブルの変更はありません。
- 以前の記録は保存済みの1秒間隔の `trail` から、おおまかな軌跡として再生します。表示で精度の違いを知らせます。
- 更新は `node bench/ranked-ghost.test.cjs`（リポジトリ直下）、`cd server && npx wrangler deploy`。Workerを先に更新し、その後ゲームを公開します。

## 現在の状態（2026-10-22）

データベース `gunrun-runs`（D1）は作成済みで、`runs` テーブルとインデックスも作ってあります。`wrangler.toml` の `database_id` も設定済みです。
残りはWorkerの公開だけなので、下の「公開手順」のうち **ログイン → ADMIN_TOKEN → deploy の3コマンドだけ** 実行すれば足ります（`d1 create` と `d1 execute` は不要）。

## 公開手順（初回だけ・約10分）

PCのターミナルで、このリポジトリの `server/` フォルダに入って実行します。

```bash
cd server
npx wrangler login                         # ブラウザでCloudflareにログイン
npx wrangler d1 create gunrun-runs         # 表示される database_id を控える
```

1. `wrangler.toml` の `database_id` を、表示されたIDに書き換える
2. 続けて実行：

```bash
npx wrangler d1 execute gunrun-runs --remote --file schema.sql   # テーブル作成
npx wrangler secret put ADMIN_TOKEN                               # 閲覧用の合言葉（自分で決めた長い文字列）
npx wrangler deploy                                                # 公開。最後に https://gunrun-runs.<あなた>.workers.dev が表示される
```

3. ルートの `index.html` で `RECORD_URL=""` を `RECORD_URL="https://gunrun-runs.<あなた>.workers.dev/runs"` に書き換えて、`git push`

以後、GitHub版のゲームで遊ぶと記録が溜まります。タイトル画面に「記録を送信しています」と出て、設定の「プレイ記録を匿名で送信する」でオフにできます。

## 記録を見る

```bash
# 直近の一覧（本文なし）
curl -s "https://gunrun-runs.<あなた>.workers.dev/runs?limit=50" -H "Authorization: Bearer <ADMIN_TOKEN>"
# ビルドを絞る・完全な記録つき
curl -s "https://gunrun-runs.<あなた>.workers.dev/runs?build=2026-10-20d&full=1" -H "Authorization: Bearer <ADMIN_TOKEN>"
# 1件だけ
curl -s "https://gunrun-runs.<あなた>.workers.dev/runs/<id>" -H "Authorization: Bearer <ADMIN_TOKEN>"
```

Claudeに分析させるときは、この出力のJSONを渡してください。

## 仕様
- 受け付ける送信元：`wrangler.toml` の `ALLOWED_ORIGINS`（既定は `https://jirisuke0121.github.io`）。別のURLに置くなら追加する
- 1回の送信は600KBまで。同じ端末IDからは1分に20回まで
- 移動・戦闘情報を含むゴーストは記録量が増える。D1 Freeはアカウント合計5GBでも、単一DBは500MBが上限。固定のプレイ件数で無料容量を保証しない。[今回の保存量と費用対効果](../docs/GHOST_REPLAY_SCOPE_2026-10-31.md)を参照。

`corridor-crowd6-v6` / `corridor-health-v5` / `corridor-cap12-v4` / `corridor-score-v3` の6難易度はUnityの得点順（score降順）で比較します。クリア状態は別表示です。旧ルールと自由調整は従来のクリア優先順を維持します。


## 2026-10-28：難易度クリアとスコア

`GET /ranking?map=old-town&rules=corridor-crowd6-v6&mode=clear` は各端末の最高クリア難易度を返します。Easy〜Ultraの2分逃げ切りだけが対象で、同難易度は同順位。同じ端末・難易度の代表記録は得点、時間、受信日時、IDの順で選びます。

`mode=score`（省略時も同じ）は従来どおり `difficulty` の最高得点。両方に難易度 `difficulty`、星 `stars`、クリア状態、得点、日時と再生IDを返します。星を無効化していた版のクリア記録は、保存済みの目標点（省略時430/470点）から星を表示時に補完し、元データは変更しません。

`GET /ghosts/<id>?map=...&rules=...&mode=clear` は難易度クリア順位に選んだその記録を再生します。スコアの場合は `mode=score&difficulty=...` を渡します。ランキング画面で表示している難易度を使い、ゲーム開始時の選択とは分離します。スキーマ変更はありません。

## 2026-10-31：入門除外とparkour-v8（未公開）

`corridor-parkour-v8` はEasy/Normal/Hardの3段階で、v7以前とランキング・ゴーストを分離します。`challenge.id=intro` のPOSTは400 `intro_not_recorded`、ランキングの `difficulty=intro` も400。通常のライフ8/5/3のゴーストを受け付け、旧版の読取りを維持します。記録プロトコルは2のまま、D1スキーマ変更なし。公開時はWorkerを先に更新してください。ローカルD1での確認のみで、本番へは未反映です。

## 2026-10-31：ゴーストの人物・発砲・敵（公開前）

移動形式v1に任意の `ghost.detail` を追加。発砲時刻・武器・弾道、近くの最大6体の敵の位置・姿勢を保存する。追加分は128KBまで。Workerの `validateGhost` は不正な追加情報を省いて移動を残し、公開するデータは固定の数値配列に限定する。D1スキーマや索引の変更は不要。詳細と費用対効果は [確認記録](../docs/GHOST_REPLAY_SCOPE_2026-10-31.md)。

先にこのブランチの共有モジュールを含むWorkerを公開し、`GET /` の `replayDetail:1` を確認。その後Pagesを公開する。旧Workerは追加情報を除くため、Pagesだけでは他端末から発砲・敵を閲覧できない。旧記録の移動再生は維持する。
