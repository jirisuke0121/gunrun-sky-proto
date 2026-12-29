// お寺の表を抜ける道（寺、2026-12-29、docs/TEMPLE_FRONT_2026-12-29.md）。試作：temple.html?front=1 のときだけ（RULE）。滝をさかのぼる道（temple-taki.js）の終わりの奥の院から続く。
//   本人「ただ飛び移ってるだけで面白みはない」→ 寺そのものが動く場面を 3 つ、先に決めてから線を引いた：
//   ① 奥の院から枯れた大杉の幹へ飛びつくと、根もとが割れて谷へ倒れる。倒れていく幹の上を走り、先から跳ぶ（幹は僧房の屋根に落ち、追手をなぎ倒す）
//   → ② 経蔵の屋根に縄で留めてある、しなった大竹につかまり、結び目を蹴る。竹がはね返って、庭の上 14 m へ投げ出される
//   → ③ 庭の大太鼓の上に落ちると、太鼓が転がり出す。玉乗りで走って追手をひき、流れの縁にぶつかった勢いで山門へ跳ぶ。
//   床・壁は足さない（木・竹・太鼓は当たりなし）。押しの決まりは南回り（south-line.js）と同じ：輪が出たら押す・早すぎは空振り・押さなければ近くの床に残る。
//   輪・自動の跳び・銃をしまう口は、南回りと同じ root.skySouthLine（町と寺で同時には動かない）。
(root => {
  const PI = Math.PI, TURN = PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], t));
  const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), turn = (a, b, t) => a + near(a, b) * t, flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]), face = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at0: at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const W = -PI / 2, SOUTH = 0, HIP = .92, REACH = 1.42, DEG = PI / 180;
  // ① 大杉：根もと foot（崖の中段）・南（+z）へ倒れる。s＝根もとからの長さ、th＝地面からの角度
  const TREE = Object.freeze({ foot: [49, 4.45, -16.2], len: 15.2, r0: .46, r1: .27, rest: 9.2 * DEG, grab: 4.5, tip: 13.7, creak: .34, climb: .52, run: .92 });
  const treeR = s => mix(TREE.r0, TREE.r1, clamp(s / TREE.len)), FALL = TREE.creak + TREE.climb + TREE.run, treeAt = t => { const u = clamp(t / FALL); return mix(PI / 2, TREE.rest, u ** 2.05); };
  const onTree = (s, th, off = 0) => [TREE.foot[0], TREE.foot[1] + s * Math.sin(th) + (treeR(s) + off) * Math.cos(th), TREE.foot[2] + s * Math.cos(th) - (treeR(s) + off) * Math.sin(th)];
  // ② 大竹：根もと foot、先は経蔵の屋根に留めてある。ph＝真上から東（+）・西（−）への傾き。曲がっているほど、先までの距離が短い
  const BAMBOO = Object.freeze({ foot: [41.7, 0, 15.5], len: 14.5, tied: 50 * DEG, z: 15.5, let: -17 * DEG, T: .98 });
  const reach = ph => BAMBOO.len * (1 - .42 * Math.min(1.2, Math.abs(ph)) ** 1.5), tipAt = ph => [BAMBOO.foot[0] + Math.sin(ph) * reach(ph), BAMBOO.foot[1] + Math.cos(ph) * reach(ph), BAMBOO.z];
  const hang = ph => { const t = tipAt(ph); return [t[0], t[1] - HIP - REACH, t[2]]; };
  // ③ 大太鼓：軸は南北。x0 → x1 を転がる
  const DRUM = Object.freeze({ r: 1.4, half: .95, z: 19.4, x0: 24.4, x1: 13.7, v0: 5, v1: 11.5 });
  const ROLL = (() => { const L = DRUM.x0 - DRUM.x1, T = 2 * L / (DRUM.v0 + DRUM.v1); return { T, x: t => { t = clamp(t, 0, T); return DRUM.x0 - DRUM.v0 * t - (DRUM.v1 - DRUM.v0) * t * t / (2 * T); } }; })(), onDrum = t => [ROLL.x(t), DRUM.r * 2, DRUM.z];
  const MOVES = Object.freeze({
    sugi: { zone: [45.9, -28, 50.6, -21.7, 9.2], also: [[49.3, -28, 51.5, -21.4, 11.4]], to: [49, -16], aim: .35 },
    take: { zone: [44.4, 13.1, 49.8, 21.1, 3.75], also: [[43.9, 3, 52.2, 8.6, 5.6], [43.9, 8.6, 52.2, 12.4, 4.6], [43.9, 9.9, 52.2, 12.5, 3.5]], to: [47.6, 16.4], aim: -.2 },
  });
  const ORDER = ['sugi', 'tobu', 'take', 'hajiku', 'nori', 'mon'], AIR = { sugi: 1, take: 1, hajiku: 1, nori: 1 };
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], M = MOVES[id], past = lip => air || !!M && (lip[0] - p[0]) * (M.to[0] - lip[0]) + (lip[2] - p[2]) * (M.to[1] - lip[2]) < 0, go = (lip, v) => past(lip) ? 0 : Math.max(.02, flat(p, lip) / v), off = lip => past(lip) ? p : lip;
    if (id === 'sugi') {   // 縁から幹へ飛びつく → きしんで割れる → 倒れていく幹を這い上がり、立って先まで走る
      const hi = p[1] > 10.4, lip = [clamp(mix(p[0], 48.9, .7), hi ? 49.7 : 47.4, 50), hi ? 11.4 : 9.2, -21.95], A = off(lip), G = onTree(TREE.grab, PI / 2, .22), T = Math.max(.62, flat(A, G) / 8.4), S = segs([go(lip, 8), T, TREE.creak, TREE.climb, TREE.run, .16]), f = arc(A, G, T, g), at = S.at0, s = q => q < TREE.creak ? TREE.grab : q < TREE.creak + TREE.climb ? mix(TREE.grab, 7.1, (q - TREE.creak) / TREE.climb) : mix(7.1, TREE.tip, clamp((q - TREE.creak - TREE.climb) / TREE.run));
      return { id, ...S, tree: t => t - at[2], ground: k => k === 0, run: k => k === 4, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, lip, u); if (k === 1) return f(u * T); const q = t - at[2], q2 = Math.min(q, FALL); return onTree(s(q2), treeAt(q2), .22 * (1 - smooth(TREE.creak, TREE.creak + TREE.climb, q))); }, yaw: t => S.seg(t)[0] === 0 ? face(p, lip) : SOUTH, look: () => SOUTH, cut: at[4] + TREE.run * .86, then: 'ochiru' }; }
    if (id === 'tobu') { const to = [48.7, 6.14, 3.9], C = [48.5, 6.12, 5.9], T = Math.max(.74, flat(p, to) / 9), S = segs([T, .3]), f = arc(p, to, T, g); return { id, ...S, ground: k => k === 1, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : mix3(to, C, u); }, yaw: () => SOUTH, look: () => SOUTH, land: true, speed: 7, dir: SOUTH - .12 }; }   // 幹が落ちる前に、先から向こうの僧房へ
    if (id === 'ochiru') { const to = [48.6, 6.14, -1.9], T = .34, f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => SOUTH, look: () => SOUTH, land: true, speed: 0, dir: SOUTH }; }   // 跳ばなかった：幹ごと手前の屋根に落ちる
    if (id === 'take') {   // 経蔵の屋根を走って、留めてある竹の先へ
      const E = hang(BAMBOO.tied), far = p[2] < 12.7, top = p[2] < 8.3, lip = top ? [clamp(p[0], 46.6, 49), 6.1, 8] : [clamp(p[0], 46, 49.2), 3.5, 12.1], land = [clamp(mix(p[0], 46.4, .7), 45.8, 47.4), 4.1, 14.4], a = [E[0] - .9, E[1] - .1, E[2] - .5], d1 = far ? flat(p, lip) / 7.8 : 0, T1 = top ? .80 : far ? .36 : 0, st = far ? land : p, S = segs([d1, T1, Math.max(.03, flat(st, a) / 7.8), .22, 1.3]), f = far ? arc(lip, land, T1, g) : null, h = arc(a, E, .22, g);
      return { id, ...S, ground: k => k === 0 || k === 2, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f ? f(u * T1) : p : k === 2 ? mix3(st, a, u) : k === 3 ? h(u * .22) : [E[0], E[1] + .06 * Math.sin(u * 16) * (1 - u), E[2]]; }, yaw: t => { const [k, u] = S.seg(t); return k < 2 ? SOUTH : k === 2 ? face(st, a) : turn(face(st, a), W, k === 3 ? u : 1); }, look: t => S.seg(t)[0] < 3 ? turn(SOUTH, W, .35) : W, cut: S.at0[4], then: 'modoru' }; }
    if (id === 'modoru') { const to = [47.5, 4.1, 16.4], T = .4, f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => W, look: () => W, land: true, speed: 0, dir: W }; }
    if (id === 'hajiku') {   // 結び目を蹴る → 竹がはね返る → 真上を過ぎて西へ。放さなければ、しなりに揺られて庭へ降りる
      const rise = u => mix(BAMBOO.tied, BAMBOO.let, mix(u * u, smooth(0, 1, u), .55)), Z = hang(BAMBOO.let), to = onDrum(0), T = 1.22, f = arc(Z, to, T, g);
      const S2 = segs([.17, BAMBOO.T, T, .28]);
      return { id, ...S2, ph: t => { const [k, u] = S2.seg(t); return k === 0 ? BAMBOO.tied : k === 1 ? rise(u) : null; }, ground: () => false, at: t => { const [k, u] = S2.seg(t); return k === 0 ? mix3(p, hang(BAMBOO.tied), u) : k === 1 ? hang(rise(u)) : k === 2 ? f(u * T) : [to[0], to[1] - .1 * Math.sin(PI * u), to[2]]; }, yaw: () => W, look: () => W, cut: S2.at0[3], then: 'ochiru2' }; }
    if (id === 'ochiru2') { const to = [23.2, 0, 21.6], T = .5, f = arc(p, to, T, g); return { id, ...segs([T, .3]), ground: k => k === 1, at: t => t < T ? f(t) : mix3(to, [21.6, 0, 21.8], clamp((t - T) / .3)), yaw: () => W, look: () => W, land: true, speed: 5, dir: W }; }   // 太鼓の上で押さなかった：脇へ転がり落ちる
    if (id === 'nori') { const S = segs([.1, ROLL.T, .22]); return { id, ...S, roll: t => clamp(t - .1, 0, ROLL.T), ground: () => false, run: k => k < 2, at: t => { const [k, u] = S.seg(t), q = onDrum(clamp(t - .1, 0, ROLL.T)); q[1] -= k === 0 ? .12 * Math.sin(PI * u) : 0; q[1] += k === 1 ? .05 * Math.abs(Math.sin(t * 15)) : 0; return q; }, yaw: () => W, look: () => W, cut: S.at0[2] - .06, then: 'korobu' }; }   // 玉乗り
    if (id === 'korobu') { const to = [15.2, 0, 17.4], T = .5, f = arc(p, to, T, g); return { id, ...segs([T, .3]), ground: k => k === 1, at: t => t < T ? f(t) : mix3(to, [14.2, 0, 17], clamp((t - T) / .3)), yaw: () => W, look: () => W, land: true, speed: 3, dir: W }; }
    if (id === 'mon') { const to = [2.9, 8.05, 24.35], T = 1.14, S = segs([T, .3]), f = arc(p, to, T, g), y = face(p, to); return { id, ...S, ground: k => k === 1, at: t => t < T ? f(t) : mix3(to, [.9, 8.05, 24.35], clamp((t - T) / .3)), yaw: t => turn(y, W, smooth(.6, 1, t / T)), look: t => turn(W, y, .6 * Math.sin(PI * clamp(t / T))), land: true, speed: 7, dir: W }; }
    return null;
  }
  const HAND = Object.freeze({ pre: .3, miss: .35, hold: .9, wide: { tobu: .42, nori: .45, mon: .48 } }), pre = id => HAND.wide[id] ?? HAND.pre, AGAIN = 90;
  const api = { MOVES, ORDER, TREE, BAMBOO, DRUM, ROLL, HIP, REACH, HAND, AGAIN, FALL, treeAt, treeR, onTree, tipAt, hang, reach, onDrum, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const on = new URLSearchParams(root.location?.search || '').get('front') === '1' && !!root.SKY_TEMPLE_MAP && !!root.SKY_WALL_KICKS?.on && !!root.SKY_ASCENT?.on;
  root.SKY_FRONT = Object.freeze({ on, ...api }); if (!on) return;

  const S = root.skySouthLine = root.skyFrontLine = { ...api, on, active: null, queued: null, ready: false, guarding: false, last: -1e9, ringAt: null, stats: { early: 0, away: 0 } }; for (const id of ORDER) S.stats[id] = 0;
  const I = () => root.__skyInternals, kicks = root.skyWallKicks, stick = () => root.skyTownLine?.stick || null; let prevT = 0, chain = null, idle = 0, lock = 0;
  const lead = c => { const w = stick(); if (w) return w; const K = root.__game?.keys; if (!K?.KeyW) return null; return [-Math.sin(c.yaw), -Math.cos(c.yaw)]; };
  const aims = (c, id) => { const M = MOVES[id], x = M.to[0] - c.pos.x, z = M.to[1] - c.pos.z, l = Math.hypot(x, z) || 1, w = lead(c), v = Math.hypot(c.vel.x, c.vel.z); return w ? (w[0] * x + w[1] * z) / l > M.aim : v > 2.5 && (c.vel.x * x + c.vel.z * z) / l > M.aim * v; };
  const lip = c => !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -4 && (c.airT ?? 1) < .22;
  const inZone = (c, id, e = 0) => [MOVES[id].zone, ...MOVES[id].also || []].some(Z => c.pos.x > Z[0] - e && c.pos.z > Z[1] - e && c.pos.x < Z[2] + e && c.pos.z < Z[3] + e && Math.abs(c.pos.y - Z[4]) < (e ? 1.2 : .6));
  const after = id => ORDER[ORDER.indexOf(id) + 1] || null;
  S.barred = () => (I()?.z.t ?? 0) - S.last < AGAIN && !chain;
  function next(c) { const a = S.active; if (a) return AIR[a.id] ? after(a.id) : null; if (c.state !== 'normal') return null; const e = lip(c) ? 1 : 0; if (c.onGround || e) for (const id in MOVES) if (inZone(c, id, e) && !(e && id === 'take') && aims(c, id)) return id; return null; }
  const due = id => { const a = S.active; return a ? Math.max(0, (a.p.cut ?? a.p.T) - a.t) : 0; };
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked || root.skyAscent?.active || kicks.active) return null; if (!S.active && !S.queued && c.onGround && !chain && root.skyParry?.tier) return null; const id = next(c); return id && S.barred() ? null : id; };
  const puff = (x, y, z, n, v) => I().ur?.(x, y, z, n, 'dust', v, .6), whoosh = d => I().Mn?.(d, 1500, .7, .34, 'bandpass'), boom = v => { I().Tt?.thud?.(1, 0); I().Mn?.(.45, 95, .8, v, 'lowpass'); };
  const hit = () => { root.skyFlow?.addLink?.('line'); I().Mn?.(.3, 2100, .8, .32, 'bandpass'); };
  const count = id => { S.stats[id]++; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; } root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'front_' + id); };
  function begin(id, c) { const p = plan(id, c.pos, I().U.gravity, !c.onGround); S.active = { id, k: 'front', p, t: 0, seg: -1 }; S.queued = null; idle = 0; if (ORDER.includes(id)) { chain = id; count(id); hit(); I().Tt?.jump?.(); } root.skyLandingRoll?.cancel?.(); if (id === 'hajiku') { S.last = I().z.t; crowd(); }
    c.jumpBuf = 0; c.coyote = 0; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; props.begin(id); }
  // 太鼓の行く手に追手 3 体まで（数は増やさない。地面から起き上がる）
  function crowd() { const g = root.__game; if (!g || root.skyZombieSearch?.suppressSpawns?.()) return; const n = /easy/.test(root.skyChallenge?.id || '') ? 1 : /normal/.test(root.skyChallenge?.id || '') ? 2 : 3; for (const [i, [x, z]] of [[20.3, 18.5], [17.2, 18.7], [18.6, 20.2]].slice(0, n).entries()) { const had = new Set(g.zombies); let e = root.skyCampRush?.dropAt?.(g, [{ n: { x, y: 0, z } }]) ? g.zombies.find(k => !had.has(k) && !k.dead) : null; if (!e) { let fd = 14; for (const k of g.zombies) { if (k.dead || k.remove || k.boss || k.stalker || k.act || k.rise || k.dog || props.lane.has(k)) continue; const d = Math.hypot(k.pos.x - g.P.pos.x, k.pos.z - g.P.pos.z); if (d > fd) { fd = d; e = k; } } } if (!e) continue; e.spawnT = 0; e.fall = e.act = null; e.pos.set(x, .01, z); e.rise = { t: -1.15 - i * .3, dur: .8 }; props.lane.add(e); } }
  const TOUCH = { sugi: { 1: [5, 0, 10], 2: [8, .2, 10], 3: [4, .1, 6], 5: [14, .7, 0] }, tobu: { 1: [10, .3, 22] }, ochiru: {}, take: { 1: [4, 0, 8], 3: [4, 0, 6], 4: [6, .12, 0] }, hajiku: { 1: [9, .3, 12], 2: [5, .15, 0] }, nori: { 0: [10, .35, 14], 1: [5, .1, 0], 2: [14, .7, 0] }, mon: { 1: [10, .3, 22] } };
  function touch(a, k, c) { props.touch(a.id, k); const f = TOUCH[a.id]?.[k]; if (!f) return; I().Tt?.land?.(f[0]); if (f[1]) c.shake = Math.max(c.shake || 0, f[1]); if (f[2]) puff(c.pos.x, c.pos.y + .06, c.pos.z, f[2], 1.4 + f[0] * .15); if (a.id === 'hajiku' && k > 0) whoosh(k === 1 ? .7 : 1.1); }
  function end(c, a) { const p = a.p; S.active = null; S.guarding = false; c.state = 'normal'; props.end(a.id); if (S.queued && p.cut != null && S.queued === after(a.id)) { c.pos.set(...p.at(p.T)); begin(S.queued, c); S.ready = false; return; } if (p.then) { c.pos.set(...p.at(p.T)); c.onGround = false; begin(p.then, c); return; }
    c.onGround = true; c.vel.set(Math.sin(p.dir) * p.speed, 0, Math.cos(p.dir) * p.speed); I().Tt?.land?.(6); c.shake = Math.max(c.shake || 0, .14); puff(c.pos.x, c.pos.y + .06, c.pos.z, 14, 2.2); if (a.id === 'mon') { chain = null; const V = root.skyFlowVault; if (V?.RUSH) V.rush = V.RUSH; } if (a.id === 'korobu' || a.id === 'ochiru2') chain = null; }
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { if (t < prevT) S.last = -1e9; S.active = S.queued = null; chain = null; S.ready = S.guarding = false; S.ringAt = null; if (t < prevT || g.modeRef() !== 'pause') props.reset(); prevT = t; return false; } prevT = t;
    if (!S.active && chain && c.onGround && c.state === 'normal') { idle += dt; if (idle > (chain === 'tobu' ? 3.4 : 1.5)) { chain = null; S.queued = null; } } else idle = 0;
    const id = S.next();
    if (c.jumpBuf > 0 && id) { if (S.queued !== id && (due(id) > pre(id) || lock > g.ceRef())) { lock = g.ceRef() + HAND.miss; S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); if (!c.onGround || S.active) c.jumpBuf = 0; } else { S.queued = id; c.jumpBuf = 0; } }
    if (S.queued && id !== S.queued) S.queued = null;
    S.ready = !!id && S.queued !== id && !(due(id) > pre(id) || lock > g.ceRef()); S.ringAt = S.active && (S.active.id === 'take') ? [c.pos.x, c.pos.y + HIP + REACH, c.pos.z] : id === 'nori' ? [DRUM.x0, DRUM.r * 2 + .1, DRUM.z] : null;
    if (S.queued && S.active && S.active.p.cut != null && S.active.t >= S.active.p.cut) { const was = S.active; S.active = null; props.end(was.id); begin(S.queued, c); S.ready = false; }
    if (S.queued && !S.active && (c.onGround || lip(c)) && c.state === 'normal') { if (aims(c, S.queued)) begin(S.queued, c); else { S.queued = null; S.stats.away++; if (c.onGround) c.jumpBuf = g.U.jumpBuffer || .15; } S.ready = false; }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = Math.min(a.t, a.p.T - 1e-6), v = a.p.at(now), [k] = a.p.seg(now); if (k !== a.seg) { a.seg = k; touch(a, k, c); }
    if (a.p.ground(k)) { const y = root.__game?.st?.(v[0], v[2]).filter(q => q < c.pos.y + .6).sort((m, n) => n - m)[0]; if (y != null && y > c.pos.y - 1.2) v[1] = Math.max(y, c.pos.y - 7 * dt); }
    c.pos.set(...v); if (!over) c.vel.set((v[0] - was[0]) / dt, (v[1] - was[1]) / dt, (v[2] - was[2]) / dt); c.onGround = a.p.ground(k) || !!a.p.run?.(k); c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false; if (a.p.ground(k)) c.lastGround?.copy?.(c.pos);
    S.guarding = true; c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    { const l = a.p.look(now); if (l != null) { const to = l + PI, w = 6.5 * dt; c.yaw += clamp(near(c.yaw, to), -w, w); const view = root.skyFollowCamera?.touchDevice && root.skyFollowCamera.view; if (view && view !== c) view.yaw += clamp(near(view.yaw, to), -w, w); } }
    if (over) end(c, a); return true; };
  // ── 人の絵 ──
  const CLIP = { sugi: ['frontNobori', [0, 0, .18, .36, 1, 1, 1]], tobu: ['kickLeap', [.02, .62, 1]], ochiru: ['southStep', [.1, 1]], take: ['frontShinari', [0, 0, 0, 0, .1, .22]], modoru: ['southStep', [.1, 1]], hajiku: ['frontShinari', [.22, .36, .60, 1, 1]], ochiru2: ['kickLeap', [.3, .62, 1]], nori: ['frontNori', [0, .1, 1, 1]], korobu: ['kickLeap', [.3, .62, 1]], mon: ['gapFlip', [.04, .74, 1]] };
  S.pose = () => { const c = I()?.c, a = S.active; if (!c || !a) return null; const p = a.p, t = Math.min(a.t, p.T - 1e-6), [k, u] = p.seg(t); if (p.ground(k) && k < p.at0.length - 2 || a.id === 'sugi' && k === 4) return null;
    const endY = p.at(p.T)[1], base = { leap: true, kind: 'line', just: 'front', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 32, needs: true, phase: t / p.T, hip: c.pos.y + HIP, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(t) }, clip = (n, v, q) => { base.moveClip = 'dodgeMove_' + n; base.movePhase = v; if (q) base.quick = q; };
    const [name, C] = CLIP[a.id]; clip(name, mix(C[k], C[k + 1], u), /^front/.test(name) ? 60 : 0);
    if (a.id === 'sugi') { if (k === 1) base.pitch = .16 * Math.sin(PI * u); else if (k > 1) { const th = treeAt(p.tree(t)); base.pitch = Math.max(0, PI / 2 - th) * (1 - .55 * smooth(.55, 1, k > 3 ? 1 : k === 3 ? u : 0)); } if (k === 5) clip('southStep', .1); }
    if (a.id === 'tobu') { base.pitch = k === 0 ? 1.35 * smooth(.12, .88, u) : 1.35 + (TURN - 1.35) * smooth(0, .95, u); if (k === 0 ? u > .86 : true) { base.floor = endY; base.air = k === 0; } }
    if (a.id === 'take') { if (k === 1) clip('southStep', mix(.04, 1, u)); }
    if (a.id === 'hajiku') base.pitch = k === 3 ? -TURN + .25 * Math.sin(u * 7) : k === 0 ? -.2 * Math.sin(PI * u) : k === 1 ? mix(0, -.85, smooth(.1, 1, u)) : -.85 - (TURN - .85) * smooth(.05, .72, u);   // 竹のしなりのまま、後ろへ 1 回転
    if (a.id === 'hajiku' && (k === 3 || k === 2 && u > .85)) base.floor = endY;
    if (a.id === 'nori') { base.pitch = .10 + .06 * Math.sin(t * 9); base.roll = .07 * Math.sin(t * 7.3); base.floor = c.pos.y; }
    if (a.id === 'ochiru2' || a.id === 'korobu') { base.pitch = k === 0 ? 1.1 * u : 1.1 + (TURN - 1.1) * smooth(0, .95, u); if (k === 1 || u > .7) base.floor = endY; if (k === 1) base.air = false; }
    if (a.id === 'mon') { base.pitch = k === 0 ? TURN * smooth(.06, .84, u) : TURN; if (k === 1 || u > .8) base.floor = endY; if (k === 1) base.air = false; }
    if (a.id === 'ochiru' || a.id === 'modoru') { if (u > .7) base.floor = endY; }
    return base; };
  const ORBIT = { sugi: .75, tobu: .4, take: .3, hajiku: .35, nori: .6, mon: -.4 }; let orbit = 0;
  S.orbit = dt => { const a = S.active, want = a && ORBIT[a.id] ? ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .6 : 0; orbit += (want - orbit) * (1 - Math.exp(-dt * 6)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  const NEAR = { sugi: .9, tobu: .6, take: .3, hajiku: 1.3, nori: .7, mon: .8 }; S.near = () => S.active ? NEAR[S.active.id] ?? .1 : 0;
  let busy = -9; Object.defineProperty(S, 'hands', { get: () => { const t = I()?.z.t ?? 0, a = S.active; if (a && !a.p.ground(Math.max(0, a.seg))) busy = t; return t >= busy && t - busy < .2; } });

  // ── 動く物（当たりなし）── 枯れた大杉・大竹・大太鼓
  const props = (() => { let P = null, tree, bam, drum; const lane = new Set();
    const reset = () => { tree = { th: PI / 2, t: null, down: false, shake: 0 }; bam = { ph: BAMBOO.tied, v: 0, mode: 'tied' }; drum = { x: DRUM.x0, mode: 'rest', bump: 0 }; lane.clear(); if (P) draw(0); };
    function build() { const g = I(), { Mesh, Box, Torus, Cylinder, Sphere, Group, Standard } = g?.Geom || {}; if (!Mesh || !Standard) return; const M = (color, o) => new Standard({ color, roughness: .92, metalness: 0, ...o }), bark = M(0x4a3a30), split = M(0xb08a5a), leaf = M(0x2f4a3a, { side: 2 }), green = M(0x6f8a4a), blade = M(0x5c7d48, { side: 2 }), rope = M(0xd8c9a0), skin = M(0xe6dcc2), body = M(0x5b2f20), iron = M(0x2a2624), root3 = new Group(); root3.name = 'Temple front props'; g.ue.add(root3);
      const add = (to, geo, m, x = 0, y = 0, z = 0) => { const k = new Mesh(geo, m); k.position.set(x, y, z); k.castShadow = true; k.frustumCulled = false; to.add(k); return k; };
      // 大杉：幹の軸は +y。倒れる向きは +z
      const T = new Group(); root3.add(T); T.position.set(...TREE.foot); add(T, new Cylinder(TREE.r1, TREE.r0, TREE.len, 11), bark, 0, TREE.len / 2, 0); add(T, new Cylinder(.05, TREE.r1, 1.6, 7), split, .04, TREE.len + .6, 0); for (const y of [2.1, 2.4]) { const r = add(T, new Torus(treeR(y) + .05, .07, 6, 14), rope, 0, y, 0); r.rotation.x = PI / 2; }
      for (const [y, a, l] of [[5.6, .6, 1.5], [7.4, 2.4, 1.2], [8.6, -.9, 1.7], [10, 1.9, 1.4], [11.2, -2.1, 1.3], [12.4, .9, 1.1]]) { const b = new Group(); b.position.set(0, y, 0); b.rotation.y = a; T.add(b); const s = add(b, new Cylinder(.05, .1, l, 6), bark, l / 2, .25, 0); s.rotation.z = -PI / 2 + .35; if (y > 7) add(b, new Cylinder(.02, .62, .9, 6), leaf, l * .95, .35, 0); }
      const stump = new Group(); root3.add(stump); stump.position.set(...TREE.foot); add(stump, new Cylinder(.52, .72, .9, 11), bark, 0, .1, 0); add(stump, new Cylinder(.4, .46, .1, 11), split, 0, .56, 0);
      // 大竹：節ごとの筒 16 本を、曲がりに合わせて置く
      const canes = []; for (let i = 0; i < 16; i++) { const r = mix(.13, .055, i / 15), c = add(root3, new Cylinder(r * .96, r, 1, 8), green); canes.push(c); } const knots = canes.map((c, i) => { const k = add(root3, new Torus(mix(.135, .06, i / 15), .02, 5, 10), rope); return k; }), leaves = []; for (let i = 0; i < 9; i++) { const l = new Group(); for (const s of [-1, 1]) { const b = add(l, new Cylinder(.01, .14, 1.1, 4), blade, s * .28, -.35, 0); b.rotation.z = s * .7; b.scale.z = .15; } root3.add(l); leaves.push(l); }
      const cord = add(root3, new Box(1, 1, 1), rope), knot = add(root3, new Torus(.12, .045, 6, 10), rope);
      // 大太鼓：軸は z
      const D = new Group(); root3.add(D); const barrel = add(D, new Cylinder(DRUM.r * .93, DRUM.r * .93, DRUM.half * 2, 22), body); barrel.rotation.x = PI / 2; const mid = add(D, new Cylinder(DRUM.r, DRUM.r, DRUM.half * 1.1, 22), body); mid.rotation.x = PI / 2; for (const s of [-1, 1]) { const k = add(D, new Cylinder(DRUM.r * .86, DRUM.r * .86, .06, 22), skin, 0, 0, s * (DRUM.half + .02)); k.rotation.x = PI / 2; add(D, new Torus(DRUM.r * .9, .06, 6, 22), iron, 0, 0, s * DRUM.half); const o = add(D, new Torus(DRUM.r * .34, .07, 5, 18), iron, 0, 0, s * (DRUM.half + .05)); o.scale.z = .3; for (let i = 0; i < 3; i++) { const a = i * TURN / 3, c = add(D, new Sphere(.2, 7, 5), iron, Math.cos(a) * .22, Math.sin(a) * .22, s * (DRUM.half + .05)); c.scale.z = .3; } }
      for (let i = 0; i < 12; i++) { const a = i * TURN / 12; for (const s of [-1, 1]) add(D, new Sphere(.055, 5, 4), iron, Math.cos(a) * DRUM.r * .96, Math.sin(a) * DRUM.r * .96, s * DRUM.half * .8); }
      const stand = new Group(); root3.add(stand); stand.position.set(DRUM.x0, 0, DRUM.z); for (const s of [-1, 1]) { const b = add(stand, new Box(.24, .5, 2.3), bark, s * .85, .22, 0); b.rotation.z = -s * .45; }
      P = { T, canes, knots, leaves, cord, knot, D, UP: new g.Geom.Vector3(0, 1, 0), V: new g.Geom.Vector3() }; draw(0); }
    const curve = (ph, u) => { const a = BAMBOO.foot, t = tipAt(ph), m = [a[0] + Math.sin(ph * .18) * reach(ph) * .62, reach(ph) * .74, BAMBOO.z]; return [0, 1, 2].map(i => (1 - u) ** 2 * a[i] + 2 * u * (1 - u) * m[i] + u * u * t[i]); };
    function draw(t) { if (!P) return; P.T.rotation.x = PI / 2 - tree.th + tree.shake; const seg = (m, a, b, w) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || .01; m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.scale.set(w || 1, l, w || 1); m.quaternion.setFromUnitVectors(P.UP, P.V.set(d[0] / l, d[1] / l, d[2] / l)); };
      const n = P.canes.length; for (let i = 0; i < n; i++) { const a = curve(bam.ph, i / n), b = curve(bam.ph, (i + 1) / n); seg(P.canes[i], a, b); P.knots[i].position.set(...a); P.knots[i].quaternion.copy(P.canes[i].quaternion); P.knots[i].rotateX(PI / 2); }
      P.leaves.forEach((l, i) => { const u = .58 + i * .05, a = curve(bam.ph, Math.min(1, u)); l.position.set(...a); l.rotation.set(0, i * 2.4, bam.ph * .5 + .12 * Math.sin(t * 2.3 + i)); });
      const tip = tipAt(BAMBOO.tied); P.cord.visible = bam.mode === 'tied'; seg(P.cord, [tip[0] + .15, 3.9, BAMBOO.z], tip, .05); P.knot.position.set(...tipAt(bam.ph)); P.D.position.set(drum.x, DRUM.r + drum.bump, DRUM.z); P.D.rotation.z = (DRUM.x0 - drum.x) / DRUM.r; }
    function crush() { for (const e of root.__game.zombies) { if (e.dead || e.remove || e.boss || e.stalker || Math.abs(e.pos.z - DRUM.z) > 1.5 || e.pos.y > 1.5 || Math.abs(e.pos.x - (drum.x - .3)) > 1.2 || e.pressed > (I().z.t - 2)) continue; e.pressed = I().z.t; e.rise = e.act = null; e.stun = 3; e.atkT = 0; root.skyDodgeShow?.react?.(e, 'pressDown', 3, { x: -1, z: 0 }); drum.bump = .22; I().Tt?.groan?.(1, 0, false); I().Tt?.thud?.(.9, 0); puff(e.pos.x, .3, e.pos.z, 12, 2.6); I().c.shake = Math.max(I().c.shake || 0, .3); squash.set(e, 0); } }
    const squash = new Map();
    function slam() { tree.down = true; boom(.95); puff(49, 6.1, -6.5, 26, 4.2); puff(49, 6.1, -2, 30, 4.6); puff(...TREE.foot, 20, 3); const c = I().c; c.shake = Math.max(c.shake || 0, .8);   // 幹の下・屋根の上の追手をなぎ倒す
      for (const e of root.__game.zombies) if (!e.dead && !e.act && !e.boss && !e.stalker && Math.abs(e.pos.x - 49) < 2.6 && e.pos.z > -17 && e.pos.z < 0 && e.pos.y > 3.5) { e.stun = Math.max(e.stun || 0, 2.6); root.skyDodgeShow?.react?.(e, 'down', 2.4, { x: Math.sign(e.pos.x - 49) || 1, z: .3 }); } }
    return { lane, reset() { reset(); }, begin() {}, end(id) { if (id === 'sugi' && tree.t == null) tree.t = 0; if (id === 'hajiku') { if (bam.mode === 'spring') { bam.mode = 'loose'; } } if (id === 'nori' && drum.mode === 'roll') { drum.mode = 'stop'; drum.x = DRUM.x1; boom(.9); puff(DRUM.x1 - 1, .4, DRUM.z, 30, 4.4); } },
      touch(id, k) { if (id === 'sugi' && k === 2) { tree.t = 0; I().Mn?.(.5, 420, 2.2, .5, 'bandpass'); puff(TREE.foot[0], TREE.foot[1] + .6, TREE.foot[2], 16, 2.6); } if (id === 'sugi' && k === 3) I().Mn?.(.16, 900, 1.4, .7, 'bandpass'); if (id === 'hajiku' && k === 1) { bam.mode = 'spring'; I().Mn?.(.1, 1300, 1.6, .6, 'bandpass'); } if (id === 'hajiku' && k === 2) { bam.mode = 'loose'; bam.v = -5; } if (id === 'nori' && k === 0) boom(.8); if (id === 'nori' && k === 1) { drum.mode = 'roll'; I().Mn?.(ROLL.T, 120, .7, .5, 'lowpass'); } },
      frame(dt) { if (!P) { if (I()?.Geom) build(); if (!P) return; } if (!(dt > 0)) return; const a = S.active, c = I().c, t = I().ceRef();
        if (tree.t != null && !tree.down) { tree.t += dt; tree.th = treeAt(tree.t); if (tree.t >= FALL) { tree.th = TREE.rest; slam(); } } tree.shake = tree.down && tree.t < FALL + .8 ? (tree.t += dt, -.03 * Math.exp(-(tree.t - FALL) * 5) * Math.abs(Math.sin((tree.t - FALL) * 22))) : a?.id === 'sugi' && a.p.tree(a.t) > 0 && a.p.tree(a.t) < TREE.creak ? .008 * Math.sin(t * 60) : 0;
        if (a?.id === 'hajiku' && a.p.ph(a.t) != null) bam.ph = a.p.ph(a.t); else if (a?.id === 'take' && a.p.seg(a.t)[0] === 4) bam.ph = BAMBOO.tied + .012 * Math.sin(t * 26); else if (bam.mode === 'loose') { bam.v += (-60 * (bam.ph + .05) - 1.5 * bam.v) * dt; bam.ph += bam.v * dt; } else if (bam.mode === 'tied') bam.ph = BAMBOO.tied + .008 * Math.sin(t * 1.7);
        if (a?.id === 'nori') { drum.x = ROLL.x(a.p.roll(a.t)); if (drum.mode === 'roll') crush(); } drum.bump = Math.max(0, drum.bump - dt * 1.6);
        for (const [e, q] of squash) { const m = e.m?.root; if (e.dead || q > 1.3) { if (m) m.scale.y = m.scale.x; squash.delete(e); continue; } squash.set(e, q + dt); if (m) m.scale.y = m.scale.x * (q < .9 ? .22 : mix(.22, 1, (q - .9) / .4)); }
        if (!S.barred() && !a && !chain && (tree.down || bam.mode === 'loose' || drum.mode === 'stop') && [[49, -8], [45, 16], [19, 19]].every(q => Math.hypot(c.pos.x - q[0], c.pos.z - q[1]) > 20)) reset();
        if (Math.min(Math.hypot(c.pos.x - 47, c.pos.z), Math.hypot(c.pos.x - 22, c.pos.z - 19)) < 75) draw(t); }, get state() { return { tree, bam, drum }; } }; })(); S.props = props; props.reset();
  // 「壁を 1 回蹴る道」と同じ口へ一緒に出す（south-line.js と同じ）
  root.skyWallKicks = Object.create(kicks, { active: { get: () => S.active || kicks.active }, ready: { get: () => S.ready || kicks.ready }, guarding: { get: () => S.guarding || kicks.guarding }, next: { value: () => S.next() || kicks.next() }, pose: { value: () => S.active ? S.pose() : kicks.pose() }, orbit: { value: dt => S.orbit(dt) + kicks.orbit(dt) }, near: { value: () => S.active ? S.near() : kicks.near() } });
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = (dt, input) => { const moved = S.step(dt); props.frame(dt); return moved || (inner ? inner(dt, input) : false); }; });
})(typeof window !== 'undefined' ? window : globalThis);
