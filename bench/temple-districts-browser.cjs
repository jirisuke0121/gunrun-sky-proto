// 暁鐘の寺の区域ごとの景観（12/10、temple-world.js の DISTRICTS・temple-dress.js の ZONES。docs/TEMPLE_DISTRICTS_2026-12-10.md）。
//   見た目だけの変更なので、確かめるのは：
//   12/11：既定にした。?districts=0 のときは区域を入れない（何も作らない・塗らない）。以下の「既定」は ?districts=0 のこと。
//   (1) 当たり・仕掛けのデータが、既定と ?districts=0 で 1 つも違わない（Node で同じデータを 2 回作って比べる）
//   (2) 飾り（temple-dress-district。材質 1 つ・6 つまでの区画）の三角形は上限以内。蝋燭・風鐸・墓が置かれている。既定では作らない
//   (3) 区域の塗りが材質に入っている（シェーダーのエラーが出ない）
//   (4) 区域の中の固定の視点で、夜の「暗い画素（輝度 40 未満）」と「白く飛んだ画素（235 以上）」が前より増えていない
//   (5) 12/10 夜（本人「屋根があったのに地形外した？」）：西の区域を上から見て、屋根の画素が苔の色に変わっていない（乗れる屋根は屋根の色で読める）
//   (6) 12/10 夜 2（本人「グラデーション的に移り変わりが自然に楽しめたら」）：境の帯の箱がある・回廊の壁の足もとにまばらな蝋燭がある（?districtFade=0 で前）
//   node bench/temple-districts-browser.cjs     （Playwright。tools/temple/harness.cjs のサーバーを使う）
const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path'); const { open } = require('../tools/temple/harness.cjs');
const worldFile = path.resolve(__dirname, '../temple-world.js');
const dataHash = off => { if (off) process.env.TEMPLE_DISTRICTS = '0'; else delete process.env.TEMPLE_DISTRICTS; delete require.cache[worldFile]; const { MAP } = require(worldFile);
  return [MAP.solids.length, crypto.createHash('sha1').update(JSON.stringify([MAP.solids.map(s => [s.id, s.e0, s.e1, s.n0, s.n1, s.h0, s.h1, s.type, s.kind, !!s.hidden]), MAP.ladders, MAP.zips, MAP.bars, MAP.hooks, MAP.ropes, MAP.pads, MAP.barrels, MAP.starts])).digest('hex'), !!MAP.districts]; };
// [名前, 目 (E,N,H), 見る先 (E,N,H)]：西の帯・北西の庭・中庭・枯山水・墓の列・裏山の段
const VIEWS = [['west', [-10.5, 36, 1.7], [-20, 30, 4.5]], ['northwest', [15, 41.3, 1.7], [-2, 50, 4]], ['court', [27, 20.5, 1.7], [36, 30, 3.5]], ['garden', [52, 13, 1.7], [72, 12, 1.5]], ['graves', [78.5, 41.6, 1.5], [84, 43, 0.6]], ['terrace', [77.5, 44.6, 4.0], [88, 47, 2.8]]];
const ROOFTOP = [[-14, 24, 34], [-14, 30, 0]], ROOF_GREEN_LIMIT = 6; // 西の僧房を真上近くから。屋根の画素のうち、緑が勝つ画素の上限（%。苔のまだらを屋根の 6 割に塗っていた版は 12/10 夜の実測で 18.6%。直した後 3.1%）
const TRI_LIMIT = 16000; // 飾りの三角形の上限（12/10 の実測 11,695 → 2 回め：金の軒先・柱の金具・釣灯籠を足して 14,581 → 5 回め：紅葉を丸い葉むら 6 つ・竹の葉 5 枚にして 15,443 → 12/11：塔の風鐸 16・崖沿いの墓 20 を足し、鈴と墓石の見えない面を省いて 15,573）
async function measure(query) {
  const { page, errors, close } = await open({ difficulty: 'normal', query: '&paraglider=0' + query, viewport: { width: 640, height: 360 } });
  try {
    await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(([VIEWS, ROOFTOP]) => { const g = __game, s = __skyInternals, T = SKY_TEMPLE, M = SKY_TEMPLE_MAP, d = g.debug, rr = d.renderer, cam = d.camera, gl = rr.getContext();
      for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 10; i++) g.frameOnce(1 / 60);
      s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; });
      const out = { fade: !!(M.districts && M.districts.fade), districts: !!M.districts, tris: M.districtTris || 0, stat: M.districtStat || null, glow: M.glowCount || 0, mesh: 0, zoned: 0, pine: 0, views: {} };
      s.ue.traverse(o => { if (!o.isMesh) return; if (o.name === 'temple-dress-district') out.mesh++; if (o.name === 'temple-dress-pine') out.pine = o.geometry.attributes.position.count / 3;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.customProgramCacheKey && /:dz-/.test(m.customProgramCacheKey())) out.zoned++; });
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      for (const [name, from, to] of VIEWS) { const [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to); cam.fov = 74; cam.aspect = w / h; cam.near = 0.05; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        rr.setRenderTarget(null); rr.render(d.scene, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0, dark = 0, white = 0; const n = w * h; for (let i = 0; i < n; i++) { const l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; sum += l; if (l < 40) dark++; if (l >= 235) white++; }
        out.views[name] = { luma: Math.round(sum / n * 10) / 10, dark: Math.round(dark / n * 1000) / 10, white: Math.round(white / n * 1000) / 10 }; }
      { const [x, y, z] = T.at(...ROOFTOP[0]), [tx, ty, tz] = T.at(...ROOFTOP[1]); cam.fov = 60; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        rr.setRenderTarget(null); rr.render(d.scene, cam); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); out.top = []; for (let i = 0; i < w * h; i++) out.top.push(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); }
      return out; }, [VIEWS, ROOFTOP]);
    return { r, errors };
  } finally { await close(); }
}
(async () => {
  const on = dataHash(false), off = dataHash(true); delete process.env.TEMPLE_DISTRICTS;
  assert.equal(on[1], off[1], '当たり・仕掛けのデータは、既定と ?districts=0 で同じ'); assert.ok(on[2] && !off[2], '既定で区域の表があり、?districts=0 では無い');
  // 12/14：夜の色（temple-dress.js の NIGHT。面を青へ寄せる）が入ると、(5) の「瓦の色＝青い画素」の見分けが地面や壁まで拾う。区域の検査は夜の色を外して（?tv=look14）比べる。夜の色は bench/temple-look14-browser.cjs が見る。
  const a = await measure('&tv=look14'), b = await measure('&districts=0&tv=look14');
  assert.deepEqual(a.errors, [], 'エラーなし（既定）: ' + a.errors.join(' | ')); assert.deepEqual(b.errors, [], 'エラーなし（?districts=0）: ' + b.errors.join(' | '));
  assert.ok(a.r.mesh >= 1 && a.r.mesh <= 6, '飾りは 6 つまでの区画: ' + a.r.mesh); assert.ok(a.r.tris > 3000 && a.r.tris <= TRI_LIMIT, `飾りの三角形 ${a.r.tris}（上限 ${TRI_LIMIT}）`);
  assert.ok(a.r.stat && a.r.stat.candles >= 60 && a.r.stat.bells >= 8 && a.r.stat.graves >= 30, '蝋燭・風鐸・墓がある: ' + JSON.stringify(a.r.stat));
  assert.ok(a.r.stat.lanterns >= 20 && a.r.stat.gold && a.r.stat.gold.bands >= 100 && a.r.stat.gold.lips >= 60, '中央の金（釣灯籠・柱の金具・軒先）がある: ' + JSON.stringify(a.r.stat));
  assert.ok(a.r.stat.pagodaBells >= 12 && a.r.stat.graves2 >= 10, '12/11：五重塔の軒の角の風鐸・崖沿いの墓がある（?districtMore=0 で前）: ' + JSON.stringify([a.r.stat.pagodaBells, a.r.stat.graves2]));
  assert.ok(a.r.fade, '境の帯の箱がある（DISTRICTS.fade）'); assert.ok(a.r.stat.far >= 12, '回廊の壁の足もとの、まばらな蝋燭のかたまり: ' + a.r.stat.far);
  assert.ok(a.r.zoned >= 5, '区域の塗りが入った材質: ' + a.r.zoned); assert.ok(a.r.glow > b.r.glow && a.r.glow - b.r.glow <= 70, `丸い光 ${b.r.glow} → ${a.r.glow}`);
  assert.equal(b.r.mesh, 0, '既定では飾りを作らない'); assert.equal(b.r.zoned, 0, '既定では塗らない'); assert.ok(b.r.pine > a.r.pine, '西の杉は竹に替わる（既定では杉のまま）');
  for (const [name] of VIEWS) { const x = a.r.views[name], y = b.r.views[name];
    assert.ok(x.dark <= y.dark + 2, `${name}：暗い画素が増えていない ${y.dark}% → ${x.dark}%`); assert.ok(x.white <= y.white + 1, `${name}：白飛びが増えていない ${y.white}% → ${x.white}%`);
    assert.ok(x.luma >= y.luma * 0.82, `${name}：平均の輝度が 2 割以上は下がらない ${y.luma} → ${x.luma}`);
    console.log(`ok   ${name.padEnd(10)} 輝度 ${y.luma} → ${x.luma}  暗い ${y.dark}% → ${x.dark}%  白飛び ${y.white}% → ${x.white}%`); }
  // (5) 既定の絵で瓦の色（暗い青灰）の画素を屋根と数え、同じ画素が区域ありで緑に寄っていないか
  { const A = a.r.top, B = b.r.top; let roof = 0, green = 0; for (let i = 0; i < B.length; i += 3) { const l = 0.299 * B[i] + 0.587 * B[i + 1] + 0.114 * B[i + 2]; if (!(l > 25 && l < 125 && B[i + 2] > B[i + 1] + 4 && B[i + 2] > B[i] + 4)) continue; roof++; if (A[i + 1] > A[i + 2] + 6) green++; }
    const pct = Math.round(green / Math.max(1, roof) * 1000) / 10; assert.ok(roof > B.length / 3 * 0.12, '上からの絵に屋根が写っている: ' + roof); assert.ok(pct <= ROOF_GREEN_LIMIT, `西の屋根が苔の色に変わっていない：屋根の画素の ${pct}%（上限 ${ROOF_GREEN_LIMIT}%）`);
    console.log(`ok   西の屋根（上から）：屋根の画素 ${roof}、緑に寄った画素 ${pct}%`); }
  console.log(`ok   飾り ${a.r.tris} 三角形・${a.r.mesh} 区画／蝋燭 ${a.r.stat.candles}・風鐸 ${a.r.stat.bells}・墓 ${a.r.stat.graves}・釣灯籠 ${a.r.stat.lanterns}・柱の金具 ${a.r.stat.gold.bands}・金の軒先 ${a.r.stat.gold.lips}／丸い光 ${b.r.glow} → ${a.r.glow}／塗りの入った材質 ${a.r.zoned}`);
  console.log('PASS temple districts: collision data unchanged, decoration under the triangle limit, zone tint compiled, no darker / whiter views');
})().catch(e => { console.error(e); process.exit(1); });
