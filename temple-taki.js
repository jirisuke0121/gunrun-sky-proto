// 滝をさかのぼる道（寺、2026-12-28、docs/TEMPLE_TAKI_2026-12-28.md）。**試作。?taki=1 のときだけ**。動かすのは塔へ登る道（temple-ascent.js）と同じ仕組み（ここは線と形だけ）。
//   講堂の裏 → 小川 →【滝見の鳥居の柱につかまって 1 周回る】→ 向こう岸 →【跳ね木：石の重りが落ちて、回りながら滝口へ持ち上がる】→【滝を三段跳びでさかのぼる】→【奥の院の縁に両手をつき、脚を大きく回して上がる】→ 奥の院。
//   実際の足あと（16 回）で一番多かった「講堂の裏を地面のまま東へ走る」流れの先に置いた。立てる足場は足さない（跳ね木の柱 1 本だけ、temple-world.js）。
(root => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const W = (e, n, h) => [e - 36, h, 32 - n], HIP = .92, PI = Math.PI, D = PI / 180, EAST = PI / 2;   // 向き：東 = 90°・北 = 180°（東から北へ増える角度 a なら、向き = 90° + a）
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const POST = { e: 55.6, n: 58.15 }, PIVOT = { e: 60.6, n: 57.0, h: 3.6 }, ARM = 3.1, TAIL = 1.7, REST = { th: 118 * D, ph: -20 * D }, TOP = { th: 40 * D, ph: 54 * D }, SLOPE = e => 4 + clamp((e - 64) / 12) * 2.9;
  const MOVES = Object.freeze({
    hashira: { zones: [[43, 53.2, 58.35, 61.2, -.2, 1.2], [48.5, 53.2, 54, 58.4, -.2, 1.2]], to: [56.2, 58.9] },
    haneki: { zones: [[56.9, 59.2, 57.9, 61.2, -.2, 1.2]], to: [60.6, 60.6] },
    tobi: { zones: [[63.9, 70, 54.9, 57.1, 3.8, 5.7]], dir: [1, 0], chain: true },
    senkai: { zones: [[75.8, 81.6, 54.4, 60.4, 6.6, 7.2]], dir: [1, 0], chain: true },
  });
  const ORDER = ['hashira', 'haneki', 'tobi', 'senkai'];
  const tip = (th, ph) => W(PIVOT.e + ARM * Math.cos(ph) * Math.cos(th), PIVOT.n + ARM * Math.cos(ph) * Math.sin(th), PIVOT.h + ARM * Math.sin(ph));
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z], e = p[0] + 36, n = 32 - p[2];
    if (id === 'hashira') {   // 岸を蹴って、鳥居の北の柱を両手でつかむ。体を外へ倒したまま時計回りに 1 周して、東の岸へ離れる
      const s = W(clamp(e, 52.3, 52.9), clamp(mix(n, 59.4, .8), 59.0, 59.8), 0), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.3), a0 = 132 * D, a1 = (98 - 360) * D, R = 1.02;
      const body = (a, b, hh) => [POST.e - 36 + Math.cos(a) * (.16 + Math.sin(b) * R), hh - Math.cos(b) * R - HIP, 32 - POST.n - Math.sin(a) * (.16 + Math.sin(b) * R)], lean = u => mix(.55, 1.18, smooth(0, .35, u)) - .55 * smooth(.72, 1, u), high = u => 2.35 + .35 * Math.sin(PI * u), th = u => mix(a0, a1, u * .8 + .2 * smooth(0, 1, u));
      const A = body(a0, lean(0), high(0)), B = body(a1, lean(1), high(1)), C = W(58.0, 59.75, 0), S = segs([run, .34, .84, .34]), f1 = arc(s, A, .34, gravity), f2 = arc(B, C, .34, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .34) : k === 2 ? body(th(u), lean(u), high(u)) : f2(u * .34); },
        lean: t => { const [k, u] = S.seg(t); return k === 1 ? .55 * smooth(.3, 1, u) : k === 2 ? lean(u) : k === 3 ? .63 * (1 - smooth(0, .6, u)) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? Math.atan2(s[0] - p[0], s[2] - p[2]) : k === 1 ? mix(EAST, a0, smooth(.4, 1, u)) : k === 2 ? th(u) : mix(a1, EAST - 2 * PI, u); }, look: () => EAST, land: true, speed: 7, out: [1, -.12] }; }
    if (id === 'haneki') {   // 1 歩けって、跳ね木の先の握りにぶら下がる。石が落ちて、柄が起きながら右へ回り、滝口の上で離れる
      const s = W(clamp(e + .4, 57.9, 58.5), clamp(n, 59.2, 59.7), 0), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7), T = .92, R = 1.04, ease = u => u + .30 * u * u * (1 - u) - .12 * Math.sin(PI * u) * (1 - u);
      const th = u => mix(REST.th, TOP.th, ease(u)), ph = u => mix(REST.ph, TOP.ph, smooth(-.12, 1.1, u) * 1.0), swing = u => mix(-.30, .72, smooth(.05, 1, u)), out = u => .26 * Math.sin(PI * clamp(u * 1.1)), hand = u => { const q = tip(th(u), ph(u)); q[1] -= .14; return q; };
      const body = u => { const q = hand(u), a = th(u), f = [Math.sin(a), Math.cos(a)], r = [Math.cos(a), -Math.sin(a)], A = swing(u), B = out(u); return [q[0] + f[0] * Math.sin(A) * R + r[0] * Math.sin(B) * R, q[1] - Math.cos(A) * Math.cos(B) * R - HIP, q[2] + f[1] * Math.sin(A) * R + r[1] * Math.sin(B) * R]; };
      const A = body(0), B = body(1), C = W(65.1, 56.1, SLOPE(65.1) + .02), S = segs([run, .24, T, .46]), f1 = arc(s, A, .24, gravity), f2 = arc(B, C, .46, gravity), yaw = Math.atan2(C[0] - B[0], C[2] - B[2]);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .24) : k === 2 ? body(u) : f2(u * .46); }, beam: t => { const [k, u] = S.seg(t); return k < 2 ? null : k === 2 ? [th(u), ph(u)] : null; },
        ang: t => { const [k, u] = S.seg(t); return k === 2 ? swing(u) : k === 3 ? .72 * (1 - smooth(0, .7, u)) : 0; }, tilt: t => { const [k, u] = S.seg(t); return k === 2 ? out(u) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? Math.atan2(s[0] - p[0], s[2] - p[2]) : k === 1 ? mix(EAST, REST.th, u) : k === 2 ? th(u) : mix(mix(TOP.th, yaw, smooth(0, .5, u)), EAST, smooth(.5, 1, u)); }, look: t => { const [k, u] = S.seg(t); return EAST + .62 * (k < 2 ? 1 : k === 2 ? 1 - .5 * u : .5 * (1 - u)); } /* カメラを南西へ：真後ろ・北寄りだと、塀に詰まって人が大写しになった */, land: true, speed: 7, out: [1, 0] }; }
    if (id === 'tobi') {   // ホップ・ステップ・ジャンプ。流れを蹴って、上の段まで
      const n1 = mix(n, 55.95, .6), X = [mix(e, 76.7, .27), mix(e, 76.7, .60), 76.7], T = [.40, .48, .60].map((v, i) => Math.max(.2, (X[i] - (i ? X[i - 1] : e)) / 7.45)), A = W(X[0], n1, SLOPE(X[0]) + .02), B = W(X[1], 55.95, SLOPE(X[1]) + .02), C = W(X[2], 56.0, 6.92), S = segs([T[0], .05, T[1], .05, T[2]]), f = [arc(p, A, T[0], gravity), arc(A, B, T[1], gravity), arc(B, C, T[2], gravity)];
      return { id, ...S, ground: () => false, at: t => { const [k, u] = S.seg(t); return k === 0 ? f[0](u * T[0]) : k === 1 ? A : k === 2 ? f[1](u * T[1]) : k === 3 ? B : f[2](u * T[2]); }, yaw: () => EAST, look: () => EAST, land: true, speed: 7, out: [1, 0] }; }
    if (id === 'senkai') {   // 奥の院の縁（E 82・高さ 9.2 m）に両手をつき、そろえた脚を南から大きく回して、北を向いて立つ
      const n1 = clamp(n, 57.6, 59.2), s = W(80.75, n1, 6.9), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.2), H = W(82.34, n1 + .15, 9.2), a0 = 184 * D, a1 = 292 * D, r = u => .50 + .16 * Math.sin(PI * u), at = u => { const a = mix(a0, a1, smooth(-.15, 1.1, u)); return [H[0] + Math.cos(a) * r(u), H[1] + .60 + .14 * Math.sin(PI * u) - HIP, H[2] - Math.sin(a) * r(u)]; };
      const face = u => mix(a0, a1, smooth(-.15, 1.1, u)) - PI + EAST, C = W(82.72, n1 - .75, 9.22), S = segs([run, .34, .50, .24]), f1 = arc(s, at(0), .34, gravity), B = at(1);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, s, u); if (k === 1) return f1(u * .34); if (k === 2) return at(u); const q = mix3(B, C, u); q[1] += .20 * Math.sin(PI * u); return q; },
        flat: t => { const [k, u] = S.seg(t); return k === 1 ? smooth(.45, 1, u) : k === 2 ? 1 : k === 3 ? 1 - smooth(0, .7, u) : 0; }, yaw: t => { const [k, u] = S.seg(t); return k < 2 ? EAST : k === 2 ? face(u) : mix(face(1), PI, u); }, look: t => { const [k] = S.seg(t); return k < 2 ? EAST : PI - .35; }, land: true, speed: 5, out: [.12, -1] }; }
    return null;
  }
  const api = { MOVES, ORDER, PIVOT, POST, ARM, REST, TOP, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = !!root.SKY_TEMPLE_MAP && new URLSearchParams(q).get('taki') === '1' && new URLSearchParams(q).get('ascent') !== '0' && !/no(gim|fling|taki|isles|south)/.test(q);
  // 絵：区切り k・その中の進み u → 姿勢の並び（human-dodge.js の tak*）の進み
  const CLIP = { hashira: ['takHashira', [0, 0, .24, .80, 1]], haneki: ['takHaneki', [0, 0, .16, .72, 1]], tobi: ['takTobi', [0, .30, .36, .64, .70, 1]], senkai: ['takSenkai', [0, 0, .34, .78, 1]] };
  let sync = null;   // 跳ね木の絵を、人の絵と同じコマで動かす
  function look(a, base, k, u) {
    const t = Math.min(a.t, a.p.T - 1e-6);
    if (a.id === 'hashira') { base.roll = a.p.lean(t); base.pitch = k === 1 ? .10 : k === 2 ? .12 : .10 * (1 - u); if (k === 3 && u > .7) base.floor = 0; }
    if (a.id === 'haneki') { sync?.(a.p.beam(t)); base.pitch = -a.p.ang(t) * .92; base.roll = a.p.tilt(t); if (k === 3 && u > .7) base.floor = 4.2; }
    if (a.id === 'tobi') { base.mirror = k < 2 ? 1 : k < 4 ? -1 : 1; base.pitch = k === 4 ? .10 - .20 * Math.sin(PI * u) : .08; if (k === 1 || k === 3 || k === 4 && u > .8) base.floor = a.p.at(t)[1]; }
    if (a.id === 'senkai') { const f = a.p.flat(t); base.pitch = 1.22 * f; base.roll = k === 2 ? -.34 * Math.sin(PI * u) : 0; if (k === 3 && u > .6) base.floor = 9.2; }
    return base;
  }
  root.SKY_TAKI = Object.freeze({ ...api, on, CLIP, look, TOUCH: { hashira: { 2: 6 }, haneki: { 2: 8 }, tobi: { 1: 6, 3: 6 }, senkai: { 2: 6 } }, WET: { tobi: [1, 3] }, ORBIT: { hashira: -.30, haneki: .12, tobi: .42, senkai: .1 }, NEAR: { hashira: -.5, haneki: .3, tobi: -.3, senkai: -.4 }, LOW: {} });
  if (!on) return;
  // 跳ね木（はね釣瓶）：柱・柄・石の重り・握り。柱だけ当たりがある（temple-world.js の haneki-post）
  addEventListener('load', () => {
    const sky = root.__skyInternals, G = sky?.Geom; if (!G?.BufferGeometry) return;
    const lathe = (P, N, mat, axis = 'y') => { const pos = [], nor = [], idx = [], put = (r, y, c, s, A) => axis === 'y' ? A.push(r * c, y, r * s) : A.push(y, r * c, r * s); for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; for (let j = 0; j <= N; j++) { const w = j / N * PI * 2; put(P[i][0], P[i][1], Math.cos(w), Math.sin(w), pos); put(nr, ny, Math.cos(w), Math.sin(w), nor); } }
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; axis === 'y' ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new G.BufferGeometry(); g.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); g.setAttribute('normal', new G.Float32Attribute(new Float32Array(nor), 3)); g.setIndex(idx); const m = new G.Mesh(g, mat); m.name = 'temple-haneki'; sky.ue.add(m); return m; };
    const wood = new G.Standard({ color: 0x6f5a44, roughness: .9, metalness: 0 }), stone = new G.Standard({ color: 0x8f9296, roughness: 1, metalness: 0 }), grip = new G.Basic({ color: 0xf0a030 }), rope = new G.Standard({ color: 0xb9a888, roughness: 1, metalness: 0 });
    const P = W(PIVOT.e, PIVOT.n, 0), post = lathe([[.24, 0], [.17, .25], [.14, 3.2], [.20, 3.32], [.20, 3.50], [.02, 3.54]], 8, wood); post.position.set(...P);
    const beam = lathe([[.01, -TAIL - .12], [.13, -TAIL - .10], [.12, -.3], [.10, 1.2], [.065, ARM - .05], [.01, ARM]], 7, wood, 'x'), rock = lathe([[.02, -.40], [.26, -.34], [.40, -.08], [.36, .20], [.18, .36], [.02, .38]], 7, stone), tie = lathe([[.05, .30], [.05, .74]], 5, rope), hold = lathe([[.01, -.20], [.045, -.19], [.045, .19], [.01, .20]], 6, grip, 'x'), cord = lathe([[.022, 0], [.022, .16]], 5, rope);
    beam.rotation.order = 'YZX'; let th = REST.th, ph = REST.ph, last = 0, hot = -9;
    const put = () => { beam.position.set(P[0], PIVOT.h, P[2]); beam.rotation.set(0, th, ph); const q = tip(th, ph), c = -(TAIL - .12) / ARM, w = [P[0] + (q[0] - P[0]) * c, PIVOT.h + (q[1] - PIVOT.h) * c, P[2] + (q[2] - P[2]) * c]; rock.position.set(w[0], w[1] - .72, w[2]); tie.position.set(w[0], w[1] - .74, w[2]); hold.position.set(q[0], q[1] - .14, q[2]); hold.rotation.y = th; cord.position.set(q[0], q[1] - .14, q[2]); };
    sync = b => { if (b) { [th, ph] = b; hot = sky.z.t; put(); } }; const S = root.skyAscent; S.haneki = { get at() { return [th, ph]; } };
    // 使っていない間は、ゆっくり元へ戻る
    const tick = () => { requestAnimationFrame(tick); const t = sky.z.t, dt = clamp(t - last, 0, .05); last = t; if (!dt || S.active?.id === 'haneki' && S.active.k === 2) return; if (t < hot) hot = -9; const w = t - hot > .8 ? 1 - Math.exp(-dt * 1.6) : 0; if (Math.abs(th - REST.th) + Math.abs(ph - REST.ph) > 1e-3) { th = mix(th, REST.th, w); ph = mix(ph, REST.ph, w); put(); } }; put(); tick();
    // 始まりの矢印：講堂の裏に、東を向いた奥へ長い山形（temple-hall.js と同じ形）。輪が出ない 90 秒は消す
    const ap = [], an = []; for (const [e0, n0, w] of [[42.4, 59.7, 0], [45.4, 59.7, 0], [48.4, 59.7, 0], [51.4, 59.6, 0], [50.6, 56.6, .62]]) for (const s of [-1, 1]) { const Q = [[0, 0], [-.55, .62 * s], [-.98, .62 * s], [-.43, 0]].map(([x, y]) => W(e0 + x * Math.cos(w) - y * Math.sin(w), n0 + x * Math.sin(w) + y * Math.cos(w), .025)); for (const i of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { ap.push(...Q[i]); an.push(0, 1, 0); } }
    const ag = new G.BufferGeometry(); ag.setAttribute('position', new G.Float32Attribute(new Float32Array(ap), 3)); ag.setAttribute('normal', new G.Float32Attribute(new Float32Array(an), 3)); const arrow = new G.Mesh(ag, new G.Basic({ color: 0xf0a030 })); arrow.name = 'temple-taki-arrow'; arrow.material.side = 2; sky.ue.add(arrow); setInterval(() => { const v = !S.barred('hashira'); if (arrow.visible !== v) arrow.visible = v; }, 250);
  });
})(typeof window !== 'undefined' ? window : globalThis);
