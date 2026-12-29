// 南回り（旧市街、2026-12-29、docs/SOUTH_LINE_2026-12-29.md。設計は docs/ROUTE_PLANS_2026-12-29.md の 3-1）。試作：?south=1 のときだけ（RULE）。
// 本人「一連パルクールみたいに他のルートでもできるようにしたい。この動画くらいの距離は欲しい」→ 設計図 8 本 →「進めて」。
//   中央屋上の南の縁 → 南の角の鉄棒 → 洗濯物の下を滑り抜ける → 棟に両手 → 張り出しの鉄棒 → 飛び込み前転 → 壁を 2 歩登って縁を押す → 西の端の家 → 路地へ前宙 → 通りを大きく跳ぶ → 大きな綱 → 石の細い橋 → 中央屋上。
//   足場は足さない（足した物は当たりの無い洗濯物だけ）。線を先に決めた技（line-moves.js・wall-kicks.js・temple-ascent.js と同じ考え方）。
//   決まり（本人 12/29、つながる道の 16 章）：自分で押して決める。始められる pre 秒前から受ける・次の方へ倒している・早すぎる押しは空振り（低い音、miss 秒は出ない）。押さなければ、ふつうの操作のまま近くの床に立っている。
//   回るのは「蹴る・手をつく・棒の勢い」と、高い所からの飛び降りだけ。
(root => {
  const PI = Math.PI, TURN = PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], t));
  const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), turn = (a, b, t) => a + near(a, b) * t, flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]), face = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at0: at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const W = -PI / 2, E = PI / 2, N = PI, SOUTH = 0;   // 体の向き（西・東・北・南）
  // zone [x0, z0, x1, z1, y]：始まりの床（also＝手前の 1 段低い床から、段へ跳び乗って始めてもよい）。to：この点の方へ倒していれば出る（aim は内積の下限）
  const MOVES = Object.freeze({
    fuchi: { zone: [-8.4, 9.6, 1.2, 14.65, 8], to: [-5.05, 17.4], aim: .55 },
    sheet: { zone: [-25.7, 12.7, -22.5, 17.35, 4.6], also: [[-22.35, 13.1, -19.3, 17.8, 4.2], [-19.4, 16.6, -18, 17.8, 4.2] /* 樽の南 */], to: [-31, 15.6], aim: .5 },
    mune: { zone: [-32.4, 12.4, -28.4, 17.6, 4.5], to: [-36.2, 15], aim: .5 },
    tobi: { zone: [-45.7, 14.1, -41, 17.95, 4.4], to: [-49, 16.8], aim: .5 },
    kabe: { zone: [-52.2, 15.3, -47.7, 17.95, 5], to: [-56, 17], aim: .5 },
    nishi: { zone: [-63.7, 11.2, -60.05, 17.9, 5.5], to: [-67, 14], aim: .5 },
    roji: { zone: [-69.9, 7.3, -66.1, 13, 6.5], to: [-67.4, 3.4], aim: .5 },
    toori: { zone: [-69.8, .15, -64.3, 4.9, 4.4], to: [-59.2, .4], aim: .5 },
    tsuna: { zone: [-59.8, -.9, -51.5, 1.45, 3.4], to: [-50, 0], aim: .6 },
    hashi: { zone: [-29.3, -.9, -23.2, 4.9, 6.4], also: [[-33.2, -.9, -29, 4.9, 5.5]], to: [-22.5, 1.4], aim: .5 },
  });
  const ORDER = ['fuchi', 'bou1', 'sheet', 'mune', 'bou2', 'tobi', 'kabe', 'nishi', 'roji', 'toori', 'tsuna', 'rope', 'hashi'];
  const BARS = Object.freeze({ 'oldtown-south-corner-bar': 'bou1', 'oldtown-gantry-a-bar': 'bou2' }), ROPE = 7;
  const SHEET = Object.freeze({ x: -26.9, z0: 12.95, z1: 17.05, y: 4.6, top: 6.75 });   // 洗濯物（当たりなし。この家の屋根の東西を分ける）
  const BOX = Object.freeze({ x: -56, far: -58, top: 6.8 });                              // 登る壁（家の屋根の上の箱）
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], M = MOVES[id], past = lip => air || !!M && (lip[0] - p[0]) * (M.to[0] - lip[0]) + (lip[2] - p[2]) * (M.to[1] - lip[2]) < 0, go = (lip, v) => past(lip) ? 0 : Math.max(.02, flat(p, lip) / v), off = lip => past(lip) ? p : lip;   // past：縁を出た直後・もう縁に立っている時の押し（走らずに、その場から）
    if (id === 'fuchi') {   // 縁を蹴って、下の鉄棒へ飛び降りる
      const lip = [clamp(mix(p[0], -4.4, .75), -6.2, -2), 8, 13.74], A = off(lip), G = [-5.02, 5.44, 17], T = Math.max(.56, flat(A, G) / 7.2), S = segs([go(lip, 8), T]), f = arc(A, G, T, g), y0 = face(p, lip), y1 = face(A, G);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : f(u * T); }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? y0 : turn(y1, W, smooth(.25, .9, u)); }, look: t => S.seg(t)[0] === 0 ? null : W, out: [-5.6, -2.2, .2] }; }
    if (id === 'bou1') { const to = [-15.3, 4.2, 17.1], T = Math.max(.7, flat(p, to) / 9.6), f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => W, look: () => W, land: true, speed: 8, dir: W }; }
    if (id === 'bou2') { const to = [-43.1, 4.4, 15.9], T = Math.max(.74, flat(p, to) / 7), f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => W, look: () => W, land: true, speed: 7, dir: W }; }
    if (id === 'sheet') {   // 走りながら腰を落とし、洗濯物の下を足から滑り抜けて、そのまま起きる
      const low = p[1] < 4.4, z = clamp(p[2], 13.4, low ? 17.2 : 16.6), y = clamp(z, 13.4, 16.6), e = [Math.min(p[0], -21.7), 4.2, z], h = [-23.1, 4.6, mix(z, y, .5)], a = [Math.min(p[0], -24.7), 4.6, y], b = [-28.9, 4.6, mix(y, 15.2, .5)], S = segs([low ? go(e, 8) : 0, low ? .24 : 0, low ? flat(h, a) / 8 : go(a, 8), .56]), f = arc(e, h, .24, g);
      return { id, ...S, ground: k => k !== 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, e, u) : k === 1 ? f(u * .24) : k === 2 ? mix3(low ? h : p, a, u) : mix3(a, b, 1.12 * u - .12 * u * u); }, yaw: () => W, look: () => W, land: true, speed: 8, dir: W, slide: true }; }
    if (id === 'mune') {   // 軒から飛び込み、棟に両手をついて脚を腕の間に抜き、そのまま鉄棒へ
      const z = clamp(p[2], 13.6, 16.6), lip = [-31.72, 4.4, mix(z, 15, .45)], A = off(lip), H = [-35.55, 4.98, 15], O = [-36.75, 5.35, 15], G = [-37.32, 5.28, 15], T = Math.max(.48, flat(A, H) / 7.6), S = segs([go(lip, 8), T, .20, .12]), f = arc(A, H, T, g);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, lip, u); if (k === 1) return f(u * T); if (k === 2) { const q = mix3(H, O, u); q[1] -= .16 * Math.sin(PI * u); return q; } const q = mix3(O, G, u); q[1] += .10 * Math.sin(PI * u); return q; }, yaw: () => W, look: () => W, out: [-6.4, .4, 0] }; }
    if (id === 'tobi') {   // 縁から頭で飛び込み、細い屋根の上で前転
      const lip = [-44.75, 4.4, clamp(mix(p[2], 16.6, .6), 15.7, 17.3)], A = off(lip), B = [-48.15, 5, 16.75], C = [-50.0, 5, 16.85], T = Math.max(.52, flat(A, B) / 7.4), S = segs([go(lip, 8), T, .30]), f = arc(A, B, T, g);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : mix3(B, C, u); }, yaw: () => W, look: () => W, land: true, speed: 7, dir: W }; }
    if (id === 'kabe') {   // 隣の屋根を 1 歩けって、壁を 2 歩駆け上がり、縁に両手をついて脚を抜き、腕で押し出して 2 軒先まで飛ぶ
      const lip = [-51.2, 5, clamp(mix(p[2], 16.95, .6), 16.4, 17.4)], A = off(lip), D = [-54.6, 4.4, 17], w1 = [-55.58, 5.0, 17], w2 = [-55.6, 5.5, 17], U = [-55.72, 5.86, 17], O = [-57.0, 6.12, 16.95], to = [-61.5, 5.5, 15.7], T = Math.max(.46, flat(A, D) / 7.6), S = segs([go(lip, 8), T, .11, .12, .12, .20, .70]), f = arc(A, D, T, g), h = arc(O, to, .70, g);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : k === 2 ? mix3(D, w1, u) : k === 3 ? mix3(w1, w2, u) : k === 4 ? mix3(w2, U, u) : k === 5 ? (q => (q[1] += .16 * Math.sin(PI * u), q))(mix3(U, O, u)) : h(u * .70); }, yaw: t => { const [k, u] = S.seg(t); return k < 6 ? W : turn(W, face(O, to), smooth(0, .5, u)); }, look: () => W, land: true, speed: 7, dir: face(O, to) }; }
    if (id === 'nishi') {   // 膝を抱えて、1 m 高い西の端の家へ。着いたら北を向く
      const lip = [-62.72, 5.5, clamp(p[2], 12, 17.2)], A = off(lip), to = [-66.75, 6.5, clamp(p[2] - .8, 12.6, 15.4)], T = Math.max(.64, flat(A, to) / 7), S = segs([go(lip, 8), T]), f = arc(A, to, T, g), y = face(A, to);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : f(u * T); }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? face(p, lip) : turn(y, N - .5, smooth(.55, 1, u) * .7); }, look: t => { const [k, u] = S.seg(t); return k === 0 ? W : turn(W, N, smooth(.1, .8, u)); }, land: true, speed: 6.5, dir: N + .35 /* 屋根のまんなかへ */ }; }
    if (id === 'roji') {   // 北の縁から路地を越えて前宙で飛び降り、受けて東を向く
      const lip = [clamp(p[0], -69.3, -66.7), 6.5, 8.28], A = off(lip), to = [clamp(mix(p[0], -67.6, .7), -68.4, -67), 4.4, 3.3], T = Math.max(.78, flat(A, to) / 6.6), S = segs([go(lip, 7.6), T, .22]), f = arc(A, to, T, g), C = [to[0] + .7, 4.4, to[2] - 1.15];
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : mix3(to, C, u); }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? face(p, lip) : k === 1 ? N : turn(N, E, .75 * u); }, look: t => { const [k, u] = S.seg(t); return k === 0 ? N : k === 1 ? turn(N, E, smooth(.45, 1, u) * .8) : E; }, land: true, speed: 6.5, dir: N - .95 }; }
    if (id === 'toori') {   // 通りの上で脚を前後に掻いて、向かいの倉庫の屋根へ
      const lip = [-65.3, 4.4, clamp(mix(p[2], 1.2, .6), .45, 3)], A = off(lip), to = [-59.15, 3.4, .4], T = Math.max(.76, flat(A, to) / 8), S = segs([go(lip, 8), T]), f = arc(A, to, T, g), y = face(A, to);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : f(u * T); }, yaw: t => S.seg(t)[0] === 0 ? face(p, lip) : y, look: () => E, land: true, speed: 8, dir: E }; }
    if (id === 'tsuna') {   // 縁から綱の取っ手へ
      const lip = [-52.75, 3.4, clamp(p[2], -.35, .5)], A = off(lip), G = [-51.55, 4.35, 0], T = .24, S = segs([go(lip, 8), T]), f = arc(A, G, T, g);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : f(u * T); }, yaw: () => E, look: () => E, out: [9.5, -.5, 0] }; }
    if (id === 'hashi') {   // 幅 0.8 m の石の橋を全力で渡り、最後は縁へ跳ぶ（渡る間はまんなかへ寄せる）
      const low = p[1] < 6, z = clamp(p[2], -.5, 3.4), e = [Math.max(p[0], -30.1), 5.5, z], s = [-28.6, 6.4, mix(z, 1.4, .4)], q = low ? s : p, a = [Math.max(-24.35, p[0]), 6.4, 1.4], b = [-15.7, 7.6, 1.4], to = [-12.75, 8, 1.75], S = segs([low ? Math.max(.02, flat(p, e) / 8) : 0, low ? .30 : 0, Math.max(.02, flat(q, a) / 8), flat(a, b) / 9.4, .46]), h = arc(e, s, .30, g), f = arc(b, to, .46, g);
      return { id, ...S, ground: k => k !== 1 && k < 4, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, e, u) : k === 1 ? h(u * .30) : k === 2 ? mix3(q, a, u) : k === 3 ? mix3(a, b, u) : f(u * .46); }, yaw: t => { const [k] = S.seg(t); return k === 0 ? face(p, e) : k === 2 ? face(q, a) : E; }, look: t => { const [k, u] = S.seg(t); return k < 4 ? E : turn(E, SOUTH, .35 * u); }, land: true, speed: 5, dir: E - .7 }; }
    return null;
  }
  const HAND = Object.freeze({ pre: .3, miss: .35, hold: .9 }), AGAIN = 90;
  const api = { MOVES, ORDER, BARS, SHEET, BOX, HAND, AGAIN, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = new URLSearchParams(q).get('south') === '1' && !!root.SKY_TOWN_LINE?.on && !!root.SKY_WALL_KICKS?.on && !root.SKY_CANYON_MAP && !/[?&](roofs|ropes)=/.test(q);
  root.SKY_SOUTH = Object.freeze({ on, ...api }); if (!on) return;

  const S = root.skySouthLine = { ...api, on, active: null, queued: null, ready: false, guarding: false, last: -1e9, letGo: false, stats: { early: 0, away: 0 } };
  for (const id of ORDER) S.stats[id] = 0;
  const I = () => root.__skyInternals, kicks = root.skyWallKicks, stick = () => root.skyTownLine?.stick, rope = () => root.skyRopeStations?.current?.();
  let prevT = 0, chain = null, idle = 0, held = null, lock = 0, flew = null;
  const BAR = () => { const a = root.skySwing?.active, id = a && a.direction[0] < -.9 && BARS[a.bar.id]; return id ? { a, id } : null; };   // 西へ振れている間だけ
  const aims = (c, id) => { const M = MOVES[id], x = M.to[0] - c.pos.x, z = M.to[1] - c.pos.z, l = Math.hypot(x, z) || 1, w = stick(), v = Math.hypot(c.vel.x, c.vel.z); return w ? (w[0] * x + w[1] * z) / l > M.aim : v > 2.5 && (c.vel.x * x + c.vel.z * z) / l > M.aim * v; };
  const lip = c => !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -4 && (c.airT ?? 1) < .22;   // 縁を出た直後（走るだけの跳びの出始めも）
  const inZone = (c, id, e = 0) => [MOVES[id].zone, ...MOVES[id].also || []].some(Z => c.pos.x > Z[0] - e && c.pos.z > Z[1] - e && c.pos.x < Z[2] + e && c.pos.z < Z[3] + e && Math.abs(c.pos.y - Z[4]) < (e ? 1.2 : .35));
  const after = id => ORDER[ORDER.indexOf(id) + 1] || null;
  // 同じ道を続けて回れないように：綱まで行ったら AGAIN 秒は輪を出さない（ふつうの跳び・鉄棒・綱は今までどおり）。始めた回は最後まで出す
  S.barred = () => (I()?.z.t ?? 0) - S.last < AGAIN && !chain;
  function next(c) {
    const a = S.active; if (a) return after(a.id);
    const b = BAR(); if (b) { const L = kicks.list?.alley; if (b.id === 'bou1' && L && kicks.leans?.(L, b.a.direction) && !kicks.barred('alley')) return null; return b.a.want ? after(b.id) : b.id; }   // 路地の壁の側へ倒していれば、今ある壁蹴り（wall-kicks.js）が先
    const r = rope(); if (r) return r.id === ROPE ? 'rope' : null;
    if (c.state !== 'normal') return null;
    if (chain === 'rope' && !c.onGround) return 'hashi';
    const e = lip(c) ? 1 : 0; if (c.onGround || e) for (const id in MOVES) if (inZone(c, id, e) && !(e && (id === 'sheet' || id === 'hashi')) && aims(c, id)) return id;
    return null;
  }
  // 始められるまでの秒（0＝今）
  const due = id => { const a = S.active, c = I().c; if (a) return a.p.T - a.t + (id === 'bou1' || id === 'bou2' || id === 'rope' ? .05 : 0); if (BAR() || rope()) return 0; if (c.onGround || lip(c)) return 0; return id === 'hashi' ? Math.max(.02, (c.vel.y + Math.sqrt(Math.max(0, c.vel.y ** 2 + 40 * (c.pos.y - 5.5)))) / 20) : .02; };
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked || root.skyLineMoves?.active || kicks.active || root.skyTownLine?.flight) return null; if (!S.active && !S.queued && c.onGround && !chain && root.skyParry?.tier) return null; const id = next(c); return id && S.barred() ? null : id; };   // かわしの合図は、床にいて何も押していない時だけ先
  const puff = (c, n, v, y = .06) => I().ur?.(c.pos.x, c.pos.y + y, c.pos.z, n, 'dust', v, .6);
  const hit = () => { root.skyFlow?.addLink?.('line'); I().Mn?.(.3, 2100, .8, .32, 'bandpass'); };   // 決まった音（続けるほど上がる）と風を切る音：普段の決め技と同じ
  const count = id => { S.stats[id]++; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; } root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'south_' + id); };
  function begin(id, c) {
    const p = plan(id, c.pos, I().U.gravity, !c.onGround); S.active = { id, k: 'south', p, t: 0, seg: -1 }; S.queued = null; chain = id; idle = 0; if (id !== 'bou1' && id !== 'bou2') { count(id); hit(); I().Tt?.jump?.(); } root.skyLandingRoll?.cancel?.();
    if (id === 'tsuna') S.last = I().z.t;
    c.jumpBuf = 0; c.coyote = 0; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null;
  }
  // 触れる瞬間の手応え [音の強さ, 揺れ, 粉]
  const TOUCH = { fuchi: { 1: [4, 0, 8] }, sheet: { 1: [3, 0, 6], 3: [5, .06, 14] }, mune: { 1: [4, 0, 8], 2: [8, .16, 12] }, tobi: { 1: [4, 0, 8], 2: [8, .2, 18] }, kabe: { 1: [4, 0, 8], 2: [6, .08, 8], 3: [6, .1, 8], 4: [6, .1, 6], 5: [8, .18, 12] }, nishi: { 1: [5, 0, 10] }, roji: { 1: [5, 0, 10], 2: [10, .28, 24] }, toori: { 1: [5, 0, 10] }, tsuna: { 1: [4, 0, 6] }, hashi: { 1: [3, 0, 6], 4: [5, 0, 10] } };
  function touch(a, k, c) { const f = TOUCH[a.id]?.[k]; if (!f) return; I().Tt?.land?.(f[0]); if (f[1]) c.shake = Math.max(c.shake || 0, f[1]); puff(c, f[2], 1.4 + f[0] * .15, a.id === 'mune' && k === 2 ? .5 : a.id === 'kabe' && k > 3 ? 1 : .06); if (a.id === 'kabe' && k === 3) I().Tt?.wall?.(); }
  function end(c, a) {
    const p = a.p; S.active = null; S.guarding = false; c.state = 'normal';
    if (!p.land) { c.onGround = false; c.airT = 0; c.catchCD = 0; c.vel.set(...p.out); c.jumpBuf = 0; return; }
    c.onGround = true; c.vel.set(Math.sin(p.dir) * p.speed, 0, Math.cos(p.dir) * p.speed); if (!p.slide) { I().Tt?.land?.(6); puff(c, 14, 2.2); c.shake = Math.max(c.shake || 0, .14); }
    if (a.id === 'hashi') { chain = null; const V = root.skyFlowVault; if (V?.RUSH) V.rush = V.RUSH; }   // 最後まで行ったら、普段の決め技と同じ勢い
  }
  // 綱：早い押しは、緑（今離せば着く）になるまで覚える（rope-stations.js から聞かれる）
  S.holdRope = (s, L) => { if (s.id !== ROPE || (S.barred() && chain !== 'tsuna' && chain !== 'rope')) return false; if (!L?.ok) { S.letGo = true; return true; } S.letGo = false; count('rope'); hit(); chain = 'rope'; idle = 0; root.skyLandingRoll?.arm?.(1.4, true); return false; };
  // 毎歩。真を返したら、その歩の人の動きはここで済んでいる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { if (t < prevT) S.last = -1e9; S.active = S.queued = null; chain = null; S.ready = S.guarding = S.letGo = false; held = null; prevT = t; return false; } prevT = t;
    if (!S.active && chain && c.onGround && c.state === 'normal') { idle += dt; if (idle > HAND.hold * 1.6) { chain = null; S.queued = null; } } else idle = 0;
    const b = BAR(), r = rope(); if (!r) S.letGo = false; if (r?.id === ROPE && chain !== 'rope') chain = 'tsuna';
    const id = S.next();
    // 鉄棒：この道の輪が出ている間は、早い押しを覚えて振れ切る所で離す。離したら、決めた線で次の床へ
    if (b) { if (held?.a !== b.a) held = { a: b.a, id: b.id, plain: b.a.bar, late: { ...b.a.bar, late: .78, fly: b.id === 'bou1' ? 'glide' : 'cork' } }; if (!b.a.want) { held.mine = id === b.id; if (b.a.bar === held.plain || b.a.bar === held.late) b.a.bar = held.mine ? held.late : held.plain; } if (held.mine) chain = b.id; }
    if (c.jumpBuf > 0 && id && !(r && S.letGo)) {
      if (!r && S.queued !== id && (due(id) > HAND.pre || lock > g.ceRef())) { lock = g.ceRef() + HAND.miss; S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); if (!c.onGround || S.active) c.jumpBuf = 0; }   // 早すぎ・連打は空振り
      else if (!r) { S.queued = id; c.jumpBuf = 0; } }
    if (S.queued && id !== S.queued) S.queued = null;
    S.ready = !!id && S.queued !== id && !S.letGo && !(due(id) > HAND.pre || lock > g.ceRef());
    if (S.queued && !S.active) {
      if (b && S.queued === b.id) { if (!b.a.want) { count(b.id); hit(); } root.skySwing.press(); S.queued = null; S.ready = false; }
      else if (MOVES[S.queued] && (c.onGround || lip(c) && S.queued !== 'hashi') && c.state === 'normal') { if (aims(c, S.queued)) begin(S.queued, c); else { S.queued = null; S.stats.away++; if (c.onGround) c.jumpBuf = g.U.jumpBuffer || .15; } S.ready = false; } }
    if (held && !b) { const F = c.swingFlight; if (held.mine && held.a.want !== false && !S.active && F && F.age < .1 && c.vel.x < -3) begin(held.id, c); held = null; }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = Math.min(a.t, a.p.T - 1e-6), v = a.p.at(now), [k] = a.p.seg(now); if (k !== a.seg) { a.seg = k; touch(a, k, c); }
    if (a.p.ground(k)) { const y = root.__game?.st?.(v[0], v[2]).filter(q => q < c.pos.y + .6).sort((m, n) => n - m)[0]; if (y != null && y > c.pos.y - 1) v[1] = Math.max(y, c.pos.y - 7 * dt); }   // 走る間は、本当の床の上
    c.pos.set(...v); if (!over) c.vel.set((v[0] - was[0]) / dt, (v[1] - was[1]) / dt, (v[2] - was[2]) / dt); c.onGround = a.p.ground(k); c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false; if (c.onGround) c.lastGround?.copy?.(c.pos);
    S.guarding = true; c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    { const l = a.p.look(now); if (l != null) { const to = l + PI, w = 6.5 * dt; c.yaw += clamp(near(c.yaw, to), -w, w); const view = root.skyFollowCamera?.touchDevice && root.skyFollowCamera.view; if (view && view !== c) view.yaw += clamp(near(view.yaw, to), -w, w); } }   // 曲がる技は、スマホの追いかけるカメラも一緒に
    if (over) end(c, a);
    return true;
  };
  // ── 絵 ── 進みは human-dodge.js の south* と合わせてある
  const CLIP = { fuchi: ['eastDrop', [0, .1, 1]], bou1: ['kickOff', [0, 1]], bou2: ['lineFlyaway', [0, 1]], sheet: ['southSheet', [0, 0, 0, 0, 1]], mune: ['southMune', [0, .08, .56, .84, 1]], tobi: ['kickLeap', [0, .02, .58, 1]], kabe: ['southKabe', [0, .02, .20, .27, .37, .50, .62, 1]], nishi: ['southStep', [0, .04, 1]], roji: ['gapFlip', [0, .02, .74, 1]], toori: ['southHitch', [0, .04, 1]], tsuna: ['lineToBar', [0, .5, 1]], hashi: ['southStep', [0, 0, 1, 1, 1]] };
  S.pose = () => {
    const c = I()?.c, a = S.active; if (!c || !a) return null; const p = a.p, t = Math.min(a.t, p.T - 1e-6), [k, u] = p.seg(t); if (p.ground(k) && !(a.id === 'sheet' && k === 3)) return null;   // 走る間は、ふつうの走りの絵
    const name = CLIP[a.id][0], C = CLIP[a.id][1], hop = a.id === 'sheet' && k === 1 || a.id === 'hashi', end = p.at(p.T)[1], base = { leap: true, kind: 'line', just: 'south', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: /south(Sheet|Mune|Kabe)/.test(name) ? 60 : 32, needs: true, phase: t / p.T, hip: c.pos.y + .92, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(t), moveClip: 'dodgeMove_' + (hop ? 'southStep' : name), movePhase: hop ? mix(.04, 1, u) : mix(C[k], C[k + 1], u) };
    if (a.id === 'fuchi') base.pitch = .3 * smooth(.2, .8, u);
    if (a.id === 'bou1') { base.pitch = -.3 * (1 - smooth(0, .4, u)); if (u > .8) base.floor = end; }
    if (a.id === 'bou2') { base.pitch = -.75 - (TURN - .75) * smooth(0, .84, u) - .1 * smooth(.84, 1, u); if (u > .8) base.floor = end; }   // 振れの勢いのまま、後ろへ 1 回転
    if (hop && u > .7) base.floor = p.at(p.at0[k + 1])[1];
    if (a.id === 'sheet' && k === 3) { base.air = base.up = false; base.floor = end; }
    if (a.id === 'mune') base.pitch = k === 1 ? 1.12 * smooth(.12, .72, u) : k === 2 ? mix(1.12, .1, smooth(.1, 1, u)) : mix(.1, -.32, u);
    if (a.id === 'tobi') { base.pitch = k === 1 ? 1.35 * smooth(.1, .85, u) : 1.35 + (TURN - 1.35) * smooth(0, .95, u); if (k === 1 ? u > .85 : true) { base.floor = end; base.air = k === 1; } }
    if (a.id === 'kabe') { base.pitch = k === 1 ? .16 * Math.sin(PI * u) : k === 2 || k === 3 ? -.10 : k === 4 ? mix(-.1, .75, smooth(.2, 1, u)) : k === 5 ? mix(.75, .05, smooth(.1, 1, u)) : .22 * Math.sin(PI * u); if (k === 1 && u > .7) base.floor = 4.4; if (k === 6 && u > .72) base.floor = end; }
    if (a.id === 'nishi') { base.pitch = .12 * Math.sin(PI * u); if (u > .7) base.floor = end; }
    if (a.id === 'roji') { base.pitch = k === 1 ? TURN * smooth(.1, .86, u) : TURN; if (k === 2 || u > .8) base.floor = end; if (k === 2) base.air = false; }
    if (a.id === 'toori') { base.pitch = .16 * Math.sin(PI * u); if (u > .78) base.floor = end; }
    if (a.id === 'tsuna') base.pitch = .3 * u;
    return base;
  };
  const ORBIT = { fuchi: -.45, bou1: 0, bou2: .55, sheet: -.3, mune: .55, tobi: -.5, kabe: -.6, nishi: 0, roji: -.4, toori: .5, tsuna: 0, hashi: 0 }; let orbit = 0;
  S.orbit = dt => { const a = S.active, c = I()?.c, deck = c && chain && c.pos.x < -14 && c.pos.x > -23 && c.pos.z > 13 && Math.abs(c.pos.y - 4.3) < .7, want = deck ? -.42 /* 樽の看板が人に重ならないよう、海の側から見る */ : a ? ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .7 : 0; orbit += (want - orbit) * (1 - Math.exp(-dt * 9)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  const NEAR = { sheet: -.8, mune: -.3, kabe: .2 }; S.near = () => S.active ? NEAR[S.active.id] ?? .1 : 0;
  // 手をつく・ぶら下がる技の間は、銃をしまう（human-view.js）
  let busy = -9; Object.defineProperty(S, 'hands', { get: () => { const t = I()?.z.t ?? 0, a = S.active; if (a && !(a.p.ground(Math.max(0, a.seg)) && a.id !== 'sheet')) busy = t; return t >= busy && t - busy < .2; } });

  // ── 洗濯物（当たりなし・追手の道にも関わらない）── 竿と柱は町の木材と同じ 1 メッシュへ、布だけ別の 1 メッシュ（描画命令 +1）。人が通ると、通った向きへめくれる
  const town = root.SKY_ROOF_TOWN, dress = town?.dress, { x: LX, z0: Z0, z1: Z1, y: LY, top: LT } = SHEET;
  if (town) town.dress = kit => { dress?.(kit); const { addBox, wood } = kit; for (const z of [Z0 - .12, Z1 + .12]) { addBox(wood, LX, (LY + LT + .16) / 2, z, .11, LT + .16 - LY, .11); addBox(wood, LX, LY + .05, z, .34, .1, .3); } addBox(wood, LX, LT, (Z0 + Z1) / 2, .06, .06, Z1 - Z0 + .5); };
  const CLOTH = [[13.06, .92, 1.16, 0xd9d6cb], [14.04, .62, .84, 0x6c7a86], [14.74, .98, 1.22, 0xe4e1d8], [15.80, .50, .78, 0x8b9a8c], [16.36, .62, 1.10, 0xcfd3d4]], NX = 3, NY = 5;   // [始まりの z, 幅, 丈, 色]。赤・黄は使わない（遊びの合図の色）
  let cloth = null, blow = 0, blowV = 0, passed = false;
  addEventListener('load', () => { const g = I(), { Mesh, BufferGeometry, Float32Attribute, Standard } = g?.Geom || {}; if (!Mesh || !Standard) return;
    const P = [], C = [], at = [], hex = h => [16, 8, 0].map(s => ((h >> s & 255) / 255) ** 2.2);
    for (const [z, w, len, h] of CLOTH) { const q = hex(h); for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const u = (i + a) / NX, v = (j + b) / NY, m = v < .02 ? .8 : 1; at.push([z + u * w, v * len, v]); P.push(LX, LT - v * len, z + u * w); C.push(...q.map(k => k * m)); } }
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(P), 3)); geo.setAttribute('color', new Float32Attribute(new Float32Array(C), 3)); geo.computeVertexNormals(); const mat = new Standard({ color: 0xffffff, vertexColors: true, roughness: .96, metalness: 0, side: 2 });
    const mesh = new Mesh(geo, mat); mesh.name = 'South laundry'; mesh.frustumCulled = false; mesh.receiveShadow = true; g.ue.add(mesh); cloth = { mesh, at, pos: geo.attributes.position }; });
  S.flap = d => { blowV += 11 * d; };
  S.sway = dt => { const g = I(), c = g?.c; if (!cloth || !c || !(dt > 0)) return; const far = Math.hypot(c.pos.x - LX, c.pos.z - 15); if (far > 45) return;
    const by = Math.abs(c.pos.x - LX) < .7 && c.pos.z > Z0 && c.pos.z < Z1 && Math.abs(c.pos.y - LY) < 1.5; if (by && !passed) S.flap(Math.sign(c.vel.x || -1)); passed = by; const e = g.Se.position; cloth.mesh.visible = !(Math.abs(e.x - LX) < 1.3 && e.z > Z0 - .6 && e.z < Z1 + .6 && Math.abs(e.y - LY - 1.4) < 1.6);   // カメラがくぐる間だけ隠す（画面いっぱいの布になる）
    blowV += (-22 * blow - 3.6 * blowV) * dt; blow += blowV * dt; const t = g.ceRef(), a = cloth.pos.array; for (let i = 0; i < cloth.at.length; i++) { const [z, d, v] = cloth.at[i], s = v * v * (.07 * Math.sin(t * 1.9 + z * 1.7) + .04 * Math.sin(t * 3.7 + z * 4.1 + v * 2)) + clamp(blow, -.9, .9) * v * (.6 + .4 * v) * (1 + .25 * Math.sin(z * 5 + t * 9)); a[i * 3] = LX + s; a[i * 3 + 1] = LT - Math.sqrt(Math.max(0, d * d - s * s * .8)); } cloth.pos.needsUpdate = true; };

  // 「壁を 1 回蹴る道」と同じ口へ一緒に出す：輪・追手の群れ・カメラ・噛まれない間・取っ手などは root.skyWallKicks を見ている（この道のためだけに、あちこちへ書き足さない）
  root.skyWallKicks = Object.create(kicks, {
    active: { get: () => S.active || kicks.active }, ready: { get: () => S.ready || kicks.ready }, guarding: { get: () => S.guarding || kicks.guarding },
    next: { value: () => S.next() || kicks.next() }, pose: { value: () => S.active ? S.pose() : kicks.pose() }, orbit: { value: dt => S.orbit(dt) + kicks.orbit(dt) }, near: { value: () => S.active ? S.near() : kicks.near() } });
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = (dt, input) => { S.sway(dt); return S.step(dt) || (inner ? inner(dt, input) : false); }; });
})(typeof window !== 'undefined' ? window : globalThis);
