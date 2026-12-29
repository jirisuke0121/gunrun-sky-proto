-- 2026-12-29 素手のランも順位に：12/10〜12/28 に「gunOn が true でない」だけで順位から外れていた記録（507 本・144 人・逃げ切り 29 本）を対象にする。
-- 507 本とも、新しい判定（ranked-rules.js）・得点の検算・起こり得る上限（plausible）と同じ条件を SQL で確かめてから、12/29 に本番 D1 へ流した（もう一度流しても 0 件）。
-- 得点・記録の中身は変えない。流したあとに DELETE FROM rank_cache;（ためた順位を作り直させる）。
-- 戻すとき：
--   UPDATE runs SET json = json_set(json_remove(json, '$.rankingBackfill'), '$.rankingEligible', json('false')) WHERE json_extract(json, '$.rankingBackfill') = '2026-12-29-bare-ranked';
--   DELETE FROM rank_cache;
UPDATE runs SET json = json_set(json, '$.rankingEligible', json('true'), '$.rankingBackfill', '2026-12-29-bare-ranked')
WHERE received_at >= '2026-12-10' AND received_at < '2026-12-29'
  AND COALESCE(json_extract(json,'$.channel'),'production') <> 'dev'
  AND json_extract(json,'$.challenge.version') IN ('corridor-balanced-score-v16','corridor-balanced-score-v17-temple')
  AND json_extract(json,'$.challenge.id') IN ('easy','normal','hard','extreme')
  AND COALESCE(json_extract(json,'$.rankingEligible'),0) = 0
  AND (json_extract(json,'$.challenge.fixedSettings.gunOn') = 0 OR json_extract(json,'$.settings.gunOn') = 0);
