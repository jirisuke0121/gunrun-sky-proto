// Page states that the CSS used to read with :has(), kept as classes on <html> (12/04, docs/TEMPLE_PERF_2026-12-04.md).
// A rule such as body:has(#ovPause:not([hidden])) .edge-pin is re-checked by the browser whenever anything inside <body>
// changes; the HUD changes text and attributes every frame, so each frame restyled most of the page (about 1.7 ms a frame
// in Chrome's trace, half of all style work). The same rules now read html.has-pause .edge-pin, and this file sets the
// class only when the state changes. A MutationObserver runs before the page is drawn, so what is shown is the same.
// Loaded as a plain script in <head>: it watches from the first element, so the first frame already has the classes.
(function () {
  const root = document.documentElement, $ = id => document.getElementById(id);
  const shown = (id, inside) => { const el = $(id); return !!el && !el.hidden && (!inside || inside.contains(el)); };
  const states = {
    'has-pause': () => shown('ovPause', document.body),                       // body:has(#ovPause:not([hidden]))
    'has-over': () => shown('ovOver', document.body),                         // body:has(#ovOver:not([hidden]))
    'has-app-pause': () => shown('ovPause', $('app')),                        // #app:has(#ovPause:not([hidden]))
    'has-app-over': () => shown('ovOver', $('app')),                          // #app:has(#ovOver:not([hidden]))
    'has-start': () => { const el = $('ovStart'); return !!el && !el.hidden && !!el.closest('.sky-lobby'); }, // .sky-lobby:has(#ovStart:not([hidden]))
    'has-hud-hidden': () => { const el = $('hud'); return !!el && el.hidden && !!document.body?.contains(el); }, // body:has(#hud[hidden])
    'has-hook-on': () => { const el = $('hookMark'); return !!el && el.classList.contains('on') && !!document.body?.contains(el); }, // body:has(#hookMark.on)
    'has-clarity-notice': () => { const el = $('clarityRail'); return !!el && el.dataset.notice === 'true' && !!document.body?.contains(el); }, // body:has(#clarityRail[data-notice=true])
    'has-alert': () => !!$('alert')?.classList.contains('on'),                // 2027-01-02: the ⚠ banner; hud-declutter.css hides the lines that share its place
    'has-hud-threat': () => shown('threatFeedback', $('hud')),                // #hud:has(#threatFeedback:not([hidden]))
    'has-hud-wallrun': () => shown('wallrunGuide', $('hud')),                 // #hud:has(#wallrunGuide:not([hidden]))
    'has-hud-minimap': () => shown('skyMinimap', $('hud')),                   // #hud:has(#skyMinimap:not([hidden]))
    'has-hud-dash': () => shown('dashStatus', $('hud')),                      // #hud:has(#dashStatus:not([hidden]))  (12/25: the last one left at #hud)
    'has-hud-action': () => { const el = $('actionFeedback'), hud = $('hud'); return !!el && !!hud && hud.contains(el); }, // #hud:has(#actionFeedback)
  };
  const names = Object.keys(states), now = {};
  function sync() {
    for (const name of names) {
      const on = !!document.body && states[name]();
      if (now[name] !== on) { now[name] = on; root.classList.toggle(name, on); }
    }
  }
  new MutationObserver(sync).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-notice', 'id'] });
  sync();
  window.skyHasState = { sync, get now() { return { ...now }; } };
})();
