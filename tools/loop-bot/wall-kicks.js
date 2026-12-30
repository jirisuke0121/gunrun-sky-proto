// 壁を 1 回蹴る道（?kicks=1、wall-kicks.js）を回り続ける走者。撃たない・かわさない。先に tools/wall-kicks/run.js を読ませる（下の例）。
//   TO='alley:0'（場所:入り方）… その道を通り、終わったら経路の網で始めの所へ走って戻る。輪が出ない間も、止まらずに終点と始点を経路どおりに回る
//   TO='alley:0:walk' … 技を使わず、始めと終わりを経路どおりに往復するだけ（比べる元）
//   TO='bridge+north+valley:0' … 並べた場所を順に回る一周（:walk で、技なしの同じ一周）
//   PRE=tools/wall-kicks/run.js TO=alley:0 QUERY='&kicks=1' START='[-1,4,17,0]' node tools/loop-bot/run.cjs tools/loop-bot/wall-kicks.js live 8 normal
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, [spots, way, walk] = (window.__WEST || 'alley:0').split(':'), RING = spots.split('+'); let turn = 0, spot = RING[0], W = WALL_KICK_WAYS[spot][+way || 0];
  const ENDS = { alley: [-28.1, 6.4, 2.7], tower: [27.3, 7.4, -19.5], window: [-11, 4, -12], cliff: [50, 5.5, 6.4], bridge: [27, 7.4, -16], north: [17, -3.5, -10], valley: [35.6, 0, -4], valleyBack: [16, -3.5, -10.6] }, S = () => window.skyWallKicks;
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route([tx, ty, tz]) { const t = near(tx, ty, tz); if (t < 0) return null; const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null); let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null; const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n], kind = 0; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; kind = e.kind; } } if (best < 0) break; const a = NAV.nodes[n], b = NAV.nodes[best]; n = best; path.push([b.x, b.y, b.z, kind, Math.hypot(b.x - a.x, b.z - a.z)]); } return path; }
  // 戻りの走り。平らな所・階段は本物の入力（次の点へ向いて前へ倒す）で走り、よじ登る所は経路の線を 3 m/s で、すき間を跳ぶ・下へ降りる所は 6 m/s でなぞる（降りる先の真上まで出てから落ちる）。噛みつきは今までどおり当たる
  //   12/30 まで全部を位置の書き換えでなぞっていて、壁の角に 2 cm でも重なると本編が体を屋根の上へ乗せ、そこで 60 秒立ち往生していた（谷だけの輪の「12 回中 5 回」は、その数字だった）。
  //   同日その 2：3.2 m より遠い点を「噛まれて押された」と読んで道を引き直していたので、それより長い跳びの線（東の塔の下など）の前で 60 秒立っていた。線の長さと比べる。
  const V = window.__SLOW ? 5.2 : 6, UP = window.__SLOW ? 1.8 : 3; let gap = Infinity, idle = 0, aim = null;   // SLOW=1：人に近い遅さ（よじ登りで失う分）
  function drive(path) { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[k] = false; const p = c.pos; if (window.skyBite?.locked || !path.length) return;
    while (path.length > 1 && Math.hypot(path[0][0] - p.x, path[0][2] - p.z) < .45 && Math.abs(path[0][1] - p.y) < .5) path.shift();
    const [x, y, z, kind, len] = path[0], h = Math.hypot(x - p.x, z - p.z), up = y - p.y; if (h < .25 && Math.abs(up) < .3) { path.shift(); return; } if (h > Math.max(3.2, len + 1.6)) { path.length = 0; return; }   // 噛まれて押された：道を引き直す
    if (aim !== path[0]) { aim = path[0]; gap = Infinity; idle = 0; } if (h < gap - .05) { gap = h; idle = 0; } else idle += 1 / 60;
    c.yaw = Math.atan2(-(x - p.x), -(z - p.z));
    if (up > .6 && c.onGround || c.climbing === aim) { c.climbing = aim; const T = Math.max(h / V + up / UP, .001), k = Math.min(1, 1 / 60 / T); c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + up * k + .001, p.z + (z - p.z) * k); c.onGround = true; c.state = 'normal'; c.h = 1.75; if (k >= 1 || up < .05) { p.y = Math.max(p.y, y); c.climbing = null; path.shift(); } return; }
    c.climbing = null;
    if ((kind === 6 || kind === 7) && h > .05) { const k = Math.min(1, V / 60 / h); c.vel.set((x - p.x) / h * V, 0, (z - p.z) / h * V); p.set(p.x + (x - p.x) * k, kind === 6 ? p.y + up * k + .001 : p.y + .001, p.z + (z - p.z) * k); c.onGround = true; c.state = 'normal'; c.h = 1.75; if (k >= 1) { c.vel.set(0, 0, 0); if (kind === 6) path.shift(); } return; }
    if (kind === 7 && !c.onGround) { c.vel.x = c.vel.z = 0; idle = 0; return; }   // 真下へ落ちている間
    K.KeyW = true; if (idle > 1.2) { p.set(x, y + .02, z); c.vel.set(0, 0, 0); R.warps = (R.warps || 0) + 1; path.shift(); } }   // 1.2 秒進めなければ次の点へ置く（warps：回数が多ければ、その数字は使わない）
  const R = { leg: 'line', laps: 0, t: 0, log: [], fail: null }; let path = null, P = null, n = 0, to = null, all = 0;
  const go = leg => { if (leg === 'back') { turn = (turn + 1) % RING.length; spot = RING[turn]; W = WALL_KICK_WAYS[spot][+way || 0]; } R.leg = leg; R.t = 0; path = null; P = null; K.KeyW = false; to = leg === 'back' ? W[1] : leg === 'out' ? ENDS[spot] : null; };
  window.LOOP = { start() { R.laps = 0; R.log = []; R.warps = 0; all = 0; go(walk ? 'out' : 'line'); }, step() { R.t += 1 / 60; const p = c.pos;
      if (R.leg === 'line') { if (!P) { if (S().barred(spot)) { go('out'); return; } P = WALL_KICK_RUN({ spot, at: W[1], aim: W[2], ...W[3], tail: spot === 'window' ? 70 : 12, max: 9 }); }
        P.tick(); if (P.done) { all++; R.log.push([P.done, +R.t.toFixed(1)]); if (P.done === '着いた') R.laps++; go('back'); } return; }
      if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(to); if (path) drive(path); else K.KeyW = true;
      if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.3 && Math.abs(p.y - to[1]) < 1.2 || R.t > 60) { R.log.push([R.leg, +R.t.toFixed(1)]); go(R.leg === 'out' ? 'back' : walk ? 'out' : 'line'); } }, get state() { return { leg: R.leg, laps: R.laps, tries: all, fail: null, warps: R.warps || 0, log: R.log.slice(-8) }; } };
})();
