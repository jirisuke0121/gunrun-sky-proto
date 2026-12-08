// 追手が 1 方向から来たとき、逃げ切れない所（袋小路・一方通行の行き止まり）を洗い出す（12/08）。
//   node tools/dead-end-scan.cjs '' 経路.json   ← 先に経路の網を書き出す（人の動き・仕掛け・追手だけの動きを含む）
//   node tools/dead-end-chase.cjs 経路.json [出力.json] [equal|easy|normal|hard]   equal（既定）＝追手を人と同じ速さに
// 立ち位置（床ごとに 2 m 升 1 点）ごとに、8 方向それぞれから追手 1 群を 7.5 m（6〜9 m）先（2 m 下〜6 m 上）に置き、
//   人が「途中のどの点でも追手より 0.3 秒以上先に着き」、「12 m 以上離れた点に追手より 1 秒以上先に着ける」かを、8 秒以内で探す。
//   着けない方向がある＝その方向から来られたら詰む。人がふつう逃げられる（四方を囲まれた場合は数えない＝docs/escape-graph と違う）。
// 時間：人は走り 6 m/s・よじ登り（2 m 超は壁を蹴って +0.5 s、3.25 m まで）・跳び移り・跳び降り・はしご・取っ手・仕掛け。
//   追手は難易度の最高速 × 0.97（体ごとのばらつきの平均）。跳び移り・よじ登り・はしごは escape-graph.cjs と同じ式。
const fs = require('fs');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = process.argv[3] || '/tmp/dead-end-chase.json', DIFF = process.argv[4] || 'equal';
// equal：追手を人と同じ速さ（6 m/s）にする＝平らな所で追い付かれる分を除き、地形の形だけで詰む所を見る（既定）
const ZMAX = { equal: 6 / .97, easy: 5.4, normal: 6.8, hard: 8 }[DIFF], LEAP = { equal: { slow: 1.25, fail: .12 }, easy: { slow: 1.35, fail: .2 }, normal: { slow: 1.25, fail: .12 }, hard: { slow: 1, fail: 0 } }[DIFF];
const S = { ring: 7.5, ringMin: 6, ringMax: 9, window: 8, margin: 1, pathMargin: .3, away: 12, cell: 2 };
const { nodes, edges, speeds: U, floor, gadget } = src, n = nodes.length;
const hS = U.sprint, zS = ZMAX * (U.sprint / 6) * .97;
const hCost = (k, climb, len, fall, dy) => {
  if (k === 5) return Math.abs(dy) / U.ladder + .8;
  if (k === 1) return dy > 3.25 + .01 ? Infinity : .3 + .11 * dy + (dy > 2 ? .5 : 0) + len / hS;
  if (k === 3) return len / 2.6;
  if (k === 6) return len > 2 * U.jumpVel / U.gravity * hS * 1.15 ? Infinity : Math.max(len / hS, 2 * U.jumpVel / U.gravity) + .15;
  if (k === 7) return Math.max(len / hS, Math.sqrt(2 * Math.max(0, fall) / U.gravity)) + .2;
  return len / hS; };
const zCost = (k, climb, len, fall, dy) => {
  if (k === 6) return len <= 4.3 && Math.abs(dy) <= 1.2 || fall ? (.18 + .3 + len / 12) * LEAP.slow + LEAP.fail * 10 : Infinity;
  if (k === 7) return fall <= 64 ? .3 + Math.sqrt(2 * Math.max(0, fall) / U.gravity) : Infinity;
  if (k === 5) return Math.abs(dy) / U.ladder + .8;
  if (k === 1) return dy > 3.6 + .01 ? Infinity : (.45 + .38 * dy) * (dy > 1.4 ? 1.8 : 1) + Math.max(0, len - 1.6) / zS;
  if (k === 3) return len / (zS * .35);
  return len / zS; };
const hAdj = Array.from({ length: n }, () => []), zAdj = Array.from({ length: n }, () => []);
for (const [a, b, k, climb, hang, gap, len0, fall] of edges) {
  const dy = nodes[b][1] - nodes[a][1], len = len0 || Math.hypot(nodes[b][0] - nodes[a][0], nodes[b][2] - nodes[a][2]);
  const h = Math.max(.05, hCost(k, climb, len, fall, Math.max(dy, k === 1 ? 0 : dy))), z = Math.max(.05, zCost(k, climb, len, fall, Math.max(dy, k === 1 ? 0 : dy)));
  if (Number.isFinite(h)) hAdj[a].push([b, h, k]); if (Number.isFinite(z)) zAdj[a].push([b, z, k]); }
const GT = { zip: 12, pad: 1.6, rope: 2.2, dive: 1.4, barrel: 1.6, bar: 2.5, tunnel: 3, hook: 1.4 };
for (const [a, b, kind] of gadget) { const d = Math.hypot(nodes[b][0] - nodes[a][0], nodes[b][2] - nodes[a][2]); hAdj[a].push([b, kind === 'zip' ? d / 12 + .6 : kind === 'jump' ? d / hS + .35 : kind === 'slide' ? d / hS + .2 : GT[kind] || 2, 'g:' + kind]); }
class Heap { constructor() { this.k = []; this.v = []; } get size() { return this.k.length; }
  push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const k = this.k, v = this.v, top = [k[0], v[0]], lk = k.pop(), lv = v.pop(); if (k.length) { let i = 0; const m = k.length; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } return top; } }
const dij = (adj, s, limit, ok) => { const dist = new Float64Array(n).fill(Infinity), h = new Heap(); dist[s] = 0; h.push(0, s);
  while (h.size) { const [d, u] = h.pop(); if (d > dist[u] || d > limit) continue; for (const [v, w] of adj[u]) { const nd = d + w; if (nd < dist[v] && (!ok || ok(v, nd))) { dist[v] = nd; h.push(nd, v); } } } return dist; };
const zCache = new Map(), zFrom = s => { if (!zCache.has(s)) zCache.set(s, dij(zAdj, s, S.window + 4)); return zCache.get(s); };
// 立ち位置：床ごとに 2 m 升 1 点（升の中心に近い点）
const pick = new Map(); nodes.forEach((p, i) => { const k = floor[i] + ':' + Math.floor(p[0] / S.cell) + ':' + Math.floor(p[2] / S.cell);
  const cx = (Math.floor(p[0] / S.cell) + .5) * S.cell, cz = (Math.floor(p[2] / S.cell) + .5) * S.cell, d = Math.hypot(p[0] - cx, p[2] - cz); if (!pick.has(k) || pick.get(k).d > d) pick.set(k, { i, d }); });
const spots = [...pick.values()].map(v => v.i);
// 追手を置ける点：立ち位置から追手が 4 秒以内に来られる、2 m 下〜6 m 上の点（上から跳び降りて来る追手も入れる）
const res = [];
let t0 = Date.now();
for (const [si, s] of spots.entries()) {
  const P = nodes[s], dirs = [];
  // 追手の候補を方向ごとに：追手→立ち位置 の時間が要るので、立ち位置から「逆向き」に追手の網を引く代わりに、候補ごとに追手の網を引く（キャッシュ）
  const cand = Array.from({ length: 8 }, () => null);
  for (let i = 0; i < n; i++) { const q = nodes[i], dx = q[0] - P[0], dz = q[2] - P[2], d = Math.hypot(dx, dz);
    if (d < S.ringMin || d > S.ringMax || q[1] - P[1] < -2 || q[1] - P[1] > 6) continue;
    const a = Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) & 7, sc = Math.abs(d - S.ring); if (!cand[a] || cand[a].sc > sc) cand[a] = { i, sc }; }
  for (let a = 0; a < 8; a++) { if (!cand[a]) { dirs.push(null); continue; }
    const z = zFrom(cand[a].i); if (!(z[s] < 4)) { dirs.push(null); continue; }
    const h = dij(hAdj, s, S.window, (v, t) => t + S.pathMargin < z[v]);
    let ok = false; for (let v = 0; v < n && !ok; v++) if (h[v] < S.window && z[v] - h[v] >= S.margin && Math.hypot(nodes[v][0] - P[0], nodes[v][2] - P[2]) >= S.away) ok = true;
    dirs.push(ok ? 1 : 0); }
  const valid = dirs.filter(d => d != null).length, trapped = dirs.filter(d => d === 0).length;
  res.push({ s, p: P, valid, trapped, dirs });
  if (si % 300 === 0) console.error(`${si}/${spots.length} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
// まとめ：1 方向でも詰む立ち位置を、同じ床で 2.9 m 以内どうしつなぐ
const bad = res.filter(r => r.trapped > 0), seen = new Set(), groups = [];
for (const r of bad) { if (seen.has(r.s)) continue; const g = [], q = [r]; seen.add(r.s);
  while (q.length) { const u = q.pop(); g.push(u); for (const v of bad) if (!seen.has(v.s) && floor[v.s] === floor[u.s] && Math.hypot(v.p[0] - u.p[0], v.p[2] - u.p[2]) < 2.9) { seen.add(v.s); q.push(v); } }
  groups.push(g); }
// 方向 a は atan2(dx, dz) の 45° 刻み：a=0 は +z（南）。名前は z が北へ負なので反転
const dirName = a => ['南', '南東', '東', '北東', '北', '北西', '西', '南西'][a];
const rows = groups.map(g => { const xs = g.map(r => r.p[0]), zs = g.map(r => r.p[2]), ys = g.map(r => r.p[1]);
  const cnt = Array(8).fill(0); for (const r of g) r.dirs.forEach((d, a) => { if (d === 0) cnt[a]++; });
  return { spots: g.length, area: g.length * S.cell * S.cell, center: [+(xs.reduce((a, b) => a + b) / g.length).toFixed(1), +(ys.reduce((a, b) => a + b) / g.length).toFixed(1), +(zs.reduce((a, b) => a + b) / g.length).toFixed(1)],
    box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], y: [Math.min(...ys), Math.max(...ys)],
    worst: Math.max(...g.map(r => r.trapped)), mean: +(g.reduce((s, r) => s + r.trapped / Math.max(1, r.valid), 0) / g.length).toFixed(2),
    from: cnt.map((c, a) => c ? `${dirName(a)}${c}` : '').filter(Boolean).join(' '), pts: g.map(r => [r.p, r.trapped, r.valid]) }; })
  .sort((a, b) => b.spots * b.mean - a.spots * a.mean);
fs.writeFileSync(out, JSON.stringify({ DIFF, S, spots: res.length, bad: bad.length, rows }));
console.log(`${DIFF}：立ち位置 ${res.length}・1 方向でも詰む ${bad.length}（${(bad.length / res.length * 100).toFixed(1)}%）・かたまり ${rows.length}`);
for (const [k, r] of rows.slice(0, 40).entries()) console.log(`#${k + 1} ${r.area}㎡ 中心 (${r.center}) 範囲 x ${r.box[0]}〜${r.box[2]} z ${r.box[1]}〜${r.box[3]} 高さ ${r.y[0]}〜${r.y[1]}・詰む方向の割合 平均 ${r.mean} 最多 ${r.worst}/8・来ると詰む方向 ${r.from}`);
