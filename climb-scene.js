// 試作：初めて逃げ切ったとき、町ごと空へ昇る場面（2026-12-25、docs/TOWN_CLIMB_2026-12-25.md）。?climb=1 のときだけ、town-climb.js の後に読む。
//   朝日で追手が崩れる（今の場面と同じ）→ カメラが町の外まで引く → 足元に雲が湧き、海と島が下へ離れていく → 雲をくぐる
//   （その間に一日が過ぎ、壁に苔が這い上がる）→ 雲が下へ抜けると、樹海の上の密林に夜が来ている。場所の名前が出て、結果の画面へ。
//   * 出るのはイージーを初めて逃げ切った 1 回だけ。2 回目からは、いつものヘリが迎えに来る。?climb=again で毎回。
//   * タップ・キーですぐ結果へ（昇り切った後の景色になる）。動きを減らす設定では、短い場面の後に景色だけ変わる。
//   * 結果画面の後に始まるランの前で、時計（夜の進み具合）を返す。点・記録・順位には触らない（ランはもう終わっている）。
//   * ?climbDemo=1：イージーで降りて 5 秒後に夜明けが来る（場面を見るだけ。記録は channel:dev＝rule-flags.js）。
(function (root) {
  'use strict';
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
  // 場面の時刻（秒）。t＝朝日が出てから
  const AT = { pull: [2.0, 4.1], floor: [2.6, 3.5], sink: [3.1, 6.2], close: [4.9, 6.3], swap: 6.4, day: [6.1, 8.5], paint: [5.4, 8.2], open: [8.2, 9.8], clear: [9.4, 10.6], name: 9.8 }, LEN = 12.8, NIGHT = .18, DROP = 210;
  // 純粋な部分（bench/town-climb.test.cjs）：時刻 t での、景色の中身
  function state(t) {
    const sink = clamp((t - AT.sink[0]) / (AT.sink[1] - AT.sink[0]));
    return { stage: t < AT.swap ? 0 : 1, paint: smooth(...AT.paint, t), sky: smooth(AT.swap - .3, AT.swap + .5, t), p: lerp(1, NIGHT, smooth(...AT.day, t)),
      lift: t < AT.swap ? -DROP * Math.pow(sink, 1.9) : 0, floor: smooth(...AT.floor, t) * (1 - smooth(...AT.clear, t)), below: lerp(1.45, -.6, smooth(...AT.close, t)), above: lerp(1.6, -.6, smooth(...AT.open, t)),
      thick: smooth(4.8, 6.4, t) * (1 - smooth(8.1, 9.9, t)), rush: smooth(3.2, 4.8, t) * (1 - smooth(8.4, 10.2, t)), pull: smooth(...AT.pull, t), near: smooth(9.6, LEN, t) };
  }
  const api = { AT, LEN, NIGHT, state };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const climb = root.skyClimb, C = root.skyClearScene; if (!climb) return;
  root.skyClimbScene = api;
  const params = new URLSearchParams(root.location.search), DEMO = params.has('climbDemo') && params.get('climbDemo') !== '0', AGAIN = DEMO || params.get('climb') === 'again', STORE = 'gunrun-climb-v1', doc = root.document;
  const read = () => { try { return JSON.parse(root.localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }, write = v => { try { root.localStorage.setItem(STORE, JSON.stringify(v)); } catch {} };
  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CLOSE = 21;
  let closeUp = null, on = false, t = 0, kit = null, title = null, fog = null, sound = null, held = false, quietEnd = false;
  api.active = () => on; api.time = () => t; api.reached = () => !!read().ruins || held;

  // ---- 雲：町を包む 1 枚の丸い天井と床（中心から 135 m）と、すぐそばを下へ流れる雲の切れ端。どちらも模様は式だけ ----------------------
  function clouds() {
    if (kit) return kit;
    const g = root.__skyInternals, G = g?.Geom; if (!G?.BufferGeometry) return null;
    const CX = -4, CZ = -6, R = 135, BASE = -20, UP = 105, SEG = 56, EL = [-90, -70, -50, -32, -16, -5, 3, 12, 22, 33, 45, 58, 72, 90].map(v => v * Math.PI / 180), pos = [], part = [], index = [];
    EL.forEach(e => { for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2; pos.push(CX + Math.cos(a) * Math.cos(e) * R, e < 0 ? BASE + 10 * smooth(1, .6, Math.cos(e)) : BASE + Math.sin(e) * UP, CZ + Math.sin(a) * Math.cos(e) * R); part.push(e < 0 ? 1 : 0); } });
    for (let j = 0; j < EL.length - 1; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const u = { uFloor: { value: 0 }, uBelow: { value: 2 }, uAbove: { value: 2 }, uRise: { value: 0 }, uLight: { value: [1, 1, 1] }, uDark: { value: [.6, .6, .7] }, uSunDir: { value: [1, 0, 0] }, uRush: { value: 0 } };
    const NOISE = `
      float cHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float cNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0., 1.);
        return mix(mix(mix(cHash(i), cHash(i + e.yxx), f.x), mix(cHash(i + e.xyx), cHash(i + e.yyx), f.x), f.y), mix(mix(cHash(i + e.xxy), cHash(i + e.yxy), f.x), mix(cHash(i + e.xyy), cHash(i + e.yyy), f.x), f.y), f.z); }`;
    const make = (name, geometry, vertexHead, vertex, fragmentHead, fragment, order) => {
      const material = new G.Basic({ color: 0xffffff, transparent: true, depthWrite: false, fog: false }); material.side = 2; material.forceSinglePass = true;
      material.onBeforeCompile = shader => { Object.assign(shader.uniforms, u);
        shader.vertexShader = shader.vertexShader.replace('void main() {', vertexHead + '\nvoid main() {').replace(...vertex);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', fragmentHead + NOISE + '\nvoid main() {').replace('#include <color_fragment>', fragment); };
      material.customProgramCacheKey = () => 'sky-climb-' + name;
      const mesh = new G.Mesh(geometry, material); mesh.name = 'Climb ' + name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; mesh.visible = false; g.ue.add(mesh); return mesh;
    };
    const shellShape = new G.BufferGeometry(); shellShape.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); shellShape.setAttribute('aPart', new G.Float32Attribute(new Float32Array(part), 1)); shellShape.setIndex(index);
    const shell = make('clouds', shellShape, 'attribute float aPart; varying vec3 vCloud; varying float vPart;', ['#include <begin_vertex>', '#include <begin_vertex>\nvCloud = position; vPart = aPart;'],
      'varying vec3 vCloud; varying float vPart; uniform float uFloor, uBelow, uAbove, uRise; uniform vec3 uLight, uDark, uSunDir;', `
        vec3 q = vCloud * vec3(.028, .036, .028) + vec3(0., uRise * .036, 0.); float big = cNoise(q), mid = cNoise(q * 2.5 + 7.), fine = cNoise(q * 6.1 + 3.), n = big * .54 + mid * .30 + fine * .16;
        float h = mix((vCloud.y - ${BASE.toFixed(1)}) / ${UP.toFixed(1)}, -.12, vPart), edge = h + (n - .5) * .5, r = length(vCloud.xz - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)}));
        float walls = smoothstep(uBelow - .16, uBelow + .08, edge) * (1. - smoothstep(uAbove - .08, uAbove + .16, edge));   // 天井が降りてきて包み、上から先に晴れる
        float inside = smoothstep(.3, -.4, uBelow) * smoothstep(-.4, .3, uAbove);   // すっかり包まれている間は、床のふちも閉じる
        float ground = smoothstep(.0, .5, vPart) * smoothstep(.0, .9, uFloor * 1.9 - .7 * n - 1.9 * smoothstep(52., 132., r) * (1. - inside));  // 足元に湧く雲の床。ふちはほつれる
        float light = clamp(.12 + 1.9 * (n - .28) + .25 * dot(normalize(vCloud - vec2(${CX.toFixed(1)}, ${CZ.toFixed(1)}).xxy * vec3(1., 0., 1.)), uSunDir), 0., 1.);
        diffuseColor = vec4(mix(uDark, uLight, light), clamp(max(walls, ground), 0., 1.));`, 5);
    // 切れ端：22 枚。町のまわりの箱の中を、下へ流れて上へ戻る
    const N = 22, at = [], corner = [], seed = [], list = []; for (let i = 0; i < N; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(h(1) * 150 - 75, h(2) * 96, h(3) * 120 - 60); corner.push(x, y); seed.push(h(4)); } const b = i * 4; list.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const puffShape = new G.BufferGeometry(); puffShape.setAttribute('position', new G.Float32Attribute(new Float32Array(at), 3)); puffShape.setAttribute('aCorner', new G.Float32Attribute(new Float32Array(corner), 2)); puffShape.setAttribute('aSeed', new G.Float32Attribute(new Float32Array(seed), 1)); puffShape.setIndex(list);
    const puffs = make('puffs', puffShape, 'attribute vec2 aCorner; attribute float aSeed; uniform float uRise; varying vec2 vC; varying float vS, vFade;', ['#include <project_vertex>', `
        vec3 at = vec3(position.x, mod(position.y - uRise * (1.5 + aSeed), 96.) - 26., position.z); vec4 mvPosition = viewMatrix * vec4(at, 1.); float far = -mvPosition.z;
        mvPosition.xy += aCorner * vec2(20. + 14. * aSeed, 9. + 6. * aSeed); gl_Position = projectionMatrix * mvPosition; vC = aCorner; vS = aSeed; vFade = smoothstep(6., 26., far) * smoothstep(-26., -14., at.y) * (1. - smoothstep(56., 70., at.y));`],
      'varying vec2 vC; varying float vS, vFade; uniform vec3 uLight; uniform float uRush;', `
        float n = cNoise(vec3(vC * vec2(2.6, 1.6), vS * 40.)) * .6 + cNoise(vec3(vC * vec2(6., 3.6), vS * 70.)) * .4; diffuseColor = vec4(uLight, smoothstep(1., .15, length(vC) + (n - .5) * .9) * .55 * uRush * vFade);`, 6);
    return kit = { shell, puffs, u, meshes: [shell, puffs] };
  }

  // ---- 場面 ----------------------------------------------------------------------------------------------------------------
  const due = () => climb.ready && climb.stage === 0 && root.skyChallenge?.id === 'easy' && (AGAIN || !api.reached());
  function begin() {
    on = true; t = 0; closeUp = null; const g = root.__skyInternals, f = g.ue.fog; fog = f ? { near: f.near, far: f.far } : null;
    for (const m of clouds()?.meshes || []) m.visible = true;
    held = true; write({ ...read(), ruins: 1 }); wind();
  }
  // 昇り切った後の景色にして、場面の物を片づける（とばしたときも、最後まで見たときも同じ終わり方）
  function finish() {
    if (!on) return; on = false; const f = root.__skyInternals?.ue?.fog; if (fog && f) { f.near = fog.near; f.far = fog.far; }
    for (const m of kit?.meshes || []) m.visible = false;
    title?.remove(); title = null; hush(); climb.set(1); freeze(NIGHT);
  }
  let frozen = null; const freeze = p => { if (p === frozen) return; frozen = p; root.skyDawnClock?.setFrozen(p); };
  // 次のランが始まる・難易度を選び直す：時計を返す（景色は town-climb.js が難易度で決める）
  doc.addEventListener('sky-difficulty-change', () => { if (on) { on = false; for (const m of kit?.meshes || []) m.visible = false; title?.remove(); title = null; hush(); const f = root.__skyInternals?.ue?.fog; if (fog && f) { f.near = fog.near; f.far = fog.far; } } freeze(null); });

  const mixColour = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  function draw(n) {
    const G = root.__game, g = root.__skyInternals, cam = G.debug.camera, c = G.P, s = state(t), V = cam.position.constructor;
    // 景色
    if (climb.stage !== s.stage) climb.outside(s.stage);
    climb.paint(s.paint); if (climb.mixed !== s.sky) climb.mix(s.sky); climb.lift(climb.stages[s.stage], s.lift); freeze(s.p);
    // 雲：色は、そのときの霞の色から（朝は桃色がかった白、夜は霞より少し明るいだけ）
    const f = g.ue.fog, haze = [f.color.r, f.color.g, f.color.b], day = smooth(.3, .9, s.p), light = mixColour(haze.map(v => v * 1.15 + .02), [.98, .90, .84], .5 * day), sun = root.skySunDir;
    if (kit) { const u = kit.u; u.uFloor.value = s.floor; u.uBelow.value = s.below; u.uAbove.value = s.above; u.uRush.value = s.rush; u.uRise.value += n * lerp(1, 26, s.rush); u.uLight.value = light; u.uDark.value = [haze[0] * .58, haze[1] * .62, haze[2] * .72]; if (sun) u.uSunDir.value = [sun.x, sun.y, sun.z]; }
    if (fog) { f.near = lerp(fog.near, 6, s.thick); f.far = lerp(fog.far, 125, s.thick); }
    // カメラ：今の場面のカメラ（走者の後ろ）から、上へ逃げてから外へ引く。太陽の側を向いたまま、ゆっくり回る
    if (s.pull > 0) {
      const [hx, hz] = sun ? [sun.x, sun.z] : [1, 0], a = Math.atan2(hz, hx) + lerp(-.34, .12, t / LEN), away = lerp(.45, 0, s.near), look = new V(lerp(c.pos.x, -4, away), lerp(6, c.pos.y + 2.5, s.near), lerp(c.pos.z, -6, away));
      if (closeUp === null && s.near > 0) { const end = Math.atan2(hz, hx) + .12; closeUp = [8, 11, 15, 20].find(h => { const l = Math.hypot(CLOSE, h), hit = g.raycast?.(c.pos.x, c.pos.y + 1.6, c.pos.z, -Math.cos(end) * CLOSE / l, h / l, -Math.sin(end) * CLOSE / l, l); return !hit; }) ?? 24; }   // 走者が建物に隠れない高さ
      const d = lerp(70, CLOSE, s.near), up = lerp(33, closeUp ?? 33, s.near);
      const wide = new V(look.x - Math.cos(a) * d, look.y + up, look.z - Math.sin(a) * d), from = cam.position.clone(), aim = cam.getWorldDirection(new V()).multiplyScalar(30).add(from), high = smooth(AT.pull[0], AT.pull[0] + 1.3, t), out = smooth(AT.pull[0] + .4, AT.pull[1], t);
      cam.position.set(lerp(from.x, wide.x, out), lerp(from.y, wide.y, high), lerp(from.z, wide.z, out)); cam.up.set(0, 1, 0); cam.lookAt(aim.lerp(look, s.pull)); cam.updateMatrixWorld();
    }
    g.z.threat *= Math.exp(-n * 3);   // 追手が近いときの赤い縁は、逃げ切った瞬間の濃さで止まる。朝になったら引いていく
    if (t >= AT.name && !title && !C?.skipped?.()) name(climb.stages[1]);
  }
  function name(stage) {
    if (!doc.getElementById('climbPlaceStyle')) { const css = doc.createElement('style'); css.id = 'climbPlaceStyle'; css.textContent = `
      #climbPlace{position:absolute;left:0;right:0;top:12%;z-index:39;margin:0;text-align:center;pointer-events:none;color:#fff6e6;animation:climbPlace .9s cubic-bezier(.2,.8,.2,1) both}
      #climbPlace small{display:block;font:700 clamp(13px,2vw,18px)/1.4 var(--font,system-ui,sans-serif);letter-spacing:.32em;text-indent:.32em;opacity:.86;text-shadow:0 1px 3px #041512,0 0 14px #041512}
      #climbPlace b{display:block;font:800 clamp(40px,8.4vw,84px)/1.12 var(--font,system-ui,sans-serif);letter-spacing:.24em;text-indent:.24em;text-shadow:0 3px 0 #06231d,0 0 4px #06231d,0 0 30px #06231d}
      @keyframes climbPlace{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}`; doc.head.append(css); }
    title = doc.createElement('p'); title.id = 'climbPlace'; title.append(Object.assign(doc.createElement('small'), { textContent: stage.level }), Object.assign(doc.createElement('b'), { textContent: stage.name })); (doc.getElementById('app') || doc.body).append(title);
    const ut = root.__skyInternals?.Ut; if (ut?.ctx && ut.master) { try { root.skyDawn?.toll?.(ut.ctx, ut.master, ut.ctx.currentTime + .05, .8); } catch { /* 音は無くてもよい */ } }
  }
  // 風：昇る間だけ、低い風が高くなって抜ける（合成。ファイルは足さない）
  function wind() {
    hush(); const ut = root.__skyInternals?.Ut, ctx = ut?.ctx; if (!ctx || !ut.master || !ut.noise) return;
    try { const t0 = ctx.currentTime, source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain(); source.buffer = ut.noise; source.loop = true; band.type = 'bandpass'; band.Q.value = .8;
      band.frequency.setValueAtTime(180, t0 + 2.8); band.frequency.exponentialRampToValueAtTime(760, t0 + 6.4); band.frequency.exponentialRampToValueAtTime(320, t0 + 10);
      gain.gain.setValueAtTime(1e-4, t0); gain.gain.setValueAtTime(1e-4, t0 + 2.8); gain.gain.linearRampToValueAtTime(.16, t0 + 5.6); gain.gain.linearRampToValueAtTime(.12, t0 + 8); gain.gain.linearRampToValueAtTime(1e-4, t0 + 10.4);
      source.connect(band).connect(gain).connect(ut.master); source.start(t0); source.stop(t0 + 10.6); sound = { source, gain, ctx }; } catch { sound = null; }
  }
  function hush() { if (!sound) return; const { source, gain, ctx } = sound; sound = null; try { const now = ctx.currentTime; gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(1e-4, now + .3); source.stop(now + .35); } catch { /* もう止まっている */ } }

  // ---- 逃げ切りの場面（clear-scene.js）へのつなぎ ------------------------------------------------------------------------------
  if (C?.start) {
    const own = { start: C.start, hold: C.hold, frame: C.frame };
    C.start = () => {
      if (!due()) return own.start();
      if (reduced()) { quietEnd = true; held = true; write({ ...read(), ruins: 1 }); return own.start(); }
      const ok = own.start({ still: true }); if (ok) begin(); return ok;
    };
    C.hold = () => (!on ? own.hold() : C.skipped() ? 0 : LEN);
    C.frame = n => {
      own.frame(n); const G = root.__game, over = G?.mode === 'play' && root.__skyInternals?.z?.over;
      if (quietEnd && !over) { quietEnd = false; if (G?.mode === 'over') { climb.set(1); freeze(NIGHT); } }
      if (!on) return;
      if (!over || C.skipped()) { finish(); return; }
      t += n; draw(n);
    };
  }
  // ホームの絵の裏で 1 画素へ 1 回描いておく：もう一方の景色と雲を、場面の途中で初めて GPU へ送らない（home-warm.js の 4 と同じやり方）
  function prime() {
    const g = root.__skyInternals, renderer = root.__game?.debug?.renderer, scene = g?.ue; if (!renderer || g.modeRef() !== 'menu') return;
    const want = new Set([...climb.stages.flatMap(s => Object.values(s.groups)), ...climb.dresses, ...(kit?.meshes || [])]), kept = scene.children.map(o => [o, o.visible]), box = () => ({ copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const view = renderer.getViewport(box()), cut = renderer.getScissor(box()), test = renderer.getScissorTest(), shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    try { for (const o of scene.children) if (!o.isLight) o.visible = want.has(o); shadows.autoUpdate = false; shadows.needsUpdate = false; renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.render(scene, g.Se); } finally {
      for (const [o, visible] of kept) o.visible = visible; shadows.autoUpdate = auto; shadows.needsUpdate = needs; renderer.setViewport(view.x, view.y, view.z, view.w); renderer.setScissor(cut.x, cut.y, cut.z, cut.w); renderer.setScissorTest(test); }
  }
  doc.addEventListener('sky-climb-ready', () => { clouds(); try { prime(); } catch (error) { console.warn('climb prime skipped', error); } if (DEMO) demo(); }, { once: true });

  // 確認用：イージーを選び、降りて 5 秒たったら夜明けの直前まで時計を進める
  function demo() {
    const select = doc.getElementById('challengeDifficulty'); if (select && root.skyChallenge?.selected !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change')); }
    let jumped = false; setInterval(() => { const g = root.__skyInternals, z = g?.z; if (!z || g.modeRef() !== 'play' || z.over) return; if (z.t < 4) jumped = false; if (!jumped && z.t > 5 && z.t < 60) { jumped = true; g.c.invuln = 1 / 0; z.t = (root.__game.RUN_LEN || 120) - 2; } }, 200);
  }
})(globalThis);
