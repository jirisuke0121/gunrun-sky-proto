// 飾り（当たりの無い三角形）が、人の体が入れる所（床から 0.05〜1.95 m・壁から 0.3 m 以上）にはみ出していないか。
//   node tools/temple/clip-check.cjs [出力.json] [tv]   … すり抜けて見える所を、近い物ごとにまとめて出す。
const { open } = require('./harness.cjs');
const out = process.argv[2] || '/tmp/clip.json', tv = process.argv[3] || '';
(async () => {
  const { page, close } = await open({ difficulty: 'normal', query: tv ? '&tv=' + tv : '' });
  const res = await page.evaluate(() => {
    const g = __game, T = window.SKY_TEMPLE, M = T.MAP; g.startGame();
    const S = M.solids, o = M.origin, R = 0.3, inside = (s, e, n, m = 0) => e > s.e0 - m && e < s.e1 + m && n > s.n0 - m && n < s.n1 + m;
    const floorAt = (e, n, h) => { let f = -99; for (const s of S) if (s.h1 <= h + 0.02 && s.h1 > f && inside(s, e, n)) f = s.h1; return f; };
    const dist = (s, e, n) => Math.hypot(Math.max(s.e0 - e, 0, e - s.e1), Math.max(s.n0 - n, 0, n - s.n1));
    const hits = new Map(); let tris = 0; let root = S.find(s => s.block && s.block.mesh).block.mesh; while (root.parent) root = root.parent;
    root.traverse(ob => { if (!ob.isMesh || !/^temple-dress-/.test(ob.name)) return; const k = ob.name.slice(13), p = ob.geometry.attributes.position, idx = ob.geometry.index;
      ob.updateMatrixWorld(); const w = ob.matrixWorld.elements, P = i => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return [w[0] * x + w[4] * y + w[8] * z + w[12], w[1] * x + w[5] * y + w[9] * z + w[13], w[2] * x + w[6] * y + w[10] * z + w[14]]; };
      const n3 = idx ? idx.count : p.count;
      for (let t = 0; t < n3; t += 3) { tris++; const a = P(idx ? idx.getX(t) : t), b = P(idx ? idx.getX(t + 1) : t + 1), c = P(idx ? idx.getX(t + 2) : t + 2);
        for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1]]) {
          const x = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, y = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, z = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v;
          const e = x + o.e, n = o.n - z, h = y; if (S.some(s => inside(s, e, n) && h > s.h0 && h < s.h1)) continue;
          const f = floorAt(e, n, h); if (f < -50) continue; const rel = h - f; if (rel < 0.05 || rel > 1.95) continue;
          if (S.some(s => s.h1 > f + 0.15 && s.h0 < f + 1.8 && dist(s, e, n) < R)) continue;      // 壁ぎわ：体が届かない
          const key = k + ' ' + Math.round(e) + ',' + Math.round(n) + ',' + (Math.round(f * 10) / 10); const r = hits.get(key) || { k, e: Math.round(e * 10) / 10, n: Math.round(n * 10) / 10, f: Math.round(f * 100) / 100, top: 0, cnt: 0 }; r.cnt++; r.top = Math.max(r.top, Math.round(rel * 100) / 100); hits.set(key, r); } } });
    return { tris, hits: [...hits.values()].sort((a, b) => b.cnt - a.cnt) };
  });
  require('fs').writeFileSync(out, JSON.stringify(res, null, 1));
  console.log('三角形', res.tris, '／はみ出し', res.hits.length, 'か所');
  for (const h of res.hits.slice(0, 80)) console.log(`${h.k.padEnd(8)} E${h.e} N${h.n} 床${h.f} 高さ〜${h.top} (${h.cnt})`);
  await close();
})();
