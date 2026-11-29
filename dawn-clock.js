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
  const FROZEN = params.has('clockAt') ? Math.min(1, Math.max(0, parseFloat(params.get('clockAt')) || 0)) : null;
  // The "before dawn" end. Blue hour, not black: the floor, edges and the yellow / orange cues must stay readable
  // (bench/dawn-clock-browser.cjs holds the darkness limit). The night comes from the sky, the haze, the far land and
  // the blue light; the ground light is kept near the dawn's because a low sun (7 deg) with the shadows on (high quality)
  // put 39% of a west-alley view in near-black. Hence ambient / exposure are ABOVE the dawn's here: the colours are
  // darker and bluer, so what reaches the eye is still dimmer.
  const PRE = {
    haze: 0x6a76a8, skyMid: 0x3b4680, skyTop: 0x141c44, skyLow: 0x3a3f68,
    sunColor: 0xa3b4ec, sunIntensity: 2.4, sunElevation: 13,
    sky: 0xaab6ec, ground: 0x7a7694, ambient: 2.4, exposure: 1.5,
    far: [.4, .44, .72],           // multiplies the unlit far scenery and the foundation
    glow: 0,                      // the sun's halo only appears as the sun comes up
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__skyInternals, mood = window.skyMood;
    // mood.js is a module and runs after this file: skyMoodName is undefined until it has run.
    if (++tries > 400 || (window.skyMoodName && window.skyMoodName !== 'dawn') || window.SKY_CANYON_MAP) return clearInterval(timer);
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

    // The dome is the same three-stop gradient look-pass.js paints, written for an in-between palette.
    function paintDome(p) {
      if (!dome) return;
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
    function apply(p) {
      const haze = blend(PRE.haze, END.haze, p);
      scene.background?.copy?.(haze); scene.fog?.color.copy(haze);
      const elevation = lerp(PRE.sunElevation * Math.PI / 180, endElevation, p);
      window.skySunDir.set(heading[0] * Math.cos(elevation), Math.sin(elevation), heading[1] * Math.cos(elevation)).normalize();
      sun.color.copy(blend(PRE.sunColor, END.sunColor, p)); sun.intensity = lerp(PRE.sunIntensity, END.sunIntensity, p);
      hemi.color.copy(blend(PRE.sky, END.sky, p)); hemi.groundColor.copy(blend(PRE.ground, END.ground, p));
      window.skyAmbient = lerp(PRE.ambient, END.ambient, p);
      if (renderer) renderer.toneMappingExposure = lerp(PRE.exposure, END.exposure, p);
      const tint = PRE.far.map(v => lerp(v, 1, p));
      for (const mesh of [window.skyFarScenery?.mesh, window.skyTownFoundation?.mesh]) mesh?.material?.color?.setRGB(...tint);
      const g = glow(); if (g) g.material.opacity = smooth(.35, 1, p);
      if (Math.abs(p - domeAt) >= .01 || p === 1 || p === 0) { paintDome(p); domeAt = p; }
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
    function frame() {
      const p = progress();
      if (Math.abs(p - shown) >= .002 || (p !== shown && (p === 0 || p === 1))) { apply(p); shown = p; }
      requestAnimationFrame(frame);
    }
    window.skyDawnClock = { progress: () => shown, pre: PRE, end: END, refresh() { shown = -1; domeAt = -1; } }; // refresh: re-apply after PRE is edited (tuning)
    requestAnimationFrame(frame);
  }
})();
