// 東回り（旧市街、2026-12-30、docs/LAP_LINES_2026-12-30.md）。12/30 から既定（?eastlap=0 で前、RULE）。技は 1 つずつ独立：戸板だけで終われる・風車だけで始められる。東の塔の上から始まる（登る道の続き）。土台は line-kit.js。
//   ① 塔の上の戸板に飛び乗り、長い坂を滑り降りる。左右に倒して、登ってくる追手をはね飛ばす → 坂の下の縁石に当たる瞬間に跳ぶ
//   → ② 海の上で回る風車の羽根につかまり、上を越えた所で放す。町の上 17 m を飛んで南東の家の屋根へ
//   吊り橋は外した（12/30 朝、本人「謎のハシゴ意味不明」）。屋根からは、普段の町をそのまま走る。
//   早い・遅いは手前へ転がり、そこでは噛まれる。床・壁は足さない（戸板・風車は当たりなし）。
(root => {
  const M = typeof module === 'object' && module.exports ? require('./line-kit.js') : root.SKY_LAP?.math; if (!M) return;
  const { PI, TURN, clamp, smooth, mix, mix3, turn, flat, face, arc, segs, W, E, SOUTH, HIP, REACH, tumble, lipOf } = M, DEG = PI / 180;
  // ① 坂：東の塔（x 45）から外周（x 61.5）まで。1 段 .195 m で .12 m 下がる
  const SLOPE = Object.freeze({ z: -13, side: .74, x0: 46.4, x1: 60.5, v0: 7, v1: 13.5, steer: 3.2, hit: .5, half: .95, foes: [[51.2, -12.5], [54.2, -13.55], [57.2, -12.45]] }), slopeY = x => 13.8 - (x - 44.97) * .6154;
  const SLIDE = (() => { const L = SLOPE.x1 - SLOPE.x0, T = 2 * L / (SLOPE.v0 + SLOPE.v1); return { T, x: t => { t = clamp(t, 0, T); return SLOPE.x0 + SLOPE.v0 * t + (SLOPE.v1 - SLOPE.v0) * t * t / (2 * T); } }; })();
  // ② 風車：羽根は南北の面で回る。ph＝真上から北への角度（回ると減る）
  const MILL = Object.freeze({ x: 57, body: 57.55, y: 12, z: -4, R: 6.6, idle: .5, grab: 100 * DEG, let: -38 * DEG, w0: 1.55, w1: 2.35, jump: .74, low: 152 * DEG, hop: .56 });
  const ride = grab => { const L = grab - MILL.let, T = 2 * L / (MILL.w0 + MILL.w1), k = (MILL.w1 - MILL.w0) / T; return { T, ph: t => grab - (t < T ? MILL.w0 * t + k * t * t / 2 : L + MILL.w1 * (t - T)) }; }, RIDE = ride(MILL.grab), LOW = ride(MILL.low);   // LOW：外周の板から、下を通る羽根につかまる時
  const tip = ph => [MILL.body, MILL.y + MILL.R * Math.cos(ph), MILL.z - MILL.R * Math.sin(ph)];
  const trail = (ph, e = 1) => { const y = -1 + .3 * Math.cos(ph) - .55 * e * Math.sin(ph), z = -.3 * Math.sin(ph) - .55 * e * Math.cos(ph), l = Math.hypot(y, z); return [0, y / l, z / l]; };   // 握った手から体への向き：重さ・外へ引かれる力・遅れ
  const hang = (ph, e = 1) => { const h = tip(ph), b = trail(ph, e); return [h[0], h[1] + b[1] * REACH - HIP, h[2] + b[2] * REACH]; };
  const MOVES = Object.freeze({
    ita: { zone: [41.6, -14.3, 46.2, -8, 14.2, .9], solo: [[41, -14.3, 46, -9.6, 14, .75]], to: [48, -13], aim: .5 },
    hane: { zone: [59.4, -12.4, 61.9, -4.6, 3.6], solo: [[59.4, -11, 61.9, -7.8, 3.6, .3]], to: [57.5, -7.2], aim: .4 },   // 外周の板から、下を通る羽根へ（戸板を使わなくても、これだけで始められる）
  });
  const ORDER = ['ita', 'hane', 'oku'], NEXT = { ita: 'hane', hane: 'oku' };
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], { go } = lipOf(p, MOVES[id], air);
    if (id === 'ita') { const a = [44.1, 14.4, SLOPE.z], S = segs([go(a, 7.8), .34, SLIDE.T, .22]), s0 = [SLOPE.x0, slopeY(SLOPE.x0) + .12, SLOPE.z], A = S.at0[1] ? a : p, f = arc(A, s0, .34, g), y0 = face(p, a);
      return { id, ...S, side: 0, ride: true, slide: t => clamp(t - S.at0[2], 0, SLIDE.T), ground: k => k === 0, run: k => k === 2, at(t) { const [k, u] = S.seg(t); if (k === 0) return mix3(p, a, u); if (k === 1) return f(u * .34); const x = SLIDE.x(t - S.at0[2]) + (k === 3 ? .5 * u : 0); return [x, slopeY(x) + .12, SLOPE.z + this.side]; }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? y0 : k === 1 ? turn(E, SOUTH + .35, u) : SOUTH + .35; }, look: () => E,
        steer(a, w, dt) { const to = w && S.seg(a.t)[0] === 2 ? w[1] : 0; a.lean = (a.lean || 0) + (to - (a.lean || 0)) * (1 - Math.exp(-dt * 9)); this.side = clamp(this.side + a.lean * SLOPE.steer * dt, -SLOPE.side, SLOPE.side); }, just: S.at0[3], from: S.at0[2] + .3, drop: S.at0[2] + .3, then: 'korobi', calm: 'tomaru' }; }
    if (id === 'tomaru') { const to = [60.8, 3.6, -9.9], C = [60.75, 3.6, -8.7], T = .4, S = segs([T, .24]), f = arc(p, to, T, g); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: () => SOUTH, look: () => SOUTH, land: true, speed: 5, dir: SOUTH }; }   // 押さなければ、板から跳び降りて外周の板に立つ。戸板だけで終われる
    if (id === 'korobi') { const to = [60.75, 3.6, -8.4]; return tumble(id, p, to, Math.max(.5, flat(p, to) / 11), g, SOUTH, .9); }   // 早い・遅い：外周の板へ転がる
    if (id === 'hane') { const low = !air && p[1] < 4, R = low ? LOW : RIDE, grab = low ? MILL.low : MILL.grab, T0 = low ? Math.max(MILL.hop, flat(p, hang(grab, 0)) / 8.5) : MILL.jump, G = hang(grab, 0), S = segs([T0, R.T, .24]), f = arc(p, G, T0, g), ph = t => R.ph(Math.max(0, t - T0)), e = t => smooth(0, .3, t - T0), y = low ? face(p, G) : E;
      return { id, ...S, low, grab, jump: T0, hang: true, ph, ground: () => false, at: t => t < T0 ? f(t) : hang(ph(t), e(t)), slack: e, yaw: t => turn(y, SOUTH, smooth(.1, .8, t / T0)), look: t => turn(E, SOUTH, smooth(.1, 1, t / T0)), cueAt: t => t < T0 ? null : tip(ph(t)), just: S.at0[2], from: T0 + .45, drop: T0 + .6, then: 'otiru' }; }
    if (id === 'otiru') { const to = [55.4, 3.6, 2.5]; return tumble(id, p, to, 1.05, g, W, .9); }   // 早い・遅い：下の外周の板へ落ちて転がる
    if (id === 'oku') { const to = [44.8, 4.4, 8.6], C = [43.3, 4.4, 9.7], T = 1.36, S = segs([T, .3]), f = arc(p, to, T, g), y = face(p, to); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: () => y, look: t => turn(y, W, smooth(.5, 1, t / T)), land: true, speed: 7.5, dir: face(to, C) }; }
    return null;
  }
  const api = { MOVES, ORDER, NEXT, SLOPE, SLIDE, MILL, RIDE, LOW, slopeY, tip, hang, trail, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root.SKY_LAP.east) return;

  const S = root.skyLapLine, { herd, fx } = S, I = () => root.__skyInternals, level = () => /easy/.test(root.skyChallenge?.id || '') ? 1 : /normal/.test(root.skyChallenge?.id || '') ? 2 : 3;
  let P = null, board, mill, foes = [];
  const reset = () => { board = { mode: 'rest', p: [44.35, 14.5, SLOPE.z], v: [0, 0, 0], a: 0 }; mill = { ph: .4, w: MILL.idle, swing: null }; foes = []; };
  function build() { const K = S.shop('East lap props'); if (!K) return; const { G, box, M, put, block, seg } = K, wood = M(0x5a4335), dark = M(0x3a2c25), pale = M(0x7a6046), rope = M(0xd8c9a0), sail = M(0xe4e1d8, { side: 2 }), stone = M(0x6b7078), slate = M(0x3f4652), iron = M(0x2a2624);
    const B = new G.Group(); box.add(B); for (let i = 0; i < 4; i++) block(B, i % 2 ? pale : wood, 1.9, .08, .235, 0, 0, -.36 + i * .24); for (const x of [-.62, .62]) block(B, dark, .16, .05, .96, x, .06, 0); const ring = put(B, new G.Torus(.11, .022, 6, 12), iron, .3, .08, .28); ring.rotation.x = PI / 2;
    // 風車：石の台・木の塔・円すいの屋根・4 枚羽根
    const x = 54.6, t0 = put(box, new G.Cylinder(1.35, 2.0, 30, 10), stone, x, -7, MILL.z); t0.castShadow = false; put(box, new G.Cylinder(1.05, 1.35, 5.4, 10), wood, x, 10.7, MILL.z); put(box, new G.Cylinder(1.42, 1.42, .3, 10), dark, x, 8.1, MILL.z); put(box, new G.Cylinder(.05, 1.5, 2, 10), slate, x, 14.4, MILL.z); const ax = put(box, new G.Cylinder(.2, .2, 2.2, 8), dark, 55.95, MILL.y, MILL.z); ax.rotation.z = PI / 2;
    const F = new G.Group(); F.position.set(MILL.x, MILL.y, MILL.z); box.add(F); const hub = put(F, new G.Cylinder(.42, .42, .5, 10), dark); hub.rotation.z = PI / 2;
    for (let i = 0; i < 4; i++) { const V = new G.Group(); V.rotation.x = -i * PI / 2; F.add(V); block(V, wood, .16, MILL.R + .15, .2, 0, MILL.R / 2, 0); block(V, sail, .03, MILL.R - 1.7, 1.15, -.04, MILL.R / 2 + .75, .7); for (let j = 0; j < 6; j++) block(V, wood, .07, .07, 1.3, .02, 1.7 + j * .93, .64); block(V, wood, .08, MILL.R - 1.7, .08, .02, MILL.R / 2 + .75, 1.27); const grip = put(V, new G.Torus(.16, .035, 6, 14), rope, .3, MILL.R - .05, 0); grip.rotation.y = PI / 2; }
    { const X = root.skyPropMerge; if (X) { const still = new G.Group(); for (const m of box.children.filter(m => m.isMesh)) still.add(m); box.add(still); X.rigid(G, B, 'East board'); X.rigid(G, F, 'East windmill sails'); X.rigid(G, still, 'East windmill'); } }   // 部品 53 個 → 固まりごとに 1 つ
    P = { B, F }; draw(); }
  function draw() { P.B.position.set(...board.p); P.B.rotation.set(board.roll || 0, 0, board.mode === 'rest' ? -.05 : board.mode === 'ride' ? -Math.atan(.6154) : board.a); P.F.rotation.x = -mill.ph; }
  function begin(id, c, a) {
    if (id === 'ita') { foes = []; for (const [i, [x, z]] of SLOPE.foes.slice(0, level()).entries()) { const e = herd.bring([x, slopeY(x), z], 6); if (!e) continue; e.rise = { t: -.05 - i * .12, dur: .5 }; foes.push({ e, x, z, t: I().z.t }); } }
    if (id === 'hane') { const J = a.p.jump, cur = mill.ph - MILL.idle * J, q = PI / 2, d = a.p.grab - cur; mill.swing = { p0: mill.ph, d: d - Math.round(d / q) * q }; if (!a.p.low) { board.mode = 'loose'; board.v = [9, 6.5, -2]; } }
    if (id === 'otiru') herd.bring([51.9, 3.6, 2.5], 2, 6);
  }
  function end(id) { if (id === 'ita') { if (board.mode === 'ride') { board.mode = 'loose'; board.v = [8, 5, 1]; } for (const f of foes) if (herd.has(f.e)) herd.release(f.e); } if (id === 'hane') { mill.w = MILL.w1; mill.swing = null; } }
  function touch(id, k, c) { if (id === 'ita' && k === 2) { board.mode = 'ride'; I().Mn?.(SLIDE.T, 700, .8, .4, 'bandpass'); } if (id === 'ita' && k === 3) { fx.boom(.7); fx.puff(61.4, 4, c.pos.z, 20, 3); } if (id === 'hane' && k === 1) fx.whoosh(1.2); if (id === 'oku' && k === 0) fx.whoosh(1.1); }
  function frame(dt, c) { if (!P) { if (I()?.Geom && c) build(); if (!P) return; } const a = S.active, t = I().ceRef();
    // 戸板と、坂の追手
    if (a?.id === 'ita') { const [k] = a.p.seg(a.t); if (k >= 2) { board.mode = 'ride'; board.p = [c.pos.x, c.pos.y - .05, c.pos.z]; board.roll = .2 * (a.lean || 0); if (Math.random() < dt * 40) fx.puff(c.pos.x - .8, c.pos.y, c.pos.z, 1, 1.4);
        for (const f of foes) { if (f.hit || f.e.dead) continue; const dx = f.e.pos.x - c.pos.x, dz = f.e.pos.z - c.pos.z; if (dx < 1.15 && dx > -.8 && Math.abs(dz) < SLOPE.hit + .22) { f.hit = true; const s = Math.sign(f.z - SLOPE.z) || 1; f.e.rise = null; herd.fling(f.e, [7.5, 6.5, s * 7], s * 9); fx.hit(); I().Tt?.thud?.(1, 0); fx.puff(f.e.pos.x, f.e.pos.y + .6, f.e.pos.z, 14, 3); c.shake = Math.max(c.shake || 0, .3); } } } }
    else if (board.mode === 'loose') { board.v[1] -= 20 * dt; board.p = board.p.map((v, i) => v + board.v[i] * dt); board.a += 8 * dt; if (board.p[1] < -20) board.mode = 'gone'; }
    P.B.visible = board.mode !== 'gone';
    // 風車
    if (a?.id === 'hane') { if (a.t < a.p.jump && mill.swing) mill.ph = mill.swing.p0 - MILL.idle * a.t + mill.swing.d * smooth(0, a.p.jump, a.t); else mill.ph = a.p.ph(a.t); } else { mill.w += (MILL.idle - mill.w) * (1 - Math.exp(-dt * .7)); mill.ph -= mill.w * dt; }
    draw(); }
  S.add({ name: 'east', key: 'ita', final: 'oku', MOVES, ORDER, NEXT, extra: ['korobi', 'otiru', 'tomaru'], plan, begin, end, touch, frame, reset, ready: id => id === 'hane' || board.mode === 'rest', used: () => board.mode !== 'rest', away: c => Math.hypot(c.pos.x - 52, c.pos.z + 10) > 24,
    CLIP: { tomaru: ['lapStep', [.04, .8, 1]], ita: ['lapNagare', [0, 0, .06, .96, 1]], hane: ['lapKaze', [0, .22, .84, .9]], oku: ['lapKaze', [.84, .985, 1]] },
    pose(a, k, u, t, base, clip, endY) {
      if (a.id === 'ita') { if (k === 1) { clip('lapStep', mix(.04, .8, u)); } else { base.pitch = .24 * (a.lean || 0); base.roll = Math.atan(.6154) * .35 + .05 * Math.sin(t * 13); base.floor = a.p.at(t)[1]; if (k === 3) base.roll -= .3 * u; } }
      if (a.id === 'tomaru') { if (k || u > .6) base.floor = endY; if (k) base.air = false; }
      if (a.id === 'hane') { if (k === 0) base.pitch = -.15 * Math.sin(PI * u); else { const b = trail(a.p.ph(t), a.p.slack(t)); base.pitch = Math.atan2(-b[2], -b[1]); } }
      if (a.id === 'oku') { const b = trail(MILL.let), f0 = Math.atan2(-b[2], -b[1]); base.pitch = k === 0 ? mix(f0, TURN, smooth(.08, .9, u)) : TURN; if (k === 1 || u > .86) base.floor = endY; if (k === 1) { base.air = false; clip('kickLeap', mix(.8, 1, u)); } }
    },
    TOUCH: { ita: { 1: [5, 0, 10], 2: [10, .3, 16], 3: [12, .4, 0] }, hane: { 0: [8, .2, 14], 1: [7, .2, 0] }, oku: { 1: [12, .45, 30] } },
    ORBIT: { ita: .45, hane: a => 1.05 * smooth(.1, .7, a.t), oku: .5 }, NEAR: { ita: .7, hane: 1.6, oku: 1.3 } });
  S.lapEast = { hang, get state() { return { board, mill, foes }; } };
})(typeof window !== 'undefined' ? window : globalThis);
