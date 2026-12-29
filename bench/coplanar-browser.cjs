// 同じ高さで重なる床の色が、カメラの動きで入れ替わらないか（12/29、world-batching.js の coplanarLifts・liftCoplanarBoxes、docs/PC_QUALITY_2026-12-21.md の 3 章）。
//   node bench/coplanar-browser.cjs
//   (1) 旧市街で、材質の違う床が同じ高さで重なっている所ぜんぶ（上に物の載っていない点）で、描く 2 つの面が 3 mm 以上離れている。?coplanar=0 では重なったまま
//   (2) 当たりの箱の高さは動かさない（絵だけ）
//   (3) 家の色で塗る箱（lookPart）は、まとまりに 1 つしか無くてもまとめて描く（塗り・輪郭線は、まとめた絵にだけ付く。中央の建物の下の土台の壁が、無地の灰色のまま残っていた）
const { open } = require('../tools/temple/harness.cjs');
let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const run = async (port, query) => { const g = await open({ page: 'index.html', port, difficulty: 'normal', viewport: { width: 480, height: 270 }, query: '&manualFire=1&paraglider=0' + query });
  try { const r = await g.page.evaluate(async () => { const g = __game, R = v => +v.toFixed(2); for (let i = 0; i < 90; i++) g.frameOnce(1 / 60);
      const B = g.solids.filter(b => !b.hidden && !b.shape && b.mesh?.isMesh && ['slab', 'mono', 'beam'].includes(b.type) && Math.abs(b.minX) < 110 && Math.abs(b.minZ) < 110), skin = b => { const m = b.mesh.material; return (Array.isArray(m) ? m[2] : m).uuid; };
      // 描かれている上向きの面（材質ごと）
      const faces = new Map(); let tris = 0; g.debug.scene.updateMatrixWorld(true);
      g.debug.scene.traverse(o => { if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.side === 1 || o.material.colorWrite === false) return;   // 裏だけ描く輪郭線は、同じ形の写し
        const G = o.geometry, P = G?.attributes?.position; if (!P?.array) return; const ix = G.index, n = ix ? ix.count : P.count, W = o.matrixWorld.elements, at = k => { const i = ix ? ix.getX(k) : k, x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [W[0] * x + W[4] * y + W[8] * z + W[12], W[1] * x + W[5] * y + W[9] * z + W[13], W[2] * x + W[6] * y + W[10] * z + W[14]]; };
        const list = faces.get(o.material.uuid) || faces.set(o.material.uuid, []).get(o.material.uuid);
        for (let k = 0; k + 2 < n; k += 3) { const a = at(k), b = at(k + 1), c = at(k + 2); if (Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]) > .0005) continue; const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (up <= 1e-6) continue; list.push([a, b, c]); tris++; } });
      // その点で、床の高さのすぐそば（足元の陰・縁石は 14 mm より上なので入らない）に描かれている面の、材質ごとの高さ。上から 2 つの差を見る
      const two = (x, z, y) => { const out = []; for (const list of faces.values()) { let best = null; for (const [a, b, c] of list) { if (a[1] < y - .002 || a[1] > y + .0095) continue; const s = (p, q) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]), u = s(a, b), v = s(b, c), w = s(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) best = Math.max(best ?? -1e9, a[1]); } if (best != null) out.push(best); } out.sort((p, q) => q - p); return out.length > 1 ? out[0] - out[1] : null; };
      const pairs = []; let missing = 0;
      for (let p = 0; p < B.length; p++) for (let q = p + 1; q < B.length; q++) { const a = B[p], c = B[q]; if (Math.abs(a.maxY - c.maxY) > .0005) continue; const x0 = Math.max(a.minX, c.minX), x1 = Math.min(a.maxX, c.maxX), z0 = Math.max(a.minZ, c.minZ), z1 = Math.min(a.maxZ, c.maxZ); if (x1 - x0 < .05 || z1 - z0 < .05 || (x1 - x0) * (z1 - z0) < .06 || skin(a) === skin(c)) continue;
        let near = 1, seen = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = x0 + (x1 - x0) * (i + .47) / 4, z = z0 + (z1 - z0) * (j + .53) / 4; if (B.some(o => o !== a && o !== c && o.minY < a.maxY + .02 && o.maxY > a.maxY - .0005 && x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ)) continue;
            const gap = two(x, z, a.maxY); if (gap == null) { missing++; continue; } seen++; near = Math.min(near, gap); }
        if (seen) pairs.push({ at: [R((x0 + x1) / 2), R(a.maxY), R((z0 + z1) / 2)], near }); }
      const lone = g.solids.filter(b => b.lookPart && b.mesh?.isMesh && !b.hidden && b.mesh.visible && b.mesh.parent).map(b => [R(b.minX), R(b.minY), R(b.minZ)].join(' '));
      return { tris, missing, pairs, close: pairs.filter(p => p.near < .003), lifted: window.__staticMerge?.lifted, lone, tops: g.solids.reduce((n, b) => n + b.maxY, 0).toFixed(6) }; }); return { ...r, errors: g.errors.filter(e => !/404|Failed to load/.test(String(e))) }; } finally { await g.close(); } };
(async () => { const port = +(process.env.PORT || 8951), now = await run(port, ''), before = await run(port + 1, '&coplanar=0');
  check(now.pairs.length > 40 && now.close.length === 0, `重なる床 ${now.pairs.length} 組は、どれも 3 mm 以上離して描く（近いまま ${now.close.length} 組 ${JSON.stringify(now.close.slice(0, 4))}・上向きの面 ${now.tris}・見つからない点 ${now.missing}）`);
  check(before.close.length > 40, `?coplanar=0 では ${before.close.length} / ${before.pairs.length} 組が同じ高さのまま（検査が本当に見ているか）`);
  for (const [name, x, z] of [['東の橋', 15.5, 0], ['北の戸口の前', 0, -15.5]]) { const f = r => r.pairs.filter(p => Math.abs(p.at[1]) < .01 && Math.hypot(p.at[0] - x, p.at[2] - z) < 1.6).map(p => +(p.near * 1000).toFixed(1)); check(f(now).length > 0 && f(now).every(v => v >= 3) && f(before).some(v => v < 1), `${name}：${f(now)} mm（前 ${f(before)} mm）`); }
  check(now.lifted > 20 && before.lifted === 0, `前へ出した面 ${now.lifted} 枚（前 ${before.lifted}）`); check(now.tops === before.tops, '当たりの箱の高さは同じ'); check(now.lone.length === 0, '家の色で塗る箱は、全部まとめて描く ' + JSON.stringify(now.lone)); check(!now.errors.length, 'エラーなし ' + now.errors.slice(0, 2).join(' / '));
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
