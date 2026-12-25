// Which moves has this player ever used in a finished real run? Stored only on this device (nothing is uploaded).
// Feeds the コツ list (orange dot = not used yet) and the one-time tip cards on the 2nd game-over screen.
// Counting rules: a run counts when its result screen is shown for a real 旧市街 run (not 入門, practice, replay, debug, 渓谷).
(() => {
  const KEY = 'gunrun-tip-usage-v1';
  const ORDER = ['dodge', 'strike', 'hook', 'items', 'wallrun', 'blast', 'jumpgun', 'zip', 'rope', 'bar', 'hang', 'big'];   // tips-demos.js と同じ順
  // Per-run stat counters (game stats) that mean "the player did this move".
  // parries・ledgeGrabs・bigAnswers は afterRun が足す（かわし＝parry.js、ぶら下がり＝ledge-hang.js、大物＝big-attack.js の数）。
  const SOURCES = { dodge: ['parries'], strike: ['strikes'], leap: ['leaps'], gap: ['gapTricks'], hook: ['hooks'], wallrun: ['wallruns'], rope: ['ropeSwings'], zip: ['zips'], blast: ['blastLaunches'], jumpgun: ['jumpGunLaunches'], bar: ['barGrabs'], hang: ['ledgeGrabs'], items: ['decoys', 'rescues', 'flashbangs'], big: ['bigAnswers'] };
  // 大物はハードから：2 回目のゲームオーバーのカード（初めての人が見る）には出さない。コツの画面と、大物に殴られて負けたランの結果に 1 回だけ（12/25）
  const LIST_ONLY = ['big'];
  if (globalThis.SKY_VAULT?.on) ORDER.splice(1, 0, 'leap');   // 12/24 止まらず越える（flow-vault.js。スイッチは vault-switch.js）
  if (globalThis.SKY_VAULT?.gap) ORDER.splice(2, 0, 'gap');    // 12/24 決め技で跳び移る（gap-trick.js）
  const MAX_SHOWN = 2, SHOW_AFTER_RUNS = 2;

  function createTipUsage(storage, order = ORDER) {
    const read = () => { try { const v = JSON.parse(storage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
    const clean = v => ({ runs: Math.max(0, v.runs | 0), moves: Object.fromEntries(order.map(id => [id, Math.max(0, +(v.moves || {})[id] || 0)])), shown: !!v.shown, bigShown: !!v.bigShown });
    const state = () => clean(read());
    const save = s => { try { storage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } };
    // stats: the finished run's counters (flashbangs: throws since the last result).
    function record(stats = {}) {
      const s = state(); s.runs++;
      for (const id of order) s.moves[id] += (SOURCES[id] || []).reduce((n, key) => n + Math.max(0, +stats[key] || 0), 0);
      save(s); return s;
    }
    const unused = () => { const s = state(); return order.filter(id => !s.moves[id]); };
    // Up to two unused tips in priority order, only once, from the 2nd finished run on.
    // byBig: a lost run in which the big zombie's punch landed (any time, not only the last hit) -> its own tip instead, once ever (the usual two wait for a later run).
    function due({ byBig = false } = {}) { const s = state(); if (byBig && !s.bigShown) return ['big']; return s.runs >= SHOW_AFTER_RUNS && !s.shown ? unused().filter(id => !LIST_ONLY.includes(id)).slice(0, MAX_SHOWN) : []; }
    function markShown(ids = []) { const s = state(); if (ids.includes('big')) s.bigShown = true; else s.shown = true; save(s); }
    return { record, unused, due, markShown, state, KEY };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { createTipUsage, ORDER, SOURCES, LIST_ONLY }; return; }

  const store = createTipUsage({ getItem: k => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => localStorage.setItem(k, v) });
  let thrownSeen = 0;
  const realRun = () => {
    const w = window, ch = w.skyChallenge;
    return !w.skyPracticeMode && !w.skyOwnerReplay && !ch?.debug && !/canyon\.html$/i.test(location.pathname);
  };
  window.skyTipUsage = {
    unused: store.unused, due: store.due, markShown: store.markShown, state: store.state,
    // Called once per finished run by challenge-score.js; returns the tips to show after this run (maybe none).
    afterRun(stats, { lost = false } = {}) {
      const thrown = window.skyFlashbang?.stats?.thrown || 0, flashbangs = Math.max(0, thrown - thrownSeen); thrownSeen = thrown;
      if (!realRun()) return [];
      const parry = window.skyParry?.stats || {}, big = window.skyBigAttack?.stats || {};
      store.record({ ...stats, flashbangs, parries: (parry.parries || 0) + (parry.airKicks || 0), strikes: window.skyStrike?.counts?.used || 0, ledgeGrabs: window.skyLedgeHang?.stats?.grabs || 0, bigAnswers: (big.dodged || 0) + (big.foiled || 0) });
      return store.due({ byBig: lost && (!!big.ended || big.hits > 0) });
    }
  };
})();
