// 実ゲームが作った追手の経路の網（NAV）を書き出す。node tools/temple/export-nav.cjs [出力.json]
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-nav.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const data = await page.evaluate(() => {
    const g = __game, N = g.NAV, r = v => Math.round(v * 100) / 100;
    return { nodes: N.nodes.map(n => [r(n.x), r(n.y), r(n.z)]),
      edges: N.E.filter(Boolean).map(e => [e.from, e.to, e.kind, r(e.len || 0), r(e.climb || 0), r(e.fall || 0)]),
      solids: __skyInternals.jn.map(b => ({ id: b.temple || (b.blastBarrel ? 'barrel:' + b.blastBarrel : ''), type: b.type, box: [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ].map(r) })) };
  });
  fs.writeFileSync(out, JSON.stringify(data)); console.log(out, data.nodes.length, 'nodes', data.edges.length, 'edges', 'errors', errors.length);
  await close();
})().catch(e => { console.error(e); process.exit(1); });
