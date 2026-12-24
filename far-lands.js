// 旧市街の外の景色（いつもの町）の作り直し：方角ごとに主役を 1 つ置く（2026-12-24）。far-scenery.js が呼ぶ。?farLands=0 で前の遠景。
//   北（朝日の側）… 城下町ごと積み上がった城山と、雲海を渡る石の大橋   東 … 雲に沈んだ大聖堂   南東 … 風車の丘
//   南（月の側）  … 途中で崩れた水道橋。夜はその向こうへ月が沈む        南西 … 滝の岩壁         西〜北西 … 岩の柱の上の修道院
//   まわり        … 尾根と雪のある岩山、起伏のある雲海、入道雲
// 絵だけ：1 メッシュ・頂点の色だけ（画像・影・輪郭線・当たりなし）。色は頂点ごとに 2 つ持つ（夜＝月明かり／朝＝朝日）。
// 光は、夜は南の月から、朝は北の太陽から当たる。夜明けで光の向きが入れ替わる。
// 足場に見せない決まり（docs/FAR_SCENERY_2026-11-21.md）：中心から 150 m 以内は雲だけ・雲は落下判定より下／180 m 以内は町の床より下／
// 輪郭線なし／黄・橙は夜の灯りだけ。三角形は 12,000 以内。町のほうを向いていない面は作らない（見えないため）。
(() => {
  const params = new URLSearchParams(location.search);
  if (/canyon|temple/.test(location.pathname) || !['dawn', null].includes(params.get('mood')) || params.get('farLands') === '0') return;

  window.skyFarLands = function build(game, mood, env) {
    const { Basic } = game.Geom, { CX, CZ, CLOUD_Y: Y, hash, noise, step } = env;
    const lin = hex => { const c = new Basic({ color: hex }).color; return [c.r, c.g, c.b]; };
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const D = Math.PI / 180, SUN = unit(mood.sun.dir), sunAz = Math.atan2(SUN[2], SUN[0]), moonAz = sunAz + Math.PI;
    const dirOf = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], MOON = dirOf(moonAz, 30 * D), SIDE = dirOf(sunAz + 1.75, 18 * D);
    const gap = (a, b) => { const d = Math.abs(a - b) % 6.28318; return d > Math.PI ? 6.28318 - d : d; };
    const around = (a, r) => [CX + Math.cos(a) * r, CZ + Math.sin(a) * r], radius = (x, z) => Math.hypot(x - CX, z - CZ);
    let seed = 20261224; const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

    let houses = 0, lamps = 0; const pos = [], day = [], night = [], lpos = [], lcol = [], parts = {}, sea3 = { pos: [], day: [], night: [], index: [] }; let mark = 0;
    const part = name => { parts[name] = (parts[name] || 0) + pos.length / 9 - mark; mark = pos.length / 9; };

    // ---- 色 ------------------------------------------------------------------------------------------------------------
    const C = {
      rock: lin(0x6c667f), rockWarm: lin(0x7e6f80), snow: lin(0xf3f1fb), forest: lin(0x47625f), grass: lin(0x73925f), stone: lin(0xb9b0b6), stoneDark: lin(0x8f8898), plaster: [0xe9dccb, 0xdcc3b0, 0xd2cbc4, 0xe3d2bd].map(lin),
      slate: lin(0x505a72), roof: lin(0x8f4f52), roof2: lin(0x7a4a5c), pine: lin(0x31504c), water: lin(0xeaf6ff), wood: lin(0x5b4a4a),
    };
    const DAY = { up: lin(0xa3a6d6), down: lin(0x927c9c), sun: scale(lin(0xffa86a), 2.1), side: scale(lin(0xc9b6f0), .20), hazeSun: lin(0xffbe8e), hazeFar: lin(0xcb95b4), cloudShade: lin(0x6f70b4), cloudMid: lin(0xc49fc6), cloudLit: lin(0xffdcc2), deep: lin(0x5b5fa4) };
    const NIGHT = { up: lin(0x43529c), down: lin(0x2f366c), moon: scale(lin(0xa3bcf6), .40), side: scale(lin(0x7f8fe0), .07), hazeSun: lin(0x4f427f), hazeFar: lin(0x323f80), cloudShade: lin(0x161d48), cloudMid: lin(0x252e5e), cloudLit: lin(0x6473ab), deep: lin(0x181f49) };
    const hazeOf = (L, az) => { const d = gap(az, sunAz); return mix(L.hazeFar, L.hazeSun, Math.exp(-d * d / (2 * .75 * .75))); };
    // 雲の色：光の向きに面した所は明るく、谷は深く。町の近くは暗めにして、町の輪郭が溶けないようにする
    function cloud(L, light, n, x, z, lift) {
      const r = radius(x, z), az = Math.atan2(z - CZ, x - CX), l = Math.max(0, (dot(n, light) + .18) / 1.18), t = Math.min(1, Math.max(0, l * (.42 + .62 * lift) + .30 * lift - .06));
      let c = t < .5 ? mix(L.cloudShade, L.cloudMid, t * 2) : mix(L.cloudMid, L.cloudLit, t * 2 - 1);
      const lightAz = light === SUN ? sunAz : moonAz, d = gap(az, lightAz); c = mix(c, light === SUN ? L.hazeSun : L.cloudLit, Math.exp(-d * d / (2 * .24 * .24)) * step(60, 260, r) * .42 * (.45 + .55 * lift)); // 光の道
      c = mix(L.deep, c, .34 + .66 * step(60, 200, r));
      return mix(c, hazeOf(L, az), step(250, 520, r) * .8);
    }
    // 面の色：[朝の rgb, 夜の rgb]。遠いほど霞み、足元は雲に溶ける
    function tone(n, base, p, o) {
      const r = radius(p[0], p[2]), az = Math.atan2(p[2] - CZ, p[0] - CX), far = Math.min(.9, step(215, 440, r) * (o.haze ?? .58) + (o.veil || 0)), foot = Math.exp(-Math.max(0, p[1] - Y - 2) / (o.mist ?? 9)) * (o.foot ?? .95), up = .5 + .5 * n[1], side = Math.max(0, dot(n, SIDE)), own = o.own || 0;
      const grey = dot(base, [.21, .72, .07]), pale = mix([grey, grey, grey], base, .5);
      const shade = (L, light, key, wrap) => { let c = mul(L === NIGHT ? pale : base, add(add(mix(L.down, L.up, up), scale(key, Math.max(0, (dot(n, light) + wrap) / (1 + wrap)))), scale(L.side, side * 3))); if (own) c = mix(c, base, own); c = mix(c, hazeOf(L, az), far); return mix(c, cloud(L, light, [0, 1, 0], p[0], p[2], .45), foot); };
      return [...shade(DAY, SUN, DAY.sun, .12), ...shade(NIGHT, MOON, NIGHT.moon, .12)];
    }
    const put = (p, c) => { pos.push(p[0], p[1], p[2]); day.push(c[0], c[1], c[2]); night.push(c[3], c[4], c[5]); };
    const EYE = [CX, 16, CZ]; let inside = null;
    const normal = (a, b, c) => unit([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]);
    // 平らな面（凸多角形）。inside から外を向く。町のほうを向いていなければ作らない
    function face(pts, base, o = {}) {
      let n = normal(pts[0], pts[1], pts[2]); const k = pts.length, m = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / k), out = o.inside || inside;
      if (out ? dot(n, [m[0] - out[0], m[1] - out[1], m[2] - out[2]]) < 0 : n[1] < 0) n = scale(n, -1);
      if (dot(n, unit([EYE[0] - m[0], EYE[1] - m[1], EYE[2] - m[2]])) < (o.cull ?? -.3)) return;
      const c = pts.map(p => tone(n, base, p, o)); for (let i = 1; i < k - 1; i++) { put(pts[0], c[0]); put(pts[i], c[i]); put(pts[i + 1], c[i + 1]); }
    }
    // 町から見た枠：u＝右・v＝奥
    const frame = (az, r, yaw = 0) => { const [x, z] = around(az, r), c = Math.cos(az + yaw), s = Math.sin(az + yaw); return { x, z, P: (u, y, v) => [x - s * u + c * v, y, z + c * u + s * v] }; };

    // ---- 1. 雲海：丸い盛り上がりの重なり。町のそばは低く、遠くへ行くほど大きく盛り上がる ----------------------------------------
    const COLLARS = []; // 岩の足元を雲で巻く [x, z, 半径, 高さ]
    const bump = (x, z, s, k) => { const gx = Math.floor(x / s), gz = Math.floor(z / s); let best = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = gx + i, b = gz + j, px = (a + .5 + (hash(a + k, b) - .5) * .8) * s, pz = (b + .5 + (hash(a, b + k) - .5) * .8) * s, R = s * (.6 + .4 * hash(a - k, b + k)), q = ((x - px) ** 2 + (z - pz) ** 2) / (R * R); if (q < 1) best = Math.max(best, Math.sqrt(1 - q) * R / s); } return best; };
    const lift = (x, z) => { const t = step(170, 285, radius(x, z)); return Math.min(1, (bump(x, z, 40, 11) + .30 * bump(x, z, 19, 5)) * (1 - t) + (bump(x, z, 74, 29) + .25 * bump(x, z, 36, 17)) * t); };
    const seaY = (x, z) => { const r = radius(x, z), flat = 1 - step(440, 540, r); let a = (1.4 + 8.0 * step(92, 128, r) + 5 * step(172, 215, r) + 12 * step(270, 350, r)) * flat; for (const [cx, cz, R, h] of COLLARS) { const d = Math.hypot(x - cx, z - cz) - R; a += h * Math.exp(-d * d / 420); } return Y - .6 + a * lift(x, z) - (r > 540 ? 8 : 0); };
    function sea() {
      const RINGS = [0, 48, 74, 86, 97, 108, 118, 128, 138, 149, 160, 172, 185, 199, 214, 230, 248, 268, 291, 318, 350, 392, 455, 580], SEG = 116, at = (i, j) => { const a = (j % SEG + (i % 2) * .5) / SEG * 6.28318, x = CX + Math.cos(a) * RINGS[i], z = CZ + Math.sin(a) * RINGS[i]; return [x, seaY(x, z), z]; };
      const colour = p => { const e = 2.6 + radius(p[0], p[2]) / 70, n = unit([seaY(p[0] - e, p[2]) - seaY(p[0] + e, p[2]), 2 * e, seaY(p[0], p[2] - e) - seaY(p[0], p[2] + e)]), k = Math.min(1, lift(p[0], p[2]) * 1.15); return [...cloud(DAY, SUN, n, p[0], p[2], k), ...cloud(NIGHT, MOON, n, p[0], p[2], k)]; };
      RINGS.forEach((_, i) => { for (let j = 0; j < SEG; j++) { const p = at(i, j), k = colour(p); sea3.pos.push(...p); sea3.day.push(k[0], k[1], k[2]); sea3.night.push(k[3], k[4], k[5]); } });
      for (let i = 1; i < RINGS.length - 1; i++) for (let j = 0; j < SEG; j++) { const j1 = (j + 1) % SEG, a = i * SEG + j, b = i * SEG + j1, c = a + SEG, d = b + SEG; if (i % 2) sea3.index.push(a, c, b, b, c, d); else sea3.index.push(a, c, d, a, d, b); }
      for (let j = 0; j < SEG; j += 4) sea3.index.push(0, SEG + j, SEG + (j + 4) % SEG); // 町の真下
    }

    // ---- 2. 岩山：頂から尾根と谷を下ろし、日の当たる面と陰の面を分ける。上は雪、裾は森 --------------------------------------------
    function peak(az, r, H, W, o = {}) {
      const { K = 4, s = Math.round(az * 97 + r), snow = .62, carve = .19, low = C.forest, rock = C.rock, deep = .52 } = o, [x0, z0] = around(az, r), T = o.T || [0, .09, .21, .37, .57, .79, 1], N = 2 * K + 1, ca = Math.cos(az), sa = Math.sin(az);
      const lines = Array.from({ length: N }, (_, i) => { const ridge = i % 2 === 0, a = (i / (N - 1) - .5) * 3.3 + (i && i < N - 1 ? (hash(i, s) - .5) * .34 : 0), w = W * (.84 + .34 * hash(i + 9, s)), bend = (hash(i + 31, s) - .5) * .7, shoulder = ridge ? .16 * hash(i + 17, s) : 0, at = .24 + .3 * hash(i + 23, s);
        return T.map((t, j) => { const wob = hash(i * 13 + j, s + 5) - .5, mid = Math.sin(Math.PI * t), h = Math.pow(1 - t, 1.12) + (ridge ? .10 * wob * mid + shoulder * Math.exp(-(((t - at) / .11) ** 2)) * (1 - t) : -carve * Math.sin(Math.PI * Math.pow(t, .68)) * (.6 + .8 * hash(i, s + 3))), aa = a + (wob * .26 + bend * t) * mid, q = w * t * (ridge ? 1.03 : .92), f = Math.cos(aa) * q * deep, g = Math.sin(aa) * q; const px = x0 - ca * f - sa * g, pz = z0 - sa * f + ca * g, k = Math.min(1, 424 / radius(px, pz)); return [CX + (px - CX) * k, Y - 5 + H * Math.max(0, h), CZ + (pz - CZ) * k]; }); });
      const core = [x0 + ca * W * .2, Y - H * .3, z0 + sa * W * .2];
      for (let i = 0; i < N - 1; i++) for (let j = 0; j < T.length - 1; j++) { const a = lines[i][j], b = lines[i][j + 1], c = lines[i + 1][j + 1], d = lines[i + 1][j]; for (const [t, k] of [[[a, b, c], 0], [[a, c, d], 1]]) { if (j === 0 && k === 1) continue; const f = ((t[0][1] + t[1][1] + t[2][1]) / 3 - Y + 5) / H, line = snow + .17 * (hash(i * 7 + j, s + k) - .5); face(t, f > line ? C.snow : f < .24 + .1 * hash(i, s + 40) ? low : scale(rock, .88 + .24 * hash(i * 5 + j, s + k + 50)), { inside: core, mist: o.mist ?? 15, haze: o.haze ?? .62, cull: -.12 }); } }
    }

    // ---- 3. 建物の部品 -----------------------------------------------------------------------------------------------------
    // 切妻の家：rot＝棟の向き。y0 から建つ
    function house(x, y, z, w, d, h, roof, rot, wall, top, o = {}) {
      houses++; const c = Math.cos(rot), s = Math.sin(rot), P = (u, v, k) => [x + u * c - k * s, y + v, z + u * s + k * c], a = w / 2, b = d / 2, f = -(o.down ?? 3), e = .5, keep = inside; inside = [x, y + h * .5, z];
      face([P(-a, f, b), P(a, f, b), P(a, h, b), P(-a, h, b)], wall, o); face([P(-a, f, -b), P(a, f, -b), P(a, h, -b), P(-a, h, -b)], wall, o);
      face([P(-a, f, -b), P(-a, f, b), P(-a, h, b), P(-a, h + roof, 0), P(-a, h, -b)], wall, o); face([P(a, f, -b), P(a, f, b), P(a, h, b), P(a, h + roof, 0), P(a, h, -b)], wall, o);
      face([P(-a - e, h - .4, b + e), P(a + e, h - .4, b + e), P(a + e, h + roof, 0), P(-a - e, h + roof, 0)], top, o); face([P(-a - e, h - .4, -b - e), P(a + e, h - .4, -b - e), P(a + e, h + roof, 0), P(-a - e, h + roof, 0)], top, o); inside = keep;
    }
    // 塔：角数 sides、上に張り出し（crown）と尖り屋根
    function tower(x, y, z, R, h, spire, wall, top, o = {}) {
      const sides = o.sides || 6, a0 = o.a0 ?? 0, keep = inside, ring = (yy, k) => Array.from({ length: sides }, (_, i) => { const a = a0 + (i + .5) / sides * 6.28318; return [x + Math.cos(a) * R * k, yy, z + Math.sin(a) * R * k]; }); inside = [x, y + h * .5, z];
      const band = (A, B, c) => { for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; face([A[i], A[j], B[j], B[i]], c, o); } }, crown = o.crown ?? 0, up = y + h;
      band(ring(y - (o.down ?? 3), o.flare ?? 1.06), ring(up, 1), wall);
      if (crown) { band(ring(up, 1), ring(up + 1.6, 1.26), scale(wall, .72)); band(ring(up + 1.6, 1.26), ring(up + 1.6 + crown, 1.26), wall); }
      const eave = ring(up + (crown ? 1.6 + crown : 0) - .3, crown ? 1.42 : 1.2), tip = [x, up + (crown ? 1.6 + crown : 0) + spire, z]; for (let i = 0; i < sides; i++) face([eave[i], eave[(i + 1) % sides], tip], top, o); inside = keep;
      return tip;
    }
    // 切り立った岩：rings = [[高さ, 半径, 色], …]（下から）。上の面は最後の色
    function crag(x, z, rings, sides, s, rough = .2, o = {}) {
      const keep = inside, wob = i => 1 - rough / 2 + rough * hash(i % sides, s) + ((i % sides) % 2 ? rough * .35 : 0), V = rings.map(([y, R], k) => Array.from({ length: sides }, (_, i) => { const a = (i + .3 * hash(i, s + 7)) / sides * 6.28318 + s, q = R * (1 + (wob(i) - 1) * (k === rings.length - 1 ? .7 : 1)) * (1 + .06 * (hash(i, s + k * 3) - .5)); return [x + Math.cos(a) * q, y + (k && k < rings.length - 1 ? (hash(i + 5, s + k) - .5) * 3 : 0), z + Math.sin(a) * q]; })), mid = [x, (rings[0][0] + rings[rings.length - 1][0]) / 2, z];
      for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; inside = [x, Math.min(V[k][i][1], V[k + 1][i][1]) - rings[k][1] * .15, z]; face([V[k][i], V[k][j], V[k + 1][j], V[k + 1][i]], scale(rings[k][2], .9 + .2 * hash(i, s + k + 20)), o); }
      inside = null; const topY = rings[rings.length - 1][0]; for (let i = 0; i < sides; i++) face([V[V.length - 1][i], V[V.length - 1][(i + 1) % sides], [x, topY + .8, z]], rings[rings.length - 1][2], o); inside = keep; void mid;
    }
    const pine = (x, y, z, h, o = {}) => { const [tx, tz] = [(CX - x) / radius(x, z), (CZ - z) / radius(x, z)], w = h * .3, tip = [x, y + h, z]; for (const k of [-1, 1]) { const n = unit([tx * .7 - tz * k * .7, .35, tz * .7 + tx * k * .7]), p = [[x, y - 1, z], [x - tz * k * w, y - 1, z + tx * k * w], tip], c = p.map(q => tone(n, C.pine, q, o)); put(p[0], c[0]); put(p[1], c[1]); put(p[2], c[2]); } };
    // 連なるアーチ：line(t) → [x, z]。deck＝上の面の高さ、foot＝足の高さ、n＝径間の数
    function arcade(line, n, { deck, foot, thick = 3.2, pier = .26, rise = .5, width = 5, base = C.stone, skip = () => false, J = 6, o = {}, soffit = true }) {
      for (let i = 0; i < n; i++) {
        const A = line(i / n), B = line((i + 1) / n), L = Math.hypot(B[0] - A[0], B[1] - A[1]), t = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]; let q = [-t[1], t[0]]; const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; if (q[0] * (CX - m[0]) + q[1] * (CZ - m[1]) < 0) q = [-q[0], -q[1]]; // q＝町の側
        const W = width / 2, P = (u, y, v) => [A[0] + t[0] * u + q[0] * v, y, A[1] + t[1] * u + q[1] * v], pw = L * pier / 2, span = L - pw * 2, R = span / 2, spring = deck - thick - R * rise * 2, back = P(L / 2, (deck + foot) / 2, -W * 6), oo = { ...o, inside: back };
        if (!skip(i, 'pier')) { face([P(-pw, foot, W), P(pw, foot, W), P(pw, spring, W), P(-pw, spring, W)], base, oo); const side = { ...o, inside: P(0, (deck + foot) / 2, 0) }; for (const k of [-1, 1]) face([P(pw * k, foot, W), P(pw * k, foot, -W), P(pw * k, spring, -W), P(pw * k, spring, W)], scale(base, .72), { ...side, cull: .02 }); }
        if (skip(i, 'span')) continue;
        const pt = j => { const a = Math.PI * (1 - j / J); return [L / 2 + Math.cos(a) * R, spring + Math.sin(a) * R * rise * 2]; };
        face([P(-pw, spring, W), P(pw, spring, W), P(pw, deck, W), P(-pw, deck, W)], base, oo);
        for (let j = 0; j < J; j++) { const a = pt(j), b = pt(j + 1); face([P(a[0], a[1], W), P(b[0], b[1], W), P(b[0], deck, W), P(a[0], deck, W)], base, oo); if (soffit && j > 0) face([P(a[0], a[1], W), P(b[0], b[1], W), P(b[0], b[1], -W), P(a[0], a[1], -W)], scale(base, .6), { ...o, inside: P(L / 2, deck + 40, 0), cull: .02 }); }
        inside = null; face([P(-pw, deck, W + .5), P(L + pw, deck, W + .5), P(L + pw, deck, -W), P(-pw, deck, -W)], scale(base, 1.1), o); face([P(-pw, deck - 1.1, W + .5), P(L + pw, deck - 1.1, W + .5), P(L + pw, deck, W + .5), P(-pw, deck, W + .5)], scale(base, 1.18), oo);
      }
    }
    // 滝：上の縁から雲まで落ちる白い帯（下ほど広がって霧になる）
    const fall = (x, z, y0, y1, w, dx, dz) => { const l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, steps = [0, .05, .3, .62, 1]; for (const [u0, u1, k0, len] of [[-1, -.62, .72, .80], [-.55, .18, 1, 1], [.10, .50, .84, .92], [.62, .92, .70, .66]]) for (let i = 0; i < 4; i++) { const q = (t, u) => { t *= len; return [x + dx * Math.sqrt(t) + sx * u * w * (.5 + .55 * t), y0 + (y1 - y0) * t, z + dz * Math.sqrt(t) + sz * u * w * (.5 + .55 * t)]; }, a = q(steps[i], u0), b = q(steps[i], u1), c = q(steps[i + 1], u1), d = q(steps[i + 1], u0), n = unit([CX - x, 30, CZ - z]), col = p => { const c = tone(n, scale(C.water, k0), p, { own: .30, mist: 13 }); for (let m = 3; m < 6; m++) c[m] *= .72; return c; }; for (const t of [[a, b, c], [a, c, d]]) for (const p of t) put(p, col(p)); } };
    // 夜の灯り（far-scenery.js と同じ作り：窓 1 枚＋にじみ）
    const LIGHT = lin(0xffd08f);
    const light = (p, w, h, gain = 1) => { lamps++; const r = radius(p[0], p[2]), tx = -(p[2] - CZ) / r, tz = (p[0] - CX) / r, q = [p[0] - (p[0] - CX) / r * .6, p[1], p[2] - (p[2] - CZ) / r * .6], P = (u, v) => [q[0] + tx * u, q[1] + v, q[2] + tz * u], on = [...LIGHT, .92 * gain], halo = [...LIGHT, .36 * gain], off = [...LIGHT, 0], add3 = (a, ca, b, cb, c, cc) => { lpos.push(...a, ...b, ...c); lcol.push(...ca, ...cb, ...cc); };
      add3(P(-w / 2, -h / 2), on, P(w / 2, -h / 2), on, P(w / 2, h / 2), on); add3(P(-w / 2, -h / 2), on, P(w / 2, h / 2), on, P(-w / 2, h / 2), on); const N = 8, rw = w * .9 + 1.2, rh = h * .7 + 1.2; for (let k = 0; k < N; k++) { const a = k / N * 6.28318, b = (k + 1) / N * 6.28318; add3(P(0, 0), halo, P(Math.cos(a) * rw, Math.sin(a) * rh), off, P(Math.cos(b) * rw, Math.sin(b) * rh), off); } };

    const roundLight = (p, R, gain = 1) => { lamps++; const r = radius(p[0], p[2]), tx = -(p[2] - CZ) / r, tz = (p[0] - CX) / r, P = (u, v) => [p[0] - (p[0] - CX) / r * .6 + tx * u, p[1] + v, p[2] - (p[2] - CZ) / r * .6 + tz * u], N = 12; for (let k = 0; k < N; k++) { const a = k / N * 6.28318, b = (k + 1) / N * 6.28318; for (const [q, c] of [[P(0, 0), [...LIGHT, gain]], [P(Math.cos(a) * R, Math.sin(a) * R), [...LIGHT, gain * .55]], [P(Math.cos(b) * R, Math.sin(b) * R), [...LIGHT, gain * .55]]]) { lpos.push(...q); lcol.push(...c); } } };

    // ---- 北：城山（城下町・城壁・城）と大橋 ------------------------------------------------------------------------------------
    const castleR = 264, K0 = frame(sunAz, castleR);
    COLLARS.push([K0.x, K0.z, 74, 9]);
    function castle() {
      crag(K0.x, K0.z, [[Y - 4, 80, C.rock], [Y + 16, 66, C.rock], [-5, 60, C.rockWarm], [3, 57, C.grass], [21, 38, C.rock], [35, 30, C.grass]], 18, 3, .16, { mist: 11 });
      const ring = (R, y, h, n, from, to, th, tr, spire, wall) => { const at = i => { const a = sunAz + Math.PI + from + (to - from) * i / n; return [K0.x + Math.cos(a) * R, K0.z + Math.sin(a) * R]; }; for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); face([[a[0], y - 5, a[1]], [b[0], y - 5, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]]], wall, { inside: [K0.x, y, K0.z] }); for (let m = 0; m < 4; m++) { const q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], c = q((m + .28) / 4), d = q((m + .76) / 4); face([[c[0], y + h - .1, c[1]], [d[0], y + h - .1, d[1]], [d[0], y + h + 1.7, d[1]], [c[0], y + h + 1.7, c[1]]], wall, { inside: [K0.x, y, K0.z] }); } } for (let i = 0; i <= n; i++) { const a = at(i); tower(a[0], y, a[1], tr, th, spire, wall, C.slate, { sides: 6 }); } };
      ring(58, 1, 6, 7, -1.5, 1.5, 11, 3.4, 7, C.stone);
      for (const [R, y, n, k] of [[51.5, 6.5, 13, 1.42], [46, 12, 11, 1.36], [41, 17.2, 9, 1.3]]) for (let i = 0; i < n; i++) { const a = sunAz + Math.PI + (i / (n - 1) - .5) * 2 * k + (rand() - .5) * .08, x = K0.x + Math.cos(a) * R, z = K0.z + Math.sin(a) * R, h = 4 + rand() * 3.4; house(x, y, z, 6 + rand() * 2, 6.4 + rand() * 2.6, h, 3.6 + rand() * 2, a + (rand() < .6 ? 0 : 1.57), C.plaster[(rand() * 4) | 0], rand() < .62 ? C.roof : C.slate, {}); if (rand() < .42) light([x - Math.cos(sunAz) * 4.4, y + h * .5, z - Math.sin(sunAz) * 4.4], 1.5, 1.8); }
      ring(29, 35, 7, 5, -1.45, 1.45, 14, 3.2, 8, C.stone);
      const at = (u, y, v) => K0.P(u, y, v), A0 = sunAz + Math.PI / 4, o4 = { sides: 4, a0: A0 }, S = scale(C.stone, 1.08);
      let p = at(-17, 36, -3); house(p[0], 36, p[2], 27, 15, 21, 15, Math.atan2(Math.cos(sunAz), -Math.sin(sunAz)), S, C.slate); for (const u of [-26, -20, -14, -8]) { light(at(u, 45, -11), 1.7, 4.2); }
      p = at(3, 36, 5); tower(p[0], 36, p[2], 14.5, 47, 24, S, C.slate, o4); for (const u of [-9.6, 9.6]) { const q = at(3 + u, 0, 5 - 9.6); tower(q[0], 71, q[2], 3, 15, 12, S, C.slate, { sides: 6, down: 7 }); } for (const [u, y] of [[0, 55], [7, 55], [0, 67], [7, 67]]) light(at(u, y, -6), 1.8, 3.8);
      p = at(20, 36, 1); tower(p[0], 36, p[2], 6.4, 66, 25, S, C.roof, { sides: 8, crown: 5 }); for (const y of [58, 72, 86, 105]) light(at(20, y, -6.4), 1.7, 3.6);
      p = at(-8, 36, 15); tower(p[0], 36, p[2], 5.6, 58, 20, S, C.slate, { sides: 6, crown: 4 }); p = at(12, 36, -13); tower(p[0], 36, p[2], 4.6, 27, 14, S, C.slate, { sides: 6, crown: 3 }); light(at(12, 54, -18), 1.5, 3); p = at(-31, 36, 1); tower(p[0], 36, p[2], 4.4, 31, 15, S, C.roof, { sides: 6 });
      part('castle');
      // 大橋：城山の左から、門のある岩まで
      const far = frame(sunAz - .74, 246), a0 = at(-54, 0, 6), a = [a0[0], a0[2]], b = [far.x, far.z], line = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; COLLARS.push([far.x, far.z, 20, 8]);
      arcade(line, 9, { deck: 6, foot: Y - 3, width: 7, thick: 3.4, rise: .5, pier: .3 });
      crag(far.x, far.z, [[Y - 4, 25, C.rock], [Y + 14, 19, C.rock], [-4, 18, C.rockWarm], [6, 16, C.grass]], 11, 8, .26); for (const u of [-5.4, 5.4]) { const q = far.P(u, 0, -2); tower(q[0], 6, q[2], 3.5, 19, 9, C.stone, C.slate, { sides: 6, crown: 2 }); } { const q = far.P(0, 0, -2); house(q[0], 6, q[2], 8, 5, 15, 4, far && sunAz - .74 + 1.57, C.stone, C.roof); light(far.P(0, 17, -6), 2, 3); }
      part('bridge');
    }

    // ---- 東：雲に沈んだ大聖堂と、まわりの沈んだ屋根 ----------------------------------------------------------------------------
    function cathedral() {
      const az = sunAz + 1.27, r = 224, yaw = .55, F = frame(az, r, yaw), rot = az + yaw, S = scale(C.stone, .96), T = scale(C.stone, .80), dark = scale(C.slate, .55), at = (u, y, v) => F.P(u, y, v), m = { mist: 11 }, sq = R => ({ sides: 4, a0: rot + Math.PI / 4, ...m, down: 0, flare: 1 }); COLLARS.push([F.x, F.z, 30, 7]);
      const slab = (u0, u1, y0, y1, v, c) => face([at(u0, y0, v), at(u1, y0, v), at(u1, y1, v), at(u0, y1, v)], c, { ...m, inside: at((u0 + u1) / 2, y0, v + 30) });
      let p = at(0, 0, 27); house(p[0], Y, p[2], 60, 17, 45, 15, rot, S, C.slate, m);                                                // 身廊（棟は奥へ）
      p = at(0, 0, 27); house(p[0], Y, p[2], 60, 33, 30, 6, rot, T, C.slate, m);                                                    // 側廊
      p = at(0, 0, 42); house(p[0], Y, p[2], 15, 47, 44, 14, rot, S, C.slate, m); p = at(0, 0, 42); tower(p[0], 24, p[2], 3, 11, 27, S, C.slate, { sides: 8, ...m, crown: 1.5 }); // 袖廊と細い尖塔
      slab(-6.6, 6.6, Y, 20, -5, S); face([at(-6.6, 20, -5), at(6.6, 20, -5), at(0, 30, -5)], S, { ...m, inside: at(0, 0, 30) });         // 正面の切妻
      { const c = at(0, 11, -5.5), q = (a, k) => at(Math.cos(a) * k, 11 + Math.sin(a) * k, -5.5 - (k < 5 ? .3 : 0)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28318, b = (i + 1) / 12 * 6.28318; face([q(a, 5.3), q(b, 5.3), q(b, 4.5), q(a, 4.5)], scale(S, 1.25), { ...m, inside: at(0, 11, 30) }); face([q(a, 4.5), q(b, 4.5), at(0, 11, -5.8)], i % 2 ? dark : scale(dark, 1.7), { ...m, inside: at(0, 11, 30) }); } roundLight(at(0, 11, -6.4), 4.4, .85); void c; }
      for (const u of [-11.6, 11.6]) { p = at(u, 0, 0); const w = 5.2; tower(p[0], Y, p[2], 7.6, 58, .01, S, S, sq()); slab(u - w - .5, u + w + .5, 3.2, 4.6, -5.9, scale(S, 1.2)); slab(u - w - .5, u + w + .5, 22.6, 24.4, -5.9, scale(S, 1.2)); tower(p[0], 24, p[2], 6.4, 17, .01, S, S, sq()); slab(u - 4.9, u + 4.9, 40, 41.4, -4.9, scale(S, 1.2)); tower(p[0], 41, p[2], 4.7, 6, 25, S, C.slate, { sides: 8, ...m, down: 0 });
        for (const [a, b] of [[-4.6, -4.6], [4.6, -4.6]]) { const q = at(u + a, 0, b); tower(q[0], 41, q[2], 1.1, 4.5, 7.5, S, C.slate, { sides: 4, down: 0, a0: rot + Math.PI / 4 }); }
        for (const k of [-1.9, 1.9]) { slab(u + k - .85, u + k + .85, 27, 37, -4.9, dark); slab(u + k - .8, u + k + .8, 8, 19, -5.8, dark); } for (const k of [-1.9, 1.9]) light(at(u + k, 32, -5.4), 1.3, 7.6, .62); }
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const v = 5 + k * 10; if (k === 3) continue; const n = at(s * 22, 0, v); face([at(s * 8.5, 12, v), at(s * 22, 3, v), at(s * 22, -.5, v), at(s * 8.5, 7, v)], S, { ...m, inside: at(s * 14, 5, v + 6) }); tower(n[0], Y, n[2], 1.5, 38, 6, S, C.slate, { sides: 4, a0: rot + Math.PI / 4 }); } // 飛び梁
      for (let i = 0; i < 17; i++) { const a = az + (rand() - .5) * .66, q = 194 + rand() * 62, [x, z] = around(a, q); if (Math.hypot(x - F.x, z - F.z) < 34) continue; house(x, seaY(x, z) - 2.4 + rand() * 2.6, z, 9 + rand() * 4, 7 + rand() * 2, 2.6, 4 + rand() * 2, rand() * 3, C.plaster[(rand() * 4) | 0], rand() < .5 ? C.roof : C.slate, { mist: 4.5, foot: .8 }); }
      part('cathedral');
    }

    // ---- 南東：風車の丘 ---------------------------------------------------------------------------------------------------------
    const mills = [];
    function windmills() {
      const az = sunAz + 2.05, r = 246, F = frame(az, r); COLLARS.push([F.x, F.z, 62, 5]);
      crag(F.x, F.z, [[Y - 4, 64, C.rock], [Y + 13, 54, C.grass], [-6, 38, C.grass], [3, 20, C.grass], [6, 8, C.grass]], 16, 5, .12, { mist: 10 });
      for (const [u, v, y, k] of [[-24, -8, -3, 1], [2, -4, 5, 1.25], [27, -2, -4, .95]]) { const p = F.P(u, y, v), R = 3.3 * k, h = 13 * k; tower(p[0], y, p[2], R, h, 5 * k, C.plaster[0], C.roof, { sides: 8, flare: 1.35 }); mills.push({ at: F.P(u, y + h + .6, v - R * 1.5), az, len: 11.5 * k, speed: .5 + .16 * rand(), turn: rand() * 6 }); }
      for (const [u, v, y] of [[-10, -20, -4], [-36, -14, -9], [13, -18, -3], [38, -14, -10], [20, 6, 0]]) { const p = F.P(u, y, v), h = 4 + rand() * 2; house(p[0], y, p[2], 8 + rand() * 3, 6.5, h, 3.8, az + rand() * 1.5, C.plaster[(rand() * 4) | 0], C.roof); light(F.P(u, y + h * .5, v - 5), 1.5, 1.7); }
      for (let i = 0; i < 26; i++) { const u = (rand() - .5) * 96, v = -10 - rand() * 26, d = Math.hypot(u, v), y = d < 20 ? 3 : d < 38 ? 3 - (d - 20) / 18 * 9 : -6 - (d - 38) / 16 * 15, p = F.P(u, y, v); if (y > Y + 9) pine(p[0], y - .5, p[2], 5 + rand() * 4); }
      part('windmills');
    }

    // ---- 南：崩れた水道橋（2 段のアーチ）と、南西の滝の岩壁 --------------------------------------------------------------------------
    function aqueduct() {
      const A = around(moonAz - 1.00, 356), Bf = frame(moonAz + .68, 304), B = [Bf.x, Bf.z], line = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], n = 21, gone = i => i === 11 || i === 12, stub = (i, k) => gone(i) && k === 'span', top = (i, k) => gone(i) && (k === 'span' || i === 12);
      arcade(line, n, { deck: 2, foot: Y - 4, width: 8, thick: 3, rise: .5, pier: .27, skip: stub, base: C.stoneDark, J: 5, o: { mist: 12, veil: .24 } });
      arcade(line, n, { deck: 27, foot: 2, width: 6, thick: 3, rise: .5, pier: .3, skip: top, base: C.stoneDark, J: 5, o: { veil: .24 } });
      const e = line(11 / n), dx = (B[0] - A[0]) / n, dz = (B[1] - A[1]) / n; fall(e[0] + dx * .1, e[1] + dz * .1, 26, Y + 1, 2.6, dx * .34, dz * .34); // 切れた所から落ちる水
      part('aqueduct');
      COLLARS.push([Bf.x, Bf.z, 44, 9]);
      crag(Bf.x, Bf.z, [[Y - 4, 52, C.rock], [Y + 18, 43, C.rock], [6, 40, C.rockWarm], [28, 37, C.grass]], 15, 12, .22, { mist: 13 });
      const H = frame(moonAz + .80, 356); crag(H.x, H.z, [[Y - 4, 70, C.rock], [20, 58, C.rock], [62, 53, C.rockWarm], [86, 48, C.grass]], 15, 17, .24, { mist: 16 });
      { const t = [CX - H.x, CZ - H.z], l = Math.hypot(...t), q = [H.x + t[0] / l * 49 - t[1] / l * 6, H.z + t[1] / l * 49 + t[0] / l * 6]; fall(q[0], q[1], 86, 27, 5.5, t[0] / l * 7, t[1] / l * 7); }
      { const t = [CX - Bf.x, CZ - Bf.z], l = Math.hypot(...t), q = [Bf.x + t[0] / l * 38 + t[1] / l * 4, Bf.z + t[1] / l * 38 - t[0] / l * 4]; fall(q[0], q[1], 28.4, Y + 2, 5, t[0] / l * 8, t[1] / l * 8); }
      for (let i = 0; i < 26; i++) { const a = rand() * 6.28, q = 12 + rand() * 21; pine(Bf.x + Math.cos(a) * q, 28, Bf.z + Math.sin(a) * q, 6 + rand() * 5); } for (let i = 0; i < 16; i++) { const a = rand() * 6.28, q = 18 + rand() * 24; pine(H.x + Math.cos(a) * q, 86, H.z + Math.sin(a) * q, 8 + rand() * 6); }
      part('falls');
    }

    // ---- 西〜北西：岩の柱の上の修道院と、渡し綱の橋 ----------------------------------------------------------------------------------
    function monasteries() {
      const list = [[-1.02, 212, 15, 4, 1], [-1.20, 246, 18, 40, 2], [-1.40, 222, 14, 20, 1], [-1.58, 268, 21, 62, 3], [-1.80, 226, 15, 9, 1], [-2.02, 262, 18, 36, 2]], tops = [];
      list.forEach(([off, r, R, top, n], i) => { const az = sunAz + off, F = frame(az, r); COLLARS.push([F.x, F.z, R + 6, 8]); tops.push([F, R, top]);
        crag(F.x, F.z, [[Y - 4, R * 1.12, C.rock], [Y + (top - Y) * .30, R * 1.0, C.rockWarm], [Y + (top - Y) * .62, R * .88, C.rock], [top - 4, R * 1.0, C.rockWarm], [top, R * .9, C.grass]], 13, 21 + i, .34, { mist: 14 });
        const o = {}, q = (u, v) => F.P(u, top, v); let p = q(-R * .18, -R * .3); house(p[0], top, p[2], R * .95, R * .5, 7.5, 4.6, az + 1.57, C.plaster[i % 4], C.roof, o); light(F.P(-R * .3, top + 4, -R * .62), 1.5, 2); if (n > 1) { p = q(R * .34, 0); house(p[0], top, p[2], R * .56, R * .7, 11, 5, az, C.plaster[(i + 1) % 4], C.roof2, o); light(F.P(R * .34, top + 7, -R * .42), 1.5, 2); }
        p = q(R * .1, R * .1); tower(p[0], top, p[2], 2.3, n > 1 ? 19 : 13, 8, C.plaster[2], C.slate, { sides: 6 }); if (n > 2) { p = q(-R * .5, R * .2); tower(p[0], top, p[2], 3.2, 15, 9, C.plaster[0], C.roof, { sides: 8 }); }
        for (let k = 0; k < 5; k++) { const a = rand() * 6.28; p = q(Math.cos(a) * R * .7, Math.sin(a) * R * .7); pine(p[0], top, p[2], 4.5 + rand() * 3.5); } });
      for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]) { const [F, R, y0] = tops[i], [G, Q, y1] = tops[j], dx = G.x - F.x, dz = G.z - F.z, l = Math.hypot(dx, dz), a = [F.x + dx / l * R * .85, F.z + dz / l * R * .85], b = [G.x - dx / l * Q * .85, G.z - dz / l * Q * .85], N = 8, at = (t, h) => [a[0] + (b[0] - a[0]) * t, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * l * .1 + h, a[1] + (b[1] - a[1]) * t]; for (let k = 0; k < N; k++) face([at(k / N, 0), at((k + 1) / N, 0), at((k + 1) / N, .9), at(k / N, .9)], C.wood, { inside: [F.x * 2 - CX, y0, F.z * 2 - CZ], cull: -1 }); }
      part('monasteries');
    }

    // ---- 岩山の並び：朝日の下と月の下は低くして空を開ける ---------------------------------------------------------------------------
    function mountains() {
      const height = off => { const d = gap(off, 0), m = gap(off, Math.PI + .03), open = 1 - .80 * Math.exp(-d * d / (2 * .26 * .26)) - .74 * Math.exp(-m * m / (2 * .34 * .34)); return Math.max(.16, open); }; // off＝朝日の方角からの角度
      const N = 25; for (let i = 0; i < N; i++) { const off = (i + .5 + (hash(i, 71) - .5) * .5) / N * 6.28318, big = i % 3 === 0 ? 1.28 : i % 3 === 1 ? .82 : 1, H = (118 + 62 * hash(i, 72)) * big * height(off), r = 372 + 24 * hash(i, 73); if (H < 26) continue; peak(sunAz + off, r, H, 58 + H * .62 + 22 * hash(i, 74), { snow: H > 125 ? .56 : H > 90 ? .68 : 9, haze: .5 + .2 * hash(i, 75) }); }
      part('mountains');
      for (const [off, r, H, W] of [[.62, 312, 58, 88], [.98, 320, 72, 96], [1.70, 316, 60, 92], [-.90, 322, 62, 88], [-2.30, 316, 66, 92], [2.52, 330, 44, 84]]) peak(sunAz + off, r, H, W, { K: 3, snow: 9, T: [0, .2, .5, 1], carve: .12, haze: .42, mist: 13, rock: C.forest, deep: .4 });
      part('foothills');
    }
    // 入道雲と、山や岩にかかる霧の帯（far-scenery.js が 1 枚のメッシュの板で描く）：[方角, 距離, 足元の高さ, 幅, 高さ, 絵の種類 0/1＝入道雲・2＝霧, 流れる速さ]
    const cloudsAt = [[sunAz + .60, 304, Y - 4, 190, 74, 0, .00005], [sunAz + 1.62, 336, Y - 4, 230, 92, 1, .00005], [sunAz - .98, 330, Y - 5, 170, 58, 1, .00005], [sunAz - 1.70, 340, Y - 5, 240, 104, 0, .00005], [sunAz - 2.66, 344, Y - 5, 200, 70, 1, .00005], [sunAz + 2.72, 352, Y - 6, 190, 50, 0, .00005],
      [sunAz + .22, 238, Y + 1, 170, 22, 2, .0011], [sunAz - .52, 224, Y + 2, 150, 18, 2, .0012], [sunAz + 1.10, 206, Y + 1, 130, 20, 2, .0012], [sunAz - 1.32, 208, Y + 2, 170, 24, 2, .0011], [sunAz + 2.42, 252, Y + 2, 170, 26, 2, .0011], [sunAz - 2.20, 236, Y + 3, 180, 26, 2, .0011], [sunAz + 1.44, 338, Y + 52, 230, 26, 2, .0008], [sunAz - 1.92, 344, Y + 60, 250, 28, 2, .0008], [sunAz + .80, 350, Y + 62, 230, 26, 2, .0008]];
    castle(); cathedral(); windmills(); aqueduct(); monasteries(); mountains(); sea(); parts.sea = sea3.index.length / 3;
    const lit = (az, r) => { const f = step(230, 440, r) * .5, d = gap(az, sunAz), m = gap(az, moonAz); return { day: mix(mix(DAY.cloudLit, scale(DAY.hazeSun, 1.1), .5 * Math.exp(-d * d / .5)), hazeOf(DAY, az), f), night: mix(mix(scale(NIGHT.cloudLit, .82), scale(NIGHT.cloudLit, 1.25), Math.exp(-m * m / .6)), hazeOf(NIGHT, az), f) }; };
    return { sea: sea3, cloudsAt, cloudShade: lit, shade: { day: mix(DAY.cloudShade, DAY.cloudMid, .35), night: mix(NIGHT.cloudShade, NIGHT.cloudMid, .45) }, pos, col: day, night, lpos, lcol, parts, mills, moonAz, sunAz, peak: [K0.x, 36, K0.z], houses, lamps, landmarks: 6 };
  };
})();
