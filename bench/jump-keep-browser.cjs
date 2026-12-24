// ジャンプ弾で町の外へ落ちない（jump-gun.js の keepInTown、docs/JUMP_KEEP_2026-12-23.md）。node bench/jump-keep-browser.cjs [1 通りの回数]
//   町のいろいろな床から、いろいろな向きで撃つ。同じ所・同じ向きを ?jumpKeep=0（前）と既定（今）で比べる（2 つのブラウザを同時に回す。SERIAL=1 で 1 つずつ＝重さはこのときだけ出す。ほかの計測が動いていないときに回す）。
//   (縁・鉄棒・綱につかまったら、着いたと数える)  (1) 前へ倒したまま・何も入れない・途中で横へ・後ろへ・0.3 秒ごとにでたらめ、のどれでも落ちない（着いた後の 1 秒も）
//   (2) 前に、足の真下に床がある所へ着いた撃ち方（何も入れない）は、着く所が変わらない（95 回中 5% まで。屋根の角に 1〜2 cm だけ掛かって助かった・縁につかまって助かった撃ち方は数えない：先読みは「落ちる」と見て直す）  (3) 着地点の印・置き場の追従は出ない  (4) 1 歩の重さ
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const PAGE = process.env.PAGE || 'index.html', N = +process.argv[2] || 200, PORT = +process.env.PORT || 8911, SERIAL = process.env.SERIAL === '1', SEED = +process.env.SEED || 20261223, HOLDS = ['KeyW', '', 'KeyA', 'KeyS', 'mix'];
// trace＝足どりを書き出す番号（tools/jump-keep-sweep.cjs の TRACE=）
const RUN = ({ N, hold, SEED, trace = -1 }) => { const g = __game, I = __skyInternals, c = I.c, J = skyJumpGun, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  let seed = SEED; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), quiet = () => { for (const z of I.Jt) { z.dead = true; z.remove = true; } }, keys = k => { for (const q of Object.keys(I.keys)) I.keys[q] = false; if (k) I.keys[k] = true; };
  if (J.steerFlight && !J.timed) { const old = J.steerFlight; J.timed = true; J.steerFlight = (...a) => { const t = performance.now(), v = old(...a); J.ms.push(performance.now() - t); return v; }; } J.ms = [];
  const nodes = g.NAV.nodes.filter((n, i) => skyRescue.interior[i] && I.oe(n.x, n.y + .05, n.z, .3, 11)), out = { n: 0, fell: 0, late: 0, marks: 0, launchMs: 0, rows: [], log: [] }; let last = '';
  for (let i = 0; i < N; i++) { const n = nodes[Math.floor(rnd() * nodes.length)], yaw = rnd() * Math.PI * 2, picks = Array.from({ length: 24 }, () => ['KeyW', 'KeyA', 'KeyS', 'KeyD', ''][Math.floor(rnd() * 5)]);
    const face = () => { c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; };
    g.GAME.t = 20; quiet(); keys(); skyFallSave?.reset?.(); J.reset(); skySwing.reset?.(); window.skyLedgeHang?.reset?.(); document.body.dataset.skyHang = ''; c.state = 'swing'; g.advance(1 / 60); g.GAME.t = 20; quiet(); window.skyRopeSwing?.reset?.(); c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.h = 1.75; c.onGround = true; c.invuln = 1e9; c.life = 9; c.lives = 9; c.lastGround.copy(c.pos); face(); J.grant(); g.advance(1 / 60); quiet(); face();
    const falls = g.stats.falls, t0 = performance.now(); if (!J.use()) { out.rows.push(null); continue; } out.launchMs = Math.max(out.launchMs, performance.now() - t0); out.n++;
    const gone = () => g.stats.falls > falls || c.pos.y < -8; let fell = false, down = 0, at = null;
    if (hold === 'KeyW') keys(hold);
    for (let k = 0; k < 60 * 8; k++) { quiet(); if (k === 25 && hold !== 'mix') keys(hold); if (hold === 'mix' && k % 18 === 0) keys(picks[(k / 18) % 24]); g.advance(1 / 60); if (J.aim || J.flight) out.marks++;
      if (i === trace) { const K = J.keep, key = [c.state, c.onGround, K?.ok, K?.trimmed, !!K?.turn].join(); if (key !== last || k % 10 === 0) out.log.push(`${(k / 60).toFixed(2)}s (${c.pos.x.toFixed(2)}, ${c.pos.y.toFixed(2)}, ${c.pos.z.toFixed(2)}) 速さ (${c.vel.x.toFixed(2)}, ${c.vel.y.toFixed(1)}, ${c.vel.z.toFixed(2)}) ${c.state}${c.onGround ? ' 床' : ''}｜${K ? (K.ok ? '着く' : '着かない') + (K.trimmed ? '・直した' : '') + (K.turn ? '・向き ' + K.turn.map(v => v.toFixed(2)) : '') : '守りなし'}`); last = key; }
      if (gone()) { fell = true; break; } if (!at && k > 20 && (c.onGround || c.state !== 'normal' || document.body.dataset.skyHang)) { at = [c.pos.x, c.pos.y, c.pos.z]; at.solid = c.onGround && !!I.raycast(c.pos.x, c.pos.y + .3, c.pos.z, 0, -1, 0, .7); if (hold === 'mix') keys(); } if (at && ++down > 60) break; }
    if (fell && at) out.late++; else if (fell) out.fell++; out.rows.push({ fell: fell && !at, at: at && at.map(v => +v.toFixed(2)), solid: !!at?.solid, d: at ? Math.hypot(at[0] - n.x, at[2] - n.z) : null, from: [n.x, n.y, n.z, +yaw.toFixed(2)] }); }
  keys(); J.ms.sort((x, y) => x - y); out.stepMs = [.5, .99, .999, 1].map(q => +(J.ms[Math.min(J.ms.length - 1, Math.floor(J.ms.length * q))] || 0).toFixed(2)); out.flightMs = +(J.ms.reduce((x, y) => x + y, 0) / out.n).toFixed(1); out.launchMs = +out.launchMs.toFixed(1); return out; };
module.exports = { RUN, HOLDS };
const med = a => a.length ? +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(1) : null;
if (require.main === module) (async () => {
  const run = async (name, query, port) => { const g = await open({ page: PAGE, port, query: '&fallSave=0' + query }); try { const res = {}; for (const hold of HOLDS) res[hold || 'none'] = await g.page.evaluate(RUN, { N, hold, SEED }); assert.deepEqual(g.errors, []); return res; } finally { await g.close(); } };
  const jobs = [() => run('前', '&jumpKeep=0', PORT), () => run('今', '', PORT + 1)], [a, b] = SERIAL ? [await jobs[0](), await jobs[1]()] : await Promise.all(jobs.map(j => j())); let moved = 0, same = 0, solid = 0, solidMoved = 0;
  for (const hold of Object.keys(a)) { const A = a[hold], B = b[hold], sum = o => ({ 落下: o.fell, 着地後の落下: o.late, 距離の中央値: med(o.rows.filter(r => r?.at).map(r => r.d)), '4m未満': o.rows.filter(r => r?.at && r.d < 4).length, ...(SERIAL && { 撃つms: o.launchMs, '1歩ms(中央・99%・99.9%・最大)': o.stepMs.join('/'), '1回の跳びの合計ms': o.flightMs }) });
    console.log(hold.padEnd(5), A.n + ' 回', '前', JSON.stringify(sum(A)), '今', JSON.stringify(sum(B)));
    for (const r of B.rows) if (r?.fell) console.log('   落下', r.from.join(' ')); }
  a.none.rows.forEach((r, i) => { const q = b.none.rows[i]; if (!r?.at || r.fell || !q?.at) return; const far = Math.hypot(r.at[0] - q.at[0], r.at[2] - q.at[2]) > .3; if (far) moved++; else same++; if (r.solid) { solid++; if (far) solidMoved++; } });
  console.log('何も入れない・前も落ちなかった撃ち方：着く所が同じ', same, '変わった', moved, '（足の真下に床がある所へ着いた', solid, '回のうち', solidMoved + '）');
  for (const [k, B] of Object.entries(b)) { assert.equal(B.fell, 0, k + '：町の外へ落ちた'); assert.ok(B.late <= a[k].late, k + '：着いた後に落ちる回数が増えた'); assert.equal(B.marks, 0, '着地点選びが動いている'); }
  for (const o of [a, b]) for (const k of ['KeyW', 'none']) assert.ok(o[k].rows.filter(r => r?.at && r.d < .5).length < N * .3 && o[k].n >= N * .95, '前の試行が残っている（検査の前提）');
  if (PAGE === 'index.html') assert.ok(a.none.fell > N * .1, '前の落下が再現していない（検査の前提）'); assert.ok(solid >= N * .3 && solidMoved <= solid * .05, '落ちない撃ち方まで変えている');
  console.log('PASS jump-keep');
})().catch(e => { console.error(e); process.exit(1); });
