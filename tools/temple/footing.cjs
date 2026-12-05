// 暁鐘の寺：高い足場の「ゆとり」を数える（ブラウザ不要。temple-world.js の箱だけで測る）。2026-12-05
//   node tools/temple/footing.cjs            … いまの地図
//   TEMPLE_TV=lean node tools/temple/footing.cjs   … ?tv= の版（temple-world.js が TEMPLE_TV を読む）
//   node tools/temple/footing.cjs --faces    … 歩いてつながる面を大きい順に全部出す
// 測り方（0.25 m の格子。高さ 3 m 以上で、上に立てる箱＝slab/beam の天面だけ）
//   幅      ：その点を通る東西・南北・斜め 2 本の「段差 0.42 m 以内で歩き続けられる長さ」のうち、いちばん短いもの
//   面      ：段差 0.42 m 以内で歩いてつながる範囲（＝跳ばずに行ける範囲）
//   跳び移り：面と面のすき間 0.5〜7 m（行き先が 1.2 m 高い〜5 m 低いまで。間に 1.3 m 以上高い壁があれば数えない）
// 旧市街の基準（同じ測り方を実ゲームの箱で 12/05 に測った値）：幅 3 m 以上 27%／100 ㎡ 以上の面 2 個・高所の 32%／跳び移り 51 組 ÷ 1000 ㎡
const path = require('node:path');
const BASE = { wide: 27, wide6: 1, bigShare: 32, bigCount: 2, pairsPer1000: 51 };
// 目標（docs/TEMPLE_FOOTING_PLAN_2026-12-05.md）：STEP 1 のあと 跳び移り 40 以上・大きい面 58% 以下／STEP 2 のあと 跳び移り 45 以上・大きい面 52% 以下・幅 6 m 超 18% 以下
const GOAL = { pairsPer1000: 45, bigShare: 52, wide6: 18 };
function measure(solids, bounds, opt = {}) {
  const C = 0.25, HI = opt.hi ?? 3, STEP = 0.42, e0 = bounds.e[0], n0 = bounds.n[0], W = Math.round((bounds.e[1] - e0) / C), H = Math.round((bounds.n[1] - n0) / C);
  const top = new Float32Array(W * H).fill(-99), walk = new Uint8Array(W * H), own = new Int32Array(W * H).fill(-1);
  solids.forEach((s, si) => { if (s.hidden) return; const a0 = Math.max(0, Math.floor((s.e0 - e0) / C + 1e-6)), a1 = Math.min(W, Math.ceil((s.e1 - e0) / C - 1e-6)), b0 = Math.max(0, Math.floor((s.n0 - n0) / C + 1e-6)), b1 = Math.min(H, Math.ceil((s.n1 - n0) / C - 1e-6));
    for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) { const k = j * W + i; if (s.h1 > top[k]) { top[k] = s.h1; walk[k] = s.type === 'mono' ? 0 : 1; own[k] = si; } } });
  const hi = k => walk[k] && top[k] >= HI, ok = (a, b) => hi(a) && hi(b) && Math.abs(top[a] - top[b]) <= STEP;
  const run = (k, di, dj) => { const i = k % W, j = (k - i) / W; let n = 1; for (const s of [1, -1]) { let ci = i, cj = j, ck = k; for (;;) { const ni = ci + s * di, nj = cj + s * dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) break; const nk = nj * W + ni; if (!ok(ck, nk)) break; n++; ci = ni; cj = nj; ck = nk; } } return n; };
  const wid = new Float32Array(W * H), cls = [0, 0, 0, 0, 0]; let all = 0;
  for (let k = 0; k < W * H; k++) { if (!hi(k)) continue; const w = Math.min(run(k, 1, 0) * C, run(k, 0, 1) * C, run(k, 1, 1) * C * 1.414, run(k, 1, -1) * C * 1.414); wid[k] = w; all++; cls[w <= 1.01 ? 0 : w <= 1.6 ? 1 : w <= 3.01 ? 2 : w <= 6.01 ? 3 : 4]++; }
  const comp = new Int32Array(W * H).fill(-1), faces = [];
  for (let k = 0; k < W * H; k++) { if (!wid[k] || comp[k] >= 0) continue; const id = faces.length, q = [k]; comp[k] = id; let n = 0, mi = 1e9, ma = -1, mj = 1e9, mJ = -1, lo = 99, hiH = -99; const names = {};
    while (q.length) { const c = q.pop(); n++; const i = c % W, j = (c - i) / W; mi = Math.min(mi, i); ma = Math.max(ma, i); mj = Math.min(mj, j); mJ = Math.max(mJ, j); lo = Math.min(lo, top[c]); hiH = Math.max(hiH, top[c]);
      const p = (solids[own[c]].part || solids[own[c]].kind || '').replace(/の(軒|瓦の段|踏み面|棟|笠)$/, '').replace(/（.*$/, ''); names[p] = (names[p] || 0) + 1;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const nk = nj * W + ni; if (wid[nk] && comp[nk] < 0 && ok(c, nk)) { comp[nk] = id; q.push(nk); } } }
    faces.push({ area: n * C * C, e: [e0 + mi * C, e0 + (ma + 1) * C], n: [n0 + mj * C, n0 + (mJ + 1) * C], h: [lo, hiH], names: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).join('・') }); }
  const dirs = []; for (let a = 0; a < 16; a++) dirs.push([Math.cos(a * Math.PI / 8), Math.sin(a * Math.PI / 8)]);
  const pair = new Map();
  for (let k = 0; k < W * H; k++) { if (!wid[k]) continue; const i = k % W, j = (k - i) / W, A = comp[k]; if (faces[A].area < 2) continue;
    for (const [dx, dz] of dirs) { let left = false; for (let d = 1; d <= 28; d++) { const ni = Math.round(i + dx * d), nj = Math.round(j + dz * d); if (ni < 0 || nj < 0 || ni >= W || nj >= H) break; const nk = nj * W + ni;
        if (comp[nk] === A) { if (left) break; continue; } left = true; if (top[nk] > top[k] + 1.3) break;
        if (wid[nk] && faces[comp[nk]].area >= 2) { const dh = top[nk] - top[k]; if (dh <= 1.2 && dh >= -5) { const key = A < comp[nk] ? A + '-' + comp[nk] : comp[nk] + '-' + A, g = (d - 1) * C; if (!(pair.get(key) <= g)) pair.set(key, g); } break; } } } }
  const gaps = [...pair.values()].filter(g => g >= 0.5), m2 = all * C * C, big = faces.filter(f => f.area >= 100), bigArea = big.reduce((a, f) => a + f.area, 0);
  const pc = v => Math.round(100 * v / all);
  return { m2: Math.round(m2), width: { '〜1.0': pc(cls[0]), '1.0〜1.5': pc(cls[1]), '1.5〜3': pc(cls[2]), '3〜6': pc(cls[3]), '6超': pc(cls[4]) }, wide: pc(cls[3] + cls[4]),
    bigCount: big.length, bigShare: Math.round(100 * bigArea / m2), mid: faces.filter(f => f.area >= 12 && f.area < 100).length, small: faces.filter(f => f.area >= 2 && f.area < 12).length,
    pairs: gaps.length, pairsPer1000: Math.round(gaps.length / m2 * 1000), gaps: { '〜2': gaps.filter(g => g < 2).length, '2〜3.5': gaps.filter(g => g >= 2 && g < 3.5).length, '3.5〜4.75': gaps.filter(g => g >= 3.5 && g < 4.75).length, '4.75〜7': gaps.filter(g => g >= 4.75).length },
    faces: faces.sort((a, b) => b.area - a.area) };
}
function report(r, label) {
  const mark = (v, base, less) => (less ? v <= base : v >= base) ? '○' : '×';
  console.log(`\n■ ${label}　高い足場（3 m 以上）${r.m2} ㎡`);
  console.log(`  幅の内訳　　　　：${Object.entries(r.width).map(([k, v]) => `${k} m ${v}%`).join(' ／ ')}`);
  console.log(`  幅 3 m 以上　　　：${r.wide}%（うち 6 m 超 ${r.width['6超']}%）　（旧市街 ${BASE.wide}%・${BASE.wide6}%。目標：6 m 超 ${GOAL.wide6}% 以下）${mark(r.width['6超'], GOAL.wide6, true)}`);
  console.log(`  100 ㎡ 以上の面　：${r.bigCount} 個・高所の ${r.bigShare}%　（旧市街 ${BASE.bigCount} 個・${BASE.bigShare}%。目標 ${GOAL.bigShare}% 以下）${mark(r.bigShare, GOAL.bigShare, true)}`);
  console.log(`  中くらいの面　　：12〜100 ㎡ ${r.mid} 個／2〜12 ㎡ ${r.small} 個`);
  console.log(`  跳び移り　　　　：${r.pairs} 組＝${r.pairsPer1000} 組 ÷ 1000 ㎡　（旧市街 ${BASE.pairsPer1000}。目標 ${GOAL.pairsPer1000} 以上）${mark(r.pairsPer1000, GOAL.pairsPer1000, false)}　すき間 ${Object.entries(r.gaps).map(([k, v]) => `${k} m ${v}`).join(' ／ ')}`);
}
module.exports = { measure, report, BASE, GOAL };
if (require.main === module) {
  const T = require(path.resolve(__dirname, '../../temple-world.js')), M = T.MAP, r = measure(M.solids, M.bounds);
  report(r, `暁鐘の寺 ${M.version}${process.env.TEMPLE_TV ? '（tv=' + process.env.TEMPLE_TV + '）' : ''}`);
  const list = process.argv.includes('--faces') ? r.faces.filter(f => f.area >= 2) : r.faces.filter(f => f.area >= 60);
  console.log(`\n  歩いてつながる面（${process.argv.includes('--faces') ? '2 ㎡ 以上ぜんぶ' : '60 ㎡ 以上'}）`);
  for (const f of list) console.log(`  ${String(Math.round(f.area)).padStart(4)} ㎡  東経 ${f.e[0].toFixed(1)}〜${f.e[1].toFixed(1)}  北緯 ${f.n[0].toFixed(1)}〜${f.n[1].toFixed(1)}  高さ ${f.h[0].toFixed(1)}〜${f.h[1].toFixed(1)}  ${f.names}`);
}
