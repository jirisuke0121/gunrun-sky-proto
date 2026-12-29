// Direction pins at the screen edge (2026-11-14, from a first-time PC playtest):
//  - pursuers that are off screen get a pinpoint arrow (nearest three) instead of relying on the soft red edge alone;
//    (2026-12-10: the arrow's SIZE follows the distance continuously - small and faint at 30 m+, up to 1.8x at 8 m - and it is
//    red + pulsing only within about 8 m. Pursuers in nearly the same direction share one arrow, the nearest one.);
//  - once the gun is completely empty, a crossed-out gun + "EMPTY" and one click sound (not a repeating click).
//    (The always-on AMMO supply-crate pin was removed 2026-11-22: it was cut off at the screen edge and read as noise.)
//  - 2026-12-06: a crate pin again, but ONLY while the gun is dry, pointing at the nearest landed supply crate, gone the moment
//    the gun has rounds again. Who gets it: the player's very first dry spell ever (any difficulty, remembered in
//    localStorage, so a first run straight into Normal is not left guessing), then Easy every time. Normal keeps only the
//    crates' own light pillars (weapon-drops.js); Hard and above get nothing new. Off screen: an arrow at the edge;
//    on screen: a small mark over the crate. White, not yellow/orange (marker colours) and not red (pursuers).
// It reads state only: scores, pursuit, input and ammunition are untouched.
const game = window.__skyInternals, hud = document.getElementById('hud');
if (game && hud) {
  const { c, Et, U, Tt, Se, Jt } = game;
  const ARROW = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 28 27 16 21 4 27z"/></svg>';
  const make = (cls, html) => { const el = document.createElement('div'); el.className = 'edge-pin ' + cls; el.hidden = true; if (html) el.innerHTML = html; hud.append(el); return el; };
  const pursuerPins = [make('pursuer', ARROW), make('pursuer', ARROW), make('pursuer', ARROW)];
  const CRATE = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 11h22v15H5zM5 11l4-5h14l4 5M5 17h22M16 11v15"/></svg>';
  const ammoPin = make('crate', '<svg class="dir" viewBox="0 0 62 62" aria-hidden="true"><path d="M31 1 39 12H23z"/></svg><span class="badge">' + CRATE + '</span>');
  const FIRST_KEY = 'gunrun-sky-ammo-pin-first-v1';
  const firstDone = () => { try { return localStorage.getItem(FIRST_KEY) === '1'; } catch { return true; } };
  const markFirstDone = () => { try { localStorage.setItem(FIRST_KEY, '1'); } catch {} };
  // Which pin this dry spell gets: 'first' (the first dry spell ever), 'easy', or null.
  const pinModeFor = () => !firstDone() ? 'first' : window.skyChallenge?.id === 'easy' ? 'easy' : null;
  let pinMode = null, pinShown = false;
  function endSpell() {
    if (pinMode === 'first' && pinShown) markFirstDone();
    pinMode = null; pinShown = false;
    if (!ammoPin.hidden) ammoPin.hidden = true;
  }
  function nearestCrate() {
    const list = window.skyWeaponDrops?.crates?.() || [];
    let best = null, bestD = Infinity;
    for (const p of list) { const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z) + Math.abs(p.y - c.pos.y) * 1.5; if (d < bestD) { bestD = d; best = p; } }
    return best;
  }
  const note = document.createElement('div'); note.id = 'ammoEmptyNote'; note.hidden = true;
  note.innerHTML = '<svg viewBox="0 0 32 24" aria-hidden="true"><path class="g" d="M3 7h19l3 3v4h-8l-1 6h-5l1-6H6z"/><path class="x" d="M6 2l20 20M26 2 6 22"/></svg><b>EMPTY</b>'; hud.append(note);
  // The game clicks on every auto-fire attempt while the gun is dry (every 0.3 s). Keep one click per empty spell, plus one per real trigger press.
  const rawEmpty = Tt.empty;
  let spell = false, lastPress = -1e9;
  const pressed = () => { lastPress = performance.now(); };
  addEventListener('mousedown', e => { if (e.button === 0) pressed(); }, true);
  addEventListener('pointerdown', e => { if (e.target?.closest?.('#tFire')) pressed(); }, true);
  Tt.empty = function (...args) {
    const manual = performance.now() - lastPress < 350;
    if (!manual && spell) return;
    spell = true; return rawEmpty?.apply(this, args);
  };
  const ammoBox = document.getElementById('ammoBox');
  const html = document.documentElement;
  let wasDry = false, noteAt = -1e9;
  const RANGE = 35;
  // Pursuer arrow: size/opacity by distance (2026-12-10; before that: three fixed sizes, always red).
  const FAR = 30, NEAR_ON = 8, NEAR_OFF = 9.5, S_MIN = .75, S_MAX = 1.8, O_MIN = .6, MERGE_DEG = 16;
  const step = (v, k) => +(Math.round(v / k) * k).toFixed(2);       // coarse steps: the style is rewritten only when a step is crossed
  const angGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const alive = e => e && !e.dead && !e.remove && !e.rise && !(e.spawnT > 0);
  const Vec = game.Geom.Vector3, proj = new Vec(), dir = new Vec();
  // Screen position of a world point: on screen -> its own pixel; off screen -> the screen edge in that direction.
  // The HUD size is read once per frame, before any pin is moved. Reading it inside place() (after the previous pin's
  // style was written) made the browser lay the page out again for every pursuer: about 2.3 ms per frame with 8 of them.
  // The size itself is cached and refreshed only when the HUD is resized (and once a second as a fallback), so the
  // frame does not force a layout at all.
  let w = 0, h = 0, sizeAt = -1e9, sizeDirty = true;
  try { new ResizeObserver(() => { sizeDirty = true; }).observe(hud); } catch {}
  addEventListener('resize', () => { sizeDirty = true; });
  const put = (el, key, value, write) => { if (el[key] !== value) { el[key] = value; write(value); } };
  // Where the pin of a world point goes: { px, py, angle (deg), onScreen }. Computed for every candidate; written only for the pins that are shown.
  const at = { px: 0, py: 0, angle: 0, onScreen: false };
  function locate(x, y, z, margin, bottomMargin = margin, topMargin = margin) {
    const f = Se.getWorldDirection(dir), fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl;
    const from = Se.near > .3 ? c.pos : Se.position, dx = x - from.x, dz = z - from.z;   // 12/29 カメラが壁の向こうに居る間（camera-room.js）は人から見た向き：人のすぐ後ろの追手は、カメラからは「前」に居る
    const lx = dx * -fz + dz * fx, lz = dx * fx + dz * fz;      // right / ahead in the camera's horizontal frame
    proj.set(x, y, z).project(Se);
    const onScreen = proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < .94 && Math.abs(proj.y) < .9;   // −1 より手前＝描いていない所に居る（同じ場面）
    let px, py, angle;
    if (onScreen) { px = (proj.x * .5 + .5) * w; py = (-proj.y * .5 + .5) * h; angle = 0; }
    else {
      let vx = lx, vy = -lz; const len = Math.hypot(vx, vy);
      if (len < 1e-4) { vx = 0; vy = 1; } else { vx /= len; vy /= len; }
      const hx = w / 2 - margin, hy = (vy > 0 ? h / 2 - bottomMargin : h / 2 - topMargin), t = Math.min(vx ? hx / Math.abs(vx) : Infinity, vy ? hy / Math.abs(vy) : Infinity);
      px = w / 2 + vx * t; py = h / 2 + vy * t; angle = Math.atan2(vy, vx) * 180 / Math.PI + 90;
    }
    at.px = px; at.py = py; at.angle = angle; at.onScreen = onScreen; return at;
  }
  const spot = () => `translate(${at.px.toFixed(1)}px,${at.py.toFixed(1)}px) translate(-50%,-50%)`;
  function playing() { return game.modeRef() === 'play' && !game.z.over && !window.skyPracticeMode && !game.z.mission; }
  // Total rounds left, or Infinity with unlimited reserve.
  const finite = () => U.reserveAmmo < 99;
  function frame(now) {
    const on = playing();
    if (!on) {
      for (const el of pursuerPins) el.hidden = true;
      note.hidden = true; ammoBox?.classList.remove('ammo-empty'); html.classList.remove('ammo-ran-dry'); wasDry = false; endSpell();
      requestAnimationFrame(frame); return;
    }
    // ---- pursuers: nearest three that are off screen ----
    if (sizeDirty || now - sizeAt > 1000 || !w) { w = hud.clientWidth; h = hud.clientHeight; sizeAt = now; sizeDirty = false; }
    const near = [];
    for (const e of Jt) {
      if (!alive(e)) continue;
      const d = Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z);
      if (d < RANGE && Math.abs(e.pos.y - c.pos.y) < 12) near.push({ e, d });
    }
    near.sort((a, b) => a.d - b.d);
    let used = 0;
    for (const { e, d } of near) {
      if (used >= pursuerPins.length) break;
      if (locate(e.pos.x, e.pos.y + (e.dog ? .5 : 1.1), e.pos.z, 46, 130, 84).onScreen) continue;   // on screen: the zombie itself is the marker
      let same = false;                                        // nearly the same direction as a nearer pin: that pin already says it
      for (let i = 0; i < used; i++) if (angGap(at.angle, pursuerPins[i]._ang) < MERGE_DEG) { same = true; break; }
      if (same) continue;
      const el = pursuerPins[used], t = Math.min(1, Math.max(0, (FAR - d) / (FAR - NEAR_ON)));
      el._ang = at.angle; el._pinS = step(S_MIN + (S_MAX - S_MIN) * t, .05);
      // place, turn and size in one transform on the pin's own layer (12/25): the finished arrow is moved, not drawn again (edge-pins.css)
      put(el, '_pinAt', `${spot()} rotate(${at.angle.toFixed(1)}deg) scale(${(el._pinS / S_MAX).toFixed(3)})`, v => { el.style.transform = v; });
      put(el, '_pinO', step(O_MIN + (1 - O_MIN) * t, .05), v => { el.style.opacity = v; });
      const close = el._close ? d < NEAR_OFF : d < NEAR_ON;     // a little hysteresis so it does not flicker around 8 m
      if (el._close !== close) { el._close = close; el.dataset.near = close ? '1' : '0'; }
      if (el.hidden) el.hidden = false;
      used++;
    }
    for (let i = used; i < pursuerPins.length; i++) if (!pursuerPins[i].hidden) pursuerPins[i].hidden = true;
    // ---- empty ----
    const left = Et.ammo + Math.max(0, Et.reserve || 0);
    // 12/25: a spent gun is dropped (weapon-drops.js ranDry) -- the mark, the 0 and the crate pin stay until the next gun.
    const bare = !!window.skyWeaponDrops?.ranDry?.();
    const dry = (U.gunOn || bare) && finite() && Et.ammo <= 0 && (Et.reserve || 0) <= 0 && Et.reloadT <= 0;
    if (html.classList.contains('ammo-ran-dry') !== bare) html.classList.toggle('ammo-ran-dry', bare);
    // ---- empty: click + note, only while an enemy is close enough that auto-fire would have fired ----
    if (note.hidden === dry) note.hidden = !dry;
    if (dry && ammoBox && (!wasDry || now - noteAt > 500)) { noteAt = now;                                                  // sits right above the ammo counter, not in the middle of the view   (measured twice a second, not every frame)
      const a = ammoBox.getBoundingClientRect(), h = hud.getBoundingClientRect(), scale = window.skyViewport?.snapshot().scale || 1;
      note.style.left = ((a.left + a.width / 2 - h.left) / scale).toFixed(0) + 'px';
      note.style.top = ((a.top - h.top) / scale - 6).toFixed(0) + 'px';
      note.style.transform = 'translate(-50%,-100%)';
    }
    if (dry !== wasDry) ammoBox?.classList.toggle('ammo-empty', dry);
    // ---- empty: the crate pin (see the header for who gets it) ----
    if (dry && !wasDry) { pinMode = pinModeFor(); pinShown = false; }
    if (!dry && wasDry) endSpell();
    if (dry && pinMode) {
      const crate = nearestCrate();
      if (crate) {
        const flag = locate(crate.x, crate.y + 1.7, crate.z, 56, 140, 92).onScreen ? '1' : '0';
        put(ammoPin, '_pinAt', spot(), v => { ammoPin.style.transform = v; });
        put(ammoPin, '_pinTurn', at.angle.toFixed(0) + 'deg', v => ammoPin.style.setProperty('--turn', v));   // only the arrow around the badge turns
        if (ammoPin.dataset.on !== flag) ammoPin.dataset.on = flag;
        if (ammoPin.hidden) ammoPin.hidden = false;
        pinShown = true;
      } else if (!ammoPin.hidden) ammoPin.hidden = true;     // no crate down yet: the next drop (every 10 s) brings one
    }
    if (dry && !wasDry) { try { Tt.empty(); } catch {} }                   // the one click, the moment it runs dry
    if (!dry && left > 0) spell = false;                                   // new rounds: the next dry spell may click again
    wasDry = dry;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.skyEdgePins = { pursuerPins, note, ammoPin, get pinMode() { return pinMode; }, firstKey: FIRST_KEY };
}
