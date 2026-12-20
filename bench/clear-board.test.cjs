// クリア順の板（mode=clear）と、難易度を選ぶときのクリア率（/stats/clear）。2026-12-20。
//   クリア順：いちばん難しいクリア難易度の順、同じ難易度なら先にクリアした順（その難易度の初めてのクリアを載せる）。超ベリーハードはハードより上。クリアしていない端末は載らない。
//   クリア率：1 人ごと（その難易度に順位対象の記録がある端末のうち、逃げ切った端末）。dev・版違い・順位対象外は数えない。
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
  const make = (player, id, damageUnits, { t = 120, reason = 'time', ...extra } = {}) => {
    const score = survival.evaluate(t, 0, ['easy', 'normal', 'hard'].indexOf(rules.scoreAs(id)), { damageUnits, gunShots: 1 });
    return { clientRunId: crypto.randomUUID(), player, at: new Date().toISOString(), t, reason, kind: 'map', channel: 'production', build: 'clear-board-fixture', mapKey: 'old-town',
      challenge: { id, version: rules.version, rankingScope: id === 'extreme' ? 'extreme' : 'all', fixedSettings: { ...rules.settings } }, score, stars: 0, stats: { shots: 1 }, ...extra };
  };
  // 受け取った時刻で並べるので、記録ごとに少し間をあける。
  const post = async a => { await new Promise(r => setTimeout(r, 4)); const r = await fetcher('https://fixture/runs', { method: 'POST', body: JSON.stringify(a) }); assert.equal(r.status, 200); return r.json(); };

  const info = await (await fetcher('https://fixture/')).json();
  assert.equal(info.clearBoard, 1); assert.equal(info.clearStats, 1);

  // a: Easy の高得点と Hard の低得点 → Hard で並ぶ（b より先にクリア）／b: 後から Hard の高得点・もう一度 Hard でさらに高得点
  // c: 超ベリーハード／d: Normal／e: 逃げ切っていない／g: 先に Normal、後から Hard
  await post(make('device-a', 'easy', 80)); const aHard = await post(make('device-a', 'hard', 5));
  const bFirst = await post(make('device-b', 'hard', 40));
  const c = await post(make('device-c', 'extreme', 10));
  await post(make('device-d', 'normal', 50));
  await post(make('device-e', 'hard', 60, { t: 70, reason: 'caught' }));
  await post(make('device-b', 'hard', 90));
  await post(make('device-g', 'normal', 70)); const gHard = await post(make('device-g', 'hard', 1));
  const boardOf = async (me = 'device-a') => (await fetcher(`https://fixture/ranking?map=old-town&rules=${rules.version}&mode=clear&difficulty=all&me=${me}`)).json();
  const clear = await boardOf();
  assert.equal(clear.mode, 'clear');
  assert.deepEqual(clear.top.map(r => [r.difficulty, r.pos]), [['extreme', 1], ['hard', 2], ['hard', 3], ['hard', 4], ['normal', 5]], 'hardest clear first, then who cleared it first; no shared places');
  assert.deepEqual(clear.top.map(r => r.runId), [c.id, aHard.id, bFirst.id, gHard.id, clear.top[4].runId], 'within a difficulty: first clear first, whatever the score');
  assert.equal(clear.top[1].me, 1, 'device-a cleared Hard before device-b, so it is above despite a lower score');
  assert.equal(clear.me.runId, aHard.id);
  assert.equal(clear.top[2].runId, bFirst.id, 'a device shows its first clear of its top difficulty, not a later higher score');
  assert.equal(clear.top.every(r => r.cleared === 1), true);
  assert.equal(clear.total, 5, 'devices that never cleared are not on the clear board');
  assert.equal((await boardOf('device-e')).me, null);
  const ghost = await fetcher(`https://fixture/ghosts/${c.id}?map=old-town&mode=clear&difficulty=all&rules=${rules.version}`);
  assert.notEqual(ghost.status, 400, 'ghosts open from the clear board');

  // クリア率：Hard は 4 台が挑戦（a・b・g は逃げ切り、e は捕まった）。
  await post(make('device-f', 'hard', 20, { channel: 'dev' }));
  const stats = await (await fetcher(`https://fixture/stats/clear?map=old-town&rules=${rules.version}`)).json();
  assert.equal(stats.minPlayers, 10);
  assert.deepEqual(stats.difficulties.hard, { players: 4, cleared: 3 }, 'per device, dev runs left out');
  assert.deepEqual(stats.difficulties.easy, { players: 1, cleared: 1 });
  assert.deepEqual(stats.difficulties.extreme, { players: 1, cleared: 1 });
  assert.deepEqual(Object.keys(stats.difficulties), ['easy', 'normal', 'hard', 'extreme']);
  const statsRes = await fetcher(`https://fixture/stats/clear?map=old-town&rules=${rules.version}`);
  assert.match(statsRes.headers.get('cache-control') || '', /max-age=3600/);
  assert.equal((await fetcher('https://fixture/stats/clear?map=old-town&rules=corridor-balanced-score-v15')).status, 400, 'current rules only');
  assert.equal((await fetcher(`https://fixture/stats/clear?map=rock-canyon&rules=${rules.version}`)).status, 400);
  const temple = await (await fetcher(`https://fixture/stats/clear?map=temple&rules=${rules.templeVersion}`)).json();
  assert.deepEqual(temple.difficulties.hard, { players: 0, cleared: 0 }, 'old-town runs are not counted for the temple');
  console.log('PASS clear board orders by hardest clear then first clear; clear rate counts devices');
})().catch(e => { console.error(e); process.exit(1); });
