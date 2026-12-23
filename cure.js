// ?eras=cure（12/23、docs/TOWN_ERAS_2026-12-23.md の 5 章）：ウイルスに覆われた町へ薬を背負って降り、走った所から町が浄化される試作。
//   町は 1 つ（今の町のまま・無傷）。その上に、黒い根・染み・色の抜けを重ねて描き、走った跡からの距離で剥がす。
//     map   … 走った跡までの距離（XZ、128×64 の小さな絵 1 枚。値 ×48 m）
//     reach … 薬が届いている距離。走ってすぐ 4.5 m、鐘（30・60・90 秒）ごとに外へ染み広がる
//     sky   … 黒い霧の濃さ（空・もや・遠景・遠くの根）。鐘ごとに薄れる
//     dark  … 追い出されたウイルスが、残った追手に集まった濃さ。鐘ごとに濃くなる
//   絵と浄化率の表示だけ。当たり・経路・追手の動き・点・順位は変えない。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('eras') !== 'cure' || /canyon|temple/.test(location.pathname)) return;
  const NX = 128, NZ = 64, SPAN = 48, X0 = -80, Z0 = -46, W = 160, D = 80;   // 絵 1 目 1.25 m
  const BELLS = [30, 60, 90], REACH = [4.5, 9, 17, 30], SKY = [1, .72, .40, .06], DARK = [.10, .40, .72, 1], SPREAD = 2.8, CELL = 8;
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const U = { cureMap: { value: null }, cureBox: { value: [X0, Z0, 1 / W, 1 / D] }, cureReach: { value: 0 }, curePulse: { value: 0 }, cureFar: { value: 1 }, cureDark: { value: DARK[0] } };

  // ---- 町の塗りの上に重ねる（look-pass.js が、夜の色と朝日の前に差し込む） ----
  const head = `
    uniform sampler2D cureMap; uniform vec4 cureBox; uniform float cureReach, curePulse;
    float cureAt(vec2 p) { return texture2D(cureMap, (p - cureBox.xy) * cureBox.zw).r * ${SPAN.toFixed(1)} - cureReach; }
`;
  const town = `
        vec3 cureGlow = vec3(0.);
        { float cD = cureAt(vTownPos.xz);
          if (cD > -3.) {
            float n0 = plasterNoise(vTownPos.xz * .55 + vTownPos.y * .41), n1 = plasterNoise(vTownPos.xz * 2.3 - vTownPos.y * 1.1), cE = cD + 3.2 * (n0 - .5) + 1.1 * (n1 - .5);
            vec3 cC = diffuseColor.rgb, cN = normalize(cross(dFdx(vTownPos), dFdy(vTownPos)));
            float cL = dot(cC, vec3(.2126, .7152, .0722)), cS = max(cC.r, max(cC.g, cC.b)) - min(cC.r, min(cC.g, cC.b));
            float cue = vTownPalette.a > .01 ? 0. : smoothstep(.16, .26, cS), inf = smoothstep(-.3, .3, cE) * (1. - cue), deep = smoothstep(0., 5., cE);   // 目印の色には掛けない
            if (inf > 0.) {
              vec3 sick = mix(vec3(cL), cC, .30) * vec3(.84, .87, .94);
              if (cN.y > .7) {                                                                       // 足場の上：色が抜けるだけ。暗くせず、壁との差を広げる
                vec2 g = vTownPos.xz; float v = abs(plasterNoise(g * .34 + 3.) - .5), f = fwidth(v);
                sick = mix(vec3(cL), cC, .5) * vec3(.99, 1.02, 1.10); sick *= 1.14 - .26 * deep * (1. - smoothstep(.006, .014 + f, v)) * smoothstep(.50, .66, plasterNoise(g * .2 + 17.));
              } else {                                                                               // 壁：黒い染みと、這い上がる根
                vec2 w = vec2(vTownPos.x + vTownPos.z, vTownPos.y);
                sick *= mix(.90, .68, deep * smoothstep(.44, .74, plasterNoise(vec2(w.x * .55, w.y * .16 + 2.)) + .22 * (n1 - .5)));
                float bend = w.x + .55 * (plasterNoise(vec2(w.y * .55, 3.)) - .5) + .16 * sin(w.y * 2.1), low = vTownBand.y > vTownBand.x ? smoothstep(9., 1., vTownPos.y - vTownBand.x + 7. * (1. - plasterNoise(vec2(w.x * .28, 9.))) - 2.) : .7;
                float a1 = abs(plasterNoise(vec2(bend * .62, w.y * .10)) - .5), a2 = abs(plasterNoise(vec2(bend * 1.9 + w.y * .5, w.y * .34 + 4.)) - .5), grow = .15 + .85 * deep;   // 縁に近いほど細い＝枯れて縮む
                float root = max(1. - smoothstep(.026 * grow, .026 * grow + .014 + fwidth(a1), a1), .9 * (1. - smoothstep(.020 * grow, .020 * grow + .016 + fwidth(a2), a2)) * smoothstep(.25, .6, low)) * smoothstep(.05, .35, low) * smoothstep(0., .8, cE);
                sick = mix(sick, vec3(.066, .050, .074) + vec3(.060, .030, .055) * smoothstep(.022, 0., a1), root * .90);
              }
              diffuseColor.rgb = mix(cC, sick, inf);
            }
            float rim = exp(-abs(cE) * 4.) * (1. - cue);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(cL) * .8 + .06, rim * .45);                  // 枯れた根の灰
            cureGlow = vec3(.50, .92, 1.) * rim * (.05 + .75 * curePulse);                             // 鐘で染み広がる間だけ、縁が薬の色に光る
          } }
`;
  // ---- 追手：細い根 → 全身の黒 → 胸の核（character-look.js が服・傷の塗りの後に差し込む） ----
  const chaserHead = 'uniform float cureDark;\n';
  const chaser = `
#ifdef USE_MAP
  { vec3 b = vLookBind; float v = abs( lookNoise( b.xy * 9. + b.z * 7. + 3.3 ) - .5 ), f = fwidth( v ), k = cureDark;
    float vein = ( 1. - smoothstep( .012 + .09 * k * k, .030 + .10 * k * k + f, v ) ) * ( .5 + .45 * k );
    vec3 ink = mix( vec3( 1. ), vec3( .34, .28, .38 ), k ) * ( 1. - vein );
    diffuseColor.rgb *= ink; sampledDiffuseColor.rgb *= ink;                              // 自分で光る分（emissivemap）にも同じだけ掛ける
  }
#endif`;
  const chaserGlow = `
  { vec3 b = vLookBind; float d = length( ( b - vec3( 0., 1.33, .10 ) ) * vec3( 1., .85, .8 ) ), k = smoothstep( .5, 1., cureDark );
    totalEmissiveRadiance += vec3( 1., .045, .12 ) * k * ( 1.5 * ( 1. - smoothstep( .035, .075, d + .05 * lookNoise( b.xy * 38. ) ) ) + .22 * exp( -d * 9. ) ); }`;

  // ---- まとめ描きに入らない木箱・板：色を抜いて沈めるだけ（look-pass.js から） ----
  const coat = material => {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = function (s, r) { before?.call(this, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = 'varying vec3 vCurePos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCurePos = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = 'varying vec3 vCurePos;\n' + head + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(l), diffuseColor.rgb, .25) * vec3(.80, .82, .90), smoothstep(-.8, .8, cureAt(vCurePos.xz) + .7 * sin(vCurePos.y * 2.3 + vCurePos.x * 1.7))); }'); };
    material.customProgramCacheKey = () => key() + '|cure-coat'; material.needsUpdate = true; return material; };

  // ---- 走った跡 ----
  const near = new Float32Array(NX * NZ).fill(SPAN), shown = new Float32Array(NX * NZ).fill(SPAN), bytes = new Uint8Array(NX * NZ).fill(255);
  let texture = null, last = null, cells = null, visited = new Set(), clock = 0, prev = 0, reachNow = 0, level = 0, lost = 0, wonAt = 0, pushAt = 0, settled = true, startT = -1;
  const api = window.skyCure = { uniforms: U, head, town, coat, chaserHead, chaser, chaserGlow, BELLS, REACH,
    // 空：黒い霧の夜（薄れると、今までの夜明けの町の空に戻る）
    night: { haze: 0x453f4d, skyMid: 0x37344a, skyTop: 0x323246, skyLow: 0x3a3546, sky: 0xa6a6bc, ground: 0x7c7480, sunColor: 0x9ea0b8, glow: .12 },
    end: { haze: 0x8d8390, skyMid: 0x777488, skyTop: 0x5c6078, skyLow: 0x6e6874 },
    lamp: () => Math.max(prevMode === 'play' ? 0 : .02, smooth((1 - U.cureFar.value - .35) / .5)),   // .02：ホームで 1 回描いて GPU へ送り終える（ランの途中で送ると止まる）
                                                  // 遠くの窓と軒先の灯り：霧が薄れたらともる
    get level() { return level; }, get reach() { return U.cureReach.value; }, get visited() { return visited.size; }, get cells() { return cells?.size || 0; },
    rate: () => cells?.size ? Math.min(100, Math.round(visited.size / cells.size * 100)) : 0, visit, reset, near, flush: () => { for (let k = 0; k < near.length; k++) { shown[k] = near[k]; bytes[k] = Math.min(255, near[k] / SPAN * 255 + .5); } texture.needsUpdate = true; }, box: { X0, Z0, W, D, NX, NZ }, hold: null };
  const cellOf = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  function reset() { near.fill(SPAN); shown.fill(SPAN); visited = new Set(); last = null; lost = wonAt = 0; level = 0; settled = false; startT = -1; }
  function visit(x, z) {
    const key = cellOf(x, z); if (cells?.has(key)) visited.add(key);
    const steps = last ? Math.min(12, Math.ceil(Math.hypot(x - last.x, z - last.z) / 1.2)) : 1, from = last || { x, z };
    for (let s = 1; s <= steps; s++) { const px = from.x + (x - from.x) * s / steps, pz = from.z + (z - from.z) * s / steps;
      for (let j = 0; j < NZ; j++) { const dz = Z0 + (j + .5) * D / NZ - pz, dz2 = dz * dz; if (dz2 > SPAN * SPAN) continue; for (let i = 0, k = j * NX; i < NX; i++, k++) { const dx = X0 + (i + .5) * W / NX - px, d2 = dx * dx + dz2; if (d2 < near[k] * near[k]) near[k] = Math.sqrt(d2); } } }
    last = { x, z }; settled = false;
  }
  function push(dt) { // 絵は 15 Hz で、跡へなめらかに寄せて送る（8 KB）
    if (settled || !texture) return; let moving = false; const step = 14 * dt;
    for (let k = 0; k < near.length; k++) { const a = shown[k], b = near[k]; if (a === b) continue; const v = a - b > step ? a - step : b; shown[k] = v; if (v !== b) moving = true; bytes[k] = Math.min(255, v / SPAN * 255 + .5); }
    texture.needsUpdate = true; settled = !moving;
  }

  // ---- 追い出された黒い物が、近くの追手へ飛び込む（鐘の間だけ動く 1 メッシュ） ----
  const N = 72; let motes = null, flight = null;
  function buildMotes(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom, geometry = new BufferGeometry(), at = new Float32Attribute(new Float32Array(N * 9), 3); at.usage = 35048; geometry.setAttribute('position', at);
    const material = new Basic({ color: 0x0d0710, fog: false }); material.side = 2; const mesh = new Mesh(geometry, material); mesh.name = 'Cure motes'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; game.ue.add(mesh);
    let sent = false; mesh.onAfterRender = () => { if (!sent) { sent = true; mesh.visible = false; } }; motes = { mesh, at };
  }
  const seeded = i => { const v = Math.sin(i * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
  function launch(game) {
    const p = game.c.pos, hunters = game.Jt.filter(e => !e.dead && !e.remove).map(e => ({ e, d: Math.hypot(e.pos.x - p.x, e.pos.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, 4).map(o => o.e); if (!hunters.length || !motes) return;
    flight = { t: 0, bits: Array.from({ length: N }, (_, i) => { const a = seeded(i) * 6.283, r = 3 + 9 * seeded(i + 200); return { x: p.x + Math.cos(a) * r, y: p.y + .2 + 2.6 * seeded(i + 400), z: p.z + Math.sin(a) * r, to: hunters[i % hunters.length], wait: .55 * seeded(i + 600), size: .07 + .13 * seeded(i + 800), spin: seeded(i + 900) * 6 }; }) };
    motes.mesh.visible = true;
  }
  function fly(dt) {
    if (!flight) return; flight.t += dt; const a = motes.at.array; let live = 0;
    flight.bits.forEach((b, i) => { const t = (flight.t - b.wait) / 1.25, o = i * 9; if (t <= 0 || t >= 1 || b.to.dead || b.to.remove) { a.fill(0, o, o + 9); if (t <= 0) live++; return; } live++;
      const k = t * t * (1.6 - .6 * t), q = b.to.pos, x = b.x + (q.x - b.x) * k, z = b.z + (q.z - b.z) * k, y = b.y + (q.y + 1.2 - b.y) * k + 2.2 * Math.sin(Math.PI * t), s = b.size * (1 - .5 * t), w = b.spin + t * 9;
      a[o] = x + Math.cos(w) * s; a[o + 1] = y + Math.sin(w) * s; a[o + 2] = z; a[o + 3] = x - Math.sin(w) * s; a[o + 4] = y; a[o + 5] = z + Math.cos(w) * s; a[o + 6] = x - Math.cos(w) * s; a[o + 7] = y - Math.sin(w) * s * 1.4; a[o + 8] = z - Math.sin(w) * s; });
    motes.at.needsUpdate = true; if (!live) { flight = null; motes.mesh.visible = false; }
  }

  // ---- 遠くの根：雲の下から城と村へ伸びる。霧が薄れると沈む（頂点の計算だけ） ----
  function buildRoots(game, mood) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom, CX = -4, CZ = -6, sunAz = Math.atan2(mood.sun.dir[2], mood.sun.dir[0]), pos = [], seed = []; let n = 1; const rand = () => seeded(n++ * 3.7);
    const tendril = (x, z, a, len, h, w) => { const S = 10, K = 5, id = rand(), px = i => { const t = i / S; return [x + Math.cos(a) * len * t, -42 + (h + 42) * Math.sin(Math.min(1, t * 1.15) * 1.75) + 3 * Math.sin(t * 9 + x), z + Math.sin(a) * len * t + Math.sin(t * 5 + z) * w]; }, r = i => w * Math.pow(1 - i / S, .8) + .12;
      const at = (i, u) => { const c = px(i), v = u / K * 6.2832; return [c[0] - Math.sin(a) * Math.cos(v) * r(i), c[1] + Math.sin(v) * r(i), c[2] + Math.cos(a) * Math.cos(v) * r(i)]; };
      for (let i = 0; i < S; i++) for (let u = 0; u < K; u++) { const A = at(i, u), B = at(i, u + 1), C = at(i + 1, u + 1), E = at(i + 1, u); pos.push(...A, ...B, ...C, ...A, ...C, ...E); for (let q = 0; q < 6; q++) seed.push(id); } };
    const ax = Math.cos(sunAz), az = Math.sin(sunAz), castle = (f, s) => [CX + ax * (250 + f) - az * s, CZ + az * (250 + f) + ax * s];
    for (const [s, l, h, w] of [[-30, 60, 58, 6.5], [26, 54, 84, 7.5], [4, 30, 34, 5]]) { const [x, z] = castle(-34, s); tendril(x, z, sunAz + (s > 0 ? -.35 : .4), l, h, w); }
    for (let i = 0; i < 17; i++) { const a = sunAz + .5 + i / 17 * 5.3 + rand() * .2, r = 206 + rand() * 90; tendril(CX + Math.cos(a) * r, CZ + Math.sin(a) * r, a + 1.2 + rand() * 1.8, 40 + rand() * 50, 4 + rand() * 58, 3.6 + rand() * 4.4); }
    const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3)); geometry.setAttribute('aSeed', new Float32Attribute(new Float32Array(seed), 1));
    const material = new Basic({ color: 0x120d16, fog: false }); material.side = 2;
    material.onBeforeCompile = s => { s.uniforms.cureFar = U.cureFar; s.vertexShader = 'attribute float aSeed; uniform float cureFar;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat grow = smoothstep(aSeed * .55, aSeed * .55 + .40, cureFar); transformed.y = -44. + (transformed.y + 44.) * grow;'); };
    material.customProgramCacheKey = () => 'sky-cure-roots-v1';
    const mesh = new Mesh(geometry, material); mesh.name = 'Cure roots'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; game.ue.add(mesh); api.roots = { mesh, triangles: pos.length / 9 };
  }
  const veil = (material, keep) => { // 遠景・土台：霧の濃さだけ色が抜けて沈む
    const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = function (s, r) { before?.call(this, s, r); s.uniforms.cureFar = U.cureFar; s.fragmentShader = 'uniform float cureFar;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(.78, .74, .84), cureFar * ${keep}); }`); };
    material.customProgramCacheKey = () => key() + '|cure-veil'; material.needsUpdate = true; };

  // ---- 時計：位置はランの時計 z.t だけで決まる ----
  let sky = -1, prevMode = '', launched = 0;
  function update(now) {
    const game = window.__skyInternals; if (!game?.c?.pos || !texture) return; const dt = Math.min(.1, (now - prev) / 1000 || 0); prev = now;
    const mode = game.modeRef?.(), t = api.hold ?? (mode === 'menu' ? 0 : game.z?.t || 0);
    if (t < clock - .5 || (mode === 'menu' && prevMode !== 'menu')) { reset(); launched = 0; } clock = t; prevMode = mode;
    if (mode === 'play' && api.hold == null) { const p = game.c.pos; if (p.y > -8 && (game.c.onGround || last) && (!last || Math.hypot(p.x - last.x, p.z - last.z) > 1.2)) { if (startT < 0) startT = t; visit(p.x, p.z); } }
    let i = 0; while (i < 3 && t >= BELLS[i]) i++; level = i; const since = i ? t - BELLS[i - 1] : 1e9, k = smooth(since / SPREAD), a = Math.max(0, i - 1), mix = L => L[a] + (L[i] - L[a]) * k;
    const over = api.hold == null && mode !== 'menu' && (mode === 'over' || !!game.z?.over), won = over && t >= 119.5; if (over && !won) lost = Math.min(1, lost + dt / 1); if (won) wonAt = Math.min(1, wonAt + dt / 2.5);
    U.cureReach.value = (mix(REACH) * (startT < 0 && api.hold == null ? 0 : 1) + 60 * smooth(wonAt)) * (1 - smooth(lost)) - 5 * lost;   // 捕まると、薬が止まって町がまた黒くなる
    U.cureFar.value = Math.min(1, mix(SKY) * (1 - smooth(wonAt)) + smooth(lost)); U.cureDark.value = i ? DARK[a] + (DARK[i] - DARK[a]) * smooth((since - .9) / 1.2) : DARK[0];
    U.curePulse.value = i && since < SPREAD ? Math.sin(Math.PI * Math.min(1, since / SPREAD)) ** .7 : wonAt > 0 && wonAt < 1 ? .6 : 0;
    if (i > launched) { if (mode === 'play' && since < .5) launch(game); launched = i; }
    fly(mode === 'pause' ? 0 : dt);
    if (now - pushAt > 66) { push((now - pushAt) / 1000 > .5 ? .066 : (now - pushAt) / 1000); pushAt = now; }
    const s = 1 - U.cureFar.value; if (window.skyDawnClock?.era && (sky < 0 || Math.abs(s - sky) > .02 || (s !== sky && (k === 0 || k === 1)))) { sky = s; window.skyDawnClock.era(s); }
    hud(mode);
  }

  // ---- 画面：左上のライフの下に浄化率・結果に、上から見た町 ----
  let label = null, wrote = '', drawn = false;
  function hud(mode) {
    if (!label) { const panel = document.getElementById('unityDifficulty'); if (!panel) return; label = document.createElement('div'); label.id = 'cureRate'; label.innerHTML = '<span>浄化</span><b>0</b><small>%</small>'; panel.after(label);
      const css = document.createElement('style'); css.textContent = '#cureRate{display:flex;align-items:baseline;gap:4px;width:max-content;margin-top:4px;padding:2px 9px 3px;border-radius:4px;background:#0f1822c4;white-space:nowrap;color:#dff7ff}#cureRate span{font-size:12px}#cureRate b{font-size:19px;line-height:1.25;font-variant-numeric:tabular-nums}#cureRate small{font-size:12px}#cureRate[data-up=true] b{color:#8ff0ff}#cureTown{display:flex;align-items:center;gap:12px;margin:6px 0 2px;color:#e8f6fb}#cureTown canvas{width:min(300px,56%);height:auto;border-radius:4px;background:#17141c}#cureTown b{font-size:24px}#cureTown p{margin:0;font-size:13px}@media(max-height:480px){#cureTown{margin:2px 0}#cureTown canvas{width:112px}#cureTown b{font-size:19px}}'; document.head.append(css); }
    const text = String(api.rate()); if (text !== wrote) { wrote = text; label.querySelector('b').textContent = text; label.dataset.up = 'true'; clearTimeout(hud.t); hud.t = setTimeout(() => { label.dataset.up = 'false'; }, 350); }
    if (mode !== 'over') { drawn = false; return; }
    if (drawn) return; const ledger = document.querySelector('#unityResultCard .uc-breakdown'); if (!ledger) return; drawn = true; document.getElementById('cureTown')?.remove();
    const box = document.createElement('div'); box.id = 'cureTown'; box.innerHTML = '<canvas width="480" height="240"></canvas><p>町を浄化した<br><b></b></p>'; box.querySelector('b').textContent = api.rate() + '%'; draw(box.querySelector('canvas')); ledger.before(box);
    if (clock < 119.5) { const canvas = box.querySelector('canvas'), g = canvas.getContext('2d'); let n = 0; const sink = () => { if (!canvas.isConnected || n++ >= 14) return; g.fillStyle = 'rgba(16,12,20,.07)'; g.fillRect(0, 0, canvas.width, canvas.height); setTimeout(sink, 80); }; setTimeout(sink, 700); }   // 捕まった：薬が止まり、浄化した所が黒く沈む（結果画面はすぐ出るので、町ではなくこの絵で見せる）
  }
  function draw(canvas) { // 屋根を低い順に塗る。浄化した所だけ色が戻る
    const g = canvas.getContext('2d'), sx = canvas.width / W, sz = canvas.height / D, list = window.__skyInternals.jn.filter(b => !b.hidden && b.mesh && b.maxX - b.minX < 40 && b.maxX - b.minX > .8 && b.maxZ - b.minZ > .8 && b.maxY > -6 && b.maxY < 40).sort((a, b) => a.maxY - b.maxY);
    g.fillStyle = '#17141c'; g.fillRect(0, 0, canvas.width, canvas.height);
    const paint = clean => { for (const b of list) { const h = Math.min(1, Math.max(0, (b.maxY + 2) / 16)); g.fillStyle = clean ? `hsl(${36 - 8 * h} ${34 + 10 * h}% ${44 + 36 * h}%)` : `hsl(280 5% ${13 + 17 * h}%)`; g.fillRect((b.minX - X0) * sx, (b.minZ - Z0) * sz, Math.max(1, (b.maxX - b.minX) * sx - .6), Math.max(1, (b.maxZ - b.minZ) * sz - .6)); } };
    paint(false); g.save(); g.beginPath(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (near[j * NX + i] < 5) g.rect(i * W / NX * sx, j * D / NZ * sz, W / NX * sx + .5, D / NZ * sz + .5); g.clip(); paint(true); g.restore();
  }

  let tries = 0; const timer = setInterval(() => {
    const game = window.__skyInternals; if (++tries > 600) return clearInterval(timer); if (!game?.Geom || !game.ue) return;
    if (!texture) { const c = document.createElement('canvas'); c.width = c.height = 1; texture = new game.Geom.CanvasTexture(c); Object.assign(texture, { isDataTexture: true, image: { data: bytes, width: NX, height: NZ }, format: 1028, type: 1009, flipY: false, generateMipmaps: false, minFilter: 1006, magFilter: 1006, unpackAlignment: 1 }); texture.needsUpdate = true; U.cureMap.value = texture; }
    if (!window.skyMood || !window.skyFarScenery?.mesh || !window.skyTownFoundation?.mesh || !window.__game?.NAV?.nodes?.length) return;
    clearInterval(timer); cells = new Set(); for (const n of window.__game.NAV.nodes) if (n.y > -6) cells.add(cellOf(n.x, n.z));
    try { veil(window.skyFarScenery.mesh.material, '.9'); veil(window.skyTownFoundation.mesh.material, '.85'); buildRoots(game, window.skyMood); buildMotes(game); } catch (error) { console.warn('cure scenery skipped', error); }
    api.ready = true; const loop = now => { update(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }, 100);
})();
