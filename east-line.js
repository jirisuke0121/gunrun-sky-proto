// 東回り（旧市街、2026-12-30、docs/LAP_LINES_2026-12-30.md）。試作：?eastlap=1 のときだけ（RULE）。東の塔の上から始まる（登る道の続き）。土台は line-kit.js。
//   ① 塔の上の戸板に飛び乗り、長い坂を滑り降りる。左右に倒して、登ってくる追手をはね飛ばす → 坂の下の縁石に当たる瞬間に跳ぶ
//   → ② 海の上で回る風車の羽根につかまり、上を越えた所で放す。町の上 17 m を飛んで南東の家の屋根へ
//   → ③ 奈落に架かった朽ちた吊り橋。走った後ろから板が落ち、付いてきた追手も落ちる。西の綱が切れる瞬間に、中央屋上へ跳ぶ。
//   早い・遅いは手前へ転がり、そこでは噛まれる（吊り橋だけは、落ちた橋の端につかまって壁をよじ登る）。床・壁は足さない（戸板・風車・吊り橋は当たりなし。押さずに橋へ踏み出せば、板が落ちる）。
(root => {
  const M = typeof module === 'object' && module.exports ? require('./line-kit.js') : root.SKY_LAP?.math; if (!M) return;
  const { PI, TURN, clamp, smooth, mix, mix3, turn, flat, face, arc, segs, W, E, SOUTH, HIP, REACH, tumble, lipOf } = M, DEG = PI / 180;
  // ① 坂：東の塔（x 45）から外周（x 61.5）まで。1 段 .195 m で .12 m 下がる
  const SLOPE = Object.freeze({ z: -13, side: .74, x0: 46.4, x1: 60.5, v0: 7, v1: 13.5, steer: 3.2, hit: .5, half: .95, foes: [[51.2, -12.5], [54.2, -13.55], [57.2, -12.45]] }), slopeY = x => 13.8 - (x - 44.97) * .6154;
  const SLIDE = (() => { const L = SLOPE.x1 - SLOPE.x0, T = 2 * L / (SLOPE.v0 + SLOPE.v1); return { T, x: t => { t = clamp(t, 0, T); return SLOPE.x0 + SLOPE.v0 * t + (SLOPE.v1 - SLOPE.v0) * t * t / (2 * T); } }; })();
  // ② 風車：羽根は南北の面で回る。ph＝真上から北への角度（回ると減る）
  const MILL = Object.freeze({ x: 57, body: 57.55, y: 12, z: -4, R: 6.6, idle: .5, grab: 100 * DEG, let: -38 * DEG, w0: 1.55, w1: 2.35, jump: .74 });
  const RIDE = (() => { const L = MILL.grab - MILL.let, T = 2 * L / (MILL.w0 + MILL.w1), k = (MILL.w1 - MILL.w0) / T; return { T, ph: t => MILL.grab - (t < T ? MILL.w0 * t + k * t * t / 2 : L + MILL.w1 * (t - T)) }; })();
  const tip = ph => [MILL.body, MILL.y + MILL.R * Math.cos(ph), MILL.z - MILL.R * Math.sin(ph)];
  const trail = (ph, e = 1) => { const y = -1 + .3 * Math.cos(ph) - .55 * e * Math.sin(ph), z = -.3 * Math.sin(ph) - .55 * e * Math.cos(ph), l = Math.hypot(y, z); return [0, y / l, z / l]; };   // 握った手から体への向き：重さ・外へ引かれる力・遅れ
  const hang = (ph, e = 1) => { const h = tip(ph), b = trail(ph, e); return [h[0], h[1] + b[1] * REACH - HIP, h[2] + b[2] * REACH]; };
  // ③ 吊り橋：南東の家の屋根 → 中央屋上。u は 0（東）〜 1（西）
  const BRIDGE = Object.freeze({ x0: 41, x1: 14.5, z: 11, y0: 4.45, y1: 8, sag: 1.15, v0: 9, v1: 11.6, snap: .87, plank: .6 }), LONG = BRIDGE.x0 - BRIDGE.x1, deck = (u, off = 0) => [mix(BRIDGE.x0, BRIDGE.x1, u), mix(BRIDGE.y0, BRIDGE.y1, u) - BRIDGE.sag * 4 * u * (1 - u), BRIDGE.z + off];
  const DASH = (() => { const L = LONG * BRIDGE.snap, T = 2 * L / (BRIDGE.v0 + BRIDGE.v1), a = (BRIDGE.v1 - BRIDGE.v0) / (2 * T); return { T, u: t => (BRIDGE.v0 * t + a * t * t) / LONG }; })();
  const MOVES = Object.freeze({
    ita: { zone: [41.6, -14.3, 46.2, -8, 14.2, .9], solo: [[41, -14.3, 46, -9.6, 14, .75]], to: [48, -13], aim: .5 },
    hashi: { zone: [40.9, 5, 46.6, 14.1, 4.4], solo: [[40.9, 9.4, 43.2, 12.6, 4.4]], to: [36, 11], aim: .3, wait: 3 },
  });
  const ORDER = ['ita', 'hane', 'oku', 'hashi', 'noru'], NEXT = { ita: 'hane', hane: 'oku', oku: 'hashi', hashi: 'noru' };
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], { go } = lipOf(p, MOVES[id], air);
    if (id === 'ita') { const a = [44.1, 14.4, SLOPE.z], S = segs([go(a, 7.8), .34, SLIDE.T, .22]), s0 = [SLOPE.x0, slopeY(SLOPE.x0) + .12, SLOPE.z], A = S.at0[1] ? a : p, f = arc(A, s0, .34, g), y0 = face(p, a);
      return { id, ...S, side: 0, ride: true, slide: t => clamp(t - S.at0[2], 0, SLIDE.T), ground: k => k === 0, run: k => k === 2, at(t) { const [k, u] = S.seg(t); if (k === 0) return mix3(p, a, u); if (k === 1) return f(u * .34); const x = SLIDE.x(t - S.at0[2]) + (k === 3 ? .5 * u : 0); return [x, slopeY(x) + .12, SLOPE.z + this.side]; }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? y0 : k === 1 ? turn(E, SOUTH + .35, u) : SOUTH + .35; }, look: () => E,
        steer(a, w, dt) { const to = w && S.seg(a.t)[0] === 2 ? w[1] : 0; a.lean = (a.lean || 0) + (to - (a.lean || 0)) * (1 - Math.exp(-dt * 9)); this.side = clamp(this.side + a.lean * SLOPE.steer * dt, -SLOPE.side, SLOPE.side); }, just: S.at0[3], from: S.at0[2] + .3, drop: S.at0[2] + .3, then: 'korobi' }; }
    if (id === 'korobi') { const to = [60.75, 3.6, -8.4]; return tumble(id, p, to, Math.max(.5, flat(p, to) / 11), g, SOUTH, .9); }   // 早い・遅い：外周の板へ転がる
    if (id === 'hane') { const T0 = MILL.jump, G = hang(MILL.grab, 0), S = segs([T0, RIDE.T, .24]), f = arc(p, G, T0, g), ph = t => RIDE.ph(Math.max(0, t - T0)), e = t => smooth(0, .3, t - T0);
      return { id, ...S, hang: true, ph, ground: () => false, at: t => t < T0 ? f(t) : hang(ph(t), e(t)), slack: e, yaw: t => turn(E, SOUTH, smooth(.1, .8, t / T0)), look: t => turn(E, SOUTH, smooth(.1, 1, t / T0)), cueAt: t => t < T0 ? null : tip(ph(t)), just: S.at0[2], from: T0 + .45, drop: T0 + .6, then: 'otiru' }; }
    if (id === 'otiru') { const to = [55.4, 3.6, 2.5]; return tumble(id, p, to, 1.05, g, W, .9); }   // 早い・遅い：下の外周の板へ落ちて転がる
    if (id === 'oku') { const to = [44.8, 4.4, 8.6], C = [43.3, 4.4, 9.7], T = 1.36, S = segs([T, .3]), f = arc(p, to, T, g), y = face(p, to); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: () => y, look: t => turn(y, W, smooth(.5, 1, t / T)), land: true, speed: 7.5, dir: face(to, C) }; }
    if (id === 'hashi') { const a = [41.2, 4.4, BRIDGE.z], S = segs([go(a, 8.4), DASH.T, .24]), y0 = face(p, a), u = t => DASH.u(clamp(t - S.at0[1], 0, DASH.T + .24));
      return { id, ...S, u, ground: k => k === 0, run: k => k > 0, at: t => { const [k, q] = S.seg(t); if (k === 0) return mix3(p, a, q); const v = u(t), h = deck(v, .1 * Math.sin(t * 3.1)); h[1] += .05 * Math.sin(t * 21) - (k === 2 ? .7 * q * q : 0); return mix3(S.at0[1] ? a : p, h, clamp((t - S.at0[1]) / .16)); }, yaw: t => S.seg(t)[0] === 0 ? y0 : W, look: () => W, just: S.at0[2], from: S.at0[1] + 1, drop: S.at0[1] + 1.1, then: 'tsukamaru' }; }
    if (id === 'tsukamaru') {   // 早い・遅い：切れた橋の端につかまり、壁に叩きつけられてから、よじ登る
      const c = [BRIDGE.x1, BRIDGE.y1], r0 = Math.max(2.4, Math.hypot(p[0] - c[0], p[1] - c[1])), a0 = Math.atan2(c[1] - p[1], p[0] - c[0]), T0 = .42 + r0 * .03, S = segs([T0, .22, .95, .45]), sw = u => { const a = mix(a0, 80 * DEG, u * u), r = mix(r0, 3.3, u); return [Math.max(14.8, c[0] + Math.cos(a) * r), c[1] - Math.sin(a) * r, BRIDGE.z]; }, h = sw(1), top = [13.4, 8, BRIDGE.z], up = [14.72, 7.8, BRIDGE.z];
      return { id, ...S, open: S.at0[3], ground: k => k === 3, at: t => { const [k, u] = S.seg(t); return k === 0 ? sw(u) : k === 1 ? h : k === 2 ? u < .72 ? mix3(h, up, u / .72) : mix3(up, top, smooth(.72, 1, u)) : top; }, yaw: () => W, look: () => W, land: true, speed: 0, dir: W }; }
    if (id === 'noru') { const to = [12.5, 8, BRIDGE.z], C = [11, 8, 10.8], T = Math.max(.66, flat(p, to) / 9.4), S = segs([T, .3]), f = arc(p, to, T, g); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: () => W, look: () => W, land: true, speed: 8, dir: W }; }
    return null;
  }
  const api = { MOVES, ORDER, NEXT, SLOPE, SLIDE, MILL, RIDE, BRIDGE, DASH, slopeY, tip, hang, trail, deck, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root.SKY_LAP.east) return;

  const S = root.skyLapLine, { herd, fx } = S, I = () => root.__skyInternals, level = () => /easy/.test(root.skyChallenge?.id || '') ? 1 : /normal/.test(root.skyChallenge?.id || '') ? 2 : 3;
  let P = null, board, mill, bridge, foes = [], riders = [];
  const reset = () => { board = { mode: 'rest', p: [44.35, 14.5, SLOPE.z], v: [0, 0, 0], a: 0 }; mill = { ph: .4, w: MILL.idle, swing: null }; bridge = { fall: new Map(), cut: 0, on: false }; foes = []; riders = []; if (P) for (const k of P.planks) k.m.visible = true; };
  const N_PLANK = Math.floor(LONG / BRIDGE.plank), bad = i => (i * 7 + 3) % 11 === 0 || i === 21;   // もう抜けている板
  function build() { const K = S.shop('East lap props'); if (!K) return; const { G, box, M, put, block, seg } = K, wood = M(0x5a4335), dark = M(0x3a2c25), pale = M(0x7a6046), rope = M(0xd8c9a0), sail = M(0xe4e1d8, { side: 2 }), stone = M(0x6b7078), slate = M(0x3f4652), iron = M(0x2a2624);
    const B = new G.Group(); box.add(B); for (let i = 0; i < 4; i++) block(B, i % 2 ? pale : wood, 1.9, .08, .235, 0, 0, -.36 + i * .24); for (const x of [-.62, .62]) block(B, dark, .16, .05, .96, x, .06, 0); const ring = put(B, new G.Torus(.11, .022, 6, 12), iron, .3, .08, .28); ring.rotation.x = PI / 2;
    // 風車：石の台・木の塔・円すいの屋根・4 枚羽根
    const x = 54.6, t0 = put(box, new G.Cylinder(1.35, 2.0, 30, 10), stone, x, -7, MILL.z); t0.castShadow = false; put(box, new G.Cylinder(1.05, 1.35, 5.4, 10), wood, x, 10.7, MILL.z); put(box, new G.Cylinder(1.42, 1.42, .3, 10), dark, x, 8.1, MILL.z); put(box, new G.Cylinder(.05, 1.5, 2, 10), slate, x, 14.4, MILL.z); const ax = put(box, new G.Cylinder(.2, .2, 2.2, 8), dark, 55.95, MILL.y, MILL.z); ax.rotation.z = PI / 2;
    const F = new G.Group(); F.position.set(MILL.x, MILL.y, MILL.z); box.add(F); const hub = put(F, new G.Cylinder(.42, .42, .5, 10), dark); hub.rotation.z = PI / 2;
    for (let i = 0; i < 4; i++) { const V = new G.Group(); V.rotation.x = -i * PI / 2; F.add(V); block(V, wood, .16, MILL.R + .15, .2, 0, MILL.R / 2, 0); block(V, sail, .03, MILL.R - 1.7, 1.15, -.04, MILL.R / 2 + .75, .7); for (let j = 0; j < 6; j++) block(V, wood, .07, .07, 1.3, .02, 1.7 + j * .93, .64); block(V, wood, .08, MILL.R - 1.7, .08, .02, MILL.R / 2 + .75, 1.27); const grip = put(V, new G.Torus(.16, .035, 6, 14), rope, .3, MILL.R - .05, 0); grip.rotation.y = PI / 2; }
    // 吊り橋：柱・綱・板
    for (const [px, py] of [[41.35, 4.4], [14.15, 8]]) for (const s of [-.95, .95]) { block(box, wood, .2, 1.2, .2, px, py + .55, BRIDGE.z + s); block(box, dark, .3, .14, .3, px, py + 1.12, BRIDGE.z + s); }
    const planks = []; for (let i = 0; i < N_PLANK; i++) { if (bad(i)) continue; const m = block(box, i % 3 ? wood : pale, BRIDGE.plank * .74, .06, 1.25, 0, 0, 0); m.castShadow = true; planks.push({ m, i, u: (i + .5) / N_PLANK }); }
    const lines = []; for (const s of [-.68, .68]) for (const h of [0, 1.05]) for (let i = 0; i < 14; i++) lines.push({ m: block(box, rope, 1, 1, 1, 0, 0, 0), s, h, i }); for (const l of lines) l.m.castShadow = false;
    const tail = [-.3, .3].map(s => { const m = block(box, rope, 1, 1, 1, 0, 0, 0); m.visible = false; return { m, s }; });   // 切れた後、西の柱から壁に垂れる綱（つかまる綱）
    P = { seg, B, F, planks, lines, tail }; draw(); }
  function draw() { P.B.position.set(...board.p); P.B.rotation.set(board.roll || 0, 0, board.mode === 'rest' ? -.05 : board.mode === 'ride' ? -Math.atan(.6154) : board.a); P.F.rotation.x = -mill.ph; }
  // 切れた橋の形：cut 0＝張っている・1＝西の端が切れて、東の柱から垂れる（西に残った 1 本は、つかまった人の物）
  const drop = (u, y) => y - bridge.cut * bridge.cut * 13 * u * u;
  function begin(id, c, a) {
    if (id === 'ita') { foes = []; for (const [i, [x, z]] of SLOPE.foes.slice(0, level()).entries()) { const e = herd.bring([x, slopeY(x), z], 6); if (!e) continue; e.rise = { t: -.05 - i * .12, dur: .5 }; foes.push({ e, x, z, t: I().z.t }); } }
    if (id === 'hane') { const cur = mill.ph - MILL.idle * MILL.jump, q = PI / 2, d = MILL.grab - cur; mill.swing = { p0: mill.ph, d: d - Math.round(d / q) * q }; board.mode = 'loose'; board.v = [9, 6.5, -2]; }
    if (id === 'hashi') { bridge.on = true; bridge.t0 = null; riders = []; const got = herd.near(2, 15, e => e.pos.y > 2); if (!got.length) { const e = herd.bring([44.5, 4.4, 11], 6, 9); if (e) got.push(e); } for (const [i, e] of got.entries()) { const from = e.pos.toArray(), R = { e, lag: .1 + i * .075, off: i ? -.28 : .28, end: i ? .36 : .56 }; riders.push(R); herd.hold(e, () => { const A = S.active; if (A?.id !== 'hashi') return null; const u = A.p.u(A.t) - R.lag, k = clamp(A.t / .55); return mix3(from, u < 0 ? [41.4 - u * 20, 4.4, 11 + R.off] : deck(u, R.off), smooth(0, 1, k)); }, E); } }
    if (id === 'otiru') herd.bring([51.9, 3.6, 2.5], 2, 6);
    if (id === 'tsukamaru') herd.bring([8.6, 8, 12.4], 2, 6);   // よじ登る先で、追手が待つ
    if (id === 'noru' || id === 'tsukamaru') { bridge.snap = true; fx.boom(.6); I().Mn?.(.12, 1500, 1.5, .55, 'bandpass'); for (const R of riders) if (herd.has(R.e)) herd.fling(R.e, [-4, 1, R.off * 3], 3); }
  }
  function end(id) { if (id === 'ita') { if (board.mode === 'ride') { board.mode = 'loose'; board.v = [8, 5, 1]; } for (const f of foes) if (herd.has(f.e)) herd.release(f.e); } if (id === 'hane') { mill.w = MILL.w1; mill.swing = null; } }
  function touch(id, k, c) { if (id === 'ita' && k === 2) { board.mode = 'ride'; I().Mn?.(SLIDE.T, 700, .8, .4, 'bandpass'); } if (id === 'ita' && k === 3) { fx.boom(.7); fx.puff(61.4, 4, c.pos.z, 20, 3); } if (id === 'hane' && k === 1) fx.whoosh(1.2); if (id === 'oku' && k === 0) fx.whoosh(1.1); if (id === 'hashi' && k === 2) I().Mn?.(.2, 900, 1.6, .6, 'bandpass'); }
  function frame(dt, c) { if (!P) { if (I()?.Geom && c) build(); if (!P) return; } const a = S.active, t = I().ceRef();
    // 戸板と、坂の追手
    if (a?.id === 'ita') { const [k] = a.p.seg(a.t); if (k >= 2) { board.mode = 'ride'; board.p = [c.pos.x, c.pos.y - .05, c.pos.z]; board.roll = .2 * (a.lean || 0); if (Math.random() < dt * 40) fx.puff(c.pos.x - .8, c.pos.y, c.pos.z, 1, 1.4);
        for (const f of foes) { if (f.hit || f.e.dead) continue; const dx = f.e.pos.x - c.pos.x, dz = f.e.pos.z - c.pos.z; if (dx < 1.15 && dx > -.8 && Math.abs(dz) < SLOPE.hit + .22) { f.hit = true; const s = Math.sign(f.z - SLOPE.z) || 1; f.e.rise = null; herd.fling(f.e, [7.5, 6.5, s * 7], s * 9); fx.hit(); I().Tt?.thud?.(1, 0); fx.puff(f.e.pos.x, f.e.pos.y + .6, f.e.pos.z, 14, 3); c.shake = Math.max(c.shake || 0, .3); } } } }
    else if (board.mode === 'loose') { board.v[1] -= 20 * dt; board.p = board.p.map((v, i) => v + board.v[i] * dt); board.a += 8 * dt; if (board.p[1] < -20) board.mode = 'gone'; }
    P.B.visible = board.mode !== 'gone';
    // 風車
    if (a?.id === 'hane') { if (a.t < MILL.jump && mill.swing) mill.ph = mill.swing.p0 - MILL.idle * a.t + mill.swing.d * smooth(0, MILL.jump, a.t); else mill.ph = a.p.ph(a.t); } else { mill.w += (MILL.idle - mill.w) * (1 - Math.exp(-dt * .7)); mill.ph -= mill.w * dt; }
    draw();
    // 吊り橋：人が通った板から落ちる。輪で走らずに踏み出しても落ちる
    const near = Math.hypot(c.pos.x - 28, c.pos.z - 11) < 60; if (bridge.snap) bridge.cut = Math.min(1.4, bridge.cut + dt * 1.5);
    const run = a?.id === 'hashi' && a.p.seg(a.t)[0] > 0 ? a.p.u(a.t) : -1;
    if (run >= 0) for (const R of riders) if (herd.has(R.e) && run - R.lag > R.end) { herd.fling(R.e, [-5, .5, R.off * 5], R.off * 12); fx.puff(R.e.pos.x, R.e.pos.y, R.e.pos.z, 10, 2); I().Mn?.(.1, 800, 1.4, .5, 'bandpass'); }
    for (const k of P.planks) { let q = bridge.fall.get(k.i); if (!q) { const own = run >= 0 && k.u < run - (Math.max(.028, ...riders.filter(R => herd.has(R.e)).map(R => R.lag + .02)) + .05 * (((k.i * 13) % 7) / 7)), step = !S.active && c.pos.x < 40.8 && c.pos.x > 14.6 && Math.abs(c.pos.z - 11) < 1 && Math.abs(c.pos.y - deck(k.u)[1]) < 1.4 && Math.abs(c.pos.x - deck(k.u)[0]) < .8; if (own || step || bridge.cut > .02 && k.u > .05) { const h = deck(k.u); q = { p: h, v: [((k.i * 5) % 3 - 1) * .8, step || own ? -.5 : -2 - 9 * k.u, ((k.i * 11) % 5 - 2) * .5], a: 0, w: ((k.i * 3) % 5 - 2) * 2.4 }; bridge.fall.set(k.i, q); if (own && k.i % 3 === 0) I().Mn?.(.05, 1400 + k.i * 20, 1.8, .3, 'bandpass'); } }
      if (q) { q.v[1] -= 20 * dt; q.p = q.p.map((v, i) => v + q.v[i] * dt); q.a += q.w * dt; k.m.visible = q.p[1] > -22; k.m.position.set(...q.p); k.m.rotation.set(q.a * .6, 0, q.a); } else if (near) { const h = deck(k.u, .05 * Math.sin(t * 1.1 + k.u * 5)), e = deck(k.u + .01); k.m.position.set(h[0], h[1] - .05 + .03 * Math.sin(t * 1.7 + k.u * 9), h[2]); k.m.rotation.set(.05 * Math.sin(t * 1.3 + k.u * 7), 0, Math.atan2(e[1] - h[1], e[0] - h[0]) + PI); } }
    for (const l of P.tail) { l.m.visible = near && !!bridge.snap; if (l.m.visible) P.seg(l.m, [14.55, 8.25, 11 + l.s], [14.72, 4.2, 11 + l.s * .8 + .06 * Math.sin(t * 2 + l.s)], .05); }
    if (near) for (const l of P.lines) { const f = i => { const u = i / 14, h = deck(u, l.s + .05 * Math.sin(t * 1.1 + u * 5)); return [h[0] + bridge.cut * u * u * 9, Math.max(-24, drop(u, h[1] + l.h * (1 - .25 * Math.sin(PI * u)))), h[2]]; }; P.seg(l.m, f(l.i), f(l.i + 1), .045); }
  }
  S.add({ name: 'east', key: 'hane', final: 'noru', MOVES, ORDER, NEXT, extra: ['korobi', 'otiru', 'tsukamaru'], plan, begin, end, touch, frame, reset, ready: id => id === 'ita' ? board.mode === 'rest' : id === 'hashi' ? !bridge.on : true, used: () => board.mode !== 'rest' || bridge.on, away: c => [[52, -13], [28, 11]].every(q => Math.hypot(c.pos.x - q[0], c.pos.z - q[1]) > 24),
    CLIP: { ita: ['lapNagare', [0, 0, .06, .96, 1]], hane: ['lapKaze', [0, .22, .84, .9]], oku: ['lapKaze', [.84, .985, 1]], hashi: ['lapNagare', [0, 0, 0, 0]], tsukamaru: ['lapKaze', [.3, .26, .3, .3, .3]], noru: ['kickLeap', [.02, .62, 1]] },
    pose(a, k, u, t, base, clip, endY) {
      if (a.id === 'ita') { if (k === 1) { clip('lapStep', mix(.04, .8, u)); } else { base.pitch = .24 * (a.lean || 0); base.roll = Math.atan(.6154) * .35 + .05 * Math.sin(t * 13); base.floor = a.p.at(t)[1]; if (k === 3) base.roll -= .3 * u; } }
      if (a.id === 'hane') { if (k === 0) base.pitch = -.15 * Math.sin(PI * u); else { const b = trail(a.p.ph(t), a.p.slack(t)); base.pitch = Math.atan2(-b[2], -b[1]); } }
      if (a.id === 'oku') { const b = trail(MILL.let), f0 = Math.atan2(-b[2], -b[1]); base.pitch = k === 0 ? mix(f0, TURN, smooth(.08, .9, u)) : TURN; if (k === 1 || u > .86) base.floor = endY; if (k === 1) { base.air = false; clip('kickLeap', mix(.8, 1, u)); } }
      if (a.id === 'tsukamaru') { base.pitch = k === 0 ? .5 * Math.sin(PI * u) : k === 1 ? -.12 : k === 2 ? -.05 : 0; if (k === 2) { clip('lapNobori', u, 60); } if (k === 3) { clip('kickLeap', mix(.92, 1, u)); base.floor = 8; base.air = false; } }
      if (a.id === 'noru') { base.pitch = k === 0 ? 1.35 * smooth(.12, .88, u) : 1.35 + (TURN - 1.35) * smooth(0, .95, u); if (k === 0 ? u > .86 : true) { base.floor = endY; base.air = k === 0; } } },
    TOUCH: { ita: { 1: [5, 0, 10], 2: [10, .3, 16], 3: [12, .4, 0] }, hane: { 0: [8, .2, 14], 1: [7, .2, 0] }, oku: { 1: [12, .45, 30] }, hashi: { 1: [4, .1, 6], 2: [8, .4, 0] }, tsukamaru: { 0: [6, .2, 0], 1: [12, .6, 24], 2: [4, 0, 0], 3: [8, .2, 14] }, noru: { 1: [10, .3, 22] } },
    ORBIT: { ita: .45, hane: a => 1.05 * smooth(.1, .7, a.t), oku: .5, hashi: a => .85 * smooth(0, .8, a.t), noru: .2, tsukamaru: .5 }, NEAR: { ita: .7, hane: 1.6, oku: 1.3, hashi: 1.3, noru: .5 } });
  S.lapEast = { hang, deck, get state() { return { board, mill, bridge, foes, riders }; } };
})(typeof window !== 'undefined' ? window : globalThis);
