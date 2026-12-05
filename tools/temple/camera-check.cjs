// カメラ：場所ごとに、立つ点（1 m 格子）× 8 方向で、三人称のカメラが (a) 壁の中に入る (b) 壁から 0.2 m 以内（画面が壁でふさがる）(c) 人の頭が壁に隠れる 割合。
//   node tools/temple/camera-check.cjs [出力.json] [tv]
const { open } = require('./harness.cjs');
const out = process.argv[2] || '/tmp/camera.json', tv = process.argv[3] || '';
const AREAS = {
  '中庭（比べる）': [20, 26, 21, 31, 0], '金堂の外陣': [29.3, 42.7, 28.3, 35.7, 1.2], '金堂の須弥壇': [32.3, 39.7, 30.8, 33.2, 2.2], '講堂の中': [25.8, 46.2, 48.8, 56.2, 0],
  '講堂の天井裏': [25.8, 46.2, 48.8, 56.2, 3.6], '五重塔の中': [64.3, 67.7, 30.3, 33.7, 0.25], '五重塔の踊り場': [64.3, 67.7, 30.3, 33.7, 10.6],
};
(async () => {
  const { page, close } = await open({ difficulty: 'normal', query: tv ? '&tv=' + tv : '' });
  const res = await page.evaluate(AREAS => {
    const g = __game, c = g.P; g.setMode && 0; const _=0, T = window.SKY_TEMPLE, M = T.MAP, o = M.origin, S = M.solids; g.startGame(); g.setMode('play'); g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 1e9;
    const cam = g.debug.camera, des = v => [v.x + o.e, o.n - v.z, v.y];
    const inBox = (s, p, m = 0) => p[0] > s.e0 - m && p[0] < s.e1 + m && p[1] > s.n0 - m && p[1] < s.n1 + m && p[2] > s.h0 - m && p[2] < s.h1 + m;
    const segHit = (a, b) => { for (let i = 1; i < 20; i++) { const t = i / 20, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; if (S.some(s => inBox(s, p, -0.02))) return true; } return false; };
    const out = {};
    for (const [name, [e0, e1, n0, n1, fl]] of Object.entries(AREAS)) {
      let n = 0, inside = 0, near = 0, hidden = 0; const ex = [];
      const st = (e1 - e0) * (n1 - n0) > 60 ? 2 : 1; for (let e = Math.ceil(e0); e <= e1; e += st) for (let nn = Math.ceil(n0); nn <= n1; nn += st) {
        const top = S.filter(s => e > s.e0 && e < s.e1 && nn > s.n0 && nn < s.n1 && s.h1 <= fl + 0.05).reduce((m, s) => Math.max(m, s.h1), -99);
        if (Math.abs(top - fl) > 0.06) continue; if (S.some(s => inBox(s, [e, nn, fl + 0.9], 0.25))) continue;   // 立てない所
        for (let k = 0; k < 8; k++) { const yaw = k / 8 * Math.PI * 2, [x, y, z] = T.at(e, nn, fl);
          g.placeAt({ x, y: y + 0.003, z, yaw }); c.vel.set(0, 0, 0);
          for (let i = 0; i < 14; i++) g.frameOnce(1 / 60);
          const p = des(cam.position), head = [e, nn, fl + 1.5]; n++;
          const isIn = S.some(s => inBox(s, p)), isNear = !isIn && S.some(s => inBox(s, p, 0.2)), isHid = !isIn && segHit(p, head);
          if (isIn) inside++; if (isNear) near++; if (isHid) hidden++; if ((isIn || isHid) && ex.length < 4) ex.push([e, nn, k, p.map(v => Math.round(v * 10) / 10)]); } }
      out[name] = { n, inside: +(inside / n * 100).toFixed(1), near: +(near / n * 100).toFixed(1), hidden: +(hidden / n * 100).toFixed(1), ex }; }
    return out; }, AREAS);
  require('fs').writeFileSync(out, JSON.stringify(res, null, 1));
  for (const [k, v] of Object.entries(res)) console.log(`${k.padEnd(10)} 点×向き ${String(v.n).padStart(4)}  壁の中 ${v.inside}%  壁の近く ${v.near}%  人が隠れる ${v.hidden}%`);
  await close();
})();
