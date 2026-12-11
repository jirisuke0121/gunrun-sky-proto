// 暁鐘の寺：固定の 9 視点を 24 回ずつ描いて、1 回の描画時間を出す（最小／中央値 ms。ソフト描画＝画素の計算と三角形の重さがそのまま出る）。
//   12/10 夜（本人「プレイ中重くなってる気がする」）：区域の塗り（?districts=1）の重さを、視点ごとに既定と比べるために作った。docs/TEMPLE_DISTRICTS_2026-12-10.md の 11 章。
//   同じ条件でも 1〜2 割は揺れる：あり・なしを交互に 3 回ずつ回して、最小値どうしで比べる。実機（GPU）の数字ではない。
//   node tools/temple/view-cost.cjs ''               （既定）
//   node tools/temple/view-cost.cjs '&districts=1'   （区域あり）
//   HIDE=temple-dress-district node tools/temple/view-cost.cjs '&districts=1'   （名前にその文字を含むメッシュを隠して測る＝塗りだけの重さ）
const { open } = require('./harness.cjs');
const VIEWS = [['west', [-10.5, 36, 1.7], [-20, 30, 4.5]], ['westwall', [-12, 33, 1.7], [-22, 33, 1.9]], ['nwyard', [8, 52, 1.7], [-6, 46, 2.5]], ['court', [27, 20.5, 1.7], [36, 30, 3.5]], ['kondo', [36, 21.5, 1.7], [36, 28, 4.2]], ['garden', [52, 13, 1.7], [72, 12, 1.5]], ['graves', [78.5, 41.6, 1.5], [84, 43, 0.6]], ['pond', [4, 22, 1.7], [-4, 30, 2]], ['air', [36, 8, 26], [36, 34, 2]]];
(async () => { const { page, errors, close } = await open({ query: process.argv[2] || '', viewport: { width: 1280, height: 720 } });
  await page.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 10; i++) g.frameOnce(1 / 60); });
  if (process.env.HIDE) await page.evaluate(h => { __game.debug.scene.traverse(o => { if (o.name && h.split(',').some(k => o.name.includes(k))) o.visible = false; }); }, process.env.HIDE);
  const r = await page.evaluate(VIEWS => { const d = __game.debug, T = window.SKY_TEMPLE, cam = d.camera, R = d.renderer, gl = R.getContext(), px = new Uint8Array(4), out = {};
    for (const [name, from, to] of VIEWS) { const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = 74; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      const ts = []; for (let i = 0; i < 28; i++) { const t0 = performance.now(); R.render(d.scene, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t0); }
      ts.splice(0, 4); ts.sort((a, b) => a - b); out[name] = Math.round(ts[0]) + '/' + Math.round(ts[12]); }
    return { out, size: [R.domElement.width, R.domElement.height], calls: R.info.render.calls }; }, VIEWS);
  console.log(JSON.stringify(r), errors.length); await close(); })().catch(e => { console.error(e); process.exit(1); });
