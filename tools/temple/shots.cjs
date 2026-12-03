// 白箱を実ゲームの描画で撮る（設計書用）。人の模型と画面の部品は隠し、決めた視点の別カメラで撮る。
//   node tools/temple/shots.cjs [出力フォルダ]
const path = require('node:path'); const { open } = require('./harness.cjs');
const outDir = process.argv[2] || '/home/claude/work/out';
// [名前, 目の位置 (E,N,H), 見る先 (E,N,H), 画角]
const VIEWS = [
  ['shot-overview', [80, -22, 40], [32, 30, 0], 62],
  ['shot-roofs', [-22.5, 20, 10.5], [-4, 46, 4.5], 70],
  ['shot-ridge', [-5.5, 25.2, 7.8], [-5.5, 52, 5.6], 72],
  ['shot-start', [-5.5, 33.2, 7.9], [20, 32.5, 6.2], 78],
  ['shot-northwall', [40.4, 37.2, 6.4], [64, 39.7, 2.9], 72],
  ['shot-walls', [5, 14.5, 8.2], [36, 24.5, 2.6], 68],
  ['shot-pondwall', [41.9, 9.2, 5.4], [42.2, 38, 3.0], 70],
  ['shot-lantern', [36, 5.0, 8.7], [36, 32, 3], 70],
  ['shot-wallrun', [8.6, 4.6, 7.4], [27, 3.0, 5.6], 66],
  ['shot-pagoda-top', [21.4, 37.2, 15.3], [52, 30, 1], 72],
  ['shot-hall', [47.5, 46.5, 10.9], [30, 20, 1], 70],
  ['shot-bell', [58.5, 22.5, 6.9], [53.5, 13, 3.2], 70],
  ['shot-hill', [91.5, 50, 11.5], [44, 38, 3], 70],
  // v4
  ['shot-v4-town', [-22.4, 5, 13], [-8, 30, 2.5], 72],
  ['shot-v4-garden', [-13.9, 33.6, 5.5], [-13.9, 12, 2.8], 72],
  ['shot-v4-roka', [53.1, 39.6, 5.5], [53.3, 14, 2.8], 72],
  ['shot-v4-rock', [78.5, 7, 10.5], [85.5, 22, 2.5], 70],
];
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', viewport: { width: 1280, height: 720 } });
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
