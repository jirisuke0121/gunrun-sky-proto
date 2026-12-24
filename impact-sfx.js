// Impact sounds (2026-12-24): the window glass, the blast barrel, the shock item and the hook play CC0 recordings
// (assets/sfx/impact/CREDITS.md, built by tools/build_impact_sfx.py) instead of short synthesized noise.
// Owner: 「ガラスが割れる音とか、爆破の音とか、その他効果音や演出について、見直せるのでは？」 docs/IMPACT_SFX_2026-12-24.md
//
//   glass   window-dive.js, when the pane breaks
//   blast   blast-barrels.js (and the explosive weapons): the music drops for half a second; right next to the barrel the
//           whole world is muffled for a moment (our own sound goes round the muffle)
//   shock   flashbang.js (衝撃玉): a pressure thump, plus a short camera shake there
//   hook    three stages: launch + the hook catching (at once), the ratchet while the rope pulls, a clunk when it lets go
// Until a take has loaded, or if it fails, every caller falls back to its old synthesized sound. Sound only: nothing here
// touches movement, score or spawns. ?impactSfx=0 = the old sounds.
(() => {
  // Playback gains put each sound at a set loudness (A-weighted, loudest 100 ms, before the volume setting):
  // music -31, handgun -27, hook launch -23, glass -21, shock -18.5, blast next to the barrel -15.5 dB. The old glass was -42.
  // tools/pick_impact_sfx.py prints them.
  const LEVEL = { glass: .274, blast: .899, shock: .44, 'hook-fire': .239, 'hook-reel': .158, 'hook-end': .159 };
  const VERSION = '20261224-impact-v1';
  const REEL_DELAY = .18, NEAR = 7;      // s after the launch; m: the world is muffled only this close to a blast
  const off = /[?&]impactSfx=0(&|$)/.test(location.search);
  window.addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || window.skyImpact) return;
    const { c, z, Ut, Tt } = game;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const stats = { played: {}, last: null, ducks: 0, muffles: 0 };
    const bank = {};
    let loading = null, bankCtx = null, limiter = null, fallbackOut = null;

    function load() {
      const ctx = Ut?.ctx;
      if (off || !ctx) return Promise.resolve(false);
      if (loading && bankCtx === ctx) return loading;
      bankCtx = ctx;
      return loading = Promise.all(Object.keys(LEVEL).map(name => fetch(`./assets/sfx/impact/${name}.m4a?v=${VERSION}`)
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))
        .then(ab => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
        .then(buffer => { bank[name] = buffer; }).catch(() => {}))).then(() => Object.keys(LEVEL).every(name => bank[name]));
    }
    // The sound graph appears on the first tap; load right after it, so the first window or barrel already has its take.
    if (!off) { const wait = setInterval(() => { if (Ut?.ctx) { clearInterval(wait); load(); } }, 200); }

    // Our voices go through one limiter, so a blast on top of music, shots and cries does not crackle.
    function output(ctx, dry) {
      if (!limiter || limiter.context !== ctx) {
        limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = .001; limiter.release.value = .08;
        limiter.connect(Ut.master);
      }
      if (!dry) return limiter;
      // Round the world's low-pass: the volume setting still applies.
      if (!fallbackOut || fallbackOut.context !== ctx) { fallbackOut = ctx.createGain(); fallbackOut.connect(dry); }
      fallbackOut.gain.value = Ut.master.gain.value;
      return fallbackOut;
    }
    function play(name, { gain = 1, rate = 1, lp = 0, pan = 0, delay = 0, loop = false, dry = null } = {}) {
      const ctx = Ut?.ctx, buffer = bank[name];
      if (off || !ctx || !Ut.master || bankCtx !== ctx || !buffer) { if (!off && ctx) load(); return null; }
      try {
        const src = ctx.createBufferSource(), g = ctx.createGain(), nodes = [src, g], t = ctx.currentTime + delay;
        src.buffer = buffer; src.playbackRate.value = rate; src.loop = loop; g.gain.value = LEVEL[name] * gain;
        let node = src.connect(g);
        if (lp > 0) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node = node.connect(f); nodes.push(f); }
        if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node = node.connect(p); nodes.push(p); }
        node.connect(output(ctx, dry));
        src.onended = () => { for (const n of nodes) n.disconnect(); };
        src.start(t);
        stats.played[name] = (stats.played[name] || 0) + 1; stats.last = name;
        return { src, gain: g };
      } catch { return null; }
    }

    const vary = () => .97 + Math.random() * .06;
    const glass = () => !!play('glass', { rate: vary() });
    const shock = () => { const ok = !!play('shock', { rate: vary() }); if (ok) duck(.5, .15); return ok; };
    function duck(depth, hold) { if (window.skyRunMusic?.duck?.(depth, hold)) stats.ducks++; }

    // The whole world through the dodge show's low-pass for a moment. Skipped while a slow-motion effect is using it.
    function muffle(amount) {
      const bus = window.skyDodgeShow?.bus?.(); if (!bus) return null;
      const f = bus.lp.frequency, t = bus.ctx.currentTime;
      if (f.value < 15000) return null;
      f.cancelScheduledValues(t); f.setValueAtTime(f.value, t);
      f.setTargetAtTime(20000 - (20000 - 700) * amount, t, .012);
      f.setTargetAtTime(20000, t + .22 + .2 * amount, .22);
      stats.muffles++;
      return bus.dry;
    }
    // distance in m; visible = no wall between the barrel and the runner; x, z = where it went off.
    function blast(distance, visible = true, x = c.pos.x, zz = c.pos.z) {
      if (!bank.blast || off) { load(); return false; }
      const volume = clamp(1 - distance / 40, 0, 1) ** 2;
      if (volume <= 0) return true;
      const dx = x - c.pos.x, dz = zz - c.pos.z, side = distance > 1.5 ? (dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) / (Math.hypot(dx, dz) || 1) : 0;
      const close = visible ? clamp(1 - distance / NEAR, 0, 1) : 0;
      const dry = close > .2 ? muffle(close) : null;
      const ok = !!play('blast', { rate: vary(), gain: volume * (visible ? 1 : .5), lp: visible ? 15000 / (1 + distance / 12) : 700, pan: side * .55, dry });
      if (ok) duck(clamp(volume * 1.1, 0, .78), .45);
      return ok;
    }

    // ---------- hook ----------
    const hook = { on: false, reel: null, firedAt: -9, fires: 0, ends: 0, launched: false };   // launched: the engine's call below already played it
    function fire() { const ctx = Ut.ctx; if (!ctx || ctx.currentTime - hook.firedAt < .25) return true; const ok = !!play('hook-fire', { rate: vary() }); if (ok) { hook.firedAt = ctx.currentTime; hook.fires++; } return ok; }
    function stopReel() {
      if (!hook.reel) return; const t = Ut.ctx.currentTime, { src, gain } = hook.reel; hook.reel = null;
      try { gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, .02); src.stop(t + .12); } catch {}
    }
    // Called every frame by the audio loop (enhancements.js). True = we own the hook's sounds, so the old ones stay quiet.
    function hookState(on, playing) {
      if (off || !(bank['hook-fire'] && bank['hook-reel'] && bank['hook-end']) || bankCtx !== Ut?.ctx) return false;
      if (on && !hook.on) { if (!hook.launched) fire(); hook.reel = play('hook-reel', { delay: REEL_DELAY, loop: true, rate: vary() }); }
      if (!on && hook.on) { stopReel(); if (playing) { play('hook-end', { rate: vary() }); hook.ends++; } }
      hook.on = on; hook.launched = false;
      // The ratchet speeds up with the pull (8 m/s at the start, 18 m/s at full speed).
      if (hook.reel) hook.reel.src.playbackRate.value = .8 + .35 * clamp((Math.hypot(c.vel.x, c.vel.y, c.vel.z) - 8) / 10, 0, 1);
      return true;
    }
    // The engine plays the wall scrape at the instant the hook starts (state 'hook', hookT 0): the launch takes its place there,
    // without waiting for the next frame of the audio loop. That frame can come late on a slow device (over .25 s, the guard in
    // fire()), so the loop goes by the flag: one hook, one launch sound.
    const wall = Tt.wall;
    if (!off && typeof wall === 'function') Tt.wall = function (...a) { if (c.state === 'hook' && !(c.hookT > 0) && fire()) { hook.launched = true; return; } return wall.apply(this, a); };

    window.skyImpact = { load, play, glass, blast, shock, hookState, stats, hook, LEVEL, VERSION, off,
      ready: name => !off && !!bank[name] && bankCtx === Ut?.ctx, get bankReady() { return !off && Object.keys(LEVEL).every(name => bank[name]); },
      get info() { return Object.fromEntries(Object.entries(bank).map(([k, b]) => [k, +b.duration.toFixed(2)])); } };
  });
})();
