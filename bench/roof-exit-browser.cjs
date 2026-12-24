// 屋根に乗った追手が、行ったり来たりせずに降りて来る（12/25、docs/OLD_CHECKS_2026-12-24.md の 1-7）。node bench/roof-exit-browser.cjs
//   12/22 に切妻を載せた家 #67 の屋根で、追手の 4 割が棟をまたいで往復し続け、来なかった（開始時の追手も 25 体に 1 体）。屋根の点ぜんぶから、走者 5 か所ずつ。
//   町じゅうの屋根は tools/zombie-stuck.cjs roofs、町ぜんたいは all。
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs'), { RUN } = require('../tools/zombie-stuck.cjs');
(async () => {
  const g = await open({ page: 'index.html', port: 8976, query: '&campRush=0&returnRush=0&loopRush=0', difficulty: 'normal' });
  try {
    const starts = await g.page.evaluate(() => __game.NAV.nodes.filter(n => n.x >= -20 && n.x <= -16 && n.z >= 3 && n.z <= 8 && n.y > 6.9).map(n => [n.x, n.y, n.z])); assert.ok(starts.length >= 9, '家 #67 の屋根に経路の点がある（検査の前提）：' + starts.length);
    const { out } = await g.page.evaluate(`(${RUN})(${JSON.stringify({ starts, K: 5, SEC: 25, seed: 11, trace: false })})`); let n = 0, late = 0, stay = 0; for (const o of Object.values(out)) { n += o.n; late += o.late; stay += o.stay; if (o.stay) console.log('出られない', o.eg.join('／')); }
    console.log(`家 #67 の屋根：点 ${starts.length}・${n} 回・屋根から出られない ${stay}・25 秒で来ない ${late}`); assert.equal(stay, 0, '屋根の上で行ったり来たりしている'); assert.ok(late <= n * .1, '来ない追手が多い'); assert.deepEqual(g.errors, []);
    console.log('PASS roof-exit');
  } finally { await g.close(); }
})().catch(e => { console.error(e); process.exit(1); });
