// スキルポイント・課題・スキルツリーの画面とゲームへのつなぎ（2026-12-20、docs/SKILL_TREE_2026-12-20.md）。決まりは skill-tree-core.js。
//   ・ホーム：右上に「スキル」（持っている SP。解放できる物があれば光る）、右下に「今回の課題」3 つ。
//   ・プレイ中：始まって 6 秒だけ課題を出し、達成した瞬間に 1 行（常時は出さない）。一時停止の間は出す。
//   ・リザルト：もらった SP（生存・課題）と、課題の ✓。
//   ・効果：各ファイルが `skySkills.has(id)` を読む（入門・練習場・記録の再生では false）。
//   ?skills=0＝効果なし／all＝全部持っている扱い／名前,名前＝その物だけ／reset＝端末の SP・解放・課題を消す。?sp=数＝SP をその数に（検査用）。どれも記録は channel:dev。
(() => {
  const core = window.skySkillCore; if (!core || typeof document === 'undefined') return;
  const params = new URLSearchParams(location.search), flag = params.get('skills');
  const MAPS = ['old-town', 'temple'], HISTORY = 'gunrun-run-history-v1';
  const storage = { getItem: key => { try { return localStorage.getItem(key); } catch { return null; } }, setItem: (key, value) => localStorage.setItem(key, value) };
  if (flag === 'reset') { try { localStorage.removeItem(core.SAVE); } catch { /* storage unavailable */ } }
  const tree = core.createSkillTree(storage);
  const mapHere = () => window.SKY_TEMPLE_MAP ? 'temple' : window.SKY_CANYON_MAP ? 'rock-canyon' : 'old-town';
  // 前から遊んでいる端末：履歴の本番のランから、最初の SP を 1 回だけ入れる（上限あり）。
  if (!tree.snapshot().seeded) {
    let rows = []; try { rows = JSON.parse(localStorage.getItem(HISTORY)) || []; } catch { rows = []; }
    tree.seed(rows.filter(row => MAPS.includes(row?.map) && row.difficulty && row.difficulty !== 'legacy'));
  }
  if (/^\d+$/.test(params.get('sp') || '')) tree.set({ sp: +params.get('sp') });

  // ---- 効果 ----
  const quiet = () => !!(window.skyGuidedMode || window.skyPracticeMode || window.skyOwnerReplay);
  // ?skills=rescue,life のように名前を並べると、その物だけ持っている扱い（検査用。保存しない）。
  const forced = flag && flag.split(',').every(id => core.node(id)) ? flag.split(',') : null;
  const has = id => flag !== '0' && !quiet() && (flag === 'all' ? !!core.node(id) : forced ? forced.includes(id) : tree.owned(id));

  // ---- 今のマップ・難易度で出せる課題 ----
  const there = need => {
    const g = window.__game; if (!g) return true;
    if (need === 'zips') return (g.ZIPS?.length || 0) > 0;
    if (need === 'hooks') return (g.HOOKS?.length || 0) > 0;
    if (need === 'barrels') return (window.skyBlastBarrels?.barrels?.length || 0) > 0;
    return true;
  };
  const ctx = () => ({ map: mapHere(), difficulty: window.skyChallenge?.selected || window.skyChallenge?.id || 'normal', has: there });
  const onMap = () => MAPS.includes(mapHere());

  // ---- 1 ランの数 ----
  const base = { parries: 0, reds: 0, shocks: 0 };
  const outside = () => ({ parries: window.skyParry?.stats?.parries || 0, reds: window.skyParry?.stats?.red || 0, shocks: window.skyFlashbang?.stats?.thrown || 0 });
  function counters() {
    const st = window.__game?.stats || {}, now = outside(), c = {};
    for (const key of ['slides', 'zips', 'hooks', 'wallruns', 'ropeSwings', 'blastLaunches', 'windowDives', 'rescues', 'weaponPickups', 'kills', 'decoys']) c[key] = Math.max(0, +st[key] || 0);
    for (const key of Object.keys(base)) { if (now[key] < base[key]) base[key] = 0; c[key] = now[key] - base[key]; }
    return c;
  }
  const real = () => {
    const g = window.__game, c = window.skyChallenge;
    return !!g && onMap() && !quiet() && !c?.debug && !!c?.profile?.() && !window.skyHumanView?.firstPersonRun && !g.GAME?.mission;
  };

  const $ = id => document.getElementById(id);
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});
  const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const taskRows = rows => rows.map(row => `<li data-done="${!!row.done}"><i aria-hidden="true"></i><span>${esc(row.text)}</span><b>+${core.EARN.task}</b></li>`).join('');
  // 初めての人には、最初の 1 ランが終わるまで課題・スキルを見せない（最初の言葉は「夜明けまで、生き延びろ」1 つ）。
  const introduced = () => tree.runs >= 1 || flag === 'all';

  // ---- ホーム ----
  let button, card, dialog, picked = null;
  function paintHome() {
    if (!button) return;
    const can = tree.affordable().length > 0;
    button.hidden = card.hidden = !introduced();
    button.querySelector('b').textContent = String(tree.sp);
    button.classList.toggle('sk-can', can);
    if (introduced()) { tree.ensure(ctx()); card.querySelector('ul').innerHTML = taskRows(tree.tasks()); }
    // 難易度の下の 1 行のライフも、スキル「ライフ +1」を持っていれば 1 つ多く出す。
    for (const el of document.querySelectorAll('#homeDifficulty [data-lives]')) { const text = 'ライフ' + (+el.dataset.lives + (has('life') ? 1 : 0)); if (el.dataset.shown !== text) { el.dataset.shown = text; el.textContent = text; } }
    if (dialog && !dialog.hidden) paintDialog();
  }
  function paintDialog() {
    dialog.querySelector('.sk-sp b').textContent = String(tree.sp);
    for (const el of dialog.querySelectorAll('.sk-node')) {
      const id = el.dataset.id, why = tree.why(id);
      el.dataset.state = why === 'owned' ? 'owned' : why === '' ? 'open' : why === 'order' ? 'locked' : 'short';
      el.setAttribute('aria-pressed', String(id === picked));
    }
    const n = core.node(picked), detail = dialog.querySelector('.sk-detail');
    detail.hidden = !n; if (!n) return;
    const why = tree.why(n.id), buy = detail.querySelector('.sk-buy'), note = detail.querySelector('.sk-why');
    detail.querySelector('h3').textContent = n.name; detail.querySelector('p').textContent = n.note;
    buy.hidden = why === 'owned' || why === 'order'; buy.disabled = why !== '';
    buy.querySelector('b').textContent = String(n.cost);
    note.hidden = why === '' ; note.dataset.why = why;
    note.innerHTML = why === 'owned' ? '<span>解放済み</span>' : why === 'order' ? '<span>上のスキルを先に解放</span>' : why === 'cost' ? `<span>SPが足りない</span> <b>${n.cost - tree.sp}</b>` : '';
  }
  function openDialog() {
    if (!dialog) return;
    picked = tree.affordable()[0] || picked || core.NODES.find(n => !tree.owned(n.id))?.id || core.NODES[0].id;
    dialog.hidden = false; button.setAttribute('aria-expanded', 'true'); paintDialog();
    dialog.querySelector('.sk-close').focus({ preventScroll: true });
  }
  function closeDialog() { if (!dialog || dialog.hidden) return; dialog.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus({ preventScroll: true }); paintHome(); }
  function buildHome() {
    const actions = document.querySelector('#homeHero .home-heading-actions'), hero = $('homeHero');
    if (!actions || !hero || $('homeSkillButton')) return;
    button = make('button', { id: 'homeSkillButton', type: 'button' }, '<span>スキル</span><b>0</b><small>SP</small>');
    button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
    actions.prepend(button);
    card = make('aside', { id: 'homeTasks' }, '<h3>今回の課題</h3><ul></ul>');
    card.setAttribute('aria-label', '今回の課題');
    hero.append(card);
    dialog = make('div', { id: 'skillDialog', hidden: true });
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'skillTitle');
    const column = line => `<section class="sk-line" data-line="${line.id}"><h3>${esc(line.name)}</h3>${core.NODES.filter(n => n.line === line.id).map(n =>
      `<button type="button" class="sk-node" data-id="${n.id}"><span>${esc(n.name)}</span><em><b>${n.cost}</b><small>SP</small></em></button>`).join('')}</section>`;
    dialog.innerHTML = `<div class="sk-card"><header><h2 id="skillTitle">スキル</h2><p class="sk-sp"><b>0</b><small>SP</small></p><button type="button" class="sk-close">閉じる</button></header>
      <p class="sk-how">生き延びた10秒ごとに1 SP、課題1つで3 SP。やられても貯まる。</p>
      <div class="sk-lines">${core.LINES.map(column).join('')}</div>
      <footer class="sk-detail" hidden><div><h3></h3><p></p></div><p class="sk-why" hidden></p><button type="button" class="sk-buy"><span>解放する</span><em><b></b><small>SP</small></em></button></footer></div>`;
    hero.append(dialog);
    button.addEventListener('click', openDialog);
    dialog.querySelector('.sk-close').addEventListener('click', closeDialog);
    dialog.addEventListener('click', event => {
      if (event.target === dialog) { closeDialog(); return; }
      const nodeEl = event.target.closest?.('.sk-node');
      if (nodeEl) { picked = nodeEl.dataset.id; paintDialog(); return; }
      if (event.target.closest?.('.sk-buy') && picked) {
        const out = tree.buy(picked);
        if (out.ok) { const el = dialog.querySelector(`.sk-node[data-id="${picked}"]`); el.classList.remove('sk-got'); void el.offsetWidth; el.classList.add('sk-got'); }
        paintDialog(); paintHome();
      }
    });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeDialog(); } });
    new MutationObserver(() => { if ($('ovStart')?.hidden) closeDialog(); else paintHome(); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('sky-difficulty-change', paintHome);
    paintHome();
  }
  // 初めて解放できるようになったら、ホームで「スキル」を 1 回だけ照らす（難易度の解放・初回の案内が出ている間は待つ）。
  function spotlight() {
    if (tree.told('firstBuy') || !tree.affordable().length || !introduced()) return true;
    const g = window.__game;
    if (!g || g.mode !== 'menu' || $('ovStart')?.hidden || document.body.classList.contains('onb-open') || window.skyOnboarding?.dialogVisible) return false;
    if (window.skyFirstRunGuide?.visible || window.skyUnlock?.pending || !window.skyFirstRunGuide?.light) return false;
    if (document.getElementById('homeGoCover')) return false;   // 別のマップのページへ移る途中（home-focus.js の覆い）
    if (!button || !(button.getBoundingClientRect().width > 0) || (dialog && !dialog.hidden)) return false;
    if (!window.skyFirstRunGuide.light({ kind: 'skill', blocking: true, place: 'below', title: 'スキルを解放できる', body: '遊ぶたびにSPが貯まる。スキルを解放すると、次の夜が少し楽になる。', targets: () => [button] })) return false;
    tree.tell('firstBuy'); return true;
  }
  let spotPoll = 0;
  const watchSpot = () => { if (!spotPoll && !tree.told('firstBuy')) spotPoll = setInterval(() => { if (spotlight()) { clearInterval(spotPoll); spotPoll = 0; } }, 400); };

  // ---- プレイ中 ----
  let hud, lastT = 1e9, shownUntil = 0, noteUntil = 0, announced = new Set(), hudKey = '';
  function buildHud() {
    const host = $('hud'); if (!host || $('skillTaskHud')) return;
    hud = make('div', { id: 'skillTaskHud', hidden: true }, '<h3>今回の課題</h3><ul></ul><p class="sk-note" hidden><span>課題達成</span> <b></b></p>');
    hud.setAttribute('aria-live', 'polite');
    // 左上の表示の列（難易度・ライフ・操作の一言）の下に並べる：ほかの表示と重ならない。
    (document.querySelector('.hud-tl') || host).append(hud);
  }
  function startRun() {
    tree.ensure(ctx()); Object.assign(base, outside()); announced = new Set(); hudKey = '';
    shownUntil = introduced() ? performance.now() + 6000 : 0; noteUntil = 0;
  }
  function tick() {
    const g = window.__game; if (!g || !hud) return;
    const mode = g.mode, live = (mode === 'play' || mode === 'pause') && real();
    if (!live) { if (mode !== 'pause') lastT = 1e9; if (!hud.hidden) hud.hidden = true; return; }
    const t = +g.GAME?.t || 0;
    if (mode === 'play') { if (t < lastT - .5) startRun(); lastT = t; }
    const rows = tree.progress({ seconds: t, cleared: false, c: counters() }), now = performance.now();
    if (mode === 'play' && introduced()) for (const row of rows) {
      if (!row.done || announced.has(row.id)) continue;
      announced.add(row.id); noteUntil = now + 2600;
      hud.querySelector('.sk-note b').textContent = row.text;
    }
    // 一時停止の間は、得点の内訳の下に出す（HUD は一時停止で消えるので）。
    if (mode === 'pause' && introduced()) {
      let box = $('skillPauseTasks'); const anchor = $('unityScorePause');
      if (!box && anchor) { box = make('aside', { id: 'skillPauseTasks' }, '<h3>今回の課題</h3><ul></ul>'); anchor.after(box); }
      const pauseKey = rows.map(row => row.id + +row.done).join('');
      if (box && box.dataset.key !== pauseKey) { box.dataset.key = pauseKey; box.querySelector('ul').innerHTML = taskRows(rows); }
    }
    const list = introduced() && mode === 'play' && now < shownUntil, note = mode === 'play' && now < noteUntil;
    const key = `${list}|${note}|${rows.map(row => +row.done).join('')}|${hud.querySelector('.sk-note b').textContent}`;
    if (key === hudKey) return; hudKey = key;
    if (hud.nextElementSibling && hud.parentNode?.classList.contains('hud-tl')) hud.parentNode.append(hud);   // 後から足された列の下へ
    hud.hidden = !list && !note; hud.dataset.mode = list ? 'list' : 'note';
    hud.querySelector('h3').hidden = hud.querySelector('ul').hidden = !list;
    hud.querySelector('.sk-note').hidden = !note || list;
    if (list) hud.querySelector('ul').innerHTML = taskRows(rows);
  }

  // ---- リザルト ----
  let settled = null, lastRun = null;
  function resultBlock(summary) {
    const best = $('unityResultBest'); if (!best) return;
    let el = $('unityResultSkill');
    if (!el) { el = make('div', { id: 'unityResultSkill' }); (best.closest('.uc-points') || best.parentNode).append(el); }
    el.hidden = !summary; if (!summary) { el.innerHTML = ''; return; }
    const g = summary.gain;
    el.innerHTML = `<p class="sk-gain"><b>+${g.total}</b><small>SP</small><span class="sk-split"><span>生存</span> <i>${g.survival}</i>　<span>課題</span> <i>${g.tasks}</i></span></p>
      <ul class="sk-tasks">${taskRows(summary.results)}</ul>${summary.affordable.length ? '<p class="sk-can-buy"><span>スキルを解放できる</span></p>' : ''}`;
  }
  function settle(b, reason) {
    if (settled === b) return; settled = b;
    if (!real() || !b) { resultBlock(null); return; }
    // 始まりを見逃したラン（タブを隠していた等）でも、課題の枠は埋めてから数える。
    if (!tree.tasks().length) tree.ensure(ctx());
    const run = { seconds: +b.elapsed || 0, cleared: reason === 'time', c: counters() };
    const summary = tree.finish(run, ctx());
    lastRun = { gain: summary.gain, done: summary.results.filter(row => row.done).map(row => row.id), tasks: summary.results.map(row => row.id) };
    resultBlock(summary); paintHome(); watchSpot();
  }
  function hookResult() {
    const score = window.skyChallengeScore; if (!score || score.__skillHooked) return;
    const show = score.showResult;
    score.showResult = function (b, reason, ...rest) {
      const out = show.call(this, b, reason, ...rest);
      try { settle(b, reason); } catch (error) { console.warn('skill tree', error); }
      return out;
    };
    score.__skillHooked = true;
  }
  // プレイ記録の diagnostics.perf.skills に、そのランで持っていたスキルと課題を載せる（順位の計算には使わない）。
  function attachLog() {
    const perf = window.skyPerfTrace;
    if (!perf || perf.skillsAttached || typeof perf.snapshot !== 'function') return;
    try {
      const original = perf.snapshot.bind(perf);
      perf.snapshot = () => { const s = original(); return s && typeof s === 'object' ? { ...s, skills: { owned: core.NODES.filter(n => has(n.id)).map(n => n.id), tasks: tree.tasks().map(row => row.id) } } : s; };
      perf.skillsAttached = true;
    } catch { /* keep the original snapshot */ }
  }

  window.skySkills = {
    has, core, get sp() { return tree.sp; }, get runs() { return tree.runs; }, get tasks() { return tree.tasks(); }, get owned() { return tree.ownedIds(); },
    get affordable() { return tree.affordable(); }, get last() { return lastRun; }, why: tree.why, counters,
    buy(id) { const out = tree.buy(id); paintHome(); return out; }, paint: paintHome, open: openDialog, close: closeDialog,
  };
  document.addEventListener('DOMContentLoaded', () => {
    if (!onMap() || quiet() || params.has('practice') || params.has('learn') || params.has('ownerReplay') || params.has('replay')) return;
    hookResult(); attachLog(); buildHome(); buildHud();
    setInterval(tick, 400); watchSpot();
  });
})();
