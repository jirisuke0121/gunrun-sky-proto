// 骨組み屋根（?frames=1、docs/FRAME_ROOFS_2026-12-28.md）：前に倒すだけで東の町まで通る・抜けた所と隙間は落ちる・追手も跳ぶ・下からの近道を作らない・切のときは何も無い
const assert = require('assert'), { open } = require('../tools/temple/harness.cjs');
(async () => {
  const start = async (query, port) => { const o = await open({ page: 'index.html', port, difficulty: 'normal', query: query + '&campRush=0&returnRush=0&loopRush=0&unlock=all', viewport: { width: 480, height: 270 } }); await o.page.addScriptTag({ path: __dirname + '/../tools/flow/lib.js' }); return o; };
  const cost = page => page.evaluate(() => { const g = __game, N = g.NAV.nodes, I = __skyInternals, f = new Float32Array(N.length), at = (x, y, z) => g.nodeAt(x, y + .1, z), P = { 中央: at(12, 8, 10), 地面: at(48, -1, 2), 家: at(43, 4.4, 9), 西: at(19, 7.49, 10), 東: at(34, 6.98, 9), 広場: at(51, 3.9, 9), 外周: at(55, 3.6, 2), 北: at(54, 3.4, -7) }, out = {};
    for (const [a, b] of [['地面', '中央'], ['家', '中央'], ['中央', '西'], ['西', '東'], ['東', '西'], ['東', '家'], ['西', '中央'], ['家', '東'], ['家', '広場'], ['広場', '外周'], ['外周', '北'], ['広場', '家']]) { if (P[a] < 0 || P[b] < 0) continue; f.fill(Infinity); I.decoyField(P[b], f); out[a + '→' + b] = +f[P[a]].toFixed(1); } return out; });
  let o = await start('', 9581), before; try { const r = await o.page.evaluate(() => ({ on: SKY_FRAME_ROOFS.on, boxes: __skyInternals.jn.filter(b => b.frameRoof).length, floor: __game.st(19, 10).filter(v => v > 5 && v < 9) })); assert.deepEqual(r, { on: false, boxes: 0, floor: [] }); before = await cost(o.page); } finally { await o.close(); }
  o = await start('&frames=1', 9582); try {
    const r = await o.page.evaluate(() => { const { g, c, K } = F, go = (p, to, sec, press) => { const dx = to[0] - p[0], dz = to[1] - p[2]; F.reset(...p, F.yawTo(dx, dz)); let slow = 0; for (let i = 0; i < 60 * sec; i++) { F.quiet(); c.yaw = F.yawTo(to[0] - c.pos.x, to[1] - c.pos.z); K.KeyW = true; if (press && press(c)) F.jump(); g.advance(1 / 60); if (i > 20 && Math.hypot(c.vel.x, c.vel.z) < 5.5) slow++; if (c.pos.y < -2 || Math.hypot(to[0] - c.pos.x, to[1] - c.pos.z) < .6) break; } return { p: c.pos.toArray().map(v => +v.toFixed(1)), slow }; };
      const through = []; for (let k = 0; k < 8; k++) through.push(go([8, 8, 9 + k * .4], [43, 9 + k * .15], 9));
      const hole = F.floorAt(21.9, 9.5, 7.49) ?? F.floorAt(32.1, 11.5, 6.98) ?? F.floorAt(54.5, -5.3, 3.4), gap = F.floorAt(26, 10, 7.2, 1.5); // 決め技：縁の手前・自動の跳びの直後に押すと、行きも戻りも出る
      const V = skyFlowVault, key = t => { for (const w of [window, document]) w.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); }, tricks = {};
      for (const [name, p, to] of [['中央→西', [8, 8, 9.4], [19, 9.4]], ['西→東', [18.5, 7.49, 12], [30, 11.6]], ['東→家', [29, 6.98, 8.8], [43, 9]], ['家→広場', [41.5, 4.4, 8.4], [51, 8.4]], ['東→西', [35.5, 6.98, 9], [23, 9.4]], ['西→中央', [23.6, 7.49, 12], [11, 11.8]]]) for (const lead of [1.5, .8, -.08]) {
        const dx = to[0] - p[0], dz = to[1] - p[2], l = Math.hypot(dx, dz), n0 = Object.values(V.counts.gap).reduce((a, b) => a + b, 0); F.reset(...p, F.yawTo(dx, dz)); let done = 0, air = 0;
        for (let i = 0; i < 260 && !(done && i > done + 40); i++) { F.quiet(); c.yaw = F.yawTo(dx, dz); K.KeyW = true; air = c.onGround ? 0 : air + 1 / 60; if (!done) { let e = 9; if (c.onGround) for (let s = .1; s < 2; s += .1) if (!g.st(c.pos.x + dx / l * s, c.pos.z + dz / l * s).some(v => Math.abs(v - c.pos.y) < .35)) { e = s; break; } if (lead > 0 ? e <= lead : air >= -lead) { key('keydown'); done = i + 1; } } else if (i === done + 3) key('keyup'); g.advance(1 / 60); } key('keyup');
        tricks[name] = (tricks[name] || 0) + (Object.values(V.counts.gap).reduce((a, b) => a + b, 0) > n0 ? 1 : 0); }
      return { through, hole, gap, tricks, leaps: SKY_FRAME_ROOFS.leaps }; });
    console.log(JSON.stringify(r.through)); for (const t of r.through) { assert.ok(t.p[0] > 42 && Math.abs(t.p[1] - 4.4) < .3, '東の町まで通らない ' + t.p); assert.ok(t.slow < 6, '途中で速さが落ちた ' + t.slow); }
    assert.equal(r.hole, null, '梁の抜けた所に床がある'); assert.equal(r.gap, null, '屋根の間に床がある'); assert.ok(r.leaps > 40);
    console.log(r.tricks); for (const k in r.tricks) assert.ok(r.tricks[k] >= 2, '決め技が出ない ' + k + ' ' + r.tricks[k] + '/3');
    const after = await cost(o.page); console.log(before, after); for (const k of ['地面→中央', '家→中央']) assert.ok(after[k] >= before[k] - 1, '下からの近道ができた ' + k); for (const k of ['中央→西', '西→東', '東→西', '東→家', '西→中央', '家→東', '家→広場', '広場→外周', '外周→北', '広場→家']) assert.ok(after[k] < 30, '追手が跳べない ' + k + ' ' + after[k]);
    assert.deepEqual(o.errors.filter(e => !/404|ERR_/.test(e)), []); } finally { await o.close(); }
  console.log('frame-roofs: ok');
})().catch(e => { console.error(e); process.exit(1); });
