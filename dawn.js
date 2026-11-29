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
    if (env.SKY_CANYON_MAP || params.get('dawn') === '0' || params.get('clock') === '0') return false;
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
  // What the player can SEE change at each bell, said in words under the clock (the sky takes a visible step in the 3 s
  // after a bell, and the windows of the far castle and villages go out around the second one). So the change of light
  // reads as "the night is ending", not as the picture randomly getting brighter. n = 1..3 (30, 60, 90 s).
  const BELL_LINES = Object.freeze(['空が白みはじめた', '遠くの灯りが消えていく', 'もうすぐ日が昇る']);
  const BELL_NO_LIGHTS = '東の空が赤らんできた'; // the second bell when the far lights are off (?farLights=0)
  const bellLine = (n, lights = true) => (n === 2 && !lights ? BELL_NO_LIGHTS : BELL_LINES[n - 1] || '');
  // The order in which the zombies fall at sunrise: the light comes from the sun's side, so the ones nearest the sun
  // go first; a boss always goes last. Returns [{ index, at }] with `at` in seconds after the run ended, all inside
  // `span` seconds (the game shows the result 1.4 s after the end, so the last one must be down well before that).
  function fallOrder(zombies, sunX, sunZ, span = .5, first = .18) {
    const len = Math.hypot(sunX, sunZ) || 1, list = zombies.map((z, index) => ({ index, boss: !!z.boss, d: -(z.x * sunX + z.z * sunZ) / len }));
    list.sort((p, q) => (p.boss - q.boss) || (p.d - q.d) || (p.index - q.index));
    const n = list.length;
    return list.map((p, i) => ({ index: p.index, at: first + (n > 1 ? span * i / (n - 1) : 0) + (p.boss ? .12 : 0) }));
  }

  const themed = enabled();
  const api = { RUN, BELL, NIGHTS, enabled, curve, phase, starLevel, until, fallOrder, bellLine,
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

  function attach(game) {
    const z = game.z, clock = root.skyDawnClock;
    const renderer = root.__game?.debug?.renderer;
    const stars = params.get('stars') === '0' ? null : buildStars(game);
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
    function say(kind, seconds, ms, note = '') {
      if (!hud()) return;
      const name = api.nightName(root.skyChallenge?.id), small = line.querySelector('small');
      small.textContent = kind === 'start' ? name : note; small.hidden = !small.textContent;
      line.querySelector('b').textContent = '夜明けまで あと' + until(seconds);
      line.dataset.kind = kind; line.hidden = false; api.state.line = kind; api.state.note = small.textContent;
      clearTimeout(lineTimer); lineTimer = setTimeout(() => { if (line) line.hidden = true; api.state.line = null; }, ms);
    }
    // The very first real run lights up the clock with its own card (first-run-guide.js): that card says the same thing.
    const missionCardDue = () => { const g = root.skyFirstRunGuide; return !!g && (g.visible || !g.state.mission); };
    function quiet() { clearTimeout(lineTimer); if (line) line.hidden = true; api.state.line = null; }

    // ---------- the loop ----------
    const realRun = () => !!root.skyChallenge?.profile() && !root.skyPracticeMode && !root.skyGuidedMode && !game.demoActive?.();
    let last = performance.now(), lastT = -1, lastBell = 0, running = false, saidStart = false, clearAt = -1, fallen = [], bells = 0;
    api.state = { p: 1, flash: 0, bells: 0, fallen: 0, line: null, stars: stars ? { count: stars.count, triangles: stars.triangles } : null };
    function sunrise(now) {
      clearAt = now;
      const alive = game.Jt.filter(e => !e.dead && !e.remove);
      const sun = root.skySunDir || { x: 1, z: 0 };
      const order = fallOrder(alive.map(e => ({ x: e.pos.x - game.c.pos.x, z: e.pos.z - game.c.pos.z, boss: e.boss })), sun.x, sun.z);
      fallen = order.map(o => ({ e: alive[o.index], at: o.at, down: false, t: 0 }));
      const ctx = game.Ut?.ctx;
      if (ctx && game.Ut.master) { try { for (const [at, g] of [[.05, 1], [.75, .85], [1.45, .7]]) toll(ctx, game.Ut.master, ctx.currentTime + at, g); bells += 3; } catch { /* audio is optional */ } }
      pulse(1, 3.2, true);
    }
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      const mode = game.modeRef(), run = mode !== 'menu' && realRun(), won = run && z.over && z.reason === 'time';
      let p = 1, flash = 0;
      if (run && !z.over) {
        p = phase(root.skyChallenge.id, z.t);
        if (mode === 'play') {
          if (!running || z.t < lastT - .5) { running = true; lastBell = Math.floor(z.t / BELL); clearAt = -1; fallen = []; saidStart = false; }
          // The old town opens with the plane and the paraglider, and the run clock (z.t) is held until the landing: the
          // line comes when the clock starts to move, not when the run is set up.
          if (!saidStart && z.t > 0) { saidStart = true; if (!missionCardDue()) say('start', z.t, 4200); }
          const bell = Math.min(3, Math.floor(z.t / BELL));
          // Only a bell crossed just now tolls (a clock jump in a test or after a long pause is silent), like the payout.
          if (bell === lastBell + 1 && z.t - bell * BELL < 1) {
            bells++; say('bell', z.t, 3600, bellLine(bell, !!root.skyFarScenery?.lights)); pulse(.85, 2.8);
            const ctx = game.Ut?.ctx; if (ctx && game.Ut.master) { try { toll(ctx, game.Ut.master, ctx.currentTime + .02); } catch { /* audio is optional */ } }
          }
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
          if (!f.down && t >= f.at && f.e && !f.e.remove) { f.down = true; f.e.dead = true; f.e.deadT = 0; f.e.dawnFell = true; }
          if (f.down && f.t < 1.6) { f.t += dt; f.e.deadT += dt; if (mode !== 'play') f.e.anim(dt); }
        }
      }
      setStars(p);
      const st = api.state; st.p = p; st.flash = flash; st.bells = bells; st.fallen = fallen.filter(f => f.down).length;
      if (hud()) {
        const p = !run ? 1 : won ? 1 : clamp(z.t / RUN, 0, 1), key = (Math.round(p * 60) / 60).toFixed(3) + '|' + (won ? 1 : 0);
        if (key !== gaugeKey) { gaugeKey = key; gauge.style.setProperty('--p', key.split('|')[0]); gauge.dataset.up = String(won); }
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
