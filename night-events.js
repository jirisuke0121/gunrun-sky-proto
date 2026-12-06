// The night's script (2026-12-05, docs/NIGHT_EVENTS_2026-12-05.md): what comes for the runner, and when, in the two
// minutes before dawn. The run is a night that gets harder bell by bell, so the scripted events are piled up, never
// swapped around: every tier keeps the same story (more of the pack, then the pack closes in, then the last push before
// sunrise) and a higher tier only adds to it.
//
//   arrival  `at` is when the bodies land (on a bell, or between two bells on Hard). The warning comes the tier's own
//            `warn` seconds earlier (2.5 s Easy/Normal, 2.2 s Hard): a banner with the stage name, the alert sound and
//            the direction pins, so an event is something to see coming and get ready for, not a sudden spike.
//   hold     ordinary respawns pause for HOLD seconds before an event, so a body the player has just shot down leaves
//            a slot free for it (the population budget itself, 6 / 8 bodies, is unchanged).
//   dogs     2026-12-06: no longer a stage of their own. Dogs are mixed into the ordinary respawns on Normal and above
//            (challenge-difficulty.js `dogs`, zombie-types.js `dog`: ×1.2 speed, a third of the health). A surge
//            may still carry `dogs: n` (index.html honours it), but the script no longer uses it.
//
// It decides what and when; index.html places the bodies (its surge / squeeze code, with the culling and the escape
// forecast it already had). No rule outside the script changes: speed, health and budget tables stay in
// challenge-difficulty.js. The ranking version is kept (owner's decision, 2026-12-05).
(function (root) {
  'use strict';
  const HOLD = 2.5;
  const PLAN = {
    easy: [
      { at: 60, do: 'surge', n: 1, name: '群れが来る' },
      { at: 90, do: 'surge', n: 1, name: '夜明け前の総攻め' },
    ],
    normal: [
      { at: 30, do: 'surge', n: 1, name: '群れが来る' },
      { at: 60, do: 'squeeze', front: 1, back: 1, name: '回り込み' },
      { at: 90, do: 'squeeze', front: 1, back: 1, name: '夜明け前の総攻め' },
      { at: 96, do: 'surge', n: 1 },   // the same stage: one more after the squeeze has landed
    ],
    hard: [
      { at: 30, do: 'squeeze', front: 1, back: 1, name: '回り込み' },
      { at: 45, do: 'surge', n: 2, name: '群れが来る' },
      { at: 60, do: 'squeeze', front: 1, back: 1, name: '挟み撃ち' },
      { at: 75, do: 'boss', name: '大物' },
      { at: 90, do: 'squeeze', front: 2, back: 2, name: '包囲' },
      { at: 100, do: 'boss', name: '大物' },   // 2026-12-06: one more boss (the 75 s event brings two; boss-zombie.js: three at most a run)
      { at: 108, do: 'surge', n: 2, name: '夜明け前の総攻め' },
    ],
  };
  PLAN.extreme = PLAN.hard;   // the trial tier keeps Hard's night and adds its own zombie kinds
  for (const list of Object.values(PLAN)) for (const e of list) Object.freeze(e);

  // A squeeze is tried a little before its warning so that the warning, not the attempt, starts on time.
  const TRY_EARLY = .3;
  // The script for one tier, in trigger order. `t` is when the game starts on it (the warning), `at` when it lands.
  function events(id, warn = 2.5) {
    const list = PLAN[id];
    if (!list) return null;
    return list.map(e => ({ ...e, t: +(e.at - warn - (e.do === 'squeeze' ? TRY_EARLY : 0)).toFixed(2) }));
  }
  // The banner over the pins while an event is on its way.
  function banner(e) {
    if (!e?.name) return e?.do === 'surge' ? '⚠ 群れが来る' : '⚠ 前と後ろから来る';
    if (e.do === 'squeeze') return `⚠ ${e.name} — 前と後ろから`;
    if (e.do === 'boss') return `⚠ ${e.name}が来る`;
    return `⚠ ${e.name}`;
  }
  // The short line when the bodies arrive (the same toast the surge always had; dogs have their own).
  const arrival = e => (e?.dogs ? '犬が来る' : '群れが来る');
  // Ordinary respawns wait while an event is due shortly, so its bodies find a slot.
  function holding(time, script, next) {
    const e = script?.[next];
    return !!e && e.t - time < HOLD;
  }
  // Late event: the attempt keeps being retried until this time, then falls back (a squeeze to a plain surge).
  const deadline = e => (e.at ?? e.t) + 3;

  const api = { PLAN, HOLD, TRY_EARLY, events, banner, arrival, holding, deadline };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skyNightEvents = api;
})(globalThis);
