// ジャンプ弾（jump-gun.js・jump-pickups.js、docs/ROOF_SLIDE_2026-12-22.md の 3 章）
//   (1) 町のいろいろな床から、いろいろな向きで撃つ：町の外へ落ちる割合を、着地点を選ぶ・選ばない（?jumpAim=0）で比べる  (2) 着地点へ着く  (3) 横へ入れたら自分で曲がれる
//   (4) 拾う所が人の進む先へ付いてくる（?jumpDrops=0 では動かない）
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const PAGE = process.env.PAGE || 'index.html', N = +process.argv[2] || 120;
const RUN = ({ N, hold }) => { const g = __game, I = __skyInternals, c = I.c, J = skyJumpGun, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  let seed = 20261222; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), quiet = () => { for (const z of I.Jt) { z.dead = true; z.remove = true; } }, keys = k => { for (const q of Object.keys(I.keys)) I.keys[q] = false; if (k) I.keys[k] = true; };
  const nodes = g.NAV.nodes.filter((n, i) => skyRescue.interior[i] && I.oe(n.x, n.y + .05, n.z, .3, 11)), out = { n: 0, noLaunch: 0, fell: 0, aimed: 0, miss: [], ms: 0, far: [], up: [], fells: [] };
  for (let i = 0; i < N; i++) { const n = nodes[Math.floor(rnd() * nodes.length)]; g.GAME.t = 20; quiet(); keys(); skyFallSave?.reset?.(); J.reset(); c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.h = 1.75; c.onGround = true; c.invuln = 1e9; c.life = 9; c.lives = 9; c.lastGround.copy(c.pos); const yaw = rnd() * Math.PI * 2; c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; J.grant(); g.advance(1 / 60); quiet(); c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw;
    const falls = g.stats.falls, t0 = performance.now(); if (!J.use()) { out.noLaunch++; continue; } out.ms = Math.max(out.ms, performance.now() - t0); out.n++; const to = J.flight?.to; if (to) out.aimed++;
    if (hold === 'KeyW') keys(hold); let fell = false, k = 0; const free = J.flight; for (; k < 60 * 5; k++) { quiet(); if (k === 25 && hold === 'KeyA') keys(hold); g.advance(1 / 60); if (g.stats.falls > falls || c.pos.y < -6) { fell = true; break; } if (k > 20 && (c.onGround || c.state !== 'normal')) break; }
    if (fell) { out.fell++; out.fells.push([n.x, n.y, n.z, yaw, to && to.x, to && to.y, to && to.z].map(v => v && +v.toFixed(1))); } else { out.far.push(Math.hypot(c.pos.x - n.x, c.pos.z - n.z)); out.up.push(c.pos.y - n.y); if (to) out.miss.push(Math.hypot(c.pos.x - to.x, c.pos.y - to.y, c.pos.z - to.z)); } }
  keys(); const med = a => a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2) : null; out.missOver1 = out.miss.filter(v => v > 1).length; out.miss = med(out.miss); out.far = med(out.far); out.up = med(out.up); out.ms = +out.ms.toFixed(1); out.fells = out.fells.slice(0, 6); return out; };
const DROPS = () => { const g = __game, I = __skyInternals, c = I.c, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9; skyJumpPickups.reset(); g.GAME.t = 1; const at = [[-30, 5.5, 2], [38, 7.4, 4]], out = [];
  for (const [x, , z] of at) { const n = g.NAV.nodes.filter((_, i) => skyRescue.interior[i]).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; for (let i = 0; i < 60 * 26; i++) { for (const q of I.Jt) { q.dead = true; q.remove = true; } c.pos.set(n.x, n.y + .01, n.z); c.vel.set(0, 0, 0); c.onGround = true; c.invuln = 1e9; g.GAME.t = 10 + i / 60; g.advance(1 / 60); } out.push(skyJumpPickups.pickups.map(p => +Math.hypot(p.position[0] - n.x, p.position[2] - n.z).toFixed(1))); }
  return out; };
(async () => {
  const res = {};
  for (const [name, query] of [['前', '&jumpAim=0&jumpDrops=0&jumpKeep=0&fallSave=0'], ['今', '&jumpAim=1&jumpDrops=1&fallSave=0']]) { const g = await open({ page: PAGE, query });
    try { res[name] = { forward: await g.page.evaluate(RUN, { N, hold: 'KeyW' }), still: await g.page.evaluate(RUN, { N: N >> 1, hold: '' }), side: await g.page.evaluate(RUN, { N: N >> 1, hold: 'KeyA' }) }; if (PAGE === 'index.html') res[name].drops = await g.page.evaluate(DROPS); console.log(name, JSON.stringify(res[name])); assert.deepEqual(g.errors, []); } finally { await g.close(); } }
  const a = res['前'], b = res['今'], rate = o => o.fell / o.n;
  assert.ok(rate(b.forward) < .06 && rate(b.still) < .06, '落ちすぎ'); assert.ok(rate(b.forward) < rate(a.forward) * .4, '前より減っていない'); assert.ok(b.forward.aimed >= b.forward.n * .85, '着地点が選べない'); assert.ok(b.forward.miss < .6, '印の所へ着いていない');
  assert.ok(b.side.missOver1 >= b.side.miss && b.side.miss > 2, '横へ入れても曲がれない');
  if (b.drops) for (const d of b.drops) assert.ok(Math.min(...d) < 26, '拾う所が付いてこない');
  console.log('PASS jump-aim');
})().catch(e => { console.error(e); process.exit(1); });
