// Shared time/combat arithmetic. Pursuit detection only triggers presentation.
(function (root) {
  const config = Object.freeze({ radius: 18, routeLimit: 26, heightLimit: 3,
    perSecond: 15, interval: 30, perDamage: 2, perKill: 30, parkour: 1.3,
    sample: .15, escapeCharge: 3, escapeQuiet: 2, escapeTravel: 12, logCap: 40 });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function evaluate(seconds, kills, difficulty, earned = {}) {
    const elapsed = clamp(Number(seconds) || 0, 0, 120);
    const factor = 1 + clamp(difficulty | 0, 0, 2) * .1;
    const damageUnits = Math.max(0, Number(earned.damageUnits) || 0);
    const survival = Math.floor(elapsed * config.perSecond * factor + 1e-7);
    const damage = Math.floor(damageUnits * config.perDamage * factor + 1e-7);
    const kill = Math.floor(Math.max(0, kills | 0) * config.perKill * factor + 1e-7);
    // Survival points are paid out every `interval` seconds (interval x perSecond x factor
    // each) as a presentation milestone. The authoritative `survival` stays the continuous
    // value above so totals, records and the server check are unchanged; the part of the
    // current interval not yet paid out is `remainder` and is settled when the run ends.
    const ticks = Math.floor(elapsed / config.interval + 1e-9);
    const tickPoints = Math.floor(config.interval * config.perSecond * factor + 1e-7);
    const ticked = Math.min(survival, ticks * tickPoints);
    // Parkour clear: finished the full run without firing the gun (the jump gun is a movement tool and
    // not counted by the caller). `gunShots` must be an explicit number; when it is unknown (undefined)
    // no bonus is given. The bonus multiplies the whole subtotal.
    // 12/25 素手の一撃（docs/STRIKE_2026-12-25.md 11 章）：`bare` の記録は「撃たなければ」1.3 倍（蹴り・ナイフで倒すのはよい）。
    // `bare` の無い記録（前の版のページ）は、今までどおり「撃たず・倒さず」。Worker は記録の score を earned に渡すので、両方を検算できる。
    const gunShots = Number.isFinite(earned.gunShots) ? Math.max(0, Math.floor(earned.gunShots)) : null;
    const bare = earned.bare === true;
    const parkour = elapsed >= 120 && (bare || (kills | 0) <= 0) && gunShots === 0;
    const subtotal = survival + damage + kill;
    const parkourBonus = parkour ? Math.floor(subtotal * (config.parkour - 1) + 1e-7) : 0;
    return { elapsed, kills: Math.max(0, kills | 0), difficulty: factor, damageUnits,
      survival, damage, kill, gunShots, parkour, parkourBonus, total: subtotal + parkourBonus,
      interval: config.interval, ticks, tickPoints, ticked, remainder: survival - ticked,
      live: ticked + damage + kill + parkourBonus,
      scoring: 'time-survival-v4', bonus: 0, fellExtra: 0, shake: 0, ...(bare ? { bare: true } : {}) };
  }
  function createTracker(game, runtime, onEscape = () => {}) {
    let damageUnits = 0, count = 0, last = 0, accumulator = 0;
    let charge = 0, quiet = 0, cooldown = 0, cohort = new Set();
    // Shake-offs are counted for the HUD and the result only (no points: `shake` stays 0).
    // The combo is the run of shake-offs made without losing a life in between.
    let escapes = 0, streak = 0, bestStreak = 0, life = NaN;
    // One pursuit episode runs from the first close pursuer until the cohort has been gone for `escapeQuiet`.
    // It only counts as a shake-off if the player really travelled `escapeTravel` m from where it began
    // (shuttling up and down a ledge does not) and did not use Rescue meanwhile (the button flies the player
    // to a high place by itself). Rescue does not break the combo either.
    let episode = null, charges = NaN;
    const shakeLog = [];
    const r2 = v => Math.round(v * 100) / 100;
    const alive = e => !e.dead && !e.remove;
    function nearby(e) {
      if (!alive(e)) return 0;
      const p = game.c.pos, dx = p.x - e.pos.x, dy = p.y - e.pos.y, dz = p.z - e.pos.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance > config.radius || Math.abs(dy) > config.heightLimit) return 0;
      const route = e.node >= 0 ? runtime.FIELD[e.node] : Infinity;
      // Reuse the native field and sight only to detect actual separation.
      if (!Number.isFinite(route) || route > config.routeLimit || route > distance * 2 + 4) return 0;
      if (distance > .1 && game.raycast(e.pos.x, e.pos.y + 1.1, e.pos.z,
          dx / distance, dy / distance, dz / distance, Math.max(0, distance - .15))) return 0;
      return 1;
    }
    function nearbyChasers() {
      count = 0;
      for (const e of game.Jt) {
        if (!alive(e) || e.rise || e.fall || e.spawnT > 0 || e.stun > .15 ||
            game.searchNav?.decoyTarget?.(e) || root.skyFlashbang?.blinded?.(e)) continue;
        if (!nearby(e)) continue;
        count++; cohort.add(e);
      }
      return count;
    }
    function step(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      accumulator += Math.min(dt, .25);
      if (accumulator + 1e-8 < config.sample) return;
      const span = accumulator; accumulator = 0;
      const lifeNow = Number(game.c.life);
      if (Number.isFinite(lifeNow)) { if (lifeNow < life) streak = 0; life = lifeNow; }
      const nearbyCount = nearbyChasers(); cooldown = Math.max(0, cooldown - span);
      const p = game.c.pos;
      if (nearbyCount > 0 && !episode) episode = { x: p.x, y: p.y, z: p.z, t: game.z.t, travel: 0, rescued: false };
      const chargesNow = Number(root.skyRescue?.charges);
      if (episode && Number.isFinite(chargesNow) && chargesNow < charges) episode.rescued = true;
      charges = chargesNow;
      if (episode) episode.travel = Math.max(episode.travel, Math.hypot(p.x - episode.x, p.y - episode.y, p.z - episode.z));
      const vulnerable = !['swing', 'ledge'].includes(game.c.state) &&
        !(game.c.invuln > game.ceRef());
      if (nearbyCount > 0) {
        if (vulnerable) charge += span;
        quiet = 0;
      } else {
        // A temporarily stunned/distracted pursuer still beside the player is
        // not an escape. It must actually leave the nearby reachable area.
        quiet = [...cohort].some(e => nearby(e) > 0) ? 0 : quiet + span;
        if (quiet >= config.escapeQuiet) {
          // Killing every close pursuer is a kill, not a second escape award.
          if (charge >= config.escapeCharge && cooldown <= 0 && [...cohort].some(alive) &&
              episode && !episode.rescued && episode.travel >= config.escapeTravel) {
            escapes++; streak++; bestStreak = Math.max(bestStreak, streak);
            // Where and when it was awarded, for checking against what the player felt in the replay.
            const entry = { n: escapes, combo: streak, t: r2(game.z.t), x: r2(p.x), y: r2(p.y), z: r2(p.z),
              from: [r2(episode.x), r2(episode.y), r2(episode.z)], since: r2(episode.t), travel: r2(episode.travel) };
            if (shakeLog.length < config.logCap) shakeLog.push(entry);
            onEscape({ escapes, streak, bestStreak }, entry); cooldown = 8;
          }
          charge = 0; cohort.clear(); episode = null;
        }
      }
      last = game.z.t;
    }
    return { step,
      damaged(amount) { if (Number.isFinite(amount) && amount > 0) damageUnits += amount; },
      snapshot() { return { damageUnits, count, last }; },
      escapes() { return { escapes, streak, bestStreak }; },
      log() { return shakeLog.map(e => ({ ...e, from: e.from.slice() })); },
    };
  }
  // 起こり得る上限（2026-12-13）。Worker は点の辻褄しか見ていなかったので、damageUnits を桁違いにした記録が順位に入れた。
  // ダメージはエンジンが「その追手の残りの体力まで」しか数えない（index.html の hurt）。なので
  //   倒した数 ≤ 出てこられた数（開始の上限＋出来事の余裕＋補充の間隔の 2 倍の速さで出続けた数）
  //   ダメージ ≤ 1 体の体力 ×（倒した数＋そのとき居られる数＋余裕）＋ 大物 3 体ぶん（体力 5 倍）
  // どちらもわざと甘くしてある（ふつうのランを落とさない）。数字は challenge-difficulty.js の難易度表と同じ。
  const LIMIT = Object.freeze({
    easy: { health: 4, cap: 5, interval: 2.2, type: 1 }, normal: { health: 8, cap: 6, interval: 1.6, type: 1 },
    hard: { health: 12, cap: 8, interval: .6, type: 1 }, extreme: { health: 12, cap: 8, interval: .6, type: 2 },
  });
  function limits(difficultyId, seconds) {
    const p = LIMIT[difficultyId]; if (!p) return null;
    const elapsed = clamp(Number(seconds) || 0, 0, 120), body = p.health * p.type;
    const kills = p.cap + 30 + Math.ceil(2 * elapsed / p.interval);
    return { kills, damage: n => body * (Math.min(n, kills) + p.cap + 32) + 3 * 5 * p.health };
  }
  function plausible(difficultyId, seconds, kills, damageUnits) {
    const l = limits(difficultyId, seconds); if (!l) return false;
    return Number.isInteger(kills) && kills >= 0 && kills <= l.kills && Number.isFinite(damageUnits) && damageUnits >= 0 && damageUnits <= l.damage(kills) + 1e-6;
  }
  const api = { config, evaluate, createTracker, limits, plausible };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.skySurvivalScore = api;
})(globalThis);
