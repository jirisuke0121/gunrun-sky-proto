// The last stage of the guided course (12/06, docs/FIRST_GOAL_2026-12-06.md STEP 3): a 20 s night that ends in the dawn.
//
// The player has just learned the moves by reaching markers - which taught "get to the end". This stage has no marker:
// two chasers come across the plaza, the clock is the rising sun ("夜明けまで あと0:20"), and at 0 the bell tolls three
// times, the chasers char and fall from the sun's side and the success mark says 夜を越えた. The real run is the same
// thing for two minutes, and a first-time player usually does not survive it the first time, so this is where they see
// what winning looks like.
//
//   - It cannot be lost: the guided course keeps the runner invulnerable (practice.js), a fall goes back to the stage's
//     point (practice.retry) and the clock keeps running. It always ends.
//   - The same bell, burn and success mark as the real run's sunrise (dawn.js: toll, burner, seal).
//   - Look and wording only. Nothing is recorded (the guided course never sends a run).
export const NIGHT = Object.freeze({ length: 20, hold: 3.2, span: 1.1, first: .45 }); // hold: the 3 s success mark ends before the card

// "0:20" for the seconds left (rounded up, so the last second reads 0:01, never 0:00).
export function left(t, length = NIGHT.length) {
  const s = Math.max(0, Math.ceil(length - Math.max(0, Number(t) || 0) - 1e-6));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function createNight({ game, sky, practice, english }) {
  const dawn = window.skyDawn, course = window.skyPracticeCourse;
  const text = (ja, en) => english() ? en : ja;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let phase = 'idle', t = 0, since = 0, fallen = [], respawns = 0, ui = null, gauge = null, line = null, key = '';
  const burn = dawn?.burner && sky.ue?.fog?.color ? dawn.burner(sky.ue.fog.color.constructor) : null;
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

  function hud() {
    if (ui?.isConnected) return;
    ui = document.createElement('div'); ui.id = 'learnDawn'; ui.setAttribute('aria-hidden', 'true');
    ui.innerHTML = '<i id="dawnGauge"><u><s></s></u></i><b></b>';
    (document.getElementById('learnHeader') || document.getElementById('app')).append(ui);
    gauge = ui.querySelector('#dawnGauge'); line = ui.querySelector('b'); key = '';
  }
  function paint() {
    if (!ui) return;
    const p = phase === 'run' ? Math.min(1, t / NIGHT.length) : 1, up = phase !== 'run';
    const k = (Math.round(p * 80) / 80).toFixed(3) + '|' + up;
    if (k !== key) { key = k; gauge.style.setProperty('--p', p.toFixed(3)); gauge.style.setProperty('--sky', p.toFixed(3)); gauge.dataset.up = String(up); }
    const u = left(Math.min(t, NIGHT.length - .5)); // while it runs the last second reads 0:01, never 0:00
    const words = up ? text('夜明け', 'Sunrise') : text('夜明けまで あと' + u, u + ' until sunrise');
    if (line.textContent !== words) line.textContent = words;
  }
  // The chasers that are part of this stage (the course's two practice targets).
  const chasers = () => practice.targets.filter(e => !e.remove);
  // A chaser that fell off the plaza (or was knocked off by the gun) comes back at the far corner from the runner.
  function keepOnPlaza() {
    const c = game.P, spawns = course.dawnSpawns || [];
    for (const e of chasers()) {
      if (e.dead || e.pos.y > (e.practiceFloor ?? 11) - 1.5) continue;
      const at = spawns.slice().sort((a, b) => Math.hypot(b[0] - c.pos.x, b[2] - c.pos.z) - Math.hypot(a[0] - c.pos.x, a[2] - c.pos.z))[0];
      if (!at) continue;
      e.pos.set(at[0], at[1], at[2]); e.vel.set(0, 0, 0); e.m.root.position.copy(e.pos); e.navT = 0; respawns++;
    }
  }
  function sunrise() {
    phase = 'sunrise'; since = 0;
    const c = game.P, sun = window.skySunDir || { x: 1, z: 0 }, list = chasers();
    // they stop where they stand (practice.js lets a target that is not chasing settle on practiceFloor)
    for (const e of list) { e.vel.set(0, 0, 0); e.practiceFloor = e.pos.y; e.stun = 0; }
    const order = dawn?.fallOrder ? dawn.fallOrder(list.map(e => ({ x: e.pos.x - c.pos.x, z: e.pos.z - c.pos.z, boss: false })), sun.x, sun.z, NIGHT.span, NIGHT.first) : list.map((_, index) => ({ index, at: NIGHT.first }));
    fallen = order.map(o => ({ e: list[o.index], at: o.at, down: false }));
    const ctx = sky.Ut?.ctx, out = sky.Ut?.master;
    if (ctx && out && dawn?.toll) { try { for (const [at, gain] of [[.05, 1], [.75, .85], [1.45, .7]]) dawn.toll(ctx, out, ctx.currentTime + at, gain); } catch { /* audio is optional */ } }
    if (dawn?.seal && new URLSearchParams(location.search).get('seal') !== '0') {
      try { dawn.seal(document, window, { from: gauge?.getBoundingClientRect(), still: reduced() }); } catch { /* look only */ }
    }
    document.body.dataset.learnNight = 'sunrise';
  }
  function tick(dt) {
    if (phase === 'run') {
      t += dt; keepOnPlaza();
      if (t >= NIGHT.length) { t = NIGHT.length; sunrise(); }
    } else if (phase === 'sunrise') {
      since += dt;
      for (const f of fallen) {
        if (!f.e) continue;
        burn?.char(f.e, smooth((since - (f.at - .85)) / .85), since - f.at);
        if (!f.down && since >= f.at) { f.down = true; f.e.dead = true; f.e.deadT = 0; f.e.dawnFell = true; }
        else if (f.down) f.e.deadT = (f.e.deadT || 0) + dt;
      }
      if (since >= NIGHT.hold) { phase = 'done'; document.body.dataset.learnNight = 'done'; }
    }
    paint();
  }
  function start() {
    if (phase !== 'idle') return;
    phase = 'run'; t = 0; respawns = 0; hud(); paint();
    document.body.dataset.learnNight = 'run';
  }
  return {
    start, tick,
    get phase() { return phase; }, get running() { return phase === 'run'; }, get done() { return phase === 'done'; },
    get t() { return t; }, get respawns() { return respawns; }, get fallen() { return fallen.filter(f => f.down).length; },
    // tests: jump the clock (the stage still runs its own sunrise)
    skip(seconds) { if (phase === 'run') t = Math.min(NIGHT.length - .01, t + seconds); },
  };
}
