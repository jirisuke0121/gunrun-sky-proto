// Speed cues in the sound effects (2026-11-29). Synthesized, no audio files; presentation only.
//
//   takeoff   jump, vault, slide and wall moves already have a short fixed noise. On top of it, from 5 m/s an airy
//             sweep whose level, brightness and length grow with the speed (up to 9 m/s), so a fast takeoff sounds fast.
//   near miss running past a zombie at 5 m/s or more within 1.7 m: a whoosh panned to its side as it goes by
//             (at the closest point). At most one every 0.3 s, and once per zombie per 1.5 s.
//   ?speedSfx=0 turns both off. Nothing here reads back into movement, score or spawns.
(() => {
  if (new URLSearchParams(location.search).get('speedSfx') === '0') return;
  window.addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || window.skySpeedSfx) return;
    const { c, z, Ut, Tt, Jt } = game;
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const stats = { takeoff: 0, nearMiss: 0, last: null };
    const force = { speed: null };
    const speedNow = () => force.speed ?? Math.hypot(c.vel.x, c.vel.z);
    const playing = () => game.modeRef() === 'play' && !z.over;

    function whoosh({ gain, from, to, dur, pan = 0, q = 1.4 }) {
      const ctx = Ut?.ctx;
      if (!ctx || !Ut.master || !Ut.noise || ctx.state !== 'running') return false;
      const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = Ut.noise; s.loop = true; s.playbackRate.value = 1.3;
      f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur * .55); f.frequency.exponentialRampToValueAtTime(from * .8, t + dur);
      g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * .45); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      s.connect(f); f.connect(g);
      const p = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { p.pan.setValueAtTime(clamp(pan, -1, 1), t); p.pan.linearRampToValueAtTime(clamp(pan * .3, -1, 1), t + dur); g.connect(p); p.connect(Ut.master); }
      else g.connect(Ut.master);
      s.start(t, Math.random() * 1.5); s.stop(t + dur + .03);
      return true;
    }

    // ---------- takeoff ----------
    function takeoff(kind) {
      const v = speedNow();
      if (!playing() || v < 5) return false;
      const e = clamp((v - 5) / 4);
      const ok = whoosh({ gain: .1 + .14 * e, from: 700 + 300 * e, to: 2000 + 1600 * e, dur: .22 + .14 * e });
      if (ok) { stats.takeoff++; stats.last = { kind, speed: +v.toFixed(1), e: +e.toFixed(2) }; }
      return ok;
    }
    for (const kind of ['jump', 'vault', 'slide', 'wall']) {
      const base = Tt[kind];
      if (typeof base !== 'function') continue;
      Tt[kind] = function (...args) { const r = base.apply(this, args); try { takeoff(kind); } catch {} return r; };
    }

    // ---------- near miss ----------
    const RANGE = 1.7, prev = new Map(), lastPass = new WeakMap();
    let lastAny = -9;
    function tick() {
      if (!playing() || !Ut?.ctx) { prev.clear(); return; }
      const v = speedNow(), now = performance.now() / 1000;
      if (v < 5) { prev.clear(); return; }
      const fx = c.vel.x / (Math.hypot(c.vel.x, c.vel.z) || 1), fz = c.vel.z / (Math.hypot(c.vel.x, c.vel.z) || 1);
      for (const e of Jt) {
        if (e.dead || e.remove || e.rise || e.spawnT > 0) { prev.delete(e); continue; }
        const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d > 6 || Math.abs(e.pos.y - c.pos.y) > 1.6) { prev.delete(e); continue; }
        const was = prev.get(e);
        prev.set(e, d);
        // the closest point has just passed: it was getting closer, now it is going away, and it is beside or behind
        if (was != null && was <= RANGE && d > was && dx * fx + dz * fz < .6 && now - lastAny > .3 && now - (lastPass.get(e) ?? -9) > 1.5) {
          const side = fx * dz - fz * dx;            // > 0: on the player's right
          const ok = whoosh({ gain: .16 + .08 * clamp((v - 5) / 4), from: 500, to: 2600, dur: .32, pan: side > 0 ? .75 : -.75, q: 1.8 });
          if (ok) { lastAny = now; lastPass.set(e, now); stats.nearMiss++; stats.last = { kind: 'nearMiss', speed: +v.toFixed(1), side: side > 0 ? 'right' : 'left', d: +was.toFixed(2) }; }
        }
      }
    }
    setInterval(tick, 50);

    window.skySpeedSfx = { stats, force, tick, takeoff };
    document.body.dataset.skySpeedSfx = 'on';
  });
})();
