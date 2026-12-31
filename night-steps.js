// 段階の目標：ノーマル 60 秒 → 90 秒 → 夜明け（2026-12-23）・イージー 30 秒 → 60 秒 → 夜明け（12/29）。docs/FIRST_THREE_2026-12-23.md。?nightSteps=0 で前。
// Y8 の 12/19〜23：ノーマルを逃げ切るのは 7% だが、60 秒は 31% が越えている。イージーを初めて逃げ切った 45 人のうち 28 人はそこでやめ、
// ノーマルへ進んだ人はほとんどいない。だから、次の目標を「夜明けまで（120 秒）」ではなく、手の届く 60 秒にする。
// 12/29 イージーにも（本人「動線としては十分なの？」→「進めて」）：最初にイージーを遊んだ 119 人のうち、もう 1 回遊んだのは 39 人（33%）。負けた人に、手の届く目標が無かった。
//   ・そのマップのその難易度をまだ逃げ切っていない人だけ。ランは 60 秒で終わらない（越えたら、そのまま夜明けまで続く）。
//   ・難易度・時間割・得点・ランキングの版には触らない（目標の言葉とボタンの文字だけ）。30 秒ごとの鐘と同じ時刻。
(root => {
  // 12/31 画面の時間は「残り」にそろえる（時計が残り秒なので。前は 88秒・あと1:30・30秒達成 の 3 通りが同時に出ていた）。中の計算は生き延びた秒のまま
  const LENGTH = 120, STEPS = Object.freeze([60, 90]), LEVELS = Object.freeze({ easy: Object.freeze([30, 60]), normal: STEPS }), KEY = 'gunrun-night-steps-v1', HISTORY = 'gunrun-run-history-v1', MAPS = ['old-town', 'temple'];
  const goalFor = (best, level = 'normal') => LEVELS[level].find(s => best < s) ?? null;
  // before：これまでのその難易度の最長（秒）。reached＝このランで初めて越えた一番上の目標、next＝次の目標（null は夜明け）。
  function outcome(before, elapsed, level = 'normal') {
    const goal = goalFor(before, level), reached = LEVELS[level].filter(s => before < s && elapsed >= s).pop() ?? null;
    return { goal, reached, next: goalFor(Math.max(before, elapsed), level), left: goal !== null && reached === null ? goal - elapsed : 0 };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { STEPS, LEVELS, goalFor, outcome }; return; }

  const on = new URLSearchParams(location.search).get('nightSteps') !== '0';
  const $ = id => document.getElementById(id);
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const mapHere = () => root.SKY_TEMPLE_MAP ? 'temple' : root.SKY_CANYON_MAP ? 'rock-canyon' : 'old-town';
  const slot = (map, level) => level === 'normal' ? map : `${map}:${level}`;   // ノーマルは 12/23 からの名前のまま
  // 保存が無い端末は、端末の履歴（その難易度で生き延びた秒数）から始める。
  function best(map = mapHere(), level = 'normal') {
    const saved = +(read(KEY, {}) || {})[slot(map, level)]; if (saved >= 0) return saved;
    const rows = read(HISTORY, []); return (Array.isArray(rows) ? rows : []).reduce((m, r) => r?.map === map && r.difficulty === level ? Math.max(m, +r.t || 0) : m, 0);
  }
  const active = (level = 'normal') => on && level in LEVELS && MAPS.includes(mapHere()) && !root.skyUnlock?.cleared?.(mapHere(), level);
  // 今の目標（秒）。null＝夜明け、undefined＝段階の目標を出さない人。
  const goal = (level = 'normal') => active(level) ? goalFor(best(mapHere(), level), level) : undefined;

  // 結果（difficulty-unlock.js が呼ぶ。本番のイージー・ノーマルの失敗だけ）。
  function result(elapsed, level = 'normal') {
    if (!active(level)) return null;
    const map = mapHere(), before = best(map, level), out = { ...outcome(before, elapsed, level), level };
    if (elapsed > before) { try { localStorage.setItem(KEY, JSON.stringify({ ...(read(KEY, {}) || {}), [slot(map, level)]: Math.round(elapsed * 10) / 10 })); } catch { /* storage unavailable */ } }
    // 12/31 結果の右上に大きく 1 つだけ：手の届く方（次の目標）までの残り。目標が夜明けの人は「夜明けまで」のまま（challenge-score.js）
    const to = out.reached === null ? out.goal : out.next;
    if (to !== null) root.skyChallengeScore?.showLeft?.(out.reached === null ? '目標まで' : '次の目標まで', Math.max(.1, to - elapsed));
    return out;
  }
  // ボタンの文字。
  const label = () => { const g = goal(); return g === undefined ? '' : g === null ? '' : `ノーマルで残り${LENGTH - g}秒まで逃げる`; };
  const nextLabel = next => next === null ? '次は夜明けまで' : `次は残り${LENGTH - next}秒まで`;

  // プレイ中：降り立って 3.5 秒だけ目標、越えた瞬間に 2.6 秒だけ「達成」。常には出さない。
  let el, target = null, lastT = 1e9, until = 0, kind = '';
  const live = () => { const g = root.__game, c = root.skyChallenge;
    return !!g && g.mode === 'play' && !g.GAME?.over && c?.id in LEVELS && !c.debug && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && !root.skyHumanView?.firstPersonRun && !g.GAME?.mission; };
  function say(next, ms, html) { kind = next; until = performance.now() + ms; el.dataset.kind = next; el.innerHTML = html; }
  function tick() {
    if (!live()) { if (el && !el.hidden) el.hidden = true; if (root.__game?.mode !== 'pause') { lastT = 1e9; target = null; } return; }
    const t = +root.__game.GAME.t || 0;
    const level = root.skyChallenge.id; if (t < lastT - .5) { target = goal(level) ?? null; kind = ''; until = 0; }
    lastT = t;
    if (!el) { const host = document.querySelector('#hud .hud-tl') || $('hud'); if (!host) return;   // 左上の列：画面の中央は襲来の予告・得点の加算と重なる（60 秒に同時に出る）
      el = document.createElement('p'); el.id = 'nightGoal'; el.setAttribute('role', 'status'); el.hidden = true; host.append(el); }
    if (target !== null) {
      if (kind === '' && t > .3 && t < 5) say('goal', 3500, `<small>目標</small> <span>残り${LENGTH - target}秒まで逃げる</span>`);
      else if (t >= target) { target = goalFor(t + 1e-6, level); say('done', 2600, `<span>目標達成！</span> <small>${nextLabel(target)}</small>`); }
    }
    const hide = performance.now() > until; if (el.hidden !== hide) el.hidden = hide;
  }
  root.skyNightSteps = { on, STEPS, LEVELS, goalFor, outcome, best, goal, active, result, label, nextLabel };
  if (on) document.addEventListener('DOMContentLoaded', () => {
    const map = mapHere(); if (!MAPS.includes(map)) return;
    // 履歴から始める値は、開いたときに決めて残す（結果の画面より先に今のランが履歴に入るので、後から読むと「もう越えていた」になる）。
    try { const all = read(KEY, {}) || {}; let more = false; for (const level in LEVELS) if (!(+all[slot(map, level)] >= 0)) { all[slot(map, level)] = best(map, level); more = true; } if (more) localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
    setInterval(tick, 200);
  });
})(typeof window === 'undefined' ? globalThis : window);
