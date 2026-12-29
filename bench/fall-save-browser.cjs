// 命綱（fall-save.js、12/22、docs/FEEL_PASS_2026-12-22.md）：旧市街で（寺は崖に囲まれていて、走って跳んでも奈落へ落ちる縁が無い＝700 か所で 0）、縁から走って跳び、奈落へ落ちる所を集めて
//   (1) イージー・ノーマル：1 回めは町の床に戻る（ライフは減らない・体が箱に入っていない・追手から離れる）、2 回めは今までどおり落ちてライフが減る
//   (2) ハード：1 回めから落ちる  (3) ?fallSave=0：イージーでも落ちる
//   イージー・ノーマルは ?help=0（町の外へ落ちない補助 easy-help.js を外す）で回す：補助があると、跳んで落ちる縁がほとんど無く、探すだけで 4 分かかる（12/24）。
//   ノーマルも同じにした（12/29）：始めの 60 秒の補助つきで落ちる縁は、前の町で 1,351 回中 3 回・穴をふさいだ町（trap-spots.js の way）では 1,117 回中 0 回で、確かめる所が無い
//   node bench/fall-save-browser.cjs [確かめる所の数]
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const N = +process.argv[2] || 24;
const PROBE = async ({ N, second }) => {
  const g = __game, I = __skyInternals, c = I.c, F = window.skyFallSave; I.Jt.slice().forEach(z => { z.dead = true; z.remove = true; }); g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  const nodes = g.NAV.nodes, out = [], D = Math.PI / 4; let tried = 0;
  const stop = () => { for (const k of Object.keys(I.keys)) I.keys[k] = false; };
  const run = (n, a) => { // 縁へ向かって走って跳ぶ。落ちたか・戻ったか
    stop(); c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.ledge = null; c.hook = null; c.yaw = a; c.onGround = true; c.invuln = 0; c.fallGuard = 0; c.life = 5; c.lastGround.set(n.x, n.y, n.z);
    const falls = g.stats.falls, saves = g.stats.fallSaves || 0, max = { v: 0 }; let jumped = false, bad = 0;
    for (let i = 0; i < 60 * 7; i++) {
      I.keys.KeyW = true; if (!jumped && i > 12 && c.onGround && Math.hypot(c.vel.x, c.vel.z) < 5.2) { c.jumpBuf = .1; jumped = true; }
      for (const z of I.Jt) { z.dead = true; z.remove = true; } g.advance(1 / 60); // 追手は出さない（噛まれてライフが減るのと分ける）
      if (F?.flying) { I.keys.KeyW = false; if (!I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .25, 1.6)) bad++; }
      if (g.stats.falls > falls) return { r: 'fell', life: c.life };
      if ((g.stats.fallSaves || 0) > saves && !F.flying) { stop(); for (let k = 0; k < 30; k++) g.advance(1 / 60); return { r: 'saved', life: c.life, y: c.pos.y, ground: c.onGround, bad, last: F.last, falls: g.stats.falls - falls }; }
    }
    return { r: 'none' };
  };
  const seen = new Set();
  for (let s = 0; s < nodes.length && out.length < N; s++) {
    const n = nodes[(s * 7919) % nodes.length], key = Math.round(n.x / 6) + ',' + Math.round(n.z / 6); if (seen.has(key)) continue;
    for (let k = 0; k < 8; k++) { const a = k * D, dx = -Math.sin(a), dz = -Math.cos(a);
      // 先に床が無い向きだけ
      let edge = 0; for (let d = .5; d < 14; d += .5) { if (!I.near(n.x + dx * d - .1, n.z + dz * d - .1, n.x + dx * d + .1, n.z + dz * d + .1).some(b => b.solid && !b.off && b.maxY <= n.y + 3 && b.minY < n.y + 3)) { if (!edge) edge = d; } else if (edge) { edge = -1; break; } }
      if (!(edge > 1 && edge < 4)) continue; tried++; g.GAME.t = 5; F?.reset?.(); const first = run(n, a); if (first.r === 'none') continue; seen.add(key);
      const next = second && first.r === 'saved' ? run(n, a) : null; out.push({ n: [n.x, n.y, n.z].map(v => +v.toFixed(1)), k, first, next }); break; }
  }
  stop(); return { tried, out };
};
(async () => {
  for (const [page, difficulty, query, want] of [['index.html', 'easy', '&help=0', 'saved'], ['index.html', 'normal', '&help=0', 'saved'], ['index.html', 'hard', '&unlock=all', 'fell'], ['index.html', 'easy', '&help=0&fallSave=0', 'fell']]) {
    const { page: p, close, errors } = await open({ page, difficulty, query });
    try {
      const { tried, out } = await p.evaluate(PROBE, { N: want === 'saved' ? N : 5, second: want === 'saved' });
      const name = `${page} ${difficulty} ${query}`, got = out.filter(o => o.first.r === want).length;
      console.log(name, '試した', tried, '落ちる所', out.length, want, got, want === 'saved' ? JSON.stringify({ home: out.filter(o => o.first.last?.home).length, stand: out.filter(o => o.first.ground).length, bad: out.filter(o => o.first.bad > 0).length, sec: out.map(o => o.first.last?.seconds), second: out.filter(o => o.next?.r === 'fell').length }) : '');
      for (const o of out) if (o.first.r !== want || (want === 'saved' && (!o.first.ground || o.first.bad || o.first.falls))) console.log('  ', JSON.stringify(o));
      assert.ok(out.length >= 3, name + ': 落ちる所が見つからない'); assert.equal(got, out.length, name);
      if (want === 'saved') for (const o of out) { assert.equal(o.first.life, 5, 'ライフが減った'); assert.ok(o.first.ground, '床に立っていない'); assert.equal(o.first.falls, 0); assert.equal(o.first.bad, 0, '体が箱に入った'); assert.notEqual(o.next.r, 'saved', '2 回めも助かった'); }
      assert.deepEqual(errors, []);
    } finally { await close(); }
  }
  console.log('PASS fall-save');
})().catch(e => { console.error(e); process.exit(1); });
