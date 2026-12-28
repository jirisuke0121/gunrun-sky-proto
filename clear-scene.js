// Clear scene (11/29-30): when the night is survived (old town, a real run), the result screen waits a few seconds and the
// game itself shows the morning: the chasers char and fall from the sun's side (dawn.js), a helicopter comes out of the
// sunrise, hovers over the runner and lowers a rope, the runner takes it and is hoisted off the roof - the night watch
// is over. No video, no new files: the helicopter is a few primitives, the rope a cylinder, the town and the runner the
// game's own.
//
//   - Third person: the camera eases out from behind the runner (toward the chasers, then the sunrise) and rises with
//     the runner hanging under the helicopter (human-view.js hangs the body from the rope: ropeRide()).
//   - First person: from the runner's eyes - the burning chasers, then up at the helicopter and the rope coming down,
//     then the roof falling away below.
//   - Only on a clear. A lost run goes to the result as before (1.4 s). Any tap / key skips straight to the result.
//   - No room overhead (under a roof): no hoist, the plane passes over instead (paraglider-opening.js pickup()).
//   - Look only: the run is already over and recorded (the end of the run saves the record and the replay before the
//     result screen), so nothing about score, ranking or rules changes. The runner is moved only after that.
//   - Off with ?clearScene=0 (the old 1.4 s); reduced motion: 2.2 s, no hoist (the plane passes).
//
// Hooks in index.html: the end-of-run wait `z.overT > (skyClearScene.hold() ?? 1.4)` and `skyClearScene.frame(n)` in the
// render step, after the game has placed its camera and before it draws. dawn.js calls start() at sunrise.
(function (root) {
  'use strict';
  const LEN = 6.9, BASIC = 4.2, SHORT = 2.2, PLAIN = 1.4;
  // The hoist, in seconds of the scene: the helicopter arrives and settles over the runner, the rope comes down, the
  // runner takes it and is lifted, and the helicopter heads off into the sunrise (it keeps going behind the result).
  const HOIST = { arrive: [1.3, 3.6], rope: [3.4, 4.3], grab: 4.35, lift: [4.5, 6.8], leave: [5.4, 9.5], hover: 9.5, clear: 11 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---- pure part (bench/clear-scene.test.cjs) ----
  // Third-person camera at time t, relative to the runner: { back, up, side, lookUp, lookAhead, turn } in metres.
  // Two beats: the burning (look across the runner at the nearest chasers), then the morning (turn to the sunrise as the
  // helicopter comes out of it). turn: 0 = toward the chasers, 1 = toward the sun. While hoisted it pulls back further.
  function pose(t) {
    const out = smooth(.2, 4.2, t), lift = smooth(HOIST.grab, HOIST.lift[1], t);
    return { back: lerp(4.4, 7, out) + 2.5 * lift, up: lerp(1.8, 3.0, out) - 1.2 * lift, side: lerp(2.0, 1.4, out), lookUp: lerp(1.0, 3.2, smooth(2.2, 3.6, t)),
      lookAhead: lerp(3, 6, smooth(1.9, 3.4, t)), turn: smooth(1.9, 3.1, t), heli: smooth(2.2, 3.4, t) * (1 - .45 * lift) };
  }
  // The helicopter relative to the hover point over the runner, along the sun's direction (+ = toward the sun): it
  // comes in high from the sunrise, settles, and after the lift climbs away toward the sun again.
  function heli(t) {
    const come = 1 - smooth(HOIST.arrive[0], HOIST.arrive[1], t), go = smooth(HOIST.leave[0], HOIST.leave[1], t);
    return { along: 80 * come * come + 30 * go * go, up: 16 * come + 9 * go, bank: .18 * come - .12 * go, nose: -.12 * come * (1 - come) * 4 + .1 * go };
  }
  // How much of the rope is out (0..1) and how far the runner has been lifted (0..1).
  const rope = t => smooth(HOIST.rope[0], HOIST.rope[1], t);
  const lifted = t => smooth(HOIST.lift[0], HOIST.lift[1], t);
  // Where the chasers are, seen from the runner (horizontal unit vector), from the ones within 30 m; null if none.
  function crowd(runner, chasers) {
    let x = 0, z = 0, n = 0;
    for (const e of chasers) { const dx = e.x - runner.x, dz = e.z - runner.z, d = Math.hypot(dx, dz); if (d > .5 && d < 30) { x += dx / d; z += dz / d; n++; } }
    const l = Math.hypot(x, z); return n && l > .2 ? [x / l, z / l] : null;
  }
  const api = { LEN, BASIC, SHORT, PLAIN, HOIST, pose, heli, rope, lifted, crowd };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.skyClearScene = api;
  const params = new URLSearchParams(root.location?.search || '');
  if (params.get('clearScene') === '0') { api.hold = () => PLAIN; return; }
  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const HOVER = 8.6, WINCH = [.95, -1.15, .2]; // hover height over the runner's feet; the winch at the side door (local)

  let active = false, skipped = false, t = 0, length = LEN, startPos = null, startLook = null, toward = null;
  let hoist = false, base = null, sun = [1, 0], built = null, flown = 0, overlayWas = null, own = null;
  const doc = root.document;
  function skip() { if (active) { skipped = true; hint(false); } }
  for (const type of ['pointerdown', 'keydown']) root.addEventListener?.(type, skip, { capture: true });

  // The helicopter: a small utility helicopter in the plane's colours (slate greys, a slate-blue stripe; red / green
  // lights, no yellow / orange). Local -z is the nose. Plus the rope (a thin cylinder from the winch, scaled along y).
  function build() {
    if (built) return built;
    const g = root.__skyInternals, T = g?.Geom; if (!T?.Group) return null;
    const group = new T.Group(); group.name = 'Rescue helicopter';
    const skin = new T.Standard({ color: 0xb4bdc5, roughness: .5, metalness: .1 }), belly = new T.Standard({ color: 0x8c96a0, roughness: .6, metalness: .08 });
    const trim = new T.Standard({ color: 0x5f7f9c, roughness: .5, metalness: .2 }), glass = new T.Standard({ color: 0x1b2833, roughness: .15, metalness: .6 });
    const metal = new T.Standard({ color: 0x3a434c, roughness: .4, metalness: .7 }), dark = new T.Standard({ color: 0x23292f, roughness: .8 });
    const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, parent = group) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; parent.add(m); return m; };
    const half = Math.PI / 2;
    add(new T.Sphere(1.25, 16, 12), skin, 0, 0, -.4).scale.set(1, .95, 1.55);          // cabin
    add(new T.Sphere(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI * .55), glass, 0, .1, -1.55, -1.1).scale.set(1.05, .9, 1.0); // nose glass
    add(new T.Box(1.9, .3, 2.6), belly, 0, -1.0, -.3);
    add(new T.Box(.06, .7, 1.2), dark, 1.2, -.15, .2); // open side door (the winch is above it)
    add(new T.Box(1.8, .1, 2.4), trim, 0, -.35, -.35).scale.set(1.04, 1, 1);
    add(new T.Cylinder(.22, .42, 5.4, 10), skin, 0, .2, 3.4, half);                     // tail boom
    add(new T.Box(.16, 1.5, .8), skin, 0, .85, 6.0, -.35); add(new T.Box(1.6, .1, .5), skin, 0, .25, 5.7);
    add(new T.Cylinder(.25, .25, .5, 10), metal, 0, 1.35, -.3);                           // mast
    for (const side of [-1, 1]) {                                                         // skids
      add(new T.Cylinder(.06, .06, 3.2, 6), metal, side * .85, -1.55, -.3, half);
      for (const z of [-1.1, .6]) add(new T.Cylinder(.05, .05, .6, 6), metal, side * .78, -1.28, z, 0, 0, side * .3);
      add(new T.Sphere(.1, 6, 5), new T.Basic({ color: side < 0 ? 0xff3b3b : 0x3bff7a }), side * 1.05, -.2, -1.2);
    }
    add(new T.Box(.4, .18, .3), metal, WINCH[0] - .15, WINCH[1] + .95, WINCH[2]);        // winch arm over the door
    const rotor = new T.Group(); rotor.position.set(0, 1.62, -.3); group.add(rotor);
    for (let k = 0; k < 2; k++) add(new T.Box(11, .05, .32), metal, 0, 0, 0, 0, k * half, 0, rotor);
    const disc = add(new T.Cylinder(5.5, 5.5, .02, 28), new T.Basic({ color: 0xc8cfd6, transparent: true, opacity: .07, depthWrite: false }), 0, 0, 0, 0, 0, 0, rotor);
    const tail = new T.Group(); tail.position.set(.18, .9, 6.1); group.add(tail);
    for (let k = 0; k < 2; k++) add(new T.Box(.04, 1.3, .12), metal, 0, 0, 0, k * half, 0, 0, tail);
    group.visible = false; g.ue.add(group);
    const line = new T.Mesh(new T.Cylinder(.025, .025, 1, 6), new T.Basic({ color: 0x3b332c })); line.geometry.translate(0, -.5, 0);
    line.name = 'Rescue rope'; line.visible = false; line.frustumCulled = false; g.ue.add(line);
    const hook = add(new T.Torus(.09, .025, 5, 10), metal, 0, 0, 0, half, 0, 0, line); hook.position.y = -1;
    built = { group, rotor, tail, line, disc, hook };
    return built;
  }

  // 2026-12-25: a tap has always skipped to the result, but nothing said so, and the scene holds the screen for about 7 s after
  // every clear. One small line in the corner, from 1.8 s on (after the success mark has been read).
  let hintEl = null, hintTimer = 0;
  function hint(on) {
    clearTimeout(hintTimer); hintEl?.remove(); hintEl = null; if (!on || !doc?.body) return;
    hintTimer = setTimeout(() => { if (!active || skipped) return; hintEl = doc.createElement('p'); hintEl.id = 'clearSkip'; hintEl.textContent = root.skyFollowCamera?.touchDevice ? 'タップで結果へ' : 'クリックで結果へ'; (doc.getElementById('app') || doc.body).append(hintEl); }, 1800);
  }
  // toward（climb-scene.js、?climb=1）：ヘリが来て去る向き（水平の単位ベクトル）。無ければ今までどおり朝日の向き
  api.start = ({ toward: aim = null } = {}) => {
    const G = root.__game, g = root.__skyInternals, cam = G?.debug?.camera; if (!cam || !g) return false;
    active = true; skipped = false; t = 0; flown = 0; own = null;
    startPos = cam.position.clone();
    startLook = cam.getWorldDirection(cam.position.clone()).multiplyScalar(10).add(cam.position);
    const c = G.P;
    toward = crowd(c.pos, (g.Jt || []).filter(e => !e.dead && !e.remove && e.pos.y > -40).map(e => e.pos));
    const s = root.skySunDir || { x: 1, z: 0 }, l = Math.hypot(s.x, s.z) || 1; sun = aim || [s.x / l, s.z / l];
    base = { x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw };
    // room for the rope: nothing within HOVER + 3 m straight up, nor along the way in (the helicopter comes from the sun)
    const up = g.raycast?.(c.pos.x, c.pos.y + 1.8, c.pos.z, 0, 1, 0, HOVER + 3);
    hoist = !reduced() && params.get('hoist') !== '0' && !up && !!build();
    length = reduced() ? SHORT : hoist ? LEN : BASIC;
    if (!hoist) { try { root.skyParaglider?.pickup?.(); } catch { /* look only */ } }
    else rotorSound();
    // first person: the gun overlay goes away for the scene (it would point at the helicopter)
    if (g.fo) { overlayWas = g.fo.visible; g.fo.visible = false; }
    doc?.documentElement.classList.add('sky-clear-scene');
    seal(); hint(length > 3);
    return true;
  };
  // The success mark: the HUD clock's rising sun flies from the clock to the top middle, grows into a full sun on the
  // horizon with "夜を越えた" under it, holds, and fades before the helicopter comes (dawn.css #dawnSeal). Wordless
  // otherwise; the line is the one word that says "success" (5 languages through i18n.js).
  let sealEl = null;
  function seal() {
    if (!doc?.body || params.get('seal') === '0' || !root.skyDawn?.seal) return;
    sealEl?.remove();
    // the mark itself is shared with the guided course's dawn (dawn.js seal(), 12/06)
    const from = doc.querySelector('#dawnGauge')?.getBoundingClientRect(), clock = doc.querySelector('#unityScoreHud .unity-counter')?.getBoundingClientRect();
    sealEl = root.skyDawn.seal(doc, root, { from: from && from.width ? from : clock, still: reduced(), done: el => { if (sealEl === el) sealEl = null; } });
  }
  api.sealed = () => !!sealEl;
  api.hold = () => (active ? (skipped ? 0 : length) : PLAIN); // skipped: the result at once
  api.active = () => active;
  api.skipped = () => skipped;
  api.hoisting = () => active && hoist && t >= HOIST.grab;
  // human-view.js: hang the body from the rope while hoisted (same shape as a swing rope's ride)
  api.hang = () => (active && hoist && t >= HOIST.grab ? { th: .06 * Math.sin(t * 2.1), w: 1, ex: sun[0], ez: sun[1] } : null);
  api.helicopter = () => built?.group || null;
  function end() {
    active = false; hint(false); doc?.documentElement.classList.remove('sky-clear-scene'); sealEl?.remove(); sealEl = null;
    const g = root.__skyInternals; if (g?.fo && overlayWas !== null) { g.fo.visible = overlayWas; overlayWas = null; }
  }
  // 2026-12-06: the helicopter's sound (synthesized, no file; ?heliSfx=0 off). The main rotor's low chop (filtered noise
  // pulsed ~11 times a second, a low thump on the same beat) and a faint tail-rotor whine. The loudness follows the
  // helicopter's distance from the runner through the scene (heli(t)): it comes up out of the sunrise, is loudest over the
  // runner while the rope is out, and fades as it climbs away. The music is left as it is (the chasers are gone).
  let rotorSfx = null;
  function rotorSound() {
    stopRotor();
    const ut = root.__skyInternals?.Ut, ctx = ut?.ctx; if (!ctx || !ut.master || params.get('heliSfx') === '0') return;
    try {
      const t0 = ctx.currentTime, dur = HOIST.hover + 1.5, out = ctx.createGain(); out.connect(ut.master);
      out.gain.setValueAtTime(1e-4, t0);
      for (let s = .1; s <= dur; s += .1) { const H = heli(s), d = Math.hypot(1.6 + H.along, HOVER + H.up); out.gain.linearRampToValueAtTime(Math.max(1e-4, Math.min(1, 9 / d) * .17), t0 + s); }
      out.gain.linearRampToValueAtTime(1e-4, t0 + dur + .6);
      const noise = ctx.createBufferSource(); noise.buffer = ut.noise; noise.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = .7;
      const chop = ctx.createGain(); chop.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.setValueAtTime(10.5, t0); lfo.frequency.linearRampToValueAtTime(11.5, t0 + HOIST.arrive[1]); lfo.frequency.linearRampToValueAtTime(10.8, t0 + dur);
      const shape = ctx.createWaveShaper(), curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 255; curve[i] = Math.pow(x, 3); } shape.curve = curve; // a pulse per blade pass
      lfo.connect(shape).connect(chop.gain); noise.connect(lp).connect(chop).connect(out);
      const thump = ctx.createOscillator(); thump.type = 'sine'; thump.frequency.value = 56; const tg = ctx.createGain(); tg.gain.value = 0; const td = ctx.createGain(); td.gain.value = .9;
      shape.connect(td).connect(tg.gain); thump.connect(tg).connect(out);
      const whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 330; const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 1100; const wg = ctx.createGain(); wg.gain.value = .02;
      whine.connect(wl).connect(wg).connect(out);
      const nodes = [noise, lfo, thump, whine]; for (const n of nodes) { n.start(t0); n.stop(t0 + dur + .7); }
      rotorSfx = { out, nodes, ctx };
    } catch { rotorSfx = null; /* sound is optional */ }
  }
  function stopRotor() {
    if (!rotorSfx) return; const { out, nodes, ctx } = rotorSfx; rotorSfx = null;
    try { const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(1e-4, t + .25); for (const n of nodes) n.stop(t + .3); } catch {}
  }
  api.rotorPlaying = () => !!rotorSfx;
  // After the result screen (PC shows the town behind it) the helicopter flies on for a while, then is put away.
  function tail(n) {
    if (!built?.group.visible) return;
    flown += n; const G = root.__game;
    if (flown > 6 || G?.mode === 'play' && !root.__skyInternals?.z?.over || G?.mode === 'menu') { built.group.visible = built.line.visible = false; stopRotor(); return; }
    place(t + flown, G.P);
  }

  // Put the helicopter, the rope and (once it holds on) the runner where they are at scene time `s`.
  const V3 = () => root.__game.debug.camera.position.clone();
  function place(s, c) {
    const H = heli(s), hx = sun[0], hz = sun[1];
    const hp = { x: base.x + hx * (1.6 + H.along), y: base.y + HOVER + H.up, z: base.z + hz * (1.6 + H.along) };
    const { group, rotor, tail: tr, line } = built;
    group.visible = true; group.position.set(hp.x, hp.y, hp.z);
    // nose toward the runner's side of the sun line (it comes in nose first, turns side-on to hover)
    const yaw = Math.atan2(-hx, -hz) + Math.PI * .5 * smooth(HOIST.arrive[0] + 1.2, HOIST.arrive[1], s);
    group.rotation.set(H.nose, yaw, H.bank);
    rotor.rotation.y += .6; tr.rotation.x += .9;
    group.updateMatrixWorld();
    const winch = V3().set(WINCH[0], WINCH[1], WINCH[2]); group.localToWorld(winch);
    const out = rope(s), lift = lifted(s);
    // the runner: on the roof until the grab, then under the rope, drawn up toward the winch
    const handsAt = { x: winch.x, y: lerp(base.y + 1.9, winch.y - 1.3, lift), z: winch.z };
    if (s >= HOIST.grab) {
      c.pos.set(handsAt.x, handsAt.y - 1.9, handsAt.z); c.vel.set(0, 0, 0); c.onGround = false; c.state = 'normal';
    }
    const bottom = s >= HOIST.grab ? handsAt.y : lerp(winch.y, base.y + 2.05, out);
    line.visible = out > .01; line.position.copy(winch); line.scale.set(1, Math.max(.01, winch.y - bottom), 1);
    line.rotation.set(0, 0, 0); line.updateMatrixWorld();
    built.hook.visible = !(s >= HOIST.grab && root.skyHumanView?.firstPerson && document.body.dataset.skyHumanView !== 'third');
    return { hp, winch, handsAt };
  }

  const tmp = {};
  api.frame = n => {
    const G = root.__game, g = root.__skyInternals;
    if (!active) { tail(n); return; }
    // the result screen took over (or a retry / home): the scene is done
    if (!G || G.mode !== 'play' || !g?.z?.over) { end(); tail(n); return; }
    t += n;
    const cam = G.debug.camera, c = G.P, V = cam.position.constructor;
    const [hx, hz] = sun;
    // the runner turns toward the sunrise (and the helicopter coming out of it)
    const want = Math.atan2(-hx, -hz), d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
    if (t > 1.9) c.yaw += d * Math.min(1, n * 2.2);
    const H = hoist ? place(t, c) : null;
    const first = root.skyHumanView?.firstPerson && document.body.dataset.skyHumanView !== 'third';
    if (first) { firstPerson(cam, c, H, V); return; }
    const P = pose(t), head = new V(c.pos.x, c.pos.y + 1.4, c.pos.z);
    // the looking direction: toward the chasers first (or the sun when there are none), then toward the sun
    const [ax, az] = toward || [hx, hz], mx = lerp(ax, hx, P.turn), mz = lerp(az, hz, P.turn), ml = Math.hypot(mx, mz) || 1, fx = mx / ml, fz = mz / ml;
    // behind the runner along that direction, a little to the side; the point the camera is at THIS frame is kept out
    // of walls with a ray from the runner's head (when something is in the way, go up over it first)
    const blend = smooth(0, 1.4, t);
    const ideal = new V(head.x - fx * P.back - fz * P.side, head.y + P.up - 1.4, head.z - fz * P.back + fx * P.side);
    const goal = startPos.clone().lerp(ideal, blend), ox = goal.x - head.x, oz = goal.z - head.z;
    let best = null;
    for (const lift of [0, 1.5, 3, 4.5]) {
      const oy = goal.y - head.y + lift * blend, len = Math.hypot(ox, oy, oz) || 1, hit = g.raycast?.(head.x, head.y, head.z, ox / len, oy / len, oz / len, len + .5);
      if (!hit || hit.t >= len + .4) { best = [ox, oy, oz]; break; }
      if (!best) { const k = Math.max(.25, (hit.t - .5) / len); best = [ox * k, oy * k, oz * k]; }
    }
    // 12/29 せまい所で朝が来たとき（docs/TRAP_SPOTS_2026-12-29.md の 4 章）：この場面のカメラは壁に当たって人の目の前（0.8 m）まで寄り、首巻きしか映らなかった。
    //   遊びのカメラ（camera-room.js。後ろの壁を描かずに、離れたまま居る）のほうが離れていれば、それをそのまま使う。空いている向きになったら 0.5 秒で移る（own：0＝遊びのカメラ・1＝この場面）。
    const reach = Math.hypot(best[0], best[1], best[2]), play = cam.position.clone(), stayPut = !!root.skyCamRoom && reach < 2.2 && play.distanceTo(head) > reach + .4;
    own = own === null ? (stayPut ? 0 : 1) : clamp(own + (stayPut ? -n : n) / .5, 0, 1); if (own <= 0) return;
    const mix = smooth(0, 1, own), playLook = mix < 1 ? cam.getWorldDirection(new V()).multiplyScalar(10).add(play) : null;
    cam.position.set(head.x + best[0], head.y + best[1], head.z + best[2]); if (mix < 1) cam.position.lerp(play, 1 - mix);
    // look ahead of the runner; with the helicopter in, between the runner and the helicopter (both in frame)
    const look = new V(c.pos.x + fx * P.lookAhead, c.pos.y + P.lookUp, c.pos.z + fz * P.lookAhead);
    if (H) look.lerp(new V(H.hp.x, H.hp.y - 1.5, H.hp.z), P.heli * .55);
    tmp.look = startLook.clone().lerp(look, blend); if (mix < 1) tmp.look.lerp(playLook, 1 - mix);
    cam.up.set(0, 1, 0); cam.lookAt(tmp.look); cam.updateMatrixWorld();
    if (mix < 1) {   // 移る間に、まだ後ろに壁が挟まっていれば、その壁は描かない
      const v = cam.getWorldDirection(new V()), dx = cam.position.x - head.x, dy = cam.position.y - head.y, dz = cam.position.z - head.z, len = Math.hypot(dx, dy, dz) || 1, hit = g.raycast?.(head.x, head.y, head.z, dx / len, dy / len, dz / len, len);
      if (hit && hit.t < len - .05) root.skyHumanView?.cut?.((len - Math.max(.5, hit.t - .3)) * -(dx * v.x + dy * v.y + dz * v.z) / len);
    }
  };
  // First person: from the runner's eyes. The chasers burning, then up at the helicopter and the rope, then (lifted)
  // the roof dropping away below, looking out toward the sunrise.
  function firstPerson(cam, c, H, V) {
    const eye = new V(c.pos.x, c.pos.y + (t >= HOIST.grab ? 1.55 : 1.62), c.pos.z), [hx, hz] = sun;
    const [ax, az] = toward || [hx, hz];
    const crowdLook = new V(eye.x + ax * 8, eye.y - 1.4, eye.z + az * 8);
    const sunLook = new V(eye.x + hx * 10, eye.y + .6, eye.z + hz * 10);
    const look = crowdLook.clone().lerp(sunLook, smooth(1.7, 2.8, t));
    if (H) {
      const heliAt = new V(H.hp.x, H.hp.y - .4, H.hp.z);
      look.lerp(heliAt, smooth(2.4, 3.5, t));                                                      // up at the helicopter
      // the rope coming down toward the eyes (only part of the way: the hook must not fill the view), then up it again
      const ropeEnd = new V(H.handsAt.x, lerp(H.winch.y, base.y + 2.05, rope(t)), H.handsAt.z);
      look.lerp(ropeEnd, .45 * smooth(3.5, 3.9, t) * (1 - smooth(4.0, 4.4, t)));
      look.lerp(new V(eye.x + hx * 12, eye.y - 8, eye.z + hz * 12), smooth(5.4, 6.5, t));         // lifted: the roof falls away below
    }
    cam.position.copy(eye);
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.updateMatrixWorld();
  }
})(globalThis);
