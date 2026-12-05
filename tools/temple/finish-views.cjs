// 暁鐘の寺の仕上げ（白壁・池・堂の中）を近くから撮る固定の視点（12/06）。直す前後で同じ絵を撮って比べる。
//   node tools/temple/finish-views.cjs <出力フォルダ> [追加の query]      例：... /tmp/before '&tv=look10'
//   ONLY=pond-a,k-hall（名前で絞る）、WHEN=night,dawn（夜＝開始直後、夜明け＝残り 1 秒）。人・追手は写さない。
//   出力：<when>-<name>.png と、明るさ（平均の輝度・白く飛んだ画素＝輝度 235 以上の割合）・描画回数。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
const query = process.argv[3] || '', ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, WHEN = process.env.WHEN ? process.env.WHEN.split(',') : ['night', 'dawn'];
// [名前, 目の位置 (E,N,H), 見る先 (E,N,H), 画角]
const VIEWS = [
  ['court', [48, 12, 1.8], [70, 22, 2.5], 70],            // 東の庭（築地塀・五重塔へ）
  ['roofs', [-5.5, 25.2, 7.8], [-5.5, 52, 5.6], 72],       // 回廊の屋根の上から北（塀と庭）
  ['pond-a', [-4.5, 10.5, 3.2], [8, 24, -1.8], 70],        // 雲の池（南西の角の上から）
  ['pond-b', [15.5, 33.5, 4.6], [2, 16, -1.6], 70],        // 雲の池（鐘楼の北から）
  ['pond-low', [8, 13, 0.0], [0, 28, -1.0], 70],           // 池の底を走る高さ
  ['wall-kondo', [36, 21.5, 1.7], [33, 30, 3.2], 70],      // 金堂の南の壁（中庭の地面から）
  ['wall-kodo', [30, 41, 1.7], [36, 47, 3.2], 70],         // 講堂の南の壁
  ['wall-ring', [24, 25, 1.7], [18.5, 32, 2.8], 70],       // 回廊の内側の壁
  ['wall-pagoda', [56, 26, 5.4], [64, 31, 6.2], 66],       // 五重塔の白壁
  ['eave', [30, 27, 6.4], [36, 32, 5.6], 70],              // 金堂の屋根と軒
  ['k-hall', [40.6, 30.2, 2.4], [35, 32.6, 3.2], 74],      // 金堂の中（東の脇から）
  ['k-up', [32.2, 30.0, 1.6], [36.5, 33.2, 6.6], 74],      // 金堂の中（天井を見上げる）
  ['d-hall', [41.5, 49.6, 1.7], [33, 55, 2.4], 74],        // 講堂の中
  ['d-attic', [44.5, 51, 4.3], [27, 51.6, 4.0], 74],       // 講堂の天井裏
  ['p-in', [67.6, 33.6, 1.8], [64.2, 30.6, 2.4], 78],      // 五重塔の初層
  ['p-up', [66.6, 30.6, 1.2], [65.6, 32.6, 9.5], 78],      // 五重塔の中を見上げる
];
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', query, viewport: { width: 960, height: 540 } });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await page.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 10; i++) g.frameOnce(1 / 60);
    s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); const pr = g.P.m?.root || g.P.mesh || s.c?.mesh; if (pr) pr.visible = false;
    for (const cv of document.querySelectorAll('canvas')) if (cv !== g.debug.renderer.domElement) cv.style.display = 'none'; });
  await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
  const rows = [];
  for (const [when, t] of [['night', null], ['dawn', 119]].filter(([w]) => WHEN.includes(w))) {
    if (t != null) await page.evaluate(t => { const g = __game, s = __skyInternals; s.z.t = t; for (let i = 0; i < 30; i++) { g.P.invuln = 1e9; g.frameOnce(1 / 60); } s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); }, t);
    for (const [name, from, to, fov] of VIEWS.filter(([n]) => !ONLY || ONLY.includes(n))) {
      const info = await page.evaluate(({ from, to, fov }) => { const g = __game, d = g.debug, T = window.SKY_TEMPLE, cam = d.camera; const r = d.renderer; r.info.autoReset = false;
        const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = fov; cam.aspect = 960 / 540; cam.near = 0.05; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        window.__skyWaterTick?.(); r.info.reset(); r.render(d.scene, cam); return { calls: r.info.render.calls, tris: r.info.render.triangles }; }, { from, to, fov });
      const file = path.join(outDir, `${when}-${name}.png`); await page.screenshot({ path: file });
      rows.push({ when, name, ...info, file });
    }
  }
  await close();
  const { execFileSync } = require('node:child_process');
  const py = `import sys,json\nfrom PIL import Image\nimport numpy as np\nout=[]\nfor f in sys.argv[1:]:\n a=np.asarray(Image.open(f).convert('RGB')).astype(float); l=a@[0.299,0.587,0.114]; out.append([round(l.mean(),1),round(float((l<40).mean())*100,1),round(float((l>=235).mean())*100,1)])\nprint(json.dumps(out))`;
  const lum = JSON.parse(execFileSync('python3', ['-c', py, ...rows.map(r => r.file)]).toString());
  rows.forEach((r, i) => { [r.luma, r.dark, r.white] = lum[i]; });
  for (const r of rows) console.log(`${r.when.padEnd(5)} ${r.name.padEnd(11)} 輝度 ${String(r.luma).padStart(5)}  暗い ${String(r.dark).padStart(4)}%  白飛び ${String(r.white).padStart(4)}%  描画 ${r.calls}  三角形 ${r.tris}`);
  fs.writeFileSync(path.join(outDir, 'views.json'), JSON.stringify(rows, null, 1));
  if (errors.length) console.log('errors:', errors.slice(0, 3));
})().catch(e => { console.error(e); process.exit(1); });
