// 壁の途中から蹴ると、体が何かに当たらないか（12/31、docs/WALL_KICKS_2026-12-28.md 15 章）。壁に付いてから 0.05 秒ごとに、o＝着ける・w＝蹴ってすぐ当たる・x＝途中で当たる。
//   ［］の中が、今の決まりで蹴れる間。ここに o 以外があれば、その場所に least（手前）か grace（終わり）を付ける
//   node tools/wall-kicks/early.cjs [temple.html]
const { open } = require('../temple/harness.cjs');
(async () => { const { page, close } = await open({ page: process.argv[2] || 'index.html', port: +process.env.PORT || 9701, difficulty: 'normal', query: '&campRush=0' + (process.env.QUERY || ''), viewport: { width: 480, height: 270 } });
  const r = await page.evaluate(() => { const I = __skyInternals, S = skyWallKicks, g = I.U.gravity, out = [];
    for (const k in S.list) { const L = S.list[k], w = S.plan(L, 'wall', { x: L.on[0] + L.n[0] * 2, y: L.on[1] - 1, z: L.on[2] + L.n[1] * 2 }, g); let row = '', bad = 0;
      for (let u = 0; u <= L.run + .4; u += .05) { const f = w.at(w.T0 + u + 1e-4), p = S.plan(L, 'kick', { x: f[0], y: f[1], z: f[2] }, g), can = u >= L.run ? w.T0 + u < w.T2 - .01 : S.canKick(L, f, u + 1e-4); let ok = 'o'; for (let t = .04; t < p.T - .03; t += 1 / 60) { const q = p.at(t); if (!I.oe(q[0], q[1] + .06, q[2], .28, 1.5)) { ok = t < .3 ? 'w' : 'x'; break; } } if (can && ok !== 'o') bad++; row += can ? `[${ok}]` : ok; }
      out.push([L.name, L.run, bad, row]); } return out; });
  for (const [n, run, bad, row] of r) console.log(`${bad ? '×' : '○'} ${n}（走る ${run} 秒）${row}`); await close(); process.exit(r.some(v => v[2]) ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
