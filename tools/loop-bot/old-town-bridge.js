// 旧市街の「橋の輪」を入力だけで回る走者（ページの中で動く）。node tools/loop-bot/bridge-loop.cjs で使う。docs/COMBO_PLAN_2026-12-17.md 12 章
// 東の橋を東へ走る → 塔のフック（window.__PRESSX＝押す x。33.5＝端で押して塔に着く／27＝中ほどで押して塔を飛び越え、東の外周 → 北の階段 → 塔）
// → 斜面を滑る・筒 → 西の広場 → フックで中央の屋上 → 石段 → 橋。最初に置いた後は、置き直し・無敵・フックの待ちの短縮をしない。
// 塔のフックは的を指定しない（上下角 0 で押すだけ。ゲームが的を選ぶ）。中央の屋上へのフックは old-town-east.js と同じ（的へ向けて押す）。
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
  const PX = () => window.__PRESSX || 33.5;
  const ev = (k, o) => { (st.ev = st.ev || []).push({ k, t: +g.GAME.t.toFixed(2), p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), ...o }); };
  const goto = (x, z, r = .85, rate = .09) => { const dx = x - c.pos.x, dz = z - c.pos.z, d = yawTo(dx, dz) - c.yaw, df = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.max(-rate, Math.min(rate, df)); keys({ KeyW: Math.abs(df) < 1.2 }); return Math.hypot(dx, dz) < r; };
  // 段：[名前, 始め(), 毎歩() → true で次へ, 上限の秒]
  const LEGS = [
    // 中央の屋上 → 石段①②③ → 橋。縁では跳ぶ（溝・石段の間）。石段①（2 m 上）は 1 m 手前で跳んでつかむ。止まったら跳ぶ。
    ['橋の西へ', () => { st.k = 0; st.mv = null; }, () => {
      const W = [[1.2, -3.1], [4.7, -3.1], [8.9, -3.1], [13, -3.1], [19, -3.4]][st.k]; if (!W) return true;
      const arrived = goto(W[0], W[1], st.k === 0 ? .7 : 1.0, .14);
      if (c.onGround && c.state === 'normal') { const ux = -Math.sin(c.yaw), uz = -Math.cos(c.yaw), f = g.st(c.pos.x + ux * .9, c.pos.z + uz * .9).some(v => Math.abs(v - c.pos.y) < .5);
        const m = st.mv || (st.mv = { x: c.pos.x, z: c.pos.z, t: 0 }); m.t++; if (m.t > 24) { if (Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < .3) jump(); m.x = c.pos.x; m.z = c.pos.z; m.t = 0; }
        if (!f && K.KeyW) jump(); else if (st.k === 1 && c.pos.y < 9 && c.pos.x > 2.3 && c.pos.x < 3.3) jump(); }
      if (arrived && c.onGround && (st.k === 0 || c.pos.y > [0, 9.5, 10.5, 11, 11.6][st.k])) st.k++;
      return false; }, 22],

    ['橋を走ってフック', () => { st.i = 0; st.seen = false; st.pressed = false; st.wait = 0; }, () => {
      st.i++;
      if (!st.pressed) { c.pitch = 0; const lined = goto(c.pos.x + 4, -3.6, .1, .12); void lined;
        if (c.pos.x >= PX()) { if (c.hookCD > 0) { st.wait++; if (c.pos.x > 35.5) keys({}); return false; }   // 待ちが残っていたら押せない（短縮しない）。橋の端では止まって待つ
          c.yaw = EAST; g.frameOnce(0); ev('press', { x: +c.pos.x.toFixed(1), waited: +(st.wait / 60).toFixed(1) }); c.hookPressed = true; st.pressed = true; st.pi = st.i; } return false; }
      if (c.state === 'hook') { st.seen = true; keys({}); return false; }
      if (!st.seen) { if (st.i - st.pi > 6) { st.pressed = false; } return false; }   // 掛からなかった → もう一度
      if (!c.onGround) { if (c.pos.x > 50) goto(60.6, -13); else keys({}); return false; }
      const { x, y, z } = c.pos; st.area = x >= 40 && x <= 46.4 && y >= 14 ? 'tower' : x >= 55 && y < 3.9 ? 'outer' : 'other'; ev('land', { area: st.area, cd: +(c.hookCD || 0).toFixed(1) }); return true; }, 14],
    ['外周から北の階段へ', () => { st.i = 0; st.j = false; }, () => { if (st.area !== 'outer') return true; st.i++; if (!st.j && c.pos.y < 2.6 && st.i >= 2 && c.onGround) { jump(); st.j = true; } return goto(60.6, -13); }, 8],
    ['北の階段を上る', () => { }, () => { if (st.area !== 'outer') return true; return goto(43, -13, .9) && c.pos.y > 14; }, 12],
    // window.__MINI：塔の上から橋へ歩いて戻り（西へ x 24.5 まで）、また橋を走って掛ける＝東だけの小さい輪（滑り台・西の広場・中央屋上を通らない）
    ['斜面の上へ', () => { st.k = 0; }, () => {
      if (window.__MINI) { if (st.k === 0 && goto(40.6, -6.6, .8)) st.k = 1; if (st.k === 1) { if (c.onGround && c.pos.y > 13 && c.pos.x < 40.6 && !st.hop) { jump(); st.hop = 1; } if (goto(37, -3.8, 1)) { st.k = 2; st.hop = 0; } } if (st.k === 2 && goto(24.5, -3.6, 1) && c.onGround) { st.jump = 1; return true; } return false; }
      if (st.k === 0 && goto(41.3, -8.1, .8)) st.k = 1; if (st.k === 1 && goto(38, -8.1, 1.1) && c.onGround) return true; return false; }, 12],
    ['滑り台・筒', () => { st.i = 0; st.r = false; }, () => { c.yaw = WEST; if (st.i === 0) c.crouchPressed = true; keys({ KeyW: !(st.r = st.r || c.pos.x < 34) }); st.i++; return st.i > 90 && c.onGround && c.pos.x < -10; }, 14],
    ['フックで中央の屋上へ', () => { st.r = false; st.a = anchor(-13.6, 9.6, 8); st.i = 0; st.went = false; st.set = false; ev('west'); }, () => { st.i++; if (c.state === 'hook') st.went = true; if (!st.went) { if (!st.set) { st.set = goto(-21.5, 8, .7, .2); return false; } keys({}); fire(st.a); return false; } steer([-11, 8, 7]); return c.onGround && c.pos.y > 7.5 && c.state === 'normal'; }, 16],   // 的の真西（建物の角に綱が掛からない所）まで走ってから掛ける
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
      if (done) { R.log.push([R.leg, +R.t.toFixed(1), [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1))]); if (st.jump != null) { R.leg = st.jump; st.jump = null; R.laps++; } else { R.leg = (R.leg + 1) % LEGS.length; if (R.leg === 0) R.laps++; } begin(); }
      else if (R.t > L[3]) { R.fail = { leg: L[0], at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), state: c.state }; keys({}); }
    },
    get state() { return { leg: LEGS[R.leg][0], laps: R.laps, fail: R.fail, log: R.log, ev: st.ev || [], dbg: (st.dbg || []).slice(-4) }; },
  };
})();
