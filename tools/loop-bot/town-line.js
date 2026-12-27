// つながる道（?line=1、town-line.js）を回り続ける走者。node tools/loop-bot/run.cjs で使う（docs/TOWN_LINE_2026-12-27.md）
//   QUERY='&line=1' START='[39.2,14.4,-8,0]' node tools/loop-bot/run.cjs tools/loop-bot/town-line.js live 8 normal
// 東の塔 → 滑り台 → 大飛び → 西の塔 → 中央屋上（tools/town-line/play.js と同じ台本）→ 屋上を走って東の橋 → フックで東の塔 → …。撃たない・かわさない。技が途中で切れたら、歩いて橋へ戻る。
// つながる道（?line=1）を「輪が出たらジャンプ」だけで通す走者。向きは塔の口で西へ向けるだけで、あとはスティックを前へ倒したまま、カメラの向きに任せる。
//   opt.delay()：輪が出てから押すまでの秒（人の反応）。opt.skip：押さない技の名前（1 つ飛ばす）。marks：[区間, 秒, x, y, z, 速さ]
window.TOWN_LINE_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, off = !window.skyTownLine /* 前の町（検査で比べる）：滑るボタンで下りるだけ */, L = window.skyTownLine || { canDive: () => false }, M = window.skyLineMoves || { next: () => null }, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', air = 0; const marks = [], P = { marks, done: null, presses: 0, idle: 0 };
  P.start = () => [opt.x ?? 44.4, 14.4, opt.z ?? -8.6, yawTo(-1, 0)];
  const name = () => window.skyTowerTunnel.active() ? '筒' : L.dive ? '飛び込み' : L.flight ? '大飛び' : M.active ? { aerial: '側宙', whirl: '柱回り', tumble: '棟の連続' }[M.active.id] : skySwing.active ? { 'oldtown-high-bar-1': '大車輪', 'line-crane': '荷揚げの棒' }[skySwing.active.bar.id] || '鉄棒' : c.swingFlight ? '宙返り' : c.state === 'slide' ? '滑り' : c.onGround ? '走り' : c.state === 'normal' ? '宙' : c.state;
  P.tick = () => { if (P.done) return; i++; if (up && --up === 0) key('keyup'); K.KeyW = true; const p = c.pos;
    if (p.x > 14 && !L.flight && !marks.some(m => m[0] === '大飛び')) c.yaw = yawTo(-6, (-8 - p.z) * .9);
    if (opt.mash) { if (i % 8 === 0 && p.x < 42.6) { key('keydown'); up = 3; P.presses++; } }   // 連打：0.13 秒おき
    if (off && c.state !== 'slide' && p.x > 20 && window.skySlopeSlide.canStart()) c.crouchPressed = true;
    const now = !opt.mash && L.ready, id = M.next() || (L.canDive() ? 'dive' : 'far'); if (now && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!now) wait = null;
    const n = name(); if (n !== was) { marks.push([n, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1)), +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]); was = n; } if (i > 60 && (n === '走り' || n === '宙')) P.idle += 1 / 60;
    const far = marks.some(m => m[0] === '大飛び'), end = w => { P.done = w; P.sec = +(i / 60).toFixed(2); key('keyup'); K.KeyW = false; };
    if (was === '筒') P.tube = true; if (P.tube && !far && c.onGround && p.y < 1 && p.x < -14) end('広場'); else if (far && marks.some(m => m[0] === '荷揚げの棒') && (c.onGround || p.y < 9.6) && p.y > 7.9 && p.x > -14.3) end('終点'); else if (far && c.onGround && p.y < 9 && p.x < 0) end('× 下に落ちた ' + marks.at(-2)?.[0]); else if (i > 60 * 26) end('× 時間 ' + n); };
  return P;
};

window.TOWN_LINE_PLAY = () => window.TOWN_LINE_RING({ delay: () => .2 });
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
  const HK = anchor(44, 15.6, -5), LEG = ['line', 'bridge', 'hook', 'top'], R = { leg: 0, laps: 0, t: 0, log: [], fail: null }; let P = null, path = null, wait = 0;
  const begin = n => { R.leg = n; R.t = 0; path = null; if (P) { key('keyup'); st.tapK = null; } P = n === 0 ? TOWN_LINE_PLAY({}) : null; keys({}); };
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
  // 段：[名前, 始め(), 毎歩() → true で次へ, 上限の秒]
  window.LOOP = { start() { R.laps = 0; R.log = []; begin(0); }, step() { st.i = (st.i || 0) + 1; R.t += 1 / 60;
      if (R.leg === 0) { P.tick(); if (P.done || R.t > 22) { R.log.push([P.done, +R.t.toFixed(1)]); if (P.done === '終点') R.laps++; begin(1); } return; }
      if (R.leg === 1) { if (!path || R.t - wait > 9) { path = c.pos.x > -15 && c.pos.x < 14 && c.pos.y > 7.5 && c.pos.z > 4 ? [[6, 8, 7], [10, 8, 5.5], [11, 8, 2], [11, 8, -4.6], [13.2, 8, -5.2], [13.6, 8, -6.6], [15, 8.2, -7.8], [20, 9, -8], [25, 10, -8], [28, 11, -7.9], [28, 11, -6.6], [28, 12, -5], [31, 12, -4]] : route(31, 12, -4); wait = R.t; } /* 屋上の南からは、溝と鐘楼を避けて長い坂を上がる */ if (!path) { keys({ KeyW: true }); return; } drive(path); if (Math.hypot(31 - c.pos.x, -4 - c.pos.z) < 2 && c.pos.y > 11.5) { R.log.push(['橋', +R.t.toFixed(1)]); begin(2); } }
      else if (R.leg === 2) { if (c.pos.x > 40 && c.pos.y > 14 && c.onGround) return begin(3); if (c.state === 'hook') keys({}); else { aim(HK); keys({ KeyW: c.pos.x < 34.4 }); if (st.i % 20 === 1 && Math.hypot(44 - c.pos.x, -5 - c.pos.z) < 10.6) c.hookPressed = true; } if (R.t > 6) begin(1); }
      else { turn(yawTo(40.6 - c.pos.x, -8 - c.pos.z), .25); keys({ KeyW: true }); if (Math.hypot(40.6 - c.pos.x, -8 - c.pos.z) < .7) { c.yaw = WEST; begin(0); } else if (R.t > 5 || c.pos.y < 13) begin(1); }
      untap(); }, get state() { return { leg: LEG[R.leg], laps: R.laps, fail: R.fail, log: R.log.slice(-12) }; } };
})();
