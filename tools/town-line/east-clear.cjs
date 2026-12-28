// 登る道の決まった技（石へ・橋から・壁・蹴る）の線に、壁・柱・床が掛からないか。始まりの床のどこから出ても（0.4 m おき）。壁は 3 本めを離す所（上下・横のずれ込み）、蹴るは壁の上の端から
//   node tools/town-line/east-clear.cjs
const { open } = require('../temple/harness.cjs');
(async () => { const { page, close, errors } = await open({ page: 'index.html', port: +process.env.PORT || 9468, difficulty: 'normal', query: '&east=1&campRush=0', viewport: { width: 480, height: 270 } });
  console.log(await page.evaluate(() => { const I = __skyInternals, L = skyLineMoves, g = I.U.gravity, out = []; const S = { leap: [], drop: [], wall: [], kick: [] };
    for (let x = 9.5; x < 14; x += .4) for (let z = -1.7; z < 5.6; z += .4) { const y = __game.st(x, z).filter(v => Math.abs(v - 8) < .5).sort((a, b) => b - a)[0]; if (y != null) S.leap.push({ x, y, z }); }
    for (let x = 14; x < 18.4; x += .4) for (const z of [2.4, 3, 3.6]) { const y = __game.st(x, z).filter(v => v < 8.1 && v > 5.5).sort((a, b) => b - a)[0]; if (y != null) S.leap.push({ x, y, z }); }
    for (let x = 13.7; x < 16.2; x += .5) for (let z = -1.6; z < 5.6; z += .5) for (const y of [7, 8, 9]) if (I.oe(x, y, z, .3, 1.5)) S.leap.push({ x, y, z });
    for (let x = 17.7; x < 26.2; x += .4) for (let z = -3.7; z < -1.5; z += .4) S.drop.push({ x, y: 12, z });
    for (let x = 40.4; x < 41.9; x += .3) for (const y of [7.2, 7.7, 8.3]) for (const dz of [-.8, 0, .8]) S.wall.push({ x, y, z: 1.5 + dz }); for (const dy of [-.3, 0, .2]) for (const dz of [-.3, 0]) S.kick.push({ x: 47.44, y: 12.2 + dy, z: -6 + dz });
    for (const id in S) { const bad = {}; let hit = 0; const T = []; let fast = 0; for (const p of S[id]) { const q = L.plan(id, p, g); T.push(q.T); let b = null, w = q.at(0); for (let t = .03; t < q.T - .03; t += 1 / 60) { const a = q.at(t); fast = Math.max(fast, Math.hypot(a[0] - w[0], a[1] - w[1], a[2] - w[2]) * (t > .04 ? 60 : 33)); w = a; if (!I.oe(a[0], a[1] + .32, a[2], .28, 1)) { b = a.map(v => +v.toFixed(1)).join(','); break; } } if (b) { hit++; bad[b] = (bad[b] || 0) + 1; } }
      out.push(id + '：始まり ' + S[id].length + ' 点・掛かる ' + hit + '・長さ ' + Math.min(...T).toFixed(2) + '〜' + Math.max(...T).toFixed(2) + ' 秒・一番速い所 ' + fast.toFixed(1) + ' m/s ' + JSON.stringify(bad).slice(0, 420)); } return out.join('\n'); }), errors.filter(e => !/404/.test(e))); await close(); })();
