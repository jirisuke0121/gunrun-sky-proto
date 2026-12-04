// 暁鐘の寺の環境音と質感（temple-dress.js）の確認。質感の有り無しで同じ視点を撮り、環境音が鳴っているかを数字で見る。
//   node tools/temple/dress-check.cjs [出力フォルダ]
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2] || '/home/claude/work/dress'; fs.mkdirSync(outDir, { recursive: true });
// [名前, 目の位置 (E,N,H), 見る先 (E,N,H), 画角]
const VIEWS = [
  ['roofs', [-5.5, 25.2, 7.8], [-5.5, 52, 5.6], 72],
  ['start', [-5.5, 33.2, 7.9], [20, 32.5, 6.2], 78],
  ['bell', [58.5, 22.5, 6.9], [53.5, 13, 3.2], 70],
  ['hall', [47.5, 46.5, 10.9], [30, 20, 1], 70],
  ['hill', [91.5, 50, 11.5], [44, 38, 3], 70],
  ['near-roof', [30, 27, 6.4], [36, 32, 5.6], 70],
];
async function shots(query, tag) {
  const { page, errors, close } = await open({ difficulty: 'normal', query, viewport: { width: 1280, height: 720 } });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 10; i++) g.frameOnce(1 / 60); });
  await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
  for (const [name, from, to, fov] of VIEWS) {
    await page.evaluate(({ from, to, fov }) => { const g = __game, d = g.debug, T = window.SKY_TEMPLE, cam = d.camera.clone();
      const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = fov; cam.near = 0.1; cam.far = 600; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      d.renderer.render(d.scene, cam); }, { from, to, fov });
    await page.screenshot({ path: path.join(outDir, `${name}-${tag}.png`) });
  }
  // 環境音：鳴り始めたか・各音量・鐘の余韻（撞木の撞いた数を 1 つ進めて、余韻が 1 回足されるか）
  await page.waitForTimeout(2500);
  const audio = await page.evaluate(async () => { const a = window.skyTempleDress?.ambient; if (!a) return null; const before = a.tails;
    if (window.skyTempleBell) window.skyTempleBell.strikes++; await new Promise(r => setTimeout(r, 400));
    const ctx = __skyInternals.Ut.ctx, gameUt = !!(window.__game && window.__game.Ut); return { gameUt, ctx: ctx && ctx.state, started: a.started, beds: Object.keys(a.beds), level: a.level, tailAdded: a.tails - before, tex: window.skyTempleDress.textures }; });
  await close();
  return { audio, errors };
}
(async () => {
  const off = await shots('&texture=0&ambient=0', 'off');
  const on = await shots('', 'on');
  console.log(JSON.stringify({ off, on }, null, 1));
})();
