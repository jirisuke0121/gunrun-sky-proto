// 乗り越えの技が出る所を、町ぜんたいで数える（docs/FLOW_VAULT_2026-12-24.md）。足場の点ごとに 8 方向、走って手前で押したことにして計画だけ見る。
//   node tools/vault/survey.cjs <出力.json>     PAGE=temple.html
const { open } = require('../temple/harness.cjs'), fs = require('node:fs');
(async () => {
  const { page, errors, close } = await open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8872, query: '&paraglider=0&vault=1' });
  const r = await page.evaluate(() => {
    const F = window.skyFlowVault, N = __game.NAV.nodes, out = [], why = {};
    for (let id = 0; id < N.length; id++) for (let q = 0; q < 8; q++) {
      const a = q * Math.PI / 4, n = N[id], p = F.plan(F.world, { x: n.x, y: n.y, z: n.z }, { x: Math.sin(a), z: Math.cos(a) }, 6);
      if (p.why) { why[p.why] = (why[p.why] || 0) + 1; continue; }
      out.push({ id, q, kind: p.kind, rise: p.rise, depth: p.depth, edge: p.edge, land: p.land, T: p.T, end: p.end, from: [n.x, n.y, n.z], to: [p.x, p.y, p.z] });
    }
    return { nodes: N.length, out, why };
  });
  fs.writeFileSync(process.argv[2], JSON.stringify(r)); const by = {}; for (const o of r.out) by[o.kind] = (by[o.kind] || 0) + 1;
  console.log('点', r.nodes, by, r.why, errors.slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
