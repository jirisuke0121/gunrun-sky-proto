
// One score board per map: Easy/Normal/Hard and 超ベリーハード together (12/20). Each row shows its difficulty.
// The 自由調整 and 超ベリーハード tabs were removed (本人「不要では？」); the Worker keeps those boards for old cached clients.
// 12/20 その 2：ホームの一覧に「得点」「クリア」のタブ（本人「難易度クリア順とかの欄も欲しい」）。クリアは、いちばん難しい
// クリア難易度の順・同じ難易度なら得点順（Worker の mode=clear）。読むのはタブを押したときだけ（1 回で記録を全件読むため）。
// リザルトの一覧は得点のまま。
export function installRanking(game) {
  if(window.skyOwnerReplay)return;
  const $ = id => document.getElementById(id), policy = window.skyChallenge;
  // 暁鐘の寺（temple.html）は試作マップの専用の板（map=temple）。SKY_CANYON_MAP も立っているので、先に見分ける。
  const temple = !!window.SKY_TEMPLE_MAP;
  const map = temple ? 'temple' : window.SKY_CANYON_MAP ? 'rock-canyon' : 'old-town';
  const esc = value => String(value).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const name = id => policy.levels.find(p => p.id === id)?.name || id;
  const player = () => { try { return window.skyRunRecording?.player || localStorage.getItem('gunrun-pid') || ''; } catch { return ''; } };
  const boxes = [], BOARD = 'all';
  function create(id, limit, tabs = false) {
    const box = document.createElement('section'); box.className = 'rankbox'; box.id = id;
    box.innerHTML = `<h3>スコアランキング <small>${temple ? '暁鐘の寺' : map === 'old-town' ? '旧市街' : '岩壁渓谷'}</small></h3><label class="rank-filter" hidden>ランキングの区分 <select aria-label="ランキングの区分"><option value="all">全難易度共通</option></select></label>${tabs ? '<div class="rank-tabs" role="group" aria-label="並べ方"><button type="button" data-mode="score" aria-pressed="true">得点</button><button type="button" data-mode="clear" aria-pressed="false">クリア</button></div>' : ''}<p class="rank-note"></p><div class="rank-body" aria-live="polite"></div>`;
    const state = { box, limit, mode: 'score', difficulty: BOARD, token: 0, data: null };
    box.querySelector('select').value = state.difficulty;
    box.addEventListener('click', event => {
      if (event.target.closest('[data-refresh]')) refresh(state);
      const tab = event.target.closest('[data-mode]');
      if (tab && tab.dataset.mode !== state.mode) { state.mode = tab.dataset.mode; refresh(state); }
      const ghost = event.target.closest('[data-replay]');
      if (ghost) window.skyReplay.open(ghost.dataset.replay, ghost, { mode: state.mode, difficulty: state.difficulty });
    });
    boxes.push(state); return state;
  }
  function controls(state) {
    for (const tab of state.box.querySelectorAll('[data-mode]')) tab.setAttribute('aria-pressed', String(tab.dataset.mode === state.mode));
    if (state.mode === 'clear') { state.box.querySelector('.rank-note').textContent = 'いちばん難しいクリア難易度の順（同じ難易度なら得点順）。'; return; }
    state.box.querySelector('.rank-note').textContent = temple ? '試作マップの順位です。地形を作り直したときは、新しい順位に分けます。全難易度の最高スコア順（難易度の倍率を反映）。'
      : '全難易度の最高スコア順（難易度の倍率を反映）。';
  }
  const clearOf = row => `<span class="rank-clear">${esc(name(row.difficulty))} · ${row.cleared ? 'クリア' : `${row.t}秒`}</span>`;
  const scoreOf = row => `<b class="rank-score">${row.score.toLocaleString('ja-JP')}点</b>`;
  // The viewer's own clock (players abroad, e.g. Y8): "12/19" + " 21:30" (a narrow box drops the time of day).
  const localTime = new Intl.DateTimeFormat('ja-JP', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const shortTime = value => {
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '';
    const p = Object.fromEntries(localTime.formatToParts(new Date(value)).map(x => [x.type, x.value]));
    return `<span class="rank-date">${p.month}/${p.day}</span><span class="rank-hour"> ${p.hour}:${p.minute}</span>`;
  };
  const rowOf = (row, ghost) => `<li class="${row.me ? 'me' : ''}" data-pos="${Number(row.pos) || ''}"><b class="rank-pos">${row.pos}位</b><span class="rank-name">${row.me ? 'あなた' : esc(row.name || row.tag)}</span><span class="rank-meta">${clearOf(row)}<time class="rank-time"${row.playedAt ? ` datetime="${esc(row.playedAt)}"` : ''}>${shortTime(row.playedAt)}</time></span>${scoreOf(row)}${ghost && row.replayId ? `<button type="button" class="ghost-button" data-replay="${esc(row.replayId)}" data-difficulty="${esc(row.difficulty)}">ゴーストを見る</button>` : '<span class="rank-noghost" aria-hidden="true"></span>'}</li>`;
  function render(state, data) {
    const body = state.box.querySelector('.rank-body'); state.data = data;
    const rows = data.top.slice(0, state.limit);
    const list = rows.map(row => rowOf(row, true)).join('');
    // Your own place stays in view under the list when it is outside the shown rows.
    const mine = data.me && !rows.some(row => row.me) ? `<ol class="rank-mine">${rowOf({ ...data.me, me: true }, false)}</ol>` : '';
    body.innerHTML = `${list ? `<ol class="rank-list">${list}</ol>` : (state.mode === 'clear' ? '<p class="rank-empty">クリア記録はまだありません。</p>' : '<p class="rank-empty">スコア記録はまだありません。最初の記録を目指そう。</p>')}${mine}<small class="rank-scope">練習・検証モード以外のプレイが対象です。</small>`;
  }
  async function refresh(state) {
    const token = ++state.token; controls(state);
    state.box.hidden = false;
    const body = state.box.querySelector('.rank-body'); body.textContent = '記録を読み込み中…';
    const query = new URLSearchParams({ map, mode: state.mode, difficulty: state.difficulty, rules: policy.version });
    const me = player(); if (me) query.set('me', me);
    try {
      const response = await fetch('https://gunrun-runs.jirisuke0121.workers.dev/ranking?' + query, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw Error('ranking');
      const data = await response.json();
      if (token !== state.token) return null;
      if (data.map !== map || (data.mode || 'score') !== state.mode || data.rules !== policy.version || state.mode === 'score' && data.difficulty !== state.difficulty) throw Error('scope');
      render(state, data); return data;
    } catch (error) {
      if (token === state.token) body.innerHTML = '<p>ランキングを読み込めませんでした。</p><button type="button" data-refresh>再読み込み</button>';
      return null;
    }
  }
  // The home board scrolls through the top 50 (the Worker sends up to 50; your own row stays pinned under the list).
  const title = create('titleRanking', 50, true), over = create('resultRanking', 5);
  $('ovStart').querySelector('.map-select').before(title.box);
  $('oStats').before(over.box);
  const reset = state => { state.difficulty = BOARD; return refresh(state); };
  new MutationObserver(() => { if (!$('ovStart').hidden) reset(title); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('sky-difficulty-change', () => { reset(title); ++over.token; });
  document.addEventListener('sky-run-uploaded', () => {
    // Refresh on acknowledgement, including uploads beyond initial polling.
    acked = true;
    if (!$('ovOver').hidden && !game.z.mission && game.z.final) refresh(over);
    if (!$('ovStart').hidden) refresh(title);
  });
  let resultToken = 0, presentedRun, acked = false;
  new MutationObserver(async () => {
    if ($('ovOver').hidden) { ++resultToken; ++over.token; return; }
    if (game.z.mission || !game.z.final) return;
    if (window.skyChallengeScore.enabled()) $('unityScoreRanking').append(over.box);
    else $('oStats').before(over.box);
    const token = ++resultToken;
    // Show immediately, then refresh after the existing run upload can complete.
    if (presentedRun !== game.z.final) { presentedRun = game.z.final; acked = false; await reset(over); }
    else await refresh(over);
    for (const delay of [1200, 2000, 3500]) {
      await new Promise(resolve => setTimeout(resolve, delay));
      // Each request reads every ranked run on D1, so stop polling once the upload's own refresh has run.
      if (token !== resultToken || $('ovOver').hidden || acked) return;
      await refresh(over);
    }
  }).observe($('ovOver'), { attributes: true, attributeFilter: ['hidden'] });
  window.skyRanking = { refreshTitle: () => reset(title) };
  reset(title);
}
