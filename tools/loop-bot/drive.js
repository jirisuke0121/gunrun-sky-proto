// 回り続ける走者の「戻りの走り」（12/30 に 1 つにまとめた。wall-kicks.js・valley.js・valley-mix.js が使う）。run.cjs が、いつも先に読む。
//   const { route, drive } = LOOP_DRIVE(); path = route([x, y, z]); 毎コマ drive(path)。path が空になったら引き直す。
//   平らな所・階段は、本物の入力（次の点へ向いて前へ倒す）で 6 m/s。よじ登る・すき間を跳ぶ・下へ降りる所は、決まった線と時間でなぞる（登り 3 m/s・横 6 m/s・跳びは弧）。噛みつきは今までどおり当たる。SLOW=1 は人に近い遅さ（5.2・1.8 m/s）。
//   出力の warps＝1.2 秒進めずに次の点へ置いた回数・still＝1 m も動かなかった一番長い秒（噛まれている間を除く）。**warps が多い・still が 2 秒より長い回の数字は使わない**（立ち往生した走者は、長く持ったようにも、すぐ捕まったようにも見える）。
//   前の作りの間違い（どれも、数字だけ見ると「長く持つ」「すぐ捕まる」に見えた）：
//     位置と速さを両方書く → 本編がもう 1 歩分進めて 9〜10 m/s 出る／体が入らない所へ書く → 本編が屋根の上へ乗せる・壁の中で宙に止まる／跳ぶ間の高さを毎コマ少しずつ失う → 向こう岸の縁に届かず通りへ落ちる
//   ほかの走者（wall-run.js・town-*.js）は、まだ前の作り。**そちらの「2 分持った回」は、人より速い走者の数字＝多めに出る。**
window.LOOP_DRIVE = () => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, V = window.__SLOW ? 5.2 : 6, UP = window.__SLOW ? 1.8 : 3, HOP = .9;
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  // 経路の点には、上に薄い板が載っていて体の入らない物がある（追手は 1 歩で板の上へ上がる）。その柱で、0.45 m 上までの、体の入る床に直す
  const fits = (X, Y, Z) => I.oe(X, Y + .02, Z, c.r + .01, 1.75), lift = q => g.st(q.x, q.z).find(v => v > q.y - .05 && v < q.y + .45 && fits(q.x, v, q.z)) ?? q.y;
  // 道：[x, y, z, kind, 長さ, 高さの差, 始まりの x, y, z]。3.25 m より高いよじ登り・4.6 m より長い跳び・取っ手・はしごは使わない
  function route([tx, ty, tz]) {
    const t = near(tx, ty, tz); if (t < 0) return null; const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null); const s = near(c.pos.x, c.pos.y, c.pos.z); if (s < 0) return null; const path = []; let n = s, guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n], kind = 0; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; kind = e.kind; } } if (best < 0) break; const a = NAV.nodes[n], b = NAV.nodes[best]; n = best; const ya = lift(a), yb = lift(b); path.push([b.x, yb, b.z, kind, Math.hypot(b.x - a.x, b.z - a.z), yb - ya, a.x, ya, a.z]); }
    const q = NAV.nodes[s], off = Math.hypot(q.x - c.pos.x, q.z - c.pos.z); if (path.length && traced(path[0]) && off > .3) path.unshift([q.x, lift(q), q.z, 0, off, lift(q) - c.pos.y, c.pos.x, c.pos.y, c.pos.z]);   // 最初が登る・跳ぶ線なら、先にその始まりの点へ寄る
    return path; }
  const traced = q => q[3] === 6 || q[3] === 7 || (q[3] === 1 || q[3] === 2) && (q[5] > .6 || q[5] < -1);
  let warps = 0, still = 0, longest = 0, rest = null, gap = Infinity, idle = 0, aim = null, line = null;
  const reset = () => { warps = 0; still = longest = 0; rest = aim = line = null; };
  // なぞる線：区間（終わりの点・秒）を並べた物。跳びは弧（頂点 0.9 m）
  function begin([x, y, z, kind, , dy, sx, sy, sz]) { const p = c.pos, legs = [], go = (to, sec, hop = 0) => legs.push({ to, sec: Math.max(sec, 1 / 60), hop }), flat = Math.hypot(x - sx, z - sz) / V, d0 = Math.hypot(sx - p.x, sz - p.z);
    if (d0 > .05) go([sx, p.y, sz], d0 / V); if (kind === 6) go([x, y, z], flat, HOP); else if (dy > 0) { go([sx, y, sz], dy / UP); go([x, y, z], flat); } else go([x, Math.max(p.y, sy), z], flat);   // 降りる所は、真上まで出てから本編に落とさせる
    return { legs, at: 0, t: 0, from: [p.x, p.y, p.z], was: [p.x, p.y, p.z], fall: kind !== 6 && dy <= 0 }; }
  // 1 コマ進める：体が入る所だけに置く（入らない間は、時間だけ使って最後に入れた所で待つ）。置くのは 1 歩手前で、速さを渡して残りの 1 歩を本編に進めさせる（町の一周を数える処理が、向きと速さを見る）
  function trace() { const L = line, q = L.legs[L.at]; L.t = Math.min(q.sec, L.t + 1 / 60); const k = L.t / q.sec, X = L.from[0] + (q.to[0] - L.from[0]) * k, Z = L.from[2] + (q.to[2] - L.from[2]) * k, Y = L.from[1] + (q.to[1] - L.from[1]) * k + 4 * q.hop * k * (1 - k), vx = (q.to[0] - L.from[0]) / q.sec, vz = (q.to[2] - L.from[2]) / q.sec;
    c.onGround = false; c.airT = 0; c.edgeJump = false; c.state = 'normal'; c.h = 1.75;
    if (fits(X, Y, Z)) { L.was = [X, Y, Z]; c.vel.set(vx, 0, vz); c.pos.set(X - vx / 60, Y + .001, Z - vz / 60); } else { c.vel.set(0, 0, 0); c.pos.set(L.was[0], L.was[1] + .001, L.was[2]); }
    if (k < 1) return false; L.from = q.to.slice(); L.t = 0; return ++L.at >= L.legs.length; }
  function drive(path) {
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[k] = false; const p = c.pos; if (window.skyBite?.locked) { rest = line = null; return; }
    if (!rest || Math.hypot(p.x - rest.x, p.y - rest.y, p.z - rest.z) > 1) { rest = { x: p.x, y: p.y, z: p.z }; still = 0; } else longest = Math.max(longest, still += 1 / 60);
    if (!path) { K.KeyW = true; return; }
    if (line && (!path.length || line.path !== path || Math.hypot(p.x - line.was[0], p.y - line.was[1], p.z - line.was[2]) > .8)) { line = null; path.length = 0; }   // 噛まれて飛ばされた：道を引き直す
    if (!path.length) return;
    if (!line) while (path.length > 1 && Math.hypot(path[0][0] - p.x, path[0][2] - p.z) < .45 && Math.abs(path[0][1] - p.y) < .5) path.shift();
    const a = path[0], [x, y, z, , len, dy] = a, h = Math.hypot(x - p.x, z - p.z); c.yaw = Math.atan2(-(x - p.x), -(z - p.z));
    if (!line) { if (h < .25 && Math.abs(y - p.y) < .3) { path.shift(); return; } if (h > Math.max(3.2, len + 1.6) || y - p.y > Math.max(0, dy) + 1.5 && c.onGround) { path.length = 0; return; }   // 押された・下へ落ちた：道を引き直す
      if (aim !== a) { aim = a; gap = Infinity; idle = 0; } if (h < gap - .05) { gap = h; idle = 0; } else idle += 1 / 60;
      if (traced(a) && c.onGround && Math.abs(p.y - a[7]) < .5 && Math.hypot(p.x - a[6], p.z - a[8]) < .6) { line = begin(a); line.path = path; } }
    if (line) { if (trace()) { if (line.fall && fits(x, p.y, z)) { p.x = x; p.z = z; c.vel.set(0, 0, 0); } else if (!line.fall && Math.hypot(x - line.was[0], y - line.was[1], z - line.was[2]) > .3) { p.set(x, y + .02, z); c.vel.set(0, 0, 0); warps++; } line = null; path.shift(); } return; }   // 終わりまで体が入らなかった：置いて数える
    if (traced(a) && !c.onGround) { c.vel.x = c.vel.z = 0; idle = 0; return; }   // 真下へ落ちている間
    K.KeyW = true; if (idle > 1.2) { p.set(x, y + .02, z); c.vel.set(0, 0, 0); warps++; path.shift(); } }
  return { route, drive, reset, get warps() { return warps; }, get still() { return +longest.toFixed(1); } };
};
