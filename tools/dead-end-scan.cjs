// 袋小路（入口が 1 か所しかなく、そこを追手に塞がれると出られない所）を旧市街ぜんたいから洗い出す（12/08）。
//   node tools/dead-end-scan.cjs [クエリ] [出力.json]          例：node tools/dead-end-scan.cjs '' /tmp/dead-ends.json
//   PAGE=temple.html で寺。HOOKS=0 でフックを数えない。CELL=4（塞がれる広さ・m）、FAR=22（ここまで離れたら逃げ切りとみなす・m）。
// 元は追手の経路データ（__game.NAV：1 m 格子の足場点と、点どうしの動き）。人の動きだけを使う：
//   歩く・段・くぐる・よじ登る（3.25 m まで。3.25〜3.6 m は追手だけ）・はしご・取っ手・跳び移る・跳び降りる、
//   と仕掛け（ジップ・跳ね台・振り子の綱・窓破り・爆風樽・鉄棒・塔の筒・フック）。緊急退避は数えない（地図の形を見るため）。
//   網に無い人だけの動き（縁から走って跳ぶ・スライディングでくぐる）も足す（12/08 夜。HUMAN=0 で数えない。docs/DEAD_ENDS_2026-12-08.md 8 章）。
// 決め方：足場点を「同じ床 × CELL m 四方の升」にまとめ、ある升から FAR m 離れた所まで、升を共有しない道が 2 本あるか（最大流）。
//   1 本しか無い＝出る道がぜんぶ 1 つの升（CELL m 四方）を通る＝そこに追手が 1〜2 体いれば詰む。その升を「口」、口の内側を「袋」と呼ぶ。
//   升の境目で口が 2 つに割れて見逃さないよう、升の位置を半分ずらして 2 回数え、どちらかで 1 本なら袋とする。
const fs = require('fs'), path = require('path');
const { open } = require('./temple/harness.cjs');
const query = process.argv[2] ?? '', out = process.argv[3] || '/tmp/dead-ends.json';
const PAGE = process.env.PAGE || 'index.html', CELL = +(process.env.CELL || 4), FAR = +(process.env.FAR || 22), HUMAN_CLIMB = 3.25, STEP = .45;
(async () => {
  const { page, close } = await open({ page: PAGE, query, port: 8971, difficulty: 'normal' });
  const raw = await page.evaluate(() => {
    const g = __game, r = v => Math.round(v * 100) / 100, W = window;
    const nodes = g.NAV.nodes.map(n => [r(n.x), r(n.y), r(n.z)]);
    const edges = g.NAV.E.filter(e => e.to != null && e.to >= 0).map(e => [e.from, e.to, e.kind, r(e.climb || 0), e.hang ? 1 : 0, e.gap ? 1 : 0, r(e.len || 0), r(e.fall || 0)]);
    const U = __skyInternals.U, speeds = { sprint: U.sprintSpeed, jumpVel: U.jumpVel, gravity: U.gravity, ladder: U.ladderSpeed, mantle: U.mantleReach };
    const sp = [];
    for (const z of g.ZIPS || []) sp.push({ kind: 'zip', a: z.a, b: z.b });
    for (const p of W.SKY_JUMP_PADS || []) sp.push({ kind: 'pad', a: p.at, b: p.land });
    // フック：ゲームの逃げ道の計算（index.html の Ya）と同じ決まり＝足場点の目の高さ（+1.62 m）から 2.5〜hookRange m・的まで見通せる点から引ける
    const hookLinks = [], NV = g.NAV.nodes, I = __skyInternals;
    for (const h of g.HOOKS || []) { let t = -1, bd = 1e9; for (const e of NV) { if (e.y > h[1] - .3 || e.y < h[1] - 4.5) continue; const d = Math.hypot(e.x - h[0], e.z - h[2]); if (d < bd) { bd = d; t = e.id; } }
      if (t < 0 || bd > 3) continue;
      for (const e of NV) { const i = e.x, y = e.y + 1.62, z = e.z, a = Math.hypot(h[0] - i, h[1] - y, h[2] - z); if (a < 2.5 || a > I.U.hookRange || e.id === t) continue;
        if (!I.raycast(i, y, z, (h[0] - i) / a, (h[1] - y) / a, (h[2] - z) / a, a - .6)) hookLinks.push([e.id, t]); } }
    for (const st of W.SKY_ROPE_STATIONS?.STATIONS || []) sp.push({ kind: 'rope', a: [st.px, st.py, st.pz], b: [st.px + st.dx * st.land.end, st.land.f, st.pz + st.dz * st.land.end] });
    const D = W.SKY_WINDOW_DIVE; if (D) sp.push({ kind: 'dive', a: [(D.PAD.minX + D.PAD.maxX) / 2, D.PAD.y, (D.PAD.minZ + D.PAD.maxZ) / 2], b: [D.WINDOW.maxX + 1, 4, (D.WINDOW.minZ + D.WINDOW.maxZ) / 2] });
    for (const b of W.skyBlastBarrels?.barrels || []) sp.push({ kind: 'barrel', a: [b.x, b.y + 1.1, b.z], b: b.land });
    const C = W.skyOldTownSwingCourse; if (C) for (const rt of C.routes || []) sp.push({ kind: 'bar', a: rt.approach, b: rt.exit });
    const TT = W.SKY_TOWER_TUNNEL; if (TT) sp.push({ kind: 'tunnel', a: [TT.XT + 2, TT.YT + .5, (TT.Z0 + TT.Z1) / 2], b: [-19, 6.4, (TT.Z0 + TT.Z1) / 2] });
    // 経路の網に無い人の動き（12/08 夜）：網は追手のための物なので、人だけの動きが抜けている。
    //   跳ぶ（jump）：縁から走って跳んで、向かいの床（同じ高さ〜1.2 m 上、6 m 下まで）へ着く。tools/zombie-gaps.cjs と同じ決め方で、
    //     届く距離の余裕は取らない（実ゲームでは縁で押せば 4 m の隙間を両向きに越えた。網の跳びの辺は点から点の長さなので、隙間より 2 m 長い）。
    //   くぐる（slide）：走っていて、立った高さ（1.7 m）では通れず、スライディングの高さ（0.9 m）なら通れる所（ゲームは自動で滑る）。
    const humanJumps = [], slides = [];
    { const NN = g.NAV, cols = NN.cols, nj = NN.nj, ni = NN.ni, RUN = 6, JUMP = 7.2, G = 20, UP = 1.2, DOWN = 6, SLIDE_H = .9;
      const tops = (x, z) => g.near(x, z, x, z).filter(b => !b.off && b.type !== 'mono' && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY - b.minY > .04).map(b => b.maxY);
      const sameAt = (x, z, y) => tops(x, z).some(t => Math.abs(t - y) < .45);
      const nodeNear = (x, y, z) => { let best = -1, bd = 1e9; const i0 = Math.round(x - NN.x0), j0 = Math.round(z - NN.z0);
        for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (i < 0 || j < 0 || i >= ni || j >= nj) continue;
          for (const id of cols[i * nj + j]) { const n = NV[id]; if (Math.abs(n.y - y) > .3) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = id; } } }
        return bd < .9 ? best : -1; };
      const reach = dy => { const disc = JUMP * JUMP - 4 * (G / 2) * dy; return disc < 0 ? 0 : RUN * (JUMP + Math.sqrt(disc)) / G; };
      const edgeNode = n => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = n.i + a, j = n.j + b;
        const c = i >= 0 && j >= 0 && i < ni && j < nj ? cols[i * nj + j] : null; if (!c || !c.some(id => Math.abs(NV[id].y - n.y) < .5)) return true; } return false; };
      const seen = new Set();
      for (const A of NV) {
        if (edgeNode(A)) for (let k = 0; k < 16; k++) {
          const ang = k * Math.PI / 8, dx = Math.cos(ang), dz = Math.sin(ang);
          let s = 0; while (s < 2.5 && sameAt(A.x + dx * (s + .1), A.z + dz * (s + .1), A.y)) s += .1;
          if (s >= 2.5) continue;
          let blocked = false; for (let u = .1; u <= s + .001; u += .1) if (!g.freeAt(A.x + dx * u, A.y + .05, A.z + dz * u, .3, 1.7)) { blocked = true; break; }
          if (blocked) continue;
          let gapFloor = null, gap = 0, land = null;
          for (let q = s + .1; q <= s + 6.6; q += .1) {
            const x = A.x + dx * q, z = A.z + dz * q, all = tops(x, z);
            if (all.some(t => t > A.y + UP && t - 1.7 < A.y + UP)) break;
            const hit = Math.max(-99, ...all.filter(t => t <= A.y + UP));
            if (gapFloor === null) gapFloor = hit;
            if (hit > gapFloor + .45 && hit >= A.y - DOWN) { if (gap >= .5) land = { q, y: hit }; break; }
            gapFloor = Math.max(gapFloor, Math.min(hit, gapFloor + .45)); gap += .1;
          }
          if (!land) continue;
          const dy = land.y - A.y, across = land.q - s;
          if (dy > -.45 && dy < .45 && across < 1.2) continue;
          if (across > reach(dy)) continue;
          const lx = A.x + dx * (land.q + .5), lz = A.z + dz * (land.q + .5);
          if (Math.abs(Math.max(-99, ...tops(lx, lz).filter(t => t <= A.y + UP)) - land.y) > .05) continue;
          const B = nodeNear(lx, land.y, lz); if (B < 0 || B === A.id) continue;
          const T = (JUMP + Math.sqrt(Math.max(0, JUMP * JUMP - 2 * G * dy))) / G, sx = A.x + dx * s, sz = A.z + dz * s;
          let free = true;
          for (let f = .05; f < .98; f += .05) { const t = T * f, h = A.y + JUMP * t - G / 2 * t * t;
            if (!g.freeAt(sx + dx * (t * RUN), Math.max(h, Math.min(A.y, land.y)) + .05, sz + dz * (t * RUN), .3, 1.7)) { free = false; break; } }
          if (!free) continue;
          const key = A.id + '>' + B; if (seen.has(key)) continue; seen.add(key); humanJumps.push([A.id, B, r(across), r(dy)]);
        }
        // くぐる：軸の 4 方向に 1〜4 m 先の同じ高さの点
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = 1; d <= 4; d++) {
          const B = nodeNear(A.x + dx * d, A.y, A.z + dz * d); if (B < 0 || Math.abs(NV[B].y - A.y) > .05) continue;
          let low = false, ok = true;
          for (let u = .1; u < d; u += .1) { const x = A.x + dx * u, z = A.z + dz * u;
            if (!sameAt(x, z, A.y) || !g.freeAt(x, A.y + .05, z, .3, SLIDE_H)) { ok = false; break; }
            if (!g.freeAt(x, A.y + .05, z, .3, 1.7)) low = true; }
          if (ok && low) { slides.push([A.id, B]); break; }
          if (!ok) break;
        }
      }
    }
    const spawns = (g.SPAWNS || g.spawnPoints || []).map(p => [r(p.x), r(p.y), r(p.z)]);
    return { nodes, edges, sp, spawns, speeds, hookLinks, humanJumps, slides };
  });
  await close();
  const { nodes, edges } = raw, N = nodes.length;
  // 床のかたまり（歩いて段差 0.45 m 以下で行き来できる点）
  const P = nodes.map((_, i) => i), find = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  for (const [a, b, k] of edges) if (k <= 3 && Math.abs(nodes[a][1] - nodes[b][1]) <= STEP) { const x = find(a), y = find(b); if (x !== y) P[x] = y; }
  const floor = nodes.map((_, i) => find(i));
  // 人の動き（点 → 点）。追手だけの動き（3.25〜3.6 m のよじ登り）は別に持つ
  const hum = Array.from({ length: N }, () => []), zonly = [];
  for (const [a, b, k, climb] of edges) { const dy = nodes[b][1] - nodes[a][1];
    if (k === 1 && dy > HUMAN_CLIMB + .01) { zonly.push([a, b]); continue; } hum[a].push(b); }
  const nearest = (p, maxD = 3.5) => { let best = -1, bd = 1e9; for (let i = 0; i < N; i++) { const n = nodes[i], d = Math.hypot(n[0] - p[0], (n[1] - p[1]) * 1.5, n[2] - p[2]); if (d < bd) { bd = d; best = i; } } return bd < maxD ? best : -1; };
  const gadget = [];
  for (const s of raw.sp) {
    if (!s.a || !s.b) continue; const a = nearest(s.a), b = nearest(s.b); if (a >= 0 && b >= 0 && a !== b) { hum[a].push(b); gadget.push([a, b, s.kind]); } }
  // 網に無い人の動き（跳ぶ・くぐる）。HUMAN=0 で数えない（12/08 夜より前の数え方）
  if (process.env.HUMAN !== '0') {
    for (const [a, b] of raw.humanJumps) { hum[a].push(b); gadget.push([a, b, 'jump']); }
    for (const [a, b] of raw.slides) { hum[a].push(b); gadget.push([a, b, 'slide']); }
  }
  // HOOKS=0：フックを数えない（フックに気づかない・狙えない人には、フックでしか出られない所も袋）
  if (process.env.HOOKS !== '0') for (const [a, b] of raw.hookLinks) if (floor[a] !== floor[b]) { hum[a].push(b); gadget.push([a, b, 'hook']); }
  // 升
  const scan = (off, bad) => {
    const key = i => floor[i] + ':' + Math.floor((nodes[i][0] + off) / CELL) + ':' + Math.floor((nodes[i][2] + off) / CELL);
    const ids = new Map(), cellOf = new Int32Array(N), cells = [];
    for (let i = 0; i < N; i++) { const k = key(i); if (!ids.has(k)) { ids.set(k, cells.length); cells.push({ nodes: [], x: 0, y: 0, z: 0 }); } const c = ids.get(k); cellOf[i] = c; cells[c].nodes.push(i); }
    for (const c of cells) { for (const i of c.nodes) { c.x += nodes[i][0]; c.y += nodes[i][1]; c.z += nodes[i][2]; } c.x /= c.nodes.length; c.y /= c.nodes.length; c.z /= c.nodes.length; }
    const M = cells.length, out = Array.from({ length: M }, () => new Set());
    for (let a = 0; a < N; a++) for (const b of hum[a]) if (cellOf[a] !== cellOf[b]) out[cellOf[a]].add(cellOf[b]);
    const adj = out.map(s => [...s]);
    // 升 s から FAR m 離れた升まで、升を共有しない道の本数（2 で打ち切り）。升を「入り」「出」に分けて容量 1
    const res = [];
    for (let s = 0; s < M; s++) {
      const S = cells[s], far = new Uint8Array(M); let anyFar = false;
      for (let c = 0; c < M; c++) if (Math.hypot(cells[c].x - S.x, cells[c].z - S.z) >= FAR && !cells[c].nodes.every(i => bad.has(i))) { far[c] = 1; anyFar = true; }
      if (!anyFar) { res.push({ s, flow: 0, pocket: [s] }); continue; }
      // 流れ：inner[c]（入り→出 を使った）、edgeFlow（出 c → 入り d）
      const used = new Uint8Array(M), flowE = new Map(); let flow = 0, lastSeen = null;
      for (let it = 0; it < 2; it++) {
        // 残りの網で BFS。状態 = 升 × (0 入り / 1 出)
        const prev = new Map(), q = [[s, 1]]; prev.set(s * 2 + 1, -1); let hit = -1;
        while (q.length && hit < 0) { const [u, side] = q.shift(), ku = u * 2 + side;
          const push = (v, sv) => { const kv = v * 2 + sv; if (prev.has(kv)) return; prev.set(kv, ku); q.push([v, sv]); };
          if (side === 1) { // 出 → 隣の入り（流れが無い辺）／ 入りへ戻る（自分の升を流れが通っていれば、入り→出 を逆に）
            for (const v of adj[u]) if (!flowE.has(u + '>' + v)) { if (far[v]) { prev.set(v * 2, ku); hit = v; break; } push(v, 0); }
            if (hit >= 0) break; if (u !== s && used[u]) push(u, 0);
          } else { // 入り → 出（使っていなければ）／ 流れの来た辺を逆に戻る
            if (!used[u]) push(u, 1);
            for (const [k] of flowE) { const [a, b] = k.split('>').map(Number); if (b === u) push(a, 1); }
          } }
        if (hit < 0) { lastSeen = prev; break; }
        // 道を流す
        let k = hit * 2; while (true) { const pk = prev.get(k); if (pk === -1 || pk == null) break; const [u, su] = [pk >> 1, pk & 1], [v, sv] = [k >> 1, k & 1];
          if (u === v) { if (su === 0 && sv === 1) used[u] = 1; else if (su === 1 && sv === 0) used[u] = 0; }
          else if (su === 1 && sv === 0) { if (flowE.has(v + '>' + u)) flowE.delete(v + '>' + u); else flowE.set(u + '>' + v, 1); }
          else if (su === 0 && sv === 1) { flowE.delete(v + '>' + u); }
          k = pk; }
        flow++;
      }
      if (flow >= 2) { res.push({ s, flow }); continue; }
      // 1 本（か 0 本）：残りの網で s から届く升＝袋。入りに届いて出に届かない升＝口
      const reach = new Set(), mouth = [];
      if (lastSeen) { for (const k of lastSeen.keys()) reach.add(k >> 1); for (const c of reach) if (lastSeen.has(c * 2) && !lastSeen.has(c * 2 + 1) && c !== s) mouth.push(c); }
      res.push({ s, flow, pocket: [...reach].filter(c => !mouth.includes(c)), mouth });
    }
    return { cells, cellOf, res };
  };
  // 遠くの升が、それ自体が袋の中なら逃げ切りに数えない（長い行き止まりの道の先へ逃げても詰む）。袋が増えなくなるまでくり返す
  let trapped = new Map(); // 点 → { mouth:[x,y,z], flow }
  for (let round = 0; round < 6; round++) {
    const bad = new Set(trapped.keys()), next = new Map();
    for (const T of [scan(0, bad), scan(CELL / 2, bad)]) for (const r of T.res) if (r.flow < 2) {
      const m = r.mouth?.length ? T.cells[r.mouth[0]] : null;
      for (const i of T.cells[r.s].nodes) if (!next.has(i)) next.set(i, { flow: r.flow, mouth: m ? [m.x, m.y, m.z] : null, round }); }
    console.log(`くり返し ${round + 1}：袋の中の点 ${next.size}`);
    const same = next.size === trapped.size; trapped = next; if (same) break; }
  // 袋ごとにまとめる：口が近い（3 m）点どうし
  const groups = [];
  for (const [i, t] of trapped) {
    let g = groups.find(g => t.mouth && g.mouth && Math.hypot(g.mouth[0] - t.mouth[0], g.mouth[2] - t.mouth[2]) < 3 && Math.abs(g.mouth[1] - t.mouth[1]) < 1.5) || (!t.mouth && groups.find(g => !g.mouth && g.nodes.some(j => Math.hypot(nodes[j][0] - nodes[i][0], nodes[j][2] - nodes[i][2]) < 2.5)));
    if (!g) groups.push(g = { mouth: t.mouth, flow: t.flow, nodes: [] }); g.nodes.push(i); }
  const inSet = g => new Set(g.nodes);
  const rows = groups.map(g => {
    const S = inSet(g), ys = g.nodes.map(i => nodes[i][1]), xs = g.nodes.map(i => nodes[i][0]), zs = g.nodes.map(i => nodes[i][2]);
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cz = zs.reduce((a, b) => a + b, 0) / zs.length;
    const depth = g.mouth ? Math.max(...g.nodes.map(i => Math.hypot(nodes[i][0] - g.mouth[0], nodes[i][2] - g.mouth[2]))) : 0;
    // 入る道：袋の外 → 中（人）、追手だけ（3.25〜3.6 m）、仕掛け（人の一方通行）。出る道：中 → 外
    const ins = new Set(), outs = new Set(), zin = new Set(), gin = new Set(), downsIn = new Set();
    for (let a = 0; a < N; a++) for (const b of hum[a]) { if (!S.has(a) && S.has(b)) { ins.add(a); if (nodes[a][1] - nodes[b][1] > 1) downsIn.add(a); } if (S.has(a) && !S.has(b)) outs.add(b); }
    for (const [a, b] of zonly) if (!S.has(a) && S.has(b)) zin.add(a);
    for (const [a, b, k] of gadget) if (!S.has(a) && S.has(b)) gin.add(k);
    const onFloors = [...new Set(g.nodes.map(i => floor[i]))].length;
    return { mouth: g.mouth?.map(v => +v.toFixed(1)) || null, flow: g.flow, area: g.nodes.length, y: [Math.min(...ys), Math.max(...ys)], center: [+cx.toFixed(1), +cz.toFixed(1)],
      box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], depth: +depth.toFixed(1), floors: onFloors,
      humanIn: ins.size, dropIn: downsIn.size, zombieOnlyIn: zin.size, gadgetIn: [...gin], humanOut: outs.size, nodes: g.nodes };
  }).filter(r => r.area >= 6).sort((a, b) => b.area * Math.max(1, b.depth) - a.area * Math.max(1, a.depth));
  fs.writeFileSync(out, JSON.stringify({ query, page: PAGE, CELL, FAR, nodes, rows, hum, gadget, edges, speeds: raw.speeds, floor }));
  console.log(`${PAGE}${query} 足場点 ${N}・袋の中の点 ${trapped.size}（${(trapped.size / N * 100).toFixed(1)}%）・袋 ${rows.length} 個（6 ㎡ 以上）`);
  for (const [k, r] of rows.entries()) console.log(`#${k + 1} ${r.area}㎡ 高さ ${r.y[0]}〜${r.y[1]} m 中心 (${r.center}) 口 ${r.mouth ? '(' + r.mouth + ')' : 'なし（遠くへ出られない）'} 奥行き ${r.depth} m・床 ${r.floors}・入る道 人 ${r.humanIn}（跳び降りて入る ${r.dropIn}）追手だけ ${r.zombieOnlyIn} 仕掛け [${r.gadgetIn}]`);
})().catch(e => { console.error(e); process.exit(1); });
