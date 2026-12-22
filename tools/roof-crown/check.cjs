// 案を置いた町の確かめ（時間を測らない物だけ）。node tools/roof-crown/check.cjs <案|none> <出力.json> [port]
// 足した面に追手の経路の点があるか・地面（中央の屋上の下の通り）と中央の屋上から追手が来る道のり・その面から下りられるか・描画命令と三角形・箱の一覧。
const fs = require('fs'), { open } = require('../temple/harness.cjs'), PLANS = require('./plans.js');
const [id, out, port] = [process.argv[2], process.argv[3], +process.argv[4] || 9742];
(async () => {
  const h = await open({ page: 'index.html', query: id === 'none' ? '' : `&crown=${id}`, port, viewport: { width: 812, height: 375 } });
  try {
    const pts = Object.entries(PLANS).flatMap(([p, P]) => p === id ? Object.entries(P.routes).flatMap(([r, R]) => R.pts.filter(q => q[3] !== 'bar' && q[3] !== 'hang').map(q => [r, ...q.slice(0, 3)])) : []);
    const r = await h.page.evaluate(({ pts, id }) => {
      const g = __game, I = __skyInternals, N = g.NAV.nodes, f = v => Math.round(v * 100) / 100, near = (x, y, z) => { let b = -1, d = 1.6; N.forEach((n, i) => { const e = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 1.5; if (e < d) { d = e; b = i; } }); return b; };
      const field = new Float32Array(N.length), dist = (to, from) => { field.fill(Infinity); I.decoyField(to, field); return from.map(i => i < 0 ? null : field[i] === Infinity ? -1 : f(field[i])); };
      const starts = { 屋上の西: near(-8, 8, -5), 屋上の南: near(8, 8, 8), 地面の西: near(-20, 0, 8), 地面の東: near(18, 0, 3) }, S = Object.values(starts);
      const spots = pts.map(([r, x, y, z]) => { const n = near(x, y, z); return { r, at: [x, y, z], node: n < 0 ? null : [f(N[n].x), f(N[n].y), f(N[n].z)], from: n < 0 ? null : dist(n, S), back: n < 0 ? null : dist(S[0], [n])[0] }; });
      const crown = g.near(-20, -20, 20, 20).filter(b => b.roofCrown && !b.off), big = crown.filter(b => !b.hidden).map(b => { const c = N.filter(n => n.x > b.minX - .1 && n.x < b.maxX + .1 && n.z > b.minZ - .1 && n.z < b.maxZ + .1 && Math.abs(n.y - b.maxY) < .15).length; return [b.roofCrown, f(b.maxY), c]; });
      const R = g.debug.renderer, info = []; g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const z of g.zombies) { z.dead = true; z.remove = true; }
      for (const [x, y, z, yaw] of [[-12, 8, -12, -2.4], [12, 8, 12, .8], [-25, 7, 5, -1.57], [33, 12, -3.4, 1.57]]) { g.placeAt({ x, y: y + .02, z, yaw }); for (let i = 0; i < 40; i++) g.frameOnce(1 / 60); info.push([R.info.render.calls, R.info.render.triangles]); }
      return { id, nodes: N.length, starts: Object.keys(starts), spots, big, info, boxes: I.jn.filter(b => !b.off && !b.roofCrown && b.maxY - b.minY > .04 && b.maxY > -1).map(b => [f(b.minX), f(Math.max(b.minY, -3)), f(b.minZ), f(b.maxX), f(b.maxY), f(b.maxZ), b.type || '', b.hidden ? 1 : 0, b.tint != null ? b.tint : -1]) };
    }, { pts, id });
    r.errors = h.errors.slice(0, 3); fs.writeFileSync(out, JSON.stringify(r));
    console.log(id, '経路の点', r.nodes, '描画（命令・三角形）', JSON.stringify(r.info), r.errors.join(' | ')); console.log(' 面：', r.big.map(b => b.join(' ')).join(' / '));
    for (const s of r.spots) console.log('', s.r, s.at.join(','), s.node ? '点あり' : '★点なし', '来る道のり', JSON.stringify(s.from), '戻る', s.back);
  } finally { await h.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; setTimeout(() => process.exit(1), 500); });
