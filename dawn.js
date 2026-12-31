// Dawn: why two minutes? Because the run is the last two minutes of the night. Zombies cannot move in sunlight, so the
// player only has to stay alive until the sun is up. The clock that was "survive 120 s" is now "120 s until sunrise".
//
//   sky      dawn-clock.js moves the sky, the light, the fog and the far scenery from before dawn to the plain dawn look of
//            mood.js. This file only says HOW FAR along that night a run is (window.skyDawnProgress, read by dawn-clock.js):
//              easy    夜明け前 (just before dawn)   starts part-way along
//              normal  深夜 (deep night)              starts a little way in
//              hard    月のない夜 (moonless night)   starts at the darkest point (what dawn-clock.js alone does)
//            Every 30 s (the survival payout) a bell tolls and the sky takes a visible step toward morning; the clear is
//            always exactly the plain dawn.
//   stars    ONE small mesh of stars, fading out as the sky lightens.
//   clear    the sun breaks over the mountains (dawn-clock.js pulse() with light shafts), and the zombies fall one after another (the boss
//            last) after the run has ended: they are not counted as kills.
//   HUD      the clock icon becomes a small rising sun, a line under the clock says how long until sunrise when the clock
//            starts and at every bell, and the result says how far the sunrise was.
//
// Presentation only: it reads game state and changes no rule, timer, score, spawn or ranking input. No image, no sound
// file, no texture (the bell is synthesized). The brightness of the town is dawn-clock.js's business (see
// docs/DAWN_CLOCK_2026-11-29.md for the darkness limits it holds).
//
// Off: ?dawn=0 or ?clock=0 (the sky stays at the plain dawn, the old wording comes back). Also off whenever the mood is
// not the default dawn (?mood=noon|dusk|dawnpale) and on the canyon map (this file is not loaded there); outside a real
// run (home, practice, the guided course, missions) the sky is the plain dawn.
(function (root) {
  'use strict';
  const RUN = 120, BELL = 30;

  // ---------- pure parts (bench/dawn.test.cjs) ----------
  // Where each difficulty's night starts on dawn-clock.js's scale: 0 = before dawn (its darkest, blue hour), 1 = the plain
  // dawn. The deeper the night, the higher the score multiplier; every difficulty ends at 1.
  const NIGHTS = Object.freeze({
    easy: Object.freeze({ start: .4, name: '夜明け前' }),
    normal: Object.freeze({ start: .18, name: '深夜' }),
    hard: Object.freeze({ start: 0, name: '月のない夜' }),
    extreme: Object.freeze({ start: 0, name: '月のない夜' }),
  });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // ?dawn=0 or ?clock=0 turns it off; any mood other than the default dawn turns it off (those are comparison switches).
  function enabled(search = root.location?.search || '', env = root) {
    const params = new URLSearchParams(search);
    if ((env.SKY_CANYON_MAP && !env.SKY_DAWN_CLOCK) || params.get('dawn') === '0' || params.get('clock') === '0') return false;
    return (params.get('mood') || 'dawn') === 'dawn';
  }
  // 0..1 over the run. Just over half is a steady brightening; the rest comes as three steps, each over the 3 s after a
  // bell (30, 60, 90 s), so "the bell tolled and the sky got lighter" is something the player can see.
  function curve(seconds) {
    const t = clamp(Number(seconds) || 0, 0, RUN);
    const n = Math.min(3, Math.floor(t / BELL + 1e-9));
    const steps = n === 0 ? 0 : (n - 1 + smooth((t - n * BELL) / 3)) / 3;
    return clamp(.55 * (t / RUN) + .45 * steps, 0, 1);
  }
  // Where the sky is for this difficulty at this second: from the night's start to 1 (the plain dawn).
  function phase(id, seconds) {
    const start = (NIGHTS[id] || NIGHTS.normal).start;
    return start + (1 - start) * curve(seconds);
  }
  // How many of the stars show at a point of the night: all of them before dawn, none once the sky is light.
  const starLevel = p => 1 - smooth(clamp(p, 0, 1) / .6);
  // "1:30" for the seconds left until sunrise (rounded up, so the last second reads 0:01, never 0:00).
  function until(seconds) {
    const left = Math.max(0, Math.ceil(RUN - clamp(Number(seconds) || 0, 0, RUN) - 1e-6));
    return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  }
  // The same number as the clock right above it (challenge-score.js rounds): one way to write the time left, in seconds (12/31).
  const leftOf = seconds => Math.max(0, Math.round(RUN - clamp(Number(seconds) || 0, 0, RUN)));
  // How much the chasers smoke as the sunrise gets close: nothing until 30 s before sunrise, then up to full in 12 s.
  // The player always looks at the chasers, so "the morning is coming for them" shows where the eyes already are.
  const smokeLevel = seconds => smooth((clamp(Number(seconds) || 0, 0, RUN) - (RUN - 32)) / 12);
  // The order in which the zombies fall at sunrise: the light comes from the sun's side, so the ones nearest the sun
  // go first; a boss always goes last. Returns [{ index, at }] with `at` in seconds after the run ended, all inside
  // `span` seconds (the game shows the result 1.4 s after the end, so the last one must be down well before that).
  function fallOrder(zombies, sunX, sunZ, span = .5, first = .18) {
    const len = Math.hypot(sunX, sunZ) || 1, list = zombies.map((z, index) => ({ index, boss: !!z.boss, d: -(z.x * sunX + z.z * sunZ) / len }));
    list.sort((p, q) => (p.boss - q.boss) || (p.d - q.d) || (p.index - q.index));
    const n = list.length;
    return list.map((p, i) => ({ index: p.index, at: first + (n > 1 ? span * i / (n - 1) : 0) + (p.boss ? .12 : 0) }));
  }


  // ---------- shared with other pages (12/06): the guided course's dawn (guided-night.js) and clear-scene.js ----------
  // These are on window.skyDawn on every page that loads this file, themed or not (the guided course runs on the canyon
  // page, where the dawn sky is off). Same bell, same burn, same success mark everywhere.
  // One toll of a tower bell: a strike and seven inharmonic partials with their own decay. Synthesized, like the stingers.
  function toll(ctx, out, at, gain = 1) {
    const master = ctx.createGain(); master.gain.value = .2 * gain; master.connect(out);
    const F = 207.65; // G#3: under the stingers' C major, clear of the heartbeat pulse
    for (const [ratio, level, decay] of [[.5, .5, 3.2], [1, 1, 2.6], [1.19, .55, 2.1], [1.5, .32, 1.7], [2, .5, 1.5], [2.51, .26, 1.1], [3.01, .18, .8], [4.1, .1, .55]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = F * ratio;
      g.gain.setValueAtTime(1e-4, at); g.gain.exponentialRampToValueAtTime(level, at + .008); g.gain.exponentialRampToValueAtTime(1e-4, at + decay);
      o.connect(g); g.connect(master); o.start(at); o.stop(at + decay + .05);
    }
  }


  // Charring at sunrise: the chaser's colours go to charcoal with an ember glow that dies out after it falls. Bodies share
  // materials, so a burning body gets its own copies (same shader hooks and program); unburn() puts them back.
  function burner(Color) {
    const burnt = [], CHAR = new Color(0x1c1512), EMBER = new Color(0x8a2414);
    function char(e, k, since) {
      const root3 = e.m?.root; if (!root3 || k <= 0) return;
      if (!e.dawnBurn) {
        e.dawnBurn = [];
        root3.traverse(o => {
          if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.skyInkHull || !o.material.color) return;
          const m = o.material, c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;
          e.dawnBurn.push({ o, m, c, base: m.color.clone() }); o.material = c;
        });
        burnt.push(e);
      }
      const glow = k * (1 - smooth((since + .2) / 1.2)) * .9; // the glow dies out after it falls
      for (const b of e.dawnBurn) { b.c.color.copy(b.base).lerp(CHAR, k * .88); if (b.c.emissive) b.c.emissive.copy(EMBER).multiplyScalar(glow); }
    }
    function unburn() {
      for (const e of burnt.splice(0)) { for (const b of e.dawnBurn || []) { b.o.material = b.m; b.c.dispose(); } e.dawnBurn = null; }
    }
    return { char, unburn };
  }
  // The success mark (dawn.css #dawnSeal): the clock's rising sun leaves its place (`from`, a DOMRect), grows and settles
  // at the top middle as a full sun on the horizon with one line under it, then fades (3 s). Returns the element.
  function seal(doc, win, { from = null, still = false, label = '夜を越えた', done = null } = {}) {
    const el = doc.createElement('div'); el.id = 'dawnSeal'; el.setAttribute('role', 'status');
    el.innerHTML = '<i aria-hidden="true"></i><b></b>'; el.querySelector('b').textContent = label;
    doc.body.append(el);
    const W = win.innerWidth || 844, H = win.innerHeight || 390, box = el.getBoundingClientRect();
    const endX = (W - box.width) / 2, endY = Math.max(6, H * .06);
    const src = from && from.width ? from : null;
    const sx = src ? src.left + src.width / 2 - box.width / 2 : endX, sy = src ? src.top + src.height / 2 - box.height * .35 : endY;
    const small = src ? Math.max(.12, Math.min(.4, src.height / box.height)) : .6;
    const at = (x, y, k) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k})`;
    const frames = still
      ? [{ transform: at(endX, endY, 1), opacity: 0 }, { transform: at(endX, endY, 1), opacity: 1, offset: .12 }, { transform: at(endX, endY, 1), opacity: 1, offset: .82 }, { transform: at(endX, endY, 1), opacity: 0 }]
      : [{ transform: at(sx, sy, small), opacity: .9 }, { transform: at(endX, endY + 6, 1.12), opacity: 1, offset: .2, easing: 'ease-out' }, { transform: at(endX, endY, 1), opacity: 1, offset: .28 },
        { transform: at(endX, endY, 1), opacity: 1, offset: .84 }, { transform: at(endX, endY - 8, 1.04), opacity: 0 }];
    const finish = () => { el.remove(); done?.(el); };
    try { el.animate(frames, { duration: 3000, fill: 'forwards', easing: 'ease-in-out' }).onfinish = finish; }
    catch { setTimeout(finish, 3000); }
    return el;
  }

  const themed = enabled();
  const api = { RUN, BELL, NIGHTS, enabled, curve, phase, starLevel, smokeLevel, until, fallOrder, toll, burner, seal,
    // true = the "until sunrise" wording and sky are in use on this page
    themed,
    nightName: id => themed && NIGHTS[id] ? NIGHTS[id].name : '',
    state: null };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.skyDawn = api;
  if (!themed || !root.document) return;
  document.documentElement.classList.add('sky-dawn');

  // ---------- the scene ----------
  const params = new URLSearchParams(location.search);
  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Stars: N tiny diamonds on a sphere around the camera, ONE mesh (2 triangles each), colour only. The sphere (560 m)
  // is beyond all the land of far-scenery.js (at most 430 m from the middle of the map) and inside the camera's far
  // plane (600 m), so mountains and the castle hide the stars behind them. None below 6 degrees (nothing that could
  // read as a light in the town), and they are pale blue-white, never the yellow / orange of the route cues.
  function buildStars(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    const N = 230, R = 560, pos = [], col = [];
    let seed = 20261129; const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < N; i++) {
      const y = .105 + rand() * .88, a = rand() * Math.PI * 2, c = Math.sqrt(1 - y * y), d = [c * Math.cos(a), y, c * Math.sin(a)];
      const big = rand() < .1, s = big ? 2.9 : 1.2 + rand() * .8, b = big ? 1 : .4 + rand() * .5; // half-diagonal in metres: 0.12-0.3 degrees
      // tangent basis at d
      const ux = -d[2], uz = d[0], ul = Math.hypot(ux, uz) || 1, u = [ux / ul, 0, uz / ul];
      const v = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]];
      const p = (ku, kv) => [d[0] * R + (u[0] * ku + v[0] * kv) * s, d[1] * R + (u[1] * ku + v[1] * kv) * s, d[2] * R + (u[2] * ku + v[2] * kv) * s];
      const top = p(0, 1), right = p(1, 0), bottom = p(0, -1), left = p(-1, 0);
      for (const q of [top, right, bottom, top, bottom, left]) pos.push(q[0], q[1], q[2]);
      const warm = rand() < .12, rgb = warm ? [b, b * .93, b * .86] : [b * .84, b * .91, b];
      for (let k = 0; k < 6; k++) col.push(rgb[0], rgb[1], rgb[2]);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    geometry.setAttribute('color', new Float32Attribute(new Float32Array(col), 3));
    const material = new Basic({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
    material.blending = 2; material.side = 2; material.opacity = 0;
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Dawn stars'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.visible = false; mesh.renderOrder = -.5;
    mesh.onBeforeRender = (renderer, scene, camera) => { mesh.position.copy(camera.position); mesh.updateMatrixWorld(); };
    game.ue.add(mesh);
    return { mesh, count: N, triangles: N * 2 };
  }

  // Smoke: thin wisps rising from every chaser in the last 30 s (look only: no rule, no timer, no damage). ONE mesh of
  // camera-facing quads; the CPU only writes where each chaser stands, the rise / sway / fade is in the vertex shader.
  // Smoky grey-violet, never the yellow / orange of the route cues. Off with ?smoke=0.
  function buildSmoke(game) {
    const { BufferGeometry, Float32Attribute, Mesh, Basic } = game.Geom;
    const MAX = 16, PER = 8, N = MAX * PER, centre = new Float32Array(N * 4 * 3), corner = new Float32Array(N * 4 * 2), seed = new Float32Array(N * 4), index = [];
    let r = 20261129; const rand = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < N; i++) {
      const sd = rand();
      for (let k = 0; k < 4; k++) { const v = i * 4 + k; corner.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1], v * 2); seed[v] = sd + i % PER; centre[v * 3 + 1] = -999; }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32Attribute(centre, 3));
    geometry.setAttribute('aCorner', new Float32Attribute(corner, 2));
    geometry.setAttribute('aSeed', new Float32Attribute(seed, 1));
    geometry.setIndex(index);
    const material = new Basic({ color: 0x5e5470, transparent: true, depthWrite: false, fog: false }); // darker than the sky behind them
    const uniforms = { uTime: { value: 0 }, uLevel: { value: 0 } };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec2 aCorner; attribute float aSeed; uniform float uTime; uniform float uLevel; varying vec2 vCorner; varying float vFade;\nvoid main() {')
        .replace('#include <project_vertex>', `
          float lane = floor(aSeed), s = fract(aSeed);
          float ph = fract(uTime * (.42 + .12 * s) + s + lane * .21);
          float ang = lane * .7854 + s * 6.2831;
          vec3 at = position + vec3(cos(ang) * .2, .35 + lane * .16 + ph * 1.6, sin(ang) * .2);
          at.x += sin(uTime * 1.7 + s * 9.0) * .12 * ph; at.z += cos(uTime * 1.3 + s * 7.0) * .12 * ph;
          vec4 mvPosition = viewMatrix * vec4(at, 1.0);
          mvPosition.xy += aCorner * (.2 + .5 * ph);
          gl_Position = projectionMatrix * mvPosition;
          vCorner = aCorner; vFade = sin(ph * 3.14159) * uLevel;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec2 vCorner; varying float vFade;\nvoid main() {')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= smoothstep(1., .1, length(vCorner)) * vFade * .8;');
    };
    material.customProgramCacheKey = () => 'dawn-smoke-v1';
    const mesh = new Mesh(geometry, material);
    mesh.name = 'Dawn smoke'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.castShadow = mesh.receiveShadow = false;
    mesh.onBeforeRender = () => { uniforms.uTime.value = performance.now() / 1000; };
    game.ue.add(mesh);
    const pos = geometry.attributes.position;
    // place(list): where the chasers stand this frame (the first MAX living ones)
    function place(list, level) {
      uniforms.uLevel.value = level; mesh.visible = level > .01;
      if (!mesh.visible) return 0;
      let n = 0;
      for (let z = 0; z < MAX; z++) {
        const e = list[z], ok = !!e;
        for (let w = 0; w < PER; w++) for (let k = 0; k < 4; k++) { const v = ((z * PER + w) * 4 + k) * 3; pos.array[v] = ok ? e.pos.x : 0; pos.array[v + 1] = ok ? e.pos.y : -999; pos.array[v + 2] = ok ? e.pos.z : 0; }
        if (ok) n++;
      }
      pos.needsUpdate = true;
      return n;
    }
    return { mesh, place, max: MAX, per: PER, triangles: N * 2 };
  }

  function attach(game) {
    const z = game.z, clock = root.skyDawnClock;
    const renderer = root.__game?.debug?.renderer;
    const stars = params.get('stars') === '0' ? null : buildStars(game);
    const smoke = params.get('smoke') === '0' ? null : buildSmoke(game);
    // The stars follow the night (a cheap opacity, no repaint).
    let starsAt = -1;
    function setStars(p) {
      if (!stars) return;
      const level = +starLevel(p).toFixed(3);
      if (level === starsAt) return;
      starsAt = level; stars.mesh.material.opacity = level; stars.mesh.visible = level > .015;
    }
    // The light itself is dawn-clock.js's: a bell or the clear asks it for a pulse of sunlight (see its PULSE).
    const pulse = (...args) => { try { clock?.pulse?.(...args); } catch { /* presentation only */ } };

    // ---------- charring at sunrise ----------
    // Each chaser blackens (with a dull red glow at its height) before it falls. The zombie materials are shared between
    // bodies, so a burning body gets its own copies (same shader hooks and program); they are put back on the next run.
    const { char, unburn } = burner(game.ue.fog.color.constructor);

    // ---------- HUD ----------
    const $ = id => document.getElementById(id);
    let gauge = null, line = null, lineTimer = 0, gaugeKey = '';
    function hud() {
      const counter = document.querySelector('#unityScoreHud .unity-counter');
      if (!counter) return false;
      if (!gauge?.isConnected) {
        gauge = Object.assign(document.createElement('i'), { id: 'dawnGauge', innerHTML: '<u><s></s></u>' });
        gauge.setAttribute('aria-hidden', 'true'); counter.prepend(gauge); counter.classList.add('dawn-counter');
        line = Object.assign(document.createElement('div'), { id: 'dawnLine', innerHTML: '<small></small><b></b>', hidden: true });
        line.setAttribute('aria-hidden', 'true'); counter.append(line);
      }
      return true;
    }
    let counted = -1;
    function count(seconds) { const n = leftOf(seconds); if (n === counted) return; counted = n; line.querySelector('b').textContent = `夜明けまで あと${n}秒`; }   // it keeps counting with the clock while it is up
    function say(kind, seconds, ms) {
      if (!hud()) return;
      const name = api.nightName(root.skyChallenge?.id), small = line.querySelector('small');
      small.textContent = kind === 'start' ? name : ''; small.hidden = !small.textContent;
      count(seconds);
      line.dataset.kind = kind; line.hidden = false; api.state.line = kind;
      clearTimeout(lineTimer); lineTimer = setTimeout(() => { if (line) line.hidden = true; api.state.line = null; }, ms);
    }
    // The very first real run lights up the clock with its own card (first-run-guide.js): that card says the same thing.
    const missionCardDue = () => { const g = root.skyFirstRunGuide; return !!g && (g.visible || !g.state.mission || g.missionRun); };
    function quiet() { clearTimeout(lineTimer); if (line) line.hidden = true; api.state.line = null; }

    // ---------- the loop ----------
    const realRun = () => !!root.skyChallenge?.profile() && !root.skyPracticeMode && !root.skyGuidedMode && !game.demoActive?.();
    let rose = false, risenAt = -1, descentRung = false; api.risenAt = () => risenAt;
    let last = performance.now(), lastT = -1, lastBell = 0, running = false, saidStart = false, clearAt = -1, fallen = [], bells = 0;
    api.state = { p: 1, flash: 0, bells: 0, fallen: 0, line: null, smoke: 0, stars: stars ? { count: stars.count, triangles: stars.triangles } : null };
    function sunrise(now) {
      clearAt = now;
      const alive = game.Jt.filter(e => !e.dead && !e.remove);
      const sun = root.skySunDir || { x: 1, z: 0 };
      // with the clear scene (clear-scene.js) there is time to watch them char and fall one by one: spread over ~2 s
      const scene = !!root.skyClearScene?.start?.();
      const order = fallOrder(alive.map(e => ({ x: e.pos.x - game.c.pos.x, z: e.pos.z - game.c.pos.z, boss: e.boss })), sun.x, sun.z, scene ? 1.9 : .5, scene ? .55 : .18);
      fallen = order.map(o => ({ e: alive[o.index], at: o.at, down: false, t: 0 }));
      const ctx = game.Ut?.ctx;
      if (ctx && game.Ut.master) { try { for (const [at, g] of [[.05, 1], [.75, .85], [1.45, .7]]) toll(ctx, game.Ut.master, ctx.currentTime + at, g); bells += 3; } catch { /* audio is optional */ } }
      pulse(1, 3.2, true);
      if (!scene) try { root.skyParaglider?.pickup?.(); } catch { /* presentation only */ } // the night watch is over: the plane comes back
    }
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      const mode = game.modeRef(), run = mode !== 'menu' && realRun(), won = run && z.over && z.reason === 'time';
      let p = 1, flash = 0;
      if (run && !z.over) {
        p = phase(root.skyChallenge.id, z.t);
        if (mode === 'play') {
          if (!running || z.t < lastT - .5) { unburn(); descentRung = false; running = true; lastBell = Math.floor(z.t / BELL); clearAt = -1; fallen = []; saidStart = false; rose = p >= (clock?.rise ?? 2); }
          // The castle's bell once while the runner comes down on the paraglider: someone over there is keeping watch
          // too. A sound reaches the player wherever they look (the castle itself is rarely in view).
          if (!descentRung && ['glide', 'fall'].includes(root.skyParaglider?.phase)) {
            descentRung = true; api.state.descentBell = true;
            const ctx = game.Ut?.ctx; if (ctx && game.Ut.master) { try { toll(ctx, game.Ut.master, ctx.currentTime + .05, .75); } catch { /* audio is optional */ } }
          }
          // The old town opens with the plane and the paraglider, and the run clock (z.t) is held until the landing: the
          // line comes when the clock starts to move, not when the run is set up.
          if (!saidStart && z.t > 0) { saidStart = true; if (!missionCardDue()) say('start', z.t, 4200); }
          const bell = Math.min(3, Math.floor(z.t / BELL));
          // Only a bell crossed just now tolls (a clock jump in a test or after a long pause is silent), like the payout.
          if (bell === lastBell + 1 && z.t - bell * BELL < 1) {
            bells++; say('bell', z.t, 2600); pulse(.85, 2.8);
            const ctx = game.Ut?.ctx; if (ctx && game.Ut.master) { try { toll(ctx, game.Ut.master, ctx.currentTime + .02); } catch { /* audio is optional */ } }
          }
          // The sunrise: the sun crests the ridge once in the run (dawn-clock.js rise.p; Hard: during the second bell). The
          // sunlight comes in with a full pulse and the light shafts, so there is one moment that says "the sun is up".
          if (!rose && clock?.rise && p >= clock.rise && z.t > 0) { rose = true; risenAt = z.t; pulse(1, 3.4, true); }
          if (line && !line.hidden) count(z.t);
          lastBell = bell; lastT = z.t;
        }
      } else if (run && z.over && !won) {
        p = phase(root.skyChallenge.id, z.t); quiet(); running = false; // caught or fell: the night stays where it was
      } else { running = false; if (!won) { clearAt = -1; fallen = []; } quiet(); }
      if (won) {
        if (clearAt < 0) { running = false; quiet(); sunrise(now); }
        const t = (now - clearAt) / 1000;
        flash = reduced() ? 0 : t < .22 ? smooth(t / .22) : Math.max(0, 1 - smooth((t - .22) / 1.5));
        // The game animates the zombies for 1.4 s after the end (mode 'play'); once the result is up nobody does, so the
        // ones still falling are finished here.
        for (const f of fallen) {
          if (f.e && !f.e.remove) char(f.e, smooth((t - (f.at - .85)) / .85), t - f.at);
          if (!f.down && t >= f.at && f.e && !f.e.remove) { f.down = true; f.e.dead = true; f.e.deadT = 0; f.e.dawnFell = true; }
          if (f.down && f.t < 1.6) { f.t += dt; f.e.deadT += dt; if (mode !== 'play') f.e.anim(dt); }
        }
      }
      setStars(p);
      if (smoke) { // the last 30 s, and while they fall at sunrise; nothing on a lost run's result
        // at sunrise the smoke stays on the charred for the clear scene, then thins out (3.4 s + 1.2 s)
        const after = won && clearAt >= 0 ? (now - clearAt) / 1000 : 0;
        const level = run && (!z.over || won) ? (won ? 1 - smooth((after - 3.4) / 1.2) : smokeLevel(z.t)) : 0;
        api.state.smoke = smoke.place(level > .01 ? game.Jt.filter(e => (!e.dead || e.dawnFell) && !e.remove && e.pos.y > -40) : [], level);
      }
      const st = api.state; st.p = p; st.flash = flash; st.bells = bells; st.fallen = fallen.filter(f => f.down).length;
      if (hud()) {
        // --p: how far the sun has climbed (time); --sky: the colour of the little sky behind it (the same progress the real sky has)
        const p = !run ? 1 : won ? 1 : clamp(z.t / RUN, 0, 1), key = (Math.round(p * 60) / 60).toFixed(3) + '|' + (won ? 1 : 0) + '|' + (Math.round(st.p * 40) / 40).toFixed(3);
        if (key !== gaugeKey) { gaugeKey = key; gauge.style.setProperty('--p', key.split('|')[0]); gauge.style.setProperty('--sky', key.split('|')[2]); gauge.dataset.up = String(won); }
      }
    }
    requestAnimationFrame(frame);
    document.body.dataset.skyDawn = 'on';
  }

  // The progress is read by dawn-clock.js each frame (it stays the one thing that moves the sky). null = "not a real run:
  // use your own", so the home, practice and the guided course are the plain dawn as before.
  let live = null;
  root.skyDawnProgress = seconds => (live ? live(seconds) : null);

  let tries = 0;
  const timer = setInterval(() => {
    const game = root.__skyInternals;
    if (++tries > 600) return clearInterval(timer);
    // after mood.js set the light, and dawn-clock.js is moving the sky
    if (!game?.ue || !game.Geom || !root.skyDawnClock || !document.body.dataset.skyMood) return;
    clearInterval(timer);
    try {
      attach(game);
      live = seconds => (game.modeRef() !== 'menu' && !!root.skyChallenge?.profile() && !root.skyPracticeMode && !root.skyGuidedMode && !game.demoActive?.())
        ? phase(root.skyChallenge.id, seconds) : null;
    } catch (error) { console.warn('dawn skipped', error); }
  }, 100);
})(globalThis);
