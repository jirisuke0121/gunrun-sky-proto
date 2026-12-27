// つながる道を、大飛びを使わず西の町と中央屋上だけで回り続ける走者（docs/TOWN_LINE_2026-12-27.md の 10 章）。撃たない・かわさない。
//   START='[-31.6,11.9,-9.6,0]' node tools/loop-bot/run.cjs tools/loop-bot/town-west.js live 16 normal     西の歩廊から乗り直す
//   TO=ridge … 棟から乗り直す短い輪（START='[-41,15,3.7,0]'）
// 屋上から西の塔へ掛かるフックは無い（12/27 に全部の点から試した）ので、戻りは道のり 約 97 m の歩き。
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), EAST = yawTo(1, 0), WEST = yawTo(-1, 0);
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = !!o[k]; };
  const jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
  const key = type => { for (const t of [window, document]) t.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); };
  const st = { tapK: null };
  const tap = () => { if (st.tapK != null) return; key('keydown'); st.tapK = 3; };
  const untap = () => { if (st.tapK != null && --st.tapK <= 0) { key('keyup'); st.tapK = null; } };
  const turn = (target, rate = .12) => { const d = Math.atan2(Math.sin(target - c.yaw), Math.cos(target - c.yaw)); c.yaw += Math.max(-rate, Math.min(rate, d)); };
  const aim = a => { c.yaw = yawTo(a[0] - c.pos.x, a[2] - c.pos.z); c.pitch = Math.atan2(a[1] - c.pos.y - 1.6, Math.hypot(a[0] - c.pos.x, a[2] - c.pos.z)) * .8; };
  const fire = (a, every = 20) => { if (c.state !== 'hook' && c.onGround) { aim(a); if (st.i % every === 1) { const A = I.hookAssist(); (st.dbg = st.dbg || []).push({ p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), why: A.inspect?.(a)?.reason, a: a.slice(0, 3) }); if (st.dbg.length > 6) st.dbg.shift(); c.hookPick = a; c.hookPressed = true; } } };
  const steer = L => { if (c.state === 'hook') { keys({}); return; } const d = Math.hypot(L[0] - c.pos.x, L[2] - c.pos.z); c.yaw = yawTo(L[0] - c.pos.x, L[2] - c.pos.z); keys({ KeyW: d > .8 }); };
  const anchor = (x, y, z) => g.HOOKS.reduce((b, h) => { const d = Math.hypot(h[0] - x, h[1] - y, h[2] - z); return d < b.d ? { h, d } : b; }, { h: null, d: 1e9 }).h;
  // 道のり：経路の網で、目的地への場を作って下っていく（追手と同じ網。人が登れない 3.25 m 超の段は通らない）
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length);
  const adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route(tx, ty, tz) {
    const t = near(tx, ty, tz); if (t < 0) return null;
    const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || Math.hypot(a.x - b.x, a.z - b.z) > (window.__LEAP || 4.6)) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null);
    let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null;
    const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); }
    return path;
  }
  window.__route = route;
  const RIDGE = window.__WEST === 'ridge', TO = RIDGE ? [-42.5, 15, 3.7] : [-31.6, 11.9, -9.6], LEG = ['line', 'back'], M = () => window.skyLineMoves, R = { leg: 0, laps: 0, t: 0, log: [], fail: null }; let path = null, wait = 0, w = 0;
  const begin = n => { R.leg = n; R.t = 0; path = null; w = 0; keys({}); };
  // 戻りは、よじ登りで引っかからないよう、経路の線を走りの速さ 6 m/s・登り 3 m/s でなぞる（人より少し有利。これで逃げ切れなければ人も逃げ切れない）。噛みつきは今までどおり当たる
  function drive(path) { let left = 1 / 60; keys({}); while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / 6, up > .5 ? h / 6 + up / 3 : 0, .001), k = Math.min(1, left / T);
      if (window.skyBite?.locked) return; c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = yawTo(x - p.x || c.vel.x, z - p.z || c.vel.z); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  window.LOOP = { start() { R.laps = 0; R.log = []; begin(0); }, step() { st.i = (st.i || 0) + 1; R.t += 1 / 60; const p = c.pos;
      if (R.leg === 0) { if (R.t < .2) c.yaw = RIDGE ? yawTo(1, 0) : yawTo(-1, .15); keys({ KeyW: true }); if (c.onGround && p.y > 14 && p.x < -30 && p.z > 1 && !M().next()) turn(yawTo(6, (3.7 - p.z) * 2), .2); const id = M().next();   /* 噛まれた後は、棟を東へ走り直す */ if (id) { if ((w += 1 / 60) > .15) { tap(); w = 0; } } else w = 0;
        if (p.x > -14.5 && p.y > 7.6 && p.y < 9.7 && c.onGround) { R.laps++; R.log.push(['屋上', +R.t.toFixed(1)]); begin(1); } else if (R.t > 14 || p.y < 6 || (R.still = Math.hypot(c.vel.x, c.vel.z) < .4 && c.onGround && !window.skyBite?.locked ? (R.still || 0) + 1 / 60 : 0) > 1 && p.x > -36) { R.log.push(['× 線から外れた', +R.t.toFixed(1), ...p.toArray().map(v => +v.toFixed(0))]); begin(1); } }
      else { if (path && !path.length) c.vel.set(0, 0, 0);   /* 線を動かす速さが残ると、重なった追手のよろけが延び続ける */ if (!path || !path.length) { path = route(...TO); wait = R.t; } if (path) drive(path); else keys({ KeyW: true }); if (Math.hypot(TO[0] - p.x, TO[2] - p.z) < 1.2 && Math.abs(p.y - TO[1]) < 1 && c.onGround) { R.log.push(['戻った', +R.t.toFixed(1)]); begin(0); } else if (R.t > 70) begin(1); }
      untap(); }, get state() { return { leg: LEG[R.leg], laps: R.laps, fail: R.fail, log: R.log.slice(-12) }; } };
})();
