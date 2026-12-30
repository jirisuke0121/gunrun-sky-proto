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
//   6. (2026-12-29, docs/TRAP_SPOTS_2026-12-29.md 10-10) what a run draws for the first time without any model arriving: the twin of the decoy, the flashbang,
//      the banded pillar of an SR crate (made on first use: `sample` of each file, drawn once and kept, so its shader stays built), and one of every kind of
//      thing that waits hidden in the scene (crates, DASH ring, wind, strike light, jump ring, blast). Step 3 has compiled their shaders, but an iPhone also
//      builds a pipeline for every new pairing of shader, blending and vertex layout, at the first draw. What to look for: tools/device-fps/first-draw.cjs.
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
  // 12/29: so is a body of a model that arrives after its model was drawn. The far body has no vertex colours, which makes it a shader of its own.
  const skins = new WeakMap(); let drawnShapes = new WeakMap();   // model -> its bodies drawn so far (two models may share a body, each with its own shader)
  const skinOf = ent => { let mesh = skins.get(ent); if (!mesh) { ent.scene?.traverse(o => { if (o.isSkinnedMesh && !o.userData.skyInkHull && !mesh) mesh = o; }); if (mesh) skins.set(ent, mesh); } return mesh || null; };
  const newShapes = ent => skinOf(ent) ? [...new Set([skinOf(ent).geometry, ent.originalHi, ent.nearHi, ent.hi, ent.lo])].filter(g => g && !drawnShapes.get(ent)?.has(g)) : [];
  const unprimed = () => (window.__skyInternals?.zombieModels?.() || []).some(ent => ent.scene && (!primedModels.has(ent) || newShapes(ent).length)) ||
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
  // Lends `draw` one pixel in the corner of the canvas, which the home picture covers, with the shadow maps left as they are.
  function inPixel(renderer, draw) {
    const box = () => ({ copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; return this; } }), viewport = renderer.getViewport(box()), scissor = renderer.getScissor(box());
    const scissorTest = renderer.getScissorTest(), shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    try {
      shadows.autoUpdate = false; shadows.needsUpdate = false;
      renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      draw();
    } finally {
      shadows.autoUpdate = auto; shadows.needsUpdate = needs;
      renderer.setViewport(viewport.x, viewport.y, viewport.z, viewport.w); renderer.setScissor(scissor.x, scissor.y, scissor.z, scissor.w);
      renderer.setScissorTest(scissorTest);
    }
  }
  // Draws the hidden runner once so the GPU has its buffers and morph textures before the run. Only top-level
  // children are switched (and put back); lights keep their state so no other shader variant is built.
  function prime(renderer) {
    const [scene, camera] = scenes()[0] || [];
    if (!scene || !PRIME.length) return true;
    const targets = PRIME.map(name => scene.children.find(o => o.name === name)).filter(o => o && !o.visible);
    if (!targets.length) return true;
    const began = performance.now(), kept = scene.children.map(o => [o, o.visible]);
    try {
      for (const o of scene.children) if (!o.isLight) o.visible = targets.includes(o);
      inPixel(renderer, () => renderer.render(scene, camera));
    } finally {
      for (const [o, visible] of kept) o.visible = visible;   // by object, not by index: a render hook may add or remove children
      stats.primeMs = Math.round(performance.now() - began);
    }
    return true;
  }
  // Draws `root` (not in the scene) once into the covered pixel: everything in the scene hidden but the lights, the root
  // added for the draw and taken out again, not culled, shadows not redrawn. `before`/`after` swap geometry or materials.
  function drawAlone(renderer, root) {
    const [scene, camera] = scenes()[0] || [];
    if (!scene || !root || root.parent) return;
    const kept = scene.children.map(o => [o, o.visible]), culled = [];
    try {
      for (const o of scene.children) if (!o.isLight) o.visible = false;
      root.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      scene.add(root); root.updateMatrixWorld(true);
      inPixel(renderer, () => renderer.render(scene, camera));
    } finally {
      scene.remove(root);
      for (const o of culled) o.frustumCulled = true;
      for (const [o, visible] of kept) o.visible = visible;
    }
  }
  // The steps of 6. What the effects build on first use: name -> its root (null: could not be made), kept so that its shader stays built. Whoever presses the
  // moment the button opens has had no home tick, so their shaders are asked for with all the others behind the loading cover (shader-load.js buildSamples).
  // The random numbers of the game are left alone (a material draws its id from them).
  const samples = new Map(), MADE_LATE = { decoy: () => window.skyDecoy, flashbang: () => window.skyFlashbang, supplies: () => window.skyWeaponDrops, blast: () => window.skyBlastBarrels }; let own = 20261229;
  const aside = make => { const game = Math.random; Math.random = () => (own = Math.imul(own, 1664525) + 1013904223 >>> 0) / 4294967296; try { return make(); } finally { Math.random = game; } };
  const unsampled = () => Object.entries(MADE_LATE).filter(([name, of]) => !samples.has(name) && of()?.sample);
  function makeSamples(late) {   // late: whatever has not arrived by now is taken without its model
    for (const [name, of] of unsampled()) {
      let root = null, failed = false; try { root = aside(() => of().sample(late)); } catch { failed = true; stats.errors++; }
      if (root || late || failed) samples.set(name, { root, drawn: null });
    }
  }
  function buildSamples() {
    const renderer = window.__game?.debug?.renderer, [scene, camera] = scenes()[0] || []; if (!renderer || !scene || !PRIME_REST) return;
    makeSamples(false); for (const { root } of samples.values()) if (root) renderer.compile(root, camera, scene);
  }
  function sampleSteps() {
    makeSamples(performance.now() - (restSteps.since ?? 0) > 8000);
    return [...samples.values()].filter(s => s.root && s.drawn !== builtWith).map(s => renderer => { s.drawn = builtWith; drawAlone(renderer, s.root); stats.samples = (stats.samples || 0) + 1; });
  }
  // One of every kind in the scene: the same shader, blending and vertex layout are one kind, so about 70 draws stand for some thousand things.
  let kinds = new Set(), kindsFor = null, kindQueue = null, sampleQueue = null;
  const layouts = new WeakMap(), layoutOf = g => { let key = layouts.get(g); if (key === undefined) layouts.set(g, key = Object.entries(g.attributes).map(([name, a]) =>
    [name, a.itemSize, a.normalized, a.isInstancedBufferAttribute, a.data?.stride, a.offset, (a.array || a.data?.array)?.BYTES_PER_ELEMENT].join()).join(';')); return key; };
  function newKind(renderer, o) {
    let fresh = false; if (!o.geometry?.attributes) return false;
    for (const m of materialsOf(o)) {
      const program = renderer.properties.get(m).currentProgram; if (!program || m.visible === false) continue;
      const blend = m.blending === 1 && !m.transparent ? 0 : [m.blending, m.blendSrc, m.blendDst, m.blendEquation, m.premultipliedAlpha];
      const kind = [program.id, blend, m.colorWrite, o.isPoints ? 'point' : o.isLine || m.wireframe ? 'line' : 'face', !!o.isInstancedMesh, !!o.instanceColor, layoutOf(o.geometry)].join('|');
      if (!kinds.has(kind)) { kinds.add(kind); fresh = true; }
    }
    return fresh;
  }
  function everything() {
    const all = [];
    for (const [scene, camera] of scenes()) scene.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.layers.test(camera.layers)) all.push([scene, camera, o]); });
    return all;
  }
  // Draws `o`, wherever it hangs in the scene and hidden or not, into the covered pixel: only its own branch is switched on. An effect that is at rest may have
  // nothing to draw yet (an empty range, no copies): lent one triangle.
  function drawInPlace(renderer, scene, camera, o) {
    const kept = [], branch = new Set(), g = o.geometry, range = g.drawRange, culled = o.frustumCulled, count = o.count, asked = range.count;
    const show = (node, on) => { if (node.visible !== on) { kept.push(node); node.visible = on; } };
    for (let p = o; p && p !== scene; p = p.parent) branch.add(p);
    const walk = node => { for (const child of node.children) if (!child.isLight) { show(child, branch.has(child)); if (branch.has(child)) walk(child); } };
    try { walk(scene); o.frustumCulled = false; if (!asked) range.count = 3; if (o.isInstancedMesh && !count) o.count = 1; inPixel(renderer, () => renderer.render(scene, camera)); }
    finally { for (const node of kept) node.visible = !node.visible; o.frustumCulled = culled; range.count = asked; if (o.isInstancedMesh) o.count = count; }
  }
  // The steps of 5, built once every model has arrived (each a function; one runs per tick).
  function restSteps() {
    const models = window.__skyInternals?.zombieModels?.() || [], look = window.skyCharacterLook, dog = window.skyDogModel;
    // Wait (up to 8 s from the first ask) for the zombie models (the page loads them one after another), their low
    // bodies and the dog; then draw what has arrived. What arrives later is drawn on a later tick (unprimed).
    const now = performance.now(); restSteps.since ??= now;
    const waiting = models.length < 5 || models.some(ent => !ent.lo) || (dog && !dog.template?.() && !dog.stats?.failed);
    if (waiting && now - restSteps.since < 8000) return null;
    const steps = [];
    for (const ent of models) {
      const root = ent.scene, town = ent.kind === 'existing', mesh = root && skinOf(ent), shapes = root ? newShapes(ent) : [], first = !primedModels.has(ent);
      if (!root || !first && !shapes.length) continue;
      if (first) { primedModels.add(ent); stats.models = (stats.models || 0) + 1; } else stats.lateShapes = (stats.lateShapes || 0) + shapes.length;
      drawnShapes.set(ent, new Set([...drawnShapes.get(ent) || [], ...shapes]));
      const wear = (renderer, some) => { const own = mesh.geometry; try { for (const shape of some) { mesh.geometry = shape; drawAlone(renderer, root); } } finally { mesh.geometry = own; } };
      const paints = [...new Map(shapes.map(shape => [shape.attributes.color?.itemSize || 0, shape])).values()];   // one of each kind of vertex colour: enough for the boss's shaders
      steps.push(renderer => {
        // The page's first body of each model lights it with its own texture (index.html zMeshyBuild, `src.lit`), which
        // changes the shader: done here the same way, once, so the first body finds it done.
        if (!ent.lit) { ent.lit = 1; root.traverse(o => { if (o.isSkinnedMesh && o.material && o.material.map) { o.material.emissive.set(16777215); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = .3; o.material.needsUpdate = true; } }); }
        if (first && look?.primeLook) look.primeLook(root, town);   // the zombie's own look, as its first dress would do
        if (!mesh) return drawAlone(renderer, root);
        wear(renderer, shapes);
      });
      if (!mesh) continue;
      // The boss is a zombie whose materials are cloned and re-tinted (boss-zombie.js tint): a clone has no look hook, so
      // it is its own shader. The clones are kept (not disposed), so the shader stays built for the run.
      steps.push(renderer => {
        const swapped = [];
        root.traverse(o => { if (o.isMesh && o.material && !o.userData.skyInkHull) { swapped.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); } });
        try { wear(renderer, paints); } finally { for (const [o, m] of swapped) o.material = m; }
      });
      // 2026-12-25 (docs/BIG_ZOMBIE_2026-12-25.md): the boss now has its own paint (glowing fists, character-look.js), a shader of its own.
      // Same swap, with that paint, on the bodies it can wear.
      if (!town && look?.bigMaterial && window.skyBossZombie?.bigLook) steps.push(renderer => {
        const swapped = [];
        root.traverse(o => { if (o.isSkinnedMesh && o.material && !o.userData.skyInkHull && !Array.isArray(o.material)) { swapped.push([o, o.material]); o.material = look.bigMaterial(o.material); } });
        try { wear(renderer, paints); } finally { for (const [o, m] of swapped) o.material = m; }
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
      // 12/29: the walking edges' prices too (tools/path-memo-patch.py): the first search of a run asked for all 46,557 in one frame.
      if (stats.routing && !stats.paths) stats.paths = window.__skyInternals?.searchNav?.warm?.(budget) !== false;
      if (stats.routing && !stats.supplies) stats.supplies = window.skyWeaponDrops?.warm?.(budget) !== false;
      // 付きまといが出る設定（自由調整）のときだけ、その体の跳びの判定も（zombie-routing.js warmBody。初回の道の計算が
      // 120〜180 ms かかっていた。docs/DEAD_ENDS_2026-12-08.md 12-5）。
      if (stats.supplies && !stats.stalker && window.skyChallenge?.value?.('stalkerOn', true))
        stats.stalker = window.skyZombieRouting?.warmBody?.({ r: .42, h: 2.4 }, budget) !== false;
      if (!ready) { stats.early = Math.round((stats.early || 0) + performance.now() - begin); return; }   // the rest needs the models
      const shadows = renderer.shadowMap.enabled;
      if (builtWith !== null && builtWith !== shadows) {
        builtWith = null; compiledFor = -1; restQueue = null; primedModels = new WeakSet(); drawnShapes = new WeakMap(); stats.primed = stats.rest = false; kindsFor = sampleQueue = kindQueue = null; kinds.clear(); stats.again = (stats.again || 0) + 1;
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
        else if (!queue.length && PRIME_REST && stats.rest && kindsFor !== stats.compiles) {
          // Step 6: first what the effects make late, one a tick; then one of every kind in the scene (again after each compile, for what has arrived since).
          sampleQueue ??= sampleSteps();
          if (sampleQueue.length) sampleQueue.shift()(renderer);
          else {
            kindQueue ??= everything();
            while (kindQueue.length && performance.now() - begin < budget) { const it = kindQueue.pop(); if (newKind(renderer, it[2])) { drawInPlace(renderer, ...it); stats.kinds = (stats.kinds || 0) + 1; } }
            if (!kindQueue.length) { kindsFor = stats.compiles; sampleQueue = kindQueue = null; }
          }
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
        else if (!queue.length && PRIME_REST && stats.rest && begin - restLookedAt > 1000) {
          restLookedAt = begin;
          if (unprimed()) { stats.rest = false; restQueue = null; restSteps.since = begin - 8000; }
          else if (unsampled().length) kindsFor = null;   // the grenade's model, most likely: step 6 looks again
        }
      }
      // 12/29 (docs/TRAP_SPOTS_2026-12-29.md 10-9): last, and only on ticks with nothing else to do, the answers the chasers otherwise work out in one
      // frame of the run: the flights beside a building once the runner is in it, the steps no body can pass, the way up to every top.
      // 12/30: also while the cover waits for the tap that starts the run (everything the start needs is ready by then).
      if (stats.supplies && !stats.places && (!document.documentElement.classList.contains('sky-go') || document.getElementById('homeGoCover')?.dataset.tap) && performance.now() - begin < 3)
        stats.places = window.skyZombieRouting?.warmRest?.(budget) !== false && window.skyZombieClimb?.warm?.(budget) !== false;
    } catch { stats.errors++; }
    stats.ms += performance.now() - begin;
  }
  // 2026-12-25 (shader-load.js): the runner alone, just before the start button opens. Its poses are the largest upload of the first
  // frame, and most people press within a second. If the shadows are dropped later, step 4 comes round again as before.
  const primeRunner = () => { const renderer = window.__game?.debug?.renderer; if (stats.primed || !renderer) return; try { stats.primed = prime(renderer); } catch { stats.errors++; } };
  // 2026-12-30 (docs/PAGE_MEMORY_2026-12-30.md): a run that starts by itself (another map, another difficulty's town: ?go=1) had none of those answers, and
  // someone who presses start at once has only some: the chasers then worked them out in single frames of the run (30-60 ms on an iPhone). What is left is
  // done during the run, under a millisecond a frame and the tops nearest to the runner first; more while the plane is still in the air (the clock stands).
  const RUN_WARM = new URLSearchParams(location.search).get('runWarm') !== '0'; let lastFrame = 0;
  function duringRun(now) {
    if (stats.places) return;
    requestAnimationFrame(duringRun);
    const gap = now - lastFrame, game = window.__game, player = window.__skyInternals?.c; lastFrame = now;
    if (game?.mode !== 'play' || !player || document.hidden || window.__hold) return;
    const budget = !(game.GAME?.t > 0) ? 3 : gap > 22 ? .3 : .8, begin = performance.now();
    try { stats.places = window.skyZombieRouting?.warmRest?.(budget) !== false && window.skyZombieClimb?.warm?.(budget, player.pos) !== false; } catch { stats.errors++; stats.places = true; }
    stats.runMs = (stats.runMs || 0) + performance.now() - begin; stats.runFrames = (stats.runFrames || 0) + 1;
  }
  if (RUN_WARM) requestAnimationFrame(duringRun);
  window.skyHomeWarm = { stats, primeRunner, buildSamples };
  setTimeout(tick, 50);
})();
