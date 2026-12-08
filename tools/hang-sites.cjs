// 取っ手（ledge-hang.js）を付けられる壁の候補を、旧市街の道のデータから洗い出す。docs/HANG_SITES_2026-12-08.md
//   node tools/route-map/export.cjs '' tools/route-map/data-default.json   （先に今の地図で書き出す。仕掛けの位置はここから読む）
//   node tools/hang-sites.cjs [クエリ] [出力.json]                          → 一覧（表）と tools/hang-sites.json
//   node tools/hang-sites-map.cjs                                           → 図（browser-evidence/hang-sites.png）
//   MISSING=1（近いのに今の道が遠い高い床の組）・HOUSE=1（その間の空き地）・TRAV_O=2.5 TRAV_SPAN=3.5（横に渡るの幅を広げる）
// 経路の点と動き（1 m 格子）はゲームを開いて読む。今の道のりは、点ごとの人の動き（歩く・3.25 m までよじ登る・降りる・跳ぶ・はしご・取っ手の道）と
// 仕掛け（ジップ・跳ね台・綱・窓破り・樽・鉄棒・筒・フック）で測った最短の道のり（m）。
// 候補の形（本人「全体マップのほんの一部分しか手加えてない」→ 町に広げる。AGENTS.md 2 章の決まりを守る）：
//   上がる（表の印なし）：壁の上と下に足場（経路の点）。下は壁の外 0.25〜4 m（路地の向かいから走って跳んでつかむ）・地面でない。上下の差は 3.25〜7.6 m
//   横（横に渡る）：同じ壁に沿って 4.5〜10 m 離れた 2 つの床の間を、取っ手を跳び移って渡る
//   跳（路地を跳んでつかむ）：4.4〜5.8 m の路地の向かいの壁の、縁の 0.6〜1.9 m 下の取っ手
//   台（台を足す）：壁から 2.6〜9 m の高い床から、壁の足もとに足す ① 台へ跳び、② 取っ手で上がる
// 外す：地面から取っ手に手が届く（3.8 m）・壁走りの壁・はしごの近く（3 m）・取っ手 4 本以上・同じ屋根へ上がる 2 本め（下の床の島から上の島へ直の道がある）・
//   今の道が近い（今の道 − 直の道 < 10 m か、今の道 < 直の道 × 1.8）。鉄棒・フック・綱・樽の近くは表に出ないので、図（tools/hang-sites-map.cjs）で見る。
// 手が届く高さ：足 + 跳び 1.3 + 手 2.0 + つかめる上の幅 0.5 = 下の床 + 3.8 m（ledge-hang.js の CFG）。取っ手から上へは 0.6〜1.9 m。
const fs = require('fs'), path = require('path');
const { open } = require(path.join(__dirname, 'temple/harness.cjs'));
const query = process.argv[2] ?? '', out = process.argv[3] || path.join(__dirname, 'hang-sites.json');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-map/data-default.json'), 'utf8'));
(async () => {
const { page, close } = await open({ page: 'index.html', query, port: 8968, difficulty: 'normal' });
const R = await page.evaluate(() => { const g = __game, r = v => Math.round(v * 100) / 100;
  return { edges: g.NAV.E.filter(e => e.to >= 0).map(e => [e.from, e.to, e.kind, r(e.climb || 0), r(e.len || 0), e.hang ? 1 : 0]),
    nodes: g.NAV.nodes.map(n => [r(n.x), r(n.y), r(n.z)]) }; });
await close();
if (R.nodes.length !== D.nodes.length) throw new Error('data-default.json が古い（先に export.cjs）');
const TRAV_O = +(process.env.TRAV_O || 1.4), TRAV_SPAN = +(process.env.TRAV_SPAN || 4.5), GAP = 4.0, HUMAN_CLIMB = 3.25, REACH = 3.8, HOP = 1.9, MIN_HOP = .6, MAX_RISE = REACH + 2 * HOP;
const nodes = D.nodes, cOf = D.cOf, comps = D.comps, hub = D.hubId;
const LOW = 2.0;   // これより低い点は「地面の高さ」
// 点ごとの人の道（向きあり、m）
const nadj = nodes.map(() => []);
for (const [f, t, k, climb, len, hang] of R.edges) {
  const dy = nodes[t][1] - nodes[f][1], h = Math.hypot(nodes[t][0] - nodes[f][0], nodes[t][2] - nodes[f][2]);
  if (k === 1 && dy > HUMAN_CLIMB + .01) continue;          // 追手だけのよじ登り
  nadj[f].push([t, h + Math.abs(dy) * (dy > 0 ? 1.5 : .3) + (k === 6 || k === 7 ? 1 : 0)]);
}
const nearNode = p => { let best = -1, bd = 1e9; nodes.forEach((n, i) => { const d = Math.hypot(n[0] - p[0], (n[1] - p[1]) * 1.5, n[2] - p[2]); if (d < bd) { bd = d; best = i; } }); return bd < 3.5 ? best : -1; };
for (const sp of D.sp) {
  if (['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel'].includes(sp.kind) && sp.a && sp.b) { const f = nearNode(sp.a), t = nearNode(sp.b); if (f >= 0 && t >= 0) nadj[f].push([t, Math.hypot(sp.a[0] - sp.b[0], sp.a[2] - sp.b[2]) + 2]); }
  if (sp.kind === 'hook' && sp.b) { const t = nearNode(sp.b); if (t >= 0) for (const fr of sp.from || []) { const f = nearNode(fr.p); if (f >= 0) nadj[f].push([t, fr.d + 2]); } }
}
const dist = (a, b) => { const d = new Float64Array(nodes.length).fill(Infinity), seen = new Uint8Array(nodes.length); d[a] = 0; const q = [[0, a]];
  while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i; const [du, u] = q[m]; q[m] = q[q.length - 1]; q.pop();
    if (seen[u]) continue; seen[u] = 1; if (u === b) return du; for (const [v, w] of nadj[u]) if (du + w < d[v]) { d[v] = du + w; q.push([d[v], v]); } } return Infinity; };
// 格子（1 m）で点を引く
const grid = new Map(), key = (x, z) => Math.round(x) + ',' + Math.round(z);
nodes.forEach((n, i) => { const k = key(n[0], n[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
const near = (x, z, r) => { const out = []; for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) for (let j = Math.floor(z - r); j <= Math.ceil(z + r); j++) for (const id of grid.get(i + ',' + j) || []) out.push(id); return out; };
// 箱：[x0,y0,z0,x1,y1,z1,type,hidden,tint]
const boxes = D.boxes.map((b, id) => ({ id, minX: b[0], minY: b[1], minZ: b[2], maxX: b[3], maxY: b[4], maxZ: b[5], type: b[6], hidden: b[7] }));
const solid = boxes.filter(b => b.type !== 'door' && b.type !== 'prop');
const hit = (x0, y0, z0, x1, y1, z1, skip) => solid.some(b => b !== skip && b.maxX > x0 && b.minX < x1 && b.maxY > y0 && b.minY < y1 && b.maxZ > z0 && b.minZ < z1);
const wallruns = D.sp.filter(s => s.kind === 'wallrun'), ladders = D.sp.filter(s => s.kind === 'ladderMark');
const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L)); return Math.hypot(p[0] - a[0] - dx * t, p[2] - a[2] - dz * t); };
// ---- 壁の面ごとに 0.5 m おきに見る ----
const samples = [];
for (const B of solid) {
  if (B.hidden || B.maxY - B.minY < 3 || B.maxY < 4) continue;
  for (const [axis, side] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
    const face = axis === 'x' ? (side < 0 ? B.minX : B.maxX) : (side < 0 ? B.minZ : B.maxZ);
    const [t0, t1] = axis === 'x' ? [B.minZ, B.maxZ] : [B.minX, B.maxX];
    if (t1 - t0 < 1.2) continue;
    for (let t = t0 + .4; t <= t1 - .4 + 1e-6; t += .5) {
      const P = (o, tt = t) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];   // [x, z]、o：面から外へ
      // 上の床：面の内側 0.2〜2 m、上面 ±0.35
      const [ux, uz] = P(-1);
      const up = near(ux, uz, 1.2).filter(i => { const n = nodes[i], o = (axis === 'x' ? n[0] - face : n[2] - face) * side, tt = axis === 'x' ? n[2] : n[0];
        return o <= -.2 && o >= -2 && Math.abs(tt - t) <= .75 && Math.abs(n[1] - B.maxY) <= .35; });
      if (!up.length) continue;
      // 下の床：面の外 0.25〜4 m（4 m までは路地の向かいから走って跳んでつかむ）、上から 3.25 m より下・7.6 m まで、地面でない
      const [lx, lz] = P(2.2);
      const low = near(lx, lz, 2.4).filter(i => { const n = nodes[i], o = (axis === 'x' ? n[0] - face : n[2] - face) * side, tt = axis === 'x' ? n[2] : n[0];
        return o >= .25 && o <= GAP && Math.abs(tt - t) <= .75 + o * .15 && B.maxY - n[1] > HUMAN_CLIMB + .05 && B.maxY - n[1] <= MAX_RISE && n[1] >= LOW; });
      if (!low.length) continue;
      // 近い床を先に（壁の足もと → 路地の向かい）。同じ近さなら高い方
      const oOf = i => (axis === 'x' ? nodes[i][0] - face : nodes[i][2] - face) * side;
      const a = low.sort((i, j) => Math.round(oOf(i) * 2) - Math.round(oOf(j) * 2) || nodes[j][1] - nodes[i][1])[0], b = up[0];
      if (cOf[a] === cOf[b] && nodes[b][1] - nodes[a][1] <= HUMAN_CLIMB) continue;
      // 壁の前が空いている（下の床から屋根の上 1.9 m まで、下の床の縁から壁まで）
      const oa = oOf(a), [fx0, fz0] = P(0), [fx1, fz1] = P(Math.max(.7, oa - .3));
      const ya = nodes[a][1];
      if (axis === 'x' ? hit(Math.min(fx0, fx1) + .02, ya + .15, t - .2, Math.max(fx0, fx1) - .02, B.maxY + 1.9, t + .2, B) : hit(t - .2, ya + .15, Math.min(fz0, fz1) + .02, t + .2, B.maxY + 1.9, Math.max(fz0, fz1) - .02, B)) continue;
      samples.push({ B, axis, side, face, t, a, b, la: Math.round(ya * 2) / 2, lc: cOf[a], gap: oa > 1.4, oa, ub: cOf[b], ya, top: B.maxY });
    }
  }
}
// ---- 続いている点をまとめて 1 つの候補に ----
const groups = new Map();
for (const s of samples) { const k = [s.B.id, s.axis, s.side, s.la, s.lc, s.gap, s.ub].join(':'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
const sites = [];
for (const list of groups.values()) {
  list.sort((p, q) => p.t - q.t);
  let run = [list[0]];
  const flush = () => {
    if (run.length < 3) return;   // 1.5 m 未満は短い
    const s0 = run[0], s1 = run.at(-1), { B, axis, side, face, la, ub, top } = s0;
    const ya = run.map(s => s.ya).sort((p, q) => p - q)[run.length >> 1], rise = +(top - ya).toFixed(2);
    const t0 = s0.t - .25, t1 = s1.t + .25, tm = (t0 + t1) / 2;
    const at = (o, tt) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];
    const n = axis === 'x' ? [side, 0] : [0, side];
    // 取っ手の高さ：家の木組みの横木（土台から 0.9 + 2.9j）を先に使い、最後は軒（上面）
    const rails = []; for (let y = B.minY + .9; y < top - .3; y += 2.9) rails.push(+y.toFixed(2));
    // 路地の向かいから跳ぶと、壁に着く時の手は頂点より低い（跳び 7.2 m/s・重力 20・走り 6 m/s）
    const oa = run.map(s => s.oa).sort((p, q) => p - q)[run.length >> 1], tw = Math.max(0, oa - .8) / 6, rise1 = oa <= 1.4 ? 1.3 : Math.max(0, 7.2 * tw - 10 * tw * tw) + .5;
    const firstHi = ya + 2.0 + Math.min(1.3, rise1) + .5;
    const holds = []; let reach = firstHi;
    while (top > reach + 1e-6) {
      const from = holds.length ? holds.at(-1) : ya + 2.0;
      const lo = holds.length ? from + MIN_HOP : ya + 1.6, hi = holds.length ? from + HOP : firstHi;
      // 次の取っ手：軒へ届く範囲に入るなら、なるべく高い横木
      const fit = rails.filter(y => y >= lo && y <= hi).sort((p, q) => q - p)[0];
      const h = fit ?? +Math.min(hi, top - MIN_HOP).toFixed(2);
      holds.push(h); reach = h + HOP;
      if (holds.length > 3) break;
    }
    holds.push(top);
    // 取っ手の高さに、ほかの床（下の床と上の床を除く）から跳んで手が届くか
    const reachFrom = new Set();
    for (let t = t0; t <= t1; t += .5) { const [x, z] = at(.8, t);
      for (const i of near(x, z, 1.6)) { const nd = nodes[i], o = (axis === 'x' ? nd[0] - face : nd[2] - face) * side;
        if (o < 0 || o > 1.6 || Math.abs(nd[1] - ya) <= .45 || Math.abs(nd[1] - top) <= .35) continue; if (holds.some(h => h - nd[1] <= REACH && h - nd[1] >= 1.0)) reachFrom.add(+nd[1].toFixed(1)); } }
    const mid = at(.4, tm), mid3 = [mid[0], ya, mid[1]];
    const wallrun = wallruns.find(w => segDist(mid3, w.a, w.b) < 1.5 && Math.abs((axis === 'x' ? w.a[0] : w.a[2]) - face) < 1.6);
    const ladder = ladders.find(l => Math.hypot(l.a[0] - mid[0], l.a[2] - mid[1]) < 3);
    const A = s0.a, Bn = s0.b, direct = Math.hypot(nodes[A][0] - nodes[Bn][0], nodes[A][2] - nodes[Bn][2]) + (top - ya) * 1.5;
    const go = dist(A, Bn), back = dist(Bn, A);
    sites.push({ box: B.id, gap: +oa.toFixed(1), axis, side, face: +face.toFixed(2), t0: +t0.toFixed(2), t1: +t1.toFixed(2), len: +(t1 - t0).toFixed(1), n,
      a: [+at(0, t0)[0].toFixed(2), +at(0, t0)[1].toFixed(2)], b: [+at(0, t1)[0].toFixed(2), +at(0, t1)[1].toFixed(2)],
      lower: { node: A, y: ya, at: nodes[A], comp: cOf[A], hub: cOf[A] === hub }, upper: { node: Bn, y: top, at: nodes[Bn], comp: ub, size: comps[ub].size, hub: ub === hub },
      rise, holds, reachFrom: [...reachFrom].map(y => ({ y, ground: y < LOW })), wallrun: wallrun?.name || null, ladder: !!ladder,
      way: { go: +go.toFixed(1), back: +back.toFixed(1), direct: +direct.toFixed(1), detour: +(go - direct).toFixed(1) } });
  };
  for (let i = 1; i < list.length; i++) { if (list[i].t - list[i - 1].t > .51) { flush(); run = [list[i]]; } else run.push(list[i]); }
  flush();
}
// ---- 横に渡る：同じ壁に沿って、跳んでは届かない（4.5〜10 m 離れた）2 つの床の間を、取っ手を跳び移って渡る ----
// 壁は床より 2.5 m 以上高い（壁が続いている）。間に床が無い（落ちる所）。取っ手は床 + 1.7〜2.3 m（立って跳んで手が届く・地面から届かない）
const trav = [];
for (const B of solid) {
  if (B.hidden || B.maxY < 5) continue;
  for (const [axis, side] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
    const face = axis === 'x' ? (side < 0 ? B.minX : B.maxX) : (side < 0 ? B.minZ : B.maxZ);
    const [t0, t1] = axis === 'x' ? [B.minZ, B.maxZ] : [B.minX, B.maxX];
    if (t1 - t0 < 5) continue;
    const P = (o, tt) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];
    const oOf = i => (axis === 'x' ? nodes[i][0] - face : nodes[i][2] - face) * side, tOf = i => axis === 'x' ? nodes[i][2] : nodes[i][0];
    // 壁の足もと（外 0.25〜1.4 m）の床の点
    const foot = [];
    for (let t = t0 - 1; t <= t1 + 1; t += 1) { const [x, z] = P(.8, t); for (const i of near(x, z, 1.2)) { const o = oOf(i), tt = tOf(i);
      if (o >= .25 && o <= TRAV_O && tt >= t0 - .2 && tt <= t1 + .2 && nodes[i][1] >= LOW && B.maxY - nodes[i][1] >= 2.5 && !foot.includes(i)) foot.push(i); } }
    foot.sort((i, j) => tOf(i) - tOf(j));
    for (let ia = 0; ia < foot.length; ia++) for (let ic = ia + 1; ic < foot.length; ic++) {
      const A = foot[ia], C = foot[ic], ta = tOf(A), tc = tOf(C), span = tc - ta, ya = nodes[A][1], yc = nodes[C][1];
      if (span < TRAV_SPAN || span > 10 || Math.abs(ya - yc) > 1.6) continue;
      const ylo = Math.min(ya, yc);
      // 間（ta+1〜tc-1）に、壁の足もとの床が無い
      if (foot.some(i => tOf(i) > ta + 1 && tOf(i) < tc - 1 && Math.abs(nodes[i][1] - ylo) < 2.2)) continue;
      // 壁の前（外 0〜0.8 m）が、床から床 + 2.8 m まで空いている
      const [qx0, qz0] = P(0, ta + .5), [qx1, qz1] = P(.8, tc - .5);
      if (hit(Math.min(qx0, qx1) + .02, ylo + .3, Math.min(qz0, qz1) + .02, Math.max(qx0, qx1) - .02, ylo + 2.8, Math.max(qz0, qz1) - .02, B)) continue;
      // 下（間の地面）：取っ手の高さから 3.8 m 以内に床が無い
      const hy = ylo + 2.0; let under = -Infinity;
      for (let t = ta + 1; t <= tc - 1; t += .5) { const [x, z] = P(.8, t); for (const i of near(x, z, 1)) if (nodes[i][1] < hy - .5) under = Math.max(under, nodes[i][1]); }
      trav.push({ B, axis, side, face, A, C, ta, tc, span, ya, yc, hy, under });
    }
  }
}
// 同じ壁・同じ 2 つの床の組は、いちばん短い物だけ
const tbest = new Map();
for (const r of trav) { const k = [r.B.id, r.axis, r.side, cOf[r.A], cOf[r.C], Math.round(r.ya)].join(':'); const o = tbest.get(k); if (!o || r.span < o.span) tbest.set(k, r); }
for (const r of tbest.values()) {
  const { B, axis, side, face, A, C, ta, tc, span, hy } = r, at = (o, tt) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];
  const n = (Math.ceil((span - 2.2) / 2.4)), step = (span - 1.2) / (n + 1), holds = [];
  for (let i = 1; i <= n; i++) holds.push(+(ta + .6 + step * i).toFixed(2));
  const go = dist(A, C), back = dist(C, A), direct = span + 2;
  const mid = at(.4, (ta + tc) / 2), ladder = ladders.find(l => Math.hypot(l.a[0] - mid[0], l.a[2] - mid[1]) < 3);
  const wallrun = wallruns.find(w => segDist([mid[0], hy, mid[1]], w.a, w.b) < 1.5);
  sites.push({ kind: 'traverse', box: B.id, gap: 0, axis, side, face: +face.toFixed(2), t0: +ta.toFixed(2), t1: +tc.toFixed(2), len: +span.toFixed(1), n: axis === 'x' ? [side, 0] : [0, side],
    a: at(0, ta).map(v => +v.toFixed(2)), b: at(0, tc).map(v => +v.toFixed(2)),
    lower: { node: A, y: r.ya, at: nodes[A], comp: cOf[A], hub: cOf[A] === hub }, upper: { node: C, y: r.yc, at: nodes[C], comp: cOf[C], size: comps[cOf[C]].size, hub: cOf[C] === hub },
    rise: +(r.yc - r.ya).toFixed(2), holds: holds.map(t => +hy.toFixed(2) + '@' + t), holdT: holds, hy: +hy.toFixed(2), under: r.under === -Infinity ? null : r.under,
    reachFrom: r.under !== -Infinity && hy - r.under <= REACH ? [{ y: r.under, ground: r.under < LOW }] : [], wallrun: wallrun?.name || null, ladder: !!ladder,
    way: { go: +go.toFixed(1), back: +back.toFixed(1), direct: +direct.toFixed(1), detour: +(go - direct).toFixed(1) } });
}
// ---- 路地を跳んでつかむ：跳んでは届かない幅（4.4〜5.8 m）の路地の向かいの壁に、屋根の縁の少し下の取っ手。落ちながらつかんで、よじ登る ----
// 跳ぶ床 A と上の屋根の差は −1〜+4.5 m。取っ手は屋根の縁の 0.6〜1.9 m 下（取っ手から縁へよじ登る）で、A から跳んで手が届く高さ（落ちながら）。
const leaps = [];
for (const B of solid) {
  if (B.hidden || B.maxY < 5.3 || B.maxY - B.minY < 3) continue;
  for (const [axis, side] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
    const face = axis === 'x' ? (side < 0 ? B.minX : B.maxX) : (side < 0 ? B.minZ : B.maxZ);
    const [t0, t1] = axis === 'x' ? [B.minZ, B.maxZ] : [B.minX, B.maxX];
    if (t1 - t0 < 1.5) continue;
    const P = (o, tt) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];
    const oOf = i => (axis === 'x' ? nodes[i][0] - face : nodes[i][2] - face) * side, tOf = i => axis === 'x' ? nodes[i][2] : nodes[i][0];
    for (let t = t0 + .5; t <= t1 - .5 + 1e-6; t += .5) {
      const [ux, uz] = P(-1, t);
      const up = near(ux, uz, 1.2).filter(i => { const o = oOf(i); return o <= -.2 && o >= -2 && Math.abs(tOf(i) - t) <= .75 && Math.abs(nodes[i][1] - B.maxY) <= .35; });
      if (!up.length) continue;
      const [lx, lz] = P(5.1, t);
      for (const i of near(lx, lz, 1.2)) {
        const o = oOf(i), y = nodes[i][1];
        if (o < 4.4 || o > 5.8 || Math.abs(tOf(i) - t) > .6 || y < LOW || B.maxY - y < -1 || B.maxY - y > 4.5) continue;
        // 手の高さ：走って o − 0.8 m 跳んだ時（7.2 m/s・重力 20・6 m/s）。取っ手は縁の 0.6〜1.9 m 下（取っ手からよじ登る）
        const tw = (o - .8) / 6, hand = y + 2 + 7.2 * tw - 10 * tw * tw, h = +Math.min(B.maxY - .6, hand + .3).toFixed(2);
        if (h < B.maxY - 1.9 || h < hand - .45) continue;
        // 間が空いている（A の縁の手前から壁まで、足の高さ（A か取っ手 − 1.9 m の低い方）から屋根 + 1.9 m）
        const [ax, az] = P(.05, t), [bx, bz] = P(o - .6, t);
        const yb = Math.min(y + .1, h - 1.9);
        if (axis === 'x' ? hit(Math.min(ax, bx), yb, t - .3, Math.max(ax, bx), B.maxY + 1.9, t + .3, B) : hit(t - .3, yb, Math.min(az, bz), t + .3, B.maxY + 1.9, Math.max(az, bz), B)) continue;
        // 下の床：取っ手から 3.8 m 以内に床が無い（地面・低い屋根から手が届かない）
        let under = -Infinity; for (let oo = .3; oo <= o - .8; oo += .5) { const [x, z] = P(oo, t); for (const j of near(x, z, .8)) if (nodes[j][1] < h - .5) under = Math.max(under, nodes[j][1]); }
        if (h - under <= REACH + .2) continue;
        leaps.push({ B, axis, side, face, t, A: i, U: up[0], o, y, h, hand, under });
      }
    }
  }
}
const lbest = new Map();
for (const r of leaps) { const k = [r.B.id, r.axis, r.side, cOf[r.A]].join(':'); if (!lbest.has(k)) lbest.set(k, []); lbest.get(k).push(r); }
for (const list of lbest.values()) {
  const r = list.sort((p, q) => p.t - q.t)[list.length >> 1], { B, axis, side, face, t, A, U, o, y, h } = r, at = (oo, tt) => axis === 'x' ? [face + side * oo, tt] : [tt, face + side * oo];
  const ts = list.map(q => q.t), ta = Math.min(...ts) - .25, tb = Math.max(...ts) + .25;
  const go = dist(A, U), back = dist(U, A), direct = o + Math.max(0, B.maxY - y) * 1.5;
  const mid = at(.4, t), ladder = ladders.find(l => Math.hypot(l.a[0] - mid[0], l.a[2] - mid[1]) < 3);
  sites.push({ kind: 'leap', box: B.id, gap: +o.toFixed(1), axis, side, face: +face.toFixed(2), t0: +ta.toFixed(2), t1: +tb.toFixed(2), len: +(tb - ta).toFixed(1), n: axis === 'x' ? [side, 0] : [0, side],
    a: at(0, ta).map(v => +v.toFixed(2)), b: at(0, tb).map(v => +v.toFixed(2)),
    lower: { node: A, y, at: nodes[A], comp: cOf[A], hub: cOf[A] === hub }, upper: { node: U, y: B.maxY, at: nodes[U], comp: cOf[U], size: comps[cOf[U]].size, hub: cOf[U] === hub },
    rise: +(B.maxY - y).toFixed(2), holds: [+h.toFixed(2)], under: r.under === -Infinity ? null : r.under, reachFrom: [], wallrun: null, ladder: !!ladder, samples: list.length,
    way: { go: +go.toFixed(1), back: +back.toFixed(1), direct: +direct.toFixed(1), detour: +(go - direct).toFixed(1) } });
}
// ---- 台を足す：壁から 3〜8 m 離れた高い床 A から、壁の足もとに足す ① 台（A から跳び降りるか同じ高さで 1.2〜2.6 m）へ跳び、② 取っ手で上の屋根へ ----
// 台は地面から 3.4 m 以上（人がよじ登れない）。台の上面から屋根まで 3.25〜7.6 m。間（A の縁から壁まで）は台の上面 + 0.15 m から屋根 + 1.9 m まで空いている。
const decks = [];
for (const B of solid) {
  if (B.hidden || B.maxY < 6 || B.maxY - B.minY < 4) continue;
  for (const [axis, side] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
    const face = axis === 'x' ? (side < 0 ? B.minX : B.maxX) : (side < 0 ? B.minZ : B.maxZ);
    const [t0, t1] = axis === 'x' ? [B.minZ, B.maxZ] : [B.minX, B.maxX];
    if (t1 - t0 < 2.5) continue;
    const P = (o, tt) => axis === 'x' ? [face + side * o, tt] : [tt, face + side * o];
    const oOf = i => (axis === 'x' ? nodes[i][0] - face : nodes[i][2] - face) * side, tOf = i => axis === 'x' ? nodes[i][2] : nodes[i][0];
    for (let t = t0 + 1; t <= t1 - 1 + 1e-6; t += 1) {
      const [ux, uz] = P(-1, t);
      const up = near(ux, uz, 1.2).filter(i => { const o = oOf(i); return o <= -.2 && o >= -2 && Math.abs(tOf(i) - t) <= .75 && Math.abs(nodes[i][1] - B.maxY) <= .35; });
      if (!up.length) continue;
      // 壁の足もと 0〜2.4 m に、今の床（地面の高さより上）が無い
      const [fx, fz] = P(1.2, t);
      if (near(fx, fz, 1.5).some(i => { const o = oOf(i); return o >= 0 && o <= 2.4 && Math.abs(tOf(i) - t) <= 1 && nodes[i][1] >= LOW; })) continue;
      const [ax0, az0] = P(5.8, t);
      for (const i of near(ax0, az0, 3.4)) {
        const o = oOf(i), y = nodes[i][1];
        if (o < 2.6 || o > 9 || Math.abs(tOf(i) - t) > .6 || y < 3.0) continue;
        // 台の高さ：A と同じか 1.2 m まで下。地面から 3.4 m 以上
        const yd = +(y - .6).toFixed(1); if (B.maxY - yd <= HUMAN_CLIMB + .1 || B.maxY - yd > MAX_RISE) continue;
        let ground = -Infinity; for (let oo = .3; oo <= 2.4; oo += .5) { const [x, z] = P(oo, t); for (const j of near(x, z, .8)) if (nodes[j][1] < yd - .5) ground = Math.max(ground, nodes[j][1]); }
        if (yd - Math.max(0, ground) < 3.4) continue;
        // A が立つ箱の、壁に近い縁まで（台はその間に置く。間は 1.2 m 以上・跳ぶのは 2.6 m まで）
        const S = solid.find(b => Math.abs(b.maxY - y) < .3 && b.minX <= nodes[i][0] + .05 && b.maxX >= nodes[i][0] - .05 && b.minZ <= nodes[i][2] + .05 && b.maxZ >= nodes[i][2] - .05);
        const edge = S ? (axis === 'x' ? (side > 0 ? S.minX - face : face - S.maxX) : (side > 0 ? S.minZ - face : face - S.maxZ)) : o - .5;
        if (edge < 1.2 || edge > o + .1) continue;
        // 間が空いている（A の箱を除く）
        const [ax, az] = P(.05, t), [bx, bz] = P(edge - .05, t), skip = b => b === B || b === S;
        if (solid.some(b => !skip(b) && (axis === 'x' ? b.maxX > Math.min(ax, bx) && b.minX < Math.max(ax, bx) && b.maxZ > t - .6 && b.minZ < t + .6 : b.maxZ > Math.min(az, bz) && b.minZ < Math.max(az, bz) && b.maxX > t - .6 && b.minX < t + .6) && b.maxY > yd + .15 && b.minY < B.maxY + 1.9)) continue;
        decks.push({ B, axis, side, face, t, A: i, U: up[0], o, y, yd, ground, edge });
      }
    }
  }
}
const dbest = new Map();
for (const r of decks) { const k = [r.B.id, r.axis, r.side, cOf[r.A]].join(':'); if (!dbest.has(k)) dbest.set(k, []); dbest.get(k).push(r); }
for (const list of dbest.values()) {
  const r = list.sort((p, q) => p.o - q.o || p.t - q.t)[0], { B, axis, side, face, t, A, U, o, y, yd } = r, at = (oo, tt) => axis === 'x' ? [face + side * oo, tt] : [tt, face + side * oo];
  const ts = list.map(q => q.t), ta = Math.min(...ts) - .5, tb = Math.max(...ts) + .5;
  const go = dist(A, U), back = dist(U, A), direct = o + (B.maxY - y) * 1.5;
  const mid = at(.4, t), ladder = ladders.find(l => Math.hypot(l.a[0] - mid[0], l.a[2] - mid[1]) < 3);
  const wallrun = wallruns.find(w => segDist([mid[0], 1.9, mid[1]], w.a, w.b) < 1.5);
  const rails = []; for (let yy = B.minY + .9; yy < B.maxY - .3; yy += 2.9) rails.push(+yy.toFixed(2));
  const holds = []; let reach = yd + REACH;
  while (B.maxY > reach + 1e-6 && holds.length < 4) { const from = holds.length ? holds.at(-1) : yd + 2, lo = holds.length ? from + MIN_HOP : yd + 1.6, hi = holds.length ? from + HOP : yd + REACH;
    const fit = rails.filter(v => v >= lo && v <= hi).sort((p, q) => q - p)[0]; const hh = fit ?? +Math.min(hi, B.maxY - MIN_HOP).toFixed(2); holds.push(hh); reach = hh + HOP; }
  holds.push(B.maxY);
  sites.push({ kind: 'deck', box: B.id, gap: +o.toFixed(1), axis, side, face: +face.toFixed(2), t0: +ta.toFixed(2), t1: +tb.toFixed(2), len: +(tb - ta).toFixed(1), n: axis === 'x' ? [side, 0] : [0, side],
    a: at(0, ta).map(v => +v.toFixed(2)), b: at(0, tb).map(v => +v.toFixed(2)), deck: { y: yd, from: o, edge: +r.edge.toFixed(2) },
    lower: { node: A, y, at: nodes[A], comp: cOf[A], hub: cOf[A] === hub }, upper: { node: U, y: B.maxY, at: nodes[U], comp: cOf[U], size: comps[cOf[U]].size, hub: cOf[U] === hub },
    rise: +(B.maxY - yd).toFixed(2), holds, reachFrom: [], wallrun: wallrun?.name || null, ladder: !!ladder, samples: list.length,
    way: { go: +go.toFixed(1), back: +back.toFixed(1), direct: +direct.toFixed(1), detour: +(go - direct).toFixed(1) } });
}
// ---- 値打ち：行けない・遠い道ほど高い。戻り道があれば輪が増える。中央の屋上・地面から届く・壁走り・はしごの近くは外す／下げる ----
// 下の床の島から上の床の島へ、今すでに人の道（よじ登り・跳び・はしご・仕掛け）が直にあるか＝同じ屋根へ上がる 2 本め
// 機械の決まりは満たすが、見て外した所（docs/HANG_SITES_2026-12-08.md 4 章）。上の床の位置で見分ける
const JUDGED = [
  { why: '行き止まりの見張り台（綱・鉄棒・跳ね台の着地のそば）', hit: s => Math.abs(s.upper.y - 10.4) < .2 && s.upper.at[0] > -62 && s.upper.at[0] < -50 && Math.abs(s.upper.at[2]) < 6 },
  { why: '中央の屋上への集まりを増やさない', hit: s => Math.abs(s.upper.y - 8) < .15 && s.upper.at[0] > -13 && s.upper.at[0] < 15 && Math.abs(s.upper.at[2]) < 15.5 },
];
const direct = new Set();
for (const l of D.links) if (['climb', 'leap', 'ladder'].includes(l.type)) direct.add(l.from + '>' + l.to);
for (const sp of D.sp) if (sp.ca >= 0 && sp.cb >= 0) direct.add(sp.ca + '>' + sp.cb);
for (const sp of D.sp.filter(sp => sp.kind === 'hook' && sp.cb >= 0)) for (const f of sp.from || []) direct.add(f.c + '>' + sp.cb);
for (const s of sites) {
  const det = s.way.detour, go = s.way.go, gain = go === Infinity ? 12 : Math.min(10, det / 6);
  const second = s.lower.comp !== s.upper.comp && direct.has(s.lower.comp + '>' + s.upper.comp);
  s.second = second;
  s.reject = s.reachFrom.some(r => r.ground) ? '地面から取っ手に手が届く' : s.wallrun ? '壁走りの壁（' + s.wallrun + '）' : s.ladder ? 'はしごの近く'
    : s.kind !== 'traverse' && s.holds.length > 3 ? '高すぎる' : s.kind === 'traverse' && s.reachFrom.length ? '下の床から取っ手に手が届く' : second ? '下の床から上の床へ、今すでに直の道がある' : go < Infinity && (det < 10 || go < s.way.direct * 1.8) ? '近くに今の道がある（今 ' + go + ' m・直に ' + s.way.direct + ' m）' : '';
  if (!s.reject) for (const j of JUDGED) if (j.hit(s)) { s.reject = j.why; break; }
  s.score = +(gain + (s.way.back < Infinity ? 2 : 0) + Math.min(s.len, 4) * .5 - (s.upper.hub ? 3 : 0) - s.reachFrom.length * 1.5).toFixed(2);
}
sites.sort((p, q) => (!!p.reject - !!q.reject) || q.score - p.score);
// ---- 足りないつながり：近いのに今の道が遠い（か無い）高い床の組。新しい物（① 台・家）と ② 取っ手で結ぶ場所の候補（MISSING=1 で表示） ----
const missing = [];
if (process.env.MISSING) {
  const E = comps.filter(c => c.elev && c.size >= 4 && c.id !== hub);
  const byComp = new Map(); nodes.forEach((n, i) => { if (!byComp.has(cOf[i])) byComp.set(cOf[i], []); byComp.get(cOf[i]).push(i); });
  const allDist = a => { const d = new Float64Array(nodes.length).fill(Infinity), seen = new Uint8Array(nodes.length), q = [[0, a]]; d[a] = 0;
    while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i; const [du, u] = q[m]; q[m] = q[q.length - 1]; q.pop(); if (seen[u]) continue; seen[u] = 1;
      for (const [v, w] of nadj[u]) if (du + w < d[v]) { d[v] = du + w; q.push([d[v], v]); } } return d; };
  for (const A of E) {
    const an = byComp.get(A.id) || []; if (!an.length) continue;
    const dA = allDist(an[an.length >> 1]);
    for (const C of E) {
      if (C.id === A.id) continue;
      let best = null; for (const i of an) for (const j of byComp.get(C.id) || []) { const h = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][2] - nodes[j][2]); if (h > 1.5 && h < 9 && (!best || h < best.h)) best = { i, j, h }; }
      if (!best) continue;
      const go = Math.min(...(byComp.get(C.id)).map(j => dA[j]));
      const dy = nodes[best.j][1] - nodes[best.i][1];
      if (go < Math.max(25, best.h * 3 + Math.max(0, dy) * 1.5)) continue;
      missing.push({ a: A.id, c: C.id, ya: nodes[best.i][1], yc: nodes[best.j][1], h: +best.h.toFixed(1), dy: +dy.toFixed(1), go: go === Infinity ? null : +go.toFixed(0), at: nodes[best.i], to: nodes[best.j] });
    }
  }
  missing.sort((p, q) => (q.go ?? 999) - (p.go ?? 999));
  console.log('足りないつながり ' + missing.length);
  for (const m of missing) console.log(`#${m.a} ${m.ya}m(${m.at[0]},${m.at[2]}) → #${m.c} ${m.yc}m(${m.to[0]},${m.to[2]})  水平 ${m.h} m・高さ ${m.dy} m・今の道 ${m.go ?? '×'} m`);
}
// ---- 家を足す所：離れた 2 つの高い床（A・C）の間に空き地があり、そこに家（① 台 ＋ ② 取っ手で上がる）を建てると A → 家の屋根 → C がつながる（HOUSE=1） ----
const lots = [];
if (process.env.HOUSE) {
  const SP = D.sp.filter(sp => ['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel', 'hook', 'wallrun', 'ladderMark', 'jumpgun'].includes(sp.kind));
  const spNear = (x, z, r) => SP.find(sp => [sp.a, sp.b, ...(sp.via || [])].filter(Boolean).some(q => Math.hypot(q[0] - x, q[2] - z) < r));
  const free = (x0, z0, x1, z1) => !solid.some(b => b.maxY > .7 && b.maxX > x0 && b.minX < x1 && b.maxZ > z0 && b.minZ < z1);
  const groundOK = (x0, z0, x1, z1) => { let n = 0; for (let x = Math.ceil(x0); x <= x1; x++) for (let z = Math.ceil(z0); z <= z1; z++) if ((grid.get(key(x, z)) || []).some(i => nodes[i][1] < .6)) n++; return n; };
  const E = comps.filter(c => c.elev && c.size >= 4);
  const byComp = new Map(); nodes.forEach((n, i) => { if (!byComp.has(cOf[i])) byComp.set(cOf[i], []); byComp.get(cOf[i]).push(i); });
  // 空き地（4×4〜5×6 m・地面の点が 8 以上・仕掛けから 5 m 離れる）
  for (let x = -70; x <= 60; x += 1) for (let z = -28; z <= 18; z += 1) for (const [w, d] of [[4, 4], [4, 5], [5, 4], [5, 6], [6, 5]]) {
    if (!free(x - .3, z - .3, x + w + .3, z + d + .3) || groundOK(x, z, x + w, z + d) < 8) continue;
    const cx = x + w / 2, cz = z + d / 2; if (spNear(cx, cz, 5)) continue;
    // 縁から 1.2〜3.6 m の高い床（A・C の候補）
    const around = new Map();
    for (const i of near(cx, cz, Math.max(w, d) / 2 + 4)) { const n = nodes[i]; if (n[1] < 3.2) continue;
      const dx = Math.max(x - n[0], 0, n[0] - (x + w)), dz = Math.max(z - n[2], 0, n[2] - (z + d)), g = Math.hypot(dx, dz);
      if (g < 1.2 || g > 3.6) continue; const c = cOf[i]; if (!around.has(c) || around.get(c).g > g) around.set(c, { i, g }); }
    if (around.size < 2) continue;
    lots.push({ x, z, w, d, around: [...around.entries()].map(([c, v]) => ({ c, ...v })) });
  }
  // 床の組ごとに、今の道が遠い物だけ
  const allDist = a => { const dd = new Float64Array(nodes.length).fill(Infinity), seen = new Uint8Array(nodes.length), q = [[0, a]]; dd[a] = 0;
    while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i; const [du, u] = q[m]; q[m] = q[q.length - 1]; q.pop(); if (seen[u]) continue; seen[u] = 1;
      for (const [v, ww] of nadj[u]) if (du + ww < dd[v]) { dd[v] = du + ww; q.push([dd[v], v]); } } return dd; };
  const cache = new Map(), dFrom = i => { if (!cache.has(i)) cache.set(i, allDist(i)); return cache.get(i); };
  const out2 = new Map();
  for (const L of lots) for (const A of L.around) for (const C of L.around) {
    if (A.c === C.c) continue; const yA = nodes[A.i][1], yC = nodes[C.i][1];
    const go = dFrom(A.i)[C.i], span = Math.hypot(nodes[A.i][0] - nodes[C.i][0], nodes[A.i][2] - nodes[C.i][2]);
    if (go < Math.max(25, span * 2.5)) continue;
    const k = [A.c, C.c].sort().join('-'); const o = out2.get(k);
    if (!o || o.go < go || (o.go === go && o.w * o.d < L.w * L.d)) out2.set(k, { lot: [L.x, L.z, L.w, L.d], A: A.c, C: C.c, yA, yC, atA: nodes[A.i], atC: nodes[C.i], go: go === Infinity ? null : Math.round(go), span: +span.toFixed(1), hubA: A.c === hub, hubC: C.c === hub, w: L.w, d: L.d });
  }
  const res = [...out2.values()].sort((p, q) => (q.go ?? 999) - (p.go ?? 999));
  console.log('家を足す所 ' + res.length);
  for (const r of res) console.log(`空き地 x ${r.lot[0]}〜${r.lot[0] + r.lot[2]} z ${r.lot[1]}〜${r.lot[1] + r.lot[3]}：#${r.A}${r.hubA ? '★' : ''} ${r.yA}m(${r.atA[0]},${r.atA[2]}) ↔ #${r.C}${r.hubC ? '★' : ''} ${r.yC}m(${r.atC[0]},${r.atC[2]})  間 ${r.span} m・今の道 ${r.go ?? '×'} m`);
  lots.length = 0; lots.push(...res);
}
sites.forEach((s, i) => { s.id = 'w' + (i + 1); });
fs.writeFileSync(out, JSON.stringify({ query, hub, sites, missing, lots }, (k, v) => v === Infinity ? null : v, 1));
const fmt = h => h === Infinity ? '×' : h;
console.log(`候補 ${sites.length}（外す ${sites.filter(s => s.reject).length}）`);
console.log('id\t値\t下の床 → 上の床\t差\t路地\t長さ\t取っ手\t今の道のり/直に/帰り（m）\t面\t外す理由');
for (const s of sites) console.log([s.id + (s.kind === 'traverse' ? '横' : s.kind === 'leap' ? '跳' : s.kind === 'deck' ? '台' : ''), s.score, `${s.lower.y}m(${s.lower.at[0]},${s.lower.at[2]}) → ${s.upper.y}m#${s.upper.comp}${s.upper.hub ? '★中央' : ''}`, s.rise, s.gap, s.len, s.holds.join('/'),
  `${fmt(s.way.go)}/${s.way.direct}/${fmt(s.way.back)}`, `${s.axis}=${s.face} ${s.axis === 'x' ? 'z' : 'x'} ${s.t0}〜${s.t1} 外${s.side > 0 ? '+' : '−'}${s.axis}`, s.reject + (s.reachFrom.length ? ' 届く床:' + s.reachFrom.map(r => r.y + 'm').join(',') : '')].join('\t'));
})().catch(e => { console.error(e); process.exit(1); });
