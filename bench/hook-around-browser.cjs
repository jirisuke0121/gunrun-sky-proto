// キーのフック（12/22、hook-targeting.js の around、docs/FEEL_PASS_2026-12-22.md）：
//   (1) 正面に印が無くても、まわりに届くフックがあれば Q で掛かる  (2) 印があるときは今までどおり印の支点  (3) ?hookAround=0 は空振り
//   (4) 待ち時間中は掛からない  (5) スマホは印が無いタップでは掛からない（今までどおり）  (6) 掛かった先で床に着く（落ちない）
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const RUN = async on => {
  const g = __game, I = __skyInternals, c = I.c, H = I.hookAssist(); g.GAME.spawnT = g.GAME.surgeT = 1e9; const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  const nodes = g.NAV.nodes, res = { tested: 0, hooked: 0, cooldown: 0, same: 0, marked: 0, land: 0, fell: 0, saved: 0, stuck: 0 }; const seen = new Set();
  const place = (n, a) => { I.z.t = 5; skyFallSave.reset(); c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.hook = null; c.ledge = null; c.onGround = true; c.yaw = a; c.pitch = 0; c.hookCD = 0; c.invuln = 1e9; c.life = 5; c.lastGround.copy(c.pos); for (const z of I.Jt) { z.dead = true; z.remove = true; } g.frameOnce(0); };
  const press = () => { c.hookPressed = true; c.skyHookSource = 'key'; g.advance(1 / 60); };
  // 12/29：70 → 200 点。70 点だと、もともと落ちやすい所（町の 1.7%）が見本に多めに入るだけで合否が変わった（地図の前後を同じ始点 511 点で比べると、落ちる所は同じ）
  for (let s = 0; s < nodes.length && res.tested < 200; s++) {
    const n = nodes[(s * 7919) % nodes.length], key = Math.round(n.x / 7) + ',' + Math.round(n.z / 7) + ',' + Math.round(n.y / 4); if (seen.has(key)) continue; seen.add(key);
    const a = (s * 2.399) % 6.283; place(n, a); const mark = H.target();
    if (mark) { if (res.marked < 12) { press(); res.marked++; if (c.hook === mark) res.same++; } continue; }
    if (!H.around) continue; place(n, a); const near = on ? H.around() : null; if (on && !near) continue;
    if (!on) { c.yaw = a; } res.tested++;
    c.hookCD = 2; press(); if (c.state === 'hook') res.cooldown++;
    place(n, a); press(); if (c.state !== 'hook' && c.pos.distanceTo(n) >= .3) { res.tested--; continue; }   // 置いた体が段に入って別の所へ乗せ直された点は数えない（12/29：寺で 115 点中 16 点。見本の並びが変わるだけで合否が変わった）
    if (c.state !== 'hook') { (res.miss ||= []).push([n.x, n.y, n.z, c.state, near && near.map(v => +v.toFixed(1)), !!H.around(), +c.pos.distanceTo(n).toFixed(2)]); continue; } res.hooked++;
    const falls = g.stats.falls; let ok = false; for (let i = 0; i < 60 * 8; i++) { for (const z of I.Jt) { z.dead = true; z.remove = true; } g.advance(1 / 60); if (g.stats.falls > falls) break; if (i > 10 && c.onGround && c.state === 'normal') { ok = true; break; } }
    if (g.stats.falls > falls) res.fell++; else if (skyFallSave.used) res.saved++; else if (ok) res.land++; else res.stuck++;
  }
  return res;
};
(async () => {
  for (const [page, query, on, touch] of [['index.html', '', true], ['temple.html', '', true], ['index.html', '&hookAround=0', false], ['index.html', '', false, true]]) {
    const { page: p, close, errors } = await open({ page, query, touch, viewport: touch ? { width: 844, height: 390 } : undefined });
    try {
      const r = await p.evaluate(RUN, on); delete r.miss; // 掛からないのは、置いた体が段に入って上へ乗せ直された所 console.log(page, query, touch ? 'スマホ' : 'PC', JSON.stringify(r));
      assert.equal(r.cooldown, 0); assert.equal(r.same, r.marked, '印の支点と違う所へ掛かった');
      if (on) { assert.ok(r.tested >= 30); assert.ok(r.hooked >= r.tested * .85); assert.ok(r.fell + r.saved <= r.hooked * .05, '落ちすぎ'); } else assert.equal(r.hooked, 0);
      assert.deepEqual(errors, []);
    } finally { await close(); }
  }
  console.log('PASS hook-around');
})().catch(e => { console.error(e); process.exit(1); });
