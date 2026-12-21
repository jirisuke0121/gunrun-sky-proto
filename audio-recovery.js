// Resume the existing graph: replacing the context would strand cached music,
// wind and equipment nodes. Never change the player's volume to recover audio.
export function installAudioRecovery(game, win = window, doc = document) {
  const audio = game.Ut;
  let observed = null, pending = null, retry = null, disposed = false;
  const stats = { attempts: 0, failures: 0, state: 'uninitialized', reason: null, primed: 0, created: null };
  const visible = () => !doc.hidden;
  function observe(ctx) {
    if (ctx === observed) return;
    observed?.removeEventListener?.('statechange', stateChanged);
    observed = ctx;
    ctx.addEventListener?.('statechange', stateChanged);
  }
  function stateChanged() {
    stats.state = observed.state;
    if (visible() && stats.state === 'interrupted') scheduleRetry();
  }
  function resume(reason = 'start', gesture = false) {
    const ctx = audio.ctx;
    if (disposed || !ctx) return;
    observe(ctx);
    stats.state = ctx.state;
    if (!visible() || !['suspended', 'interrupted'].includes(ctx.state)) return;
    // A foreground resume can remain pending until user activation on Safari.
    // A real input must be allowed to retry it synchronously inside its handler.
    if (!gesture && pending?.ctx === ctx && Date.now() - pending.at < 1500) return;
    const attempt = { ctx, at: Date.now() };
    pending = attempt;
    stats.attempts++;
    stats.reason = reason;
    const failed = () => { stats.failures++; };
    const finished = () => {
      if (pending === attempt) pending = null;
      stats.state = audio.ctx?.state || 'uninitialized';
    };
    try { Promise.resolve(ctx.resume()).catch(failed).then(finished); }
    catch { failed(); finished(); }
  }
  function scheduleRetry() {
    if (retry !== null) win.clearTimeout(retry);
    retry = win.setTimeout(() => { retry = null; resume('foreground-retry'); }, 300);
  }
  function foreground(event) {
    if (!visible()) {
      if (retry !== null) win.clearTimeout(retry);
      retry = null;
      return;
    }
    resume(event.type);
    scheduleRetry();
  }
  // 12/15: iOS Safari kept the first run silent when the run was started by the page (?go=1 from the map list: a
  // synthetic click, no user activation). A touch pointerdown is not an activation either, so a context created or
  // resumed there stayed silent until a later button tap. Only an input that carries activation creates the graph,
  // and that same input starts one silent sample, which is what makes WebKit actually open the output.
  const activating = event => {
    const ua = win.navigator?.userActivation;
    if (ua && typeof ua.isActive === 'boolean') return ua.isActive;
    return event.type !== 'pointerdown' || event.pointerType === 'mouse';
  };
  let primed = null;
  function prime(ctx) {
    if (!ctx || primed === ctx || ctx.state === 'closed') return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
      src.connect(ctx.destination); src.start(0);
      primed = ctx; stats.primed = (stats.primed || 0) + 1;
    } catch {}
  }
  function input(event) {
    if (!event.isTrusted || !visible()) return;
    const active = activating(event);
    // A new document cannot inherit the tutorial's audio activation. If a
    // programmatic start left no graph, create it inside this actual gesture.
    if (!audio.ctx && active && ['play', 'pause', 'replay'].includes(game.modeRef?.())) { game.initAudio?.(); stats.created = event.type; }
    resume(event.type, true);
    if (active) prime(audio.ctx);
  }
  // 12/21: a run opened from the map list (?go=1) was still silent on the iPhone after 12/15: WebKit counts a touch as an
  // activation only when it is a lone finger, under 0.75 s and nearly still (WKTouchEventsGestureRecognizer, isPotentialTap).
  // With the left thumb on the stick, no jump tap ever counts, so waiting for "the first tap in play" can last the whole
  // run. The sound is opened before the run instead: home-focus.js asks here whether the page may already make sound
  // (Chrome keeps the permission across pages of the same site; WebKit never does) and, if not, waits for one clean tap.
  let open = false, asking = null;
  function autoplay() {
    return asking ||= (async () => {
      const Ctx = win.AudioContext || win.webkitAudioContext;
      if (!Ctx || /apple/i.test(win.navigator?.vendor || '')) return false;
      let probe;
      try {
        probe = new Ctx();
        for (let i = 0; i < 10 && probe.state !== 'running'; i++) await new Promise(r => win.setTimeout(r, 50));
        open = probe.state === 'running';
      } catch { open = false; }
      try { probe?.close?.()?.catch?.(() => {}); } catch {}
      return open;
    })();
  }
  // Call only from inside a real tap / click handler.
  function unlock(reason) {
    if (!audio.ctx) { game.initAudio?.(); if (audio.ctx) stats.created = reason; }
    resume(reason, true); prime(audio.ctx);
    return !!audio.ctx;
  }
  const needsTap = () => !audio.ctx && !open && (game.U?.volume ?? 1) > 0 && !!(win.AudioContext || win.webkitAudioContext)
    && !!win.matchMedia?.('(any-pointer: coarse)').matches;
  const inputs = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'click', 'keydown'];
  const options = { capture: true, passive: true };
  for (const name of inputs) doc.addEventListener(name, input, options);
  doc.addEventListener('visibilitychange', foreground);
  win.addEventListener('pageshow', foreground);
  win.addEventListener('focus', foreground);
  resume('install');
  return { resume, stats, autoplay, unlock, needsTap, get open() { return open; }, dispose() {
    disposed = true;
    if (retry !== null) win.clearTimeout(retry);
    observed?.removeEventListener?.('statechange', stateChanged);
    for (const name of inputs) doc.removeEventListener(name, input, options);
    doc.removeEventListener('visibilitychange', foreground);
    win.removeEventListener('pageshow', foreground);
    win.removeEventListener('focus', foreground);
  } };
}

if (typeof window !== 'undefined' && window.__skyInternals) {
  const game = window.__skyInternals, api = window.skyAudioRecovery = installAudioRecovery(game);
  // Run records (diagnostics.perf.audio, 12/21): seconds of the run without a context, with one that is not running, and
  // with one that says "running" while its clock stands still - so a report of "no sound" can be told apart from the log.
  const run = { t: 0, clock: -1, none: 0, stopped: 0, stuck: 0, ok: 0 };
  setInterval(() => {
    const z = game.z, ctx = game.Ut.ctx;
    if (!z || game.modeRef?.() !== 'play' || z.over || document.hidden) { run.clock = -1; return; }
    if (z.t < run.t) Object.assign(run, { clock: -1, none: 0, stopped: 0, stuck: 0, ok: 0 });
    run.t = z.t;
    if (!ctx) run.none++;
    else if (ctx.state !== 'running') run.stopped++;
    else { if (run.clock >= 0) run[ctx.currentTime > run.clock ? 'ok' : 'stuck']++; run.clock = ctx.currentTime; return; }
    run.clock = -1;
  }, 1000);
  let tries = 0;
  const attach = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.audioAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf);
      perf.snapshot = () => { const v = original(), track = window.skyRunMusic?.track; return v && typeof v === 'object' ? { ...v, audio: {
        state: game.Ut.ctx?.state || 'none', created: api.stats.created, open: api.open, none: run.none, stopped: run.stopped, stuck: run.stuck, ok: run.ok,
        volume: game.U.volume, music: track ? { loaded: track.loaded, failed: track.failed, plays: track.plays } : null } } : v; };
      perf.audioAttached = true;
    }
    if (perf?.audioAttached || ++tries > 120) clearInterval(attach);
  }, 500);
}
