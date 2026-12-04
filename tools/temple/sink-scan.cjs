// 暁鐘の寺：足が見た目の面に埋まる（食い込む）所の洗い出し。
//   歩ける当たりの上面（人・追手の足が乗る高さ）と、その真上・真下に描かれている面の高さを 0.25 m おきに比べる。
//   見た目の面が当たりより SINK 以上高い点（体の高さ 1.8 m まで）= 立つと足や体が瓦・岩に埋まって見える点。人の中心が来られない、壁から 0.3 m 以内の点は数えない（人の半径は約 0.32 m）。
//   node tools/temple/sink-scan.cjs [--sink=0.06] [--limit=0.12] [--query=&tv=...] [--json=出力.json]
// 結果：かたまり（部品ごと）の最大の埋まり・点の数。終了コードは、埋まりが LIMIT（既定 0.12 m）を超える点があれば 1。
const { open } = require('./harness.cjs');
const arg = k => { const a = process.argv.find(s => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
const SINK = +(arg('sink') || 0.06), LIMIT = +(arg('limit') || 0.12), query = arg('query') || '';
(async () => {
  const MONO = process.argv.includes('--mono'); const { page, errors, close } = await open({ difficulty: 'normal', query });
  const out = await page.evaluate(({ SINK, RAD, MONO }) => {
    const g = __game, s = __skyInternals, T = window.SKY_TEMPLE, MAP = T.MAP;
    for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
    const skip = new Set(); const pr = g.P && (g.P.m?.root || g.P.mesh || g.P.root); if (pr) pr.traverse?.(o => skip.add(o));
    // 見えている面の三角形を世界座標で集め、1 m の格子に振り分ける（上向き・下向きの面だけ）
    const cells = new Map(), key = (i, j) => i * 100003 + j; let tris = 0;
    const put = (a, b, c, tag) => { const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2]; const ny = uz * vx - ux * vz;
      const l = Math.hypot((b[1] - a[1]) * vz - (b[2] - a[2]) * (c[1] - a[1]), ny, (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * vx) || 1; if (Math.abs(ny / l) < 0.2) return; tris++;
      const t = [a, b, c, tag]; for (let i = Math.floor(Math.min(a[0], b[0], c[0])); i <= Math.floor(Math.max(a[0], b[0], c[0])); i++) for (let j = Math.floor(Math.min(a[2], b[2], c[2])); j <= Math.floor(Math.max(a[2], b[2], c[2])); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); } };
    const mul = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    const mm = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = v; } return o; };
    const visible = o => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
    s.ue.updateMatrixWorld(true);
    s.ue.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || skip.has(o) || !visible(o) || !o.geometry?.attributes?.position) return; const mat = o.material; if (!mat || mat.visible === false || (mat.transparent && mat.opacity < 0.5) || mat.depthWrite === false) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count; if (n > 3e5) return;
      const mats = o.isInstancedMesh ? Array.from({ length: o.count }, (_, i) => mm(o.matrixWorld.elements, o.instanceMatrix.array.slice(i * 16, i * 16 + 16))) : [o.matrixWorld.elements];
      for (const m of mats) for (let i = 0; i + 2 < n; i += 3) { const v = [0, 1, 2].map(k => { const q = idx ? idx.getX(i + k) : i + k; return mul(m, pos.getX(q), pos.getY(q), pos.getZ(q)); }); put(...v, (o.name || o.parent?.name || '') + ':' + (Array.isArray(mat) ? '' : (mat.name || mat.color?.getHexString?.() || ''))); } });
    // 点 (x, z) の真上から下へ：y の帯 [lo, hi] の中で一番高い面
    const hitY = (x, z, lo, hi) => { let best = null; hitY.tag = null; for (const t of cells.get(key(Math.floor(x), Math.floor(z))) || []) { const [a, b, c, tag] = t;
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
      const w0 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, w1 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue; const y = w0 * a[1] + w1 * b[1] + w2 * c[1]; if (y >= lo && y <= hi && (best == null || y > best)) { best = y; hitY.tag = tag; } } return best; };
    // 当たりの上面：点の上にある箱のうち、足が乗る面（上に別の箱がかぶさっていない一番上）
    const S = MAP.solids, inside = (b, e, n) => e > b.e0 + 1e-6 && e < b.e1 - 1e-6 && n > b.n0 + 1e-6 && n < b.n1 - 1e-6;
    const rows = [], seen = new Set();
    for (const b of S) { if (b.h1 < 0.3 || (b.type === 'mono' && !b.gable && !b.ring && !MONO)) continue; // mono（壁・柱の箱）は既定で飛ばす。鐘楼の屋根（mono・歩ける）の見落としで MONO=1 を足した
      for (let e = Math.ceil(b.e0 * 4) / 4 + 0.125; e < b.e1; e += 0.25) for (let n = Math.ceil(b.n0 * 4) / 4 + 0.125; n < b.n1; n += 0.25) {
        const k = e.toFixed(3) + ',' + n.toFixed(3) + ',' + b.h1.toFixed(2); if (seen.has(k)) continue; seen.add(k);
        let top = b.h1; for (const o of S) if (o !== b && inside(o, e, n) && o.h0 < top + 1.8 && o.h1 > top) { top = null; break; } // 頭上 1.8 m に別の箱＝そこは立てない（上の箱の面で数える）
        if (top == null) continue;
        if (S.some(o => o.h1 > top + 0.42 && o.h0 < top + 1.7 && e > o.e0 - RAD && e < o.e1 + RAD && n > o.n0 - RAD && n < o.n1 + RAD)) continue; // 人の中心が来られない点（壁から 0.32 m 以内）
        const [x, , z] = T.at(e, n, 0), y = hitY(x, z, top - 0.6, top + 1.8); if (y == null) { rows.push({ id: b.id, part: b.part || '', e, n, top, vis: null, d: null }); continue; }
        const d = y - top; if (d > SINK) rows.push({ id: b.id, part: b.part || '', e, n, top, vis: +y.toFixed(3), d: +d.toFixed(3), tag: hitY.tag }); } }
    return { tris, rows };
  }, { SINK, RAD: 0.3, MONO });
  await close();
  const sink = out.rows.filter(r => r.d != null), group = new Map();
  for (const r of sink) { const k = r.part || r.id.replace(/-\d+$/, ''); const gq = group.get(k) || { part: k, n: 0, max: 0, at: null, tag: '' }; gq.n++; if (r.d > gq.max) { gq.max = r.d; gq.at = [r.e, r.n, r.top]; gq.tag = r.tag; } group.set(k, gq); }
  const list = [...group.values()].sort((a, b) => b.max - a.max);
  console.log(`三角形 ${out.tris} 枚／埋まり ${SINK} m 超の点 ${sink.length}（${LIMIT} m 超 ${sink.filter(r => r.d > LIMIT).length}）`);
  for (const g of list) console.log(`  ${g.max.toFixed(2)} m  ${String(g.n).padStart(4)} 点  ${g.part}  例 [${g.at.map(v => v.toFixed(2)).join(', ')}]  面 ${g.tag}`);
  if (errors.length) console.log('errors:', errors.slice(0, 5));
  if (arg('json')) require('node:fs').writeFileSync(arg('json'), JSON.stringify(sink));
  process.exit(sink.some(r => r.d > LIMIT) ? 1 : 0);
})();
