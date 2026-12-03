// 通常の出現（22〜60 m 先・歩く道のりが 60 以下かつ 直線×1.6＋8 以下：spawn-reach.js）が、その場所に立つ人へ届くか。
// 届く点が 0 に近い場所は「通常の追手が湧かない場所」になる（guard / ambush だけが 45 秒前後で来る）。
// node tools/temple/spawn-gate.cjs [出力.json] [spots=a,b]   環境変数 TEMPLE_TV
const fs = require('node:fs'), path = require('node:path'); const { open } = require('./harness.cjs');
const src = fs.readFileSync(path.join(__dirname, 'pursuit.cjs'), 'utf8'); const SPOTS = eval('(' + /const SPOTS = (\{[\s\S]*?\n\});/.exec(src)[1] + ')');
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-spawn-gate.json', only = (process.argv[3] || '').replace('spots=', '');
  const { page, errors, close } = await open({ difficulty: 'normal', page: 'temple.html', query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const spots = Object.entries(SPOTS).filter(([id]) => !only || only.split(',').includes(id));
  const rows = await page.evaluate(({ spots }) => {
    const g = __game, c = g.P, T = window.SKY_TEMPLE, R = window.skySpawnReach, rows = [];
    T.startAt = spots[0][1][1]; g.startGame(); T.startAt = null;
    for (const [id, [name, at]] of spots) {
      const [x, y, z] = T.at(...(T.snap ? T.snap(at) : at)); c.pos.set(x, y + .003, z); c.vel.set(0, 0, 0); Object.assign(c, { onGround: true, state: 'normal' });
      c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); g.updateField();
      let cand = 0, ok = 0, best = 1e9;
      for (const u of g.NAV.nodes) { const d = Math.hypot(u.x - x, u.z - z); if (d < 22 || d > 60 || g.NAV.out[u.id].length < 3 || !(g.FIELD[u.id] < Infinity)) continue; cand++;
        if (R.allows({ x: u.x, y: u.y, z: u.z }, '', g)) ok++; /* ページの実際の判定（お寺の五重塔の上で緩める分も含む） */ best = Math.min(best, g.FIELD[u.id] - Math.min(60, 1.6 * d + 8)); }
      rows.push({ id, name, at, node: c.node, cand, ok, share: cand ? Math.round(ok / cand * 1000) / 10 : 0, over: Math.round(best * 10) / 10 });
    }
    return rows;
  }, { spots });
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  for (const r of rows.sort((a, b) => a.share - b.share)) console.log(`${String(r.share).padStart(5)}%  ${String(r.ok).padStart(5)}/${r.cand}  ${r.over > 0 ? '最短でも ' + r.over + ' 超える' : ''}  ${r.name}`);
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})();
