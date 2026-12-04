// 暁鐘の寺（試作マップ）の専用ランキング：旧市街・渓谷の順位に混ざらず、ゴーストも寺の板から開ける。
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const rules = require('../ranked-rules.js');

(async () => {
  const scoreEnv = { window: { skySurvivalScore: require('../survival-score.js') }, document: {}, Math };
  vm.runInNewContext(fs.readFileSync('challenge-score.js', 'utf8'), scoreEnv);
  const evaluate = scoreEnv.window.skyChallengeScore.evaluate;
  const { default: worker } = await import('../server/worker.js');
  const { recordMap, MAP_VERSIONS, validateGhost } = await import('../replay-data.js');
  const { validateTelemetry } = await import('../server/telemetry.js').catch(() => ({}));

  // 記録の地図の見分け：mapKey が無くても map.id（temple_v1）で寺と分かる。渓谷・旧市街は従来どおり。
  assert.equal(recordMap({ mapKey: 'temple' }), 'temple');
  assert.equal(recordMap({ map: { id: 'temple_v1' } }), 'temple');
  assert.equal(recordMap({ map: { id: 'rock_canyon_v1' } }), 'rock-canyon');
  assert.equal(recordMap({}), 'old-town');
  assert.ok(MAP_VERSIONS.temple, 'the temple has its own ghost version');

  const db = new DatabaseSync(':memory:'); db.exec(fs.readFileSync('server/schema.sql', 'utf8'));
  const DB = { prepare(query) { let args = []; return { bind(...a) { args = a; return this; }, async run() { return db.prepare(query).run(...args); }, async first() { return db.prepare(query).get(...args) || null; }, async all() { return { results: db.prepare(query).all(...args) }; } }; } };
  DB.batch = async statements => { db.exec('BEGIN'); try { const results = []; for (const statement of statements) results.push(await statement.run()); db.exec('COMMIT'); return results; } catch (error) { db.exec('ROLLBACK'); throw error; } };
  const fetcher = (url, options) => worker.fetch(new Request(url, options), { DB }, {});
  const get = async path => (await fetcher('https://fixture' + path)).json();
  const scope = map => `map=${map}&rules=${rules.version}&mode=score&difficulty=all`;
  const make = (player, id, extra = {}) => ({
    clientRunId: crypto.randomUUID(), player, at: new Date().toISOString(), t: 120, reason: 'time', kind: 'map', channel: 'production', build: 'temple-board-fixture',
    challenge: { id, version: rules.version, rankingScope: 'all', fixedSettings: { ...rules.settings } },
    score: evaluate(120, 0, ['easy', 'normal', 'hard'].indexOf(id), { damageUnits: 0, gunShots: 1 }), stars: 0, stats: { shots: 1 }, ...extra });
  const post = async a => { const r = await fetcher('https://fixture/runs', { method: 'POST', body: JSON.stringify(a) }); assert.equal(r.status, 200); return r.json(); };

  const ghost = { v: 1, map: 'temple', mapVersion: MAP_VERSIONS.temple, samples: [[0, 0, 0, 0, 0, 0, 0, 8, 0], [120, 1, 0, 0, 0, 0, 0, 8, 0]] };
  assert.ok(validateGhost(ghost, 'temple', 120), 'a temple ghost with the temple version is accepted');
  assert.equal(validateGhost({ ...ghost, mapVersion: MAP_VERSIONS['old-town'] }, 'temple', 120), null, 'a ghost made for another map is refused');

  // 寺のページが送る形：mapKey は無く、map.id と mapVersion だけ。
  const temple = make('t1', 'hard', { map: { id: 'temple_v1' }, mapVersion: 'temple-20261201-whitebox', ghost });
  const receipt = await post(temple);
  assert.equal(receipt.receipt.map, 'temple');
  assert.equal(receipt.receipt.replay, true, 'the temple ghost is kept');
  await post(make('o1', 'easy', { mapKey: 'old-town' }));
  await post(make('c1', 'normal', { mapKey: 'rock-canyon' }));

  const board = await get('/ranking?' + scope('temple') + '&me=t1');
  assert.equal(board.map, 'temple'); assert.equal(board.total, 1, 'only the temple run is on the temple board');
  assert.equal(board.top[0].runId, receipt.id); assert.equal(board.me.runId, receipt.id);
  assert.equal((await get('/ranking?' + scope('old-town'))).total, 1, 'the old town board does not see the temple run');
  assert.equal((await get('/ranking?' + scope('rock-canyon'))).total, 1, 'the canyon board does not see the temple run');

  const replay = await get('/ghosts/' + receipt.id + '?' + scope('temple'));
  assert.equal(replay.ghost.map, 'temple'); assert.deepEqual(replay.ghost.samples, ghost.samples);
  assert.equal((await fetcher('https://fixture/ghosts/' + receipt.id + '?' + scope('old-town'))).status, 404, 'the temple replay cannot be opened from another map board');

  // 開発用の記録（channel:dev）は寺の板にも入らない。
  await post(make('dev1', 'normal', { map: { id: 'temple_v1' }, channel: 'dev' }));
  assert.equal((await get('/ranking?' + scope('temple'))).total, 1, 'dev records stay out of the temple board');

  // 知らない地図は今までどおり拒否。
  assert.equal((await fetcher('https://fixture/ranking?map=nowhere&rules=' + rules.version)).status, 400);

  // 計測（telemetry）も寺の区分を受け付ける。
  const source = fs.readFileSync('server/telemetry.js', 'utf8');
  assert.match(source, /'old-town', 'rock-canyon', 'temple'/);
  console.log('PASS temple board: map detection, own board, ghost, isolation from old town/canyon, dev exclusion');
})().catch(error => { console.error(error); process.exit(1); });
