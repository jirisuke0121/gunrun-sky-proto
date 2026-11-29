// Clear scene (11/29): when the night is survived (old town, a real run), the result screen waits a few seconds and the
// game itself shows the morning: the camera eases out from behind the runner and looks toward the sunrise, the chasers
// char and fall one after another from the sun's side (dawn.js), and the plane comes back over the rooftops for the
// runner (paraglider-opening.js pickup()). No video, no new files; the camera, the town and the models are the game's own.
//
//   - Only on a clear. A lost run goes to the result as before (1.4 s).
//   - Any tap / key / click skips straight to the result.
//   - Look only: the run is already over and recorded (the end of the run saves the record and the replay before the
//     result screen is ever shown), so nothing about score, ranking or rules changes.
//   - Off with ?clearScene=0, and shortened with reduced motion.
//
// Hooks in index.html: the end-of-run wait `z.overT > (skyClearScene.hold() ?? 1.4)` and `skyClearScene.frame(n)` in the
// render step, after the game has placed its camera and before it draws. dawn.js calls start() at sunrise.
(function (root) {
  'use strict';
  const LEN = 4.2, SHORT = 2.2, PLAIN = 1.4;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---- pure part (bench/clear-scene.test.cjs) ----
  // The camera pose at time t of the scene, relative to the runner: { back, up, side, lookUp } in metres.
  // It starts close behind (like play), pulls back and up, and tilts up when the plane passes (~2.6-3.6 s).
  // Two beats: first the burning (look across the runner at the nearest chasers), then the morning (turn to the sunrise
  // as the plane comes out of it). turn: 0 = toward the chasers, 1 = toward the sun.
  function pose(t) {
    const out = smooth(.2, LEN, t);
    return { back: lerp(4.4, 7, out), up: lerp(1.8, 3.4, out), side: lerp(2.0, 1.4, out), lookUp: lerp(1.0, 3.2, smooth(2.2, 3.6, t)), lookAhead: lerp(3, 6, smooth(1.9, 3.4, t)), turn: smooth(1.9, 3.1, t) };
  }
  // Where the chasers are, seen from the runner (horizontal unit vector), from the ones within 30 m; null if none.
  function crowd(runner, chasers) {
    let x = 0, z = 0, n = 0;
    for (const e of chasers) { const dx = e.x - runner.x, dz = e.z - runner.z, d = Math.hypot(dx, dz); if (d > .5 && d < 30) { x += dx / d; z += dz / d; n++; } }
    const l = Math.hypot(x, z); return n && l > .2 ? [x / l, z / l] : null;
  }
  const api = { LEN, SHORT, PLAIN, pose, crowd };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.skyClearScene = api;
  const params = new URLSearchParams(root.location?.search || '');
  if (params.get('clearScene') === '0') { api.hold = () => PLAIN; return; }
  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  let active = false, skipped = false, t = 0, startPos = null, startLook = null, length = LEN, toward = null;
  const doc = root.document;
  function skip() { if (active) skipped = true; }
  for (const type of ['pointerdown', 'keydown']) root.addEventListener?.(type, skip, { capture: true });

  api.start = () => {
    const G = root.__game, cam = G?.debug?.camera; if (!cam) return false;
    active = true; skipped = false; t = 0; length = reduced() ? SHORT : LEN;
    startPos = cam.position.clone();
    startLook = cam.getWorldDirection(cam.position.clone()).multiplyScalar(10).add(cam.position);
    const g = root.__skyInternals, c = G.P;
    toward = crowd(c.pos, (g?.Jt || []).filter(e => !e.dead && !e.remove && e.pos.y > -40).map(e => e.pos));
    doc?.documentElement.classList.add('sky-clear-scene');
    try { root.skyParaglider?.pickup?.(); } catch { /* look only */ }
    return true;
  };
  api.hold = () => (active ? (skipped ? 0 : length) : PLAIN); // skipped: the result at once
  api.active = () => active;
  api.skipped = () => skipped;
  function end() { active = false; doc?.documentElement.classList.remove('sky-clear-scene'); }

  const tmp = {};
  api.frame = n => {
    const G = root.__game, g = root.__skyInternals;
    if (!active) return;
    // the result screen took over (or a retry / home): the scene is done
    if (!G || G.mode !== 'play' || !g?.z?.over) { end(); return; }
    t += n;
    const cam = G.debug.camera, c = G.P, V = cam.position.constructor;
    const sun = root.skySunDir || { x: 1, z: 0 }, hl = Math.hypot(sun.x, sun.z) || 1, hx = sun.x / hl, hz = sun.z / hl;
    // the runner turns toward the sunrise
    const want = Math.atan2(-hx, -hz), d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
    if (t > 1.9) c.yaw += d * Math.min(1, n * 2.2);
    const P = pose(t), head = new V(c.pos.x, c.pos.y + 1.4, c.pos.z);
    // the looking direction: toward the chasers first (or the sun when there are none), then toward the sun
    const [ax, az] = toward || [hx, hz], mx = lerp(ax, hx, P.turn), mz = lerp(az, hz, P.turn), ml = Math.hypot(mx, mz) || 1, fx = mx / ml, fz = mz / ml;
    // behind the runner along that direction, a little to the side; kept out of walls with a ray from the runner's head
    // when something stands in the way, go up over it first (pulling in close put the camera against walls)
    // the camera eases from where the play camera was to the scene pose; the point it is at THIS frame is what must be
    // clear of walls (testing only the end pose let the way there pass through a wall in a narrow street)
    const blend = smooth(0, 1.4, t);
    const ideal = new V(head.x - fx * P.back - fz * P.side, head.y + P.up - 1.4, head.z - fz * P.back + fx * P.side);
    const goal = startPos.clone().lerp(ideal, blend), ox = goal.x - head.x, oz = goal.z - head.z;
    let best = null;
    for (const lift of [0, 1.5, 3, 4.5]) { // when something stands in the way, go up over it first
      const oy = goal.y - head.y + lift * blend, len = Math.hypot(ox, oy, oz) || 1, hit = g.raycast?.(head.x, head.y, head.z, ox / len, oy / len, oz / len, len + .5);
      if (!hit || hit.t >= len + .4) { best = [ox, oy, oz]; break; }
      if (!best) { const k = Math.max(.25, (hit.t - .5) / len); best = [ox * k, oy * k, oz * k]; }
    }
    const camAt = new V(head.x + best[0], head.y + best[1], head.z + best[2]);
    const look = new V(c.pos.x + fx * P.lookAhead, c.pos.y + P.lookUp, c.pos.z + fz * P.lookAhead); // the runner stays in frame
    cam.position.copy(camAt);
    tmp.look = startLook.clone().lerp(look, blend);
    cam.up.set(0, 1, 0); cam.lookAt(tmp.look); cam.updateMatrixWorld();
  };
})(globalThis);
