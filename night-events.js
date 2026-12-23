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
  // 12/23 段差の試作「ミドル」（step-trial.js、?step=mid のときだけ使われる）
  PLAN.mid = [{ at: 45, do: 'surge', n: 1, name: '群れが来る' }, { at: 90, do: 'squeeze', front: 1, back: 1, name: '夜明け前の総攻め' }];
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
  // `back`: the squeeze can only come from behind this time (no fair front point: the escape check failed), so the banner says
  // so and the front pin goes (2026-12-13). Before, the banner kept saying 「前と後ろから」 while everything came from behind.
  function banner(e, back) {
    if (!e?.name) return e?.do === 'surge' ? '⚠ 群れが来る' : back ? '⚠ 後ろから来る' : '⚠ 前と後ろから来る';
    if (e.do === 'squeeze') return back ? `⚠ ${e.name} — 後ろから` : `⚠ ${e.name} — 前と後ろから`;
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

  // 2026-12-13: make a squeeze come the way its banner says, 「前と後ろから」 (本人「告知通りちゃんと機能してるのかチェックして改善」).
  // Measured on Hard (bench/night-events-browser.cjs, 3 real trails): of 8 squeezes only 1 landed with one body ahead and one
  // behind the runner. The rest: 4 came only from behind (the front point had ended up within 8 m, or the escape check failed),
  // 3 came from the side or both from behind, because (a) the planner also tried left/right pairs and (b) the points were fixed
  // 2.5 s before landing while the runner kept turning. Now:
  //   axes   only the runner's heading, turned by ±25° and then ±45°, is tried (no side pairs);
  //   asSaid a pair is used only if the front point is within 60° of the heading and the back point more than 120° away;
  //   bands  a farther ring (26–32 m) is tried too, so the escape check finds a fair pair more often;
  //   the page plans again every 0.5 s during the warning (the pins follow) and once more at landing, but only when the
//   planned pair no longer reads as front-and-back from where the runner is now (`still`) or no longer passes the escape check.
  // `?squeezeAim=0` restores the old planner. Nothing else changes: the bodies, the escape check and the budget are the same.
  const aimOn = !(typeof location === 'object' && /[?&]squeezeAim=0(&|$)/.test(location.search || ''));
  const TURN = .44, TURN2 = .79;   // ±25°, then ±45°
  function axes(o, l) {
    if (!aimOn) return null;
    const c = Math.cos(TURN), s = Math.sin(TURN);
    const c2 = Math.cos(TURN2), s2 = Math.sin(TURN2);
    return [[o, l], [o * c - l * s, o * s + l * c], [o * c + l * s, -o * s + l * c], [o * c2 - l * s2, o * s2 + l * c2], [o * c2 + l * s2, -o * s2 + l * c2]];
  }
  const bands = () => aimOn ? [[12, 20], [20, 26], [26, 32]] : null;
  function asSaid(from, front, back, o, l) {
    if (!aimOn) return true;
    const cos = q => { const dx = q.x - from.x, dz = q.z - from.z, d = Math.hypot(dx, dz) || 1; return (dx * o + dz * l) / d; };
    return cos(front) >= .5 && cos(back) <= -.5;
  }
  const REPLAN = .5;
  // Hard and above pick the tightest fair pair from a pool; with the wider search the pool is cut at 4 (nearest, most
  // straight-ahead first), so one planning step costs about what it did before.
  const POOL = 4;
  // The planned pair still reads as 「前と後ろから」 from where the runner is now (and the front is not on top of them):
  // then (if the escape check still passes) nothing is planned again: a full planning step costs more than one escape check.
  function still(c, w) {
    if (!w?.f || !w?.b) return false;
    const v = c.vel, sp = Math.hypot(v.x, v.z), o = sp > 1 ? v.x / sp : -Math.sin(c.yaw), l = sp > 1 ? v.z / sp : -Math.cos(c.yaw);
    return Math.hypot(w.f.x - c.pos.x, w.f.z - c.pos.z) >= 8 && asSaid(c.pos, w.f, w.b, o, l);
  }

  const api = { PLAN, HOLD, TRY_EARLY, events, banner, arrival, holding, deadline, axes, bands, asSaid, still, REPLAN, POOL, get aim() { return aimOn; } };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skyNightEvents = api;
})(globalThis);
