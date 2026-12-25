// Do not draw the 3D scene at full rate while nobody can see it (2026-11-29).
// The home screen is one opaque picture over the canvas, yet the town behind it (about 600 draw calls) was drawn
// every frame, so a phone never cooled down between runs; frame time on real phones grows the longer the page
// stays open (docs/PERF_HANDOFF_2026-11-21.md, docs/PERF_REVIEW_2026-11-29.md).
//   canvas fully covered by an opaque overlay (home)            -> 4 draws a second
//   covered by a nearly opaque veil (phone result, alpha >= .85) -> 20 draws a second
//   anything else, and always during play                        -> every frame, as before
//   while the page is still loading (2026-12-25, shader-load.js) -> not at all
// Only drawing is skipped: the game step, sounds and timers run as before. ?renderIdle=0 turns this off.
// Benches that step frames by hand (window.__hold) are never throttled.
(() => {
  const off = new URLSearchParams(location.search).get('renderIdle') === '0';
  const OVERLAYS = ['ovStart', 'ovOver', 'ovPause', 'ovBrief'], INTERVAL = [0, 50, 250], RECHECK = 200;
  let level = 0, checkedAt = -1e9, drawnAt = -1e9, skipped = 0, drawn = 0, canvas = null;
  const alphaOf = colour => {
    const m = /^rgba?\(([^)]+)\)/.exec(colour || ''); if (!m) return 0;
    const parts = m[1].split(/[\s,\/]+/).filter(Boolean); return parts.length > 3 ? parseFloat(parts[3]) : 1;
  };
  function measure() {
    canvas ||= document.querySelector('canvas');
    if (!canvas) return 0;
    const view = canvas.getBoundingClientRect(); let best = 0;
    for (const id of OVERLAYS) {
      const el = document.getElementById(id); if (!el || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      if (r.left > view.left + .5 || r.top > view.top + .5 || r.right < view.right - .5 || r.bottom < view.bottom - .5) continue;
      let seen = true;
      for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
        const s = getComputedStyle(node);
        if (s.visibility === 'hidden' || +s.opacity < .999) { seen = false; break; }
      }
      if (!seen) continue;
      const alpha = alphaOf(getComputedStyle(el).backgroundColor);
      best = Math.max(best, alpha >= .999 ? 2 : alpha >= .85 ? 1 : 0);
    }
    return best;
  }
  const recheck = () => { checkedAt = -1e9; };
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'resize']) addEventListener(type, recheck, true);
  window.skyRenderIdle = {
    enabled: !off,
    // Called once per frame by the main loop; true = leave the last picture on the canvas.
    skip(playing) {
      if (!playing && window.skyShaderLoad?.hold) { skipped++; return true; }   // 2026-12-25 shader-load.js: nothing is on screen while the page loads
      if (off || playing || window.__hold) { level = 0; checkedAt = -1e9; drawn++; return false; }
      const now = performance.now();
      if (now - checkedAt >= RECHECK) { checkedAt = now; try { level = measure(); } catch { level = 0; } }
      if (level && now - drawnAt < INTERVAL[level]) { skipped++; return true; }
      drawnAt = now; drawn++; return false;
    },
    snapshot: () => ({ enabled: !off, level, skipped, drawn }),
  };
})();
