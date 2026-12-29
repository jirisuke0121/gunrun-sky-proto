// 走るだけで出られる道が何本あるかを、町の床ぜんぶで数える（2026-12-29、docs/OPEN_WAYS_2026-12-29.md）。行き止まり・前後しか無い一本道・道の穴を見つける。
//   node tools/stuck/ways.cjs [出力の幅の名前]     ROOT=<前の版>・QUERY='&ways=0'・PAGE=temple.html・PORT=…・OUT=data.json（点ごとの数を書き出す）・IMG=1（PNG の代わりに PPM の地図）
//   出口＝走るだけ（段 0.42 m まで上がる・1.35 m まで自動で乗り越える・3 m まで降りる・走るだけの跳び）で、14 m 先へ行ける別々の道。追手の群れ（幅 3 m）が 1 つ立つと、その道は塞がれる。
//     1 本以下＝行き止まり（入って来た所しか無い）・2 本＝前後だけ（両側から来られると詰む）・3 本以上＝横へ逃げられる。フック・よじ登り・押して跳ぶ技は出口に数えない。
//   corner.cjs は「12 向きのどれかで逃げられれば合格」なので、穴の前や細い一本道が合格になる。足場を足す・外すときは、こちらも前と比べる。
const path = require('node:path'), fs = require('node:fs');
const G = .5, R = .3, STEP = .45, VAULT = 1.36, DROP = 3.02, H = 1.7, CELL = 3, FAR = 14, NEAR = 2.3;

// 床の点（0.5 m おき）と、走るだけで行ける辺
function graph(boxes, area) {
  const hash = new Map(), key = (a, c) => a * 4096 + c, put = (a, c, b) => { const k = key(a, c); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(b); };
  for (const b of boxes) for (let a = Math.floor((b[0] - 1) / 2); a <= Math.floor((b[3] + 1) / 2); a++) for (let c = Math.floor((b[2] - 1) / 2); c <= Math.floor((b[5] + 1) / 2); c++) put(a, c, b);
  const near = (x, z) => hash.get(key(Math.floor(x / 2), Math.floor(z / 2))) || [], N = [], at = new Map(), cell = (i, j) => at.get(i * 8192 + j) || [];
  for (let i = Math.floor(area[0] / G); i <= Math.floor(area[1] / G); i++) for (let j = Math.floor(area[2] / G); j <= Math.floor(area[3] / G); j++) {
    const x = i * G + .25, z = j * G + .25, L = near(x, z), ov = L.filter(b => b[0] < x + R && b[3] > x - R && b[2] < z + R && b[5] > z - R), ys = [...new Set(ov.filter(b => b[0] <= x + .12 && b[3] >= x - .12 && b[2] <= z + .12 && b[5] >= z - .12 && b[4] - b[1] > .03 && b[4] > -4.2 && b[4] < 20).map(b => Math.round(b[4] * 100) / 100))].sort((a, b) => a - b), out = [];
    for (const y of ys) { if (ov.some(b => b[1] < y + H && b[4] > y + STEP)) continue; if (out.length && y - out.at(-1) < .2) out[out.length - 1] = y; else out.push(y); }
    if (out.length) at.set(i * 8192 + j, out.map(y => { N.push([x, y, z, i, j]); return N.length - 1; })); }
  const free = (x, y, z, r = .28, h = H) => !near(x, z).some(b => b[0] < x + r && b[3] > x - r && b[2] < z + r && b[5] > z - r && b[1] < y + h && b[4] > y + .02), run = N.map(() => []);
  N.forEach(([x, y, z, i, j], n) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue;
    for (const m of cell(i + di, j + dj)) { const yy = N[m][1], d = yy - y, hi = Math.max(y, yy);
      if (di && dj && !(free(x + di * G, hi + STEP, z, .28, H - STEP) || free(x, hi + STEP, z + dj * G, .28, H - STEP))) continue;   // 斜めは、両脇のどちらかが通れるとき
      if (Math.abs(d) <= STEP || (d < 0 && -d <= DROP && free(x + di * G, y + .05, z + dj * G)) || (d > STEP && d <= VAULT && free(x, yy + .05, z))) run[n].push(m); }
    for (const q of [2, 3]) for (const m of cell(i + di * q, j + dj * q)) { const yy = N[m][1], d = yy - y, hi = Math.max(y, yy);   // 物の角は体の幅のぶん点が抜ける：2〜3 升先の低い物へ乗る・低い所へ降りる も数える
      if (!((d > STEP && d <= VAULT) || (d < -STEP && d >= -DROP))) continue; let ok = true;
      for (let a = 0; a < q && ok; a++) { if (a && cell(i + di * a, j + dj * a).some(k => Math.abs(N[k][1] - y) <= STEP)) ok = false; else if (!free(x + di * G * a, hi + .05, z + dj * G * a)) ok = false; }
      if (ok) run[n].push(m); } } });
  return { N, run, cell, free };
}

// 点ごとの出口の数（3 で打ち切り）：3 m 升のかたまりを 1 つずつしか通れないとして、14 m 先まで何本の道が取れるか（最大流。升の置き方 4 通りの、いちばん少ない数）
function exits({ N, run }, lo = -4.2, hi = 6.6) {
  const reps = new Map();
  N.forEach(([x, y, z], i) => { if (y < lo || y > hi) return; const a = Math.floor(x / 1.5), c = Math.floor(z / 1.5), k = `${a},${c},${Math.round(y / 1.2)}`, d = Math.hypot(x - (a + .5) * 1.5, z - (c + .5) * 1.5); if (!reps.has(k) || d < reps.get(k)[0]) reps.set(k, [d, i]); });
  const P = [...reps.values()].map(q => q[1]), best = new Map(P.map(i => [i, 9])), groups = [];
  for (const [ox, oz] of [[0, 0], [1.5, 0], [0, 1.5], [1.5, 1.5]]) { const box = i => Math.floor((N[i][0] + ox) / CELL) * 4096 + Math.floor((N[i][2] + oz) / CELL), gid = new Int32Array(N.length).fill(-1); let n = 0;
    for (let s = 0; s < N.length; s++) { if (gid[s] >= 0) continue; const b = box(s), st = [s]; gid[s] = n; while (st.length) { const u = st.pop(); for (const v of run[u]) if (gid[v] < 0 && box(v) === b && Math.abs(N[v][1] - N[u][1]) <= .45) { gid[v] = n; st.push(v); } } n++; }
    const out = Array.from({ length: n }, () => new Set()); for (let u = 0; u < N.length; u++) for (const v of run[u]) if (gid[u] !== gid[v]) out[gid[u]].add(gid[v]); groups.push({ gid, out }); }
  const dist = new Float64Array(N.length).fill(Infinity);
  for (const p of P) {
    // 走った長さが 14 m を越えた所までの点
    const seen = [p], heap = [[0, p]], far = new Set(); dist[p] = 0;
    const push = q => { let i = heap.push(q) - 1; while (i) { const f = (i - 1) >> 1; if (heap[f][0] <= heap[i][0]) break; [heap[f], heap[i]] = [heap[i], heap[f]]; i = f; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    while (heap.length) { const [d, u] = pop(); if (d > dist[u]) continue; if (d >= FAR) { far.add(u); continue; } for (const v of run[u]) { const nd = d + Math.hypot(N[v][0] - N[u][0], N[v][2] - N[u][2]); if (nd < dist[v]) { if (dist[v] === Infinity) seen.push(v); dist[v] = nd; push([nd, v]); } } }
    if (!far.size) best.set(p, 0);
    else for (const { gid, out } of groups) { const loc = new Set(seen.map(u => gid[u])), src = new Set(seen.filter(u => dist[u] <= NEAR).map(u => gid[u])), tgt = new Set([...far].map(u => gid[u]).filter(v => !src.has(v))), nxt = new Map(), prv = new Map(); let flow = 0;
      while (flow < 3) { const par = new Map(), q = []; let end = null; for (const s of src) { q.push(s * 2 + 1); par.set(s * 2 + 1, -1); }   // 点を「入る側（0）・出る側（1）」に分けた幅優先
        for (let h = 0; h < q.length; h++) { const st = q[h], v = st >> 1, side = st & 1, add = (k, f) => { if (!par.has(k)) { par.set(k, f); q.push(k); } }; if (tgt.has(v) && (side || !prv.has(v))) { end = st; break; }
          if (side) { for (const w of out[v]) { if (!loc.has(w) || src.has(w) || nxt.get(v) === w || (src.has(v) && prv.get(w) === v)) continue; add(w * 2, st); } if (!src.has(v) && prv.has(v)) add(v * 2, st); }
          else if (!prv.has(v)) add(v * 2 + 1, st); else { const u = prv.get(v); if (!src.has(u)) add(u * 2 + 1, st); } }
        if (end === null) break; const way = []; for (let c = end; c !== -1; c = par.get(c)) way.push(c); way.reverse(); const more = [], less = [];
        for (let k = 1; k < way.length; k++) { const a = way[k - 1], b = way[k]; if (a >> 1 === b >> 1) continue; if (a & 1 && !(b & 1)) more.push([a >> 1, b >> 1]); else less.push([b >> 1, a >> 1]); }
        for (const [u, v] of less) { if (nxt.get(u) === v) nxt.delete(u); if (prv.get(v) === u) prv.delete(v); } for (const [u, v] of more) { if (!src.has(u)) nxt.set(u, v); prv.set(v, u); } flow++; }
      best.set(p, Math.min(best.get(p), flow)); }
    for (const u of seen) dist[u] = Infinity;
  }
  return best;
}

// 横の出口（3 本以上）まで走って何 m か
function reach({ N, run }, best, top) {
  const back = N.map(() => []); run.forEach((L, u) => { for (const v of L) back[v].push(u); }); const d = new Float64Array(N.length).fill(Infinity); let line = [...best].filter(([i, v]) => v >= 3 && N[i][1] <= top).map(([i]) => i); for (const i of line) d[i] = 0;
  while (line.length) { const next = new Set(); for (const u of line) for (const v of back[u]) { const nd = d[u] + Math.hypot(N[v][0] - N[u][0], N[v][2] - N[u][2]); if (nd < d[v] - 1e-6) { d[v] = nd; next.add(v); } } line = [...next]; } return d;
}

function clumps(P, gap = 2.3) { const seen = new Set(), out = []; P.forEach((_, s) => { if (seen.has(s)) return; const st = [s], m = []; seen.add(s); while (st.length) { const u = st.pop(); m.push(P[u]); P.forEach((q, v) => { if (!seen.has(v) && Math.abs(q[0] - P[u][0]) <= gap && Math.abs(q[2] - P[u][2]) <= gap && Math.abs(q[1] - P[u][1]) < 1.6) { seen.add(v); st.push(v); } }); } const X = m.map(q => q[0]), Z = m.map(q => q[2]); out.push({ n: m.length, x: [Math.min(...X), Math.max(...X)], z: [Math.min(...Z), Math.max(...Z)], y: m.reduce((s, q) => s + q[1], 0) / m.length }); }); return out.sort((a, b) => b.n - a.n); }

// ゲームから当たりの箱と、走るだけの跳び（gap-auto.js と同じ決まり。追手が来られない跳びは、走るだけでは出ない）を読む
const read = page => page.evaluate(async () => { const s = __skyInternals, boxes = s.jn.filter(b => !b.off && b.solid !== false && b.type !== 'door' && b.maxX - b.minX < 200).map(b => [b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ]);
  const nodes = __game.NAV.nodes, X = nodes.map(n => n.x), Z = nodes.map(n => n.z); return { boxes, area: [Math.min(...X) - 2, Math.max(...X) + 2, Math.min(...Z) - 2, Math.max(...Z) + 2] }; });
const leaps = (page, pts) => page.evaluate(async pts => { const A = window.skyGapAuto; if (!A) return []; const { planRun, GAP_RUN } = await import(new URL('gap-trick.js?ways', location.href).href), U = __skyInternals.U, L = { run: U.sprintSpeed || 6, jumpVel: U.jumpVel || 7.2, body: __game.P.r }, out = [];
  for (const [n, x, y, z, dx, dz] of pts) { const p = planRun(A.world, { x, y, z }, { x: dx, z: dz }, L.run, L, GAP_RUN, q => A.block(q) === 'landing' ? null : A.block(q)); if (p && !p.why && Number.isFinite(p.x)) out.push([n, p.x, p.y, p.z]); } return out; }, pts);

async function measure(page) {
  const { boxes, area } = await read(page), g = graph(boxes, area), { N, run, cell } = g, pts = [];
  // 縁の点だけ、8 向きに跳べるかを見る
  N.forEach(([x, y, z, i, j], n) => { if (y > 2.2) return; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if ((!di && !dj) || cell(i + di, j + dj).some(m => Math.abs(N[m][1] - y) <= STEP)) continue; const h = Math.hypot(di, dj); pts.push([n, x, y, z, di / h, dj / h]); } });
  let jumps = 0; for (let k = 0; k < pts.length; k += 4000) for (const [n, x, y, z] of await leaps(page, pts.slice(k, k + 4000))) { let m = -1, d0 = .9; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const q of cell(Math.floor(x / G) + di, Math.floor(z / G) + dj)) { const d = Math.hypot(N[q][0] - x, N[q][2] - z); if (Math.abs(N[q][1] - y) < .5 && d < d0) { d0 = d; m = q; } } if (m >= 0 && m !== n && !run[n].includes(m)) { run[n].push(m); jumps++; } }
  const best = exits(g), row = (lo, hi) => { const L = [...best].filter(([i]) => N[i][1] >= lo && N[i][1] <= hi), c = [0, 0, 0, 0]; for (const [, v] of L) c[Math.min(3, Math.max(1, v))]++; return { n: L.length, dead: c[1], two: c[2], open: c[3] }; };
  const low = [...best].filter(([i]) => N[i][1] <= 2.2), d = reach(g, best, 2.2), dead = clumps(low.filter(([, v]) => v <= 1).map(([i]) => N[i])), two = clumps(low.filter(([, v]) => v === 2).map(([i]) => N[i])), side = low.map(([i]) => [Math.min(99, d[i]), N[i]]).sort((a, b) => b[0] - a[0]);
  return { ground: row(-4.2, 2.2), mid: row(2.2, 6.6), dead, two, side, jumps, points: low.map(([i, v]) => [N[i][0], N[i][1], N[i][2], v, Math.round(Math.min(99, d[i]) * 10) / 10]) };
}
module.exports = { graph, exits, measure };

if (require.main === module) (async () => { const E = process.env, root = path.resolve(E.ROOT || path.join(__dirname, '../..')), { page, close, errors } = await require(path.join(root, 'tools/temple/harness.cjs')).open({ page: E.PAGE || 'index.html', port: +(E.PORT || 8877), difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' + (E.QUERY || '') });
  try { const t0 = Date.now(), r = await measure(page), pc = (a, b) => `${a}（${(a / Math.max(1, b) * 100).toFixed(1)}%）`, box = q => `x ${q.x.map(v => v.toFixed(0)).join('〜')}・z ${q.z.map(v => v.toFixed(0)).join('〜')}・高さ ${q.y.toFixed(1)}（${q.n} 点）`;
    for (const [name, q] of [['地上と下段', r.ground], ['中段', r.mid]]) console.log(`${name}：点 ${q.n}・行き止まり ${pc(q.dead, q.n)}・前後だけ ${pc(q.two, q.n)}・3 本以上 ${pc(q.open, q.n)}`);
    const far = m => r.side.filter(q => q[0] > m).length; console.log(`横の出口まで：4 m より遠い ${far(4)}・8 m より遠い ${far(8)}・12 m より遠い ${far(12)}・いちばん遠い ${r.side[0][0].toFixed(1)} m（${r.side[0][1].slice(0, 3).map(v => v.toFixed(1)).join(', ')}）　走るだけの跳び ${r.jumps}　${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
    console.log(`行き止まりのかたまり ${r.dead.length}`); for (const q of r.dead) console.log('  ' + box(q)); console.log(`前後だけのかたまり ${r.two.length}`); for (const q of r.two.slice(0, 14)) console.log('  ' + box(q));
    if (E.OUT) fs.writeFileSync(E.OUT, JSON.stringify(r.points)); const err = errors.filter(e => !/404|Failed to load/.test(e)); if (err.length) console.log('エラー', err.slice(0, 3)); }
  finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
