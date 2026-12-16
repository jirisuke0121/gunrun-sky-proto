// 人は跳んで渡れるのに、追手（ゾンビ）は跳べない隙間を洗い出す（旧市街）。docs/ZOMBIE_GAPS_2026-12-08.md
//   node tools/zombie-gaps.cjs [クエリ] [出力.json]        例：node tools/zombie-gaps.cjs '' tools/zombie-gaps.json
//                                                              node tools/zombie-gaps.cjs '&zombieGaps=0'   （足す前の町）
// 人の跳び：走り 6 m/s・跳び 7.2 m/s・重力 20。縁から走って跳び、向かいの床（同じ高さ〜1.2 m 上、または 6 m 下まで）へ着けるか。
// 追手：経路の網（NAV）と、ゲームと同じ道のりの重み（__skyInternals.decoyField）で、跳んだ先まで何 m 回り道するか。
// 回り道が 20 m 以上（か、行けない）を「追手が跳べない隙間」として、場所ごとにまとめて書き出す。
// PAGE=temple.html で寺、DETOUR=8 で回り道の下限を変える（12/16：小さい輪を探すため。旧市街の屋上の溝は回り道 約 15 で、20 では出なかった）。
const fs = require('fs'), path = require('path');
const { open } = require(path.join(__dirname, 'temple/harness.cjs'));
const query = process.argv[2] ?? '', out = process.argv[3] || path.join(__dirname, 'zombie-gaps.json');
(async () => {
  const { page, close, errors } = await open({ page: process.env.PAGE || 'index.html', query: '&autoDodge=0&campRush=0' + query, port: +process.env.PORT || 8961, difficulty: 'normal' });
  const res = await page.evaluate(DETOUR_ARG => {
    const g = __game, I = __skyInternals, N = g.NAV, nodes = N.nodes, cols = N.cols, nj = N.nj, ni = N.ni;
    const RUN = 6, JUMP = 7.2, G = 20, UP = 1.2, DOWN = 6, DETOUR = DETOUR_ARG;
    const tops = (x, z) => g.near(x, z, x, z).filter(b => !b.off && b.type !== 'mono' && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY - b.minY > .04).map(b => b.maxY);
    const sameAt = (x, z, y) => tops(x, z).some(t => Math.abs(t - y) < .45);
    const nodeNear = (x, y, z) => { let best = -1, bd = 1e9; const i0 = Math.round(x - N.x0), j0 = Math.round(z - N.z0);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (i < 0 || j < 0 || i >= ni || j >= nj) continue;
        for (const id of cols[i * nj + j]) { const n = nodes[id]; if (Math.abs(n.y - y) > .3) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = id; } } }
      return bd < .9 ? best : -1; };
    // 着地までの最長の水平距離（縁から縁）。高さの差 dy（上が正）
    const reach = dy => { const disc = JUMP * JUMP - 4 * (G / 2) * dy; if (disc < 0) return 0; return RUN * (JUMP + Math.sqrt(disc)) / G; };
    // 縁の点：8 方向のどこかに同じ高さの点が無い
    const edgeNode = n => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = n.i + a, j = n.j + b;
      const c = i >= 0 && j >= 0 && i < ni && j < nj ? cols[i * nj + j] : null; if (!c || !c.some(id => Math.abs(nodes[id].y - n.y) < .5)) return true; } return false; };
    const cands = [];
    for (const A of nodes) {
      if (!edgeNode(A)) continue;
      for (let k = 0; k < 16; k++) {
        const ang = k * Math.PI / 8, dx = Math.cos(ang), dz = Math.sin(ang);
        // 縁（踏み切り）：A から進んで、同じ高さの床が切れる所
        let s = 0; while (s < 2.5 && sameAt(A.x + dx * (s + .1), A.z + dz * (s + .1), A.y)) s += .1;
        if (s >= 2.5) continue;
        // 踏み切りまでの走りが壁で止まらないか（tops は建物の壁 mono を数えないので、床が壁の向こうまで続いて見える。12/08）
        let blocked = false; for (let u = .1; u <= s + .001; u += .1) if (!g.freeAt(A.x + dx * u, A.y + .05, A.z + dz * u, .3, 1.7)) { blocked = true; break; }
        if (blocked) continue;
        const takeoff = s; let gapFloor = null, gap = 0, land = null;
        for (let r = takeoff + .1; r <= takeoff + 6.6; r += .1) {
          const x = A.x + dx * r, z = A.z + dz * r, all = tops(x, z);
          if (all.some(t => t > A.y + UP && t - 1.7 < A.y + UP)) break; // 壁
          const hit = Math.max(-99, ...all.filter(t => t <= A.y + UP));
          if (gapFloor === null) gapFloor = hit; // 隙間の底（地面・下の屋根）
          if (hit > gapFloor + .45 && hit >= A.y - DOWN) { if (gap >= .5) land = { r, y: hit }; break; }
          gapFloor = Math.max(gapFloor, Math.min(hit, gapFloor + .45)); gap += .1;
        }
        if (!land) continue;
        const dy = land.y - A.y, across = land.r - takeoff;
        if (dy > -.45 && dy < .45 && across < 1.2) continue;
        if (across > reach(dy) - .5) continue; // 人の跳びで届かない（0.5 m の余裕）
        // 着地点：床の端から 0.5 m 中へ。そこに経路の点があるか
        const lx = A.x + dx * (land.r + .5), lz = A.z + dz * (land.r + .5);
        if (Math.abs(Math.max(-99, ...tops(lx, lz).filter(t => t <= A.y + UP)) - land.y) > .05) continue;
        const B = nodeNear(lx, land.y, lz); if (B < 0) continue;
        // 跳ぶ弧（体 r 0.3・高さ 1.7）が空いているか
        const vt = across / RUN, T = (JUMP + Math.sqrt(Math.max(0, JUMP * JUMP - 2 * G * dy))) / G;
        let free = true; const sx = A.x + dx * takeoff, sz = A.z + dz * takeoff;
        for (let q = .05; q < .98; q += .05) { const t = T * q, h = A.y + JUMP * t - G / 2 * t * t, rr = Math.min(1, (t * RUN) / Math.max(across, .01));
          if (!g.freeAt(sx + dx * (t * RUN), Math.max(h, Math.min(A.y, land.y)) + .05, sz + dz * (t * RUN), .3, 1.7)) { free = false; break; } }
        if (!free) continue;
        cands.push({ A: A.id, B, k, across: +across.toFixed(2), dy: +dy.toFixed(2), takeoff: [+(sx).toFixed(2), +A.y.toFixed(2), +(sz).toFixed(2)] });
      }
    }
    // 追手の回り道：跳んだ先 B への道のりの場
    const byB = new Map(); for (const c of cands) { if (!byB.has(c.B)) byB.set(c.B, []); byB.get(c.B).push(c); }
    const field = new Float32Array(nodes.length), flagged = [];
    for (const [B, list] of byB) {
      field.fill(Infinity); I.decoyField(B, field);
      for (const c of list) {
        const A = nodes[c.A], direct = Math.hypot(nodes[B].x - A.x, nodes[B].z - A.z);
        const zd = field[c.A]; c.zombie = Number.isFinite(zd) ? +zd.toFixed(1) : null; c.direct = +direct.toFixed(1);
        if (c.zombie === null || c.zombie > direct * 2.2 + 3 + DETOUR) flagged.push(c);
      }
    }
    return { nodes: nodes.length, cands: cands.length, flagged: flagged.map(c => ({ ...c, a: [nodes[c.A].x, nodes[c.A].y, nodes[c.A].z], b: [nodes[c.B].x, nodes[c.B].y, nodes[c.B].z] })) };
  }, +(process.env.DETOUR || 20));
  await close();
  // 場所ごとにまとめる：踏み切りの床の高さ・跳ぶ向き・着く床の高さが同じで、踏み切りが 3 m 以内
  const groups = [];
  for (const f of res.flagged.sort((p, q) => p.a[0] - q.a[0] || p.a[2] - q.a[2])) {
    const gp = groups.find(G => Math.abs(G.ay - f.a[1]) < .3 && Math.abs(G.by - f.b[1]) < .3 && G.items.some(o => Math.hypot(o.a[0] - f.a[0], o.a[2] - f.a[2]) < 3 && Math.hypot(o.b[0] - f.b[0], o.b[2] - f.b[2]) < 4));
    if (gp) gp.items.push(f); else groups.push({ ay: f.a[1], by: f.b[1], items: [f] });
  }
  for (const G of groups) {
    const it = G.items, best = it.slice().sort((p, q) => p.across - q.across)[0];
    Object.assign(G, { n: it.length, a: best.a, b: best.b, across: best.across, dy: best.dy, zombie: best.zombie, direct: best.direct,
      minAcross: Math.min(...it.map(o => o.across)), maxAcross: Math.max(...it.map(o => o.across)) });
  }
  groups.sort((p, q) => q.n - p.n);
  fs.writeFileSync(out, JSON.stringify({ query, nodes: res.nodes, cands: res.cands, flagged: res.flagged.length, groups: groups.map(({ items, ...G }) => ({ ...G, pairs: items.map(o => [...o.a, ...o.b].map(v => +v.toFixed(2))) })) }, null, 1));
  console.log(`経路の点 ${res.nodes}・人の跳び ${res.cands}・追手が跳べない ${res.flagged.length}（場所 ${groups.length}）`);
  console.log('n\t踏み切り\t→ 着地\t幅/高さの差\t追手の道のり（直に）');
  for (const G of groups) console.log([G.n, G.a.join(','), G.b.join(','), `${G.minAcross}〜${G.maxAcross}/${G.dy}`, `${G.zombie ?? '×'}（${G.direct}）`].join('\t'));
  if (errors.length) console.log('ページのエラー', errors.slice(0, 3));
})().catch(e => { console.error(e); process.exit(1); });
