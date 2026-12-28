// 滝をさかのぼる道（寺、2026-12-28、docs/TEMPLE_TAKI_2026-12-28.md）。同日から既定（本人「それで進めて」）。?taki=0 で前。動かすのは塔へ登る道（temple-ascent.js）と同じ仕組み（ここは線と形だけ）。
//   講堂の裏 → 小川 →【滝見の鳥居の柱につかまって 1 周回る】→ 向こう岸 →【跳ね木：石の重りが落ちて跳ね上げられ、後ろ宙返りで滝へ】→【三段跳び：水を 2 回蹴って、前宙で上の段へ】→【奥の院の壁を踏み、縁に両手をついて倒立で抜ける】→ 奥の院。
//   同日その 2（本人「動きが不自然。もっとかっこよく」、設計書 7 章）：姿勢は human-dodge.js の TK_KEYS（動き全体を細かいコマに焼く）・速さは溜めてから上げる・着くときは片足で受けて止まらない・技の間は銃をしまい、追手を狙って体をねじらない。
//   実際の足あと（16 回）で一番多かった「講堂の裏を地面のまま東へ走る」流れの先に置いた。立てる足場は足さない（跳ね木の柱 1 本だけ、temple-world.js）。
(root => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const W = (e, n, h) => [e - 36, h, 32 - n], HIP = .92, PI = Math.PI, D = PI / 180, EAST = PI / 2;   // 向き：東 = 90°・北 = 180°（東から北へ増える角度 a なら、向き = 90° + a）
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const POST = { e: 55.6, n: 58.15 }, PIVOT = { e: 60.6, n: 57.0, h: 3.6 }, ARM = 3.1, TAIL = 1.7, TIE = 1.86, REST = { th: 118 * D, ph: -20 * D }, DIP = { th: 116 * D, ph: -27 * D }, OFF = { th: 71 * D, ph: 12 * D }, TOP = { th: 60 * D, ph: 55 * D }, TURN = 2 * PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), SLOPE = e => 4 + clamp((e - 64) / 12) * 2.9;
  const MOVES = Object.freeze({
    hashira: { zones: [[43, 53.2, 58.35, 61.2, -.2, 1.2], [48.5, 53.2, 54, 58.4, -.2, 1.2]], to: [56.2, 58.9] },
    haneki: { zones: [[56.9, 59.2, 57.9, 61.2, -.2, 1.2]], to: [60.6, 60.6] },
    tobi: { zones: [[63.9, 70, 54.9, 57.1, 3.8, 5.7]], dir: [1, 0], chain: true },
    touritsu: { zones: [[75.8, 81.6, 54.4, 60.4, 6.6, 7.2]], dir: [1, 0], chain: true },
  });
  const ORDER = ['hashira', 'haneki', 'tobi', 'touritsu'];
  const tip = (th, ph) => W(PIVOT.e + ARM * Math.cos(ph) * Math.cos(th), PIVOT.n + ARM * Math.cos(ph) * Math.sin(th), PIVOT.h + ARM * Math.sin(ph));
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z], e = p[0] + 36, n = 32 - p[2];
    if (id === 'hashira') {   // 岸を片足で蹴って、鳥居の北の柱を両手でつかむ。脚が遅れて外へ流れ、膝を引き付けると速くなって 1 周し、東の岸へ跳び出す
      const s = W(clamp(e, 52.2, 52.8), clamp(mix(n, 59.4, .8), 59.0, 59.8), 0), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.3), a0 = 76 * D, a1 = (97 - 360) * D, R = 1.02, F = .42, J = .40;
      const body = (a, b, hh) => [POST.e - 36 + Math.cos(a) * (.16 + Math.sin(b) * R), hh - Math.cos(b) * R - HIP, 32 - POST.n - Math.sin(a) * (.16 + Math.sin(b) * R)], lean = u => .46 + .56 * smooth(-.05, .40, u) - .44 * smooth(.70, 1.04, u), high = u => 2.42 - .16 * Math.sin(PI * clamp(u * 2.2)) + .62 * smooth(.25, 1, u);
      const M = 40, way = [0]; let sum = 0; for (let i = 0; i < M; i++) { sum += 1 / (.16 + Math.sin(lean((i + .5) / M)) * R); way.push(sum); } const T = (a0 - a1) / (sum / M * 8.0), th = u => { const x = clamp(u) * M, i = Math.min(M - 1, Math.floor(x)); return mix(a0, a1, mix(way[i], way[i + 1], x - i) / sum); };   // 腰の速さは約 8 m/s のまま：体が柱に近いほど速く回る
      const A = body(a0, lean(0), high(0)), B = body(a1, lean(1), high(1)), C = W(58.3, 59.7, 0), S = segs([run, J, T, F]), f1 = arc(s, A, J, gravity), f2 = arc(B, C, F, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * J) : k === 2 ? body(th(u), lean(u), high(u)) : f2(u * F); },
        lean: t => { const [k, u] = S.seg(t); return k === 1 ? .46 * smooth(.25, 1, u) : k === 2 ? lean(u) : k === 3 ? lean(1) * (1 - smooth(0, .62, u)) : 0; },
        pin: t => { const [k, u] = S.seg(t); return k === 1 ? smooth(.2, 1, u) : k === 2 ? 1 : k === 3 ? 1 - smooth(0, .8, u) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? Math.atan2(s[0] - p[0], s[2] - p[2]) : k === 1 ? mix(EAST, a0, smooth(.4, 1, u)) : k === 2 ? th(u) : mix(a1, EAST - 2 * PI, u); }, look: t => EAST + (S.seg(t)[0] < 3 ? .10 : -.12), land: true, speed: 7.4, out: [1, -.12] }; }
    if (id === 'haneki') {   // 跳ね木の先の握りに跳びつく。重みで沈み、石が落ちて一気に跳ね上げられ、脚を振り上げて離し、後ろ宙返りで滝へ着く
      const s = W(clamp(e + .3, 58.0, 58.9), clamp(n, 59.2, 59.7), 0), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7), T = .64, R = 1.04, F = .78, Q = .32;
      const go = (u, w) => u < Q ? 0 : ((u - Q) / (1 - Q)) ** w, dip = u => smooth(0, Q, u), th = u => mix(mix(REST.th, DIP.th, dip(u)), OFF.th, go(u, 1.35)), ph = u => mix(mix(REST.ph, DIP.ph, dip(u)), OFF.ph, go(u, 2.1));
      const swing = u => u < .45 ? mix(-.34, -.62, smooth(0, .45, u)) : mix(-.62, .98, smooth(.50, 1.02, u)), out = u => .30 * smooth(.35, .75, u) * (1 - .5 * smooth(.8, 1, u)), hand = u => { const q = tip(th(u), ph(u)); q[1] -= .14; return q; };
      const body = u => { const q = hand(u), a = th(u), f = [Math.sin(a), Math.cos(a)], r = [Math.cos(a), -Math.sin(a)], A = swing(u), B = out(u); return [q[0] + f[0] * Math.sin(A) * R + r[0] * Math.sin(B) * R, q[1] - Math.cos(A) * Math.cos(B) * R - HIP, q[2] + f[1] * Math.sin(A) * R + r[1] * Math.sin(B) * R]; };
      const A = body(0), B = body(1), C = W(67.0, 55.9, SLOPE(67.0) + .02), S = segs([run, .24, T, F]), f1 = arc(s, A, .24, gravity), f2 = arc(B, C, F, gravity), yaw = Math.atan2(C[0] - B[0], C[2] - B[2]), end = swing(1);
      const spin = u => end + (TURN - end + .02) * (u < .22 ? .13 * (u / .22) : u < .86 ? .13 + .82 * ((u - .22) / .64) : .95 + .05 * smooth(.86, 1, u));   // 反っている間はゆっくり、抱えて速く、開いて止める
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .24) : k === 2 ? body(u) : f2(u * F); },
        beam: t => { const [k, u] = S.seg(t); return k < 2 ? null : k === 2 ? [th(u), ph(u)] : u < .32 ? [mix(OFF.th, TOP.th, Math.sin(PI / 2 * u / .32)), mix(OFF.ph, TOP.ph, u / .32)] : [TOP.th, TOP.ph - .16 * Math.exp(-(u - .32) * 7) * Math.abs(Math.sin((u - .32) * 13))]; },
        back: t => { const [k, u] = S.seg(t); return k === 1 ? -.34 * smooth(.3, 1, u) : k === 2 ? swing(u) : k === 3 ? spin(u) : 0; }, tilt: t => { const [k, u] = S.seg(t); return k === 2 ? out(u) : k === 3 ? out(1) * (1 - smooth(0, .4, u)) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? Math.atan2(s[0] - p[0], s[2] - p[2]) : k === 1 ? mix(EAST, REST.th, u) : k === 2 ? th(u) : mix(mix(OFF.th, yaw, smooth(0, .4, u)), EAST, smooth(.6, 1, u)); }, look: t => { const [k, u] = S.seg(t); return EAST + (k < 2 ? -.12 : k === 2 ? mix(-.12, .34, smooth(.62, 1, u)) : .34 * (1 - smooth(.2, 1, u))); } /* カメラを南西へ：真後ろ・北寄りだと、塀に詰まって人が大写しになった。柱のそばを抜けるまでは回さない（柱がカメラの前を通った） */, land: true, speed: 7.2, out: [1, 0] }; }
    if (id === 'tobi') {   // 三段跳び：流れの右を蹴り、左で両足をそろえて踏み切り、前宙で上の段へ
      const D3 = 76.9 - e, n1 = 55.35, n2 = 56.35, g = .5, X = [e + (D3 - 2 * g) * .285, e + g + (D3 - 2 * g) * .60, 76.9], T = [X[0] - e, X[1] - X[0] - g, 76.9 - X[1] - g].map((d, i) => Math.max([.40, .44, .66][i], d / 7.6)), H = [.085, .10];
      const A = W(X[0], n1, SLOPE(X[0]) + .02), A2 = W(X[0] + g, mix(n1, n2, .1), SLOPE(X[0] + g) + .02), B = W(X[1], n2, SLOPE(X[1]) + .02), B2 = W(X[1] + g, n2 - .03, SLOPE(X[1] + g) + .02), C = W(76.9, 56.0, 6.92), S = segs([T[0], H[0], T[1], H[1], T[2]]), f = [arc(p, A, T[0], gravity), arc(A2, B, T[1], gravity), arc(B2, C, T[2], gravity)];
      const spin = u => TURN * (u < .10 ? .03 * (u / .10) : u < .78 ? .03 + .89 * ((u - .10) / .68) : .92 + .08 * smooth(.78, 1, u));
      return { id, ...S, ground: () => false, at: t => { const [k, u] = S.seg(t); return k === 0 ? f[0](u * T[0]) : k === 1 ? mix3(A, A2, u) : k === 2 ? f[1](u * T[1]) : k === 3 ? mix3(B, B2, u) : f[2](u * T[2]); }, spin: t => { const [k, u] = S.seg(t); return k === 4 ? spin(u) : 0; },
        roll: t => { const [k, u] = S.seg(t); return k === 0 ? -.10 * Math.sin(PI * u) : k === 1 ? .10 * u : k === 2 ? mix(.10, 0, u) + .08 * Math.sin(PI * u) : 0; }, yaw: t => { const [k, u] = S.seg(t); return EAST + (k === 0 ? -.14 * Math.sin(PI * u) : k === 2 ? .22 * Math.sin(PI * u) : 0); }, look: () => EAST, land: true, speed: 7.2, out: [1, .1] }; }
    if (id === 'touritsu') {   // 倒立抜け：右足で壁（E 82）を踏んで上がり、縁（高さ 9.2 m）に両手をつき、脚を前後に開いて倒立を通り、突き放して奥の院へ立つ
      const n1 = clamp(n, 57.4, 59.0), s = W(80.45, n1, 6.9), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.2), H = [82.30, 9.2], q0 = 80 * D, q1 = 192 * D, T = .40, F = .42;
      const ang = u => mix(q0, q1, .80 * u + .20 * smooth(0, 1, u)), arm = u => .98 + .15 * smooth(0, .35, u), over = u => { const a = ang(u), r = arm(u); return W(H[0] - Math.sin(a) * r, n1, H[1] - Math.cos(a) * r - HIP + .02); };
      const w = W(81.20, n1, 7.42), A = over(0), B = over(1), C = W(84.25, n1 + .05, 9.22), S = segs([run, .20, .15, T, F]), f1 = arc(s, w, .20, gravity), f2 = arc(B, C, F, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .20) : k === 2 ? [mix(w[0], A[0], u), mix(w[1], A[1], u), w[2]] : k === 3 ? over(u) : f2(u * F); },
        spin: t => { const [k, u] = S.seg(t); return k === 1 ? -.10 * smooth(.4, 1, u) : k === 2 ? mix(-.10, q0, u * u * (1.6 - .6 * u)) : k === 3 ? ang(u) : k === 4 ? mix(q1, TURN, .82 * u + .18 * smooth(0, 1, u)) : 0; }, yaw: () => EAST, look: () => EAST, land: true, speed: 5, out: [.25, -1] }; }
    return null;
  }
  const api = { MOVES, ORDER, PIVOT, POST, ARM, REST, TOP, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = !!root.SKY_TEMPLE_MAP && new URLSearchParams(q).get('taki') !== '0' && new URLSearchParams(q).get('ascent') !== '0' && !/no(gim|fling|taki|isles|south)/.test(q);
  // 絵：区切り k・その中の進み u → 姿勢の並び（human-dodge.js の TK_KEYS）の進み
  const CLIP = { hashira: ['takHashira', [0, 0, .24, .80, 1]], haneki: ['takHaneki', [0, 0, .16, .66, 1]], tobi: ['takTobi', [0, .26, .33, .60, .68, 1]], touritsu: ['takTouritsu', [0, 0, .16, .31, .68, 1]] };
  let sync = null, wet = null;   // sync：跳ね木の絵を人の絵と同じコマで動かす・wet：しぶき
  function look(a, base, k, u) {
    const t = Math.min(a.t, a.p.T - 1e-6); base.quick = 60;   // 細かいコマに焼いてあるので、なまさない
    if (a.id === 'hashira') { base.roll = a.p.lean(t); base.pitch = k === 1 ? .10 * u : k === 2 ? .10 + .10 * Math.sin(PI * u) : .10 * (1 - u); if (k === 3 && u > .7) base.floor = 0; }
    if (a.id === 'haneki') { sync?.(a.p.beam(t)); base.pitch = wrap(-a.p.back(t)); base.roll = a.p.tilt(t); if (k === 3 && u > .8) base.floor = a.p.at(t)[1] - .02; }
    if (a.id === 'tobi') { base.pitch = wrap(a.p.spin(t)); base.roll = a.p.roll(t); if (k === 1 || k === 3 || k === 4 && u > .86) base.floor = a.p.at(t)[1]; }
    if (a.id === 'touritsu') { base.pitch = wrap(a.p.spin(t)); if (k === 4 && u > .82) base.floor = 9.2; }
    return base;
  }
  // 触れた瞬間：水を蹴る
  function touch(a, k) {
    if (a.id === 'tobi' && (k === 1 || k === 3)) { const q = a.p.at(a.t); wet?.(q[0], q[1] + .05, q[2], k === 1 ? 22 : 38, k === 1 ? 2.2 : 3.1); }
  }
  root.SKY_TAKI = Object.freeze({ ...api, on, CLIP, look, touch, TOUCH: { hashira: { 2: 6 }, haneki: { 2: 7 }, tobi: { 1: 6, 3: 8 }, touritsu: { 2: 6, 3: 7 } }, ORBIT: { hashira: 0, haneki: .10, tobi: .46, touritsu: .52 }, NEAR: { hashira: .1, haneki: -.5, tobi: -.7, touritsu: 0 }, LOW: { touritsu: -.5 } });
  if (!on) return;
  // 跳ね木（はね釣瓶）：柱・柄・石の重り・握り。柱だけ当たりがある（temple-world.js の haneki-post）
  addEventListener('load', () => {
    const sky = root.__skyInternals, G = sky?.Geom; if (!G?.BufferGeometry) return;
    const lathe = (P, N, mat, axis = 'y') => { const pos = [], nor = [], idx = [], put = (r, y, c, s, A) => axis === 'y' ? A.push(r * c, y, r * s) : A.push(y, r * c, r * s); for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; for (let j = 0; j <= N; j++) { const w = j / N * PI * 2; put(P[i][0], P[i][1], Math.cos(w), Math.sin(w), pos); put(nr, ny, Math.cos(w), Math.sin(w), nor); } }
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; axis === 'y' ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new G.BufferGeometry(); g.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); g.setAttribute('normal', new G.Float32Attribute(new Float32Array(nor), 3)); g.setIndex(idx); const m = new G.Mesh(g, mat); m.name = 'temple-haneki'; sky.ue.add(m); return m; };
    const wood = new G.Standard({ color: 0x6f5a44, roughness: .9, metalness: 0 }), stone = new G.Standard({ color: 0x8f9296, roughness: 1, metalness: 0 }), grip = new G.Basic({ color: 0xf0a030 }), rope = new G.Standard({ color: 0xb9a888, roughness: 1, metalness: 0 });
    const P = W(PIVOT.e, PIVOT.n, 0), post = lathe([[.24, 0], [.17, .25], [.14, 3.2], [.20, 3.32], [.20, 3.50], [.02, 3.54]], 8, wood); post.position.set(...P);
    const beam = lathe([[.01, -TAIL - .12], [.13, -TAIL - .10], [.12, -.3], [.10, 1.2], [.065, ARM - .05], [.01, ARM]], 7, wood, 'x'), rock = lathe([[.02, -.40], [.26, -.34], [.40, -.08], [.36, .20], [.18, .36], [.02, .38]], 7, stone), tie = lathe([[.035, .30], [.035, TIE]], 5, rope), hold = lathe([[.01, -.30], [.045, -.29], [.045, .29], [.01, .30]], 6, grip, 'x'), cord = lathe([[.022, 0], [.022, .16]], 5, rope);
    beam.rotation.order = 'YZX'; let th = REST.th, ph = REST.ph, last = 0, hot = -9;
    const put = () => { beam.position.set(P[0], PIVOT.h, P[2]); beam.rotation.set(0, th, ph); const q = tip(th, ph), c = -(TAIL - .12) / ARM, w = [P[0] + (q[0] - P[0]) * c, PIVOT.h + (q[1] - PIVOT.h) * c, P[2] + (q[2] - P[2]) * c]; rock.position.set(w[0], Math.max(.38, w[1] - TIE), w[2]); tie.position.set(w[0], w[1] - TIE, w[2]); hold.position.set(q[0], q[1] - .14, q[2]); hold.rotation.y = th; cord.position.set(q[0], q[1] - .14, q[2]); };
    let up = false; sync = b => { if (!b) return; [th, ph] = b; hot = sky.z.t; put(); const hit = ph > TOP.ph - .01; if (hit && !up) { const c = sky.c; sky.ur?.(rock.position.x, .15, rock.position.z, 16, 'dust', 2.4, .5); sky.Tt?.land?.(10); c.shake = Math.max(c.shake || 0, .3); } if (hit || ph < 0) up = hit; }; /* 石が地面に落ちた瞬間：音・砂・揺れ */ const S = root.skyAscent; S.haneki = { get at() { return [th, ph]; } };
    // 使っていない間は、ゆっくり元へ戻る
    const tick = () => { requestAnimationFrame(tick); const t = sky.z.t, dt = clamp(t - last, 0, .05); last = t; if (!dt || S.active?.id === 'haneki' && S.active.k > 1) return; if (t < hot) hot = -9; const w = t - hot > .8 ? 1 - Math.exp(-dt * 1.6) : 0; if (Math.abs(th - REST.th) + Math.abs(ph - REST.ph) > 1e-3) { th = mix(th, REST.th, w); ph = mix(ph, REST.ph, w); put(); } }; put(); tick();
    // しぶき：小さな粒 60 個の 1 メッシュ（出ている間だけ描く）
    { const M = 60, v = new Float32Array(M * 24 * 3), n = new Float32Array(M * 24 * 3).fill(.577), g = new G.BufferGeometry(), at = new G.Float32Attribute(v, 3), O = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]], F = [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1], P2 = Array.from({ length: M }, () => ({ l: 0 })); g.setAttribute('position', at); g.setAttribute('normal', new G.Float32Attribute(n, 3)); const m = new G.Mesh(g, new G.Basic({ color: 0xa9c6de })); m.name = 'temple-taki-splash'; m.frustumCulled = false; m.visible = false; sky.ue.add(m); let next = 0, was = 0;
      wet = (x, y, z, k, s) => { for (let i = 0; i < k; i++) { const w = i / k * TURN + Math.random(), r = s * (.35 + Math.random() * .5), o = P2[next = (next + 1) % M]; Object.assign(o, { x, y, z, vx: Math.cos(w) * r - .8, vy: s * (.7 + Math.random() * .7), vz: Math.sin(w) * r, l: .55 + Math.random() * .2, r: .014 + Math.random() * .022 }); } };
      const run = () => { requestAnimationFrame(run); const t = sky.z.t, dt = clamp(t - was, 0, .05); was = t; let live = false; if (!dt) return; P2.forEach((o, i) => { if (o.l > 0) { o.l -= dt; o.vy -= 12 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; live = true; } else if (!o.z) return; const r = o.l > 0 ? o.r * Math.min(1, o.l * 6) : 0; for (let q = 0; q < 24; q++) { const c = O[F[q]], j = (i * 24 + q) * 3; v[j] = o.x + c[0] * r; v[j + 1] = o.y + c[1] * r * 2; v[j + 2] = o.z + c[2] * r; } if (o.l <= 0) o.z = 0; }); if (live || m.visible) at.needsUpdate = true; m.visible = live; }; run(); }
    // 始まりの矢印：講堂の裏に、東を向いた奥へ長い山形（temple-hall.js と同じ形）。輪が出ない 90 秒は消す
    const ap = [], an = []; for (const [e0, n0, w] of [[42.4, 59.7, 0], [45.4, 59.7, 0], [48.4, 59.7, 0], [51.4, 59.6, 0], [50.6, 56.6, .62]]) for (const s of [-1, 1]) { const Q = [[0, 0], [-.55, .62 * s], [-.98, .62 * s], [-.43, 0]].map(([x, y]) => W(e0 + x * Math.cos(w) - y * Math.sin(w), n0 + x * Math.sin(w) + y * Math.cos(w), .025)); for (const i of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { ap.push(...Q[i]); an.push(0, 1, 0); } }
    const ag = new G.BufferGeometry(); ag.setAttribute('position', new G.Float32Attribute(new Float32Array(ap), 3)); ag.setAttribute('normal', new G.Float32Attribute(new Float32Array(an), 3)); const arrow = new G.Mesh(ag, new G.Basic({ color: 0xf0a030 })); arrow.name = 'temple-taki-arrow'; arrow.material.side = 2; sky.ue.add(arrow); setInterval(() => { const v = !S.barred('hashira'); if (arrow.visible !== v) arrow.visible = v; }, 250);
  });
})(typeof window !== 'undefined' ? window : globalThis);
