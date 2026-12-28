// 堂の中を抜ける道（寺、2026-12-28、docs/TEMPLE_HALL_2026-12-28.md）。同日から既定（本人「公開」）。?hall=0 で前。塔へ登る道（temple-ascent.js）の続きで、動かすのも同じ仕組み（ここは線と形だけ）。
//   中庭 → 金堂の正面の口 →【吊り灯籠につかまって、須弥壇の端を越える】→ 北の口 →【石段を跳び降り、講堂の口へ片膝で滑り込む】→【来迎壁を 2 歩駆け上がり、身を翻して梁の鉄棒へ】→ 前からの抜け穴 → 北の長屋。
//   足場は足さない。今の通し・①・②に無い型だけ。
(root => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const W = (e, n, h) => [e - 36, h, 32 - n], HIP = .92, REACH = 1.06, PI = Math.PI, NORTH = PI, WEST = 1.5 * PI;
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // 角を丸く走る：p → a（角）→ s を、角の手前 r から曲がり始める。d＝進んだ長さ
  const round = (p, a, s, r) => { const l1 = Math.hypot(a[0] - p[0], a[2] - p[2]) || 1e-3, l2 = Math.hypot(s[0] - a[0], s[2] - a[2]) || 1e-3, c = Math.min(r, l1 * .7, l2 * .7), P0 = mix3(p, a, 1 - c / l1), P2 = mix3(a, s, c / l2); return d => { if (d < l1 - c) return mix3(p, a, d / l1); if (d > l1 + c) return mix3(a, s, (d - l1) / l2); const u = (d - l1 + c) / (2 * c); return mix3(mix3(P0, a, u), mix3(a, P2, u), u); }; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const face = (a, b) => { let y = Math.atan2(b[0] - a[0], b[2] - a[2]); if (y < 0) y += 2 * PI; return y; };   // 北（π）のまわりで続く角度
  const LAMP = { e: 33.2, n: 30.2, top: 6.88, hold: 3.78 }, LEN = LAMP.top - LAMP.hold, BEAM = { e: 37.9, n: 54.05, h: 6.15 };
  const MOVES = Object.freeze({
    tourou: { zone: [34.2, 37.8, 23.6, 28.9, .9, 1.5], dir: [0, -1] },
    hiza: { zone: [31.4, 34.6, 34.3, 39.6, .9, 1.5], dir: [0, -1] },
    kake: { zone: [30.5, 45, 46.5, 54.2, -.2, .4], to: [38.2, 55.6] },
  });
  const ARROWS = [18.0, 19.6, 21.2, 23.3], STEP = n => clamp((n - 21.6) / 2 + .16, 0, 1.2);   // 矢印の先の北緯・床の高さ（石段は段の角を結ぶ面）
  const ORDER = ['tourou', 'hiza', 'kake', 'hari'];
  const lampHand = a => W(LAMP.e, LAMP.n + LEN * Math.sin(a), LAMP.top - LEN * Math.cos(a));   // 灯籠の下の輪。a＝北へ振れた角度
  function plan(id, from, gravity = 20) {
    const p = [from.x, from.y, from.z], e = p[0] + 36, n = 32 - p[2];
    if (id === 'tourou') {   // 口を入って左へ踏み切り、吊り灯籠の下の輪につかまる。灯籠ごと北へ振れて、須弥壇の西の端を越える
      const via = n < 27.6 ? W(clamp(e, 35.0, 36.2), 27.7, 1.2) : null, s = W(33.75, 28.5, 1.2), a1 = via || p, r1 = via ? Math.hypot(via[0] - p[0], via[2] - p[2]) / 7.2 : 0, r2 = Math.max(.03, Math.hypot(s[0] - a1[0], s[2] - a1[2]) / 7.2);
      const a0 = -.24, a2 = .80, sw = u => mix(a0, a2, u * .45 + .55 * smooth(0, 1, u)), body = (a, b) => { const h = lampHand(a); return [h[0], h[1] - Math.cos(b) * REACH - HIP, h[2] - Math.sin(b) * REACH]; };   // b＝手から下の体の角度
      const lag = u => mix(-.32, .78, smooth(.05, 1, u)), A = body(a0, lag(0)), B = body(a2, lag(1)), top = W(32.95, 35.1, 1.2), S = segs([r1, r2, .30, .62, .46]), f1 = arc(s, A, .30, gravity), f2 = arc(B, top, .46, gravity);
      const turn = via ? round(p, a1, s, .9) : null;
      return { id, ...S, ground: k => k < 2, at: t => { const [k, u] = S.seg(t); return k < 2 && turn ? turn(k === 0 ? u * r1 * 7.2 : (r1 + u * r2) * 7.2) : k === 0 ? mix3(p, a1, u) : k === 1 ? mix3(a1, s, u) : k === 2 ? f1(u * .30) : k === 3 ? body(sw(u), lag(u)) : f2(u * .46); },
        swing: t => { const [k, u] = S.seg(t); return k < 3 ? 0 : k === 3 ? sw(u) - (1 - u) * (1 - u) * 0 : null; }, ang: t => { const [k, u] = S.seg(t); return k === 3 ? lag(u) : 0; },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? face(p, a1) : k === 1 ? face(a1, s) : k === 2 ? mix(face(a1, s), NORTH, u) : NORTH; }, look: t => { const [k, u] = S.seg(t); return k === 0 ? NORTH + .5 : k < 3 ? NORTH + 1.25 : k === 3 ? NORTH + .5 * (1 - smooth(0, .35, u)) : NORTH; }, land: true, speed: 7, out: [.05, -1] }; }   // カメラ：真後ろは堂の南の壁なので、口の側（南東）から見る
    if (id === 'hiza') {   // 基壇から石段を跳び越え、片膝から降りて、講堂の口へ弧を描いて滑り込む
      const s = W(33.3, 38.9, 1.2), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.4), A = W(34.2, 43.35, .02), C = W(35.15, 45.2, .02), B = W(36.9, 51.4, .02), T2 = 1.02, S = segs([run, .56, T2, .16]), f1 = arc(s, A, .56, gravity);
      const bez = u => { const v = 1 - u; return [v * v * A[0] + 2 * u * v * C[0] + u * u * B[0], .02, v * v * A[2] + 2 * u * v * C[2] + u * u * B[2]]; }, len = [0], go = u => { const w = (u + .22 * u * (1 - u)) * len[24]; let i = 1; while (i < 24 && len[i] < w) i++; return (i - 1 + (w - len[i - 1]) / (len[i] - len[i - 1])) / 24; } /* 弧の上を、少しずつ遅く */, end = W(37.25, 52.3, .0); for (let i = 1; i <= 24; i++) { const a = bez((i - 1) / 24), b = bez(i / 24); len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .56) : k === 2 ? bez(go(u)) : mix3(B, end, u); },
        yaw: t => { const [k, u] = S.seg(t); if (k === 0) return face(p, s); if (k === 1) return face(s, A); const g = Math.min(.98, go(u)); return k === 2 ? face(bez(g), bez(g + .02)) : face(B, end); }, look: () => NORTH - .12, land: true, speed: 7, out: [.36, -.93] }; }
    if (id === 'kake') {   // 須弥壇を踏んで来迎壁を 2 歩駆け上がり、壁を蹴って西へ身を翻し、梁の鉄棒につかまる
      const s = W(38.0, 53.75, 0), run = Math.max(.03, Math.hypot(s[0] - p[0], s[2] - p[2]) / 7.2), d = W(38.35, 54.85, 1.0), w1 = W(38.5, 55.42, 1.95), w2 = W(38.52, 55.44, 2.95), g = W(38.78, 54.05, 4.22), S = segs([run, .20, .17, .20, .07, .40]);
      const f1 = arc(s, d, .20, gravity), f2 = arc(w2, g, .40, gravity);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, s, u) : k === 1 ? f1(u * .20) : k === 2 ? mix3(d, w1, u) : k === 3 ? mix3(w1, w2, smooth(-.4, 1.1, u)) : k === 4 ? w2 : f2(u * .40); },
        yaw: t => { const [k, u] = S.seg(t); return k === 0 ? face(p, s) : k < 5 ? NORTH : mix(NORTH, WEST, smooth(0, .75, u)); }, look: t => { const [k] = S.seg(t); return k < 2 ? NORTH : WEST - .15; }, out: [-5.6, .4, 0] }; }
    return null;
  }
  const api = { MOVES, ORDER, LAMP, BEAM, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = !!root.SKY_TEMPLE_MAP && new URLSearchParams(q).get('hall') !== '0' && new URLSearchParams(q).get('ascent') !== '0' && !/no(gim|isles|south|inside)|in8|look10|kodo(Room|Vent)=0/.test(q);
  // 絵：区切り k・その中の進み u → 姿勢の並び（human-dodge.js の hall*）の進み
  const CLIP = { tourou: ['hallTourou', [0, 0, 0, .28, .74, 1]], hiza: ['hallHiza', [0, 0, .32, .9, 1]], kake: ['hallKake', [0, 0, .14, .36, .54, .62, 1]] };
  let sync = null;   // 灯籠の絵を、人の絵と同じコマで動かす
  function look(a, base, k, u) {
    base.quick = 60;   // 細かいコマに焼いてあるので、なまさない（human-dodge.js の TK_KEYS）
    if (a.id === 'tourou') { if (k === 3) sync?.(a.p.swing(Math.min(a.t, a.p.T - 1e-6))); base.pitch = k === 2 ? .30 * u : k === 3 ? -a.p.ang(a.t) * 1.12 : k === 4 ? mix(-.87, .05, smooth(0, .8, u)) : 0; if (k === 4 && u > .6) base.floor = 1.2; }
    if (a.id === 'hiza') { base.pitch = k === 1 ? mix(.12, 0, u) : 0; base.roll = k === 2 ? -.16 * Math.sin(PI * clamp(u * 1.5)) : 0; const s = k === 1 ? smooth(.45, 1, u) : k === 2 ? 1 : k === 3 ? 1 - u : 0; base.hip -= .60 * s; if (k > 1 || k === 1 && u > .7) base.floor = 0; }
    if (a.id === 'kake') { base.pitch = k === 1 ? .1 : k < 5 ? -.10 : .22 * Math.sin(PI * u); base.roll = k === 5 ? .35 * Math.sin(PI * clamp(u * 1.4)) : 0; }
    return base;
  }
  root.SKY_HALL = Object.freeze({ ...api, on, CLIP, look, TOUCH: { tourou: { 3: 6 }, hiza: { 2: 5 }, kake: { 1: 4, 2: 6, 3: 6, 5: 8 } }, ORBIT: { tourou: 0, hiza: -.3 /* 東へ回すと戸口の西の石の壁に詰まり、人が消えた */, kake: -1.2 /* 浅いと、PC で天井の穴の縁に詰まり、人が消えた */ }, NEAR: { tourou: -.4, hiza: -.6, kake: -.5 }, LOW: { hiza: -.7 } });
  if (!on) return;
  // 吊り灯籠：つかまると揺れるので、西の 1 つだけ別に描く（鎖・笠・火袋・下の輪。当たりは無い。下の輪は床から 2.5 m 上）
  addEventListener('load', () => {
    const sky = root.__skyInternals, G = sky?.Geom; if (!G?.BufferGeometry) return;
    const mesh = (P, N, mat) => { const pos = [], nor = [], idx = []; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let j = 0; j <= N; j++) { const u = j / N * PI * 2; pos.push(P[i][0] * Math.cos(u), P[i][1], P[i][0] * Math.sin(u)); nor.push(nr * Math.cos(u), ny, nr * Math.sin(u)); } }
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new G.BufferGeometry(); g.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); g.setAttribute('normal', new G.Float32Attribute(new Float32Array(nor), 3)); g.setIndex(idx); return new G.Mesh(g, mat); };
    const y = LAMP.hold - LAMP.top, iron = new G.Standard({ color: 0x3a3326, roughness: .7, metalness: .1 }), glow = new G.Basic({ color: 0xffdf9a });
    const frame = mesh([[.012, 0], [.012, y + .98], [.05, y + .97], [.08, y + .90], [.34, y + .74], [.36, y + .70], [.20, y + .69], [.20, y + .67], [.01, y + .67]], 8, iron), base = mesh([[.01, y + .24], [.21, y + .24], [.23, y + .20], [.20, y + .15], [.05, y + .12], [.035, y + .06], [.10, y + .03], [.10, y - .02], [.02, y - .03]], 8, iron), fire = mesh([[.165, y + .67], [.18, y + .46], [.165, y + .24]], 8, glow);
    for (const m of [frame, base, fire]) { m.name = 'temple-hall-lamp'; m.position.set(...W(LAMP.e, LAMP.n, LAMP.top)); sky.ue.add(m); }
    // 始まりの矢印：金堂の正面の石段の前（中門をくぐって来る人）と、石段の面（中門の屋根から降りる人）に、北を向いた、奥へ長い（低い目線では奥行きが縮んで、短いと線に見える）橙（目印の色）の山形。輪が出ない 90 秒は消す。当たりは無い
    const ap = [], an = []; for (const n0 of ARROWS) for (const s of [-1, 1]) { const Q = [[0, 0], [.62 * s, -.55], [.62 * s, -.98], [0, -.43]].map(([e, n]) => W(36 + e, n0 + n, STEP(n0 + n) + .025)); for (const i of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { ap.push(...Q[i]); an.push(0, 1, 0); } }
    const ag = new G.BufferGeometry(); ag.setAttribute('position', new G.Float32Attribute(new Float32Array(ap), 3)); ag.setAttribute('normal', new G.Float32Attribute(new Float32Array(an), 3));
    const arrow = new G.Mesh(ag, new G.Basic({ color: 0xf0a030 })); arrow.name = 'temple-hall-arrow'; arrow.material.side = 2; sky.ue.add(arrow); setInterval(() => { const v = !root.skyAscent.barred('tourou'); if (arrow.visible !== v) arrow.visible = v; }, 250);
    let th = 0, v = 0, last = 0; const S = root.skyAscent, put = () => { for (const m of [frame, base, fire]) m.rotation.x = th; }; sync = k => { th = k; put(); }; S.lamp = { get swing() { return th; } };
    const tick = () => { requestAnimationFrame(tick); const t = sky.z.t, dt = clamp(t - last, 0, .05); last = t; if (!dt) return; const a = S.active, k = a?.id === 'tourou' ? a.p.swing(Math.min(a.t, a.p.T - 1e-6)) : null; if (k !== null && a.k === 3) { v = (k - th) / dt; th = k; } else { v += (-20 / LEN * Math.sin(th) - .5 * v) * dt; th += v * dt; } put(); };
    tick();
  });
})(typeof window !== 'undefined' ? window : globalThis);
