// 試作：難易度と場所の対応（2026-12-25、docs/TOWN_CLIMB_2026-12-25.md の 8 章）。?climb=1 のときだけ scenery-option.js が読む。
//   イージー＝港町・ノーマル＝密林は town-climb.js の景色。ハード＝雲の城は、普段の町そのもの（景色のファイルは読まない）。
//   超ベリーハード＝星空は star-world.js（12/26）。どの町かは読み込みのときに決まる。境目をまたいで始めるときは、行き先の 1 枚を出して
//   読み込み直し、そのまま始める（?go=1。マップを移るときと同じ道）。
(() => {
  'use strict';
  const HERE = window.skyClimbStars ? 'stars' : window.skyClimbCastle ? 'castle' : 'low', GROUP = { easy: 'low', normal: 'low', hard: 'castle', extreme: 'stars' }, MARK = 'gunrun-climb-move';
  const PLACES = { easy: ['イージー', '港町'], normal: ['ノーマル', '密林'], hard: ['ハード', '雲の城'], extreme: ['超ベリーハード', '星空'] };
  const $ = id => document.getElementById(id), wrong = id => !!PLACES[id] && GROUP[id] !== HERE;
  // 読み込み直して来た直後の 1 回めは、もう一度は移らない（難易度が保存できない端末で、くり返さないため）
  let arrived = false, leaving = false;
  try { arrived = sessionStorage.getItem(MARK) === '1'; sessionStorage.removeItem(MARK); } catch {}

  function move(id) {
    leaving = true;
    try { sessionStorage.setItem(MARK, '1'); } catch {}
    window.skyTipCards?.clear();
    const [level, place] = PLACES[id];
    window.skyBoot.leave({ kicker: level, title: place, line: '夜明けまで、生き延びろ。', map: 'old-town', place: window.skyHomePlace?.(id) });
    const url = new URL(location.href); url.searchParams.set('go', '1');
    if (url.searchParams.get('unlock') === 'reset') url.searchParams.delete('unlock');
    // 記録の送信が始まってから移る（skyMapGo と同じ 0.4 秒）。12/30：同じページの読み直しなので replace＝前の町を「戻る」のために覚えさせない（docs/PAGE_MEMORY_2026-12-30.md）
    setTimeout(() => (window.skyPageRelease || location)[window.skyPageRelease ? 'go' : 'assign'](url.href), 400);
  }
  // ランが始まる入口は、ホームの開始ボタンと、結果の「次」だけが難易度を変える（「もう一度」は同じ難易度）
  document.addEventListener('click', event => {
    const button = event.target?.closest?.('#bStart, #unityNext'); if (!button || button.dataset.map) return;
    const next = button.id === 'unityNext', id = next ? button.dataset.next : window.skyChallenge?.selected;
    const first = arrived; arrived = false;
    if (!leaving && (!wrong(id) || first)) return;
    if (!leaving && next && !window.skyChallenge?.queue?.(id)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (!leaving) move(id);
  }, true);
  addEventListener('pageshow', event => { if (event.persisted) leaving = false; });

  // 降り立ったときの 1 行：雲の城と星空の町では、場所の名前を出す（港町・密林は town-climb.js）
  if (HERE !== 'low') {
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > 600) return clearInterval(timer);
      const dawn = window.skyDawn; if (!dawn?.nightName) return;
      clearInterval(timer);
      if (dawn.themed === false) return;
      const own = dawn.nightName; dawn.nightName = id => (GROUP[id] && GROUP[id] !== 'low' ? PLACES[id][1] : own(id));
    }, 100);
  }

  // 結果の「次」のボタンに、行き先の場所の名前を出す
  const named = new WeakSet();
  setInterval(() => {
    const game = window.__skyInternals, button = $('unityNext'), run = game?.z?.final;
    if (!button || button.hidden || button.dataset.map || !run || named.has(run) || game.modeRef() !== 'over' || game.z.reason !== 'time') return;
    const from = window.skyChallenge?.id, to = button.dataset.next;
    const text = to === 'normal' && from === 'easy' ? '次の夜：密林へ（ノーマル）' : to === 'hard' && from !== 'hard' ? '次の夜：雲の城へ（ハード）' : to === 'extreme' && from !== 'extreme' ? '次の夜：星空へ（超ベリーハード）' : '';
    if (!text) return;
    named.add(run); button.textContent = text;
  }, 250);
})();
