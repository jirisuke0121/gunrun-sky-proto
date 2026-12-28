// 境内を横切る道（寺、2026-12-28、docs/TEMPLE_CROSS_2026-12-28.md）。同日から既定（本人「はい」）。?cross=0 で前。塔へ登る道（temple-ascent.js）の続きで、動かすのも同じ仕組み（ここは線と形だけ）。
//   五重塔の三層 →【手すりから綱へ】→【綱の上へ乗って滑る】→ 金堂の棟 →【軒から飛び込み、石幢に両手をついて脚を抜く】→ 西の島 →【鐘の縁につかまって振り抜ける。鐘が鳴る】→ 撞木の綱 → 池の門。
//   足場は足さない。回る技は入れない（登る道と同じく、今の通しに無い型だけ）。
(root => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const W = (e, n, h) => [e - 36, h, 32 - n], HIP = .92, REACH = 1.06, PI = Math.PI;
  const S0 = 0, WEST = -PI / 2;   // 体の向き（南・西）
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // 角を丸く走る：p → a（角）→ s を、角の手前 r から曲がり始める。d＝進んだ長さ
  const round = (p, a, s, r) => { const l1 = Math.hypot(a[0] - p[0], a[2] - p[2]) || 1e-3, l2 = Math.hypot(s[0] - a[0], s[2] - a[2]) || 1e-3, c = Math.min(r, l1 * .7, l2 * .7), P0 = mix3(p, a, 1 - c / l1), P2 = mix3(a, s, c / l2); return d => { if (d < l1 - c) return mix3(p, a, d / l1); if (d > l1 + c) return mix3(a, s, (d - l1) / l2); const u = (d - l1 + c) / (2 * c); return mix3(mix3(P0, a, u), mix3(a, P2, u), u); }; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const CABLE = { e0: 60.5, e1: 41.4, h0: 12.9, h1: 12.1, n: 32 }, cable = e => mix(CABLE.h0, CABLE.h1, (CABLE.e0 - e) / (CABLE.e0 - CABLE.e1));
  const PILLAR = { e: 23, n: 32, h: 4.6 }, BELL = { e: 12.5, n: 26.5, rim: 6.55, r: .7, top: 8.05 };
  const MOVES = Object.freeze({
    rail: { zone: [59.8, 62.6, 35.3, 37.3, 10.3, 10.9], dir: [0, 1] },
    grind: { zip: [49, 59.9] },      // 綱（五重塔 三層 → 金堂の棟）に掴まっている間
    kong: { zone: [32.7, 41, 31, 33, 9.0, 10], dir: [-1, 0] },
    kane: { zone: [16.7, 19.9, 24, 32.6, 4.2, 5.1], to: [13.4, 26.5] },   // to：この点へ向かっていれば出す
  });
  const ORDER = ['rail', 'grind', 'kong', 'kane', 'shumoku'];
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z], e = p[0] + 36, n = 32 - p[2];
    if (id === 'rail') {   // 手すりに片足を掛けて、綱の持ち手へ飛びつく
      const s = W(clamp(e, 60, 61), 35.85, 10.6), x = s[0] + 36, run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 6.5), r = W(mix(x, 60.3, .5), 35.08, 11.62), g = W(60.15, 32.35, 10.95);
      const S = segs([run, .24, .40]), f1 = arc(s, r, .24, gravity), f2 = arc(r, g, .40, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .24) : f2(u * .40); }, yaw: t => { const [k, u] = S.seg(t); return S0 - (k < 2 ? .15 * k * u : .15 + .9 * smooth(.2, 1, u)); }, look: t => S0 - (S.seg(t)[0] < 2 ? .3 : 1.2), out: [-3, .5, 1.5], zip: true }; }
    if (id === 'grind') {   // 脚を綱まで振り上げ、腕で押し上がって綱の上に立ち、滑る。端の柱を跳び越えて金堂の棟へ
      const v = 13.6, sw = .20, up = .30, st = .20, e0 = e, off = 43.7, e3 = e0 - v * (sw + up + st), ride = Math.max(.12, (e3 - off) / 10.5), hop = .78, S = segs([sw, up, st, ride, hop]), top = W(38.1, 32, 9.8), f = arc(W(off, 32, cable(off)), top, hop, gravity);
      const x = t => e0 - v * t;
      return { id, ...S, ground: () => false, at: t => { const [k, u] = S.seg(t); if (k === 4) return f(u * hop); const q = W(k === 3 ? mix(Math.max(off, e3), off, u) : Math.max(off, x(t)), 32, 0), c = cable(q[0] + 36); q[1] = k === 0 ? c - 1.95 + .18 * smooth(0, 1, u) : k === 1 ? c + mix(-1.77, -.22, smooth(0, 1, u)) : k === 2 ? c + mix(-.22, 0, u) + .34 * Math.sin(PI * u) : c; return q; },
        shift: t => { const [k, u] = S.seg(t); return { x: 0, y: 0, z: k === 0 ? .30 * smooth(.3, 1, u) : k === 1 ? .30 + .06 * Math.sin(PI * u) : k === 2 ? .30 * (1 - u) : 0 }; },   // 綱の脇を通って上へ（体が綱を突き抜けない）
        yaw: t => { const [k, u] = S.seg(t); return k < 2 ? WEST : k === 2 ? WEST + 1.25 * u : k === 3 ? WEST + 1.25 : WEST + 1.25 * (1 - smooth(0, .4, u)); }, look: () => WEST, land: true, speed: 7.5, out: [-1, 0] }; }
    if (id === 'kong') {   // 棟を走り、軒まで一歩で降りて踏み切り、石幢へ飛び込む。両手で突いて、脚を腕の間に抜く
      const s = W(Math.min(e, 33.05), clamp(n, 31.75, 32.25), 9.8), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 8), eave = W(29.95, 32, 7.0), off = W(29.4, 32, 7.0), A = W(24.3, 32, 4.5), B = W(21.95, 31.95, 4.9), top = W(18.75, 31.0, 4.62);
      const S = segs([run, .43, .08, .66, .24, .40]), f1 = arc(s, eave, .43, gravity), f2 = arc(off, A, .66, gravity), f3 = arc(B, top, .40, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); if (k === 0) return mix3(p, s, u); if (k === 1) return f1(u * .43); if (k === 2) return mix3(eave, off, u); if (k === 3) return f2(u * .66); if (k === 4) { const q = mix3(A, B, u); q[1] -= .30 * Math.sin(PI * u) * (1 - .4 * u); return q; } return f3(u * .40); },
        yaw: t => { const [k, u] = S.seg(t); return k < 5 ? WEST : WEST + .9 * smooth(.35, 1, u); }, look: t => { const [k, u] = S.seg(t); return k < 4 ? WEST : WEST + .7; }, land: true, speed: 7, out: [-.42, .91] }; }
    if (id === 'kane') {   // 鐘楼へ駆け込み、鐘の縁に飛びついて、体ごと鐘を揺らして振り抜ける。そのまま撞木の綱へ
      const via = n > 27.7 && e > 16.4 ? W(17.7, 27.5, 4.75) : null, s = W(15.0, 26.5, 4.6), d1 = via ? Math.hypot(via[0] - p[0], via[2] - p[2]) : 0, a1 = via || p, d2 = Math.hypot(s[0] - a1[0], s[2] - a1[2]), r1 = d1 / 7.2, r2 = Math.max(.03, d2 / 7.2);
      const ring = u => .16 * smooth(0, .9, u), hand = tilt => [BELL.e - 36 + BELL.r * Math.cos(tilt) - (BELL.top - BELL.rim) * Math.sin(tilt), BELL.top - (BELL.top - BELL.rim) * Math.cos(tilt) - BELL.r * Math.sin(tilt), 32 - BELL.n], hang = (a, tilt) => { const h = hand(tilt); return [h[0] - Math.sin(a) * REACH, h[1] - Math.cos(a) * REACH - HIP, h[2]]; };
      const a0 = -.62, a2 = 1.0, swing = u => mix(a0, a2, u * .82 + smooth(0, 1, u) * .18) /* 一番速い所を過ぎてすぐ離す */, S = segs([r1, r2, .26, .36, .24]), A = hang(a0, 0), B = hang(a2, ring(1)), out = W(10.9, 26.5, 5.05), f1 = arc(s, A, .26, gravity), f2 = arc(B, out, .24, gravity), F = 4.62;
      const turn = via ? round(p, a1, s, 1.1) : null; const raw = t => { const [k, u] = S.seg(t); return k < 2 && turn ? turn(k === 0 ? u * d1 : d1 + u * d2) : k === 0 ? mix3(p, a1, u) : k === 1 ? mix3(a1, s, u) : k === 2 ? f1(u * .26) : k === 3 ? hang(swing(u), ring(u)) : f2(u * .24); };
      return { id, ...S, ground: k => k < 2, at: t => { const q = raw(t); if (S.seg(t)[0] > 1) q[1] = Math.max(q[1], F); return q; }, shift: t => ({ x: 0, y: S.seg(t)[0] > 1 ? Math.min(0, raw(t)[1] - F) : 0, z: 0 }), ang: t => { const [k, u] = S.seg(t); return k === 3 ? swing(u) : 0; }, tilt: t => { const [k, u] = S.seg(t); return k === 3 ? ring(u) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? Math.atan2(a1[0] - p[0], a1[2] - p[2]) : WEST; }, look: () => WEST, out: [-6.5, 1.5, 0] }; }
    return null;
  }
  const api = { MOVES, ORDER, CABLE, PILLAR, BELL, cable, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = !!root.SKY_TEMPLE_MAP && new URLSearchParams(q).get('cross') !== '0' && new URLSearchParams(q).get('ascent') !== '0' && !/no(gim|isles|south)|smallhalls|shumokubar|nobell/.test(q);
  // 絵：区切り k・その中の進み u → 姿勢の並び（human-dodge.js の crs*）の進み
  const CLIP = { rail: ['crsRail', [0, .1, .45, 1]], grind: ['crsGrind', [0, .16, .44, .60, .84, 1]], kong: ['crsKong', [0, .08, .28, .32, .66, .82, 1]], kane: ['crsKane', [0, 0, .1, .3, .82, 1]] };
  let sync = null;   // 鐘の絵を、人の絵と同じコマで動かす
  function look(a, base, k, u, t) {
    base.quick = 60;   // 細かいコマに焼いてあるので、なまさない（human-dodge.js の TK_KEYS）
    if (a.id === 'kane' && k === 3) sync?.(a.p.tilt(t));
    if (a.id === 'rail') base.pitch = k === 1 ? .22 * u : mix(.22, -.1, u);
    if (a.id === 'grind') { base.pitch = k === 0 ? mix(-.1, -.75, smooth(0, 1, u)) : k === 1 ? mix(-.75, .42, smooth(0, 1, u)) : k === 2 ? .42 * (1 - u) : k === 4 ? .22 * Math.sin(PI * u) : 0; base.roll = k === 3 ? .07 * Math.sin(t * 11) : 0; if (k === 4 && u > .7) base.floor = 9.8; }
    if (a.id === 'kong') { base.pitch = k === 1 ? .22 * Math.sin(PI * u) : k === 2 ? .35 : k === 3 ? mix(.35, 1.22, smooth(.05, .6, u)) : k === 4 ? mix(1.22, .15, smooth(.1, 1, u)) : mix(-.15, .05, u); if (k === 1 && u > .7) base.floor = 7; if (k === 5 && u > .6) base.floor = 4.6; }
    if (a.id === 'kane') base.pitch = k === 2 ? .35 * u : k === 3 ? -a.p.ang(t) * .85 : k === 4 ? mix(-.95, -.2, u) : 0;
    return base;
  }
  root.SKY_CROSS = Object.freeze({ ...api, on, CLIP, look, TOUCH: { rail: { 1: 4, 2: 5 }, grind: { 0: 4, 3: 8, 4: 5 }, kong: { 2: 7, 4: 9 }, kane: { 3: 7 } }, ORBIT: { rail: -.2, grind: .55, kong: .5, kane: -.45 } });
  if (!on) return;
  // 鐘：前は 1.4 m 角の黒い箱だった。掴まると揺れるので、丸い梵鐘を 1 つだけ別に描く（吊り手の点で回す）。当たりは無い（前と同じ）。
  addEventListener('load', () => {
    const sky = root.__skyInternals, G = sky?.Geom; if (!G?.BufferGeometry) return;
    // 外の形（半径・吊り手からの高さ）→ 口 → 内側。帯（張り出し）は半径の段で作る
    const P = [[.02, .20], [.12, .18], [.13, .02], [.30, 0], [.46, -.05], [.53, -.16], [.55, -.32], [.585, -.34], [.585, -.40], [.56, -.42], [.575, -.86], [.61, -.88], [.615, -.98], [.59, -1.0], [.61, -1.16], [.70, -1.26], [.715, -1.42], [.66, -1.44], [.58, -1.26], [.50, -.5], [.02, -.3]], N = 20, pos = [], nor = [], idx = [];
    for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let j = 0; j <= N; j++) { const u = j / N * PI * 2; pos.push(P[i][0] * Math.cos(u), P[i][1], P[i][0] * Math.sin(u)); nor.push(nr * Math.cos(u), ny, nr * Math.sin(u)); } }
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = new G.BufferGeometry(); geo.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); geo.setAttribute('normal', new G.Float32Attribute(new Float32Array(nor), 3)); geo.setIndex(idx);
    const bell = new G.Mesh(geo, new G.Standard({ color: 0x3d4a40, roughness: .7, metalness: .1 })); bell.name = 'temple-bell'; bell.position.set(...W(BELL.e, BELL.n, BELL.top - .06)); sky.ue.add(bell);
    let v = 0, th = 0, last = 0; const S = root.skyAscent; sync = k => { th = k; bell.rotation.z = -th; };
    S.bell = { group: bell, get tilt() { return th; } };
    const tick = () => { requestAnimationFrame(tick); const t = sky.z.t, dt = clamp(t - last, 0, .05); last = t; const a = S.active, k = a?.id === 'kane' ? a.p.tilt(Math.min(a.t, a.p.T - 1e-6)) : 0; if (k) { v = (k - th) / Math.max(dt, .001) * .6 || v; th = k; } else if (dt) { v += (-22 * th - .7 * v) * dt; th += v * dt; } bell.rotation.z = -th; };
    tick();
    // 三層の床の矢印：東の滑り板へ行く人にも、南西の手すりから綱へ出られることを見せる。橙（目印の色）の山形 3 つ。輪が出ない 90 秒は消す。当たりは無い
    const ap = [], up3 = [0, 1, 0], an = []; for (const n0 of [36.75, 36.3, 35.85]) for (const s of [-1, 1]) { const Q = [[0, 0], [.42 * s, .30], [.42 * s, .46], [0, .16]].map(([e, n]) => W(60.45 + e, n0 + n - .16, 10.625)), T3 = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const i of T3) { ap.push(...Q[i]); an.push(...up3); } }
    const ag = new G.BufferGeometry(); ag.setAttribute('position', new G.Float32Attribute(new Float32Array(ap), 3)); ag.setAttribute('normal', new G.Float32Attribute(new Float32Array(an), 3));
    const arrow = new G.Mesh(ag, new G.Basic({ color: 0xf0a030 })); arrow.name = 'temple-cross-arrow'; arrow.material.side = 2; sky.ue.add(arrow); setInterval(() => { const v = !S.barred('rail'); if (arrow.visible !== v) arrow.visible = v; }, 250);
  });
})(typeof window !== 'undefined' ? window : globalThis);
