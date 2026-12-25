// 試作：難易度ごとに場所が変わる（2026-12-25、docs/TOWN_CLIMB_2026-12-25.md）。?climb=1 のときだけ scenery-option.js が読む。
// いまは 1 段だけ：イージー＝港町（海）→ ノーマル＝密林（樹海の上）。ハードより上はまだ作っていないので密林のまま。
//   * 変えるのは絵だけ。形・当たり・経路・点は同じ。画像・音・モデルのファイルは足さない。
//   * 読み込み直さずに変える：2 つの景色を最初に両方作っておき、町の塗りは 1 つのシェーダーに両方の式を入れて、
//     uClimb（0＝港町・1＝密林）の境目を足元から上へ動かす。0 と 1 のときは片方の式しか計算しない。
//   * 部品（塗りの式・色・遠景・壁の飾り）は town-worlds.js の港町と密林。ここでは、昇っていくとつながって見えるように描き足す：
//     港町の奥に雲をかぶった高い山（次の行き先）、密林の外に湖と山なみ。
//   * 場所が変わる理由は「次の夜は、次の場所へ運ばれる」。輸送機の場面（海 → 山の森 → 霧 → 樹海）は climb-scene.js。
(() => {
  const parts = window.skyWorldParts; if (!parts) return;
  const { WORLDS, dress } = parts, AMBIENT = 3.5;   // dawn-clock.js の夜の環境光（密林は決めていないので、その値を明示する）

  // ---- 遠景に描き足す物 --------------------------------------------------------------------------------------------------
  const hh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // 尾根と谷のある山（far-lands.js の peak と同じ形の作り）。中心から 424 m（空の内側）まで
  const peak = (E, { CX, CZ, CLOUD_Y }, az, r, H, W, o = {}) => {
    const { K = 4, s = Math.round(az * 97 + r), snow = .62, carve = .19, low, rock, snowC, deep = .52, base = CLOUD_Y } = o, { mix, scale, lit, soft, SUN, HAZE, radius } = E;
    const x0 = CX + Math.cos(az) * r, z0 = CZ + Math.sin(az) * r, T = [0, .09, .21, .37, .57, .79, 1], N = 2 * K + 1, ca = Math.cos(az), sa = Math.sin(az);
    const lines = Array.from({ length: N }, (_, i) => {
      const ridge = i % 2 === 0, a = (i / (N - 1) - .5) * 3.3 + (i && i < N - 1 ? (hh(i, s) - .5) * .34 : 0), w = W * (.84 + .34 * hh(i + 9, s)), bend = (hh(i + 31, s) - .5) * .7, shoulder = ridge ? .16 * hh(i + 17, s) : 0, at = .24 + .3 * hh(i + 23, s);
      return T.map((t, j) => {
        const wob = hh(i * 13 + j, s + 5) - .5, mid = Math.sin(Math.PI * t);
        const h = Math.pow(1 - t, 1.12) + (ridge ? .10 * wob * mid + shoulder * Math.exp(-(((t - at) / .11) ** 2)) * (1 - t) : -carve * Math.sin(Math.PI * Math.pow(t, .68)) * (.6 + .8 * hh(i, s + 3)));
        const aa = a + (wob * .26 + bend * t) * mid, q = w * t * (ridge ? 1.03 : .92), f = Math.cos(aa) * q * deep, g = Math.sin(aa) * q, px = x0 - ca * f - sa * g, pz = z0 - sa * f + ca * g, k = Math.min(1, 424 / radius(px, pz));
        return [CX + (px - CX) * k, base - 5 + H * Math.max(0, h), CZ + (pz - CZ) * k];
      });
    });
    const core = [x0 + ca * W * .2, base - H * .3, z0 + sa * W * .2];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < T.length - 1; j++) {
      const a = lines[i][j], b = lines[i][j + 1], c = lines[i + 1][j + 1], d = lines[i + 1][j];
      for (const [t, k] of [[[a, b, c], 0], [[a, c, d], 1]]) {
        if (j === 0 && k === 1) continue;
        const f = ((t[0][1] + t[1][1] + t[2][1]) / 3 - base + 5) / H, line = snow + .17 * (hh(i * 7 + j, s + k) - .5), u = [0, 1, 2].map(q => t[1][q] - t[0][q]), v = [0, 1, 2].map(q => t[2][q] - t[0][q]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
        if (n[0] * (t[0][0] - core[0]) + n[1] * (t[0][1] - core[1]) + n[2] * (t[0][2] - core[2]) < 0) n = n.map(q => -q);
        const own = f > line ? snowC : f < (o.tree ?? .24) + .1 * hh(i, s + 40) ? low : scale(rock, .88 + .24 * hh(i * 5 + j, s + k + 50)), w = lit(n, own, radius(t[0][0], t[0][2])), sun = Math.max(0, n[0] * SUN[0] + n[2] * SUN[2]);
        const cc = t.map(q => mix(scale(w, .78 + .5 * sun), HAZE, Math.min(.92, .62 * Math.exp(-(q[1] - base) / 26) + (o.haze ?? .1)))); soft(t[0], cc[0], t[1], cc[1], t[2], cc[2]);
      }
    }
  };
  // 港町：奥に、雲をかぶった高い山（中腹は森・頂は雪）。逃げ切ると、ここへ昇る
  const moreSea = env => E => { const { lin, sunAz: s } = E, Y = env.CLOUD_Y, low = lin(0x3f8a4e), rock = lin(0x6f86a0), snowC = lin(0xf2f7ff), P = (...a) => peak(E, env, ...a);
    P(s + .60, 372, 292, 205, { s: 41, low, rock, snowC, snow: .60, tree: .40, haze: .16, K: 5 }); P(s + 1.02, 384, 150, 130, { s: 12, low, rock, snowC, snow: 9, tree: .62, haze: .24 }); P(s + .20, 392, 128, 110, { s: 77, low, rock, snowC, snow: 9, tree: .62, haze: .28 });
    // 山のふもとは森の丘（輸送機の場面で、海の次に機体の下へ来る。密林の樹海と同じ緑）
    { const leaf = [0x2f6b2c, 0x4b8a35, 0x1f5230, 0x74a545].map(lin), sand = lin(0xe7d6b0); for (const [a, r, size, h, k] of [[.60, 318, 58, 34, 0], [.38, 300, 46, 22, 1], [.84, 304, 50, 26, 2], [.50, 262, 34, 13, 3], [.72, 268, 30, 11, 1], [.20, 322, 40, 18, 2], [1.02, 326, 42, 20, 0]]) { const x = env.CX + Math.cos(s + a) * r, z = env.CZ + Math.sin(s + a) * r; E.hill(x, z, size, [[1.1, Y + .3, sand], [.96, Y + 3, leaf[2]], [.7, Y + h * .6, leaf[k]], [.34, Y + h * .94, leaf[(k + 1) % 4]], [0, Y + h, leaf[3]]], 12, .34); } }
    E.out.cloudsAt = [[.50, 330, 78, 190, 72, 0, .00005], [.74, 326, 92, 210, 78, 1, .00005], [.62, 322, 70, 170, 44, 1, .00005], [1.75, 360, Y + 6, 230, 86, 0, .00005], [-1.15, 356, Y + 8, 210, 74, 1, .00005], [-2.3, 350, Y + 6, 230, 92, 0, .00005], [2.7, 354, Y + 8, 200, 70, 1, .00005], [.55, 300, Y + 30, 220, 26, 2, .0008], [1.1, 300, Y + 44, 200, 24, 2, .0008]].map(([a, ...rest]) => [s + a, ...rest]); };
  // 密林：石の都の外に湖と山なみ。樹海の上に霧の帯（下にあった海からは、もう遠い）
  const moreRuins = env => E => { const { lin, sunAz: s } = E, Y = env.CLOUD_Y, low = lin(0x3f7f3a), rock = lin(0x5c7f5a), snowC = lin(0xeaf4f0);
    for (const [off, H, W, k] of [[.36, 205, 120, 5], [1.05, 262, 150, 9], [1.85, 190, 120, 3], [2.6, 240, 140, 7], [-.62, 226, 130, 2], [-1.35, 176, 110, 8], [-2.2, 230, 135, 4]]) peak(E, env, s + off, 384, H, W, { s: k * 17, low, rock, snowC, snow: 9, tree: .66, haze: .16 });
    E.out.cloudsAt = [[.34, 344, 74, 230, 84, 0, .00005], [1.0, 340, 82, 260, 92, 1, .00005], [1.8, 344, 70, 230, 80, 0, .00005], [2.6, 344, 84, 250, 90, 1, .00005], [-.64, 342, 80, 240, 86, 0, .00005], [-1.4, 344, 72, 230, 80, 1, .00005], [-2.3, 344, 82, 250, 90, 0, .00005],
      [.16, 226, Y + 3, 190, 26, 2, .0011], [-.5, 214, Y + 4, 170, 24, 2, .0012], [1.0, 204, Y + 3, 170, 26, 2, .0012], [-1.3, 206, Y + 4, 190, 28, 2, .0011], [2.3, 236, Y + 4, 190, 28, 2, .0011], [.7, 320, Y + 40, 260, 34, 2, .0008], [-.9, 320, Y + 46, 260, 34, 2, .0008], [1.6, 320, Y + 42, 250, 32, 2, .0008]].map(([a, ...rest]) => [s + a, ...rest]); };

  // ---- 2 つの景色。朝の空は「日の出」がそろって見えるように、金〜桃色の地平へ寄せた ----------------------------------------
  const sea = { ...WORLDS.sea,
    mood: { ...WORLDS.sea.mood, haze: 0xffd2ae, skyMid: 0xcfe0ea, skyTop: 0x3f95de },
    night: { ...WORLDS.sea.night, band: { rose: 0xf0705c, gold: 0xffa860, width: [26, 96], height: [5, 20], gain: [.30, .46], out: [.72, 1] } } };
  const ruins = { ...WORLDS.ruins,
    mood: { ...WORLDS.ruins.mood, haze: 0xffe2a0, skyMid: 0xd8e2b4, skyTop: 0x4aa0a2, skyLow: 0x9ab884 },
    night: { ...WORLDS.ruins.night, ambient: AMBIENT, band: { rose: 0xc88a3a, gold: 0xffc860, width: [26, 96], height: [5, 20], gain: [.28, .42], out: [.72, 1] } } };
  // far-scenery.js の buildLands（夜と朝の 2 色を頂点に持つ遠景）が受け取る形にする
  const landsOf = (world, options, cloud) => (game, mood, env) => {
    const m = world.far(game, mood, env, { split: true, ...options, more: options.more(env) }), t = world.night.far, night = list => list.map((v, i) => v * t[i % 3]), sunAz = Math.atan2(mood.sun.dir[2], mood.sun.dir[0]);
    const lin = hex => { const c = new game.Geom.Basic({ color: hex }).color; return [c.r, c.g, c.b]; }, tone = { day: lin(cloud.day), night: lin(cloud.night) };
    return { sea: { pos: m.seaPos, day: m.seaCol, night: night(m.seaCol), index: Array.from({ length: m.seaPos.length / 3 }, (_, i) => i), leaves: !!options.leaves }, pos: m.pos, col: m.col, night: night(m.col), lpos: m.lpos, lcol: m.lcol,
      cloudsAt: m.cloudsAt, cloudShade: () => tone, shade: { day: lin(cloud.shade), night: lin(cloud.nightShade) }, parts: {}, mills: [], moonAz: sunAz + Math.PI + .03, sunAz, peak: [0, 0, 0], houses: 0, lamps: m.lpos.length / 9, landmarks: 1 };
  };
  const STAGES = [
    { id: 'sea', name: '港町', level: 'イージー', world: sea, lands: landsOf(sea, { more: moreSea }, { day: 0xffffff, shade: 0xb9cfe8, night: 0x7f9cd0, nightShade: 0x2f4c86 }) },
    { id: 'ruins', name: '密林', level: 'ノーマル', world: ruins, lands: landsOf(ruins, { more: moreRuins, leaves: true, lake: 0x1f86a6, mesas: { n: 7, from: .72, span: 5.0, wob: .3, r: 318 } }, { day: 0xf6fbf0, shade: 0xb4cdbb, night: 0x7fb0a4, nightShade: 0x2a5a58 }) },
  ];

  // ---- 町の塗り：2 つの式を 1 つに。境目は足元から上へ、苔が先に這い上がる --------------------------------------------------
  const uniforms = { uClimb: { value: 0 } };
  const AT = `
    uniform float uClimb;
    float climbHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float climbNoise(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0., 1.);
      return mix(mix(mix(climbHash(i), climbHash(i + e.yxx), f.x), mix(climbHash(i + e.xyx), climbHash(i + e.yyx), f.x), f.y),
                 mix(mix(climbHash(i + e.xxy), climbHash(i + e.yxy), f.x), mix(climbHash(i + e.xyy), climbHash(i + e.yyy), f.x), f.y), f.z);
    }
    // x：昇った先の塗りの濃さ・y：境目のすぐ上（苔が先に出る所）
    vec2 climbAt(vec3 p) {
      float d = mix(-20., 25., uClimb) - p.y + 5.5 * climbNoise(p * vec3(.40, .28, .40)) + 1.8 * climbNoise(p * vec3(1.7, 1.1, 1.7)) - 3.6, on = smoothstep(-.1, 1.1, d);
      return vec2(on, smoothstep(-4.2, -.4, d) * (1. - on));
    }
`;
  const body = glsl => glsl.replace('vec3 worldGlow = vec3(0.);', ''), swap = glsl => glsl.replace(/vTownPalette/g, 'vTownNext');
  const glsl = `
    vec3 worldGlow = vec3(0.), climbBase = diffuseColor.rgb, climbFrom = climbBase;
    if (uClimb < 1.) { ${body(sea.glsl)}
      climbFrom = diffuseColor.rgb; }
    if (uClimb > 0.) { diffuseColor.rgb = climbBase; ${swap(body(ruins.glsl))}
      if (uClimb < 1.) {
        vec2 k = climbAt(vTownPos); float sat = max(climbBase.r, max(climbBase.g, climbBase.b)) - min(climbBase.r, min(climbBase.g, climbBase.b)), cue = vTownNext.a > .01 ? 0. : max(townVivid, step(.5, sat));
        float moss = smoothstep(.40, .58, climbNoise(vTownPos * vec3(2.1, 1.3, 2.1))) * k.y * (1. - cue);
        diffuseColor.rgb = mix(mix(climbFrom, diffuseColor.rgb, k.x), vec3(.085, .20, .035) * (.7 + .8 * climbNoise(vTownPos * 6.)), moss * .92);
      } }
  `;
  const v3 = k => `vec3(${k.slice(0, 3).map(v => v.toFixed(3)).join(', ')})`;
  let shown = 0;
  window.skyWorld = { ...sea, id: 'climb', next: ruins, uniforms, glsl, glslHead: sea.glslHead + 'varying vec4 vTownNext;' + AT, sink: `mix(${sea.sink}, ${ruins.sink}, uClimb)`,
    kerbGlsl: [`mix(${v3(sea.kerb)}, ${v3(ruins.kerb)}, uClimb)`, `mix(${sea.kerb[3].toFixed(2)}, ${ruins.kerb[3].toFixed(2)}, uClimb)`], get pillar() { return STAGES[shown].world.pillar; } };

  // ---- 切り替え ------------------------------------------------------------------------------------------------------------
  const clamp = v => Math.min(1, Math.max(0, v)), lerp = (a, b, k) => a + (b - a) * k, SCALAR = new Set(['ambient', 'exposure', 'sunIntensity']);
  const hex = (a, b, k) => [16, 8, 0].reduce((sum, s) => sum + (Math.round(lerp(a >> s & 255, b >> s & 255, k)) << s), 0);
  const between = (key, a, b, k) => k <= 0 ? a : k >= 1 ? b : Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(q => [q, between(q, a[q], b[q], k)])) : SCALAR.has(key) ? lerp(a, b, k) : hex(a, b, k);
  const endOf = m => ({ haze: m.haze, skyMid: m.skyMid, skyTop: m.skyTop, skyLow: m.skyLow, sunColor: m.sun.color, sunIntensity: m.sun.intensity, sky: m.hemi.sky, ground: m.hemi.ground, ambient: m.hemi.ambient, exposure: m.exposure });
  const small = [], dresses = []; let adopted = false, k0 = 0, dressP = 1, eave = null, eaveAt = 0;

  // 空と光（dawn-clock.js の夜と朝の表）と、塗りのシェーダーを通らない小物の色。k：0＝港町・1＝密林
  function mix(k) {
    k0 = k = clamp(k); const clock = window.skyDawnClock;
    if (clock) { for (const key in sea.night) clock.pre[key] = between(key, sea.night[key], ruins.night[key], k); const a = endOf(sea.mood), b = endOf(ruins.mood); for (const key in a) clock.end[key] = between(key, a[key], b[key], k); clock.refresh(); }
    for (const s of small) s.color.copy(s.from).lerp(s.to, k);
    if (eave) eave(eaveAt * (1 - k));
  }
  // 町の塗りの境目
  function paint(k) { uniforms.uClimb.value = clamp(k); dresses.forEach((d, i) => { d.mesh.visible = i ? k > 0 : k < 1; }); }
  // 町の外（遠景と土台）。1 つだけ出す
  function outside(index) {
    shown = index;
    STAGES.forEach((s, i) => { for (const key in s.groups) s.groups[key].visible = i === index; });
    for (const key of ['skyFarScenery', 'skyTownFoundation']) if (STAGES[index][key]) window[key] = STAGES[index][key];
    window.skyDawnClock?.refresh();
  }
  function set(index) { paint(index); outside(index); mix(index); for (const s of STAGES) shift(s, 0, 0); }
  // 町の外を水平にずらす（輸送機の場面で、景色のほうを後ろへ流す）
  const shift = (stage, x, z) => { const g = stage.groups.skyFarScenery; if (g && (g.position.x !== x || g.position.z !== z)) { g.position.set(x, 0, z); g.updateMatrixWorld(true); } };
  const stageOf = id => (id === 'easy' ? 0 : 1);
  for (const s of STAGES) { s.groups = {}; s.mood = s.world.mood; }

  // 遠景・土台を作る所（far-scenery.js・town-foundation.js）が呼ぶ：景色ごとに 1 回ずつ、別の入れ物へ作る。今の景色を最後に作る
  function each(key, make) {
    const g = window.__skyInternals, own = window.skyWorld;
    for (const [i, s] of [...STAGES.entries()].reverse()) {
      const group = new g.Geom.Group(); group.name = `Climb ${s.id} ${key}`; g.ue.add(group);
      window.skyWorld = s.world; s.mood = i ? { ...window.skyMood, ...s.world.mood } : window.skyMood;
      try { make(s, group); } finally { window.skyWorld = own; }
      s[key] = window[key]; s.groups[key] = group;
    }
    outside(shown);
  }

  // 遠景は progress() で夜と朝の色を混ぜる。塗り直しの合図（refresh・setFrozen）の直後は −1 が返り、夜の色で描かれるので、止めた値か直前の値を返す
  const steady = clock => { const own = clock.progress, hold = clock.setFrozen; let last = 1; clock.progress = () => { const p = own(); return p < 0 ? last : (last = p); }; clock.setFrozen = p => { if (p !== null) last = p; hold(p); }; };

  const api = window.skyClimb = { stages: STAGES, uniforms, each, set, mix, paint, outside, shift, stageOf, get dresses() { return dresses.map(d => d.mesh); }, get stage() { return shown; }, get mixed() { return k0; }, ready: false };

  // 塗りのシェーダーを通らない物（1 つだけの木箱・板・手すり・輪郭線・接地影・光の粒）の色を、両方の色で覚える
  function adopt(game) {
    const Color = game.ue.fog.color.constructor, pairs = new Map([[sea.trim, ruins.trim], [sea.board, ruins.board], ...Object.keys(sea.crates).map(q => [sea.crates[q], ruins.crates[q]])]), seen = new Set();
    const add = (color, a, b) => small.push({ color, from: new Color(a), to: new Color(b) });
    game.ue.traverse(o => { const m = o.material; if (!m || Array.isArray(m) || seen.has(m) || !m.color) return; seen.add(m);
      if (o.name === 'Ink outline') add(m.color, sea.ink, ruins.ink); else if (o.name === 'Contact shadow') add(m.color, sea.shade, ruins.shade); else if (o.name === 'Dust motes') add(m.color, sea.mood.motes, ruins.mood.motes);
      else if (!m.transparent && !o.geometry?.attributes?.aTownPalette && pairs.has(m.color.getHex())) add(m.color, m.color.getHex(), pairs.get(m.color.getHex())); });
  }
  // 壁の飾り：港町の花と、密林のつる草。境目が通った所から入れ替わる
  function plant(game) {
    STAGES.forEach((s, i) => {
      const d = dress(game, s.world); d.tint = s.world.tint; d.mesh.name = 'World dress ' + s.id;
      d.material.onBeforeCompile = shader => { Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vClimb;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvClimb = position;');
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec3 vClimb; ${AT}\nvoid main() {\nif (uClimb > 0. && uClimb < 1. && ${i ? 'climbAt(vClimb).x < .5' : 'climbAt(vClimb).x >= .5'}) discard;`); };
      d.material.customProgramCacheKey = () => 'sky-climb-dress-' + i; game.ue.add(d.mesh); dresses.push(d);
    });
    window.skyWorldTint = p => { dressP = p; for (const d of dresses) d.material.color.setRGB(...d.tint[0].map((v, i) => v + (d.tint[1][i] - v) * p)); };
    window.skyWorldInfo = { id: 'climb', sites: dresses[0].sites, triangles: dresses.reduce((n, d) => n + d.triangles, 0), mesh: dresses[0].mesh };
  }
  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals; if (++tries > 600) return clearInterval(timer);
    if (!game?.ue || !game.Geom || !window.skyWallSites || !window.skyLookInfo || !window.skyDawnClock || !STAGES[0].skyFarScenery || !STAGES[0].skyTownFoundation || !window.skyInkOutline || !window.skyContactShadow || !window.skyEaveLights || !window.skyStartReadiness?.ready) return;
    clearInterval(timer);
    try {
      if (!adopted) { adopted = true; adopt(game); }
      plant(game); steady(window.skyDawnClock);
      { const lights = window.skyEaveLights, own = lights.set.bind(lights); eave = own; lights.set = k => { eaveAt = k; own(k * (1 - k0)); }; }   // 軒先の灯籠は港町だけ（密林の壁はつる草）
      if (window.skyDawn?.themed !== false && window.skyDawn?.nightName) { const own = window.skyDawn.nightName; window.skyDawn.nightName = id => (id === 'easy' || id === 'normal' ? STAGES[stageOf(id)].name : own(id)); }   // 降り立ったときの 1 行に、場所の名前
      api.ready = true; set(stageOf(window.skyChallenge?.id));
      document.dispatchEvent(new CustomEvent('sky-climb-ready'));
    } catch (error) { console.warn('town climb skipped', error); }
  }, 100);
  // 難易度を選んだとき・ランが始まったとき（challenge-difficulty.js の begin も同じ合図を出す）
  document.addEventListener('sky-difficulty-change', () => { if (window.skyChallenge) set(stageOf(window.skyChallenge.id)); });
})();
