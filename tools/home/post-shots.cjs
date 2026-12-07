// 「今夜の持ち場」（ホームのマップ一覧）の絵を、今の見た目で撮り直す（12/07、docs/TONIGHT_POST_2026-12-07.md STEP 2）。
// 実ゲームの描画・夜（ハードの開始直後＝深い夜）・人と追手は写さない。1 マップ 3 枚：① 高い所からの全景 ② 屋根の高さ ③ そのマップだけの物。
//   node tools/home/post-shots.cjs <出力フォルダ>        → <出力フォルダ>/<マップ>-<番号>.png（1920×1080）
//   python3 tools/home/post-webp.py <出力フォルダ>        → assets/lobby/post/<マップ>-<番号>.webp（960×540、1 枚 50 KB 以内）
//   ONLY=old-town か temple で片方だけ。VIEWS='[[[x,y,z],[x,y,z],fov],...]' で視点を試す（番号は 1 から）。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
// [目の位置, 見る先, 画角]。旧市街はゲームの座標（x 東・y 高さ・z 南）、寺は寺の座標（東・北・高さ。SKY_TEMPLE.at で直す）。
const MAPS = {
  'old-town': { page: 'index.html', views: [
    [[-20, 38, 62], [0, 0, -8], 60],      // ① 南の空から。町の全体と、奥に城の岩山
    [[-8, 12, 22], [-45, 4, -10], 66],    // ② 中央の屋上の南の縁から、西の町の屋根と梁
    [[20, 16, 14], [57, 14, -76], 62],    // ③ 東の石の塔と、その向こうの城（太陽の昇る側）
  ] },
  temple: { page: 'temple.html', views: [
    [[-14, -16, 32], [45, 35, 3], 60],    // ① 南西の空から。杉に囲まれた伽藍と雲海
    [[20, 8, 9], [62, 30, 9], 66],        // ② 山門の西の屋根から、瓦屋根の連なりと五重塔
    [[56, 44, 6.4], [74, 52, 4.4], 70],   // ③ 鳥居の上の道
  ] },
};
const HIDE = ['JUMP item drops', 'DASH pickups and effects', 'Parkour weapon supplies', 'Rescue target mark', 'Unity human held weapon'];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null, trial = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : null;
(async () => {
  for (const [id, map] of Object.entries(MAPS)) {
    if (only && !only.includes(id)) continue;
    const { page, errors, close } = await open({ page: map.page, difficulty: 'hard', query: '&paraglider=0', viewport: { width: 1920, height: 1080 } });
    await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
    await page.evaluate(HIDE => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60);
      s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); s.ue.traverse(o => { if (o.name === 'Unity challenge human') o.visible = false; });
      // 拾い物・補給の光・その場かぎりの印も写さない（毎回場所が変わる。町の形ではない）
      s.ue.traverse(o => { if (HIDE.includes(o.name) || o.isSprite) o.visible = false; });
      for (const cv of document.querySelectorAll('canvas')) if (cv !== g.debug.renderer.domElement) cv.style.display = 'none'; }, HIDE);
    await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
    const views = trial || map.views;
    for (let i = 0; i < views.length; i++) {
      await page.evaluate(([eye, to, fov]) => { const d = __game.debug, T = window.SKY_TEMPLE, cam = d.camera, at = p => T ? T.at(...p) : p;
        cam.fov = fov; cam.aspect = 1920 / 1080; cam.position.set(...at(eye)); cam.lookAt(...at(to)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); d.renderer.render(d.scene, cam); }, views[i]);
      const out = path.join(outDir, `${id}-${i + 1}.png`); await page.screenshot({ path: out }); console.log('saved', out);
    }
    if (errors.length) console.log(id, 'errors', JSON.stringify(errors.slice(0, 3)));
    await close();
  }
})().catch(e => { console.error(e); process.exit(1); });
