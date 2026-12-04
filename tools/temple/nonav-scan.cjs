// 人は立てるのに追手の経路の点が無い面を、全部洗い出す（12/4：崖の上が実機で無敵になったのは、居座りの候補地点を人が選んでいたから）。
// 箱の上面を 0.5 m おきに調べ、頭の上が 1.7 m 空いていて、そこに追手の点（nodeAt）が無い所を、箱ごとにまとめる。
// node tools/temple/nonav-scan.cjs [出力.json]
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/nonav.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(() => {
    const g = __game, s = __skyInternals, T = SKY_TEMPLE, M = T.MAP, res = [];
    for (const b of M.solids) { if (b.hidden || b.h1 < 0.5) continue; const pts = [];
      for (let e = b.e0 + 0.25; e < b.e1; e += 0.5) for (let n = b.n0 + 0.25; n < b.n1; n += 0.5) {
        if (M.solids.some(o => o !== b && o.h0 < b.h1 + 0.05 && o.h1 > b.h1 + 0.02 && e > o.e0 && e < o.e1 && n > o.n0 && n < o.n1)) continue; // 上に別の箱
        const [x, y, z] = T.at(e, n, b.h1); if (!s.oe(x, y + 0.05, z, 0.3, 1.7)) continue;
        const node = g.nodeAt(x, y + 0.1, z); if (node >= 0 && Math.abs(g.NAV.nodes[node].y - y) < 0.6) continue;
        pts.push([+e.toFixed(2), +n.toFixed(2)]); }
      if (pts.length) res.push({ id: b.id, part: b.part || '', type: b.type, h: b.h1, n: pts.length, area: pts.length * 0.25, c: [+(pts.reduce((a, p) => a + p[0], 0) / pts.length).toFixed(1), +(pts.reduce((a, p) => a + p[1], 0) / pts.length).toFixed(1)] }); }
    return res; });
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  const big = rows.filter(r => r.area >= 0.5).sort((a, b) => b.h - a.h);
  for (const r of big) console.log(`${r.id.padEnd(22)} ${r.type.padEnd(5)} 高さ ${String(r.h).padEnd(6)} 面積 ${String(r.area).padEnd(6)} 中心 E${r.c[0]} N${r.c[1]}  ${r.part}`);
  console.log('箱', rows.length, '（0.5 m² 以上', big.length, '）  ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
