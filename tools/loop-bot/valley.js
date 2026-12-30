// 谷くぐり（既定、wall-kicks.js の VALLEY）を回り続ける走者。撃たない・かわさない。先に tools/route-plans/valley-run.js を読ませる（下の例）。
//   TO=full … 道ぜんたい（屋上 → 大飛び → 西の塔）を通り、経路の網で屋上の東へ戻る／TO=short … 滑り台へ飛び込まず、坂を走って屋上へ戻る（いちばん短い輪）
//   TO=three … 谷の壁で降りて、石段で屋上へ戻る（12/28 の大きい一周）／:walk を付けると、技なしで同じ始めと終わりを往復する（比べる元）
//   輪が出ない間も止まらず、終点と始点を経路どおりに回る。戻りの走りは tools/loop-bot/wall-kicks.js と同じ物
//   PRE=tools/route-plans/valley-run.js TO=full SLOW=1 START='[9.6,8,-5,0]' node tools/loop-bot/run.cjs tools/loop-bot/valley.js live 8 normal
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, [mode, walk] = (window.__WEST || 'full').split(':'), START = [9.6, 8, -5], END = { full: [-31.6, 11.9, -9.6], short: [28.4, 11.6, -8], three: [35.6, 0, -4] }[mode], SKIP = { short: 'dive', three: 'valley.leap' }[mode], S = () => window.skyWallKicks;
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route([tx, ty, tz]) { const t = near(tx, ty, tz); if (t < 0) return null; const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null); let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null; const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); } return path; }
  // 戻りは、よじ登りで引っかからないよう、経路の線を走りの速さ 6 m/s・登り 3 m/s でなぞる（人より少し有利）。噛みつきは今までどおり当たる
  const V = window.__SLOW ? 5.2 : 6, UP = window.__SLOW ? 1.8 : 3;   // SLOW=1：人に近い遅さ（曲がり・よじ登りで失う分）
  function drive(path) { let left = 1 / 60; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[k] = false; while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / V, up > .5 ? h / V + up / UP : 0, .001), k = Math.min(1, left / T);
      if (window.skyBite?.locked) return;
      if (p.y - y > 1) {   // 高い所から降りる：点と点をまっすぐ結ぶと、軒の中を通って屋根の上へ押し戻され、同じ所に立ち続けた（12/30）。先に横へ出てから落ちる
        const go = Math.min(1, V * left / Math.max(h, 1e-6)), out = h < .35; c.onGround = !out; c.state = 'normal'; c.h = 1.75; c.vel.set(h > .01 ? (x - p.x) / h * V : 0, 0, h > .01 ? (z - p.z) / h * V : 0); if (h > .05) c.yaw = Math.atan2(-(x - p.x), -(z - p.z)); p.set(p.x + (x - p.x) * go, out ? Math.max(y, p.y - 11 * left) : p.y + .002, p.z + (z - p.z) * go); if (p.y <= y + .01) path.shift(); return; }
      c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = Math.atan2(-(x - p.x || c.vel.x), -(z - p.z || c.vel.z)); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  const R = { leg: 'line', laps: 0, t: 0, log: [] }; let path = null, P = null, to = null, all = 0;
  const go = leg => { R.leg = leg; R.t = 0; path = null; P = null; K.KeyW = false; to = leg === 'back' ? START : leg === 'out' ? END : null; };
  window.LOOP = { start() { R.laps = 0; R.log = []; all = 0; go(walk ? 'out' : 'line'); }, step() { R.t += 1 / 60; const p = c.pos;
      if (R.leg === 'line') { if (!P) { if (S().barred('bridge')) { go('out'); return; } P = VALLEY_RUN({ skip: SKIP, rest: .1, delay: () => .12 + Math.random() * .2 }); }
        P.tick(); if (P.done) { all++; R.log.push([P.done, P.marks.filter(m => /\./.test(m[0])).at(-1)?.[0], +R.t.toFixed(1)]); if (P.done === '通った' || SKIP && /bridgeBack.kick|valley.kick/.test(R.log.at(-1)[1])) R.laps++; go('back'); } else if (R.t > 40) go('back'); return; }
      if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(to); if (path) drive(path); else K.KeyW = true;
      if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.3 && Math.abs(p.y - to[1]) < 1.2 || R.t > 60) { R.log.push([R.leg, +R.t.toFixed(1)]); go(R.leg === 'out' ? 'back' : walk ? 'out' : 'line'); } }, get state() { return { leg: R.leg, laps: R.laps, tries: all, fail: null, log: R.log.slice(-8) }; } };
})();
