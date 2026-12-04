// 白箱を実ゲームの描画で撮る（設計書用）。人の模型と画面の部品は隠し、決めた視点の別カメラで撮る。
//   node tools/temple/shots.cjs [出力フォルダ]
const path = require('node:path'); const { open } = require('./harness.cjs');
const outDir = process.argv[2] || '/home/claude/work/out';
// [名前, 目の位置 (E,N,H), 見る先 (E,N,H), 画角]
const VIEWS = [
  ['shot-v5-axis', [36, 4.5, 17], [36, 36, 3], 76],
  ['shot-v5-overview', [91, 4, 24], [36, 34, 1], 72],
  ['shot-v5-gate', [36, 5.8, 9.9], [36, 32, 5.5], 74],
  ['shot-v5-ring', [18, 22.5, 6.7], [38, 35, 5.5], 74],
  ['shot-v5-outer', [-22.5, 5.5, 5.4], [12, 40, 2.5], 76],
  ['shot-v5-kondo-top', [40.5, 32, 9.8], [66, 32, 9], 72],
  ['shot-v13-torii', [60.5, 38.5, 8.5], [70, 52, 4.5], 72], ['shot-v13-torii-top', [57, 47, 6.1], [72, 49, 5.2], 78], ['shot-v13-zip', [62.3, 34.2, 15.5], [22, 27, 5], 72], ['shot-v13-swing', [14.5, 26.5, 6.3], [-12, 26.5, 3.5], 78], ['shot-v13-pond', [3, 40, 9], [2, 26, 4], 72], ['shot-v14-bell', [-3, 19, 8.5], [9.5, 27.5, 6], 70], ['shot-v16-court', [24.5, 21.5, 1.7], [36, 32, 7.5], 74], ['shot-v16-gate', [32.5, 12.2, 1.7], [36, 5.8, 8], 76], ['shot-v16-peakup', [60, 44, 4.6], [89, 59, 19], 70], ['shot-v15-start', [36, 5.8, 11.3], [36, 32, 4], 78], ['shot-v15-peak', [90.3, 60.2, 17.7], [66, 32, 11], 78], ['shot-v15-hook', [73, 58.8, 8.6], [88.5, 58.7, 15], 72], ['shot-v15-east', [60, 62, 20], [80, 46, 8], 72],
  ['shot-v5-wmonk', [-2.2, 43.6, 7.8], [8, 56, 4.5], 76],
  ['shot-v5-pond', [14.5, 39.6, 5.4], [2, 15, 1.5], 74],
  ['shot-v5-pagoda-top', [70.5, 37, 15.3], [36, 30, 2.5], 74],
  ['shot-v7-tree', [57, 17.5, 7.2], [78, 12.5, 6.5], 68],
  ['shot-v7-toro', [60.5, 46.5, 6.2], [67, 56, 2.5], 70],
  ['shot-v7-ring', [21.5, 20.5, 7.4], [17, 34, 4.4], 72],
  ['shot-v7-gap', [61, 21.5, 6], [72, 24.5, 2.6], 66],
  ['shot-v6-front', [36, -7, 25], [36, 32, 3], 62],
  ['shot-v6-east', [70, 12, 7.5], [40, 38, 5], 72],
  ['shot-v6-monks', [19.5, 59.5, 10.5], [-4, 46, 4], 72],
  ['shot-v6-court', [22, 21.5, 2.2], [40, 36, 6], 78],
  ['shot-v5-hill', [86.5, 59.5, 11.2], [52, 34, 2], 72],
  // v20：地面から（建物を寺に見せる前後）
  ['shot-v20-cloister', [24, 27.5, 1.7], [15, 26.5, 4.5], 74], ['shot-v20-kodo', [30, 42.5, 1.7], [38, 52, 5], 76], ['shot-v20-pagoda', [56.5, 26, 1.7], [66, 32, 12], 74],
];
const ONLY = process.env.SHOT_ONLY ? new RegExp(process.env.SHOT_ONLY) : null; if (ONLY) VIEWS.splice(0, VIEWS.length, ...VIEWS.filter(v => ONLY.test(v[0])));
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', viewport: { width: 1280, height: 720 }, query: (process.env.SHOT_QUERY || '') + (process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '') });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => {
    const g = __game, s = __skyInternals, c = g.P, T = window.SKY_TEMPLE;
    T.startAt = [56, 31.5, -1.8]; g.startGame(); T.startAt = null;
    for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; if (g.SCR) g.SCR.off = true; if (g.PACE) g.PACE.off = true; if (g.MARK) g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
    Object.assign(g.S, { sendLog: false, autoFire: false, aimAuto: false, stalkerOn: false }); c.invuln = 1e9;
    for (let i = 0; i < 10; i++) g.frameOnce(1 / 60);
    // 人の模型（自分の位置の近くにある物）を隠す
    let hidden = 0; for (const o of g.debug.scene.children) { const p = o.position; if (o.visible && (o.isGroup || o.isMesh || o.isObject3D) && Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 0.8 && Math.abs(p.y - c.pos.y) < 2.5 && !o.isLight) { o.visible = false; hidden++; } }
    window.__hidden = hidden;
  });
  for (const [name, from, to, fov] of VIEWS) {
    await page.evaluate(({ from, to, fov }) => {
      const g = __game, d = g.debug, T = window.SKY_TEMPLE, cam = d.camera.clone();
      const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to);
      cam.fov = fov; cam.near = 0.1; cam.far = 600; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      d.renderer.render(d.scene, cam);
    }, { from, to, fov });
    await page.screenshot({ path: path.join(outDir, name + '.png') });
  }
  console.log(JSON.stringify({ hidden: await page.evaluate(() => window.__hidden), errors }));
  await close();
})();
