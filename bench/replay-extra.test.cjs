// 12/20 リプレイ その 3：追加の記録 detail.x（見た目の種類・6 体の外の追手・走者の体・かわした瞬間）。
// 1. 正しい x は残る。壊れた x は x だけ捨て、敵・発砲の記録は残す。x の無い今までの記録もそのまま。
// 2. 12/20 より前の Worker（x を知らない検査）でも、録った detail が捨てられない＝行の形と大きさの枠を守る。
// 3. 長い・混んだランでも、録る側が x 込みで DETAIL_MAX_BYTES 以内に収める。
const assert = require('node:assert/strict');

(async () => {
  const { validateGhost } = await import('../replay-data.js');
  const D = await import('../replay-detail.js');
  const { validateReplayDetail, validateReplayExtra, createDetailRecorder, modelCodeOf, DETAIL_MAX_BYTES, MODEL_DOG } = D;
  const samples = [[0, 0, 8, 0, 0, 0, 0, 3, 0], [1, 2, 8, 0, 0, 0, 0, 3, 0], [2, 4, 8, 0, 0, 0, 0, 3, 0]];
  const row = (id, x) => [id, x, 800, 0, 0, 0, 1000, 1, 0];
  const base = { v: 1, shots: [[.5, 13, 0, 140, 0, 0, 140, -1000]], frames: [[0, [row(1, 0)]], [1, [row(1, 100)]]] };
  const x = { v: 1, models: [[1, 3, 0], [7, MODEL_DOG, 0], [8, 0, 1]], far: [[0, [row(7, 900)]], [1, []]],
    body: { names: ['parkourRun', 'hang'], rows: [[0, 0, 120, -2988, 0, 0, 0], [.1, 1, 500, 1570, 100, -50, -12, 16, -16]] }, ev: [[.6, 1]] };
  const ghost = d => validateGhost({ v: 1, map: 'old-town', mapVersion: 'old-town-beams-20261025', samples, detail: d }, 'old-town', 2);

  const kept = ghost({ ...base, x });
  assert.deepEqual(kept.detail.x, x, 'a valid extra block is kept as is');
  assert.equal(ghost(base).detail.x, undefined, 'records without x are unchanged');
  for (const [why, bad] of [
    ['model code past the dog', { ...x, models: [[1, 7, 0]] }],
    ['seven outer actors', { ...x, far: [[0, [1, 2, 3, 4, 5, 6, 7].map(i => row(20 + i, i))]] }],
    ['clip name with a space', { ...x, body: { ...x.body, names: ['park our'] } }],
    ['clip index past the table', { ...x, body: { ...x.body, rows: [[0, 2, 0, 0, 0, 0, 0]] } }],
    ['offset over 3 m', { ...x, body: { ...x.body, rows: [[0, 0, 0, 0, 0, 0, 400]] } }],
    ['event kind 2', { ...x, ev: [[.5, 2]] }],
    ['row after the run', { ...x, body: { ...x.body, rows: [[9, 0, 0, 0, 0, 0, 0]] } }],
  ]) {
    const d = ghost({ ...base, x: bad }).detail;
    assert.ok(d && d.frames.length === 2 && d.shots.length === 1, `${why}: combat detail survives`);
    assert.equal(d.x, undefined, `${why}: only x is dropped`);
  }
  assert.equal(ghost({ ...base, x: { ...x, private: 'no' } }).detail.x.private, undefined, 'unknown keys inside x are not kept');

  // 12/20 より前の Worker の検査：x を知らない（行の形・大きさだけ見る）。ここで捨てられないこと。
  const oldValidate = (value, duration) => {
    if (!value || value.v !== 1 || !Array.isArray(value.shots) || !Array.isArray(value.frames) || JSON.stringify(value).length > 128000) return null;
    for (const f of value.frames) if (f[1].length > 6 || f[1].some(r => r.length !== 9 || r[5] > 1)) return null;
    for (const s of value.shots) if (s[1] > 13 || s[0] > duration + .11) return null;
    return { v: 1, shots: value.shots, frames: value.frames };
  };

  // 録る側：120 秒・追手 12 体・体を 10 回／秒・かわし 40 回。x 込みで枠に収まり、古い検査も通る。
  const Vec = (x, y, z) => ({ x, y, z, toArray() { return [this.x, this.y, this.z]; }, distanceToSquared(o) { return (this.x - o.x) ** 2 + (this.y - o.y) ** 2 + (this.z - o.z) ** 2; } });
  const game = { z: { t: 0 }, c: { pos: Vec(0, 8, 0) }, Jt: [] };
  for (let i = 0; i < 14; i++) {
    game.Jt.push({ spawnT: 0, pos: Vec(i * 2, 8, 0), dog: i === 3, boss: i === 5,
      m: { root: { visible: true, position: Vec(i * 2, 8, 0), rotation: { y: i }, scale: { x: i === 5 ? 1.4 : 1 } }, src: { kind: i % 2 ? 'existing' : 'unity-standard', url: 'assets/zombie-hoodie.glb' }, cur: 'Running', curA: { time: .3 } } });
  }
  let dodges = 0;
  global.window = { skyAutoDodge: { get counts() { return { dodges }; }, flightInfo: { red: true } },
    skyHumanView: { get replayPose() { return { clip: game.z.t % 7 < 3 ? 'parkourRun' : 'parkourMantle', phase: (game.z.t * 1.7) % 1, rx: .1, ry: game.z.t, rz: -.05, dx: .3, dy: -.12, dz: -.2 }; } } };
  const rec = createDetailRecorder(game);
  for (let f = 0; f <= 120 * 60; f++) {
    game.z.t = f / 60;
    for (const e of game.Jt) { e.m.root.position.x = e.pos.x = Math.sin(f / 50 + e.m.root.rotation.y) * 20; }
    if (f % 180 === 0) dodges++;
    rec.capture();
    if (f % 6 === 0) rec.shot(Vec(0, 9, 0), Vec(10, 9, 0), 2);
  }
  const snap = rec.snapshot();
  const bytes = JSON.stringify(snap).length;
  assert.ok(bytes <= DETAIL_MAX_BYTES, `recorded detail fits the old limit (${bytes})`);
  assert.ok(oldValidate(snap, 120), 'the pre-12/20 Worker still accepts the recorded detail');
  const valid = validateReplayDetail(snap, 120);
  assert.ok(valid?.x, 'the new Worker keeps x');
  assert.ok(valid.x.body.rows.length >= 120 * 4, `body rows kept at 4/s or more (${valid.x.body.rows.length})`);
  assert.ok(valid.x.far.length > 50, 'outer actors recorded');
  assert.equal(valid.x.ev.length, dodges, 'every dodge recorded');
  const kinds = new Map(valid.x.models.map(r => [r[0], [r[1], r[2]]]));
  assert.deepEqual([...kinds.values()].filter(([k]) => k === MODEL_DOG).length, 1, 'one dog');
  assert.deepEqual([...kinds.values()].filter(([, b]) => b).length, 1, 'one boss');
  assert.equal(modelCodeOf({ m: { src: { kind: 'existing', url: 'assets/zombie-old-worker.glb' } } }), 4);
  assert.equal(modelCodeOf({ m: { src: { kind: 'unity-evolved' } } }), 1);
  assert.equal(validateReplayExtra({ v: 1, body: { names: ['idle'], rows: [[0, 0, 0, 0, 0, 0, 0]] } }, 1).body.rows.length, 1);
  console.log(`replay extra ok: detail ${bytes} bytes, body ${valid.x.body.rows.length} rows, far ${valid.x.far.length} frames, models ${valid.x.models.length}`);
})().catch(e => { console.error(e); process.exit(1); });
