// 見えない壁・見えない床：当たりのある面のうち、体が触れる所（床から 0〜1.95 m の側面、乗れる上面）に、見える物（0.12 m 以内の三角形）が無い所を数える。
//   node tools/temple/ghost-check.cjs [出力.json] [tv]   … 崖の上のわざと見えない壁（templeHidden）は数えない。
const { open } = require('./harness.cjs');
const out = process.argv[2] || '/tmp/ghost.json', tv = process.argv[3] || '';
(async () => {
  const { page, close } = await open({ difficulty: 'normal', query: tv ? '&tv=' + tv : '' });
  const res = await page.evaluate(() => {
    const g = __game, T = window.SKY_TEMPLE, M = T.MAP, o = M.origin; g.startGame();
    const S = M.solids, scene = g.debug.scene, TOL = 0.12, CELL = 1;
    const inside = (s, e, n, h, m = 0) => e > s.e0 - m && e < s.e1 + m && n > s.n0 - m && n < s.n1 + m && h > s.h0 - m && h < s.h1 + m;
    const floorAt = (e, n, h) => { let f = -99; for (const s of S) if (s.h1 <= h + 0.02 && s.h1 > f && e > s.e0 && e < s.e1 && n > s.n0 && n < s.n1) f = s.h1; return f; };
    // 見える三角形を 1 m の箱に振り分ける（設計の座標 e,n,h）
    const grid = new Map(), key = (i, j, k) => i + ',' + j + ',' + k; let tris = 0;
    const visibleChain = ob => { for (let q = ob; q; q = q.parent) if (q.visible === false) return false; return true; };
    scene.updateMatrixWorld(true);
    scene.traverse(ob => { if (!ob.isMesh || !visibleChain(ob) || /glow|pool|mist|wave|ready/.test(ob.name || '')) return; if (ob.isSkinnedMesh) return;
      const mat = Array.isArray(ob.material) ? ob.material[0] : ob.material; if (mat && (mat.opacity < 0.5 || mat.visible === false)) return;
      const geo = ob.geometry, p = geo && geo.attributes && geo.attributes.position; if (!p) return; const ix = geo.index, w = ob.matrixWorld.elements, n3 = ix ? ix.count : p.count;
      const inst = ob.isInstancedMesh ? ob.count : 0, mats = []; if (inst) { const m4 = new g.debug.THREE.Matrix4 ? null : null; }
      const P = (i, m) => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), e = m || w; const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; return [X + o.e, o.n - Z, Y]; };
      const add = m => { for (let t = 0; t + 2 < n3; t += 3) { const a = P(ix ? ix.getX(t) : t, m), b = P(ix ? ix.getX(t + 1) : t + 1, m), c = P(ix ? ix.getX(t + 2) : t + 2, m);
        const lo = [0, 1, 2].map(d => Math.min(a[d], b[d], c[d]) - TOL), hi = [0, 1, 2].map(d => Math.max(a[d], b[d], c[d]) + TOL);
        if (hi[0] < -40 || lo[0] > 110 || hi[1] < -20 || lo[1] > 80 || hi[0] - lo[0] > 60 || hi[1] - lo[1] > 60) continue; tris++;
        for (let i = Math.floor(lo[0] / CELL); i <= Math.floor(hi[0] / CELL); i++) for (let j = Math.floor(lo[1] / CELL); j <= Math.floor(hi[1] / CELL); j++) for (let k = Math.floor(lo[2] / CELL); k <= Math.floor(hi[2] / CELL); k++) { const K = key(i, j, k); let L = grid.get(K); if (!L) grid.set(K, L = []); L.push([a, b, c]); } } };
      if (ob.isInstancedMesh) { const M4 = ob.instanceMatrix.array; for (let q = 0; q < ob.count; q++) { const im = M4.slice(q * 16, q * 16 + 16), r = new Array(16);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let k = 0; k < 4; k++) v += w[k * 4 + j] * im[i * 4 + k]; r[i * 4 + j] = v; } add(r); } }
      else add(null); });
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const dTri = (p, [a, b, c]) => { // 点と三角形の距離（Ericson）
      const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return Math.hypot(...ap);
      const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return Math.hypot(...bp);
      const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot(...sub(p, [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v])); }
      const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return Math.hypot(...cp);
      const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w2 = d2 / (d2 - d6); return Math.hypot(...sub(p, [a[0] + ac[0] * w2, a[1] + ac[1] * w2, a[2] + ac[2] * w2])); }
      const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w3 = (d4 - d3) / ((d4 - d3) + (d5 - d6)); const bc = sub(c, b); return Math.hypot(...sub(p, [b[0] + bc[0] * w3, b[1] + bc[1] * w3, b[2] + bc[2] * w3])); }
      const den = 1 / (va + vb + vc), v = vb * den, w4 = vc * den; return Math.hypot(...sub(p, [a[0] + ab[0] * v + ac[0] * w4, a[1] + ab[1] * v + ac[1] * w4, a[2] + ab[2] * v + ac[2] * w4])); };
    const seen = p => { const i = Math.floor(p[0] / CELL), j = Math.floor(p[1] / CELL), k = Math.floor(p[2] / CELL), L = grid.get(key(i, j, k)); if (!L) return false; for (const t of L) if (dTri(p, t) < TOL) return true; return false; };
    const free = (e, n, h) => !S.some(s => inside(s, e, n, h));
    const rows = new Map(), STEP = 0.4;
    for (const s of S) { if (s.block && s.block.templeHidden) continue; if (s.h1 - s.h0 < 0.05) continue;
      const pts = [];
      // 側面
      for (const [ax, fixed, dir] of [['n', s.n0, -1], ['n', s.n1, 1], ['e', s.e0, -1], ['e', s.e1, 1]]) {
        const [a, b] = ax === 'n' ? [s.e0, s.e1] : [s.n0, s.n1], ka = Math.max(1, Math.round((b - a) / STEP)), kh = Math.max(1, Math.round((s.h1 - s.h0) / STEP));
        for (let i = 0; i < ka; i++) for (let j = 0; j < kh; j++) { const t = a + (b - a) * (i + 0.5) / ka, h = s.h0 + (s.h1 - s.h0) * (j + 0.5) / kh, [e, n] = ax === 'n' ? [t, fixed] : [fixed, t];
          const oe = ax === 'e' ? dir * 0.06 : 0, on = ax === 'n' ? dir * 0.06 : 0; if (!free(e + oe, n + on, h)) continue;
          const f = floorAt(e + oe * 6, n + on * 6, h); if (f < -50 || h - f < 0 || h - f > 1.95) continue; pts.push(['側面', e, n, h]); } }
      // 上面（乗れる所）
      { const ke = Math.max(1, Math.round((s.e1 - s.e0) / STEP)), kn = Math.max(1, Math.round((s.n1 - s.n0) / STEP));
        for (let i = 0; i < ke; i++) for (let j = 0; j < kn; j++) { const e = s.e0 + (s.e1 - s.e0) * (i + 0.5) / ke, n = s.n0 + (s.n1 - s.n0) * (j + 0.5) / kn;
          if (!free(e, n, s.h1 + 0.05) || !free(e, n, s.h1 + 1.0)) continue; pts.push(['上面', e, n, s.h1]); } }
      let bad = 0, total = 0, ex = null; for (const [kind, e, n, h] of pts) { total++; if (!seen([e, n, h])) { bad++; if (!ex) ex = [kind, Math.round(e * 10) / 10, Math.round(n * 10) / 10, Math.round(h * 100) / 100]; } }
      if (bad) rows.set(s.id, { id: s.id, part: s.part || '', bad, total, ex, hidden: !!(s.block && s.block.mesh && !s.block.mesh.visible) }); }
    return { tris, rows: [...rows.values()].sort((a, b) => b.bad - a.bad) };
  });
  require('fs').writeFileSync(out, JSON.stringify(res, null, 1));
  console.log('見える三角形', res.tris, '／見えない所のある箱', res.rows.length);
  for (const r of res.rows.slice(0, 60)) console.log(`${String(r.bad).padStart(4)}/${String(r.total).padEnd(4)} ${r.id.padEnd(22)} ${r.part}  例:${r.ex.join(' ')}${r.hidden ? '（箱を隠している）' : ''}`);
  await close();
})();
