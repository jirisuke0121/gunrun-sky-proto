// 町の道を全部つなぐ一周：谷くぐり → 大飛び → 西の塔 → 中央屋上 → （谷くぐりが待ちの間は）登る道 → 東の塔 → つながる道 → 中央屋上 → …。撃たない・かわさない。
//   どちらも待ちの間は、止まらずに東の外側の床と屋上を経路どおりに走って回る。TO=nov で、谷くぐりを使わない同じ一周（比べる元）・TO=late50 で、谷くぐりを 50 秒まで取っておく（いちばん長く持つ順番を探す）・TO=keep45 で、どちらの道も 45 秒まで使わない
//   PRE=tools/route-plans/valley-run.js,tools/town-line/ring.js,tools/town-line/east.js SLOW=1 START='[9.6,8,-5,0]' node tools/loop-bot/run.cjs tools/loop-bot/valley-mix.js live 16 normal
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, NO = window.__WEST === 'nov', KEEP = +(/^keep(\d+)/.exec(window.__WEST) || [])[1] || 0, LATE = KEEP || +(/^late(\d+)/.exec(window.__WEST) || [])[1] || 0, R = { leg: '', t: 0, valley: 0, east: 0, log: [] }, delay = () => .12 + Math.random() * .2;
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route([tx, ty, tz]) { const t = near(tx, ty, tz); if (t < 0) return null; const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null); let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null; const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); } return path; }
  const V = window.__SLOW ? 5.2 : 6, UP = window.__SLOW ? 1.8 : 3;
  function drive(path) { let left = 1 / 60; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[k] = false; while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / V, up > .5 ? h / V + up / UP : 0, .001), k = Math.min(1, left / T);
      if (window.skyBite?.locked) return;
      if (p.y - y > 1) {   // 高い所から降りる：点と点をまっすぐ結ぶと、軒の中を通って屋根の上へ押し戻され、同じ所に立ち続けた（12/30）。先に横へ出てから落ちる
        const go = Math.min(1, V * left / Math.max(h, 1e-6)), out = h < .35; c.onGround = !out; c.state = 'normal'; c.h = 1.75; c.vel.set(h > .01 ? (x - p.x) / h * V : 0, 0, h > .01 ? (z - p.z) / h * V : 0); if (h > .05) c.yaw = Math.atan2(-(x - p.x), -(z - p.z)); p.set(p.x + (x - p.x) * go, out ? Math.max(y, p.y - 11 * left) : p.y + .002, p.z + (z - p.z) * go); if (p.y <= y + .01) path.shift(); return; }
      c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = Math.atan2(-(x - p.x || c.vel.x), -(z - p.z || c.vel.z)); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  const can = () => !NO && g.GAME.t >= LATE && !skyWallKicks.barred('bridge');
  const climbs = () => skyTownLine.canClimb() && !(KEEP && g.GAME.t < KEEP);
  const AT = { valley: [9.6, 8, -5], east: [11.4, 8, 1.2], walk: [54, 3.6, 1.5], roof: [10, 8, 4.8] }; let P = null, path = null, to = null;
  const run = leg => { R.leg = leg; R.t = 0; path = null; K.KeyW = false; P = leg === 'valley' ? VALLEY_RUN({ rest: .1, delay }) : leg === 'east' ? EAST_LINE_RING({ full: true, delay }) : leg === 'rest' ? TOWN_LINE_RING({ delay }) : null; if (leg === 'rest') P.marks.push(['大飛び', 0]); };
  const walk = k => { R.leg = '→' + k; R.t = 0; path = null; P = null; to = k; K.KeyW = false; };
  const pick = () => walk(can() ? 'valley' : climbs() ? 'east' : Math.hypot(54 - c.pos.x, c.pos.z) > 20 ? 'walk' : 'roof');
  window.LOOP = { start() { R.valley = R.east = 0; R.log = []; pick(); }, step() { R.t += 1 / 60; const p = c.pos;
      if (P) { P.tick(); if (R.t < .1 || Math.hypot(p.x - R.sx, p.z - R.sz) > 1) { R.sx = p.x; R.sz = p.z; R.st = R.t; } const jam = R.t - R.st > 3;   // 噛まれて線から外れた走者が、足場の角で同じ所に立ち続けていた（12/30）。3 秒進めなければ、あきらめて経路どおりに走る
        if (!P.done && R.t < 45 && !jam) return; const ok = P.done || (jam ? '立ち往生' : ''), leg = R.leg; R.log.push([leg, ok || '時間切れ', +R.t.toFixed(1)]); if (leg === 'valley' && ok === '通った') { R.valley++; return run('rest'); } if (leg === 'east' && ok === '終点') R.east++; return pick(); }
      const A = AT[to]; if (!path?.length) { c.vel.set(0, 0, 0); path = route(A); } if (path) drive(path); else K.KeyW = true;
      if (Math.hypot(A[0] - p.x, A[2] - p.z) < 1.3 && Math.abs(p.y - A[1]) < 1.2) { R.log.push([R.leg, +R.t.toFixed(1)]); if (to === 'valley' || to === 'east') run(to); else pick(); } else if (R.t > 40) pick(); else if (to === 'walk' || to === 'roof') { if (can()) walk('valley'); else if (climbs()) walk('east'); }
    }, get state() { return { leg: R.leg, valley: R.valley, east: R.east, fail: null, log: R.log.slice(-14) }; } };
})();
