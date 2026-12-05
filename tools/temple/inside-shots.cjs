// 堂の中を三人称のカメラで走ったときの画面を撮る（12/05 v7）。カメラが壁・天井の外へ抜けないか、人物が見えるかを見る。
//   node tools/temple/inside-shots.cjs <出力フォルダ>
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2]; fs.mkdirSync(outDir, { recursive: true });
const SHOTS = [ // [名前, 置く所 (E,N,H), 向かう先 (E,N), 走る秒]
  ['k-enter', [36, 20.5, 0], [36, 30], 1.4], ['k-around', [31, 29.4, 1.2], [31, 35], 0.6], ['k-waki', [37, 30, 1.2], [41.2, 27.3], 0.7],
  ['d-enter', [36, 42.4, 0], [36, 50], 1.0], ['d-west', [36, 52.5, 0], [24, 53], 1.2],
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
