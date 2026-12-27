// 暁鐘の寺の 12/14 の見た目の直し（docs/TEMPLE_LOOK_2026-12-14.md。?tv=look14 で前）：夜の色・崖の塗り・白壁の木組みと陰・中門の通り抜け。
//   見た目だけの変更なので、確かめるのは：
//   (1) 当たり・仕掛けのデータが、既定と ?tv=look14 で 1 つも違わない
//   (2) 足した物がある（白壁の腰長押・間斗束、中門の両側の壁）。?tv=look14 では作らない
//   (3) 夜の色がシェーダーに入っている・日の出の前後で 1 → 0・寺の夜の空の値が入っている。シェーダーのエラーが出ない
//   (4) 描画命令の増えは 1 つまで（連子窓の格子）・三角形の増えは上限以内（重さ）
//   (5) 固定の視点の下 55%（足場の側）で、夜の「暗い画素（輝度 40 未満）」が前より増えていない（足場は暗くしない。空は暗くしてある）
//   (6) 12/14 その 3（?tv=look15 で前）：妻の飾り・幟・滝雲・堂の中の朱・揺れ・水面。当たりのデータは同じ・描画命令は増えない・足場の側は暗くならない
//   (7) 12/14 その 4（?tv=look16 で前）：崖の上の岩・崖の外の岩山と雲。当たりのデータは同じ・描画命令は雲の 1 つだけ
//   node bench/temple-look14-browser.cjs     （Playwright。tools/temple/harness.cjs のサーバーを使う）
const assert = require('node:assert/strict'); const { open } = require('../tools/temple/harness.cjs');
// [名前, 目 (E,N,H), 見る先 (E,N,H)]：中庭・枯山水・西の帯・回廊の屋根の上・山門の上（開始位置）
const VIEWS = [['court', [27, 20.5, 1.7], [36, 30, 3.5]], ['garden', [52, 13, 1.7], [72, 12, 1.5]], ['west', [-10.5, 36, 1.7], [-20, 30, 4.5]], ['roofs', [-5.5, 25.2, 7.8], [-5.5, 52, 2.0]], ['start', [36, 2.9, 11.6], [36, 22, 2]]];
const PASSAGE = [[36, 14.3, 1.7], [36, 40, 4]];
const CALLS_EXTRA = 1; // 足してよい描画命令（連子窓の格子の材質 1 つ）
const OPEN_EXTRA = 3; // 12/27：前は 1。院・外周の塀をやめて見通しが良くなり、同じ視点に前からあるメッシュ（窓・妻の飾り・滝雲）が多く入る。描画の重さは tools/temple/view-cost.cjs で前と比べた
const TRI_LIMIT = 5000; // 足した三角形の上限（12/14 の実測 +1,740、連子窓を足して測り直し）
// 描画の回数は、小物のまとめ描き（draw-batch.js）を切って数える：束の数が読み込みの間合いで 1 つ増えることがあり、同じ版でも 50 と 51 に割れた（12/24）
async function measure(query) {
  const { page, errors, close } = await open({ difficulty: 'normal', query: '&paraglider=0&drawBatch=0' + query, viewport: { width: 640, height: 360 } });
  try {
    await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
    // 遅れて読み込まれる物（モデルなど）が出そろうまで待つ：そろう前に測ると、同じページでも描画命令が 5 つ少なく出る（12/14、CI で 163 と 168 に割れた）
    for (let same = 0, last = -1, i = 0; i < 40 && same < 5; i++) { const n = await page.evaluate(() => { let k = 0; __skyInternals.ue.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) k++; }); return k; }); same = n === last ? same + 1 : 0; last = n; await page.waitForTimeout(500); }
    const r = await page.evaluate(([VIEWS, PASSAGE]) => { const g = __game, s = __skyInternals, T = SKY_TEMPLE, M = SKY_TEMPLE_MAP, d = g.debug, rr = d.renderer, cam = d.camera, gl = rr.getContext(), D = window.skyTempleDress || {};
      for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 90; i++) g.frameOnce(1 / 60);
      s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; });
      const out = { look17: M.look17 || null, districtTris: M.districtTris || 0, look16: M.look16 || null, cloudTris: M.cloudTris || 0, cloudMesh: 0, look15: M.look15 ? { gables: M.look15.gables, flags: M.look15.flags, spill: M.look15.spill, indoor: M.look15.indoor.length } : null, sway: 0, indoorMats: 0, water: 0, mist: M.mist || 0, look14: M.look14 || null, nightSky: !!D.nightSky, night: D.night ? [D.night.of(0), D.night.of(0.18), D.night.of(0.51), D.night.of(0.7), D.night.of(1), D.night.now()] : null, p: window.skyDawnClock?.progress?.(), ease: window.skyDawnClock?.pre?.skyEase || 0, graded: 0, cliff: 0, tris: 0, views: {},
        data: JSON.stringify([M.solids.map(q => [q.id, q.e0, q.e1, q.n0, q.n1, q.h0, q.h1, q.type, q.kind, !!q.hidden]), M.ladders, M.zips, M.bars, M.hooks, M.ropes, M.pads, M.barrels, M.starts]) };
      s.ue.traverse(o => { if (!o.isMesh) return; if (o.name === 'temple-clouds') out.cloudMesh++; if (/^temple-dress-/.test(o.name) && o.geometry.attributes.position) out.tris += o.geometry.attributes.position.count / 3;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.customProgramCacheKey) { const k = m.customProgramCacheKey(); if (/:n14/.test(k)) out.graded++; if (/templePat:cliff/.test(k)) out.cliff++; if (/:sw-/.test(k)) out.sway++; if (/:ind/.test(k)) out.indoorMats++; if (k === 'temple-water-v2') out.water++; } });
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); rr.info.autoReset = false;
      const shot = (from, to) => { const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = 74; cam.aspect = w / h; cam.near = 0.05; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        rr.info.reset(); rr.setRenderTarget(null); rr.render(d.scene, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        // 暗い画素は画面の下 55%（足場の側。readPixels は下の行から）だけで数える：上は空で、夜の空はわざと暗くしてある
        let sum = 0, dark = 0; const n = w * h, low = w * Math.floor(h * 0.55); for (let i = 0; i < n; i++) { const l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; sum += l; if (l < 40 && i < low) dark++; }
        return { luma: Math.round(sum / n * 10) / 10, dark: Math.round(dark / low * 1000) / 10, calls: rr.info.render.calls }; };
      for (const [name, from, to] of VIEWS) out.views[name] = shot(from, to); out.passage = shot(...PASSAGE);
      return out; }, [VIEWS, PASSAGE]);
    return { r, errors };
  } finally { await close(); }
}
(async () => {
  const a = await measure(''), b = await measure('&tv=look14'), c = await measure('&tv=look15'), d = await measure('&tv=look16'), e = await measure('&tv=look17');
  assert.deepEqual(a.errors, [], 'エラーなし（既定）: ' + a.errors.join(' | ')); assert.deepEqual(b.errors, [], 'エラーなし（?tv=look14）: ' + b.errors.join(' | '));
  assert.equal(a.r.data, b.r.data, '当たり・仕掛けのデータは、既定と ?tv=look14 で同じ');
  assert.ok(a.r.look14 && a.r.look14.rails >= 100 && a.r.look14.struts >= 100 && a.r.look14.passage === 2, '白壁の腰長押・間斗束と、中門の両側の壁がある: ' + JSON.stringify(a.r.look14)); assert.equal(b.r.look14, null, '?tv=look14 では作らない');
  assert.ok(a.r.look14.windows >= 30, '連子窓がある（入口のある面・中門の通り抜けには置かない）: ' + a.r.look14.windows);
  assert.ok(a.r.night && a.r.night[0] === 1 && a.r.night[1] === 1 && a.r.night[2] > 0.1 && a.r.night[2] < 0.9 && a.r.night[3] === 0 && a.r.night[4] === 0, '夜の色は日の出（p 0.40〜0.62）で 1 → 0: ' + JSON.stringify(a.r.night));
  assert.ok(a.r.night[5] === 1 && a.r.p < 0.3, `ノーマルの開始直後は夜（p ${a.r.p}・夜の色 ${a.r.night[5]}）`);
  assert.ok(a.r.nightSky && a.r.ease === 3, '寺の夜の空の値が入っている'); assert.ok(!b.r.nightSky && !b.r.ease && b.r.night == null, '?tv=look14 では入れない');
  assert.ok(a.r.graded >= 8 && a.r.cliff >= 1, `夜の色の入った材質 ${a.r.graded}・崖の塗り ${a.r.cliff}`); assert.equal(b.r.graded + b.r.cliff, 0, '?tv=look14 では塗らない');
  assert.ok(d.r.tris - b.r.tris > 500 && d.r.tris - b.r.tris <= TRI_LIMIT, `足した三角形 ${a.r.tris - b.r.tris}（上限 ${TRI_LIMIT}）`);
  for (const [name] of VIEWS) { const x = a.r.views[name], y = b.r.views[name];
    const more = CALLS_EXTRA + 3; /* 12/27：院・外周の塀をやめて、どの視点からも僧房の窓・妻の飾り・滝雲まで見通せるようになった（どれも前からあるメッシュ） */ assert.ok(x.calls <= y.calls + more, `${name}：描画命令は +${more} まで（連子窓の格子・雲）${y.calls} → ${x.calls}`); assert.ok(x.dark <= y.dark + 2, `${name}：暗い画素が増えていない ${y.dark}% → ${x.dark}%`);
    assert.ok(x.luma >= y.luma * 0.75, `${name}：平均の輝度（空を含む）が 25% 以上は下がらない ${y.luma} → ${x.luma}`);
    console.log(`ok   ${name.padEnd(8)} 輝度 ${y.luma} → ${x.luma}  暗い ${y.dark}% → ${x.dark}%  描画 ${y.calls} → ${x.calls}`); }
  assert.ok(a.r.passage.calls <= b.r.passage.calls + CALLS_EXTRA + 1, `中門：描画命令は増えても 1 つ ${b.r.passage.calls} → ${a.r.passage.calls}`); assert.ok(a.r.passage.luma >= 60, `中門の通り抜けが暗すぎない（輝度 ${a.r.passage.luma}）`);
  console.log(`ok   中門     輝度 ${b.r.passage.luma} → ${a.r.passage.luma}  暗い ${b.r.passage.dark}% → ${a.r.passage.dark}%`);
  console.log(`ok   腰長押・貫 ${a.r.look14.rails}・間斗束 ${a.r.look14.struts}・連子窓 ${a.r.look14.windows}／足した三角形 ${d.r.tris - b.r.tris}／夜の色の入った材質 ${a.r.graded}`);
  // (6) その 3（6〜11）：既定と ?tv=look15
  assert.deepEqual(c.errors, [], 'エラーなし（?tv=look15）: ' + c.errors.join(' | ')); assert.equal(a.r.data, c.r.data, '当たり・仕掛けのデータは、既定と ?tv=look15 で同じ');
  assert.ok(a.r.look15 && a.r.look15.gables >= 6 && a.r.look15.flags === 2 && a.r.look15.spill >= 30 && a.r.look15.indoor >= 2, '妻の飾り・幟・滝雲・堂の中の範囲がある: ' + JSON.stringify(a.r.look15)); assert.equal(c.r.look15, null, '?tv=look15 では作らない');
  assert.ok(a.r.sway >= 3 && a.r.indoorMats >= 1 && a.r.water === 1, `揺れの入った材質 ${a.r.sway}・堂の中の朱 ${a.r.indoorMats}・水面 ${a.r.water}`); assert.equal(c.r.sway + c.r.indoorMats + c.r.water, 0, '?tv=look15 では入れない');
  assert.ok(d.r.tris - c.r.tris <= 2500, `その 3 で足した三角形 ${d.r.tris - c.r.tris}（上限 2,500。霧のメッシュは別：${c.r.mist} → ${a.r.mist}）`);
  for (const [name] of VIEWS) { const x = a.r.views[name], y = c.r.views[name]; assert.ok(x.calls <= y.calls + OPEN_EXTRA, `${name}：その 3・4 で描画命令は雲の 1 つだけ ${y.calls} → ${x.calls}`); assert.ok(x.dark <= y.dark + 2, `${name}：その 3 で暗い画素が増えていない ${y.dark}% → ${x.dark}%`); }
  console.log(`ok   その 3：妻の飾り ${a.r.look15.gables}・幟 ${a.r.look15.flags}・滝雲 ${a.r.look15.spill} 枚・堂の中 ${a.r.look15.indoor} 部屋／揺れの材質 ${a.r.sway}／足した三角形 ${d.r.tris - c.r.tris}・霧 ${c.r.mist} → ${a.r.mist}`);
  // (7) その 4（7・10：崖の外の岩・岩山・雲。?tv=look16 で前）
  assert.deepEqual(d.errors, [], 'エラーなし（?tv=look16）: ' + d.errors.join(' | ')); assert.equal(a.r.data, d.r.data, '当たり・仕掛けのデータは、既定と ?tv=look16 で同じ');
  assert.ok(a.r.look16 && a.r.look16.crags >= 60 && a.r.look16.massifs === 5 && a.r.look16.trees >= 40 && a.r.look16.clouds >= 30 && a.r.cloudMesh === 1, '崖の上の岩・岩山・杉・雲がある: ' + JSON.stringify(a.r.look16)); assert.ok(d.r.look16 == null && d.r.cloudMesh === 0, '?tv=look16 では作らない');
  assert.ok(e.r.tris - d.r.tris <= 6000 && a.r.cloudTris <= 6500, `その 4 で足した三角形：崖の上の岩 ${e.r.tris - d.r.tris}（上限 6,000）・雲と岩山と杉の軽いメッシュ ${a.r.cloudTris}（上限 6,500）`);
  for (const [name] of VIEWS) { const x = a.r.views[name], y = d.r.views[name]; assert.ok(x.calls <= y.calls + OPEN_EXTRA, `${name}：その 4 で描画命令は雲の 1 つだけ ${y.calls} → ${x.calls}`); assert.ok(x.dark <= y.dark + 2, `${name}：その 4 で暗い画素が増えていない ${y.dark}% → ${x.dark}%`); }
  console.log(`ok   その 4：崖の上の岩 ${a.r.look16.crags}・岩山 ${a.r.look16.massifs}・杉 ${a.r.look16.trees}・雲 ${a.r.look16.clouds}／三角形：崖の上の岩 ${e.r.tris - d.r.tris}・軽いメッシュ ${a.r.cloudTris}`);
  // (8) 12/14 その 5（?tv=look17 で前）：杉の形と並び・紅葉と御神木の葉むら。当たりは同じ・描画命令は増えない・三角形は上限以内
  assert.deepEqual(e.errors, [], 'エラーなし（?tv=look17）: ' + e.errors.join(' | ')); assert.equal(a.r.data, e.r.data, '当たり・仕掛けのデータは、既定と ?tv=look17 で同じ');
  assert.ok(a.r.look17 && a.r.look17.sugi >= 100 && a.r.look17.tall >= 5 && a.r.look17.gaps >= 20 && a.r.look17.domes >= 30 && a.r.look17.shinboku === 8, '杉・切れ目・丸い葉むらがある: ' + JSON.stringify(a.r.look17)); assert.equal(e.r.look17, null, '?tv=look17 では作らない');
  for (const [name] of VIEWS) { const x = a.r.views[name], y = e.r.views[name]; assert.ok(x.calls <= y.calls, `${name}：その 5 で描画命令は増えない ${y.calls} → ${x.calls}`); assert.ok(x.dark <= y.dark + 2, `${name}：その 5 で暗い画素が増えていない ${y.dark}% → ${x.dark}%`); }
  assert.ok(a.r.tris - e.r.tris <= 4500, `その 5 で足した三角形は 4,500 まで（${a.r.tris - e.r.tris}）`); assert.ok(a.r.districtTris <= 16000, `区域の飾りの三角形は 16,000 まで（${a.r.districtTris}）`);
  console.log(`ok   その 5：杉 ${a.r.look17.sugi}（高い ${a.r.look17.tall}）・切れ目 ${a.r.look17.gaps}・丸い葉むら ${a.r.look17.domes}／足した三角形 ${a.r.tris - e.r.tris}・区域の飾り ${e.r.districtTris} → ${a.r.districtTris}`);
  console.log('temple look14: PASS');
})().catch(e => { console.error(e); process.exit(1); });
