// 難易度を選ぶときのクリア率と、自分のクリア済みの印（2026-12-20、本人「クリア率〜%とかで、難易度モード選んだ時に示す」）。
//   率は 1 人ごと：その難易度に順位対象の記録がある端末のうち、1 回でも逃げ切った端末の割合（Worker の /stats/clear、1 時間ごとに数え直し）。
//   挑戦した端末が minPlayers（10）未満の難易度は率を出さない（少ない人数の率は、たまたまで大きく振れる）。
//   自分の印は difficulty-unlock.js が端末に残している「このマップで逃げ切った難易度」。点・ランキング・遊びの決まりは変えない。
//   ホームの難易度の 1 行（home-focus.js の .home-difficulty-detail）に「クリア率 46%」を足し、ボタンに ✓ を付ける。
const STATS_URL = 'https://gunrun-runs.jirisuke0121.workers.dev/stats/clear';
const $ = id => document.getElementById(id);

export function clearRateText(stat, minPlayers = 10) {
  if (!stat || !(stat.players >= minPlayers)) return null;
  return Math.round(100 * stat.cleared / stat.players) + '%';
}

(function install() {
  if (typeof window === 'undefined' || window.skyOwnerReplay || window.skyPracticeMode || window.skyGuidedMode) return;
  const box = $('homeDifficulty'); if (!box) return;
  const map = window.SKY_TEMPLE_MAP ? 'temple' : window.SKY_CANYON_MAP ? null : 'old-town';
  const rules = window.skyChallenge?.version;
  if (!map || !rules) return;
  const style = document.createElement('style');
  style.textContent = '.home-difficulty-detail .home-clear-rate b{color:#a0e1de}'
    + '#homeDifficulty button[data-difficulty] .home-cleared{margin-left:4px;font-style:normal;font-weight:700;color:#a0e1de}'
    + '#homeDifficulty button[data-difficulty][aria-pressed=true] .home-cleared{color:inherit}'
    + '#homeDifficulty button.du-locked .home-cleared{display:none}';   // 12/21: 鍵と ✓ を同時に出さない（鍵が外れたら出る）
  document.head.append(style);

  let stats = null;
  function paintRates() {
    for (const line of box.querySelectorAll('.home-difficulty-detail > span[data-difficulty]')) {
      const text = stats ? clearRateText(stats.difficulties?.[line.dataset.difficulty], stats.minPlayers) : null;
      let el = line.querySelector('.home-clear-rate');
      if (!text) { el?.remove(); continue; }
      if (!el) { el = document.createElement('span'); el.className = 'home-clear-rate'; el.innerHTML = '<em>クリア率</em><b></b>'; line.append(el); }
      el.querySelector('b').textContent = text;
    }
  }
  function paintMine() {
    const mine = window.skyUnlock?.clears?.[map] || {};
    for (const button of box.querySelectorAll('button[data-difficulty]')) {
      let mark = button.querySelector('.home-cleared');
      // 12/20: a harder clear counts for the easier levels too (difficulty-unlock.js `cleared`).
      const done = window.skyUnlock?.cleared ? window.skyUnlock.cleared(map, button.dataset.difficulty) : mine[button.dataset.difficulty];
      if (!done) { mark?.remove(); continue; }
      if (!mark) { mark = document.createElement('i'); mark.className = 'home-cleared'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = '✓'; button.append(mark); }
    }
  }
  async function load() {
    try {
      const response = await fetch(`${STATS_URL}?map=${map}&rules=${encodeURIComponent(rules)}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) return;
      const data = await response.json();
      if (data.map !== map || data.rules !== rules) return;
      stats = data; paintRates();
    } catch { /* offline or an older Worker: no rate shown */ }
  }
  paintMine(); load();
  // Back on the home screen after a run: a new clear shows its ✓ (the rate itself is recounted hourly by the Worker).
  const start = $('ovStart');
  if (start) new MutationObserver(() => { if (!start.hidden) paintMine(); }).observe(start, { attributes: true, attributeFilter: ['hidden'] });
  window.skyClearRate = { get stats() { return stats; }, paint: () => { paintRates(); paintMine(); } };
})();
