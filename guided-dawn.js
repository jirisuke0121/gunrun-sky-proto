// The first-play course (canyon.html?learn=1) under the same sky as the old town: the fortress town above the sea of
// clouds, at full dawn. It is the first thing a new player sees, and it used to be a sand-coloured box city under a flat
// haze - a different world from the home picture and the real run. Look only:
//   - sky dome, haze and light colours take the dawn numbers of mood.js (the same table the old town uses, p = 1:
//     practice and the guided course never run the dawn clock)
//   - far-scenery.js draws the sea of clouds, the ridges, the castle and the villages (ONE mesh, +1 draw call);
//     here it follows the camera, so the 270 m lane never walks into it (see the note in far-scenery.js)
//   - guided-art.js paints the blocks in the town's materials (stone / plaster and timber / wood / slate)
// The sun keeps its angle (this page has no light hook, and the lessons want short shadows). Collision, the course,
// the lessons and the prompts are untouched. ?guidedLook=sand or ?mood=noon: the look before this file.
const GUIDED_SUN = 1.9;
if (window.skyGuidedScene && window.skyGuidedTownLook) {
  await import('./mood.js?v=20261129-sunrise-v1'); // only for window.skyMood; its own light hook does not exist on this page
  const mood = window.skyMood;
  if (mood) {
    const wait = () => new Promise(resolve => {
      let tries = 0;
      const timer = setInterval(() => {
        const game = window.__skyInternals;
        if (game?.ue && game.Se && window.__game?.debug?.renderer) { clearInterval(timer); resolve(game); }
        else if (++tries > 400) { clearInterval(timer); resolve(null); }
      }, 100);
    });
    const game = await wait();
    if (game) {
      try {
        const scene = game.ue, camera = game.Se;
        scene.background?.set?.(mood.haze);
        scene.fog?.color.set(mood.haze);
        // Same three-stop gradient as look-pass.js recolourSky (warm horizon -> mid band -> deep top; lower sky below).
        for (const child of camera.children || []) {
          const color = child.geometry?.attributes?.color, position = child.geometry?.attributes?.position;
          if (!color || !position) continue;
          const horizon = child.material.color.clone().set(mood.haze), top = horizon.clone().set(mood.skyTop);
          const low = horizon.clone().set(mood.skyLow), mid = horizon.clone().set(mood.skyMid), mix = horizon.clone();
          for (let i = 0; i < position.count; i++) {
            const y = position.getY(i) / 500;
            mix.copy(horizon);
            if (y > 0) { const t = Math.pow(y, .5); if (t < .5) mix.lerp(mid, t * 2); else { mix.copy(mid); mix.lerp(top, (t - .5) * 2); } }
            else mix.lerp(low, Math.min(1, -y * 2));
            color.setXYZ(i, mix.r, mix.g, mix.b);
          }
          color.needsUpdate = true;
        }
        let sun = null, hemi = null;
        scene.traverse(o => { if (o.isDirectionalLight && o.castShadow && !sun) sun = o; else if (o.isHemisphereLight && !hemi) hemi = o; });
        // The sun is high here (about 64 degrees, the page default), so the full dawn strength would bleach the floor:
        // take the dawn colours, and only part of the dawn's sun strength.
        if (sun) { sun.color.set(mood.sun.color); sun.intensity = GUIDED_SUN; }
        if (hemi) { hemi.color.set(mood.hemi.sky); hemi.groundColor.set(mood.hemi.ground); }
        window.__game.debug.renderer.toneMappingExposure = mood.exposure;
        document.body.dataset.skyMood = 'dawn'; // far-scenery.js waits for this
        window.skyGuidedDawn = { sun: GUIDED_SUN, exposure: mood.exposure };
        await import('./far-scenery.js?v=20261129-lights-v1');
      } catch (error) { console.warn('guided dawn skipped', error); }
    }
  }
}
