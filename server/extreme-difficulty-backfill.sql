-- 2026-12-05: 超ベリーハード (challenge id 'extreme') was missing from the difficulty lists, so its runs were stored in
-- owner_runs as 'unknown' (server/player-facts.js) and its telemetry events were refused (server/telemetry.js).
-- Both lists now include it. This puts the right difficulty on the runs already stored. Safe to run again.
--   npx wrangler d1 execute gunrun-runs --remote --file=server/extreme-difficulty-backfill.sql
UPDATE owner_runs SET difficulty = 'extreme'
WHERE difficulty = 'unknown'
  AND id IN (SELECT id FROM runs WHERE json_extract(json, '$.challenge.id') = 'extreme');
