// 堂の中（金堂・講堂）の床に、追手の経路の点があるかを文字の地図で出す。node tools/temple/room-map.cjs
//   o = 点がある、. = 人は立てるのに点が無い、# = 頭の上 1.7 m が空いていない（壁・柱）、空白 = 床が無い
const { open } = require('./harness.cjs');
(async () => {
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const out = await page.evaluate(() => {
    const g = __game, s = __skyInternals, T = SKY_TEMPLE, M = T.MAP, rows = [];
    for (const [name, e0, e1, n0, n1, h] of [['金堂（床 1.2 m）', 25, 47.5, 23.5, 40.5, 1.2], ['講堂（床 0 m）', 22.5, 49.5, 44, 58.5, 0], ['金堂の脇壇（2.2 m）', 26, 31, 29, 35, 2.2]]) {
      rows.push(`■ ${name}  東経 ${e0}〜${e1}（左→右）・北緯 ${n1}〜${n0}（上→下）`);
      for (let n = n1 - 0.25; n > n0; n -= 0.5) { let line = (n.toFixed(2) + '   ').slice(0, 6) + ' ';
        for (let e = e0 + 0.25; e < e1; e += 0.5) { const [x, y, z] = T.at(e, n, h);
          const floor = M.solids.some(b => !b.hidden && e > b.e0 && e < b.e1 && n > b.n0 && n < b.n1 && Math.abs(b.h1 - h) < 0.05 && b.type !== 'mono');
          if (!floor) { line += ' '; continue; }
          if (!s.oe(x, y + 0.05, z, 0.3, 1.7)) { line += '#'; continue; }
          const k = g.nodeAt(x, y + 0.1, z); line += k >= 0 && Math.abs(g.NAV.nodes[k].y - y) < 0.6 ? 'o' : '.'; }
        rows.push(line); } }
    return rows; });
  console.log(out.join('\n')); console.log('errors', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
