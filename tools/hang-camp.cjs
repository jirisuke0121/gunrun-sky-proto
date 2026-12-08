// ぶら下がったまま自動で撃つ（取っ手を置いたら 16 回測る。AGENTS.md）。camp-scan.cjs の「止まって撃つ」の取っ手版。
//   PAGE=temple.html node tools/hang-camp.cjs [追加のクエリ] [難易度] [ポート] [回数] [取っ手の id,…]
//   人を取っ手の真ん中にぶら下げ、入力なしで 2 分まで回す（g.frameOnce なので自動射撃が撃つ。ぶら下がる間は撃てない）。
//   つかまれて落ちたら、その下の床で止まって撃つのと同じになる。出力：取っ手・中央の秒・2 分持った回数・始めにぶら下がれた回数・終わりもぶら下がっていた回数・秒の並び。
const { open } = require('./temple/harness.cjs');
const [query = '', difficulty = 'normal', port = 8874, seeds = 16, only = ''] = [process.argv[2], process.argv[3], +process.argv[4] || undefined, +process.argv[5] || undefined, process.argv[6]];
(async () => {
  const { page, close } = await open({ page: process.env.PAGE || 'index.html', query, port, difficulty });
  await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
  const ids = await page.evaluate(() => skyLedgeHang.holds.map(h => h.id));
  const mine = only ? ids.filter(id => only.split(',').includes(id)) : ids;
  for (const id of mine) {
    const r = await page.evaluate(({ SEEDS, id }) => {
      const g = __game, c = g.P, H = skyLedgeHang, ts = []; let hung = 0, still = 0;
      for (let k = 0; k < SEEDS; k++) {
        let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
        const h = H.holds.find(q => q.id === id), p = H.place(h, h.len / 2);
        g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(-h.n.x * 1.2, 0, -h.n.z * 1.2); window.skyIndoorAccess?.reset?.(c.pos); // 壁へ向かう速さを少し（止まっていると、つかむ向きの判定が前の走りの向きのまま）
        for (let i = 0; i < 30; i++) g.frameOnce(1 / 60);
        if (H.active()) hung++;
        for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) g.frameOnce(1 / 60);
        if (H.active()) still++;
        ts.push(Math.round(g.GAME.t));
      }
      return { ts, hung, still };
    }, { SEEDS: seeds, id });
    const sorted = [...r.ts].sort((a, b) => a - b);
    console.log([id, sorted[r.ts.length >> 1], r.ts.filter(t => t >= 119).length, `hung ${r.hung}/${seeds}`, `still ${r.still}`, r.ts.join(' ')].join('\t'));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
