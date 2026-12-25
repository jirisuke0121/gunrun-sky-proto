// 超ベリーハード用の景色「星空」の下見（2026-12-26、docs/TOWN_CLIMB_2026-12-25.md の 10 章）。?world=stars のときだけ、town-worlds.js の後に読む。
//   難易度にはまだつないでいない（超ベリーハードは雲の城のまま）。部品（塗りの枠・遠景の道具）は town-worlds.js のもの。
// 守ること（town-worlds.js と同じ）：黄・橙と青緑を飾りに使わない／歩ける上の面は壁と明るさを離す／窓・扉に見える物を町の壁に描かない／
//   遠景は中心から 150 m より外か、落下判定（−22 m）より下。壁の飾りは壁から 0.3 m 以内・頭より上。画像・音・モデルのファイルは足さない。
(() => {
  const parts = window.skyWorldParts; if (!parts) return;
  const { WORLDS, kit, PRE, POST, HEAD, hash1, use } = parts;

  // ---- 町の塗り（変数は town-worlds.js の PRE と同じ） ------------------------------------------------------------------
  const GLSL = {
    stars: `
      float sGain = .30 + .70 * townNight;
      if (wood) {                                                                                   // 青銀の板
        vec2 q = up ? g : w; vec2 s = vec2(2.2, .26); float j = townJoint(q, s, .022);
        c = pal * (.82 + .32 * townBlock(q, s)) * (1. - .42 * j * lodG) * (up ? 1. : .6);
      } else if (up && painted) {                                                                   // 紺の瓦に星の粒
        vec2 s = vec2(.56, .38); c = pal * mix(1., .76 + .48 * townBlock(g, s), lodG) * (1. - .42 * townJoint(g, s, .032) * lodG);
        vec2 sc = floor(g / .32), sp = fract(g / .32) - .5; float speck = step(.93, plasterHash(sc + 3.)) * (1. - smoothstep(.10, .17, length(sp)));
        c = mix(c, vec3(.80, .84, 1.), speck * lodG); worldGlow += vec3(.50, .60, 1.) * speck * .6 * sGain * lodG;
      } else if (up) {                                                                              // 月長石の床：明るい。ところどころに四つ星の象嵌
        vec2 s = vec2(1.6, 1.1); float tone = townBlock(g, s), j = townJoint(g, s, .05);
        c = mix(vec3(.265, .300, .470), vec3(.365, .385, .560), tone) * (.92 + .16 * plasterNoise(g * 1.1));
        vec2 cell = floor(g / 2.4), k = fract(g / 2.4) - .5; float on = step(.74, plasterHash(cell + 11.)), arm = sqrt(abs(k.x)) + sqrt(abs(k.y));
        float star = on * (1. - smoothstep(.50, .60, arm));
        c *= 1. - .40 * j * lodG;
        c = mix(c, vec3(.70, .75, 1.), star * .72 * lodG);
        worldGlow += vec3(.30, .42, 1.) * (star * .55 + j * .07) * sGain * lodG;
      } else {                                                                                      // 藍の石の壁に星座の線
        float tone = townBlock(w, vec2(1.8, .9)), j = townJoint(w, vec2(1.8, .9), .03);
        c = (painted ? pal : vec3(.150, .170, .360)) * (.82 + .36 * tone) * (.88 + .24 * plasterNoise(w * .7));
        c *= 1. - .35 * j * lodW;
        float size = .92; vec2 q = w / size, cell = floor(q), f = q - cell;
        vec2 me = .2 + .6 * vec2(plasterHash(cell + 1.), plasterHash(cell + 7.));
        float r = plasterHash(cell + 13.), dot_ = step(.38, r) * (1. - smoothstep(.035, .035 + fw.x / size, length(f - me)));
        float line_ = 0.;
        for (int i = 0; i < 2; i++) {                                                               // となりのマスの星まで線を引く（自分の右と、左のマスから来る分）
          vec2 from = cell - vec2(float(i), 0.), a = from + .2 + .6 * vec2(plasterHash(from + 1.), plasterHash(from + 7.)), to = from + vec2(1., 0.), b = to + .2 + .6 * vec2(plasterHash(to + 1.), plasterHash(to + 7.));
          if (plasterHash(from + 13.) > .60 && plasterHash(to + 13.) > .38) { vec2 ab = b - a; float along = clamp(dot(q - a, ab) / dot(ab, ab), .08, .92); line_ = max(line_, wLine(length(q - a - ab * along) * size, .011, fw.x)); }
        }
        float high = band ? smoothstep(1.0, 1.5, h) * step(.55, t) : 1.;
        dot_ *= high * lodW; line_ *= high * lodW;
        c = mix(c, vec3(.40, .46, .86), line_ * .75); c = mix(c, vec3(.84, .88, 1.), dot_);
        worldGlow += (vec3(.55, .66, 1.) * dot_ * 1.1 + vec3(.30, .36, .90) * line_ * .45) * sGain;
        if (band) {
          float eave = wLine(t - .30, .045, fw.y), foot = wLine(h - .18, .03, fw.y);
          c = mix(c, vec3(.66, .66, .92), eave); c = mix(c, vec3(.34, .34, .62), foot);
          worldGlow += vec3(.52, .42, 1.) * (eave * .8 + .20 * exp(-abs(t - .30) * 3.6) + foot * .4) * sGain;
        }
      }`,
  };

  // ---- 遠景の共通の部品 --------------------------------------------------------------------------------------------------
  const TAU = 6.2832;
  // 宙に浮く岩：下はとがった岩の根、上は平ら。rock = [明るい面, 暗い面]、lid = 上の面
  const isle = (K, x, z, top, r, depth, rock, lid, sides = 13) => {
    const R = [[1, top], [.90, top - depth * .14], [.64, top - depth * .34], [.46, top - depth * .60], [.20, top - depth * .82], [.04, top - depth]];
    const wob = Array.from({ length: sides }, (_, j) => .80 + .40 * hash1(j + x * .13, z * .17));
    const at = (i, j) => { const a = j / sides * TAU, k = R[i][0] * r * (i ? wob[(j + i) % sides] : wob[j % sides]); return [x + Math.cos(a) * k, R[i][1] + (i && i < R.length - 1 ? (hash1(i + j % sides, x) - .5) * depth * .08 : 0), z + Math.sin(a) * k]; };
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < sides; j++) { const a = (j + .5) / sides * TAU, c = K.lit([Math.cos(a) * .9, -.2 - .1 * i, Math.sin(a) * .9], rock[(i + j) % 2 ? 1 : 0], K.radius(x, z)); K.softQuad(at(i, j), c, at(i, j + 1), c, at(i + 1, j + 1), c, at(i + 1, j), c); }
    const cl = K.lit([0, 1, 0], lid, K.radius(x, z)); for (let j = 0; j < sides; j++) K.soft(at(0, j), cl, at(0, j + 1), cl, [x, top + 1.4, z], cl);
  };
  // 丸塔と尖り屋根。lamp があれば夜の灯り
  const spire = (K, x, z, y0, h, r, roofH, wall, roof, lamp, sides = 9) => {
    K.lathe(x, z, [[r, y0], [r * .90, y0 + h], [r * 1.22, y0 + h + r * .35], [r * 1.22, y0 + h + r * .9]], sides, wall);
    K.lathe(x, z, [[r * 1.36, y0 + h + r * .9], [r * .74, y0 + h + r * .9 + roofH * .34], [r * .34, y0 + h + r * .9 + roofH * .70], [0, y0 + h + r * .9 + roofH]], sides, roof);
    if (lamp) { const [fx, fz] = K.toTown(x, z); for (let i = 0; i < 3; i++) K.glow([x + fx * r * 1.04, y0 + h * (.34 + .24 * i), z + fz * r * 1.04], -fz, fx, Math.max(.7, r * .22), Math.max(1.1, r * .42), lamp, .9, r * .55); }
  };
  // 星空：藍の雲の海・天の川・光の帯・輪を持つ惑星・星見の塔と天球の輪
  function farStars(game, mood, env, o = {}) {
    const K = kit(game, mood, env, { cool: 0xa8b0f0, haze: .40, sun: .62, hazeHex: 0x6a68b8, split: o.split }), { CX, CZ, CLOUD_Y: Y, noise, step } = env, { lin, mix, sunAz, rand } = K; K.CX = CX; K.CZ = CZ;
    const cloud = lin(0x5a66b4), dip = lin(0x1e2460), sheen = lin(0x9a7ad0), rock = [lin(0x4a4a86), lin(0x363666)], lid = lin(0x7a80bc), wall = lin(0x7c80c0), roof = lin(0x2c3478), brass = lin(0xc6cae8), L = K.out;
    K.disc([0, 36, 60, 84, 110, 140, 175, 215, 265, 330, 410, 500, 590], 64, (x, z, r) => r > 420 ? Y - 6 : Y - 2 + 6 * noise(x / 19, z / 19) * step(24, 70, r), (x, z, r, y) => { const n = noise(x / 33 - 4, z / 33 + 8); let c = mix(dip, cloud, step(Y - 3, Y + 4, y)); c = mix(c, sheen, step(.55, .88, n) * .65); return mix(c, K.HAZE, step(180, 530, r) * .82); });
    // 空に置く光（夜の間だけ。far-scenery.js の Far lights）
    const R = 455, sky = (az, el, rr = R) => [CX + Math.cos(az) * Math.cos(el) * rr, 10 + Math.sin(el) * rr, CZ + Math.sin(az) * Math.cos(el) * rr];
    const dotAt = (az, el, size, rgb, alpha, halo = 0, rr = R) => K.glow(sky(az, el, rr), -Math.sin(az), Math.cos(az), size, size, rgb, alpha, halo);
    const WHITE = [1, .98, 1], ICE = [.66, .80, 1], VIOLET = [.78, .60, 1], PINK = [1, .66, .88];
    // 天の川：傾いた大きな円に沿って、粒と淡いにじみ
    { const tilt = 58 * Math.PI / 180, turn = sunAz + 1.9, u = [Math.cos(turn), 0, Math.sin(turn)], v = [-Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const at = (t, off) => { const d = [0, 1, 2].map(i => u[i] * Math.cos(t) + v[i] * Math.sin(t) + n[i] * off), l = Math.hypot(...d); return [Math.atan2(d[2], d[0]), Math.asin(d[1] / l)]; };
      for (let i = 0; i < 46; i++) { const t = .10 + i / 46 * 2.95, [az, el] = at(t, (rand() - .5) * .08); if (el > .10) dotAt(az, el, .01, i % 3 ? VIOLET : ICE, .34 + .18 * rand(), 17 + 15 * rand(), R + 4); }
      for (let i = 0; i < 900; i++) { const t = rand() * Math.PI, off = (rand() + rand() + rand() - 1.5) * .17, [az, el] = at(t, off); if (el < .09) continue; const big = rand() < .05; dotAt(az, el, big ? 2.6 : .7 + rand() * 1.1, rand() < .6 ? WHITE : rand() < .5 ? ICE : PINK, .55 + .45 * rand(), big ? 5 : 0); } }
    for (let i = 0; i < 210; i++) { const az = rand() * TAU, el = .09 + Math.pow(rand(), 1.4) * 1.25; dotAt(az, el, .9 + rand() * 1.3, rand() < .7 ? WHITE : ICE, .5 + .5 * rand(), rand() < .06 ? 4.5 : 0); }
    // 光の帯（オーロラ）：下は透明、まん中が明るい縦の布
    const ribbon = (from, to, base, tall, rgb, peak, seed) => { const N = 44; let prev = null; for (let i = 0; i <= N; i++) { const t = i / N, az = sunAz + from + (to - from) * t, fade = Math.sin(Math.PI * t), wave = Math.sin(t * 11 + seed) * .035 + Math.sin(t * 23 + seed * 2) * .016, el = base + wave, h = tall * (.55 + .45 * Math.sin(t * 17 + seed * 3) ** 2);
          const now = [sky(az, el, R + 8), sky(az, el + h * .3, R + 8), sky(az, el + h, R + 8), peak * fade];
          if (prev) for (const [a, b, aa, bb] of [[0, 1, 0, 1], [1, 2, 1, 0]]) { const q = [[prev[a], prev[3] * aa], [now[a], now[3] * aa], [now[b], now[3] * bb], [prev[b], prev[3] * bb]]; for (const k of [0, 1, 2, 0, 2, 3]) { L.lpos.push(...q[k][0]); L.lcol.push(...rgb, q[k][1]); } }
          prev = now; } };
    ribbon(-1.5, .5, .15, .30, [.56, .44, 1], .46, 1); ribbon(-.4, 1.5, .22, .24, [.95, .50, .86], .30, 4); ribbon(1.7, 3.5, .12, .26, [.42, .66, 1], .40, 7);
    // 輪を持つ惑星
    { const az = sunAz - .62, el = .40, p = sky(az, el, R - 6), tx = -Math.sin(az), tz = Math.cos(az), at = (a, b) => [p[0] + tx * a, p[1] + b, p[2] + tz * a], tri = (a, ca, b, cb, c, cc) => { L.lpos.push(...a, ...b, ...c); L.lcol.push(...ca, ...cb, ...cc); };
      const rad = 30, core = [.78, .70, 1, 1], edge = [.40, .34, .82, 1];
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, b = (i + 1) / 36 * TAU; tri(at(-rad * .3, rad * .3), core, at(Math.cos(a) * rad, Math.sin(a) * rad), edge, at(Math.cos(b) * rad, Math.sin(b) * rad), edge); }
      const ring = (a, k) => { const c = Math.cos(.38), s = Math.sin(.38), x = Math.cos(a) * rad * k, y = Math.sin(a) * rad * k * .24; return at(x * c - y * s, x * s + y * c); };
      for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, b = (i + 1) / 48 * TAU; if (Math.sin((a + b) / 2) > 0 && Math.abs(Math.cos((a + b) / 2)) < .62) continue; for (const [k0, k1, col] of [[1.34, 1.66, [.92, .86, 1, .80]], [1.72, 1.90, [.70, .72, 1, .55]]]) { tri(ring(a, k0), col, ring(a, k1), col, ring(b, k1), col); tri(ring(a, k0), col, ring(b, k1), col, ring(b, k0), col); } }
      dotAt(az, el, .01, VIOLET, .5, 66, R + 2); }
    // 目印：星見の塔と、まわりを回る形の 3 つの天球の輪
    { const [x, z] = K.around(sunAz, 268), [fx, fz] = K.toTown(x, z); isle(K, x, z, 8, 30, 52, rock, lid);
      K.lathe(x, z, [[17, 8], [11, 26], [8, 76], [11.5, 80], [11.5, 86]], 12, wall); K.lathe(x, z, [[11.5, 86], [9.6, 95], [5.6, 101], [0, 104]], 12, roof); K.lathe(x, z, [[.9, 104], [.5, 134], [0, 136]], 6, brass);
      K.glow([x + fx * 2, 140, z + fz * 2], -fz, fx, 4, 4, WHITE, 1, 24);
      for (let i = 0; i < 8; i++) K.glow([x + fx * (12 - (i % 2) * .6), 34 + i * 6.2, z + fz * (12 - (i % 2) * .6)], -fz, fx, 1.1, 2.0, i % 2 ? ICE : VIOLET, .9, 2.6);
      for (const [radius_, tilt, turn, y] of [[38, .34, sunAz + .7, 90], [47, -.55, sunAz - .5, 92], [29, 1.05, sunAz + 2.2, 94]]) { const ct = Math.cos(turn), st = Math.sin(turn), at = (a, k, lift) => { const u = Math.cos(a) * k, w = Math.sin(a) * k; return [x + u * ct - w * Math.cos(tilt) * st, y + w * Math.sin(tilt) + lift, z + u * st + w * Math.cos(tilt) * ct]; };
        const N = 56; for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; K.face([at(a, radius_, 0), at(b, radius_, 0), at(b, radius_, 1.3), at(a, radius_, 1.3)], [Math.cos((a + b) / 2), .4, Math.sin((a + b) / 2)], brass);
          const q = [at(a, radius_, 1.3), at(b, radius_, 1.3), at(b, radius_, 1.9), at(a, radius_, 1.9)]; for (const k of [0, 1, 2, 0, 2, 3]) { L.lpos.push(...q[k]); L.lcol.push(...ICE, .9); } }
        const star = at(1.1 + tilt, radius_, 1); K.glow(star, -fz, fx, 2.6, 2.6, PINK, 1, 9); } }
    // 浮き島と塔
    [[.66, 244, 4, 16, 1], [-.72, 262, 20, 20, 1], [1.45, 300, 36, 24, 2], [2.35, 250, 8, 17, 1], [3.10, 322, 30, 27, 2], [-1.60, 292, 14, 22, 1], [-2.45, 262, 26, 18, 1]].forEach(([off, r, top, size, towers]) => { const [x, z] = K.around(sunAz + off, r); isle(K, x, z, top, size, size * 1.5, rock, lid);
      for (let i = 0; i < towers; i++) spire(K, x + i * size * .42, z, top, size * (i ? .7 : 1.1), size * (i ? .12 : .17), size * (i ? .4 : .62), wall, roof, i % 2 ? [.80, .66, 1] : [.66, .80, 1], 8); });
    // 宙に浮く結晶
    for (let i = 0; i < 40; i++) { const a = rand() * TAU, r = 190 + rand() * 180, y = -6 + rand() * 76, s = 2 + rand() * 4.5, [x, z] = K.around(a, r), tint = rand() < .5 ? lin(0x9aaef8) : lin(0xc39af4);
      const top = [x, y + s * 2.1, z], low = [x, y - s * 2.1, z], mid = [[x + s, y, z], [x, y, z + s], [x - s, y, z], [x, y, z - s]];
      for (let k = 0; k < 4; k++) { const p = mid[k], q = mid[(k + 1) % 4], n = [(p[0] + q[0]) / 2 - x, 0, (p[2] + q[2]) / 2 - z], l = Math.hypot(...n) || 1; K.face([p, q, top], [n[0] / l * .7, .7, n[2] / l * .7], tint); K.face([p, q, low], [n[0] / l * .7, -.7, n[2] / l * .7], tint); }
      if (i % 3 === 0) { const [fx, fz] = K.toTown(x, z); K.glow([x + fx * s, y, z + fz * s], -fz, fx, .6, .6, i % 2 ? ICE : VIOLET, .9, s * 2.2); } }
    L.cloudsAt = [[.45, 346, -4, 250, 66, 0, .00005], [-.90, 350, 4, 240, 70, 1, .00005], [1.90, 344, -2, 260, 72, 0, .00005], [2.80, 352, 6, 220, 62, 1, .00005], [-2.10, 346, 0, 250, 68, 0, .00005], [.18, 218, Y + 6, 190, 28, 2, .0010], [-1.20, 214, Y + 6, 190, 26, 2, .0011], [1.15, 222, Y + 7, 180, 26, 2, .0012], [2.55, 230, Y + 6, 190, 28, 2, .0010]].map(([a, ...rest]) => [sunAz + a, ...rest]);
    o.more?.(K); return L;
  }

  // ---- 壁の飾り ----------------------------------------------------------------------------------------------------------
  const DRESS = {
    // 星空：軒から吊った星の灯り
    stars: { max: 72, apart: 3.0, glow: true, paint(s, P, quad, lin) { const chain = lin(0x8088b8), tints = [[lin(0xeaf2ff), lin(0x8fb0ff)], [lin(0xf6ecff), lin(0xb99af8)]], n = 2 + ((hash1(s.x, s.z) * 3) | 0);
      for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * .34 + (hash1(i, s.x) - .5) * .12, len = (s.low ? .45 : .7) + (s.low ? .4 : .8) * hash1(i + s.z, s.x), v = .56 - len, r = .085 + .06 * hash1(i, s.z), [core, rim] = tints[(i + ((s.z * 7) | 0) & 1)];
        quad(P(u - .008, .58, .10), P(u + .008, .58, .10), P(u + .008, v + r, .14), P(u - .008, v + r, .14), chain);
        quad(P(u, v + r * 1.7, .14), P(u + r * .42, v + r * .1, .14), P(u, v - r * 1.5, .14), P(u - r * .42, v + r * .1, .14), core);
        quad(P(u - r * 1.3, v + r * .1, .135), P(u, v + r * .46, .135), P(u + r * 1.3, v + r * .1, .135), P(u, v - r * .26, .135), rim); } } },
  };

  const sunDir = WORLDS.sea.mood.sun.dir;
  const stars = { id: 'stars', glsl: PRE + GLSL.stars + POST, glslHead: HEAD, eaveLights: false, far: farStars, dress: DRESS.stars, tint: [[1, 1, 1], [.72, .72, .80]],
    walls: { rose: 0x6a68b0, terracotta: 0x7a68b8, ochre: 0x5c7cbc, sage: 0x5a62a0, teal: 0x8880c4, stone: 0x666cae }, roofTop: 0x6a7cd0, roofSide: 0x4a509a, wood: 0x8288b4, board: 0x565c88, step: 0x9aa0d0, houseTop: 0x8e94c4, crates: { 0x5f9c6c: 0x8288b4, 0xc2624e: 0x6a6e9c, 0x5b88c2: 0x545886 },
    pillar: [1.25, 2.4], sink: '.40', trim: 0x585c94, ink: 0x07061a, shade: 0x1c1a44, kerb: [.66, .76, 1.0, .96],
    mood: { haze: 0xf2d0e4, skyMid: 0xb4b2ea, skyTop: 0x414a9e, skyLow: 0x8e8cc8, sun: { dir: sunDir, color: 0xffd6d2, intensity: 2.5 }, hemi: { sky: 0xd2d0ff, ground: 0x948cb4, ambient: 2.0 }, exposure: 1.24, glow: 0xffd4ee, motes: 0xffffff },
    night: { haze: 0x4a50a0, skyMid: 0x2c3484, skyTop: 0x1a2058, skyLow: 0x3a4490, sky: 0x9aaaf4, ground: 0x62648e, sunColor: 0xaebcfa, far: [.34, .36, .68], ambient: 3.2, exposure: 1.68, lights: [.52, 1.12], band: { rose: 0xb474d8, gold: 0xe0c4ff, width: [26, 100], height: [5, 24], gain: [.34, .74], out: [.8, 1] } },
    foundation: { stone: [0x5e5ea4, 0x525294, 0x6e6eb4], rock: [0x48488a, 0x3e3e7a, 0x58589a], mist: 0x5060aa, deep: 0x3e4a8c, cool: 0xa8b8f0, walls: [0x4c4c8a, 0x585092, 0x424c86], roofs: [0x4a5898, 0x5a4a94, 0x34448a, 0x6a5aa4] } };
  use(stars);
})();
