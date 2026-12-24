// 道の計算（index.html の so）：跳び移り・飛び降りの辺の値段を覚えておく直し（zombie-routing.js の leapCosts、12/24、docs/DEVICE_FPS_2026-12-24.md）
//   いろいろな場面（扉を開ける・箱を消す・部屋に入る・詰まりの印・難易度・行き先）で、覚えた値で作った距離の表と、毎回たずねて作った表が、
//   1 ビットも違わないこと。両方の値段の決め方（ふつう oo・飛び降り好き Pd）で。あわせて 1 回の時間を比べる。
//   node bench/leap-memo-browser.cjs
const assert = require('node:assert/strict'); const { serve, launch } = require('../tools/entry/browser.cjs'), { open } = require('../tools/device-fps/same-run.cjs');
(async () => {
  const server = await serve(+process.env.PORT || 23143), browser = await launch();
  try {
    for (const map of ['index.html', 'temple.html']) {
      const { page, context, errors, start } = await open(browser, server.url, { map }); await start();
      const r = await page.evaluate(() => {
        const g = __game, S = __skyInternals, nav = S.searchNav, E = g.NAV.E, N = g.NAV.nodes.length, R = window.skyZombieRouting, rnd = window.__rng(4321), real = R.leapCosts, doors = [...new Set(E.map(e => e.door).filter(Boolean))], player = window.__sameRun(3);
        const A = new Float32Array(N), B = new Float32Array(N), bits = f => new Uint32Array(f.buffer), times = { memo: [], ask: [] }, costs = [['oo', nav.cost], ['Pd', nav.dropCost]]; let cases = 0, reached = 0, changed = 0, last = null, bad = null;
        for (let step = 0; step < 120 && !bad; step++) {
          for (let k = 0; k < 8; k++) { player.press((step * 8 + k) / 30); g.frameOnce(1 / 30); window.__vclock.step(1000 / 30); }
          if (step % 5 === 1 && doors.length) { const d = doors[Math.floor(rnd() * doors.length)]; d.off = !d.off; }                                  // 扉
          if (step % 7 === 2) { const b = g.solids[Math.floor(rnd() * g.solids.length)]; b.off = !b.off; }                                             // 壊れる箱の代わり
          if (step % 4 === 3) for (let k = 0; k < 6; k++) g.jamNavigationEdge?.(Math.floor(rnd() * E.length), S.ceRef() + rnd() * 3);                   // 詰まりの印
          if (step % 11 === 5) S.indoorAccess?.observe?.({ x: rnd() * 80 - 40, y: rnd() * 10, z: rnd() * 40 - 20 });                                    // 部屋に入る
          for (const [name, cost] of costs) {
            const targets = [Math.floor(rnd() * N)], limit = rnd() < .3 ? 200 : 400, memo = nav.memo();   // memo：歩く辺の覚え（oo の分。Pd は渡さない＝全部たずねる）
            const own = name === 'oo' ? memo : new Float64Array(E.length).fill(NaN);
            R.leapCosts = real; nav.field(targets, cost, limit, A, null, own);
            R.leapCosts = () => null; nav.field(targets, cost, limit, B, null, own); R.leapCosts = real;
            const a = bits(A), b = bits(B); cases++; for (let i = 0; i < N; i++) { if (a[i] !== b[i]) { bad = { step, name, i, a: A[i], b: B[i] }; break; } if (A[i] < 1e9) reached++; }
            let sum = 0; for (let i = 0; i < N; i++) if (A[i] < 1e9) sum += A[i]; if (sum !== last) changed++; last = sum;
          }
        }
        // 時間：場面が変わらない間（ふだんの計算し直しは、ほとんどこれ）を、覚えた値・毎回たずねるの交互に
        for (let k = 0; k < 60; k++) { const targets = [Math.floor(rnd() * N)], memo = nav.memo(); for (const [list, f] of [[times.memo, real], [times.ask, () => null]]) { R.leapCosts = f; nav.field(targets, nav.cost, 400, A, null, memo); const t = window.__realNow(); nav.field(targets, nav.cost, 400, A, null, memo); list.push(window.__realNow() - t); } } R.leapCosts = real;
        player.stop(); const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; return { bad, cases, reached: Math.round(reached / cases), nodes: N, changed, memo: mid(times.memo), ask: mid(times.ask), leaps: E.filter(e => e.kind >= 6).length, doors: doors.length };
      });
      console.log(`${map}：場面 ${r.cases}（表が前と違った場面 ${r.changed}）・違い ${r.bad ? JSON.stringify(r.bad) : 'なし'}・届く点 ${r.reached}/${r.nodes}・跳びの辺 ${r.leaps}・1 回 ${r.ask.toFixed(2)} → ${r.memo.toFixed(2)} ms`);
      assert.equal(r.bad, null); assert.ok(r.cases >= 200 && r.changed > 150 && r.reached > r.nodes * .3); assert.ok(r.memo < r.ask, '速くなっていない'); assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.stop(); }
  console.log('PASS leap-memo');
})().catch(e => { console.error(e); process.exit(1); });
