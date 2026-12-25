// 試作：次の夜は、次の場所へ運ばれる（2026-12-25、docs/TOWN_CLIMB_2026-12-25.md の 2 章）。?climb=1 のときだけ、town-climb.js の後に読む。
//   物語は今のまま：輸送機で降りる → 夜明けまで生き延びる → ヘリが迎えに来る。場所が変わる理由は「次の夜は、次の場所へ運ばれる」だけ。
//   * 港町で逃げ切ると、ヘリは奥の高い山（次の行き先）の方から来て、山へ去る。結果のボタンは「次の夜：密林へ」。
//   * 初めて密林で始めるとき、開幕の前に輸送機の場面（約 5 秒）：港を離れて海の上を山へ → 日が傾く → 山の霧に入る →
//     霧が晴れると、夜の樹海の上。そのまま、いつもの輸送機の開幕（町の上を飛んで、降下）につながる。
//     機体の下の景色（海 → 島 → 山の森 → 霧 → 樹海）と、空（夕方 → 夜）が続けて変わる＝切り替わりではなく移り変わり。
//   * タップ・キーでとばせる。2 回目からは出ない（?climb=again で毎回）。動きを減らす設定では出さない。
//   * ランの時計は、降下が始まるまで止まったまま（今の開幕と同じ）。点・記録・順位には触らない。
//   * ?climbDemo=1：イージーで降りて 5 秒後に夜明けが来る（通して見るだけ。記録は channel:dev＝rule-flags.js）。
(function (root) {
  'use strict';
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
  // 輸送機の場面の時刻（秒）。swap＝霧の中で町の外を入れ替え、いつもの開幕を始める
  const AT = { veilIn: [3.5, 4.25], swap: 4.45, veilOut: [4.65, 5.6], sky: [4.05, 4.85], name: 5.0, nameOff: 8.2, skipTo: 4.2 }, SPEED = 44, DUSK = [.8, .34], NIGHT = .18;
  // 純粋な部分（bench/town-climb.test.cjs）：時刻 t での、景色の中身
  function state(t) {
    return { stage: t < AT.swap ? 0 : 1, slide: SPEED * Math.min(t, AT.swap), veil: Math.min(smooth(...AT.veilIn, t), 1 - smooth(...AT.veilOut, t)), sky: smooth(...AT.sky, t),
      p: t < AT.veilIn[0] ? lerp(DUSK[0], DUSK[1], t / AT.veilIn[0]) : lerp(DUSK[1], NIGHT, smooth(AT.veilIn[0], AT.swap, t)), rush: smooth(1.4, 3.3, t) * (1 - smooth(4.7, 5.6, t)), riding: t < AT.swap, done: t >= AT.veilOut[1] };
  }
  const api = { AT, SPEED, NIGHT, state };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const climb = root.skyClimb, C = root.skyClearScene, P = root.skyParaglider; if (!climb) return;
  root.skyClimbScene = api;
  const params = new URLSearchParams(root.location.search), DEMO = params.has('climbDemo') && params.get('climbDemo') !== '0', AGAIN = DEMO || params.get('climb') === 'again', STORE = 'gunrun-climb-v1', doc = root.document;
  const read = () => { try { return JSON.parse(root.localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } }, write = v => { try { root.localStorage.setItem(STORE, JSON.stringify(v)); } catch {} };
  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const CX = -4, CZ = -6, PEAK = .6;   // 港町の奥の山は、朝日の向きから 0.6 rad（town-climb.js の moreSea）
  const sunAz = () => { const d = root.skyMood?.sun?.dir || [1, 0, 0]; return Math.atan2(d[2], d[0]); };
  let on = false, begun = false, t = 0, kit = null, title = null, hint = null, sound = null, armed = false, flown = false;
  api.active = () => on; api.time = () => t; api.flown = () => flown || !!read().flown;

  // ---- 霧：カメラを包む 1 枚（濃さ uVeil）と、後ろへ流れる雲の切れ端。模様は式だけ ----------------------------------------------
  function mist() {
    if (kit) return kit;
    const g = root.__skyInternals, G = g?.Geom; if (!G?.BufferGeometry) return null;
    const u = { uVeil: { value: 0 }, uFlow: { value: 0 }, uLight: { value: [1, 1, 1] }, uDark: { value: [.6, .6, .7] }, uRush: { value: 0 }, uAhead: { value: [1, 0, 0] } };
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
    // 包む霧：カメラのまわりの球。奥行きを見ない＝濃いときは機体も町も隠れる（その一瞬に、町の外を入れ替える）
    const R = 60, SEG = 20, RING = 10, pos = [], index = [];
    for (let j = 0; j <= RING; j++) for (let i = 0; i <= SEG; i++) { const e = (j / RING - .5) * Math.PI, a = i / SEG * Math.PI * 2; pos.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R); }
    for (let j = 0; j < RING; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const ball = new G.BufferGeometry(); ball.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3)); ball.setIndex(index);
    const veil = make('veil', ball, 'varying vec3 vDir;', ['#include <begin_vertex>', '#include <begin_vertex>\nvDir = position;'],
      'varying vec3 vDir; uniform float uVeil, uFlow; uniform vec3 uLight, uDark, uAhead;', `
        vec3 q = normalize(vDir) * 2.6 + uAhead * uFlow; float n = cNoise(q) * .55 + cNoise(q * 2.6 + 7.) * .30 + cNoise(q * 6.1 + 3.) * .15;
        diffuseColor = vec4(mix(uDark, uLight, clamp(.15 + 1.7 * (n - .28), 0., 1.)), clamp(uVeil * 2.4 - n * (1. - uVeil) * 2.6, 0., 1.));`, 50);
    veil.material.depthTest = false;
    // 切れ端：22 枚。機体のまわりを後ろへ流れる（メッシュの向きを進む向きに合わせる）
    const N = 22, at = [], corner = [], seed = [], list = []; for (let i = 0; i < N; i++) { const h = k => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(h(1) * 150 - 75, h(2) * 96, h(3) * 110 - 62); corner.push(x, y); seed.push(h(4)); } const b = i * 4; list.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const flat = new G.BufferGeometry(); flat.setAttribute('position', new G.Float32Attribute(new Float32Array(at), 3)); flat.setAttribute('aCorner', new G.Float32Attribute(new Float32Array(corner), 2)); flat.setAttribute('aSeed', new G.Float32Attribute(new Float32Array(seed), 1)); flat.setIndex(list);
    const puffs = make('puffs', flat, 'attribute vec2 aCorner; attribute float aSeed; uniform float uFlow; varying vec2 vC; varying float vS, vFade;', ['#include <project_vertex>', `
        vec3 at = vec3(position.x, mod(position.y - uFlow * 34. * (1. + .5 * aSeed), 96.) - 22., position.z); vec4 mvPosition = viewMatrix * modelMatrix * vec4(at, 1.); float far = -mvPosition.z;
        mvPosition.xy += aCorner * vec2(20. + 14. * aSeed, 8. + 5. * aSeed); gl_Position = projectionMatrix * mvPosition; vC = aCorner; vS = aSeed; vFade = smoothstep(5., 22., far) * smoothstep(-22., -12., at.y) * (1. - smoothstep(58., 74., at.y));`],
      'varying vec2 vC; varying float vS, vFade; uniform vec3 uLight; uniform float uRush;', `
        float n = cNoise(vec3(vC * vec2(2.6, 1.6), vS * 40.)) * .6 + cNoise(vec3(vC * vec2(6., 3.6), vS * 70.)) * .4; diffuseColor = vec4(uLight, smoothstep(1., .15, length(vC) + (n - .5) * .9) * .5 * uRush * vFade);`, 6);
    return kit = { veil, puffs, u, meshes: [veil, puffs] };
  }

  // ---- 輸送機の場面 --------------------------------------------------------------------------------------------------------
  const due = () => climb.ready && !!P && root.skyChallenge?.id === 'normal' && (AGAIN || !api.flown()) && !reduced() && !!mist();
  const freeze = (() => { let at = null; return p => { if (p === at) return; at = p; root.skyDawnClock?.setFrozen(p); }; })();
  function start() {
    // いつもの開幕を先に始めて（輸送機が組まれ、走者は機上に置かれる）、場面の間はその時計を止めておく。結果の画面から来ても、着いた最初の 1 回は機上から
    if (!own.begin(false)) return false;
    on = true; begun = false; t = 0;
    climb.paint(0); climb.outside(0); climb.mix(0); freeze(DUSK[0]);
    for (const m of kit.meshes) m.visible = true;
    doc.documentElement.classList.add('sky-clear-scene');   // HUD を隠す（逃げ切りの場面と同じ決まり。dawn.css）
    flown = true; write({ ...read(), flown: 1 }); hum(); tell(true); return true;
  }
  // 霧で何も見えない一瞬に、町の外を入れ替える。この先は paraglider-opening.js の持ち場（止めていた開幕の時計が動く）
  function arrive() {
    begun = true; climb.shift(climb.stages[0], 0, 0); climb.paint(1); climb.outside(1); tell(false);
    doc.documentElement.classList.remove('sky-clear-scene');
    const c = root.__skyInternals.c; c.jumpBuf = 0;   // とばすために押したキーで、着いた瞬間に飛び降りない
  }
  function stop() {
    if (!on) return; on = false; for (const m of kit?.meshes || []) m.visible = false;
    climb.shift(climb.stages[0], 0, 0); doc.documentElement.classList.remove('sky-clear-scene'); tell(false); hush(); freeze(null);
  }
  const unname = () => { title?.remove(); title = null; };
  // ランが始まる・難易度を選び直す：途中なら片づける（景色は town-climb.js が難易度で決める）
  doc.addEventListener('sky-difficulty-change', () => { stop(); unname(); });
  function skip() { if (on && !begun && t > .25 && t < AT.skipTo) t = AT.skipTo; }
  for (const type of ['pointerdown', 'keydown']) root.addEventListener(type, skip, { capture: true });

  const mixColour = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  function draw(n) {
    const G = root.__game, g = root.__skyInternals, cam = G.debug.camera, s = state(t), V = cam.position.constructor, az = sunAz() + PEAK - .16, dx = Math.cos(az), dz = Math.sin(az);
    if (climb.mixed !== s.sky) climb.mix(s.sky);
    freeze(s.done ? null : s.p);
    if (s.riding) {
      // 景色のほうを後ろへ流す（カメラは町の真上の高い所にいて、町は画面の下の外）
      climb.shift(climb.stages[0], -dx * s.slide, -dz * s.slide);
      const sway = Math.sin(t * 1.3) * .6, y = 142 - 16 * smooth(0, AT.swap, t) + Math.sin(t * .9) * .5, turn = .12 * (1 - smooth(0, 3.2, t)), lx = Math.cos(az + turn), lz = Math.sin(az + turn);
      cam.position.set(CX, y, CZ); cam.up.set(0, 1, 0); cam.lookAt(new V(CX + lx * 100, y - 24, CZ + lz * 100)); cam.updateMatrixWorld();
      const plane = g.ue.children.find(o => o.name === 'Opening plane');   // 輸送機（paraglider-opening.js。まだ作られていなければ、機首からの眺めになる）
      if (plane) { plane.visible = true; plane.position.set(CX + dx * 17 + dz * 5.2, y - 8.6 + sway * .25, CZ + dz * 17 - dx * 5.2); plane.rotation.set(0, P.yawFor(dx, dz), Math.sin(t * .8) * .05); for (const hub of plane.userData.props || []) hub.rotation.z += n * 38; plane.updateMatrixWorld(true); }
      for (const name of ['Paraglider']) { const o = g.ue.children.find(q => q.name === name); if (o) o.visible = false; }
    }
    // 霧の色は、そのときの霞の色から（夕方は桃色がかった白、夜は霞より少し明るいだけ）
    const f = g.ue.fog, haze = [f.color.r, f.color.g, f.color.b], day = smooth(.3, .9, s.p), light = mixColour(haze.map(v => v * 1.15 + .02), [.98, .90, .84], .5 * day), u = kit.u, p = cam.position;
    u.uVeil.value = s.veil; u.uRush.value = s.rush; u.uFlow.value += n; u.uLight.value = light; u.uDark.value = [haze[0] * .58, haze[1] * .62, haze[2] * .72]; u.uAhead.value = [dx, 0, dz];
    kit.veil.matrix.makeTranslation(p.x, p.y, p.z); kit.veil.matrixWorld.copy(kit.veil.matrix);
    kit.puffs.matrix.set(-dz, dx, 0, p.x - dx * 6, 0, 0, 1, p.y, dx, dz, 0, p.z - dz * 6, 0, 0, 0, 1); kit.puffs.matrixWorld.copy(kit.puffs.matrix);   // 切れ端の流れる軸（y）＝進む向き
    if (t >= AT.name && !title) name(climb.stages[1]);
  }
  function name(stage) {
    if (!doc.getElementById('climbPlaceStyle')) { const css = doc.createElement('style'); css.id = 'climbPlaceStyle'; css.textContent = `
      #climbPlace{position:absolute;left:0;right:0;top:19%;z-index:39;margin:0;text-align:center;pointer-events:none;color:#fff6e6;animation:climbPlace .9s cubic-bezier(.2,.8,.2,1) both}
      #climbPlace small{display:block;font:700 clamp(13px,2vw,18px)/1.4 var(--font,system-ui,sans-serif);letter-spacing:.32em;text-indent:.32em;opacity:.86;text-shadow:0 1px 3px #041512,0 0 14px #041512}
      #climbPlace b{display:block;font:800 clamp(36px,7.6vw,76px)/1.12 var(--font,system-ui,sans-serif);letter-spacing:.24em;text-indent:.24em;text-shadow:0 3px 0 #06231d,0 0 4px #06231d,0 0 30px #06231d}
      #climbPlace.out{transition:opacity .6s;opacity:0}
      @keyframes climbPlace{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}`; doc.head.append(css); }
    title = doc.createElement('p'); title.id = 'climbPlace'; title.append(Object.assign(doc.createElement('small'), { textContent: stage.level }), Object.assign(doc.createElement('b'), { textContent: stage.name })); (doc.getElementById('app') || doc.body).append(title);
  }
  // 右下の 1 行（逃げ切りの場面の「タップで結果へ」と同じ見た目）
  function tell(show) {
    hint?.remove(); hint = null; if (!show) return;
    hint = doc.createElement('p'); hint.id = 'clearSkip'; hint.textContent = root.skyFollowCamera?.touchDevice ? 'タップでとばす' : 'クリックでとばす'; (doc.getElementById('app') || doc.body).append(hint);
  }
  // 音：輸送機の低いうなり（合成。ファイルは足さない）。霧に入ると風が混ざって、晴れると引く
  function hum() {
    hush(); const ut = root.__skyInternals?.Ut, ctx = ut?.ctx; if (!ctx || !ut.master || params.get('planeHum') === '0') return;
    try { const t0 = ctx.currentTime, end = t0 + AT.veilOut[1] + .4, out = ctx.createGain(), low = ctx.createBiquadFilter(), nodes = []; low.type = 'lowpass'; low.frequency.value = 420; low.connect(out); out.connect(ut.master);
      out.gain.setValueAtTime(1e-4, t0); out.gain.exponentialRampToValueAtTime(.075, t0 + .5); out.gain.setValueAtTime(.075, t0 + AT.swap); out.gain.exponentialRampToValueAtTime(1e-4, end);
      for (const [f, type] of [[88, 'sawtooth'], [91.5, 'sawtooth'], [44, 'triangle']]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(low); o.start(t0); o.stop(end + .05); nodes.push(o); }
      if (ut.noise) { const wind = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain(); wind.buffer = ut.noise; wind.loop = true; band.type = 'bandpass'; band.Q.value = .8; band.frequency.value = 520;
        gain.gain.setValueAtTime(1e-4, t0); gain.gain.setValueAtTime(1e-4, t0 + 2.6); gain.gain.linearRampToValueAtTime(.11, t0 + AT.swap); gain.gain.linearRampToValueAtTime(1e-4, end); wind.connect(band).connect(gain).connect(ut.master); wind.start(t0); wind.stop(end + .05); nodes.push(wind); }
      sound = { out, nodes, ctx }; } catch { sound = null; }
  }
  function hush() { if (!sound) return; const { out, nodes, ctx } = sound; sound = null; try { const now = ctx.currentTime; out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(Math.max(1e-4, out.gain.value), now); out.gain.linearRampToValueAtTime(1e-4, now + .3); for (const n of nodes) n.stop(now + .35); } catch { /* もう止まっている */ } }

  // ---- つなぎ：開幕（paraglider-opening.js）と、逃げ切りの場面（clear-scene.js） ----------------------------------------------
  const own = P ? { begin: P.begin, anchor: P.anchor, holdWorld: P.holdWorld, beforePlayerStep: P.beforePlayerStep } : null;
  if (P) {
    P.anchor = (...args) => { const spot = own.anchor(...args); armed = !!spot; return spot; };
    P.begin = wasRetry => { const ok = armed; armed = false; return ok && P.enabled() && due() ? start() : own.begin(wasRetry); };
    // 場面の間、世界も走者も待つ（走者は機上にいて、開幕の時計は 0 のまま）
    P.holdWorld = n => (on && !begun ? true : own.holdWorld(n));
    P.beforePlayerStep = dt => (on && !begun ? true : own.beforePlayerStep(dt));
  }
  if (C?.start) {
    const start0 = C.start, frame0 = C.frame;
    // 港町：ヘリは次の行き先の山の方から来て、山へ去る
    C.start = (...args) => (climb.ready && climb.stage === 0 && !args.length ? start0({ toward: [Math.cos(sunAz() + PEAK), Math.sin(sunAz() + PEAK)] }) : start0(...args));
    C.frame = n => {
      frame0(n); if (!on) { if (title && (t += n) > AT.nameOff) unname(); return; }
      const mode = root.__game?.mode; if (mode !== 'play') { if (mode !== 'pause') { stop(); unname(); climb.set(climb.stageOf(root.skyChallenge?.id)); } return; }
      t += n; if (!begun && t >= AT.swap) arrive();
      draw(n); if (state(t).done) { on = false; for (const m of kit.meshes) m.visible = false; hush(); }
    };
  }
  // 結果のボタン：港町で逃げ切った後の「次」に、場所の名前を出す
  const named = new WeakSet();
  setInterval(() => {
    const g = root.__skyInternals, button = doc.getElementById('unityNext'), run = g?.z?.final;
    if (!button || button.hidden || !run || named.has(run) || g.modeRef() !== 'over' || !climb.ready || g.z.reason !== 'time' || root.skyChallenge?.id !== 'easy' || button.dataset.next !== 'normal' || button.dataset.map) return;
    named.add(run); button.textContent = '次の夜：密林へ（ノーマル）';
  }, 250);

  // ホームの絵の裏で 1 画素へ 1 回描いておく：もう一方の景色と霧を、場面の途中で初めて GPU へ送らない（home-warm.js の 4 と同じやり方）
  function prime() {
    const g = root.__skyInternals, renderer = root.__game?.debug?.renderer, scene = g?.ue; if (!renderer || g.modeRef() !== 'menu') return;
    const want = new Set([...climb.stages.flatMap(s => Object.values(s.groups)), ...climb.dresses, ...(kit?.meshes || [])]), kept = scene.children.map(o => [o, o.visible]), box = () => ({ copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const view = renderer.getViewport(box()), cut = renderer.getScissor(box()), test = renderer.getScissorTest(), shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    try { for (const o of scene.children) if (!o.isLight) o.visible = want.has(o); shadows.autoUpdate = false; shadows.needsUpdate = false; renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.render(scene, g.Se); } finally {
      for (const [o, visible] of kept) o.visible = visible; shadows.autoUpdate = auto; shadows.needsUpdate = needs; renderer.setViewport(view.x, view.y, view.z, view.w); renderer.setScissor(cut.x, cut.y, cut.z, cut.w); renderer.setScissorTest(test); }
  }
  doc.addEventListener('sky-climb-ready', () => { mist(); try { prime(); } catch (error) { console.warn('climb prime skipped', error); } if (DEMO) demo(); }, { once: true });

  // 確認用：イージーを選び、降りて 5 秒たったら夜明けの直前まで時計を進める
  function demo() {
    const select = doc.getElementById('challengeDifficulty'); if (select && root.skyChallenge?.selected !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change')); }
    let jumped = false; setInterval(() => { const g = root.__skyInternals, z = g?.z; if (!z || g.modeRef() !== 'play' || z.over || root.skyChallenge?.id !== 'easy') return; if (z.t < 4) jumped = false; if (!jumped && z.t > 5 && z.t < 60) { jumped = true; g.c.invuln = 1 / 0; z.t = (root.__game.RUN_LEN || 120) - 2; } }, 200);
  }
})(globalThis);
