// 北回り（旧市街、2026-12-30、docs/LAP_LINES_2026-12-30.md）。試作：?northlap=1 のときだけ（RULE）。土台は line-kit.js。
//   中央屋上の北東から石の坂を駆け上がる → ① 坂に並べた火薬の樽が、走った後ろから順に爆発して追手を吹き飛ばす。最後の 1 樽が爆発する瞬間に跳ぶと、爆風で北東の家の屋根まで飛ぶ
//   → 屋根を 2 つ渡る → ② 北の段に並んだ追手の頭を、拍子に合わせて踏んで渡る（1 体ごとに、足が乗る瞬間に押す）
//   → ③ 樽に渡した板の端に着く。屋上から飛び降りてきた追手が、反対の端に落ちる瞬間に跳ぶと、中央屋上まで打ち上がる。
//   早い・遅いは手前へ転がり、そこでは噛まれる（open）。床・壁は足さない（樽・板は当たりなし）。追手の数は増やさない（足りなければ、踏む頭が減る）。
(root => {
  const M = typeof module === 'object' && module.exports ? require('./line-kit.js') : root.SKY_LAP?.math; if (!M) return;
  const { PI, TURN, clamp, smooth, mix, mix3, turn, flat, face, arc, segs, W, E, N, tumble, lipOf } = M;
  // ① 石の坂（x 14〜40、z −8.7〜−7.3）と火薬の樽
  const RAMP = Object.freeze({ z: -7.95, x0: 15.6, x1: 32.6, v0: 8.6, v1: 11.4, late: .7, kegs: [18.6, 21.4, 24.2, 27, 29.6, 31.5], kegZ: -8.48 }), rampY = x => 8.05 + .2454 * (x - 14);
  // ② 北の段（y 4）に並ぶ追手。数ごとの x
  const HEADS = Object.freeze({ y: 4, z: -15.55, shoulder: 1.46, at: { 3: [13.1, 10, 6.9], 2: [12.3, 8.1], 1: [9.6] }, hop: .52 });
  // ③ シーソー：樽の上の板。low＝人の着く端（東）・high＝追手の落ちる端（西）
  const SEESAW = Object.freeze({ x: 2.5, y: 4.62, z: -15.6, half: 2.1, tilt: .22, wait: .5, fall: .56, roof: [.5, 8, -13.6] }), end2 = (s, a = SEESAW.tilt) => [SEESAW.x + s * (SEESAW.half - .15) * Math.cos(a), SEESAW.y + .06 - s * (SEESAW.half - .15) * Math.sin(a), SEESAW.z];
  let count = 3; const spots = n => HEADS.at[n] || [], head = i => { const x = spots(count)[i]; return x == null ? null : [x, HEADS.y + HEADS.shoulder, HEADS.z + (i % 2 ? .22 : -.22)]; };
  const MOVES = Object.freeze({
    kayaku: { zone: [13.2, -9.5, 19.4, -7.2, 8.7, .9], solo: [[13.4, -9.5, 19.4, -7.2, 8.7, .9], [12.5, -7.2, 14.2, -5, 8]], to: [24, -8], aim: .7 },
    watari: { zone: [31.1, -22.8, 39.4, -18.2, 11.4], solo: [[31.1, -21.4, 33.3, -18.3, 11.4]], to: [21, -17.4], aim: .3, wait: 2.4 },
    hora: { zone: [18.6, -20.7, 23.2, -14.5, 8.6], to: [12.5, -15.5], aim: .2, wait: 2.2 },
  });
  const ORDER = ['kayaku', 'fukitobi', 'watari', 'hora', 'fumi2', 'fumi3', 'shiso', 'uchiage'], NEXT = { kayaku: 'fukitobi', fukitobi: 'watari', watari: 'hora', shiso: 'uchiage' }, STEP = { hora: 0, fumi2: 1, fumi3: 2 };
  const next = id => id in STEP ? STEP[id] + 1 < count ? ['hora', 'fumi2', 'fumi3'][STEP[id] + 1] : 'shiso' : null;
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], { go, off } = lipOf(p, MOVES[id], air);
    if (id === 'kayaku') { const a = [RAMP.x0, rampY(RAMP.x0), RAMP.z], s0 = p[0] > RAMP.x0 ? p : a, L = RAMP.x1 - s0[0], T = 2 * L / (RAMP.v0 + RAMP.v1), x = t => { t = Math.max(0, t); return s0[0] + RAMP.v0 * t + (RAMP.v1 - RAMP.v0) * Math.min(t, T) ** 2 / (2 * T) + (t > T ? (RAMP.v1 - RAMP.v0) * (t - T) * .5 : 0); }, S = segs([s0 === p ? 0 : Math.max(.02, flat(p, a) / 8), T, .22]);
      return { id, ...S, x: t => x(t - S.at0[1]), ground: () => true, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, a, u); const q = x(t - S.at0[1]); return [q, rampY(q), mix(s0[2], RAMP.z, clamp((t - S.at0[1]) / .3))]; }, yaw: t => S.seg(t)[0] === 0 ? face(p, a) : E, look: () => E, just: S.at0[2], from: S.at0[1] + .5, drop: S.at0[1] + .6, then: 'koge' }; }
    if (id === 'koge') { const to = [clamp(p[0] + 1, 29.5, 36.5), 7.4, -14]; return tumble(id, p, to, Math.max(.8, flat(p, to) / 9), g, E, .9); }   // 早い・遅い：爆風に乗れず、下の板へ転がる
    if (id === 'fukitobi') { const to = [35.6, 11.4, -20.1], C = [34.2, 11.4, -20.5], T = 1.2, S = segs([T, .3]), f = arc(p, to, T, g), y = face(p, to); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: t => turn(y, W, smooth(.72, 1, t / T)), look: t => turn(E, W - .35, smooth(.05, .95, t / T)), land: true, speed: 7, dir: W }; }
    if (id === 'watari') { const lip = [31.6, 11.4, clamp(p[2], -20.8, -18.9)], A = off(lip), to = [22, 8.6, -17.5], C = [20.6, 8.6, -16.5], T = Math.max(.96, flat(A, to) / 9.6), S = segs([go(lip, 8), T, .3]), f = arc(A, to, T, g), y0 = face(p, lip), y = face(A, to); return { id, ...S, fly: 2, ground: k => k !== 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : mix3(to, C, u); }, yaw: t => S.seg(t)[0] === 0 ? y0 : y, look: () => W, land: true, speed: 7, dir: face(to, C) }; }
    if (id in STEP) {   // 頭から頭へ。足が乗る瞬間が、次の押しどき
      const i = STEP[id], h = head(i), first = id === 'hora'; if (!h) return null; const lip = [19.2, 8.6, clamp(p[2], -16.2, -15.1)], A = first ? off(lip) : p, d0 = first ? go(lip, 8) : 0, T = first ? Math.max(.74, flat(A, h) / 7.6) : HEADS.hop, S = segs([d0, T, .2]), f = arc(A, h, T, g), y0 = first ? face(p, lip) : W;
      return { id, ...S, fly: 2, i, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : [h[0], h[1] - .1 * Math.sin(PI * u), h[2]]; }, yaw: t => S.seg(t)[0] === 0 ? y0 : W, look: () => W, cueAt: () => [h[0], HEADS.y + 1.75, h[2]], just: S.at0[2], from: S.at0[1] + .1, drop: S.at0[2], then: 'suberu' }; }
    if (id === 'suberu') { const to = [Math.max(1.2, p[0] - 1.1), 4, -15.3]; return tumble(id, p, to, .36, g, W, .6, .5); }   // 早い・遅い：肩から滑って、追手のすぐ横へ
    if (id === 'shiso') { const L = end2(1), T = .52, S = segs([T, SEESAW.wait, .22]), f = arc(p, L, T, g); return { id, ...S, ground: () => false, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : [L[0], L[1] - .05 * Math.sin(PI * u) * (k === 1 ? 1 : 0) + (k === 2 ? .5 * u : 0), L[2]]; }, yaw: () => W, look: () => W, cueAt: t => t < T ? null : [L[0], L[1] + 1, L[2]], just: S.at0[2], from: T + .02, drop: T + .1, then: 'korogari' }; }
    if (id === 'korogari') { const to = [Math.min(p[0], 4.6) - 4, 4, -15.9]; return tumble(id, p, to, .7, g, W, .8); }   // 早い・遅い：低く跳ね飛ばされて、段の先へ
    if (id === 'uchiage') { const to = [-3.6, 8, -11.2], C = [-5.1, 8, -10.6], T = 1.55, S = segs([T, .3]), f = arc(p, to, T, g), y = face(p, to); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: t => turn(W, y, smooth(0, .3, t / T)), look: t => turn(W, y, smooth(.1, .8, t / T)), land: true, speed: 7.5, dir: W + .3 }; }
    return null;
  }
  const api = { MOVES, ORDER, NEXT, STEP, RAMP, HEADS, SEESAW, rampY, head, end2, spots, plan, next, setCount: n => { count = n; } };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root.SKY_LAP.north) return;

  const S = root.skyLapLine, { herd, fx } = S, I = () => root.__skyInternals;
  let P = null, kegs, chasers = [], heads = [], jumper = null, plank;
  const reset = () => { kegs = RAMP.kegs.map(x => ({ x, t: null })); kegs.lit = false; chasers = []; heads = []; jumper = null; plank = { a: SEESAW.tilt, to: SEESAW.tilt, v: 0, used: false, keg: null }; count = 0; if (P) for (const [i, k] of P.kegs.entries()) k.visible = true; };
  function build() { const K = S.shop('North lap props'); if (!K) return; const { G, box, M, put, block } = K, wood = M(0x6a4a36), dark = M(0x3a2c25), pale = M(0x7a6046), iron = M(0x2a2624), rope = M(0xd8c9a0), hot = new G.Basic({ color: 0xffb35a }), body = new G.Cylinder(.2, .2, .5, 10), belly = new G.Cylinder(.235, .235, .26, 10), hoop = new G.Torus(.215, .022, 5, 12);
    const barrel = to => { put(to, body, wood, 0, .25, 0); put(to, belly, wood, 0, .25, 0); for (const y of [.08, .42]) { const h = put(to, hoop, iron, 0, y, 0); h.rotation.x = PI / 2; } };
    const list = RAMP.kegs.map((x, i) => { const g = new G.Group(); box.add(g); g.position.set(x, rampY(x) - .02, RAMP.kegZ); g.rotation.y = i * 1.3; barrel(g); const f = block(g, rope, .03, .2, .03, 0, .58, 0); f.rotation.z = .3; return g; });
    for (let i = 0; i < RAMP.kegs.length - 1; i++) { const a = RAMP.kegs[i], b = RAMP.kegs[i + 1], m = block(box, rope, 1, .025, .025, 0, 0, 0); m.castShadow = false; K.seg(m, [a, rampY(a) + .62, RAMP.kegZ], [b, rampY(b) + .62, RAMP.kegZ], .025); list[i].fuse = m; }
    { const s = new G.Group(); box.add(s); s.position.set(14.6, 8.1, RAMP.kegZ); barrel(s); const t = new G.Group(); box.add(t); t.position.set(14.6, 8.62, RAMP.kegZ); block(t, dark, .26, .06, .26, 0, 0, 0); block(t, dark, .26, .05, .26, 0, .34, 0); const l = put(t, new G.Sphere(.1, 8, 6), hot, 0, .17, 0); l.castShadow = false; for (const [x, z] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) block(t, iron, .025, .32, .025, x * .11, .17, z * .11); }   // 始まりの目印：樽の上の灯
    const B = new G.Group(); box.add(B); B.position.set(SEESAW.x, SEESAW.y, SEESAW.z); block(B, pale, SEESAW.half * 2, .08, .62, 0, .02, 0); for (const x of [-1.5, 0, 1.5]) block(B, dark, .1, .05, .64, x, -.04, 0);
    const F = new G.Group(); box.add(F); F.position.set(SEESAW.x, HEADS.y + .29, SEESAW.z - .3); F.rotation.x = PI / 2; const f1 = put(F, new G.Cylinder(.27, .27, .8, 12), wood, 0, .3, 0); for (const y of [.02, .3, .58]) { const h = put(F, new G.Torus(.275, .025, 5, 14), iron, 0, y, 0); h.rotation.x = PI / 2; }
    const drop = new G.Group(); box.add(drop); barrel(drop); drop.scale.setScalar(1.7); drop.visible = false;
    const ball = new G.Sphere(1, 7, 5), glow = [0xfff3d6, 0xffb35a, 0xe8843a].map(c => new G.Basic({ color: c })), ash = M(0x5a5458), fire = Array.from({ length: 39 }, (_, i) => { const m = put(box, ball, glow[i % 3]); m.castShadow = false; m.visible = false; return m; });
    P = { kegs: list, B, drop, fire, glow, ash, at: 0, hot: 0, chips: Array.from({ length: 24 }, (_, i) => { const m = block(box, i % 3 ? wood : dark, .07, .42, .12, 0, 0, 0); m.visible = false; return m; }) }; }
  function blow(i) { const k = kegs[i], c = I().c; if (!k || k.t != null) return; k.t = 0; const p = [k.x, rampY(k.x) + .3, RAMP.kegZ], d = Math.hypot(c.pos.x - p[0], c.pos.z - p[2]); fx.boom(1); I().Mn?.(.3, 700, .7, .9, 'lowpass'); I().ur?.(p[0], p[1], p[2], 24, 'spark', 8, .8); fx.puff(p[0], p[1], p[2], 22, 5); chips(p); c.shake = Math.max(c.shake || 0, d < 5 ? .55 : .3); if (P) { P.kegs[i].visible = false; if (P.kegs[i].fuse) P.kegs[i].fuse.visible = false; }
    for (const e of root.__game.zombies) { if (e.dead || e.remove || e.boss || e.stalker || herd.flying.has(e)) continue; const own = chasers.find(R => R.e === e); if (own && herd.has(e) && i < own.keg) continue; const dx = e.pos.x - p[0], dz = e.pos.z - p[2]; if (Math.hypot(dx, dz) < (own ? 5 : 2.9) && Math.abs(e.pos.y - p[1]) < 2) { herd.fling(e, [dx * 2.2, 9, -7.5], 8 * (Math.sign(dx) || 1)); fx.hit(); } } }
  // 樽の板きれ
  const bits = [], balls = []; function chips(p) { if (!P) return; for (let i = 0; i < 13; i++) { const m = P.fire[P.hot++ % P.fire.length], a = i * 2.4, w = i ? .5 + Math.random() * .5 : 0; balls.push({ m, p: p.slice(), v: [Math.cos(a) * 12 * w, i ? 1 + 11 * Math.random() * w : 2, Math.sin(a) * 12 * w], r: i ? .16 + Math.random() * .3 : .42, t: -.006 * i, c: i % 3 }); } for (let i = 0; i < 6; i++) { const m = P.chips[P.at++ % P.chips.length]; bits.push({ m, p: p.slice(), v: [(Math.random() - .5) * 9, 5 + Math.random() * 6, (Math.random() - .75) * 9], w: Math.random() * 16, t: 0 }); m.visible = true; } }
  function begin(id, c, a) {
    if (id === 'kayaku') { kegs.lit = true; chasers = []; const got = herd.near(2, 14, e => e.pos.y > 4); if (got.length < 2) { const e = herd.bring([14.4, 8.1, -8], 6, 9); if (e) got.push(e); } for (const [i, e] of got.entries()) { const from = e.pos.toArray(), R = { e, lag: 2.3 + i * 1.7, keg: i ? 1 : 3 }; chasers.push(R); herd.hold(e, () => { const A = S.active; if (A?.id !== 'kayaku') return null; const x = Math.max(from[0] < 14 ? 13 : 14, A.p.x(A.t) - R.lag); return mix3(from, [x, rampY(Math.max(14, x)), RAMP.z + (i ? .3 : -.2)], smooth(0, .6, A.t)); }, E); } }
    if (id === 'fukitobi') { for (let i = 0; i < kegs.length; i++) blow(i); }
    if (id === 'koge') blow(kegs.length - 1);
    if (id === 'watari') call();
    if (id in STEP && STEP[id] > 0) tread(STEP[id] - 1, c); if (id === 'shiso') { tread(count - 1, c); plank.used = true; }
    if (id === 'suberu' || id === 'korogari') wake(); if (id === 'uchiage' || id === 'korogari') { plank.to = -SEESAW.tilt; plank.v = -14; land(); } }
  // 踏む追手 3 体と、屋上から飛び降りる 1 体。人が隣の屋根へ跳んでいる間（家の陰で見えない）に並べる
  function call() { heads = []; jumper = null; const list = []; const j = herd.bring(SEESAW.roof, 9, 5); for (let i = 0; i < 3; i++) { const e = herd.bring([12 - i * 3, 4, HEADS.z], 9, 5); if (!e) break; herd.hold(e, [12 - i * 3, 4, HEADS.z]); list.push(e); } count = list.length; heads = list; list.forEach((e, i) => { const h = head(i), a = spots(count)[i]; herd.hold(e, () => [a, 4, h[2] + .03 * Math.sin(I().z.t * 3 + i)]); e.h = 1.2; }); if (j) { jumper = j; herd.hold(j, SEESAW.roof, N); } }
  function tread(i, c) { const e = heads[i]; if (!e || e.dead) return; herd.release(e); e.stun = Math.max(e.stun || 0, 2.4); e.atkT = 0; root.skyDodgeShow?.react?.(e, 'sinkDown', 2.2, { x: .8, z: i % 2 ? .6 : -.6 }); root.skyDodgeShow?.impact?.('stomp', 1); I().Tt?.groan?.(.9, 0, false); c.shake = Math.max(c.shake || 0, .18); }
  function wake() { for (const e of heads) if (herd.has(e)) { herd.release(e); e.stun = Math.max(e.stun || 0, .35); } if (jumper && herd.has(jumper)) herd.release(jumper); }
  function land() { const p = end2(-1); fx.boom(.8); fx.puff(p[0], p[1], p[2], 22, 3.4); if (jumper) { herd.floor(jumper, 2.6, { x: -1, z: .3 }); jumper = null; } }
  function end(id) { if (id === 'kayaku') for (const R of chasers) if (herd.has(R.e)) herd.release(R.e); }
  function touch(id, k, c) { if (id in STEP && k === 2) { I().Tt?.thud?.(.7, 0); } if (id === 'uchiage' && k === 0) fx.whoosh(1.2); if (id === 'fukitobi' && k === 0) fx.whoosh(1); if (id === 'shiso' && k === 1) { fx.boom(.35); if (!jumper) { plank.keg = 0; } } }
  function frame(dt, c) { if (!P) { if (I()?.Geom && c) build(); if (!P) return; } const a = S.active;
    if (a?.id === 'kayaku') { const x = a.p.x(a.t); for (let i = 0; i < kegs.length - 1; i++) if (x > kegs[i].x + RAMP.late) blow(i); }
    else if (kegs.lit) for (let i = 0; i < kegs.length; i++) if (kegs[i].t == null) { kegs.wait = (kegs.wait || 0) + dt; if (kegs.wait > .22) { kegs.wait = 0; blow(i); } break; }   // 途中で落ちても、火は最後まで走る
    for (let i = balls.length; i--;) { const b = balls[i]; b.t += dt; const u = b.t / .62; b.m.visible = u > 0 && u < 1; if (u >= 1) { balls.splice(i, 1); continue; } if (u <= 0) continue; b.v = b.v.map(v => v * (1 - Math.min(.9, 6 * dt))); b.p = b.p.map((v, j) => v + b.v[j] * dt); b.m.material = u < .34 ? P.glow[b.c] : P.ash; b.m.position.set(...b.p); b.m.scale.setScalar(b.r * (u < .2 ? .35 + 3.6 * u : 1.07 * (1 - (u - .2) / .8) ** .8)); }   // 火の玉 → 灰色の煙に変わって、しぼむ
    for (let i = bits.length; i--;) { const b = bits[i]; b.t += dt; b.v[1] -= 20 * dt; b.p = b.p.map((v, j) => v + b.v[j] * dt); b.m.position.set(...b.p); b.m.rotation.set(b.w * b.t, b.t * 5, b.w * b.t * .7); if (b.t > 1.6) { b.m.visible = false; bits.splice(i, 1); } }
    // シーソー
    if (a?.id === 'shiso') { const s = a.p.at0[2] - a.t, q = clamp(1 - s / SEESAW.fall), A = SEESAW.roof, B = end2(-1), T = SEESAW.fall, up = (B[1] - A[1] + 10 * T * T) / T, at = [mix(A[0], B[0], q), A[1] + up * q * T - 10 * (q * T) ** 2, mix(A[2], B[2], q)]; if (jumper && herd.has(jumper)) { herd.hold(jumper, s < SEESAW.fall ? at : A, N); } else if (!jumper) { P.drop.visible = s < SEESAW.fall; P.drop.position.set(...at); } } else if (P.drop.visible) { P.drop.visible = false; }
    plank.v += ((plank.to - plank.a) * 260 - plank.v * 14) * dt; plank.a += plank.v * dt; plank.a = clamp(plank.a, -.27, .27); P.B.rotation.z = -plank.a; }
  S.add({ name: 'north', key: 'uchiage', final: 'uchiage', MOVES, ORDER, NEXT, next, extra: ['koge', 'suberu', 'korogari'], plan, begin, end, touch, frame, reset, ready: (id, mine) => id === 'kayaku' ? !kegs.lit : id === 'hora' ? mine && count > 0 && heads.some(e => herd.has(e)) : true, used: () => kegs.lit || plank.used, away: c => [[24, -8], [6, -15.6]].every(q => Math.hypot(c.pos.x - q[0], c.pos.z - q[1]) > 22),
    CLIP: { fukitobi: ['gapFlip', [.04, .74, 1]], watari: ['kickLeap', [.02, .02, .62, 1]], hora: ['lapFumi', [0, 0, .5, .55]], fumi2: ['lapFumi', [.5, .5, 1, 1]], fumi3: ['lapFumi', [0, 0, .5, .55]], shiso: ['lapShiso', [0, .2, .36, .40]], uchiage: ['lapShiso', [.40, .95, 1]] },
    pose(a, k, u, t, base, clip, endY) {
      if (a.id === 'fukitobi') { base.pitch = k === 0 ? TURN * smooth(.04, .84, u) : TURN; if (k === 1 || u > .8) base.floor = endY; if (k === 1) base.air = false; }
      if (a.id === 'watari') { base.pitch = k === 1 ? 1.35 * smooth(.12, .88, u) : 1.35 + (TURN - 1.35) * smooth(0, .95, u); if (k === 1 ? u > .86 : true) { base.floor = endY; base.air = k === 1; } }
      if (a.id in STEP) base.pitch = k === 1 ? (a.id === 'hora' ? .18 : .1) * Math.sin(PI * u) : 0;
      if (a.id === 'shiso' && k > 0) base.floor = c0(a.p.at(t));
      if (a.id === 'uchiage') { base.pitch = k === 0 ? -2 * TURN * smooth(.06, .84, u) : -2 * TURN; if (k === 1 || u > .86) base.floor = endY; if (k === 1) base.air = false; } },
    TOUCH: { kayaku: { 1: [4, .1, 6], 2: [6, .3, 0] }, fukitobi: { 1: [12, .45, 30] }, watari: { 1: [5, 0, 10], 2: [10, .3, 22] }, hora: { 2: [8, .2, 8] }, fumi2: { 2: [8, .2, 8] }, fumi3: { 2: [8, .2, 8] }, shiso: { 1: [9, .25, 14] }, uchiage: { 0: [10, .4, 18], 1: [12, .45, 30] } },
    ORBIT: { kayaku: a => 1.15 * smooth(.1, .7, a.t), fukitobi: .4, watari: .3, hora: a => .5 * smooth(0, .5, a.t), fumi2: () => .5, fumi3: () => .5, shiso: () => .55, uchiage: .3 }, NEAR: { kayaku: 1.6, fukitobi: 1.2, watari: .5, hora: .3, fumi2: .3, fumi3: .3, shiso: .5, uchiage: 1.4 } });
  const c0 = p => p[1];
  S.lapNorth = { setCount: api.setCount, get state() { return { kegs, chasers, heads, jumper, plank, count }; } };
})(typeof window !== 'undefined' ? window : globalThis);
