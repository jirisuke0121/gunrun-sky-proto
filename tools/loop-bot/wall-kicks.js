// 壁を 1 回蹴る道（?kicks=1、wall-kicks.js）を回り続ける走者。撃たない・かわさない。先に tools/wall-kicks/run.js を読ませる（下の例）。
//   TO='alley:0'（場所:入り方）… その道を通り、終わったら経路の網で始めの所へ走って戻る。輪が出ない間も、止まらずに終点と始点を経路どおりに回る
//   TO='alley:0:walk' … 技を使わず、始めと終わりを経路どおりに往復するだけ（比べる元）
//   TO='bridge+north+valley:0' … 並べた場所を順に回る一周（:walk で、技なしの同じ一周）
//   PRE=tools/wall-kicks/run.js TO=alley:0 QUERY='&kicks=1' START='[-1,4,17,0]' node tools/loop-bot/run.cjs tools/loop-bot/wall-kicks.js live 8 normal
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, [spots, way, walk] = (window.__WEST || 'alley:0').split(':'), RING = spots.split('+'); let turn = 0, spot = RING[0], W = WALL_KICK_WAYS[spot][+way || 0];
  const ENDS = { alley: [-28.1, 6.4, 2.7], tower: [27.3, 7.4, -19.5], window: [-11, 4, -12], cliff: [50, 5.5, 6.4], bridge: [27, 7.4, -16], north: [17, -3.5, -10], valley: [35.6, 0, -4] }, S = () => window.skyWallKicks;
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route([tx, ty, tz]) { const t = near(tx, ty, tz); if (t < 0) return null; const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null); let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null; const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); } return path; }
  // 戻りは、よじ登りで引っかからないよう、経路の線を走りの速さ 6 m/s・登り 3 m/s でなぞる（人より少し有利）。噛みつきは今までどおり当たる
  const V = window.__SLOW ? 5.2 : 6, UP = window.__SLOW ? 1.8 : 3;   // SLOW=1：人に近い遅さ（曲がり・よじ登りで失う分）
  function drive(path) { let left = 1 / 60; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[k] = false; while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / V, up > .5 ? h / V + up / UP : 0, .001), k = Math.min(1, left / T);
      if (window.skyBite?.locked) return; c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = Math.atan2(-(x - p.x || c.vel.x), -(z - p.z || c.vel.z)); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  const R = { leg: 'line', laps: 0, t: 0, log: [], fail: null }; let path = null, P = null, n = 0, to = null, all = 0;
  const go = leg => { if (leg === 'back') { turn = (turn + 1) % RING.length; spot = RING[turn]; W = WALL_KICK_WAYS[spot][+way || 0]; } R.leg = leg; R.t = 0; path = null; P = null; K.KeyW = false; to = leg === 'back' ? W[1] : leg === 'out' ? ENDS[spot] : null; };
  window.LOOP = { start() { R.laps = 0; R.log = []; all = 0; go(walk ? 'out' : 'line'); }, step() { R.t += 1 / 60; const p = c.pos;
      if (R.leg === 'line') { if (!P) { if (S().barred(spot)) { go('out'); return; } P = WALL_KICK_RUN({ spot, at: W[1], aim: W[2], ...W[3], tail: spot === 'window' ? 70 : 12, max: 9 }); }
        P.tick(); if (P.done) { all++; R.log.push([P.done, +R.t.toFixed(1)]); if (P.done === '着いた') R.laps++; go('back'); } return; }
      if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(to); if (path) drive(path); else K.KeyW = true;
      if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.3 && Math.abs(p.y - to[1]) < 1.2 || R.t > 60) { R.log.push([R.leg, +R.t.toFixed(1)]); go(R.leg === 'out' ? 'back' : walk ? 'out' : 'line'); } }, get state() { return { leg: R.leg, laps: R.laps, tries: all, fail: null, log: R.log.slice(-8) }; } };
})();
