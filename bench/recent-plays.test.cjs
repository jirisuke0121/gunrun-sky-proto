// 公開の /recent：順位に入らない・自己ベストでないプレイも新しい順に出る。端末ID・記録IDは出さず、検証版は混ざらない。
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
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const make = (player, id, damageUnits, extra = {}) => {
    const d = ['easy', 'normal', 'hard'].indexOf(id), score = survival.evaluate(120, 0, d, { damageUnits, gunShots: 1 });
    return { clientRunId: crypto.randomUUID(), player, at: new Date().toISOString(), t: 120, reason: 'time', kind: 'map', channel: 'production', build: 'recent-fixture', mapKey: 'old-town',
      challenge: { id, version: rules.version, rankingScope: 'all', fixedSettings: { ...rules.settings } }, score, stars: 0, stats: { shots: 1 }, ...extra };
  };
  const post = async a => { const r = await fetcher('https://fixture/runs', { method: 'POST', body: JSON.stringify(a) }); assert.equal(r.status, 200); await sleep(5); return r.json(); };
  const recent = async q => (await (await fetcher('https://fixture/recent' + (q || ''))).json());

  await post(make('device-a', 'hard', 1, { name: 'first' }));           // 自己ベスト
  await post(make('device-a', 'easy', 40));                              // 自己ベストより悪い新しいプレイ（順位表には出ない）
  await post(make('device-b', 'normal', 20, { name: 'other', mapKey: 'temple' }));
  await post(make('device-c', 'normal', 20, { name: 'devbuild', channel: 'dev', build: 'recent-fixture-dev' })); // 検証版は混ぜない
  const newest = await post(make('device-a', 'normal', 30, { performance: { frameCount: 6876, durationMs: 120000, averageFps: 57.3 } }));

  const all = await recent();
  assert.equal(all.records.length, 4, 'dev-channel plays are left out');
  assert.equal(all.records[0].difficulty, 'normal', 'the newest play is first');
  assert.equal(all.records[0].name, 'FIRST', 'the device keeps its newest nickname on later plays');
  assert.equal(all.records[1].map, 'temple');
  assert.deepEqual(all.records.map(r => r.difficulty), ['normal', 'normal', 'easy', 'hard']);
  assert.ok(all.records.every(r => Number.isFinite(Date.parse(r.playedAt)) && typeof r.t === 'number' && typeof r.replay === 'boolean'));
  const ranking = await (await fetcher(`https://fixture/ranking?map=old-town&rules=${rules.version}&mode=score&difficulty=all`)).json();
  assert.equal(ranking.top.filter(r => r.tag === 'devi').length, 1, 'the ranking still has one row per device');
  const keys = Object.keys(all.records[0]).sort().join();
  assert.equal(keys, 'averageFps,countryCode,difficulty,map,name,playNumber,playedAt,reason,replay,score,t', 'only public fields');
  // 何回目のプレイか：端末ごと・全マップ通しで数える（device-a は 3 回、device-b は 1 回）。検証版は数えない
  assert.deepEqual(all.records.map(r => r.playNumber), [3, 1, 2, 1], 'play number per device, counting every map');
  assert.equal(all.records[0].averageFps, 57.3, 'average FPS of that play, rounded to 0.1');
  assert.equal(all.records[1].averageFps, null, 'a play without FPS measurement has null');
  assert.ok(!JSON.stringify(all).includes('device-a') && !JSON.stringify(all).includes(newest.id), 'no device id or run id');
  assert.equal((await recent('?map=temple')).records.length, 1);
  assert.equal((await recent('?limit=2')).records.length, 2);
  assert.equal((await fetcher('https://fixture/recent?map=nowhere')).status, 400);
  assert.equal((await (await fetcher('https://fixture/')).json()).recentPlays, 1);
  // 遊んだ人とプレイ回数：検証版は数えない。両マップで遊んだ端末は、全体では 1 人
  await post(make('device-a', 'normal', 20, { mapKey: 'temple' }));
  const stats = await (await fetcher('https://fixture/stats/plays')).json();
  assert.deepEqual([stats.players, stats.plays], [2, 5]);
  assert.deepEqual(stats.maps, { 'old-town': { players: 1, plays: 3 }, temple: { players: 2, plays: 2 } });
  assert.equal(stats.days.length, 14);
  assert.equal(stats.days[13].plays + stats.days[12].plays, 5, 'today (or just before midnight JST) holds the plays');
  assert.ok(!JSON.stringify(stats).includes('device-'), 'no device id');
  assert.equal((await (await fetcher('https://fixture/')).json()).playStats, 1);
  console.log('PASS /recent lists every recent play, newest first, with public fields, play number and average FPS');
})().catch(e => { console.error(e); process.exit(1); });
