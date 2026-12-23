// 中央屋上の作り直しの試作（旧市街、2026-12-23、docs/ROOF_CROWN_2026-12-23.md）。?crown=<案> のときだけ置く（RULE。付けなければ地図は同じで、このファイルも形のファイルも読まない＝index.html の document.write）。
// 案の形は tools/roof-crown/plans.js（ゲーム・走者・立体図が同じ 1 つを読む）。このファイルは、その部品を当たりの箱・鉄棒・取っ手に組むだけ。
//   box   [x0,y0,z0,x1,y1,z1]                         そのままの箱（mat：stone・wood・plaster）
//   slope { x0,x1,z0,z1, axis:'x'|'z', y0, y1, thick }  片流れ。軸の小さい側が y0・大きい側が y1。走って上がれて、しゃがむと滑る（立っているだけでは滑らない）
//   bar   { at, dir, w }                               鉄棒（parkour-swing.js）
//   beam  { from, to, w } ／ bell { at:[x,口の高さ,z], r, h }  絵だけ（当たり無し。人の体が通る所には置かない）
//   hold  { a, b, y, n }                               取っ手（ledge-hang.js）。route は追手が伝う道（zombie-hang.js）
(() => {
  if (typeof window === 'undefined') return;
  const id = new URLSearchParams(location.search).get('crown'), all = window.SKY_CROWN_PLANS || {}, plan = id && all[id];
  const info = window.SKY_ROOF_CROWN = { id, on: !!plan, plan: plan || null, boxes: 0 };
  if (!plan) return;
  const WOOD = 0x8ea4bd, STEP = .2, parts = plan.parts;
  const slopes = parts.filter(p => p.slope).map(p => ({ thick: .4, ...p.slope, id: p.id }));
  function build({ ne, jn = [] }) {
    // 足した壁・床は、中央の建物の一部として塗る（look-pass.js の lookPart）。付けないと、建物のまとまりが変わって、中央の建物の漆喰の色まで変わる
    const house = jn.filter(h => !h.off && !h.hidden && !h.shape && h.tint == null && h.type !== 'beam' && Math.abs(h.maxY - 8) < .06 && h.minX >= -14.1 && h.maxX <= 14.1 && h.minZ >= -14.1 && h.maxZ <= 14.1).sort((a, b) => (b.maxX - b.minX) * (b.maxZ - b.minZ) - (a.maxX - a.minX) * (a.maxZ - a.minZ))[0];
    const put = (b, a, type) => { const s = ne(...a, type); s.roofCrown = b; if (house && type === 'slab') s.lookPart = house; info.boxes++; return s; };
    for (const p of parts) if (p.box) { const s = put(p.id, p.box, p.mat === 'wood' ? 'beam' : 'slab'); if (p.mat === 'wood') s.tint = WOOD; }
    for (const r of slopes) {
      const x = r.axis === 'x', a0 = x ? r.x0 : r.z0, a1 = x ? r.x1 : r.z1, rise = r.y1 - r.y0, n = Math.max(2, Math.round(Math.abs(rise) / STEP)), grade = Math.abs(rise) / (a1 - a0), down = rise > 0 ? -1 : 1, steps = [];
      for (let k = 0; k < n; k++) { const lo = a0 + (a1 - a0) * k / n, hi = a0 + (a1 - a0) * (k + 1) / n, top = r.y0 + rise * (k + .5) / n;
        const s = x ? put(r.id, [lo, top - r.thick, r.z0, hi, top, r.z1], 'beam') : put(r.id, [r.x0, top - r.thick, lo, r.x1, top, hi], 'beam');
        s.hidden = true; s.slideSlope = { axis: r.axis, grade, dx: x ? down : 0, dz: x ? 0 : down }; steps.push(s); }
      const flight = window.skyStairWalk?.tag(steps, 'crown-' + r.id); if (flight) flight.roof = r.roof || 'crown-' + r.id;
    }
  }
  const base = window.buildRoofTown; window.buildRoofTown = function (ctx) { const r = base?.apply(this, arguments); build(ctx); return r; };
  const holds = parts.filter(p => p.hold).map(p => ({ id: p.id, kind: 'sill', group: 'crown', ...p.hold })), routes = parts.filter(p => p.route).map(p => ({ id: p.id, ...p.route }));
  if (holds.length) window.SKY_HANG_HOLDS = (window.SKY_HANG_HOLDS || []).concat(holds);
  if (routes.length) window.SKY_HANG_ROUTES = (window.SKY_HANG_ROUTES || []).concat(routes);
  const bars = parts.filter(p => p.bar), swing = window.buildOldTownSwingCourse;
  if (bars.length) window.buildOldTownSwingCourse = function () { const r = swing?.apply(this, arguments), c = window.skyOldTownSwingCourse;
    if (c) window.skyOldTownSwingCourse = { ...c, bars: [...c.bars, ...bars.map(p => ({ ...c.bars[0], next: undefined, id: 'crown-' + p.id, at: p.bar.at, direction: p.bar.dir, width: p.bar.w || 2.6 }))] }; return r; };
  // 絵：斜面はスレート＋軒の木、側面は漆喰（enhancements.js の「Sloped roofs」と同じ材料の 1 メッシュにまとまる）
  const town = window.SKY_ROOF_TOWN, dress = town?.dress;
  if (town) town.dress = kit => { dress?.(kit); const { addTris, plaster, tile, wood } = kit;
    for (const p of parts) if (p.beam) { const { from: a, to: b, w } = p.beam, d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), z = d.map(v => v / l), h = Math.hypot(z[0], z[2]) || 1, u = [z[2] / h * w / 2, 0, -z[0] / h * w / 2], v = [z[1] * u[2], z[2] * u[0] - z[0] * u[2], -z[1] * u[0]];
      const at = (o, s, t) => o.map((q, i) => q + u[i] * s + v[i] * t), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], A = C.map(c => at(a, ...c)), B = C.map(c => at(b, ...c)), face = (p, q, r, s) => addTris(wood, [p, q, r, p, r, s]);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(A[i], A[j], B[j], B[i]); } face(A[3], A[2], A[1], A[0]); face(B[0], B[1], B[2], B[3]); }
    for (const p of parts) if (p.bell) { const { at: [x, y, z], r, h } = p.bell, ring = [[0, 1], [.1, .9], [.42, .62], [.8, .56], [1, .22], [1.08, 0]].map(([k, q]) => [y + h * (1 - k), r * (1 - q)]), N = 12, uv = () => [.31, .27];
      for (let i = 0; i < N; i++) { const c = [i, i + 1].map(k => [Math.cos(k / N * 2 * Math.PI), Math.sin(k / N * 2 * Math.PI)]), P = (k, s) => [x + c[s][0] * k[1], k[0], z + c[s][1] * k[1]];
        for (let k = 1; k < ring.length; k++) { const a = P(ring[k - 1], 0), b = P(ring[k - 1], 1), d = P(ring[k], 0), e = P(ring[k], 1); addTris(tile, [a, b, e, a, e, d], uv); addTris(tile, [a, e, b, a, d, e], uv); } } }
    for (const r of slopes) { const x = r.axis === 'x', P = (a, y, b) => x ? [a, y, b] : [b, y, a], a0 = x ? r.x0 : r.z0, a1 = x ? r.x1 : r.z1, b0 = x ? r.z0 : r.x0, b1 = x ? r.z1 : r.x1, o = .12, L = Math.hypot(1, (r.y1 - r.y0) / (a1 - a0));
      const A = [P(a0, r.y0 + .05, b0 - o), P(a0, r.y0 + .05, b1 + o), P(a1, r.y1 + .05, b1 + o), P(a1, r.y1 + .05, b0 - o)], low = (q, d) => [q[0], q[1] - d, q[2]], quad = (m, p, q, u, v, uv) => addTris(m, x ? [p, q, u, p, u, v] : [p, u, q, p, v, u], uv), uv = q => x ? [q[2] * .35, q[0] * L * .35] : [q[0] * .35, q[2] * L * .35];
      quad(r.look === 'wood' ? wood : r.look === 'stone' ? plaster : tile, A[0], A[1], A[2], A[3], uv); const d = Math.max(.18, r.thick - .1), B = A.map(q => low(q, d));
      quad(wood, B[3], B[2], B[1], B[0]); quad(wood, B[0], B[1], A[1], A[0]); quad(wood, B[2], B[3], A[3], A[2]); quad(wood, B[1], B[2], A[2], A[1]); quad(wood, B[3], B[0], A[0], A[3]); }
  };
})();
