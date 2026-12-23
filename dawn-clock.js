// Dawn clock: the 2-minute run is the night turning into morning. At 0 s the town is in the blue hour before sunrise;
// at 120 s it is exactly the dawn look mood.js sets (so a cleared run ends on the picture the game already had).
// Only numbers move: sun / ambient / exposure, the sky dome, the fog colour and a tint on the unlit far scenery.
// No new meshes, lights, textures or draw calls. Drives off the simulation clock (game.z.t), so pause, retry and the
// result screen all stay consistent. Off in the guided course and practice, in other moods, and with ?clock=0.
//   ?clock=0       the plain dawn all the time (the look before this file)
//   ?clockAt=0..1  freeze at one point of the night (0 = before dawn, 1 = full dawn); for screenshots and benches
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('clock') === '0') return;
  let FROZEN = params.has('clockAt') ? Math.min(1, Math.max(0, parseFloat(params.get('clockAt')) || 0)) : null;
  // The "before dawn" end. Blue hour, not black: the floor, edges and the yellow / orange cues must stay readable
  // (bench/dawn-clock-browser.cjs holds the darkness limit). The night comes from the sky, the haze, the far land and
  // the blue light; the ground light is kept near the dawn's because a low sun (7 deg) with the shadows on (high quality)
  // put 39% of a west-alley view in near-black. Hence ambient / exposure are ABOVE the dawn's here: the colours are
  // darker and bluer, so what reaches the eye is still dimmer.
  const AMBIENT_NIGHT = 3.5; // see PRE.sunIntensity: the sky light carries the night's readability
  const PRE = {
    haze: 0x6a76a8, skyMid: 0x3b4680, skyTop: 0x141c44, skyLow: 0x3a3f68,
    // 11/29 late: the night has NO sun. A sunrise is read from the DIRECTION of the light (one side of everything lit
    // warm, the other side in shade), not from the brightness. Before this the night kept a 2.4 sun at 13 deg (2.8 at
    // dawn), so the town was already sunlit at night and the morning only got a little warmer. Now the night is a faint
    // cool moonlight and the town is kept readable by the sky light (ambient) instead; the sun comes up at rise.p.
    sunColor: 0x9fb0e8, sunIntensity: .35, sunElevation: 13,
    sky: 0xaab6ec, ground: 0x7a7694, ambient: AMBIENT_NIGHT, exposure: 1.5,
    // The sunrise moment: the visible sun crests the ridge at p = rise.p (Hard: during the second bell) and the sunlight
    // comes in over `width` of p, low (elevation) and gold, then climbs to the plain dawn by p = 1.
    rise: { p: .5, width: [.03, .07], color: 0xffa25e, intensity: 2.7, elevation: 6, crest: 2, ambient: 2.6, exposure: 1.42 },
    // 11/29 (later the same day): was [.4, .44, .72]. The ridges, the sea of clouds and the castle were paler than the sky,
    // so the deepest night already read as daybreak. Darker and bluer: they are silhouettes now, and the dawn has further to go.
    // The light on the town is untouched (docs/WORLD_REVIEW_2026-11-29.md, A).
    far: [.2, .25, .52],           // multiplies the unlit far scenery and the foundation
    glow: .3,                     // the halo under the horizon: a faint warm edge on the mountains from the start
    glowElevation: -5,            // the VISIBLE sun starts under the ridge and climbs to the light's own angle at dawn
    lights: [.3, .75],            // far-scenery.js 'Far lights' (castle and village windows): full until p = .3, out by .75
    // The dawn band (11/29 night): WHERE the morning comes from, as a picture. The dome is one flat gradient in every
    // direction (and it turns with the camera), so the night used to get lighter everywhere at once and nothing said
    // "the sun is coming up over there". The band is a glow low on the horizon under the visible sun (behind the castle
    // and the ridges, which stand dark against it): thin and rose at the darkest point, wider, taller and paler with p.
    // It fades out over the last stretch, when the whole sky has reached the plain dawn (so p = 1 is still mood.js).
    // The morning on the town (look-pass.js SUNLIT_GLSL): the height of the sunlit line along p (hard: the bells come
    // at about p = .29 / .575 / .86) - above every roof at the start, the tower tops after the first bell, the high roofs
    // after the second, the middle after the third, the streets at sunrise. And the bell sweep (a band of sun across the town).
    sunline: [[0, 23], [.29, 14.5], [.575, 8.2], [.86, 3.2], [1, -4]], sunlit: .9, sweep: { span: 45, k: .85, seconds: 2.4 },
    band: { rose: 0xd0607e, gold: 0xffc890, width: [26, 100], height: [5, 24], gain: [.34, .78], out: [.8, 1] },
  };
  // The visible sun and the light are separate: the light keeps a high angle all night (a low sun put 39% of a west-alley
  // view in near-black, see above), and only the halo climbs, so "the sun is coming up" can be seen without dark shadows.
  // A pulse (dawn.js: every 30 s bell and the clear) is a short burst of warm sunlight on the town: the sun gets stronger
  // and warmer, the halo swells and, on the clear, light shafts fan out from it. It only ever adds light.
  const CX = -4, CZ = -6; // the middle of the old town (far-scenery.js uses the same)
  // 12/14 (?townLook=0 = before): the old town's night is a night. At the start of a Normal run (p .18) the sky was already a pale
  // lilac, because the colours blend linearly and 18% of the dawn is a lot of light. Same cure as the temple got the same day
  // (docs/TEMPLE_LOOK_2026-12-14.md): a deeper indigo for the sky and haze only, and skyEase (the SKY's progress is p^3: deep until
  // sunrise, then it breaks fast). The sun, ambient, exposure, sunlit line and bells are untouched: the town is not darker.
  // And the town's faces lean to moonlight until sunrise (look-pass.js, townNight: bluer, a little less colour, the SAME brightness).
  const TOWN_NIGHT = !window.SKY_CANYON_MAP && params.get('townLook') !== '0';
  if (TOWN_NIGHT) Object.assign(PRE, { haze: 0x4b5794, skyMid: 0x2c366e, skyTop: 0x202b6e, skyLow: 0x2c3260, skyEase: 3, far: [.17, .21, .46] }); // the top stays above the darkness limit of bench/dawn-clock-browser.cjs (the temple's top, 0x0a1030, counts as black there)
  const CURE = window.skyCure || null;   // cure.js（?eras=cure）：黒い霧の空から、今の夜明けの空へ戻る
  const PRE_NEXT = window.skyWorld?.next ? { ...PRE, ...window.skyWorld.next.night } : CURE ? { ...PRE, lights: [.8, 1.1] } : null; // ?eras=1：次の時代の夜の色
  if (window.skyWorld?.night) Object.assign(PRE, window.skyWorld.night); // town-worlds.js（?world=）の夜の色
  if (CURE) Object.assign(PRE, CURE.night);
  const townNightOf = p => { const t = Math.min(1, Math.max(0, (p - .40) / .22)); return 1 - t * t * (3 - 2 * t); };
  const townNight = window.skyTownNight ||= { value: 0 };
  if (params.get('sunlit') === '0') { PRE.sunlit = 0; PRE.sweep.k = 0; } // ?sunlit=0: no morning on the town (the sky only)
  const PULSE = { sunBoost: 1.1, warm: 0xffc890, glowSwell: .6, exposure: .14 };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals, mood = window.skyMood;
    // mood.js is a module and runs after this file: skyMoodName is undefined until it has run.
    if (++tries > 400 || (window.skyMoodName && window.skyMoodName !== 'dawn') || (window.SKY_CANYON_MAP && !window.SKY_DAWN_CLOCK)) return clearInterval(timer); // SKY_DAWN_CLOCK：ほかのマップが使うときの合図（お寺）
    if (!game?.ue || !mood || !document.body.dataset.skyMood || !window.skySunDir) return;
    clearInterval(timer);
    try { start(game, mood); } catch (error) { console.warn('dawn clock skipped', error); }
  }, 100);

  function start(game, mood) {
    const scene = game.ue, camera = game.Se, Color = scene.fog.color.constructor;
    const a = new Color(), b = new Color();
    const blend = (from, to, p) => a.set(from).lerp(b.set(to), p).clone();
    let sun = null, hemi = null;
    scene.traverse(o => { if (o.isDirectionalLight && o.castShadow && !sun) sun = o; else if (o.isHemisphereLight && !hemi) hemi = o; });
    if (!sun || !hemi) return;
    const renderer = window.__game?.debug?.renderer;
    const END = { haze: mood.haze, skyMid: mood.skyMid, skyTop: mood.skyTop, skyLow: mood.skyLow,
      sunColor: mood.sun.color, sunIntensity: mood.sun.intensity, sky: mood.hemi.sky, ground: mood.hemi.ground,
      ambient: mood.hemi.ambient, exposure: mood.exposure };
    const [sx, sy, sz] = mood.sun.dir, horizontal = Math.hypot(sx, sz) || 1, endElevation = Math.asin(sy / Math.hypot(sx, sy, sz));
    const heading = [sx / horizontal, sz / horizontal];
    const length = () => window.__game?.RUN_LEN || 120;
    const dome = (camera?.children || []).find(c => c.geometry?.attributes?.color && c.geometry.attributes.position);
    const lerp = (x, y, p) => x + (y - x) * p;
    const glow = () => scene.children.find(o => o.name === 'Sun glow');
    let shown = -1, domeAt = -1, lastTint = '';
    // the visible sun's own direction (mood.js draws the halo along window.skyGlowDir when it is set)
    const glowDir = window.skySunDir.clone(); window.skyGlowDir = glowDir;
    const shafts = buildShafts();
    const BAND_OPACITY = .72; let bandGain = 0;
    const band = buildBand();
    let pulseAt = -1, pulseLen = 0, pulseGain = 0, pulseShafts = false, pulseLeft = 0, glowBase = 0;
    function pulseLevel(now) {
      if (pulseAt < 0) return 0;
      const t = (now - pulseAt) / 1000;
      if (t >= pulseLen) { pulseAt = -1; return 0; }
      const rise = Math.min(1, t / .45), fall = 1 - smooth(pulseLen * .35, pulseLen, t);
      return pulseGain * rise * rise * (3 - 2 * rise) * fall;
    }
    // Light shafts: ONE mesh, a fan of thin additive wedges from the sun, shown only while a clear pulse is on.
    function buildShafts() {
      const G = game.Geom; if (!G?.BufferGeometry) return null;
      const pos = [], col = [], N = 14;
      let seed = 1129; const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + rand() * .3, w = .025 + rand() * .035, len = 150 + rand() * 170, k = .45 + rand() * .55;
        const p1 = [Math.cos(a - w) * len, Math.sin(a - w) * len], p2 = [Math.cos(a + w) * len, Math.sin(a + w) * len];
        pos.push(0, 0, 0, p1[0], p1[1], 0, p2[0], p2[1], 0); col.push(k, k * .86, k * .62, 0, 0, 0, 0, 0, 0);
      }
      const geometry = new G.BufferGeometry();
      geometry.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3));
      geometry.setAttribute('color', new G.Float32Attribute(new Float32Array(col), 3));
      const material = new G.Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
      material.blending = 2; material.side = 2; material.opacity = 0;
      const mesh = new G.Mesh(geometry, material);
      mesh.name = 'Sun shafts'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; mesh.castShadow = mesh.receiveShadow = false;
      mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position).addScaledVector(glowDir, 400); mesh.quaternion.copy(cam.quaternion); mesh.updateMatrixWorld(); };
      scene.add(mesh);
      return mesh;
    }

    // The dawn band: ONE additive mesh, an arc of sky around the sun's heading that follows the camera (490 m out: beyond
    // all the far land, inside the dome). Colour only; repainted with the dome (every 1% of p), hidden at p = 1.
    function buildBand() {
      const G = game.Geom; if (!G?.BufferGeometry) return null;
      const AZ = 30, SPAN = 150, EL = [-8, -3, 0, 3, 7, 12, 19, 28, 40, 54], R = 490, az0 = Math.atan2(heading[1], heading[0]);
      const pos = [], at = [], index = [], rad = Math.PI / 180;
      for (let i = 0; i <= AZ; i++) for (let j = 0; j < EL.length; j++) {
        const a = (i / AZ * 2 - 1) * SPAN, e = EL[j], ce = Math.cos(e * rad);
        pos.push(Math.cos(az0 + a * rad) * ce * R, Math.sin(e * rad) * R, Math.sin(az0 + a * rad) * ce * R); at.push([a, e]);
      }
      for (let i = 0; i < AZ; i++) for (let j = 0; j < EL.length - 1; j++) { const k = i * EL.length + j, n = k + EL.length; index.push(k, n, k + 1, k + 1, n, n + 1); }
      const geometry = new G.BufferGeometry();
      geometry.setAttribute('position', new G.Float32Attribute(new Float32Array(pos), 3));
      geometry.setAttribute('color', new G.Float32Attribute(new Float32Array(pos.length), 3));
      geometry.setIndex(index);
      const material = new G.Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
      material.blending = 2; material.side = 2; material.opacity = BAND_OPACITY;
      const mesh = new G.Mesh(geometry, material);
      mesh.name = 'Dawn band'; mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = mesh.receiveShadow = false;
      mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
      mesh.userData.at = at;
      scene.add(mesh);
      return mesh;
    }
    function paintBand(p) {
      if (!band) return;
      const B = PRE.band, gain = lerp(B.gain[0], B.gain[1], smooth(0, .55, p)) * (1 - smooth(B.out[0], B.out[1], p));
      band.visible = gain > .004; bandGain = gain;
      if (!band.visible) return;
      const width = lerp(B.width[0], B.width[1], smooth(0, 1, p)), height = lerp(B.height[0], B.height[1], p);
      const rose = a.set(B.rose).clone(), gold = b.set(B.gold).clone(), color = band.geometry.attributes.color, at = band.userData.at;
      for (let i = 0; i < at.length; i++) {
        const [az, el] = at[i], side = Math.exp(-(az * az) / (width * width)), up = el >= 0 ? Math.exp(-el / height) : Math.exp(el / 3.5);
        const core = Math.exp(-(az * az) / (width * width * .2)) * (el >= 0 ? Math.exp(-el / (height * .55)) : Math.exp(el / 3.5)); // near the sun: paler, toward gold
        const k = gain * side * up, edge = Math.abs(az) > 149 || el > 53 ? 0 : 1;
        color.setXYZ(i, lerp(rose.r, gold.r, core) * k * edge, lerp(rose.g, gold.g, core) * k * edge, lerp(rose.b, gold.b, core) * k * edge);
      }
      color.needsUpdate = true;
    }

    // The dome is the same three-stop gradient look-pass.js paints, written for an in-between palette.
    // 12/14: PRE.skyEase (a map may set it; the temple does, temple-dress.js) bends the SKY's progress only: p -> p^ease.
    // The blends are linear in light, so at p = .18 (Normal's start) 18% of the dawn already made the night sky a pale
    // lavender. With ease 2 the dome and the haze stay deep until the sunrise and then open quickly. Unset = as before.
    const skyP = p => (PRE.skyEase ? Math.pow(p, PRE.skyEase) : p);
    function paintDome(p0) {
      if (!dome) return;
      const p = skyP(p0);
      const color = dome.geometry.attributes.color, position = dome.geometry.attributes.position;
      const haze = blend(PRE.haze, END.haze, p), mid = blend(PRE.skyMid, END.skyMid, p), top = blend(PRE.skyTop, END.skyTop, p);
      const low = blend(PRE.skyLow, END.skyLow, p), mix = new Color();
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i) / 500;
        mix.copy(haze);
        if (y > 0) { const t = Math.pow(y, .5); if (t < .5) mix.lerp(mid, t * 2); else { mix.copy(mid); mix.lerp(top, (t - .5) * 2); } }
        else mix.lerp(low, Math.min(1, -y * 2));
        color.setXYZ(i, mix.r, mix.g, mix.b);
      }
      color.needsUpdate = true;
    }
    let sweepFrom = -1, sweepC = 0;
    const sunlit = window.skySunlit ||= { height: { value: 999 }, strength: { value: 0 }, sweep: { value: 0 }, sweepK: { value: 0 } };
    const sunlineAt = p => { const L = PRE.sunline; for (let i = 1; i < L.length; i++) if (p <= L[i][0]) { const [p0, h0] = L[i - 1], [p1, h1] = L[i]; return lerp(h0, h1, smooth(p0, p1, p)); } return L[L.length - 1][1]; };
    // Screen edges (screen-vignette.css): night blue -> morning warm with p, and the warm side is where the sun is.
    // 12/04: the three values go on #vignette, the only element that reads them (dawn.css). On <html> each change re-styled
    // every element of the page, several times a second as the camera turns (docs/TEMPLE_PERF_2026-12-04.md).
    const root = document.getElementById('vignette') || document.documentElement; let cssP = '', cssFlash = '', cssSide = '', sideAt = 0;
    const css = (name, value, last) => { if (value !== last) root.style.setProperty(name, value); return value; };
    function sunSide(now) {
      if (now - sideAt < 200) return; sideAt = now;
      const cam = camera; if (!cam) return;
      const v = glowDir.clone().transformDirection(cam.matrixWorldInverse); // camera space: x right, -z ahead
      const x = Math.atan2(v.x, -v.z) / (Math.PI / 2);                     // -1 left edge .. 1 right edge (beyond = behind)
      cssSide = css('--dawn-sx', (50 + 50 * Math.max(-1.2, Math.min(1.2, x))).toFixed(0) + '%', cssSide);
    }
    function apply(p) {
      const haze = blend(PRE.haze, END.haze, skyP(p));
      scene.background?.copy?.(haze); scene.fog?.color.copy(haze);
      // the sun: moonlight until the crest, then the sunrise comes in low and gold and climbs to the plain dawn
      const R = PRE.rise, up = smooth(R.p - R.width[0], R.p + R.width[1], p), after = smooth(R.p, 1, p), rad = Math.PI / 180;
      const elevation = lerp(PRE.sunElevation * rad, lerp(R.elevation * rad, endElevation, after), up);
      window.skySunDir.set(heading[0] * Math.cos(elevation), Math.sin(elevation), heading[1] * Math.cos(elevation)).normalize();
      sun.color.copy(blend(PRE.sunColor, R.color, up)).lerp(b.set(END.sunColor), after); sun.intensity = lerp(PRE.sunIntensity, lerp(R.intensity, END.sunIntensity, after), up);
      hemi.color.copy(blend(PRE.sky, END.sky, p)); hemi.groundColor.copy(blend(PRE.ground, END.ground, p));
      // the sky light holds the night's level until the sun is up (it dropped with p before: just before the crest the
      // town had neither, 14% near-black in a fixed view), then hands over to the sun
      window.skyAmbient = lerp(PRE.ambient, lerp(R.ambient, END.ambient, after), up);
      if (renderer) renderer.toneMappingExposure = lerp(PRE.exposure, lerp(R.exposure, END.exposure, after), up);
      const tint = PRE.far.map(v => lerp(v, 1, skyP(p)));
      for (const mesh of [window.skyFarScenery?.mesh, window.skyTownFoundation?.mesh]) mesh?.material?.color?.setRGB(...tint);
      const lights = window.skyFarScenery?.lights;
      if (lights) { const k = (1 - smooth(PRE.lights[0], PRE.lights[1], p)) * (CURE ? CURE.lamp() : 1); lights.material.opacity = k; lights.visible = k > .01; }
      if (PRE_NEXT && window.skyEra) { // the next era's far land, foundation and lights take their own night (they are hidden or clipped by the wave)
        const near = PRE_NEXT.far.map(v => lerp(v, 1, skyP(p))); for (const mesh of [window.skyFarSceneryNext?.mesh, window.skyTownFoundationNext?.mesh]) mesh?.material?.color?.setRGB(...near);
        const e = window.skyEra, l = window.skyFarSceneryNext?.lights; // the wave clips the lamps with the towers they hang on
        if (lights && e.k === 1) lights.visible = false;
        if (l) { l.material.opacity = 1 - smooth(PRE_NEXT.lights[0], PRE_NEXT.lights[1], p); l.visible = !l.userData.era.sent || ((e.running || e.k > 0) && l.material.opacity > .01); }
      }
      window.skyWorldTint?.(skyP(p)); // town-worlds.js の飾りの明るさ
      window.skyEaveLights?.set((1 - smooth(PRE.lights[0], PRE.lights[1], p)) * (CURE ? CURE.lamp() : 1)); // eave-lights.js (12/22): the lanterns go out with the castle's windows
      // the visible sun: under the ridge until the crest (rise.crest deg at rise.p), then up with the light
      const ge = p < R.p ? lerp(PRE.glowElevation * rad, R.crest * rad, p / R.p) : lerp(R.crest * rad, endElevation, smooth(R.p, 1, p));
      glowDir.set(heading[0] * Math.cos(ge), Math.sin(ge), heading[1] * Math.cos(ge)).normalize();
      glowBase = lerp(PRE.glow, 1, smooth(0, .7, p));
      if (Math.abs(p - domeAt) >= .01 || p === 1 || p === 0) { paintDome(p); paintBand(p); domeAt = p; }
      sunlit.height.value = sunlineAt(p); sunlit.strength.value = PRE.sunlit;
      townNight.value = TOWN_NIGHT ? townNightOf(p) : 0;
      cssP = css('--dawn-p', p.toFixed(2), cssP);
    }
    // the pulse on top of apply(p): only adds sunlight, then returns exactly to apply(p)'s values
    function applyPulse(level) {
      const g = glow();
      if (g) { g.material.opacity = Math.min(1, glowBase * (1 + PULSE.glowSwell * level)); const s = 420 * (1 + PULSE.glowSwell * level); g.scale.set(s, s, 1); }
      if (level > 0) {
        sun.intensity *= 1 + PULSE.sunBoost * level;
        sun.color.lerp(b.set(PULSE.warm), .75 * level); hemi.color.lerp(b.set(PULSE.warm), .25 * level);
        if (renderer) renderer.toneMappingExposure *= 1 + PULSE.exposure * level;
      }
      if (shafts) { const o = pulseShafts ? Math.min(1, level * 1.3) * .5 : 0; shafts.material.opacity = o; shafts.visible = o > .01; }
      if (band) band.material.opacity = Math.min(1, BAND_OPACITY * (1 + .45 * level)); // a bell: the band flares for a moment
    }
    function progress() {
      if (FROZEN !== null) return FROZEN;
      if (window.skyGuidedMode || window.skyPracticeMode) return 1;
      // dawn.js (the "until sunrise" presentation) may say how far along the night a real run is: where each difficulty
      // starts (deeper night on harder levels) and the visible steps after each 30 s bell. null = use the plain clock.
      const shaped = window.skyDawnProgress?.(game.z?.t || 0);
      if (typeof shaped === 'number') return Math.min(1, Math.max(0, shaped));
      const x = Math.min(1, Math.max(0, (game.z?.t || 0) / length()));
      return .5 - .5 * Math.cos(Math.PI * x); // ease in and out: the first seconds stay readable, the last ones open up
    }
    // What this file last wrote, to notice when something else has painted over it. look-pass.js repaints the sky, the
    // haze and the dome with the plain dawn when the static world merge is ready, and far-scenery.js / town-foundation.js
    // build their meshes when they are ready; on some devices that is AFTER the first apply(). The run clock is held
    // during the plane and the glide, so p did not move and nothing was written again: the flight was in full daylight
    // and the night fell a second after the landing. Now a foreign haze colour or a new mesh re-applies everything.
    let wroteHaze = -1, sawFar = null, sawFoundation = null;
    const overwritten = () => (scene.fog && scene.fog.color.getHex() !== wroteHaze) || window.skyFarScenery?.mesh !== sawFar || window.skyTownFoundation?.mesh !== sawFoundation;
    function frame(now) {
      const p = progress(), level = pulseLevel(now);
      if (shown >= 0 && overwritten()) { shown = -1; domeAt = -1; }
      // while a pulse runs (and once right after it) the light is set every frame; otherwise only when p moves
      if (level > 0 || pulseLeft > 0 || Math.abs(p - shown) >= .002 || (p !== shown && (p === 0 || p === 1))) {
        apply(p); shown = p; applyPulse(level); pulseLeft = level > 0 ? 1 : 0;
        // the bell sweep: a band of sun runs across the town from the sun's side to the far side during the pulse
        // centred on where the player looks from, so it always washes past them (a town-wide sweep passed in a blink)
        if (pulseAt >= 0) {
          if (sweepFrom !== pulseAt) { sweepFrom = pulseAt; sweepC = camera.position.x * heading[0] + camera.position.z * heading[1]; }
          const t = Math.min(1, (now - pulseAt) / 1000 / PRE.sweep.seconds);
          sunlit.sweep.value = sweepC + PRE.sweep.span * (1 - 2 * smooth(0, 1, t)); sunlit.sweepK.value = PRE.sweep.k * (1 - smooth(.75, 1, t)) * Math.min(1, pulseGain * 1.2);
        } else sunlit.sweepK.value = 0;
        cssFlash = css('--dawn-flash', (Math.round(level * 20) / 20).toFixed(2), cssFlash);
        wroteHaze = scene.fog ? scene.fog.color.getHex() : -1; sawFar = window.skyFarScenery?.mesh; sawFoundation = window.skyTownFoundation?.mesh;
      }
      sunSide(now);
      requestAnimationFrame(frame);
    }
    // pulse(gain, seconds, shafts): dawn.js calls it on each bell (small) and on the clear (full, with shafts).
    const pulse = (gain = .5, seconds = 2.2, withShafts = false) => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { gain *= .4; withShafts = false; }
      pulseAt = performance.now(); pulseLen = seconds; pulseGain = Math.min(1, gain); pulseShafts = withShafts;
    };
    // ?eras=1（town-worlds.js）：空・もや・光の数字を、今の時代（k = 0）から次の時代（k = 1）へ混ぜる
    const HEX = new Set(['haze', 'skyMid', 'skyTop', 'skyLow', 'sunColor', 'sky', 'ground', 'rose', 'gold', 'color']);
    const mixed = (x, y, k, key) => typeof y === 'number' ? (HEX.has(key) ? blend(x, y, k).getHex() : lerp(x, y, k)) : Array.isArray(y) ? y.map((v, i) => mixed(x[i], v, k)) : y && typeof y === 'object' ? Object.fromEntries(Object.keys(y).map(n => [n, mixed(x[n], y[n], k, n)])) : y;
    let ERA = null;
    if (CURE) ERA = { pre: [{ ...PRE }, PRE_NEXT], end: [{ ...END, ...CURE.end }, { ...END }] };
    else if (PRE_NEXT) { const m = window.skyWorld.next.mood; ERA = { pre: [{ ...PRE }, PRE_NEXT], end: [{ ...END }, { haze: m.haze, skyMid: m.skyMid, skyTop: m.skyTop, skyLow: m.skyLow, sunColor: m.sun.color, sunIntensity: m.sun.intensity, sky: m.hemi.sky, ground: m.hemi.ground, ambient: m.hemi.ambient, exposure: m.exposure }] }; }
    const era = k => { if (!ERA) return; for (const [out, [x, y]] of [[PRE, ERA.pre], [END, ERA.end]]) for (const key of Object.keys(y)) out[key] = k === 0 ? x[key] : k === 1 ? y[key] : mixed(x[key], y[key], k, key); shown = -1; domeAt = -1; };
    window.skyDawnClock = { era: ERA && era, progress: () => shown, pre: PRE, end: END, rise: PRE.rise.p, sunUp: p => smooth(PRE.rise.p - PRE.rise.width[0], PRE.rise.p + PRE.rise.width[1], p), pulse, pulsing: () => pulseAt >= 0, glowDir, band, bandGain: () => bandGain,
      setFrozen(p) { FROZEN = p; shown = -1; domeAt = -1; }, // 撮影・検査用：夜の進み具合を止める（null で戻す）
      refresh() { shown = -1; domeAt = -1; } }; // refresh: re-apply after PRE is edited (tuning)
    requestAnimationFrame(frame);
  }
})();
