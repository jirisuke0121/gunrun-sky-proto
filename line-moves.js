// つながる道の「決まった技」（旧市街、2026-12-27、docs/TOWN_LINE_2026-12-27.md の 8 章）。**?line=1 のときだけ**。
// 本人「これだけ？モーションも物足りないし、一通り繋がってないよね」。測ると、通し 16.6 秒のうち約 5 秒が、ただ走る・ふつうに跳ぶ・よじ登るで、途中で 2 回止まっていた（塔の頭 3 つ・棟の上）。
//   そこを 3 つの技に替えた：側宙で塔 B の頭へ（aerial）／柱を掴んで 1 回転と 1/4、直角の曲がりごと鉄棒②へ（whirl）／棟の上を側転 → 後ろ手つき → 伸身宙返りで滑り板へ（tumble）。
//   * どれも通る線を先に決めてある（始めの位置だけ、今いる所から）。体の当たりは動かすが、途中で壁に引っかからない線を tools/town-line/moves.cjs で確かめてある。
//   * 押しは 1 回ずつ。前の技の間に押しておけば、着いた瞬間に次が出る（queue）。押さなければ、ふつうの操作に戻る。
//   * 技の間は噛まれない（乗り越えの技・決め技と同じ）。速さは 9 m/s までで、終わりに残す勢いは次の技か走りへ。
(root => {
  const POLE = Object.freeze({ x: -42.95, z: -6.1, y0: 14.4, y1: 18.3, r: .72, grip: 15.35, turn: Math.PI * 2.5 });
  const MOVES = Object.freeze({
    aerial: { to: [-38.7, 14.6, -6.8], zone: [-34, -12, -29.6, -8.95, 11.9], dir: [-1, 0], run: .12, air: .8 },
    whirl: { zone: [-39.9, -8, -37.5, -5.6, 14.3], dir: [-1, 0], speed: 8, spin: .86, out: [0, 3.1, 8] },
    tumble: { zone: [-45, 2.8, -40.6, 9, 15], dir: [1, 0], z: 3.7, end: -34.3, y: 15, speed: 7.3, take: -39.4, high: [.34, .42, 1.3], clip: [0, .27, .52, 1] },
  });
  const ORDER = ['aerial', 'whirl', 'bar', 'tumble', 'crane'];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, PI = Math.PI, TURN = PI * 2;
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // 技の線：at(t) → [x, y, z]。T：長さ。ends：着いた後（床なら land、宙なら速さ）
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z];
    if (id === 'aerial') { const M = MOVES.aerial, dx = M.to[0] - p[0], dz = M.to[2] - p[2], l = Math.hypot(dx, dz), run = Math.min(1, Math.max(0, l - 6.4)), q = [p[0] + dx / l * run, p[1], p[2] + dz / l * run], T0 = run ? M.run : .05, fly = arc(q, M.to, M.air, gravity);
      return { id, T: T0 + M.air, T0, at: t => t < T0 ? [mix(p[0], q[0], t / T0), p[1], mix(p[2], q[2], t / T0)] : fly(t - T0), yaw: () => Math.atan2(dx, dz), land: true, speed: 5 }; }
    if (id === 'whirl') { const M = MOVES.whirl, g = [POLE.x, POLE.grip, POLE.z - POLE.r], T1 = Math.max(.34, Math.hypot(g[0] - p[0], g[2] - p[2]) / M.speed), fly = arc(p, g, T1, gravity), T2 = M.spin;
      const spin = t => POLE.turn * clamp((t - T1) / T2);
      return { id, T: T1 + T2, T1, spin, at: t => { if (t < T1) return fly(t); const a = spin(t); return [POLE.x - POLE.r * Math.sin(a), POLE.grip + .35 * smooth(.3, 1, (t - T1) / T2), POLE.z - POLE.r * Math.cos(a)]; }, yaw: t => t < T1 ? Math.atan2(g[0] - p[0], g[2] - p[2]) : null, look: t => mix(-PI / 2, 0, smooth(T1 * .6, T1 + T2 * .9, t)), out: M.out }; }
    if (id === 'tumble') { const M = MOVES.tumble, len = M.end - p[0], T = len / M.speed, lead = (M.take - p[0]) / len, half = (M.take - p[0]) < 3.2 ? 0 : lead * .52;   // 最後の宙返りは、いつも石積みの手前（take）から。棟の途中から始めたら側転は無し
      const hops = [[0, half, M.high[0]], [half, lead, M.high[1]], [lead, 1, M.high[2]]], at3 = u => { for (let k = 0; k < 3; k++) if (u <= hops[k][1] || k === 2) return [k, clamp((u - hops[k][0]) / Math.max(.001, hops[k][1] - hops[k][0]))]; };
      return { id, T, at3, at: t => { const u = clamp(t / T), [k, q] = at3(u), y = 4 * hops[k][2] * q * (1 - q); return [p[0] + len * u, M.y + y - .1 * smooth(.9, 1, u), mix(p[2], M.z, smooth(0, .32, u))]; }, yaw: () => PI / 2, look: t => mix(0, PI / 2, smooth(0, .4, t)), slide: true }; }
    return null;
  }
  // 動きの見比べ（?lineStyle=1〜3）の線。塔 B：受けて前転 → 縁で踏み切る → 塔の壁に足 → 伸び上がって縁に手 → 越える。柱：1/4 だけ
  const WALL = Object.freeze({ edge: -33.6, face: -37.16, foot: 12.75, plant: .10, rise: .27, over: .26, spring: .40, fly: .40 });
  function wallPlan(p, gravity, roll, spring) {
    const to = MOVES.aerial.to, W = WALL, q = [Math.min(p[0], W.edge), p[1], p[2] + (to[2] - p[2]) * .3], d = Math.hypot(q[0] - p[0], q[2] - p[2]), T0 = roll ? .44 : Math.max(.05, d / 7.5), w = [W.face, W.foot, q[2] + (to[2] - q[2]) * .72], f = arc(q, w, W.fly, gravity), top = spring ? 14.45 : 14.12, over = spring ? W.spring : W.over,
      t1 = T0 + W.fly, t2 = t1 + W.plant, t3 = t2 + W.rise, T = t3 + over, last = arc([W.face, top, w[2]], to, over, spring ? 16 : 22);
    const seg = t => t < T0 ? [0, roll ? t / T0 : 1] : t < t1 ? [1, (t - T0) / W.fly] : t < t2 ? [2, (t - t1) / W.plant] : t < t3 ? [3, (t - t2) / W.rise] : [4, clamp((t - t3) / over)];
    return { id: 'aerial', wall: true, spring, roll, T, T0, seg, clipAt: t => { const [k, u] = seg(t), C = [0, .2, .42, .52, .74, 1]; return mix(C[k], C[k + 1], u); },
      at: t => { const [k, u] = seg(t); return k === 0 ? [mix(p[0], q[0], T0 ? Math.min(1, t / T0) : 1), p[1], mix(p[2], q[2], Math.min(1, t / T0))] : k === 1 ? f(t - T0) : k === 2 ? [w[0], w[1] + .12 * u, w[2]] : k === 3 ? [w[0], mix(w[1] + .12, top, 1 - (1 - u) ** 1.5), w[2]] : last(t - t3); },
      yaw: () => Math.atan2(to[0] - q[0], (to[2] - q[2]) * .7), land: true, speed: 5 }; }
  function hookPlan(p, gravity) { const M = MOVES.whirl, g = [POLE.x, POLE.grip, POLE.z - POLE.r], T1 = Math.max(.34, Math.hypot(g[0] - p[0], g[2] - p[2]) / M.speed), T2 = .30, fly = arc(p, g, T1, gravity), spin = t => PI / 2 * clamp((t - T1) / T2);
    return { id: 'whirl', hook: true, T: T1 + T2, T1, spin, at: t => { if (t < T1) return fly(t); const a = spin(t); return [POLE.x - POLE.r * Math.sin(a), POLE.grip + .35 * smooth(.2, 1, (t - T1) / T2), POLE.z - POLE.r * Math.cos(a)]; }, yaw: t => t < T1 ? Math.atan2(g[0] - p[0], g[2] - p[2]) : -PI / 2 + spin(t), look: t => mix(-PI / 2, 0, smooth(T1 * .5, T1 + T2, t)), out: M.out }; }
  const api = { WALL, wallPlan, hookPlan, POLE, MOVES, ORDER, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root.SKY_TOWN_LINE?.on) return;
  const STYLE = root.SKY_TOWN_LINE.style | 0;

  const S = root.skyLineMoves = { ...api, active: null, queued: null, ready: false, stats: { aerial: 0, whirl: 0, tumble: 0, bar: 0, crane: 0 }, trail: null };
  const I = () => root.__skyInternals, line = () => root.skyTownLine;
  let prevT = 0, chain = null, finish = null, craneFlight = false;
  const inZone = (c, id) => { const Z = MOVES[id].zone; return c.pos.x > Z[0] && c.pos.z > Z[1] && c.pos.x < Z[2] && c.pos.z < Z[3] && Math.abs(c.pos.y - Z[4]) < .55; };
  const heading = (c, id) => { const D = MOVES[id].dir, v = Math.hypot(c.vel.x, c.vel.z); return v > 2.5 && c.vel.x * D[0] + c.vel.z * D[1] > .6 * v; };
  // 次に出せる技：前の技の途中（先に押しておける）か、始まりの床の上で行く手を向いている時
  function next(c) {
    const a = S.active, bar = root.skySwing?.active, F = c.swingFlight;
    if (a) return a.id === 'aerial' && a.t > .2 ? 'whirl' : a.id === 'whirl' && a.t > a.p.T1 ? 'bar' : a.id === 'tumble' && a.t > a.p.T * .55 ? 'crane' : null;
    if (line()?.flight) return line().flight.t > .5 ? 'aerial' : null;
    if (bar) return bar.bar.id === 'oldtown-high-bar-1' && bar.bar.giant ? (bar.want ? 'tumble' : 'bar') : bar.bar.id === 'line-crane' && !bar.want ? 'crane' : null;
    if (chain === 'bar' && !c.onGround && c.state === 'normal') return 'tumble';
    if (chain === 'whirl' && !c.onGround) return 'bar';
    if (chain === 'crane') return 'crane';
    if (c.onGround && c.state === 'normal') { if (inZone(c, 'aerial') && (chain === 'far' || heading(c, 'aerial'))) return 'aerial'; if (inZone(c, 'whirl') && (chain === 'aerial' || heading(c, 'whirl'))) return 'whirl'; if (inZone(c, 'tumble') && (chain === 'bar' || heading(c, 'tumble'))) return 'tumble'; }
    return null;
  }
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked) return null; const moving = S.active || line()?.flight || root.skySwing?.active || !c.onGround; return !moving && !S.queued && root.skyParry?.tier ? null : next(c); };   // かわしの合図は、床にいて何も押していない時だけ先（技の途中・先に押した分は消さない）
  const puff = (c, n, v) => I().ur?.(c.pos.x, c.pos.y + .06, c.pos.z, n, 'dust', v, .6);
  function begin(id, c) {
    const at0 = [c.pos.x, c.pos.y, c.pos.z], p = STYLE && id === 'aerial' ? wallPlan(at0, I().U.gravity, chain === 'far', STYLE === 3) : STYLE && id === 'whirl' ? hookPlan(at0, I().U.gravity) : plan(id, c.pos, I().U.gravity); S.active = { id, p, t: 0, yaw0: c.yaw, side: 1 }; S.queued = null; S.stats[id]++; chain = id; root.skyLandingRoll?.cancel?.();
    c.jumpBuf = 0; c.coyote = 0; c.onGround = false; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; }
    I().Tt?.jump?.(); root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'line_' + id);
  }
  function end(c, a) {
    const p = a.p, v = S.speedAt; S.active = null;
    if (p.land) { c.onGround = true; const s = p.speed; c.vel.set(v[0] / v[3] * s, 0, v[2] / v[3] * s); I().Tt?.land?.(6); }
    else if (p.slide) { c.onGround = true; c.vel.set(8, 0, 0); c.slideCD = 0; c.crouchPressed = true; chain = 'crane'; I().Tt?.land?.(7); }
    else { c.onGround = false; c.airT = 0; c.vel.set(...p.out); c.jumpBuf = 0; }
  }
  // 毎歩（town-line.js の step の口から）。真を返したら、その歩の人の動きはここで済んでいる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { S.active = null; S.queued = null; chain = null; finish = null; S.ready = false; prevT = t; return false; } prevT = t;
    const bar = root.skySwing?.active;
    if (!S.active) {   // どこから来たか
      if (STYLE) { const F = line()?.flight; if (F && !S.flew) { S.flew = true; puff(c, 26, 4); c.shake = Math.max(c.shake || 0, .26); g.Tt?.land?.(8); } else if (S.flew && !F) { S.flew = false; if (c.onGround) { puff(c, 34, 3.4); c.shake = Math.max(c.shake || 0, .42); g.Tt?.land?.(11); } } }   // 蹴って出る・重く着く
      if (line()?.flight) chain = 'far'; else if (bar?.bar.id === 'oldtown-high-bar-1') chain = 'bar'; else if (bar?.bar.id === 'line-crane') { chain = 'crane'; craneFlight = true; }
      else if (craneFlight && c.onGround) { craneFlight = false; chain = null; finish = { t: 0, yaw: Math.atan2(c.vel.x, c.vel.z) }; { const v = Math.hypot(c.vel.x, c.vel.z), k = Math.min(1, 5.5 / Math.max(.1, v)); c.vel.x *= k; c.vel.z *= k; }   /* 三点着地で受け止める（先は鐘楼の壁） */ g.Tt?.land?.(9); c.shake = Math.max(c.shake || 0, .3); }
      else if (chain && c.onGround && c.state === 'normal') { S.idle = (S.idle || 0) + dt; if (S.idle > .5) { chain = null; S.queued = null; } } else S.idle = 0;
      if (chain === 'crane' && !bar && c.pos.y < 9) { chain = null; if (!c.onGround) craneFlight = craneFlight && c.pos.y > 7; }
    }
    if (finish) { if (finish.t < .3) root.skyLandingRoll?.cancel?.(); finish.t += dt; if (finish.t > (STYLE ? .5 : .62) || !c.onGround || c.state !== 'normal') finish = null; }
    const id = S.next();
    if (c.jumpBuf > 0 && id && !line()?.ride) { S.queued = id; c.jumpBuf = 0; }
    if (S.queued && id !== S.queued) S.queued = null;
    S.ready = !!id && S.queued !== id;
    if (S.queued && !S.active) {
      if (MOVES[id] && c.onGround && c.state === 'normal') { begin(id, c); S.ready = false; }
      else if (id === 'bar' && bar?.bar.giant && !bar.want) { root.skySwing.press(); S.queued = null; S.stats.bar++; }
      else if (id === 'crane' && bar?.bar.id === 'line-crane' && !bar.want) { root.skySwing.press(); S.queued = null; S.stats.crane++; }
    }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = a.p.at(Math.min(a.t, a.p.T)), v = [(now[0] - was[0]) / dt, (now[1] - was[1]) / dt, (now[2] - was[2]) / dt]; v.push(Math.max(.01, Math.hypot(v[0], v[2]))); if (!over || !S.speedAt) S.speedAt = v;
    c.pos.set(now[0], now[1], now[2]); c.vel.set(v[0], v[1], v[2]); c.onGround = false; c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false;
    c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12); S.guarding = true;
    if (a.p.look) { const to = a.p.look(a.t) + PI, d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)); c.yaw += Math.max(-7 * dt, Math.min(7 * dt, d)); }   // 直角に曲がる技は、カメラも行く手へ
    if (over) { end(c, a); S.guarding = false; }
    return true;
  };
  // ── 絵 ──
  S.pose = () => {
    const c = I()?.c; if (!c) return null; const base = { leap: true, kind: 'line', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 30, needs: true }, a = S.active;
    if (!a) { if (!finish) return null; const p = clamp(finish.t / (STYLE ? .5 : .62)); if (STYLE) return { ...base, just: 'finish', phase: p, moveClip: 'dodgeMove_lineAbsorb', movePhase: p, yaw: finish.yaw, low: c.pos.y, air: false, up: false, hold: 1 - smooth(.7, 1, p) }; return { ...base, just: 'finish', phase: p, moveClip: 'dodgeMove_lineFinish', movePhase: p, yaw: finish.yaw, low: c.pos.y, air: false, up: false, hold: 1 - smooth(.75, 1, p) }; }
    const p = a.p, u = clamp(a.t / p.T), air = { ...base, just: a.id, phase: u, hip: c.pos.y + .92, floor: 0, low: c.pos.y, air: true, up: true };
    if (p.wall) { const [k, q] = p.seg(a.t), e = p.spring ? TURN : 0; air.floor = k < 4 ? 11.9 : p.spring && q < .75 ? 11.9 : 14.6;
      const pitch = k === 0 ? (p.roll ? TURN * smooth(.05, .92, q) : 0) : k === 1 ? .2 * Math.sin(PI * q) - .22 * smooth(.6, 1, q) : k === 2 ? -.22 : k === 3 ? mix(-.22, p.spring ? 1.5 : .25, smooth(.2, 1, q)) : p.spring ? mix(1.5, TURN, smooth(0, .95, q)) : mix(.25, 0, smooth(.4, 1, q));
      if (k < 2) air.floor = p.at(0)[1]; if (k === 0) Object.assign(air, { air: false }); return { ...air, yaw: p.yaw(), pitch, moveClip: 'dodgeMove_' + (p.spring ? 'lineWallSpring' : 'lineWall'), movePhase: p.clipAt(a.t), quick: 34 }; }
    if (p.hook) { const f = clamp(a.t / p.T1), k = clamp((a.t - p.T1) / (p.T - p.T1)); air.floor = POLE.y0; return { ...air, yaw: p.yaw(a.t), pitch: .22 * Math.sin(PI * f) * (1 - k) - .3 * smooth(.3, 1, k), roll: -.62 * smooth(.75, 1, f) * (1 - smooth(.8, 1, k)), moveClip: 'dodgeMove_linePoleSwing', movePhase: f < 1 ? .4 * f : .4 + .6 * k }; }
    if (a.id === 'aerial') { const k = clamp((a.t - p.T0) / (p.T - p.T0)); air.floor = k < .5 ? 11.9 : k > .86 ? 14.6 : 11.9; return { ...air, yaw: p.yaw(), roll: -TURN * smooth(.08, .84, k), pitch: .35 * Math.sin(PI * k), moveClip: 'dodgeMove_lineAerial', movePhase: k }; }
    if (a.id === 'whirl') { const f = clamp(a.t / p.T1); air.floor = POLE.y0; if (f < 1) return { ...air, yaw: p.yaw(0), pitch: 1.0 * smooth(.15, 1, f), moveClip: 'dodgeMove_lineWhirl', movePhase: .4 * f, shift: { x: 0, y: 0, z: -.75 * smooth(.5, 1, f) } };
      const k = clamp((a.t - p.T1) / (p.T - p.T1)), s = p.spin(a.t), out = .98 * (1 - smooth(.88, 1, k) * .7); return { ...air, hip: c.pos.y + .92 + .1 * Math.sin(k * PI * 2.5), yaw: s, pitch: 1.0 + .42 * smooth(0, .15, k) - .9 * smooth(.86, 1, k), moveClip: 'dodgeMove_lineWhirl', movePhase: .4 + .6 * k, shift: { x: -Math.sin(s) * out, y: 0, z: -Math.cos(s) * out } }; }
    // 棟：側転（体の横へ 1 回転）→ 振り向いて後ろ手つき → 伸身の後方宙返り、最後に半ひねりで前を向く
    const [k, q] = p.at3(u), C = MOVES.tumble.clip, a1 = k > 0 ? 1 : q, a2 = k > 1 ? 1 : k ? q : 0, a3 = k > 1 ? q : 0; air.floor = 14.98 - .1 * smooth(.9, 1, u);
    return { ...air, yaw: PI / 2 + PI * smooth(.55, 1, a1), roll: -TURN * smooth(.04, .9, a1), pitch: -TURN * smooth(.02, .96, a2) - TURN * smooth(.05, .82, a3), twist: PI * smooth(.62, .97, a3), moveClip: 'dodgeMove_lineTumble' + (STYLE ? 'Low' : ''), movePhase: mix(C[k], C[k + 1], q) };
  };
  // カメラ：技の間だけ横へ回り込む（操作する向き＝c.yaw は、直角に曲がる技だけが動かす）
  const ORBIT = { aerial: .34, whirl: 0, tumble: -.62, far: -.95 };
  let orbit = 0; S.orbit = dt => { const a = S.active, F = line()?.flight; let want = 0; if (a) want = ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .7; else if (F) want = ORBIT.far * smooth(.12, .4, F.t / F.T) * (1 - smooth(.66, .97, F.t / F.T)); orbit += (want - orbit) * (1 - Math.exp(-dt * 9)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  S.near = () => S.active ? (S.active.id === 'whirl' ? .25 : S.active.id === 'tumble' ? .2 : .1) : 0;
})(typeof window !== 'undefined' ? window : globalThis);
