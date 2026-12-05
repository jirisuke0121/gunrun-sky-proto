// 池の中を走ったときの画面（12/06）：三人称のカメラで、水面・足もとの波紋・睡蓮・池の護岸を見る。人は写す（追手は消す）。
//   node tools/temple/wade-shots.cjs <出力フォルダ> [追加の query]
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2]; fs.mkdirSync(outDir, { recursive: true }); const query = process.argv[3] || '';
const SHOTS = [ // [名前, 置く所 (E,N,H), 向かう先 (E,N), 走る秒, 夜明けか]
  ['w-run', [-3, 12, -1.8], [10, 31], 1.2, false], ['w-turn', [12, 13, -1.8], [-4, 20], 0.9, false], ['w-dawn', [-3, 31, -1.8], [10, 12], 1.0, true],
];
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', query, viewport: { width: 960, height: 540 } });
  await page.addStyleTag({ content: '#hud, #hud *, .hud, #touch, #skills{visibility:hidden!important}' });
  for (const [name, from, to, sec, dawn] of SHOTS) {
    await page.evaluate(({ from, to, sec, dawn }) => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 60;
      for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 1e9;
      if (dawn) s.z.t = 119;
      const [x, y, z] = T.at(...from), [tx, , tz] = T.at(to[0], to[1], 0), yaw = Math.atan2(-(tx - x), -(tz - z)); g.placeAt({ x, y, z, yaw });
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); for (let i = 0; i < sec / dt; i++) { c.yaw = Math.atan2(-(tx - c.pos.x), -(tz - c.pos.z)); if (i % 6 === 5) g.frameOnce(dt); else g.advance(dt); }
      for (let i = 0; i < 6; i++) g.frameOnce(dt); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); }, { from, to, sec, dawn });
    await page.screenshot({ path: path.join(outDir, name + '.png') });
  }
  console.log('errors', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
