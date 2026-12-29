// 難易度の解放（2026-12-20、docs/DIFFICULTY_UNLOCK_2026-12-20.md）。
//   最初はイージーとノーマルだけ選べる。ハードと超ベリーハードは鍵つきで見せて、次の目標にする。
//   ハード       ：どちらかのマップでノーマル（以上）を逃げ切る
//   超ベリーハード：旧市街と暁鐘の寺の両方で、ハード（以上）を逃げ切る
//   逃げ切った記録はマップごとに端末へ残し、マップ選択の一覧に印（イージー・ノーマル・ハード）を出す。
//   印は「その難易度以上を逃げ切った」で点く（ハードを逃げ切ればイージー・ノーマルにも付く）。
//   ランキング・得点・遊びの決まりは何も変えない（選べる難易度が増えるだけ）。?dev=1 では全部開く。
//   challenge-difficulty.js より先に読む：保存された難易度がまだ鍵つきなら、読む前にノーマルへ戻す。
(() => {
  const CLEARS = 'gunrun-difficulty-clears-v1', GRANT = 'gunrun-difficulty-unlock-v1';
  const SAVED = 'gunrun-challenge-difficulty-v1', HISTORY = 'gunrun-run-history-v1';
  const MAPS = ['old-town', 'temple'];
  const MAP_NAME = { 'old-town': '旧市街', temple: '暁鐘の寺' };
  const MID = !!window.skyStepTrial?.mid; // 12/23 段差の試作（step-trial.js、?step=mid のときだけ）
  const RANK = { easy: 0, ...(MID && { mid: .5 }), normal: 1, hard: 2, extreme: 3 };
  const params = new URLSearchParams(location.search);
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };
  if (params.get('unlock') === 'reset') { try { for (const key of [CLEARS, GRANT, SAVED]) localStorage.removeItem(key); } catch { /* storage unavailable */ } }

  // clears[map][difficulty] = 1。残すのは実際に逃げ切った難易度だけ（易しい難易度も逃げ切った扱いにするのは、下の cleared）。
  let clears = read(CLEARS, null), grant = read(GRANT, {});
  if (!clears || typeof clears !== 'object') {
    // 初めてこの仕組みを読む端末：これまでの記録から印と解放を作る（公開中なので、遊べていた難易度を急に閉じない）。
    clears = {};
    for (const row of read(HISTORY, [])) {
      if (row?.reason === 'time' && MAPS.includes(row.map) && row.difficulty in RANK) (clears[row.map] ||= {})[row.difficulty] = 1;
    }
    let saved = null; try { saved = localStorage.getItem(SAVED); } catch { /* storage unavailable */ }
    if (['hard', 'expert', 'master', 'ultra'].includes(saved)) grant = { ...grant, hard: 1 };
    if (saved === 'extreme') grant = { ...grant, hard: 1, extreme: 1 };
    write(CLEARS, clears); write(GRANT, grant);
  }
  const cleared = (map, atLeast) => Object.keys(clears[map] || {}).some(id => RANK[id] >= RANK[atLeast]);
  // ?challengeDebug=1（検査用。記録にも残らない）と ?unlock=all（検査用。保存しない）も全部開く。
  const dev = () => { if (window.skyDevMode || params.get('challengeDebug') === '1' || params.get('unlock') === 'all') return true; try { return localStorage.getItem('sky.dev') === '1'; } catch { return false; } };
  function isOpen(id) {
    if (dev() || id === 'easy' || id === 'normal' || id === 'legacy') return true;
    if (id === 'hard') return !!grant.hard || MAPS.some(map => cleared(map, 'normal'));
    if (id === 'extreme') return !!grant.extreme || MAPS.every(map => cleared(map, 'hard'));
    return true;
  }
  // 超ベリーハードの残り：ハードをまだ逃げ切っていないマップ（両方なら両方）。
  const missingHard = () => MAPS.filter(map => !cleared(map, 'hard'));
  function need(id) {
    if (id === 'hard') return 'ノーマルを逃げ切ると解放';
    if (id === 'extreme') {
      const left = missingHard();
      if (left.length === 1) return left[0] === 'temple' ? '超ベリーハードまで あと1つ：暁鐘の寺のハード' : '超ベリーハードまで あと1つ：旧市街のハード';
      return '旧市街と暁鐘の寺、両方のハードを逃げ切ると解放';
    }
    return '';
  }

  // 保存された難易度がまだ鍵つきなら、ノーマルに戻してから challenge-difficulty.js に読ませる。
  try {
    const saved = localStorage.getItem(SAVED);
    if (saved && !isOpen(saved === 'extreme' ? 'extreme' : ['hard', 'expert', 'master', 'ultra'].includes(saved) ? 'hard' : saved)) localStorage.setItem(SAVED, 'normal');
  } catch { /* storage unavailable */ }

  // 12/22: 本番を一度も始めていない人は、選ばれている難易度をイージーに（challenge-difficulty.js が読む）。入門を途中でやめて
  // ホームに戻った人の最初の本番は「マップを覚えた人向け」のノーマルになっていた（Y8 の 3 日：最初の本番がノーマルで逃げ切ったのは
  // 112 人中 4 人、イージーは 82 人中 44 人）。自分で選んだ人・記録のある人・自動操作のブラウザは今までどおり。
  const automated = navigator.webdriver === true && params.get('onboarding') !== 'auto' && params.get('firstLevel') !== '1';
  const firstLevel = (() => {
    if (automated || params.get('firstLevel') === '0') return null;
    try { if (localStorage.getItem(SAVED)) return null; } catch { return null; }
    return read(HISTORY, []).length || Object.keys(clears).length ? null : 'easy';
  })();

  const mapHere = () => window.SKY_TEMPLE_MAP ? 'temple' : window.SKY_CANYON_MAP ? 'rock-canyon' : 'old-town';
  const pending = () => read(GRANT, {}).pending || null;
  // 逃げ切った 1 回を記録し、新しく開いた難易度を返す（無ければ null）。
  function record(id) {
    const map = mapHere();
    if (!MAPS.includes(map) || !(id in RANK)) return null;
    clears = read(CLEARS, clears);   // 別のタブ・別のマップのページで付いた印を消さない（12/21）
    const before = { hard: isOpen('hard'), extreme: isOpen('extreme') };
    (clears[map] ||= {})[id] = 1; write(CLEARS, clears);
    const opened = !before.extreme && isOpen('extreme') ? 'extreme' : !before.hard && isOpen('hard') ? 'hard' : null;
    if (opened) { grant = { ...grant, pending: opened }; write(GRANT, grant); }
    return opened;
  }

  const $ = id => document.getElementById(id);
  const LOCK = '<svg class="du-lock" viewBox="0 0 12 14" aria-hidden="true"><path d="M3 6V4.2a3 3 0 0 1 6 0V6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="1.5" y="6" width="9" height="7" rx="1.5" fill="currentColor"/></svg>';
  let toastTimer = 0;
  function toast(text) {
    // 難易度の下の 1 行（選んだ難易度の説明）の場所に、少しのあいだ出す（上の「はじめる」ボタンにかぶせない）。
    const box = $('homeDifficulty'), meta = box?.querySelector('.home-meta'); if (!box || !meta) return;
    let el = box.querySelector('.du-toast');
    if (!el) { el = document.createElement('p'); el.className = 'du-toast'; el.setAttribute('role', 'status'); meta.prepend(el); }
    el.textContent = text; box.classList.add('du-toasting');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.classList.remove('on'); box.classList.remove('du-toasting'); }, 2600);
  }
  // ホームの難易度ボタンに鍵を付ける・外す。
  function paintButtons() {
    for (const button of document.querySelectorAll('#homeDifficulty button[data-difficulty]')) {
      const id = button.dataset.difficulty, locked = !isOpen(id);
      button.classList.toggle('du-locked', locked);
      button.setAttribute('aria-disabled', String(locked));
      if (locked && !button.querySelector('.du-lock')) button.insertAdjacentHTML('afterbegin', LOCK);
      if (!locked) button.querySelector('.du-lock')?.remove();
      if (locked) button.title = need(id); else button.removeAttribute('title');
    }
  }
  // マップ選択の一覧：各マップに逃げ切った印を 3 つ。
  function paintMaps() {
    for (const item of document.querySelectorAll('#homeMapDialog .home-map-item[data-map]')) {
      const map = item.dataset.map; if (!MAPS.includes(map)) continue;
      let row = item.querySelector('.du-clears');
      if (!row) { row = document.createElement('div'); row.className = 'du-clears'; item.append(row); }
      // 12/20: a harder clear marks the easier levels too (本人「ハードクリアしてるなら、それ以下もクリア扱い」).
      row.innerHTML = ['easy', 'normal', 'hard'].map(id => `<i data-on="${cleared(map, id)}">${{ easy: 'イージー', normal: 'ノーマル', hard: 'ハード' }[id]}</i>`).join('');
    }
  }
  function select(id) {
    const selector = $('challengeDifficulty'); if (!selector || selector.disabled) return;
    selector.value = id; selector.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // ホームに戻ったら、開いた難易度のボタンの鍵を外して光らせ、選んだ状態にする。
  const SPOT = {
    hard: { title: 'ハード解放！', body: 'ノーマルを逃げ切った。次はハードで夜を越えよう。' },
    extreme: { title: '超ベリーハード解放！', body: '2つのマップでハードを逃げ切った。俊足と重装が混ざる、いちばん深い夜。' },
  };
  function unveil() {
    const id = pending(); if (!id) return true;
    const g = window.__game;
    if (!g || g.mode !== 'menu' || $('ovStart')?.hidden || window.skyOnboarding?.dialogVisible || document.body.classList.contains('onb-open')) return false;
    if (window.skyFirstRunGuide?.visible) return false;
    // 寺の「ホームへ」は、読み込みの覆いを出して 0.4 秒後に旧市街のページへ移る（home-focus.js）。その間にここで照らすと、
    // 解放の合図を使い切ってからページが変わり、旧市街のホームでは何も出なかった（12/20）。覆いの間は待つ。
    if (document.querySelector('#homeGoCover:not([hidden])')) return false;
    const button = document.querySelector(`#homeDifficulty button[data-difficulty="${id}"]`);
    if (!button || !(button.getBoundingClientRect().width > 0)) return false;
    grant = { ...read(GRANT, {}), [id]: 1 }; delete grant.pending; write(GRANT, grant);
    paintButtons(); select(id);
    button.classList.remove('du-unlocking'); void button.offsetWidth; button.classList.add('du-unlocking');
    setTimeout(() => button.classList.remove('du-unlocking'), 1600);
    window.skyFirstRunGuide?.light?.({ kind: 'unlock', blocking: true, ...SPOT[id], targets: () => [button], avoid: () => $('homeDifficulty') });
    return true;
  }
  let poll = 0;
  const watch = () => { if (!poll && pending()) poll = setInterval(() => { if (unveil()) { clearInterval(poll); poll = 0; } }, 300); };

  // リザルト：逃げ切って難易度が開いたら大きく、超ベリーハードまで残り 1 つなら小さく出す。
  function banner(opened, id, step = null) {
    const best = $('unityResultBest'); if (!best) return;
    let el = $('unityResultUnlock');
    if (!el) { el = document.createElement('span'); el.id = 'unityResultUnlock'; best.after(el); }
    let text = '', kind = '';
    if (step?.reached) { text = `${step.reached}秒 達成！`; kind = 'open'; }   // 12/23 night-steps.js
    else if (opened) { text = opened === 'extreme' ? '超ベリーハード解放！' : 'ハード解放！'; kind = 'open'; }
    else if (RANK[id] >= RANK.hard && !isOpen('extreme') && missingHard().length === 1) { text = need('extreme'); kind = 'next'; }
    el.innerHTML = kind ? '<span></span>' : '';
    if (kind) el.querySelector('span').textContent = text;
    el.dataset.kind = kind; el.hidden = !kind;
  }
  // 12/22 リザルト：逃げ切ったら、まだ逃げ切っていない 1 つ上の難易度へそのまま進めるボタンを先頭に出す（前は「もう一度逃げる」
  // ＝同じ難易度だけで、上へ行くにはホームに戻って選び直す必要があった）。「もう一度逃げる」は隣に残す。
  // 12/23（本人「クリアした難易度を再戦させる必要ってあるの？」。docs/FIRST_THREE_2026-12-23.md の 5 章）：逃げ切った後に勧めるのは「次」だけ。
  //   ① まだ逃げ切っていない上の難易度（間が済んでいれば飛ばす：ノーマルまで済んだ人のイージー → ハード）
  //   ② 上がもう無い・一番上の難易度をまた逃げ切った（＝上へは進まず同じ難易度を続けている）人には、もう一方のマップの同じ難易度
  //   「もう一度逃げる」は文字だけのボタンに下げる（消さない）。負けたときは今までどおり主役。
  const LEVELS = Object.keys(RANK), LEVEL_NAME = { easy: 'イージー', mid: 'ミドル', normal: 'ノーマル', hard: 'ハード', extreme: '超ベリーハード' };
  const NEXT_LABEL = { mid: '次はミドルに挑戦', normal: '次はノーマルに挑戦', hard: '次はハードに挑戦', extreme: '次は超ベリーハードに挑戦' };
  // id：今 逃げ切った難易度、again：そのマップで前にも逃げ切っていたか。返り値 { level, map }（map はもう一方のマップのときだけ）。
  function suggest(id, again) {
    const here = mapHere(), other = MAPS.find(map => map !== here);
    const up = LEVELS.find(x => RANK[x] > RANK[id] && !cleared(here, x)), open = up && isOpen(up) ? up : null;
    const top = !LEVELS.some(x => RANK[x] > RANK[id] && cleared(here, x));
    const away = window.skyMapGo?.on && isOpen(id) && !cleared(other, id) ? { level: id, map: other } : null;
    if (open && !(again && top && away)) return { level: open };
    return away;
  }
  // 12/23 step：ノーマルで目標（60・90 秒。12/29 からイージーも 30・60 秒）を越えて終わったとき。同じ難易度を、次の目標の名前で始める（night-steps.js）。
  // down：負けた直後に 1 つ下の難易度を出す（next-hint.js。「次の一手を 1 つだけ」のうちの 1 つ）。
  function offerNext(id, down = null, step = null, again = false) {
    const retry = $('unityRetry'), actions = $('unityResultActions'); if (!retry || !actions) return;
    const go = down ? { level: down } : step?.reached ? { level: step.level } : id ? suggest(id, again) : null, next = go?.level;
    let button = $('unityNext');
    if (!button && !next) return;
    if (!button) {
      button = document.createElement('button'); button.id = 'unityNext'; button.type = 'button';
      button.addEventListener('click', () => {
        if (!window.skyChallenge?.queue?.(button.dataset.next)) return;   // 難易度を保存する（もう一方のマップのページも、これを読む）
        if (button.dataset.map) { window.skyTipCards?.clear(); window.skyMapGo.start(button.dataset.map); } else retry.click();
      });
      actions.prepend(button);
    }
    button.hidden = !next; actions.dataset.next = String(!!next); actions.dataset.clear = String(!!id && !!next);
    if (!next) return;
    button.dataset.next = next; if (go.map) button.dataset.map = go.map; else delete button.dataset.map;
    button.textContent = go.map ? `${window.skyMapGo.name(go.map)}で${LEVEL_NAME[next]}に挑戦` : down ? 'イージーで逃げ切る' : step?.reached ? window.skyNightSteps.nextLabel(step.next) : next === 'normal' && window.skyNightSteps?.label() || NEXT_LABEL[next];
    if (go.map) window.skyMapGo.prefetch();
  }
  function hookResult() {
    const score = window.skyChallengeScore; if (!score || score.__unlockHooked) return;
    const show = score.showResult;
    score.showResult = function (b, reason, ...rest) {
      const out = show.call(this, b, reason, ...rest);
      try {
        const c = window.skyChallenge, id = c?.id;
        const real = reason === 'time' && !window.skyGuidedMode && !window.skyPracticeMode && !c?.debug && !window.skyHumanView?.firstPersonRun && !window.__game?.z?.mission;
        const again = real && cleared(mapHere(), id), opened = real ? record(id) : null;
        const played = !window.skyGuidedMode && !window.skyPracticeMode && !c?.debug && !window.skyHumanView?.firstPersonRun && !window.__game?.z?.mission && MAPS.includes(mapHere());
        const hint = window.skyNextHint?.result(played && id !== 'legacy', reason, b.elapsed);
        const step = played && window.skyNightSteps && id in window.skyNightSteps.LEVELS && reason !== 'time' ? window.skyNightSteps.result(b.elapsed, id) : null;
        banner(dev() ? null : opened, real ? id : null, step);
        offerNext(real && MAPS.includes(mapHere()) ? id : null, hint === 'down' ? 'easy' : null, step, again);
        if (opened) watch();
      } catch (error) { console.warn('difficulty unlock', error); }
      return out;
    };
    score.__unlockHooked = true;
  }

  window.skyUnlock = {
    isOpen, need, cleared, firstLevel, get clears() { return JSON.parse(JSON.stringify(clears)); }, get pending() { return pending(); }, paint: () => { paintButtons(); paintMaps(); },
  };
  const refresh = () => { clears = read(CLEARS, clears); paintButtons(); paintMaps(); };
  addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  addEventListener('storage', event => { if (event.key === CLEARS) refresh(); });
  document.addEventListener('DOMContentLoaded', () => {
    hookResult();
    paintButtons(); paintMaps();
    // 鍵つきのボタンは押しても選ばない（home-focus.js の押した処理より先に受ける）。
    $('homeDifficulty')?.addEventListener('click', event => {
      const button = event.target.closest?.('button[data-difficulty]');
      if (!button || isOpen(button.dataset.difficulty)) return;
      event.stopImmediatePropagation(); event.preventDefault();
      toast(need(button.dataset.difficulty));
      button.classList.remove('du-shake'); void button.offsetWidth; button.classList.add('du-shake');
    }, true);
    $('homeMapButton')?.addEventListener('click', paintMaps);
    document.addEventListener('sky-difficulty-change', paintButtons);
    watch();
  });
})();
