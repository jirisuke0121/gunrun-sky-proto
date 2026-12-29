// 旧市街の高い足場（2.5 m 以上の平らな面）ごとに、まん中で「止まって自動で撃つ」を測る。docs/MAP_WIDE_2026-12-07.md 7 章
// node tools/camp-scan.cjs <query> <difficulty> <port> <seeds> <part> <parts> [count]   例：node tools/camp-scan.cjs "" normal 8862 4 0 2
// 12/08：PAGE=temple.html で寺。SPOTS='[["名前",x,y,z],…]' で場所を決め打ち（y に近い経路の点に置く。その所に点が無ければ、同じ高さでいちばん近い点）。
// 1 フレームは実機と同じ g.frameOnce（進行＋カメラ。描画だけ空にする）。g.advance だけだとカメラが動かず、自動射撃が 1 発も撃たれない（＝ナイフだけの数字になる）。
// 出力（タブ区切り）：中央の秒・2 分持った回数・場所 x,y,z・面の広さ（経路の点の数）・各回の秒。ブラウザは同時 2 本まで。
const { open } = require('./temple/harness.cjs');
const [query, difficulty, port, seeds, part, parts, countOnly] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6], +process.argv[7], process.argv[8]];
(async () => {
  const { page, close } = await open({ page: process.env.PAGE || 'index.html', query, port, difficulty });
  await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
  const spots = process.env.SPOTS ? await page.evaluate(L => L.map(([name, x, y, z]) => { const n = __game.NAV.nodes[__game.nodeAt(x, y + .1, z)] || __game.NAV.nodes.filter(q => Math.abs(q.y - y) < .6).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0]; return { name, size: 0, at: [n.x, n.y, n.z] }; }), JSON.parse(process.env.SPOTS)) : await page.evaluate(() => {
    const g = __game, n = g.NAV.nodes, E = g.NAV.E, adj = n.map(() => []);
    for (const e of E) if (e.kind === 0 && Math.abs(n[e.from].y - n[e.to].y) < .06) adj[e.from].push(e.to);
    const comp = new Int32Array(n.length).fill(-1), out = [];
    for (let i = 0; i < n.length; i++) { if (comp[i] >= 0 || n[i].y < 2.5) continue; const q = [i], ids = []; comp[i] = out.length; while (q.length) { const a = q.pop(); ids.push(a); for (const b of adj[a]) if (comp[b] < 0) { comp[b] = out.length; q.push(b); } }
      const cx = ids.reduce((s, k) => s + n[k].x, 0) / ids.length, cz = ids.reduce((s, k) => s + n[k].z, 0) / ids.length; let best = ids[0]; for (const k of ids) if (Math.hypot(n[k].x - cx, n[k].z - cz) < Math.hypot(n[best].x - cx, n[best].z - cz)) best = k;
      out.push({ size: ids.length, at: [n[best].x, n[best].y, n[best].z] }); }
    return out.filter(s => s.size >= 2).sort((a, b) => b.size - a.size);
  });
  if (countOnly) { console.log(spots.length, JSON.stringify(spots.map(s => s.size))); return close(); }
  const mine = spots.filter((s, i) => i % parts === part);
  for (const s of mine) {
    const ts = await page.evaluate(({ SEEDS, at }) => { const g = __game, c = g.P, ts = [];
      for (let k = 0; k < SEEDS; k++) { let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false }); g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
        for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) g.frameOnce(1 / 60); ts.push(Math.round(g.GAME.t)); }
      return ts; }, { SEEDS: seeds, at: s.at });
    const sorted = [...ts].sort((a, b) => a - b);
    console.log([s.name || '', sorted[ts.length >> 1], ts.filter(t => t >= 119).length, s.at.join(','), 'n' + s.size, ts.join(' ')].join('\t'));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
