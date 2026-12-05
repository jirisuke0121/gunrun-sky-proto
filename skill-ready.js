// Skill readiness at a glance (12/06). The dock used to tell "usable" from "not yet" only by a slightly paler colour,
// which is hard to read from the corner of the eye while running. This module gives every skill button one shared
// rule, read only from what the skill modules already publish (hidden / disabled / aria-disabled / .active):
//   ready      -> data-ready="true"  : full colour + a soft breathing halo (player-skills.css)
//   not ready  -> data-ready="false" : grey, and the seconds left as a big number when there is a wait (data-wait)
//   active     -> data-ready="active": the decoy while it runs (its own pink look, remaining seconds as the number)
// When a skill becomes ready again during a run, the button pops once and a short chime plays.
// Pressing a skill that is not ready shakes the button. Nothing here changes rules, cooldowns or scores.
const IDS = ['tFlash', 'tDecoy', 'tRescue', 'tJumpGun'];
const KEYS = { Digit1: 'tFlash', Digit2: 'tDecoy', Digit3: 'tRescue', Digit4: 'tJumpGun' };
// A wait shorter than this (the flashbang's 0.8 s throw gap) is not worth a pop and chime.
const POP_AFTER = 1.5;

export function skillState(button) {
  if (!button || button.hidden) return 'hidden';
  if (button.classList.contains('active')) return 'active';
  return button.disabled || button.getAttribute('aria-disabled') === 'true' ? 'false' : 'true';
}

export function waitSeconds(id, state) {
  if (id !== 'tDecoy') return '';
  const decoy = window.skyDecoy;
  if (!decoy) return '';
  const seconds = state === 'active' ? decoy.remaining : state === 'false' ? decoy.cooldown : 0;
  return seconds >= 0.05 ? String(Math.ceil(seconds)) : '';
}

function chime(game) {
  const ctx = game?.Ut?.ctx, master = game?.Ut?.master;
  if (!ctx || !master || ctx.state !== 'running') return false;
  const now = ctx.currentTime;
  for (const [delay, freq] of [[0, 988], [0.07, 1480]]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.11, now + delay + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.16);
    osc.connect(gain); gain.connect(master);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(now + delay); osc.stop(now + delay + 0.18);
  }
  return true;
}

export function installSkillReady(game) {
  const $ = id => document.getElementById(id);
  const playing = () => game?.modeRef?.() === 'play' && !game?.z?.over;
  const seen = {};
  let lastClock = 0;

  function replay(button, cls) {
    button.classList.remove(cls);
    void button.offsetWidth; // restart the animation
    button.classList.add(cls);
  }
  for (const cls of ['skill-pop', 'skill-deny']) {
    document.addEventListener('animationend', e => { if (e.target?.classList?.contains(cls) && e.animationName === cls) e.target.classList.remove(cls); }, true);
  }
  function deny(button) {
    if (!button || !playing() || skillState(button) !== 'false') return;
    replay(button, 'skill-deny');
  }

  function sync() {
    const clock = game?.z?.t ?? 0, on = playing();
    // A new run (clock went back) or a menu: forget the old states so the reset does not count as "became ready".
    const fresh = !on || clock < lastClock - 0.5;
    lastClock = clock;
    let chimes = 0;
    for (const id of IDS) {
      const button = $(id);
      if (!button) continue;
      const state = skillState(button), wait = waitSeconds(id, state);
      if (button.dataset.ready !== state) button.dataset.ready = state;
      if (wait) { if (button.dataset.wait !== wait) button.dataset.wait = wait; }
      else if (button.hasAttribute('data-wait')) button.removeAttribute('data-wait');
      const prev = seen[id];
      if (fresh || !prev) { seen[id] = { state, since: clock }; continue; }
      if (prev.state === state) continue;
      if (state === 'true' && prev.state === 'false' && clock - prev.since >= POP_AFTER && clock > 1.5) {
        replay(button, 'skill-pop');
        if (id !== 'tJumpGun') chimes++;
      }
      seen[id] = { state, since: clock };
    }
    if (chimes) chime(game);
  }

  // Taps on a button that is not ready: shake it (the skill's own explanation still shows as before).
  const dock = $('skillDock');
  dock?.addEventListener('pointerdown', e => deny(e.target?.closest?.('button')), true);
  window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.code]) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
    deny($(KEYS[e.code]));
  }, true);

  // Five checks a second: the states change at most once a second (the decoy count-down), and each write
  // happens only when the value differs, so this stays off the per-frame path.
  sync();
  const timer = setInterval(sync, 200);
  window.skySkillReady = { sync, stop() { clearInterval(timer); } };
  return window.skySkillReady;
}
