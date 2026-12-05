// 12/05 v7：足場を絞った所と堂の中の 10 視点（look-views.cjs と同じ撮り方）。暁鐘の寺の見た目：固定の 10 視点を撮り、明るさ（平均の輝度）と描画回数を出す。見た目を直す前後で比べる。
//   node tools/temple/look-views.cjs <出力フォルダ> [追加の query]      例：... /tmp/out '&tv=oldsurface'（12/04 の塗りを外した前）
//   夜（ふつうの開始直後）と、夜明け（残り 1 秒）の 2 つの時刻で撮る。人・追手は写さない。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('./harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
const query = process.argv[3] || '', ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, WHEN = process.env.WHEN ? process.env.WHEN.split(',') : null;
// [名前, 目の位置 (E,N,H), 見る先 (E,N,H), 画角]
const VIEWS = [
  ['yard-e', [75, 27, 10], [84, 13, 2], 70],          // 東僧房（南）の院を北西の上から
  ['yard-w', [-4, 33, 11], [-4, 50, 3], 74],          // 西僧房（一）（二）（三）を南の上から
  ['sutra', [-5, 7, 9], [-15, 18, 2], 70],            // 経蔵の院
  ['wallcut', [-14, 27, 6.5], [-22.5, 35, 3], 70],    // 外周の塀（西）の切れ目
  ['pond', [12, 12, 8.5], [-8, 27, 3], 70],           // 池まわりの切れ目
  ['k-door', [36, 18.5, 2.6], [36, 30, 2.4], 70],     // 中庭から金堂の南の口
  ['k-in', [30.2, 29, 3.0], [41, 33.5, 2.2], 78],     // 金堂の中（南西の隅から）
  ['k-hole', [37, 32, 2.4], [41.2, 27.2, 4.6], 78],   // 金堂の中から破れ屋根を見上げる
  ['d-door', [33.5, 39.5, 2.2], [36, 50, 1.5], 70],   // 中庭から講堂の南の口
  ['d-in', [26.5, 52.5, 2.1], [46, 54, 1.2], 78],     // 講堂の中（西の口から東へ）
  ['v8-notch', [36, 39.5, 7.6], [36, 47, 4.4], 74],    // v8：北回廊の切り欠き 2 つ（中庭の上から北へ）
  ['v8-walley', [-9, 36.5, 9.5], [-2, 50, 4.5], 70],   // v8：西僧房（二）を 2 棟に分けた路地
  ['v8-ealley', [75, 22, 9.5], [84, 31.2, 4.5], 70],   // v8：東僧房（北）を 2 棟に分けた路地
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
  for (const [when, t] of [['night', null], ['dawn', 119]].filter(([w]) => !WHEN || WHEN.includes(w))) {
    if (t != null) await page.evaluate(t => { const g = __game, s = __skyInternals; s.z.t = t; for (let i = 0; i < 30; i++) { g.P.invuln = 1e9; g.frameOnce(1 / 60); } s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); }, t);
    for (const [name, from, to, fov] of VIEWS.filter(([n]) => !ONLY || ONLY.includes(n))) {
      const info = await page.evaluate(({ from, to, fov }) => { const g = __game, d = g.debug, T = window.SKY_TEMPLE, cam = d.camera; const r = d.renderer; r.info.autoReset = false;
        const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = fov; cam.aspect = 960 / 540; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        r.info.reset(); r.render(d.scene, cam); return { calls: r.info.render.calls, tris: r.info.render.triangles }; }, { from, to, fov });
      const file = path.join(outDir, `${when}-${name}.png`); await page.screenshot({ path: file });
      rows.push({ when, name, ...info, file });
    }
  }
  await close();
  // 明るさ：平均の輝度（0〜255）と、暗い画素（輝度 40 未満）の割合
  const { execFileSync } = require('node:child_process');
  const py = `import sys,json\nfrom PIL import Image\nimport numpy as np\nout=[]\nfor f in sys.argv[1:]:\n a=np.asarray(Image.open(f).convert('RGB')).astype(float); l=a@[0.299,0.587,0.114]; out.append([round(l.mean(),1),round(float((l<40).mean())*100,1)])\nprint(json.dumps(out))`;
  const lum = JSON.parse(execFileSync('python3', ['-c', py, ...rows.map(r => r.file)]).toString());
  rows.forEach((r, i) => { r.luma = lum[i][0]; r.dark = lum[i][1]; });
  for (const r of rows) console.log(`${r.when.padEnd(5)} ${r.name.padEnd(7)} 輝度 ${String(r.luma).padStart(5)}  暗い画素 ${String(r.dark).padStart(4)}%  描画 ${r.calls}  三角形 ${r.tris}`);
  fs.writeFileSync(path.join(outDir, 'views.json'), JSON.stringify(rows, null, 1));
  if (errors.length) console.log('errors:', errors.slice(0, 3));
})().catch(e => { console.error(e); process.exit(1); });
