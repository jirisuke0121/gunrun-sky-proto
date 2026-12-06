// ホームの寺の絵（assets/lobby/temple.webp）を今の見た目で撮り直す（12/06）。実ゲームの描画・夜（ハードの開始直後＝深い夜）・人と追手は写さない。
//   node tools/temple/lobby-shot.cjs [出力.png]   → webp にするのは python（PIL）で。視点は look-views.cjs の home と同じ。
const path = require('node:path'); const { open } = require('./harness.cjs');
const out = process.argv[2] || '/tmp/lobby-temple.png';
(async () => {
  const { page, errors, close } = await open({ difficulty: process.env.DIFF || 'hard', query: '&paraglider=0', viewport: { width: 1920, height: 1080 } });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60);
    s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); s.ue.traverse(o => { if (o.name === 'Unity challenge human') o.visible = false; });
    for (const cv of document.querySelectorAll('canvas')) if (cv !== g.debug.renderer.domElement) cv.style.display = 'none'; });
  await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { const g = __game, d = g.debug, T = window.SKY_TEMPLE, cam = d.camera, r = d.renderer;
    const [x, y, z] = T.at(89.8, 47.8, 14.6), [tx, ty, tz] = T.at(60, 37.5, 7.5); cam.fov = 68; cam.aspect = 1920 / 1080; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); r.render(d.scene, cam); });
  await page.screenshot({ path: out });
  console.log('saved', out, 'errors', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
