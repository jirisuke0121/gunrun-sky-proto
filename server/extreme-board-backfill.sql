-- 2026-11-29 超ベリーハードの専用ランキング：Worker 更新前に届いた v16 の extreme ラン（12件）を順位対象にする。
-- 12件とも新しい Worker と同じ式で得点を検算済み（ハード ×1.2、固定設定一致）。Worker を更新したあとに1回だけ流す。
--   cd server && npx wrangler d1 execute gunrun-runs --remote --file=extreme-board-backfill.sql
-- 戻すとき：
--   UPDATE runs SET json = json_set(json_remove(json, '$.rankingBackfill'), '$.rankingEligible', json('false')) WHERE json_extract(json, '$.rankingBackfill') = '2026-11-29-extreme-board';
UPDATE runs SET json = json_set(json, '$.rankingEligible', json('true'), '$.rankingBackfill', '2026-11-29-extreme-board')
WHERE json_extract(json, '$.challenge.id') = 'extreme'
  AND json_extract(json, '$.challenge.version') = 'corridor-balanced-score-v16'
  AND id IN ('37f32c24-89e5-4376-8f62-baa078479ebe','01342246-43ed-41c0-950e-76fa45c7add6','4799d4a9-d09e-44aa-a1a3-30209ab6bd40',
             'a7cb6e34-738c-4381-97c2-ba30850f26e1','106ff10b-eb3b-4c16-b334-6c5b1ae1883b','786548c0-1155-4914-895e-a191408837f0',
             'b8ab7eb0-7ba7-42d4-bab7-294b3670213a','ea416625-e7f1-4e42-bb8c-acce976a21ef','6feac33a-b029-4811-bfc1-0239c610201c',
             '0296eec4-ddce-4fc9-8019-67eb617c4257','89dbea67-5410-43c7-9001-0d199a683de5','19023ffa-b0db-469f-9076-fed2a9bb596f');
