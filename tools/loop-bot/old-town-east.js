// 旧市街の東ループを入力だけで回る走者（ページの中で動く）。node tools/loop-bot/run.cjs で使う。docs/LOOP_BOT_2026-12-13.md
// 中央の屋上 → 鉄棒④ → 東の外周 → フックで東の塔の上 → 塔の滑り台・筒で西へ → フックで中央の屋上 → …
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
  function drive(path, r = .8) {
    while (path.length && Math.hypot(path[0][0] - c.pos.x, path[0][2] - c.pos.z) < r) path.shift();
    if (!path.length) { keys({}); return true; }
    const p = path[0]; turn(yawTo(p[0] - c.pos.x, p[2] - c.pos.z), .25); keys({ KeyW: true, ShiftLeft: true });
    if (p[1] > c.pos.y + .6 && c.onGround) jump();   // 段・縁は跳んでつかむ
    // 止まったら跳ぶ、それでも 1.5 秒動けなければその点を飛ばす
    const m = st.mv || (st.mv = { x: c.pos.x, z: c.pos.z, t: 0, k: path.length });
    m.t += 1 / 60; if (m.k !== path.length) { m.k = path.length; m.t = 0; m.x = c.pos.x; m.z = c.pos.z; }
    if (m.t > .5 && Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < .4 && c.onGround) jump();
    if (m.t > 1.5) { path.shift(); m.t = 0; }
    return false;
  }
  // 段：[名前, 始め(), 毎歩() → true で次へ, 上限の秒]
  const LEGS = [
    ['鉄棒④へ走る', () => { st.path = route(20.25, 5.7, 3); }, () => drive(st.path || []), 25],
    ['鉄棒④を渡る', () => { st.i = 0; }, () => { const a = window.skySwing.active; if (!a) { c.yaw = EAST; keys({ KeyW: true }); if (st.i === 12) jump(); } if (a && a.angle >= .7 && a.omega > 1.1) tap(); st.i++; return st.i > 60 && !a && c.onGround && c.pos.x > 45; }, 15],
    ['フックで塔の上へ', () => { keys({}); st.a = anchor(44, 15.6, -5); st.i = 0; st.went = false; }, () => { st.i++; if (c.state === 'hook') st.went = true; if (!st.went) { keys({}); fire(st.a); return false; } steer([42, 14.4, -6.5]); return c.onGround && c.pos.y > 13 && c.state === 'normal'; }, 8],
    ['滑り台の上へ', () => { st.path = [[40, 14, -8], [37, 13.8, -8]]; }, () => drive(st.path, .6), 8],
    ['滑り台・筒', () => { st.i = 0; }, () => { c.yaw = WEST; if (st.i === 0) c.crouchPressed = true; K.KeyW = !(st.r = st.r || c.pos.x < 34); st.i++; return st.i > 90 && c.onGround && c.pos.x < -10; }, 14],
    ['フックで中央の屋上へ', () => { st.r = false; st.a = anchor(-13.6, 9.6, 8); st.i = 0; st.went = false; }, () => { st.i++; if (c.state === 'hook') st.went = true; if (!st.went) { keys({}); fire(st.a); return false; } steer([-11, 8, 7]); return c.onGround && c.pos.y > 7.5 && c.state === 'normal'; }, 10],
  ];
  const R = { leg: 0, t: 0, laps: 0, log: [], fail: null };
  function begin() { R.t = 0; LEGS[R.leg][1](); }
  window.LOOP = {
    LEGS: LEGS.map(l => l[0]),
    start(at) { R.leg = at || 0; R.laps = 0; R.log = []; R.fail = null; begin(); },
    // 1 歩（1/60 秒）。段が終わったら次へ、上限を超えたら失敗として次の段の始めへ飛ばさず止める
    step() {
      if (R.fail) { keys({}); return; }
      const L = LEGS[R.leg]; R.t += 1 / 60;
      const done = L[2]();
      untap();
      if (done) { R.log.push([R.leg, +R.t.toFixed(1), [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1))]); R.leg = (R.leg + 1) % LEGS.length; if (R.leg === 0) R.laps++; begin(); }
      else if (R.t > L[3]) { R.fail = { leg: L[0], at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), state: c.state }; keys({}); }
    },
    get state() { return { leg: LEGS[R.leg][0], laps: R.laps, fail: R.fail, log: R.log, dbg: (st.dbg || []).slice(-4) }; },
  };
})();
