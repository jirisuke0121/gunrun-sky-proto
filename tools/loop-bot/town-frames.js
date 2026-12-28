// 骨組み屋根（?frames=1、docs/FRAME_ROOFS_2026-12-28.md）を回り続けるだけの走者。撃たない・かわさない。
//   QUERY='&frames=1' START='[12,8,9.2,0]' TO=ring  node tools/loop-bot/run.cjs tools/loop-bot/town-frames.js live 16 normal
//   TO=ring   中央屋上 → 西 → 東 → 南東の家 → 道のりを歩いて中央へ（人より少し有利：戻りは経路の線をなぞる）
//   TO=long   そのまま広場の屋根 → 外周 → 北の屋根まで行ってから中央へ ／ TO=east 南東の家から同じ東の輪だけ（START='[44,4.4,9,0]'）／ TO=hop 家 ↔ 広場の屋根の往復
//   TO=pair   西の屋根 ↔ 東の屋根の往復 ／ TO=home  中央屋上 ↔ 西の屋根の往復
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const keys = on => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = false; K.KeyW = on; };
  const LINES = { ring: [[42, 4.4, 9]], pair: [[19, 7.49, 9], [34.5, 6.98, 9]], home: [[19, 7.49, 9.2], [10, 8, 9.2]],
    long: [[42, 4.4, 9], [51.5, 3.9, 8.4], [54.3, 3.6, 2.6], [54.4, 3.4, -3.6]], east: [[51.5, 3.9, 8.4], [54.3, 3.6, 2.6], [54.4, 3.4, -3.6]], hop: [[51.5, 3.9, 8.4], [43.5, 4.4, 8.4]] };
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length), adj = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => adj[e.from].push(i));
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [a, b] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) { const n = g.nodeAt(x + a, y + .1, z + b); if (n >= 0) return n; } return -1; };
  function route(T) { const t = near(...T), cost = e => (e.kind === 1 && (e.climb || 0) > 3.25) || e.hang ? Infinity : I.searchNav.cost(e); I.searchNav.field([t], cost, 400, out, null, null); let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null; const path = [];
    for (let q = 0; n !== t && q < 400; q++) { let best = -1, bv = out[n]; for (const i of adj[n]) { const e = NAV.E[i]; if (cost(e) < Infinity && out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); } return path; }
  function drive(path) { let left = 1 / 60; keys(false); while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / 6, up > .5 ? h / 6 + up / 3 : 0, .001), k = Math.min(1, left / T); if (window.skyBite?.locked) return;
      c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = yawTo(x - p.x || c.vel.x, z - p.z || c.vel.z); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  const kind = window.__WEST || 'ring', L = LINES[kind], HOME = kind === 'east' || kind === 'hop' ? [44, 4.4, 9] : [12, 8, 9.2], R = { leg: 0, laps: 0, t: 0, back: false, falls: 0, fail: null, log: [] }; let path = null, wait = 0;
  const lost = () => c.onGround && c.pos.y < L[R.leg][1] - 1.6 || c.pos.y < 1;
  window.LOOP = { start() { Object.assign(R, { leg: 0, laps: 0, t: 0, back: false, falls: 0, log: [] }); path = null; }, step() { R.t += 1 / 60; wait -= 1 / 60; const p = c.pos;
      if (R.back) { if (!path?.length) path = route(HOME); if (path) drive(path); if (Math.hypot(p.x - HOME[0], p.z - HOME[2]) < 1.3 && Math.abs(p.y - HOME[1]) < .6) { R.back = false; R.leg = 0; path = null; } return; }
      const T = L[R.leg], dx = T[0] - p.x, dz = T[2] - p.z, l = Math.hypot(dx, dz) || 1; c.yaw = yawTo(dx, dz); keys(true);
      // 登る向き（西へ）は、縁で押す
      if ((dx < 0 || kind === 'hop') && c.onGround && wait <= 0 && !g.st(p.x + dx / l * .7, p.z + dz / l * .7).some(v => Math.abs(v - p.y) < .5)) { c.jumpBuf = I.U.jumpBuffer || .15; wait = .4; }
      if (l < 1 && c.onGround && Math.abs(p.y - T[1]) < .6) { R.leg = (R.leg + 1) % L.length; if (!R.leg) R.laps++; if (['ring', 'long', 'east'].includes(kind) && !R.leg) { R.back = true; path = null; } } else if (lost()) { R.falls++; R.back = true; path = null; } },
    get state() { return { leg: R.leg, laps: R.laps, falls: R.falls, fail: R.fail }; } };
})();
