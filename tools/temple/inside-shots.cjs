// 堂の中を三人称のカメラで走ったときの画面を撮る（12/05 v7）。カメラが壁・天井の外へ抜けないか、人物が見えるかを見る。
//   node tools/temple/inside-shots.cjs <出力フォルダ>
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2]; fs.mkdirSync(outDir, { recursive: true });
const SHOTS = process.env.SHOTS === 'v7' ? [ // [名前, 置く所 (E,N,H), 向かう先 (E,N), 走る秒]
  ['k-enter', [36, 20.5, 0], [36, 30], 1.4], ['k-around', [31, 29.4, 1.2], [31, 35], 0.6], ['k-waki', [37, 30, 1.2], [41.2, 27.3], 0.7],
  ['d-enter', [36, 42.4, 0], [36, 50], 1.0], ['d-west', [36, 52.5, 0], [24, 53], 1.2],
] : process.env.SHOTS === 'v10' ? [
  ['k-door', [36, 20.5, 0], [36, 30], 0.5], ['k-hall', [38.6, 28.8, 1.2], [36, 33], 0.25], ['k-zushi', [32.6, 30.9, 2.2], [36, 32.2], 0.2], ['k-roof', [27.0, 30.6, 4.6], [31, 32.3], 0.25],
  ['d-door', [36, 41.5, 0], [36, 50], 0.6], ['d-hall', [38.5, 50.5, 0], [36, 56], 0.25], ['d-gap', [27, 51.2, 3.6], [44, 51.2], 0.3], ['d-up', [32.4, 49.4, 0], [32.4, 56], 0.2],
  ['p-door', [66, 39.5, 0.25], [66, 32], 0.6], ['p-in', [67.6, 33.6, 0.25], [64.2, 31], 0.2], ['p-l1', [64.4, 33.8, 4.6], [64.4, 30.5], 0.15], ['p-top', [67.4, 30.4, 10.6], [64, 33], 0.2],
] : [ // v9（12/05 夕）。開始の点は灯籠などの上に乗らない所（v7 の d-enter は北の灯籠の上から始まり、回廊の屋根に乗っていた）
  ['k-hall', [38.6, 28.8, 1.2], [36, 33], 0.25], ['k-roof', [28.2, 27.0, 4.97], [29, 30], 0.2], ['k-enter', [36, 22, 0], [36, 30], 1.2], ['k-dais-w', [33.2, 31.0, 2.2], [29.5, 32], 0.25], ['k-win-out', [26.8, 32.3, 4.6], [31, 32], 0.25],
  ['d-hall', [38.5, 50.5, 0], [36, 56], 0.25], ['d-hatch', [36, 52, 3.6], [36, 56], 0.2], ['d-enter', [38.8, 43.8, 0], [36, 50], 1.0], ['d-attic', [44, 51, 3.6], [27, 51.5], 0.4], ['d-notch', [29, 44.9, 3.4], [29, 52], 0.5],
  ['p-in', [66, 37, 0.25], [66, 31], 1.0], ['p-ladder', [67.4, 30.6, 0.25], [64.6, 33.4], 0.2], ['p-land', [67.4, 30.8, 10.6], [63.5, 32.5], 0.2],
];
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', viewport: { width: 960, height: 540 } });
  for (const [name, from, to, sec] of SHOTS) {
    await page.evaluate(({ from, to, sec }) => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 60;
      for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 1e9;
      const [x, y, z] = T.at(...T.snap(from)), [tx, , tz] = T.at(to[0], to[1], 0), yaw = Math.atan2(-(tx - x), -(tz - z)); g.placeAt({ x, y, z, yaw });
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); for (let i = 0; i < sec / dt; i++) { c.yaw = Math.atan2(-(tx - c.pos.x), -(tz - c.pos.z)); if (i % 6 === 5) g.frameOnce(dt); else g.advance(dt); }
      dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); for (let i = 0; i < 12; i++) g.frameOnce(dt); }, { from, to, sec });
    await page.screenshot({ path: path.join(outDir, name + '.png') });
  }
  console.log('errors', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
