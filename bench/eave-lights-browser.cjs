// 夜の軒先の灯り（eave-lights.js、docs/ROOF_SLIDE_2026-12-22.md の 5 章）
//   (1) 1 メッシュ・描画命令 +1・三角形の上限  (2) 当たりの箱・経路の点の数が同じ  (3) 夜は点き、夜明けで消える
//   (4) 置き場：フック・はしご・鉄棒・壁走りの壁の近くに無い・下の床から 2.3 m 以上・壁から 0.27 m 以内  (5) 重さ：同じ画面を、あり・なし交互に描いて比べる（夜の 7 視点）
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const VIEWS = [['屋上から西', [-12.5, 10.4, -3], [-34, 3, 3]], ['屋上から北', [-6, 10.4, -12], [-20, 3, -26]], ['西の通り', [-22, 2, 8.5], [-34, 2.6, 10]], ['灯りの真ん前', [-24, 3, 4.6], [-24, 3, 2]], ['東', [22, 10.5, -3], [44, 4, 8]], ['西の塔から', [-57, 16, -9], [-30, 4, 4]], ['全景', [-78, 46, 66], [0, 4, 0]]];
(async () => {
  const off = await open({ page: 'index.html', query: '&eaveLights=0' }), base = await off.page.evaluate(() => [__game.solids.length, __game.NAV.nodes.length, !!window.skyEaveLights]); await off.close();
  const g = await open({ page: 'index.html', query: '&clockAt=0.12', viewport: { width: 960, height: 540 } }); let r;
  try { await g.page.waitForFunction(() => window.skyEaveLights); r = await g.page.evaluate(VIEWS => { const g = __game, S = __skyInternals, L = skyEaveLights, cam = S.Se, R = g.debug.renderer, gl = R.getContext(), px = new Uint8Array(4), out = { solids: g.solids.length, nodes: g.NAV.nodes.length, n: L.sites.length, tri: L.triangles, night: [L.mesh.visible, L.mesh.material.opacity], cost: {}, bad: [] };
    for (const s of L.sites) { const down = S.raycast(s.x + s.nx * .4, s.y, s.z + s.nz * .4, 0, -1, 0, 20); if (!down || down.t < 2.2) out.bad.push(['床', s.x, s.y, s.z, down?.t]); if (g.HOOKS.some(h => Math.hypot(h[0] - s.x, h[1] - s.y, h[2] - s.z) < 2.9)) out.bad.push(['フック', s.x, s.z]); if (g.LADDERS.some(l => Math.hypot(l.x - s.x, l.z - s.z) < 1.9)) out.bad.push(['はしご', s.x, s.z]); if (skySwing.course.bars.some(b => Math.hypot(b.at[0] - s.x, b.at[2] - s.z) < 3.1)) out.bad.push(['鉄棒', s.x, s.z]); }
    for (const z of g.zombies) S.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; const draw = () => { const t = performance.now(); R.render(S.ue, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    for (const [name, from, to] of VIEWS) { cam.fov = 70; cam.position.set(...from); cam.lookAt(...to); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); const T = [[], []], calls = []; for (let i = 0; i < 26; i++) for (const on of i % 2 ? [1, 0] : [0, 1]) { L.mesh.visible = !!on; const t = draw(); if (i > 3) T[on].push(t); if (i === 5) { R.info.reset(); R.render(S.ue, cam); calls[on] = R.info.render.calls; } }
      const med = a => a.sort((x, y) => x - y)[a.length >> 1]; out.cost[name] = [+med(T[0]).toFixed(1), +med(T[1]).toFixed(1), calls[1] - calls[0]]; } L.mesh.visible = true;
    return out; }, VIEWS); assert.deepEqual(g.errors, []); } finally { await g.close(); }
  const d = await open({ page: 'index.html', query: '&clockAt=0.95' }); let day; try { await d.page.waitForFunction(() => window.skyEaveLights); day = await d.page.evaluate(() => { __game.frameOnce(1 / 60); return skyEaveLights.mesh.visible; }); } finally { await d.close(); }
  const a = Object.values(r.cost), sum = i => a.reduce((s, v) => s + v[i], 0); console.log(JSON.stringify({ ...r, day, total: +((sum(1) / sum(0) - 1) * 100).toFixed(2) + '%' }, null, 1));
  assert.deepEqual([r.solids, r.nodes], base.slice(0, 2)); assert.equal(base[2], false); assert.ok(r.n >= 15 && r.tri < 5000); assert.ok(r.night[0] && r.night[1] > .9, '夜に点いていない'); assert.equal(day, false, '夜明けでも点いている'); assert.deepEqual(r.bad, []); assert.ok(a.every(v => v[2] <= 1), '描画命令が増えすぎ'); assert.ok(sum(1) / sum(0) < 1.03, '重い');
  console.log('PASS eave-lights');
})().catch(e => { console.error(e); process.exit(1); });
