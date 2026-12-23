// 夜の軒先の灯り（12/22、docs/ROOF_SLIDE_2026-12-22.md の 5 章）。旧市街だけ・見た目だけ。
// 「町の中には灯りを足さない」の決まりは、本人の判断で「プレイ中の重さが増えないなら足してよい」に変わった。町は夜の間、人の住んでいる気配が無かった。
//   ・軒のすぐ下に、小さな鉄の灯籠と、後ろの壁にうつる淡い光。夜明けが進むと遠景の窓の灯りと一緒に消える（dawn-clock.js）。
//   ・全部で 1 メッシュ・1 回の描画・約 5,000 三角形。本物の光源・影・絵・画素ごとの計算は足さない（濃淡は頂点の色だけ）。毎フレームの処理も無い。
//   ・目印と紛れないように：黄・橙ではなく、遠景の窓と同じ淡いろうそく色。壁の開口（窓破り・屋内の入口）・はしご・フック・鉄棒・跳ね台・樽・壁走りの壁の近くには置かない。
//   ・当たりは無い。壁から 0.27 m 以内・下の床から 2.3 m 以上の所だけ（体が通る所へはみ出さない）。
// ?eaveLights=0 で外す。一番軽い描画品質では出さない。
(() => {
  const params = new URLSearchParams(location.search);
  const MAX = 44, APART = 4.6, FLAME = [1, .8, .5], GLOW = [1, .47, .2], IRON = [.075, .07, .085];
  const hash = (x, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) ^ 0x51ab3f27; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  window.skyWallSites = sites; // 壁に飾りを付けてよい所（town-worlds.js も使う）
  if (params.get('eaveLights') === '0' || params.get('dawn') === '0' || params.get('clock') === '0' || window.skyWorld?.eaveLights === false) return;
  function sites(game, max = MAX, apart = APART) {
    const out = [], G = window.__game, ray = (x, y, z, dx, dy, dz, l) => game.raycast(x, y, z, dx, dy, dz, l), bars = window.skySwing?.course?.bars || [], pads = window.skyJumpPads?.pads || [], barrels = window.skyBlastBarrels?.barrels || [], runs = window.__skyWallRunRoutes || [];
    const quiet = (x, y, z) => !(G.HOOKS || []).some(h => Math.hypot(h[0] - x, h[1] - y, h[2] - z) < 3) && !(G.LADDERS || []).some(l => Math.hypot(l.x - x, l.z - z) < 2)
      && !bars.some(b => Math.hypot(b.at[0] - x, b.at[2] - z) < 3.2) && !pads.some(p => Math.hypot(p.at[0] - x, p.at[2] - z) < 2.4) && !barrels.some(b => Math.hypot(b.x - x, b.z - z) < 2.4)
      && !(window.SKY_HANG_ROUTES || []).some(r => JSON.stringify(r).match(/-?\d+\.?\d*/g) && (r.holds || r.lines || []).some?.(h => { const a = h.a || h.from || h.at || h; return Array.isArray(a) && Math.hypot(a[0] - x, a[2] - z) < 2.4; }));
    for (const b of game.jn) {
      if (b.off || b.hidden || b.shape || b.solid === false || !['slab', 'mono'].includes(b.type) || b.maxY < 2.8 || b.maxY > 15 || b.maxY - b.minY < 2.4 || b.maxX - b.minX < 2.3 || b.maxZ - b.minZ < 2.3) continue; // 木箱・積み荷には付けない
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const len = nx ? b.maxZ - b.minZ : b.maxX - b.minX; if (len < 2.3) continue;
        const plane = nx ? (nx > 0 ? b.maxX : b.minX) : (nz > 0 ? b.maxZ : b.minZ), mid = nx ? b.minZ : b.minX, n = Math.max(1, Math.round(len / 5));
        for (let i = 0; i < n; i++) { const s = mid + len * (i + .5) / n, x = nx ? plane : s, z = nx ? s : plane, ox = x + nx * .5, oz = z + nz * .5;
          if (runs.some(r => Math.abs((nx ? r.at[0] : r.at[2]) - plane) < 1.4 && r.normal[0] === nx && r.normal[1] === nz && Math.abs((nx ? r.at[2] : r.at[0]) - s) < 16)) continue; // 壁走りの壁
          for (const high of [true, false]) { // 軒のすぐ下。高い壁では、通りから 3.2 m の高さにも
          const under = ray(ox, b.maxY - .62, oz, 0, -1, 0, 14); if (!under || (!high && under.t < 5)) continue; const y = high ? b.maxY - .66 : b.maxY - .62 - under.t + 3.2;
          if (!quiet(x, y, z) || !game.oe(ox, y - 1.3, oz, .34, 2.1)) continue;
          const wall = (h, w) => { const q = ray(x + nx * .5 + (nx ? 0 : w), y + h, z + nz * .5 + (nx ? w : 0), -nx, 0, -nz, .62); return q && Math.abs(q.t - .5) < .06; };
          if (![[0, 0], [-1, -1.05], [-1, 1.05], [.4, -.8], [.4, .8], [-2.1, -.6], [-2.1, .6]].every(([h, w]) => wall(h, w))) continue;             // 後ろが平らな壁（開口・段の無い所）
          if (ray(ox, y, oz, nx, 0, nz, 1.6)) continue;                                                                           // 前が 1.6 m 空いている
          const floor = ray(ox, y, oz, 0, -1, 0, 8); if (!floor || floor.t < 2.3) continue;                                        // 下に床が見える高さ（奈落の壁には付けない）
          if (window.skyIndoorExits?.some(e => [e.from, e.to].some(p => Math.hypot(p[0] - x, p[2] - z) < 3.2))) continue;
          const d = Math.hypot(x + 2, z), low = floor.t < 6 ? 0 : 6; out.push({ x, y, z, nx, nz, score: Math.abs(d - 20) * .25 + low + hash(x * 7, z * 7) * 9 }); } }
      }
    }
    out.sort((a, b) => a.score - b.score); const picked = [];
    for (const p of out) { if (picked.length >= max) break; if (!picked.some(q => Math.hypot(q.x - p.x, q.z - p.z, (q.y - p.y) * .6) < apart)) picked.push(p); }
    return picked;
  }
  function build(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom, at = sites(game), pos = [], col = [];
    for (const s of at) {
      const P = (u, v, w) => [s.x + s.nx * w - s.nz * u, s.y + v, s.z + s.nz * w + s.nx * u], tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
      const quad = (a, b, c, d, k) => { tri(a, b, c, k, k, k); tri(a, c, d, k, k, k); }, k0 = [...GLOW, .85], k1 = [...GLOW, .62], k2 = [...GLOW, .3], k3 = [...GLOW, 0], N = 14, W = .1;
      const R = (r, t) => { const c = Math.cos(t); return P(Math.sin(t) * r * 1.25, c > 0 ? Math.min(.55, c * r * .9) : c * r * 2.6, W); }; // 下へ長い光のにじみ（軒より上へは出さない）
      for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832, ring = (r0, r1, c0, c1) => { tri(R(r0, a), R(r1, a), R(r1, b), c0, c1, c1); tri(R(r0, a), R(r1, b), R(r0, b), c0, c1, c0); };
        tri(R(0, 0), R(.3, a), R(.3, b), k0, k1, k1); ring(.3, .62, k1, k2); ring(.62, 1, k2, k3); }
      const box = (u, v0, v1, w0, w1, k) => { const u0 = -u, c = [P(u0, v0, w1), P(u, v0, w1), P(u, v1, w1), P(u0, v1, w1)], b = [P(u0, v0, w0), P(u, v0, w0), P(u, v1, w0), P(u0, v1, w0)]; quad(c[0], c[1], c[2], c[3], k); quad(b[0], c[0], c[3], b[3], k); quad(c[1], b[1], b[2], c[2], k); quad(b[0], b[1], c[1], c[0], k); quad(c[3], c[2], b[2], b[3], k); };
      box(.016, .2, .24, .0, .19, [...IRON, 1]); box(.1, -.17, .11, .08, .26, [...FLAME, 1]); box(.13, .11, .16, .06, .27, [...IRON, 1]); box(.12, -.21, -.17, .07, .27, [...IRON, 1]); box(.012, -.17, .11, .255, .27, [...IRON, 1]);
    }
    // 尖塔（?roofs=1）の鐘楼の窓：四面に 1 つずつ。遠くからの目印
    const T = window.SKY_ROOF_TOWN?.built && window.SKY_ROOF_TOWN.SPIRE;
    if (T) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cx = (T.x0 + T.x1) / 2 + nx * 1.02, cz = (T.z0 + T.z1) / 2 + nz * 1.02, y = T.top - 1.05, P = (u, v) => [cx - nz * u, y + v, cz + nx * u], k = [...FLAME, 1], e = [...GLOW, 1]; const L = [P(-.3, -.55), P(.3, -.55), P(.3, .3), P(0, .62), P(-.3, .3)], M = P(0, 0); for (let i = 0; i < 5; i++) { pos.push(...M, ...L[i], ...L[(i + 1) % 5]); col.push(...k, ...e, ...e); } }
    const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3)); geometry.setAttribute('color', new Float32Attribute(new Float32Array(col), 4)); geometry.computeBoundingSphere?.();
    const material = new Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: true }); material.side = 2; material.toneMapped = false; material.forceSinglePass = true; material.opacity = 0;
    const mesh = new Mesh(geometry, material); mesh.name = 'Eave lights'; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; mesh.visible = false;
    let level = 0; const low = () => document.body.dataset.skyRenderQuality === 'minimum', apply = () => { mesh.visible = level > .01 && !low(); if (material.opacity !== level) material.opacity = level; };
    document.addEventListener('sky-render-quality-change', apply); game.ue.add(mesh);
    window.skyEaveLights = { mesh, sites: at, triangles: pos.length / 9, set(k) { if (k === level) return; level = k; apply(); } };
    window.skyDawnClock?.refresh?.();
  }
  let tries = 0; const timer = setInterval(() => { const game = window.__skyInternals;
    if (window.SKY_CANYON_MAP || window.skyMood === null || ++tries > 400) return clearInterval(timer);
    if (!game?.ue || !game.Geom || !window.skyFarScenery || !window.skyDawnClock || !window.skyStartReadiness?.ready) return;
    clearInterval(timer); try { build(game); } catch (error) { console.warn('eave lights skipped', error); } }, 100);
})();
