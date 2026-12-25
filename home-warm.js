// Work that otherwise lands on the start tap or on the first frames of a run, done on the home screen instead
// (2026-12-04, docs/TEMPLE_PERF_2026-12-04.md). The home picture covers the canvas, so the scene is drawn only 4 times
// a second there (render-idle.js) and the phone has time to spare. Every step only fills a cache that the run would
// fill anyway with the same values; nothing about the game changes. ?homeWarm=0 turns it off.
//   1. zombie leap/drop edges: the first body sweep of each (zombie-routing.js warm). Safari has no
//      requestIdleCallback, so the old idle warm-up (3 ms every 60 ms) needed about 25 s; a run started sooner did
//      the rest inside the start tap (0.4-0.8 s on the temple map in a desktop browser).
//   2. weapon supplies: the landing/headroom test per node (weapon-drops.js warm), also done inside the start tap.
//   2b. the stalker's bigger body on the same leap/drop edges, only when the stalker is on (legacy difficulty).
//   3. textures already in the scene (gun, hands, body: about 15) are uploaded and their shaders compiled, instead of
//      on the first drawn frame of the run.
//   4. (2026-12-19, docs/PERF_CONTROLS_2026-12-19.md) the runner is hidden on the home screen, so its vertex buffers and
//      its morph-target textures (271 poses, about 37 MB of float texels) were uploaded on the first drawn frame of
//      the first run. Here it is drawn once into one covered pixel, with everything else hidden and the lights left
//      as they are (same shaders). ?homePrime=0 turns only this step off.
//   5. (2026-12-19, same document) what the run otherwise shows the GPU for the first time in the middle of play, where
//      it stopped a phone for 100-450 ms outside our frame (iPhone records: 10-15 s, 25-30 s, 55-60 s, 75 s):
//      the SG/SMG/MG models (fetched 2-7 s into the run), the four town zombies (4 MB of texture each, on their first
//      spawn), the zombie shaders, the far/near/low bodies, the dog, and the boss's re-tinted copy (a new shader at 1:15).
//      The gun models are requested here; every zombie model is drawn once, one per tick, into the same covered pixel.
//   (2026-12-24, docs/DEVICE_FPS_2026-12-24.md) Steps 3-5 build shaders for the lights as they are, and dropping the
//      shadows rebuilds every one of them. So they wait for the measurement that may drop them (quality-probe.js), and
//      if the shadows are switched later (that measurement, the settings), they are done again.
//   (2026-12-25, docs/ENTRY_SMOOTH_2026-12-25.md) Whoever presses the moment the button opens got all of this inside the tap
//      (1.0 s on an M1 Mac, 0.2 s after a wait of 4.5 s). So steps 1 and 2 no longer wait for the button: they run from the
//      moment the page's own code is done, while the runner is still on its way. And behind the first-visit card - a still
//      picture, like the loading cover - the rest runs at the same full speed.
(() => {
  if (new URLSearchParams(location.search).get('homeWarm') === '0') return;
  const TICK = 40, BUDGET = 8;
  // 2026-12-13: while a page opened from the map list is behind its loading cover (html.sky-go, home-focus.js), nothing
  // on screen can stutter, so the warm-up runs at full speed (it used to take about 6 s there at the home pace).
  const covered = () => document.documentElement.classList.contains('sky-go') || !!window.skyOnboarding?.splashVisible;
  let parsed = document.readyState === 'complete';
  document.addEventListener('DOMContentLoaded', () => { parsed = true; }, { once: true });
  const stats = { ticks: 0, routing: false, supplies: false, stalker: false, textures: 0, compiles: 0, primed: false, primeMs: 0, ms: 0, errors: 0 };
  const PRIME = new URLSearchParams(location.search).get('homePrime') === '0' ? [] : ['Unity challenge human', 'Occluded player silhouette'];
  const PRIME_REST = new URLSearchParams(location.search).get('homePrime') !== '0';
  let restQueue = null, gunsAsked = false;
  let primedModels = new WeakSet(), builtWith = null, heldSince = 0;
  // A model that arrives after the first pass (a slow phone: the page loads them one after another) is drawn on a later
  // home tick: once a second, look for models not drawn yet.
  let restLookedAt = 0;
  const unprimed = () => (window.__skyInternals?.zombieModels?.() || []).some(ent => ent.scene && !primedModels.has(ent)) ||
    (window.skyDogModel?.template?.() && !primedModels.has(window.skyDogModel.template()));
  let queue = [], scannedAt = -1e9, compiledFor = -1, uploadedSinceCompile = 0;
  const home = () => !window.__hold && window.__skyInternals?.modeRef?.() === 'menu';
  const materialsOf = o => Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
  // Same test as WebGLTextures.setTexture2D: a texture with data that the renderer has not uploaded in this version.
  const pending = (renderer, t) => t && t.isTexture && !t.isRenderTargetTexture && !t.isVideoTexture && t.version > 0 &&
    renderer.properties.get(t).__version !== t.version && t.image && t.image.complete !== false;
  function scenes() {
    const game = window.__game, internals = window.__skyInternals;
    return [[game?.debug?.scene, game?.debug?.camera], [internals?.fo, internals?.za]].filter(([s, c]) => s && c);
  }
  // 2026-12-24: the knife of the first-person hands hangs on no scene until a run starts (index.html nM), so the walks
  // over the scenes missed it: its shader was built and its picture uploaded in the run, the first time the view came
  // close to a wall.
  const handKnife = () => { const knife = window.__skyInternals?.uh; return knife && !knife.parent ? knife : null; };
  function scan(renderer) {
    const found = new Set();
    for (const scene of [...scenes().map(([scene]) => scene), handKnife()].filter(Boolean)) scene.traverse(o => {
      for (const m of materialsOf(o)) for (const key in m) if (pending(renderer, m[key])) found.add(m[key]);
    });
    queue = [...found];
  }
  // Draws the hidden runner once so the GPU has its buffers and morph textures before the run. Only top-level
  // children are switched (and put back); lights keep their state so no other shader variant is built; the shadow
  // maps are not redrawn. One pixel in the corner of the canvas, which the home picture covers.
  function prime(renderer) {
    const [scene, camera] = scenes()[0] || [];
    if (!scene || !PRIME.length) return true;
    const targets = PRIME.map(name => scene.children.find(o => o.name === name)).filter(o => o && !o.visible);
    if (!targets.length) return true;
    const began = performance.now(), box = () => ({ copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const kept = scene.children.map(o => [o, o.visible]), viewport = renderer.getViewport(box()), scissor = renderer.getScissor(box());
    const scissorTest = renderer.getScissorTest(), shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    try {
      for (const o of scene.children) if (!o.isLight) o.visible = targets.includes(o);
      shadows.autoUpdate = false; shadows.needsUpdate = false;
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    } finally {
      for (const [o, visible] of kept) o.visible = visible;   // by object, not by index: a render hook may add or remove children
      shadows.autoUpdate = auto; shadows.needsUpdate = needs;
      renderer.setViewport(viewport.x, viewport.y, viewport.z, viewport.w); renderer.setScissor(scissor.x, scissor.y, scissor.z, scissor.w);
      renderer.setScissorTest(scissorTest);
      stats.primeMs = Math.round(performance.now() - began);
    }
    return true;
  }
  // Draws `root` (not in the scene) once into the covered pixel: everything in the scene hidden but the lights, the root
  // added for the draw and taken out again, not culled, shadows not redrawn. `before`/`after` swap geometry or materials.
  function drawAlone(renderer, root) {
    const [scene, camera] = scenes()[0] || [];
    if (!scene || !root || root.parent) return;
    const box = () => ({ copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } });
    const kept = scene.children.map(o => [o, o.visible]), culled = [], viewport = renderer.getViewport(box()), scissor = renderer.getScissor(box());
    const scissorTest = renderer.getScissorTest(), shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    try {
      for (const o of scene.children) if (!o.isLight) o.visible = false;
      root.traverse(o => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      scene.add(root); root.updateMatrixWorld(true);
      shadows.autoUpdate = false; shadows.needsUpdate = false;
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    } finally {
      scene.remove(root);
      for (const o of culled) o.frustumCulled = true;
      for (const [o, visible] of kept) o.visible = visible;
      shadows.autoUpdate = auto; shadows.needsUpdate = needs;
      renderer.setViewport(viewport.x, viewport.y, viewport.z, viewport.w); renderer.setScissor(scissor.x, scissor.y, scissor.z, scissor.w);
      renderer.setScissorTest(scissorTest);
    }
  }
  // The steps of 5, built once every model has arrived (each a function; one runs per tick).
  function restSteps() {
    const models = window.__skyInternals?.zombieModels?.() || [], look = window.skyCharacterLook, dog = window.skyDogModel;
    // Wait (up to 8 s from the first ask) for the zombie models (the page loads them one after another), their low
    // bodies and the dog; then draw what has arrived. A model that arrives later is drawn on its first spawn, as before.
    const now = performance.now(); restSteps.since ??= now;
    const waiting = models.length < 5 || models.some(ent => !ent.lo) || (dog && !dog.template?.() && !dog.stats?.failed);
    if (waiting && now - restSteps.since < 8000) return null;
    const steps = [];
    for (const ent of models) {
      const root = ent.scene, town = ent.kind === 'existing';
      if (!root || primedModels.has(ent)) continue;
      primedModels.add(ent); stats.models = (stats.models || 0) + 1;
      let mesh = null; root.traverse(o => { if (o.isSkinnedMesh && !o.userData.skyInkHull && !mesh) mesh = o; });
      const shapes = [...new Set([mesh?.geometry, ent.originalHi, ent.nearHi, ent.hi, ent.lo].filter(Boolean))];
      steps.push(renderer => {
        // The page's first body of each model lights it with its own texture (index.html zMeshyBuild, `src.lit`), which
        // changes the shader: done here the same way, once, so the first body finds it done.
        if (!ent.lit) { ent.lit = 1; root.traverse(o => { if (o.isSkinnedMesh && o.material && o.material.map) { o.material.emissive.set(16777215); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = .3; o.material.needsUpdate = true; } }); }
        if (look?.primeLook) look.primeLook(root, town);   // the zombie's own look, as its first dress would do
        if (!mesh) return drawAlone(renderer, root);
        const own = mesh.geometry;
        try { for (const shape of shapes) { mesh.geometry = shape; drawAlone(renderer, root); } } finally { mesh.geometry = own; }
      });
      // The boss is a zombie whose materials are cloned and re-tinted (boss-zombie.js tint): a clone has no look hook, so
      // it is its own shader. The clones are kept (not disposed), so the shader stays built for the run.
      steps.push(renderer => {
        const swapped = [];
        root.traverse(o => { if (o.isMesh && o.material && !o.userData.skyInkHull) { swapped.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); } });
        try { drawAlone(renderer, root); } finally { for (const [o, m] of swapped) o.material = m; }
      });
      // 2026-12-25 (docs/BIG_ZOMBIE_2026-12-25.md): the boss now has its own paint (glowing fists, character-look.js), a shader of its own.
      // Same swap, with that paint, on the bodies it can wear.
      if (!town && look?.bigMaterial && window.skyBossZombie?.bigLook) steps.push(renderer => {
        const swapped = [];
        root.traverse(o => { if (o.isSkinnedMesh && o.material && !o.userData.skyInkHull && !Array.isArray(o.material)) { swapped.push([o, o.material]); o.material = look.bigMaterial(o.material); } });
        try { drawAlone(renderer, root); } finally { for (const [o, m] of swapped) o.material = m; }
      });
    }
    const dogRoot = dog?.template?.();
    if (dogRoot && !primedModels.has(dogRoot)) { primedModels.add(dogRoot); steps.push(renderer => drawAlone(renderer, dogRoot)); }
    return steps;
  }
  function tick() {
    const fast = covered(), budget = fast ? 45 : BUDGET;
    setTimeout(tick, fast ? 4 : TICK);
    if (!home()) return;
    const renderer = window.__game?.debug?.renderer, ready = !!window.skyStartReadiness?.ready;
    if (!renderer || !ready && !(parsed && document.body.dataset.skyGameExtensionsReady === 'true')) return;
    const begin = performance.now(); stats.ticks++;
    try {
      if (!stats.routing) stats.routing = window.skyZombieRouting?.warm?.(budget) !== false;
      if (stats.routing && !stats.supplies) stats.supplies = window.skyWeaponDrops?.warm?.(budget) !== false;
      // 付きまといが出る設定（自由調整）のときだけ、その体の跳びの判定も（zombie-routing.js warmBody。初回の道の計算が
      // 120〜180 ms かかっていた。docs/DEAD_ENDS_2026-12-08.md 12-5）。
      if (stats.supplies && !stats.stalker && window.skyChallenge?.value?.('stalkerOn', true))
        stats.stalker = window.skyZombieRouting?.warmBody?.({ r: .42, h: 2.4 }, budget) !== false;
      if (!ready) { stats.early = Math.round((stats.early || 0) + performance.now() - begin); return; }   // the rest needs the models
      const shadows = renderer.shadowMap.enabled;
      if (builtWith !== null && builtWith !== shadows) {
        builtWith = null; compiledFor = -1; restQueue = null; primedModels = new WeakSet(); stats.primed = stats.rest = false; stats.again = (stats.again || 0) + 1;
        if (restSteps.since) restSteps.since = begin - 8000;   // the models have arrived: no second wait
      }
      const probe = window.skyQualityProbe?.state;
      if (stats.supplies && builtWith === null && (probe === 'wait' || probe === 'busy') && window.skyRenderQuality?.probeWanted && begin - (heldSince ||= begin) < 6000) return;
      if (performance.now() - begin < budget / 2) {
        if (!queue.length && begin - scannedAt > 2000) { scannedAt = begin; scan(renderer); }
        // One texture per tick: an upload decodes the image, which can take tens of milliseconds on a phone.
        const texture = queue.shift();
        if (texture && pending(renderer, texture)) { renderer.initTexture(texture); stats.textures++; uploadedSinceCompile++; }
        else if (!queue.length && (uploadedSinceCompile || compiledFor < 0)) {
          // Shaders for every material in the scene, hidden ones included (three r160 compile), with the scene's lights.
          builtWith = shadows;
          for (const [scene, camera] of scenes()) renderer.compile(scene, camera);
          if (handKnife()) renderer.compile(handKnife(), window.__skyInternals.za, window.__skyInternals.fo);
          compiledFor = stats.textures; uploadedSinceCompile = 0; stats.compiles++;
        } else if (!queue.length && !stats.primed) stats.primed = prime(renderer);
        else if (!queue.length && PRIME_REST && stats.rest && begin - restLookedAt > 1000) {
          restLookedAt = begin;
          if (unprimed()) { stats.rest = false; restQueue = null; restSteps.since = begin - 8000; }
        }
        else if (!queue.length && PRIME_REST && !stats.rest) {
          // The guns first: their textures arrive into the scene and the scan above uploads them on later ticks.
          // 2026-12-24: and the knife of the third-person view (human-view.js), which was fetched, uploaded and compiled at its first stab.
          if (!gunsAsked) { gunsAsked = true; for (const key of ['sg', 'smg', 'mg']) window.__skyEnsureWeaponDetail?.(key); window.skyHumanView?.loadKnife?.(); }
          if (!restQueue) restQueue = restSteps();
          if (restQueue) {
            const step = restQueue.shift(), began = performance.now();
            if (step) { step(renderer); stats.restSteps = (stats.restSteps || 0) + 1; stats.restMs = (stats.restMs || 0) + Math.round(performance.now() - began); }
            if (!restQueue.length) { stats.rest = true; scannedAt = -1e9; uploadedSinceCompile++; }
          }
        }
      }
    } catch { stats.errors++; }
    stats.ms += performance.now() - begin;
  }
  // 2026-12-25 (shader-load.js): the runner alone, just before the start button opens. Its poses are the largest upload of the first
  // frame, and most people press within a second. If the shadows are dropped later, step 4 comes round again as before.
  const primeRunner = () => { const renderer = window.__game?.debug?.renderer; if (stats.primed || !renderer) return; try { stats.primed = prime(renderer); } catch { stats.errors++; } };
  window.skyHomeWarm = { stats, primeRunner };
  setTimeout(tick, 50);
})();
