// 登る道（?east=1、docs/EAST_LINE_2026-12-28.md）を回り続ける走者。撃たない・かわさない。輪が出たらジャンプ、戻りは経路の網を走る。
//   TO=roof（既定）… 塔から降りて中央屋上へ戻り、石 → 鉄棒 3 本 → 綱 → 塔。TO=bridge … 塔から斜面と東の橋だけで戻り、2 本め → 3 本め → 壁（いちばん短い輪）
//   TO=walk … 技を使わず、屋上と東の外側の床を経路どおりに往復するだけ（比べる元。&east=1 なしの町で）
//   TO=half … 1 本めで降りて、20 秒ごとに何度もやり直す
//   輪が出ない間（90 秒に 1 回）は、止まらずに経路どおりに走って回る
//   TO=big … つながる道を最後まで通して中央屋上へ着き、そのまま東へ（町の一周）
//   TO=roof QUERY='&east=1' START='[10,8,4.8,0]' node tools/loop-bot/run.cjs tools/loop-bot/town-east-line.js live 16 normal
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), EAST = yawTo(1, 0);
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = !!o[k]; };
  const jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
  const key = type => { for (const t of [window, document]) t.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); };
  const st = { tapK: null };
  const tap = () => { if (st.tapK != null) return; key('keydown'); st.tapK = 3; };
  const untap = () => { if (st.tapK != null && --st.tapK <= 0) { key('keyup'); st.tapK = null; } };
  const turn = (target, rate = .12) => { const d = Math.atan2(Math.sin(target - c.yaw), Math.cos(target - c.yaw)); c.yaw += Math.max(-rate, Math.min(rate, d)); };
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
  const KIND = window.__WEST || 'roof', BIG = KIND === 'big', WALK = KIND === 'walk', TO = KIND === 'bridge' ? [21, 12, -2.6] : [10, 8, 4.8], LEG = ['line', 'back'], M = () => window.skyLineMoves, L = () => window.skyTownLine, R = { leg: 0, laps: 0, t: 0, log: [], fail: null }; let path = null, w = 0;
  const begin = n => { R.leg = n; R.t = 0; path = null; w = 0; R.still = 0; keys({}); };
  // 戻りは、よじ登りで引っかからないよう、経路の線を走りの速さ 6 m/s・登り 3 m/s でなぞる（人より少し有利。これで逃げ切れなければ人も逃げ切れない）。噛みつきは今までどおり当たる
  function drive(path) { let left = 1 / 60; keys({}); while (path.length && left > 1e-6) { const [x, y, z] = path[0], p = c.pos, h = Math.hypot(x - p.x, z - p.z), up = Math.max(0, y - p.y), T = Math.max(h / 6, up > .5 ? h / 6 + up / 3 : 0, .001), k = Math.min(1, left / T);
      if (window.skyBite?.locked) return;
      if (p.y - y > 1) {   // 高い所から降りる：点と点をまっすぐ結ぶと、軒の中を通って屋根の上へ押し戻され、同じ所に立ち続けた（12/30）。先に横へ出てから落ちる
        const go = Math.min(1, 6 * left / Math.max(h, 1e-6)), out = h < .35; c.onGround = !out; c.state = 'normal'; c.h = 1.75; c.vel.set(h > .01 ? (x - p.x) / h * 6 : 0, 0, h > .01 ? (z - p.z) / h * 6 : 0); if (h > .05) c.yaw = Math.atan2(-(x - p.x), -(z - p.z)); p.set(p.x + (x - p.x) * go, out ? Math.max(y, p.y - 11 * left) : p.y + .002, p.z + (z - p.z) * go); if (p.y <= y + .01) path.shift(); return; }
      c.vel.set((x - p.x) / T, 0, (z - p.z) / T); p.set(p.x + (x - p.x) * k, p.y + (y - p.y) * k + (up > .5 ? .001 : 0), p.z + (z - p.z) * k); c.yaw = yawTo(x - p.x || c.vel.x, z - p.z || c.vel.z); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * k; if (k >= 1) path.shift(); else break; } }
  window.LOOP = { start() { R.laps = 0; R.log = []; begin(0); }, step() { st.i = (st.i || 0) + 1; R.t += 1 / 60; const p = c.pos;
      if (R.leg === 0 && R.t < .05) R.walk = WALK || !L().canClimb();
      if (WALK || R.walk) { const to = WALK && R.leg ? [10, 8, 4.8] : [54, 3.6, 1.5]; if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(...to); if (path) drive(path); else keys({ KeyW: true }); if (Math.hypot(to[0] - p.x, to[2] - p.z) < 1.4 && Math.abs(p.y - to[1]) < 1.2) { if (R.leg) R.laps++; R.log.push([R.leg ? '戻った' : '東', +R.t.toFixed(1)]); if (WALK) begin(1 - R.leg); else { R.walk = false; begin(1); } } return; }
      if (R.leg === 0) { const top = p.x > 39.5 && p.y > 14 && p.z < -5.5;
        if (!M().active && !L().flight && c.onGround) c.yaw = top ? yawTo(-6, (-8 - p.z) * .9) : p.x < 39.6 && p.x > -28 && p.z < -6.5 ? yawTo(-1, 0) : p.y > 14 && p.x < -30 && p.z > 1 ? yawTo(6, (3.7 - p.z) * 2) : p.x < -28 && p.z < -4 ? yawTo(-1, .15) : p.x < -14 ? yawTo(6, -5 - p.z) : EAST;
        keys({ KeyW: true }); const dive = BIG && (L().canDive() || L().ready && !M().ready), id = M().next(); if (id && (id !== 'dive' || BIG) && !(KIND === 'half' && id === 'e2') || dive) { if ((w += 1 / 60) > .15) { tap(); w = 0; } } else w = 0;
        const still = R.still = Math.hypot(c.vel.x, c.vel.z) < .4 && c.onGround && !window.skyBite?.locked ? R.still + 1 / 60 : 0;
        if (!BIG && top && c.onGround && !M().active || BIG && p.x > -14.5 && p.x < 0 && p.y > 7.6 && p.y < 9.7 && c.onGround && R.t > 8) { R.laps++; R.log.push([BIG ? '屋上' : '塔', +R.t.toFixed(1)]); begin(1); } else if (R.t > (BIG ? 34 : 14) || p.y < 4 && c.onGround && c.state !== 'slide' || still > 1) { R.log.push(['× 線から外れた', +R.t.toFixed(1), ...p.toArray().map(v => +v.toFixed(0))]); begin(1); } }
      else { if (path && !path.length) c.vel.set(0, 0, 0); if (!path || !path.length) path = route(...TO); if (path) drive(path); else keys({ KeyW: true }); if (Math.hypot(TO[0] - p.x, TO[2] - p.z) < 1.2 && Math.abs(p.y - TO[1]) < 1 && c.onGround) { R.log.push(['戻った', +R.t.toFixed(1)]); begin(0); } else if (R.t > 70) begin(1); }
      untap(); }, get state() { return { leg: LEG[R.leg], laps: R.laps, fail: R.fail, log: R.log.slice(-12) }; } };
})();
