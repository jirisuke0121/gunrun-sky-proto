// 描画の重さを比べる：開始位置から 8 方向を向いて 1 フレームずつ描き、描画回数・三角形数・CPU 側の時間（advance＋render）を数える。
// node tools/temple/render-cost.cjs [temple.html|index.html] [追加の query]
const { open } = require('./harness.cjs');
(async () => {
  const file = process.argv[2] || 'temple.html', extra = process.argv[3] || '';
  const { page, errors, close } = await open({ page: file, query: extra });
  const r = await page.evaluate(async () => {
    const g = __game, d = g.debug, rr = d.renderer, c = g.P; rr.info.autoReset = false;
    for (const z of g.zombies) z.remove = true; g.GAME.spawnT = g.GAME.surgeT = 1e9;
    const rows = []; let ms = 0;
    for (let k = 0; k < 8; k++) { c.yaw = k / 8 * Math.PI * 2; for (let i = 0; i < 3; i++) g.frameOnce(1 / 60); rr.info.reset(); const t0 = performance.now(); g.frameOnce(1 / 60); ms += performance.now() - t0; rows.push([rr.info.render.calls, rr.info.render.triangles]); }
    let meshes = 0, tris = 0; d.scene.traverse(o => { if (o.isMesh && o.visible) { meshes++; const gm = o.geometry; tris += (gm.index ? gm.index.count : gm.attributes.position.count) / 3; } });
    return { calls: rows.map(x => x[0]), tris: rows.map(x => x[1]), msPerFrame: Math.round(ms / 8 * 10) / 10, meshes, sceneTris: Math.round(tris), geometries: rr.info.memory.geometries, textures: rr.info.memory.textures, quality: document.body.dataset.renderQuality || '' };
  });
  const avg = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length);
  console.log(`${file}${extra}  描画回数 平均 ${avg(r.calls)}（最大 ${Math.max(...r.calls)}）  三角形 平均 ${avg(r.tris)}（最大 ${Math.max(...r.tris)}）  シーンの三角形 ${r.sceneTris}  メッシュ ${r.meshes}  1 フレーム ${r.msPerFrame} ms（ソフト描画）`);
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
