// Run music (2026-11-28): a synthesized, beat-driven BGM that follows how fast the player is moving. No audio files.
//
// 2026-11-29: the default is now a recorded orchestral track (assets/music/determined-pursuit.m4a, CC0, "Determined
// Pursuit" by Emma_MA, OpenGameArt): the synthesized one sounded cheap. It loops, is fetched on the first run (not on
// the home screen), and keeps what mattered here: quieter when zombies are close, a muffled breath when a chase is
// shaken off, slightly muffled while standing still. ?bgm=synth brings the synthesized music below back; if the
// track cannot be loaded or decoded, the synthesized music plays instead.
//
// Before this the BGM was a low drone with a heartbeat pulse (enhancements.js + tension-music.js): it carried the
// "being chased" tension but nothing of the speed. This replaces the drone during play (the old one comes back with
// ?bgm=old). The pulse period, the low-life screen edge, the release swell and the run-end stingers stay as they were.
//
//   tempo    156 BPM, 16th-note steps, A minor, one chord per bar: Am F C G. Every other 8 bars the bass jumps octaves
//            and the arpeggio turns around; the last bar of each 8 ends with a clap roll (when running).
//   clock    60 s left: up a semitone (with a crash). 20 s left: 164 BPM. Both at a bar line, never back down in a run.
//   layers   calm   soft four-on-the-floor kick + pad (the pad dips on each kick)
//            run    horizontal speed 2.5 -> 5.5 m/s: clap on 2 and 4, open hats on the off-beats, rolling bass
//            rush   speed 6.3 -> 9 m/s (dash, zipline, hook, long drops): closed 16th hats, the bass filter opens
//            flow   FLOW chain >= 2 (flow-feel.js): a 16th arpeggio with an echo; from 4 links an octave on top
//   release  when tension-music.js sees the chase shake off, the next bar drops everything but the pad, ends with a
//            noise riser, and the bar after comes back in with a crash.
//   chase    the closer the zombies (window.skyTension.value), the quieter the music (down to 65%), so their
//            growls and footsteps, which tell the player where they are, are not covered. The bass stays thin.
//   stingers tension-music.js asks quantize() and lands the run-end stinger on the next 8th note (at most 0.19 s).
//
// Cost: drum hits are rendered once into small AudioBuffers (about 2 s of mono samples in all); the pad is 3
// oscillators; each step starts at most 4 short voices. Scheduling runs every 50 ms with a 0.3 s look-ahead, so a
// frame hitch shorter than that never delays a beat (a longer stall skips the missed steps, counted in stats.skipped). Presentation only: no speed, score, spawn or ranking rule is read back from it.
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('bgm') === 'old') { document.addEventListener('DOMContentLoaded', () => { document.body.dataset.skyRunMusic = 'old'; }); return; }
  window.skyRunMusic = { on: true, pending: true };
  const TRACK_URL = './assets/music/determined-pursuit.m4a?v=20261129';
  let trackMode = params.get('bgm') !== 'synth';
  window.addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game) { window.skyRunMusic = null; return; }
    const { c, z, Ut } = game;
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

    const BPM = 156, BPM_LAST = 164, LOOK = 0.3;
    let STEP = 60 / BPM / 4;
    // Bus level, measured (bench/run-music-browser.cjs): full music about 0.035 RMS before the master volume, close to
    // the old drone + pulse (0.02) and well under a handgun shot; zombie growls stay on top when they are near.
    const LEVEL = .18;
    const ROOTS = [55, 43.65, 65.41, 49];                    // A1 F1 C2 G1
    const PADS = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 261.6, 329.6], [196, 246.9, 293.7]];
    const ARPS = [[440, 523.3, 659.3, 880], [349.2, 440, 523.3, 698.5], [392, 523.3, 659.3, 784], [392, 493.9, 587.3, 784]];
    const ARP_ORDER = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 3, 1, 2];
    const BASS = [0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 2];   // 0 rest (kick), 1 root, 2 fifth, 3 octave
    const BASS_B = [0, 1, 3, 1, 0, 1, 3, 1, 0, 1, 3, 1, 0, 2, 3, 2];
    const ARP_ORDER_B = [3, 2, 1, 0, 1, 2, 1, 0, 3, 1, 2, 0, 1, 0, 2, 1];
    const BASS_MUL = [0, 1, 1.5, 2];

    const notes = { kick: 0, clap: 0, hat: 0, open: 0, bass: 0, arp: 0, arpHi: 0, riser: 0, crash: 0, fill: 0 };
    const stats = { notes, stage: 0, stageAt: {}, bars: 0, breaks: 0, releases: 0, starts: 0, peakRun: 0, peakRush: 0, peakFlow: 0, maxLateMs: 0, skipped: 0 };
    const force = { speed: null, chain: null, threat: null, remaining: null, look: null };   // look: tests only
    let nodes = null, buffers = null, running = false, nextT = 0, step = 0, bar = 0, breakBar = -1, wantBreak = false, barSeen = -1, riserBar = -1, stage = 0, tr = 1;
    let run = 0, rush = 0, flow = 0, chain = 0, threat = 0, lastTick = performance.now();

    // ---------- drum hits, rendered once ----------
    function render(sr) {
      const make = (sec, fill) => { const n = Math.floor(sr * sec), b = Ut.ctx.createBuffer(1, n, sr), d = b.getChannelData(0); fill(d, n); return b; };
      const hp = (d, fc) => { const rc = 1 / (2 * Math.PI * fc), a = rc / (rc + 1 / sr); let y = 0, x0 = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; y = a * (y + x - x0); x0 = x; d[i] = y; } };
      const kick = make(.34, (d, n) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += 2 * Math.PI * (44 + 110 * Math.exp(-t * 30)) / sr; d[i] = Math.sin(ph) * Math.exp(-t * 8.5) + (t < .004 ? (Math.random() * 2 - 1) * .35 * (1 - t / .004) : 0); } });
      const clap = make(.24, (d, n) => { for (let i = 0; i < n; i++) { const t = i / sr, burst = t < .03 ? Math.exp(-((t % .01) * 260)) : 0; d[i] = (Math.random() * 2 - 1) * (burst * .7 + Math.exp(-t * 18) * .6); } hp(d, 900); for (let i = 0; i < n; i++) { const t = i / sr; d[i] += Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30) * .35; } });
      const hat = make(.06, (d, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / sr * 70); hp(d, 7000); hp(d, 7000); });
      const open = make(.3, (d, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / sr * 11); hp(d, 6000); hp(d, 6000); });
      const crash = make(1.6, (d, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / sr * 2.6); hp(d, 4200); });
      return { kick, clap, hat, open, crash };
    }

    // ---------- the graph ----------
    function build(ctx) {
      const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(Ut.master);
      const drums = ctx.createGain(); drums.gain.value = 1; drums.connect(bus);
      const padLevel = ctx.createGain(); padLevel.gain.value = 0;
      const pump = ctx.createGain(); pump.gain.value = 1;
      const padHp = ctx.createBiquadFilter(); padHp.type = 'highpass'; padHp.frequency.value = 230;
      const padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 900; padLp.Q.value = .7;
      const oscs = PADS[0].map((f, i) => { const o = ctx.createOscillator(); o.type = i === 1 ? 'sawtooth' : 'triangle'; o.frequency.value = f; o.detune.value = (i - 1) * 6; o.connect(padHp); o.start(); return o; });
      padHp.connect(padLp); padLp.connect(pump); pump.connect(padLevel); padLevel.connect(bus);
      const bass = ctx.createGain(); bass.gain.value = .55; bass.connect(bus);
      const arp = ctx.createGain(); arp.gain.value = 1; arp.connect(bus);
      const echo = ctx.createDelay(1); echo.delayTime.value = STEP * 3;
      const fb = ctx.createGain(); fb.gain.value = .32;
      const echoLp = ctx.createBiquadFilter(); echoLp.type = 'lowpass'; echoLp.frequency.value = 2600;
      arp.connect(echo); echo.connect(echoLp); echoLp.connect(fb); fb.connect(echo); echoLp.connect(bus);
      return { bus, drums, padLevel, pump, padLp, oscs, bass, arp, echo };
    }

    // ---------- voices ----------
    const hit = (ctx, buf, t, gain, rate = 1) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
      s.connect(g); g.connect(nodes.drums); s.start(t);
    };
    function bassNote(ctx, t, freq, open) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = freq;
      f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(380 + 1300 * open, t); f.frequency.exponentialRampToValueAtTime(160, t + STEP * .9);
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(.32, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + STEP * .95);
      o.connect(f); f.connect(g); g.connect(nodes.bass); o.start(t); o.stop(t + STEP + .02);
    }
    function arpNote(ctx, t, freq, gain) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = freq;
      f.type = 'lowpass'; f.frequency.value = 2400;
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(gain, t + .005); g.gain.exponentialRampToValueAtTime(1e-4, t + .13);
      o.connect(f); f.connect(g); g.connect(nodes.arp); o.start(t); o.stop(t + .15);
    }
    function riser(ctx, t, dur) {
      if (!Ut.noise) return;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = Ut.noise; s.loop = true;
      f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur);
      g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(.5, t + dur); g.gain.linearRampToValueAtTime(1e-4, t + dur + .02);
      s.connect(f); f.connect(g); g.connect(nodes.drums); s.start(t, Math.random()); s.stop(t + dur + .05);
    }

    function playStep(ctx, s, b, t) {
      // Bar events go on the first step played in the bar, so a skipped step (a long stall) cannot lose them.
      if (b !== barSeen) {
        barSeen = b; stats.bars++;
        if (wantBreak && breakBar < b) { breakBar = b; wantBreak = false; stats.breaks++; }
        const left = remaining(), next = left <= 20 ? 2 : left <= 60 ? 1 : 0;
        if (next > stage) {
          stage = next; stats.stage = stage; stats.stageAt[stage] = b;
          tr = Math.pow(2, 1 / 12);
          if (stage === 2) { STEP = 60 / BPM_LAST / 4; nodes.echo.delayTime.setValueAtTime(STEP * 3, t); }
          if (b !== breakBar + 1) { hit(ctx, buffers.crash, t, .36); notes.crash++; }
        }
        PADS[b % 4].forEach((f, i) => nodes.oscs[i].frequency.setTargetAtTime(f * tr, t, .03));
        if (b === breakBar + 1 && breakBar >= 0) { hit(ctx, buffers.crash, t, .42); notes.crash++; }
      }
      const root = ROOTS[b % 4] * tr, alt = Math.floor(b / 8) % 2 === 1;
      const inBreak = b === breakBar;
      if (inBreak) {
        if (s >= 8 && riserBar !== b) { riserBar = b; riser(ctx, t, STEP * (16 - s)); notes.riser++; }
        return;
      }
      if (s % 4 === 0) {
        hit(ctx, buffers.kick, t, .42 + .15 * run); notes.kick++;
        nodes.pump.gain.setValueAtTime(.3, t); nodes.pump.gain.linearRampToValueAtTime(1, t + STEP * 2.6);
      }
      if (run > .3 && (s === 4 || s === 12)) { hit(ctx, buffers.clap, t, .36 * smooth(.3, .7, run)); notes.clap++; }
      else if (run > .3 && b % 8 === 7 && s >= 13) { hit(ctx, buffers.clap, t, (.14 + .06 * (s - 13)) * smooth(.3, .7, run), 1.05); notes.fill++; }
      if (run > .15 && s % 4 === 2) { hit(ctx, buffers.open, t, .16 * smooth(.15, .6, run)); notes.open++; }
      if (rush > .05 && s % 2 === 1) { hit(ctx, buffers.hat, t, (s % 4 === 3 ? .17 : .11) * rush, 1 + (s % 4 === 1 ? .04 : 0)); notes.hat++; }
      else if (run > .5 && s % 4 === 0) { hit(ctx, buffers.hat, t, .08 * run); notes.hat++; }
      const bn = (alt ? BASS_B : BASS)[s];
      if (bn && run > .12) { bassNote(ctx, t, root * BASS_MUL[bn] * 2, rush * (1 - .6 * threat)); notes.bass++; }
      if (flow > .05) {
        const f = ARPS[b % 4][(alt ? ARP_ORDER_B : ARP_ORDER)[s]] * tr;
        arpNote(ctx, t, f, .05 * flow); notes.arp++;
        if (chain >= 4) { arpNote(ctx, t, f * 2, .022 * flow); notes.arpHi++; }
      }
    }

    // ---------- levels ----------
    function remaining() {
      if (force.remaining != null) return force.remaining;
      return (z.mission?.limit || 120) - (z.t || 0);
    }
    function liveNow() {
      return game.modeRef() === 'play' && !z.over && !window.skyGuidedIntro?.blocked
        && !window.skyHookTutorial?.worldPaused && !window.skyContextTutorial?.worldPaused;
    }
    function levels(dt) {
      const flat = force.speed ?? Math.hypot(c.vel.x, c.vel.z);
      const full = force.speed ?? Math.hypot(c.vel.x, c.vel.y, c.vel.z);
      const traverse = ['zip', 'hook', 'wallrun', 'swing'].includes(c.state) || !!window.skySwing?.active || !!window.skyRopeSwing?.active?.();
      const ease = (v, target, up, down) => v + (target - v) * (1 - Math.exp(-dt / (target > v ? up : down)));
      run = ease(run, Math.max(smooth(2.5, 5.5, flat), traverse ? 1 : 0), .25, 1.1);
      rush = ease(rush, Math.max(smooth(6.3, 9, full), traverse ? .8 : 0), .2, .9);
      chain = force.chain ?? (window.skyFlow?.state?.chain || 0);
      flow = ease(flow, chain >= 2 ? 1 : 0, .15, .7);
      threat = force.threat ?? (window.skyTension?.value || 0);
      stats.peakRun = Math.max(stats.peakRun, run); stats.peakRush = Math.max(stats.peakRush, rush); stats.peakFlow = Math.max(stats.peakFlow, flow);
    }

    // ---------- the recorded track ----------
    // Level: the track's own RMS is about 0.18 (-15 dBFS); x0.2 puts it near the synthesized music's 0.035 (measured,
    // bench/run-music-browser.cjs) before the master volume, under a handgun shot.
    const TRACK_LEVEL = .27;   // the opening bars are quieter than the average: .27 measured 0.026 rms while running (synth: 0.03)
    const track = { buffer: null, loading: false, failed: false, node: null, src: null, startAt: 0, offset: 0, breathUntil: 0, dip: 0, dipUntil: 0, plays: 0 };
    function loadTrack(ctx) {
      if (track.loading || track.buffer || track.failed) return;
      if (typeof fetch !== 'function' || !ctx.decodeAudioData) { track.failed = true; trackMode = false; return; }
      track.loading = true;
      fetch(TRACK_URL).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then(data => new Promise((resolve, reject) => { const p = ctx.decodeAudioData(data, resolve, reject); if (p?.then) p.then(resolve, reject); }))
        .then(buffer => { track.buffer = buffer; track.loading = false; })
        .catch(() => { track.failed = true; track.loading = false; trackMode = false; });   // fall back to the synthesized music
    }
    function trackGraph(ctx) {
      const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(Ut.master);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .5; lp.connect(gain);
      return { gain, lp };
    }
    function trackStart(ctx, t) {
      if (!track.node) track.node = trackGraph(ctx);
      const src = ctx.createBufferSource(); src.buffer = track.buffer; src.loop = true; src.connect(track.node.lp);
      const at = Math.max(t, ctx.currentTime) + .02, offset = track.offset % track.buffer.duration;
      src.start(at, offset); track.src = src; track.startAt = at - offset; track.plays++;
      track.node.gain.gain.cancelScheduledValues(t); track.node.gain.gain.setValueAtTime(track.node.gain.gain.value, t);
    }
    function trackStop(ctx, t, fade = .4) {
      if (!track.src) return;
      track.offset = Math.max(0, ctx.currentTime - track.startAt) % track.buffer.duration;   // 鳴り始めは 0.02 秒先に予約する。その前に止めると負になり、次の start が例外で曲が戻らなかった（12/24）
      const g = track.node.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
      try { track.src.stop(t + fade + .02); } catch {}
      track.src = null;
    }
    function trackTick(ctx, live) {
      const t = ctx.currentTime;
      if (!live) { if (running) { running = false; trackStop(ctx, t); } return; }
      if (ctx.state !== 'running') return;
      if (!track.buffer) { loadTrack(ctx); return; }
      if (!running) {
        running = true; stats.starts++;
        // a new run starts the piece from the top; a resumed pause carries on where it stopped
        if ((z.t || 0) < 1) track.offset = 0;
        trackStart(ctx, t);
      }
      const breath = t < track.breathUntil;
      const dip = t < track.dipUntil;   // a blast or the shock item (impact-sfx.js)
      track.node.gain.gain.setTargetAtTime(TRACK_LEVEL * (1 - .35 * threat) * (breath ? .55 : 1) * (dip ? 1 - track.dip : 1), t, dip ? .03 : breath ? .12 : .35);
      // standing still: a little muffled; running: open. A shaken-off chase: a short muffled breath.
      track.node.lp.frequency.setTargetAtTime(breath ? 650 : 2600 + 17400 * Math.max(run, rush), t, breath ? .08 : .5);
    }

    function tick() {
      const now = performance.now(), dt = Math.min(.5, (now - lastTick) / 1000); lastTick = now;
      const ctx = Ut?.ctx;
      if (!ctx || !Ut.master) return;
      const live = liveNow();
      levels(dt);
      if (trackMode) { trackTick(ctx, live); return; }
      if (!nodes) { if (!live) return; try { buffers = render(ctx.sampleRate); nodes = build(ctx); } catch { window.skyRunMusic.on = false; return; } }
      const t = ctx.currentTime;
      if (!live) {
        if (running) { running = false; nodes.bus.gain.cancelScheduledValues(t); nodes.bus.gain.setTargetAtTime(0, t, .05); nodes.padLevel.gain.setTargetAtTime(0, t, .2); }
        return;
      }
      if (ctx.state !== 'running') return;
      if (!running) { running = true; stats.starts++; step = 0; bar = 0; breakBar = -1; wantBreak = false; barSeen = -1; riserBar = -1; stage = 0; tr = 1; STEP = 60 / BPM / 4; nodes.echo.delayTime.setValueAtTime(STEP * 3, t); nextT = t + .06; }
      nodes.bus.gain.setTargetAtTime(LEVEL * (1 - .35 * threat), t, .3);
      nodes.padLevel.gain.setTargetAtTime(.075 * (1 - .4 * run) * (1 - .3 * threat), t, .4);
      nodes.padLp.frequency.setTargetAtTime(700 + 900 * run, t, .4);
      // A long main-thread stall: skip the missed steps (counted) so the bar and chord stay on the clock.
      if (nextT < t - .02) {
        const missed = Math.ceil((t + .02 - nextT) / STEP);
        stats.maxLateMs = Math.max(stats.maxLateMs, Math.round((t - nextT) * 1000)); stats.skipped += missed;
        nextT += missed * STEP; step += missed; bar += Math.floor(step / 16); step %= 16;
      }
      while (nextT < t + (force.look ?? LOOK)) {
        try { playStep(ctx, step, bar, nextT); } catch {}
        nextT += STEP; step++;
        if (step === 16) { step = 0; bar++; }
      }
    }
    setInterval(tick, 50);

    window.skyRunMusic = {
      on: true, stats, force,
      get bpm() { return 60 / STEP / 4; }, get step() { return STEP; },
      // A chase was shaken off (tension-music.js): the next bar is a break, then everything comes back with a crash.
      release() {
        if (!running) return;
        stats.releases++;
        if (trackMode) { if (Ut?.ctx) track.breathUntil = Ut.ctx.currentTime + 1.6; } else wantBreak = true;
      },
      // Steps back for a moment under a loud impact: depth 0-1 (.75 = down to a quarter), hold in seconds. A bigger dip wins.
      duck(depth, hold) {
        if (!trackMode || !running || !track.node || !Ut?.ctx) return false;
        const t = Ut.ctx.currentTime;
        track.dip = t < track.dipUntil ? Math.max(track.dip, depth) : depth; track.dipUntil = Math.max(track.dipUntil, t + hold);
        track.node.gain.gain.setTargetAtTime(track.node.gain.gain.value * (1 - depth), t, .015);
        return true;
      },
      get mode() { return trackMode ? 'track' : 'synth'; },
      get track() { return { loaded: !!track.buffer, failed: track.failed, playing: !!track.src, plays: track.plays, duration: track.buffer?.duration || 0,
        level: track.node ? +track.node.gain.gain.value.toFixed(3) : 0, cutoff: track.node ? Math.round(track.node.lp.frequency.value) : 0,
        position: track.src && Ut?.ctx ? +((Ut.ctx.currentTime - track.startAt) % track.buffer.duration).toFixed(2) : track.offset }; },
      // The next 8th note after time t, for the run-end stinger; t itself when the music is not running.
      quantize(t) {
        if (trackMode) return t;   // the recorded track has no beat grid here: the stinger plays at once
        if (!running && !(nextT > t)) return t;
        const grid = STEP * 2, ref = nextT - step * STEP;   // start of the current bar
        const k = Math.ceil((t - ref) / grid - 1e-6);
        const q = ref + k * grid;
        return q >= t && q - t <= grid + 1e-6 ? q : t;
      },
      get state() { return { running, bar, step, breakBar, stage, bpm: Math.round(60 / STEP / 4), semitones: Math.round(12 * Math.log2(tr)), run: +run.toFixed(2), rush: +rush.toFixed(2), flow: +flow.toFixed(2), chain, threat: +threat.toFixed(2), level: nodes ? +nodes.bus.gain.value.toFixed(3) : 0 }; },
      get nodes() { return nodes; },
      get trackNodes() { return track.node; },
      tick,
    };
    document.body.dataset.skyRunMusic = 'on';
  });
})();
