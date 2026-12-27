// 塔の滑り台の途中（既定 x 25.6）で折り返して飛び込み、大飛びは押さずに西の広場へ → 歩いて中央屋上 → 斜面 → … を回り続ける走者（?line=1、docs/TOWN_LINE_2026-12-27.md の 7 章）
//   QUERY='&line=1' START='[16,8.6,-8,0]' node tools/loop-bot/run.cjs tools/loop-bot/town-dive.js live 16 normal
// 途中からでも打ち上がるようにしたので、短い往復で逃げ切れないかを見る。撃たない・かわさない。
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
  const TURN_X = +(window.__DIVE_X || 25.6), LEG = ['up', 'dive', 'back'], R = { leg: 0, laps: 0, t: 0, log: [], fail: null }; let P = null, path = null, wait = 0;
  const begin = n => { R.leg = n; R.t = 0; path = null; if (P) { key('keyup'); st.tapK = null; }  keys({}); };
  function drive(path, r = .8) {
    while (path.length && Math.hypot(path[0][0] - c.pos.x, path[0][2] - c.pos.z) < r) path.shift();
    if (!path.length) { keys({}); return true; }
    const p = path[0]; turn(yawTo(p[0] - c.pos.x, p[2] - c.pos.z), .25); keys({ KeyW: true });   // Shift は押さない（押すと歩き）
    if (p[1] > c.pos.y + .6 && c.onGround) jump();   // 段・縁は跳んでつかむ
    // 止まったら跳ぶ、それでも 1.5 秒動けなければその点を飛ばす
    const m = st.mv || (st.mv = { x: c.pos.x, z: c.pos.z, t: 0, k: path.length });
    m.t += 1 / 60; if (m.k !== path.length) { m.k = path.length; m.t = 0; m.x = c.pos.x; m.z = c.pos.z; }
    if (m.t > .5 && Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < .4 && c.onGround) jump();
    if (m.t > 1.5) { path.shift(); m.t = 0; }
    return false;
  }
  window.LOOP = { start() { R.laps = 0; R.log = []; begin(0); }, step() { st.i = (st.i || 0) + 1; R.t += 1 / 60; const p = c.pos, T = window.skyTowerTunnel, on = p.y > 7.6 && Math.abs(p.z + 8) < 1.3 && p.x > 13;
      if (R.leg === 0) { if (on) { turn(yawTo(6, (-8 - p.z) * 1.5), .25); keys({ KeyW: true }); if (p.x > TURN_X) begin(1); }
        else { if (!path || R.t - wait > 8) { path = route(17, 8.7, -8); wait = R.t; } if (path) drive(path); else keys({ KeyW: true }); } if (R.t > 45) begin(0); }
      else if (R.leg === 1) { turn(yawTo(-6, (-8 - p.z) * .9), .5); keys({ KeyW: true }); if (window.skyTownLine ? window.skyTownLine.canDive() : false) tap(); else if (!window.skyTownLine && window.skySlopeSlide.canStart() && c.vel.x < -3) c.crouchPressed = true; if (T.active()) { R.up = true; } if (R.up && !T.active() && c.onGround) { R.up = false; R.laps++; R.log.push(['広場', +R.t.toFixed(1), ...p.toArray().map(v => +v.toFixed(0))]); begin(0); } else if (!R.up && (R.t > 7 || p.x < 5 && c.onGround && c.state === 'normal')) { R.log.push(['× 上がらない', +R.t.toFixed(1)]); begin(0); } }
      untap(); }, get state() { return { leg: LEG[R.leg], laps: R.laps, fail: R.fail, log: R.log.slice(-12) }; } };
})();
