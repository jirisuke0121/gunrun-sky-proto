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
(() => {
  if (new URLSearchParams(location.search).get('homeWarm') === '0') return;
  const TICK = 40, BUDGET = 8;
  // 2026-12-13: while a page opened from the map list is behind its loading cover (html.sky-go, home-focus.js), nothing
  // on screen can stutter, so the warm-up runs at full speed (it used to take about 6 s there at the home pace).
  const covered = () => document.documentElement.classList.contains('sky-go');
  const stats = { ticks: 0, routing: false, supplies: false, stalker: false, textures: 0, compiles: 0, primed: false, primeMs: 0, ms: 0, errors: 0 };
  const PRIME = new URLSearchParams(location.search).get('homePrime') === '0' ? [] : ['Unity challenge human', 'Occluded player silhouette'];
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
  function scan(renderer) {
    const found = new Set();
    for (const [scene] of scenes()) scene.traverse(o => {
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
  function tick() {
    const fast = covered(), budget = fast ? 45 : BUDGET;
    setTimeout(tick, fast ? 4 : TICK);
    if (!home()) return;
    const renderer = window.__game?.debug?.renderer;
    if (!renderer || !window.skyStartReadiness?.ready) return;
    const begin = performance.now(); stats.ticks++;
    try {
      if (!stats.routing) stats.routing = window.skyZombieRouting?.warm?.(budget) !== false;
      if (stats.routing && !stats.supplies) stats.supplies = window.skyWeaponDrops?.warm?.(budget) !== false;
      // 付きまといが出る設定（自由調整）のときだけ、その体の跳びの判定も（zombie-routing.js warmBody。初回の道の計算が
      // 120〜180 ms かかっていた。docs/DEAD_ENDS_2026-12-08.md 12-5）。
      if (stats.supplies && !stats.stalker && window.skyChallenge?.value?.('stalkerOn', true))
        stats.stalker = window.skyZombieRouting?.warmBody?.({ r: .42, h: 2.4 }, budget) !== false;
      if (performance.now() - begin < budget / 2) {
        if (!queue.length && begin - scannedAt > 2000) { scannedAt = begin; scan(renderer); }
        // One texture per tick: an upload decodes the image, which can take tens of milliseconds on a phone.
        const texture = queue.shift();
        if (texture && pending(renderer, texture)) { renderer.initTexture(texture); stats.textures++; uploadedSinceCompile++; }
        else if (!queue.length && (uploadedSinceCompile || compiledFor < 0)) {
          // Shaders for every material in the scene, hidden ones included (three r160 compile), with the scene's lights.
          for (const [scene, camera] of scenes()) renderer.compile(scene, camera);
          compiledFor = stats.textures; uploadedSinceCompile = 0; stats.compiles++;
        } else if (!queue.length && !stats.primed) stats.primed = prime(renderer);
      }
    } catch { stats.errors++; }
    stats.ms += performance.now() - begin;
  }
  window.skyHomeWarm = { stats };
  setTimeout(tick, covered() ? 50 : 1000);
})();
