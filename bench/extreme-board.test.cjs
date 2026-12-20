// 超ベリーハード（extreme）は専用の順位表に載る（2026-11-29）。12/20 から全難易度共通の順位表にも載る（ハードと同じ ×1.2）。
const assert = require('node:assert/strict'), fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const rules = require('../ranked-rules.js');
const survival = require('../survival-score.js');

(async () => {
  const { default: worker } = await import('../server/worker.js');
  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync('server/schema.sql', 'utf8'));
  const DB = { prepare(query) { let args = []; return { bind(...a) { args = a; return this; }, async run() { return db.prepare(query).run(...args); }, async first() { return db.prepare(query).get(...args) || null; }, async all() { return { results: db.prepare(query).all(...args) }; } }; } };
  DB.batch = async statements => { db.exec('BEGIN'); try { const results = []; for (const s of statements) results.push(await s.run()); db.exec('COMMIT'); return results; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const fetcher = (url, options) => worker.fetch(new Request(url, options), { DB }, {});
  // Extreme is scored like Hard (difficulty index 2, ×1.2), as challenge-score.js does in the game.
  const make = (player, id, damageUnits, { version = rules.version, level = rules.scoreAs(id), ...extra } = {}) => {
    const score = survival.evaluate(120, 0, ['easy', 'normal', 'hard'].indexOf(level), { damageUnits, gunShots: 1 });
    return { clientRunId: crypto.randomUUID(), player, at: new Date().toISOString(), t: 120, reason: 'time', kind: 'map', channel: 'production', build: 'extreme-board-fixture', mapKey: 'old-town',
      challenge: { id, version, rankingScope: id === 'extreme' ? 'extreme' : 'all', fixedSettings: { ...rules.settings } }, score, stars: 0, stats: { shots: 1 }, ...extra };
  };
  const post = async a => { const r = await fetcher('https://fixture/runs', { method: 'POST', body: JSON.stringify(a) }); assert.equal(r.status, 200); return r.json(); };
  const board = async (difficulty, version = rules.version) => fetcher(`https://fixture/ranking?map=old-town&rules=${version}&mode=score&difficulty=${difficulty}&me=device-x`);

  const info = await (await fetcher('https://fixture/')).json();
  assert.deepEqual(info.separateBoards, ['extreme'], 'GET / advertises the separate board');

  const x = await post(make('device-x', 'extreme', 60, { name: 'night_owl' }));
  assert.equal(x.receipt.ranked, true, 'a valid extreme run is ranked');
  assert.equal((await post(make('device-y', 'extreme', 30, { level: 'normal' }))).receipt.ranked, false, 'extreme scored with the Normal factor is rejected');
  assert.equal((await post(make('device-z', 'extreme', 30, { version: 'corridor-balanced-score-v15' }))).receipt.ranked, false, 'older trial runs stay unranked');
  await post(make('device-h', 'hard', 10));

  const extreme = await (await board('extreme')).json();
  assert.equal(extreme.difficulty, 'extreme');
  assert.deepEqual(extreme.top.map(r => [r.name, r.difficulty]), [['NIGHT_OWL', 'extreme']], 'only the valid extreme run is on its board');
  assert.equal(extreme.top[0].me, 1); assert.equal(extreme.me.runId, x.id);

  const all = await (await board('all')).json();
  assert.deepEqual(all.top.map(r => [r.difficulty, r.me]), [['extreme', 1], ['hard', 0]], 'the shared board lists extreme runs with the others (12/20)');
  assert.equal(all.me.runId, x.id, 'your own place on the shared board counts your extreme run');
  assert.equal(info.mergedBoard, 1, 'GET / advertises the merged board');
  const allGhost = await fetcher(`https://fixture/ghosts/${x.id}?map=old-town&mode=score&difficulty=all&rules=${rules.version}`);
  assert.notEqual(allGhost.status, 400, 'an extreme run is reachable as a ghost from the shared board');
  // Older rules (no extreme board then) still never list extreme runs.
  const old = await (await board('all', 'corridor-balanced-score-v15')).json();
  assert.equal(old.top.some(r => r.difficulty === 'extreme'), false, 'older shared boards stay as they were');

  assert.equal((await board('extreme', 'corridor-balanced-score-v15')).status, 400, 'no extreme board for older rules');
  const ghost = await fetcher(`https://fixture/ghosts/${x.id}?map=old-town&mode=score&difficulty=extreme&rules=${rules.version}`);
  assert.notEqual(ghost.status, 400, 'ghost lookups accept the extreme board');
  console.log('PASS extreme has its own board, scored like Hard, and appears on the shared board');
})().catch(e => { console.error(e); process.exit(1); });
