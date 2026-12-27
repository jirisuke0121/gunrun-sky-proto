// スキルポイント・課題・スキルツリーの画面とゲームへのつなぎ（2026-12-20、docs/SKILL_TREE_2026-12-20.md）。決まりは skill-tree-core.js。
//   ・ホーム：右上に「スキル」（文字だけ。解放できる物があるときだけ光る。SP の数はスキルの画面の中だけ）と、右下に「デイリーミッション」の札（12/21 その 3：3 つと ✓ と +3 SP。全部済んだら 1 行。押すと一覧）。
//   ・プレイ中：始まって 6 秒だけ課題を出し、達成した瞬間に 1 行（常時は出さない）。一時停止の間は出す。
//   ・リザルト：もらった SP が数え上がり、課題が 1 つずつ ✓、次のスキルまでの棒が伸びる（12/20 その 2：音と演出）。
//   ・リザルトの数え上げの後、新しく解放できる物が増えた回は、各系統の次の 1 個を並べて選ばせる（12/26、本人「解放できる状態になった時点で選択画面」）。?skillPick=0 で出さない。
//   ・音はすべて合成（ファイルを足さない）。ゲームの音量（設定の volume）に従う。動きを減らす設定では動かさず、最後の形だけ出す。
//   ・効果：各ファイルが `skySkills.has(id)` を読む（入門・練習場・記録の再生では false）。
//   ?skills=0＝効果なし／all＝全部持っている扱い／名前,名前＝その物だけ／reset＝端末の SP・解放・課題を消す。?sp=数＝SP をその数に（検査用）。どれも記録は channel:dev。
(() => {
  const core = window.skySkillCore; if (!core || typeof document === 'undefined') return;
  const art = window.skySkillArt;   // 12/20 その 3：カードの絵と効果の図（無くても動く）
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
    for (const key of ['slides', 'zips', 'hooks', 'wallruns', 'ropeSwings', 'blastLaunches', 'windowDives', 'leaps', 'rescues', 'weaponPickups', 'kills', 'decoys']) c[key] = Math.max(0, +st[key] || 0);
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
  const taskRows = rows => rows.map(row => `<li data-done="${!!row.done}"${row.earlier ? ' class="sk-earlier"' : ''}><i aria-hidden="true"></i><span>${esc(row.text)}</span><b>+${core.EARN.task}</b></li>`).join('');
  const bonusRow = done => `<li class="sk-bonus" data-done="${!!done}"><i aria-hidden="true"></i><span>全部達成ボーナス</span><b>+${core.EARN.bonus}</b></li>`;
  // 初めての人には、最初の 1 ランが終わるまで課題・スキルを見せない（最初の言葉は「夜明けまで、生き延びろ」1 つ）。
  const introduced = () => tree.runs >= 1 || flag === 'all';
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const restart = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  // ---- 音（合成） ----
  // ゲームの音の口（ページの Ut）が開いていればそこへ。ホームで最初に押した時はまだ無いので、自前の口を作る（音量は設定に合わせる）。
  let own = null;
  function voice() {
    const ut = window.__skyInternals?.Ut, volume = window.__skyInternals?.U?.volume ?? .7;
    if (!(volume > 0)) return null;
    if (ut?.ctx && ut.master) { if (ut.ctx.state === 'suspended') ut.ctx.resume?.().catch(() => {}); return ut.ctx.state === 'closed' ? null : { c: ut.ctx, out: ut.master }; }
    try {
      if (!own) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; const c = new A(), out = c.createGain(); out.connect(c.destination); own = { c, out }; }
      own.out.gain.value = volume; if (own.c.state === 'suspended') own.c.resume?.().catch(() => {});
      return own;
    } catch { return null; }
  }
  function note(v, at, freq, dur, level, type = 'triangle', slide = 0) {
    const o = v.c.createOscillator(), g = v.c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, at + dur);
    g.gain.setValueAtTime(1e-4, at); g.gain.exponentialRampToValueAtTime(level, at + .008); g.gain.exponentialRampToValueAtTime(1e-4, at + dur);
    o.connect(g); g.connect(v.out); o.onended = () => { o.disconnect(); g.disconnect(); }; o.start(at); o.stop(at + dur + .02);
  }
  const SFX = {
    // 数え上がる 1 つ（だんだん高く）
    tick(i = 0) { const v = voice(); if (!v) return; note(v, v.c.currentTime, 1180 * 2 ** (Math.min(i, 14) / 24), .05, .04); },
    // 課題 1 つ達成（3 音。i 番めほど少し高い）
    task(i = 0) { const v = voice(); if (!v) return; const t = v.c.currentTime, k = 2 ** (i * 2 / 12);
      [[0, 1047], [.06, 1319], [.12, 1568]].forEach(([d, f]) => note(v, t + d, f * k, .22, .085)); note(v, t + .12, 3136 * k, .35, .02, 'sine'); },
    // スキルを解放できるようになった（鐘）
    ready() { const v = voice(); if (!v) return; const t = v.c.currentTime;
      for (const [r, l, d] of [[1, .12, 1.1], [2, .05, .8], [2.76, .03, .6], [5.4, .012, .4]]) note(v, t, 1175 * r, d, l, 'sine'); },
    // 解放した（低い一打ち＋上がる和音＋きらめき）
    unlock() { const v = voice(); if (!v) return; const t = v.c.currentTime;
      note(v, t, 140, .32, .2, 'sine', .45);
      [523, 659, 784, 1047, 1319].forEach((f, i) => note(v, t + .04 + i * .055, f, .45, .075));
      [2093, 2637, 3136].forEach((f, i) => note(v, t + .3 + i * .05, f, .7, .018, 'sine')); },
    // 押せない
    deny() { const v = voice(); if (!v) return; const t = v.c.currentTime; note(v, t, 180, .14, .06, 'square', .7); note(v, t + .07, 150, .14, .05, 'square', .7); },
    // 選んだ
    pick() { const v = voice(); if (!v) return; note(v, v.c.currentTime, 1568, .06, .03); },
  };
  // 次に目指すスキル：段の順番が来ていて、まだ持っていない物のうち一番安い物。
  function nextGoal() {
    const open = core.NODES.filter(n => ['', 'cost'].includes(tree.why(n.id)));
    open.sort((x, y) => x.cost - y.cost || core.NODES.indexOf(x) - core.NODES.indexOf(y));
    return open[0] || null;
  }
  // 数を from から to へ動かす（一段ごとに each(値, 段)）。
  function roll(from, to, ms, each, done) {
    const steps = Math.max(1, Math.min(Math.abs(to - from), 14)), start = performance.now();
    let shown = -1;
    const frame = now => {
      const u = Math.min(1, (now - start) / ms), step = Math.round(u * steps);
      if (step !== shown) { shown = step; each(Math.round(from + (to - from) * step / steps), step); }
      if (u < 1) timers.push(requestAnimationFrame(frame)); else done?.();
    };
    timers.push(requestAnimationFrame(frame));
  }
  let timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const stopAll = () => { for (const id of timers) { clearTimeout(id); cancelAnimationFrame(id); } timers = []; };

  // ---- ホーム ----
  let button, taskButton, taskDialog, dialog, picked = null;
  function paintHome() {
    if (!button) return;
    const can = tree.affordable().length > 0;
    button.hidden = taskButton.hidden = !introduced();
    button.classList.toggle('sk-can', can);
    if (introduced()) {
      tree.ensure(ctx());
      paintCard();
      if (!taskDialog.hidden) paintTasks();
    }
    // 難易度の下の 1 行のライフも、スキル「ライフ +1」を持っていれば 1 つ多く出す。
    for (const el of document.querySelectorAll('#homeDifficulty [data-lives]')) { const text = 'ライフ' + (+el.dataset.lives + (has('life') ? 1 : 0)); if (el.dataset.shown !== text) { el.dataset.shown = text; el.textContent = text; } }
    if (dialog && !dialog.hidden) paintDialog();
  }
  // 右下の札：3 つの中身・✓・もらえる SP。全部済んだら見出しの 1 行だけにして、絵を隠さない。
  function paintCard() {
    const rows = tree.tasks(), done = rows.filter(row => row.done).length, key = rows.map(row => row.id + +row.done).join();
    if (taskButton.dataset.key === key) return; taskButton.dataset.key = key;
    const all = done === rows.length;
    taskButton.classList.toggle('sk-all', all);
    taskButton.innerHTML = `<span class="tk-head"><span>デイリーミッション</span>${all ? '<b><i aria-hidden="true">✓</i> <span>全部達成</span></b>' : `<b>${done} / ${rows.length}</b>`}</span>`
      + (all ? '' : rows.map(row => `<span class="tk-row" data-done="${!!row.done}"><i aria-hidden="true"></i><span>${esc(row.text)}</span><b>+${core.EARN.task} SP</b></span>`).join(''));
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
    detail.querySelector('h3').textContent = n.name; detail.querySelector('div > p').textContent = n.note;
    // 12/20 その 3：効果の図（skill-art.js）。選び直したときだけ差し替える（動きを頭から見せる。同じ物の塗り直しでは止めない）。
    const fig = detail.querySelector('.sk-art'), pic = art?.art(n.id) || '';
    if (fig && fig.dataset.id !== n.id) { fig.dataset.id = n.id; fig.innerHTML = pic; fig.hidden = !pic; }
    const [from, to, unit] = n.cmp || ['', '', ''], cmp = detail.querySelector('.sk-cmp');
    cmp.hidden = !n.cmp; cmp.dataset.owned = String(why === 'owned');
    cmp.querySelector('s').textContent = from; cmp.querySelector('b').textContent = to;
    cmp.querySelector('small').textContent = unit; cmp.querySelector('small').hidden = !unit;
    buy.hidden = why === 'owned' || why === 'order'; buy.setAttribute('aria-disabled', String(why !== '')); buy.classList.toggle('sk-off', why !== '');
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
  // ---- ホーム：デイリーミッションの一覧 ----
  function paintTasks() {
    const rows = tree.tasks(), key = rows.map(row => row.id + +row.done).join() + +tree.bonusDone;
    if (taskDialog.dataset.key === key) return; taskDialog.dataset.key = key;
    taskDialog.querySelector('ul').innerHTML = taskRows(rows) + bonusRow(tree.bonusDone);
  }
  function openTasks() {
    if (!taskDialog) return;
    tree.ensure(ctx()); taskDialog.hidden = false; taskButton.setAttribute('aria-expanded', 'true'); paintTasks();
    SFX.pick();
    taskDialog.querySelector('.sk-close').focus({ preventScroll: true });
  }
  function closeTasks() { if (!taskDialog || taskDialog.hidden) return; taskDialog.hidden = true; taskButton.setAttribute('aria-expanded', 'false'); taskButton.focus({ preventScroll: true }); paintHome(); }
  // 解放した瞬間の光の粒（12 個。見た目だけ）
  function burst(el) {
    if (!el || calm()) return;
    const box = make('i', { className: 'sk-burst' }); box.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 12; k++) { const dot = make('i'); dot.style.setProperty('--a', (k * 30 + (k % 2) * 12) + 'deg'); dot.style.setProperty('--d', (34 + (k % 3) * 14) + 'px'); box.append(dot); }
    el.append(box); later(900, () => box.remove());
  }
  function buildHome() {
    const actions = document.querySelector('#homeHero .home-heading-actions'), hero = $('homeHero'), foot = hero?.querySelector('.home-foot');
    if (!actions || !foot || $('homeSkillButton')) return;
    button = make('button', { id: 'homeSkillButton', type: 'button' }, '<span>スキル</span>');
    button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
    actions.prepend(button);
    taskButton = make('button', { id: 'homeTaskButton', type: 'button' });
    taskButton.setAttribute('aria-haspopup', 'dialog'); taskButton.setAttribute('aria-expanded', 'false');
    foot.prepend(taskButton);
    taskDialog = make('div', { id: 'taskDialog', hidden: true });
    taskDialog.setAttribute('role', 'dialog'); taskDialog.setAttribute('aria-modal', 'true'); taskDialog.setAttribute('aria-labelledby', 'taskTitle');
    taskDialog.innerHTML = `<div class="sk-card"><header><h2 id="taskTitle">デイリーミッション</h2><button type="button" class="sk-close">閉じる</button></header>
      <ul class="tk-list"></ul><p class="sk-how">毎日0時に入れ替わる</p></div>`;
    hero.append(taskDialog);
    taskButton.addEventListener('click', openTasks);
    taskDialog.querySelector('.sk-close').addEventListener('click', closeTasks);
    taskDialog.addEventListener('click', event => { if (event.target === taskDialog) closeTasks(); });
    taskDialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeTasks(); } });
    dialog = make('div', { id: 'skillDialog', hidden: true });
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'skillTitle');
    const ICON = {
      run: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="10" cy="2.6" r="1.7"/><path d="M6 6.2l3-1.2 2 2.6 2.4.6M9 5l-1.6 4.4 2.6 2.2-1 3.4M7.4 9.4L4.6 11 2 10.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      gear: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.4 1 3.6 9h4l-1.2 6 6-8.2H8.4z"/></svg>',
      gun: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 4.6h11.2l1.2 1V8H7.6l-.8 1.2H5.4l-.8 3.8H1.8l1.4-5.4H1z"/></svg>',
    };
    const column = line => `<section class="sk-line" data-line="${line.id}"><h3>${ICON[line.id]}<span>${esc(line.name)}</span></h3>${core.NODES.filter(n => n.line === line.id).map(n =>
      `<button type="button" class="sk-node" data-id="${n.id}">${art?.icon(n.id) || ''}<span>${esc(n.name)}</span><em><b>${n.cost}</b><small>SP</small></em></button>`).join('')}</section>`;
    dialog.innerHTML = `<div class="sk-card"><header><h2 id="skillTitle">スキル</h2><p class="sk-sp"><b>0</b><small>SP</small></p><button type="button" class="sk-close">閉じる</button></header>
      <p class="sk-how">✓のない難易度で生き延びた10秒ごとに1 SP（やられても貯まる）。デイリーミッション1つで3 SP、全部達成で+6。</p>
      <div class="sk-lines">${core.LINES.map(column).join('')}</div>
      <footer class="sk-detail" hidden><div><h3></h3><p></p></div><figure class="sk-art" aria-hidden="true" hidden></figure><p class="sk-cmp" hidden><s></s><i aria-hidden="true">→</i><b></b><small></small></p><p class="sk-why" hidden></p><button type="button" class="sk-buy"><span>解放する</span><em><b></b><small>SP</small></em></button></footer></div>`;
    hero.append(dialog);
    button.addEventListener('click', openDialog);
    dialog.querySelector('.sk-close').addEventListener('click', closeDialog);
    dialog.addEventListener('click', event => {
      if (event.target === dialog) { closeDialog(); return; }
      const nodeEl = event.target.closest?.('.sk-node');
      if (nodeEl) {
        picked = nodeEl.dataset.id; paintDialog();
        if (nodeEl.dataset.state === 'locked') { restart(nodeEl, 'sk-shake'); SFX.deny(); } else SFX.pick();
        return;
      }
      if (event.target.closest?.('.sk-buy') && picked) {
        const n = core.node(picked), el = dialog.querySelector(`.sk-node[data-id="${picked}"]`), before = tree.sp;
        const out = tree.buy(picked);
        if (!out.ok) { restart(dialog.querySelector('.sk-buy'), 'sk-shake'); restart(dialog.querySelector('.sk-why'), 'sk-shake'); SFX.deny(); return; }
        SFX.unlock(); paintDialog(); paintHome();
        restart(el, 'sk-got'); burst(el); restart(dialog.querySelector('.sk-cmp'), 'sk-got');
        // 残りの SP を数え下げる
        const pill = dialog.querySelector('.sk-sp b');
        if (!calm()) { pill.textContent = String(before); roll(before, out.sp, 420, value => { pill.textContent = String(value); }); }
        restart(dialog.querySelector('.sk-sp'), 'sk-bump');
        // 同じ系統の次の段：線が伸びて、押せるようになる
        const next = core.NODES.find(x => x.line === n.line && x.tier === n.tier + 1);
        const nextEl = next && dialog.querySelector(`.sk-node[data-id="${next.id}"]`);
        if (nextEl) { restart(nextEl, 'sk-wire'); later(calm() ? 0 : 420, () => restart(nextEl, 'sk-opened')); }
      }
    });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeDialog(); } });
    new MutationObserver(() => { if ($('ovStart')?.hidden) { closeDialog(); closeTasks(); } else paintHome(); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('sky-difficulty-change', paintHome);
    paintHome();
  }
  // 初めて解放できるようになったら、ホームで「スキル」を 1 回だけ照らす（難易度の解放・初回の案内が出ている間は待つ）。
  // 自動操作のブラウザ（検査・測定の道具）では出さない（開始ボタンを覆って、ホームへ戻る検査が止まる）。出して確かめるときは ?skillSpot=1。
  const spotOff = navigator.webdriver && params.get('skillSpot') !== '1';
  function spotlight() {
    if (spotOff || tree.told('firstBuy') || !tree.affordable().length || !introduced()) return true;
    const g = window.__game;
    if (!g || g.mode !== 'menu' || $('ovStart')?.hidden || document.body.classList.contains('onb-open') || window.skyOnboarding?.dialogVisible) return false;
    if (window.skyFirstRunGuide?.visible || window.skyUnlock?.pending || !window.skyFirstRunGuide?.light) return false;
    if (document.querySelector('#homeGoCover:not([hidden])')) return false;   // 別のマップのページへ移る途中（home-focus.js の覆い）
    if (!button || !(button.getBoundingClientRect().width > 0) || (dialog && !dialog.hidden) || (taskDialog && !taskDialog.hidden)) return false;
    if (!window.skyFirstRunGuide.light({ kind: 'skill', blocking: true, place: 'below', title: 'スキルを解放できる', body: 'SPが貯まった。スキルを解放すると、次の夜が少し楽になる。', targets: () => [button], ok: { label: 'スキルを選ぶ', run: openDialog } })) return false;
    tree.tell('firstBuy'); return true;
  }
  let spotPoll = 0;
  const watchSpot = () => { if (!spotPoll && !tree.told('firstBuy')) spotPoll = setInterval(() => { if (spotlight()) { clearInterval(spotPoll); spotPoll = 0; } }, 400); };

  // ---- リザルト：解放できるようになったら、その場で選ぶ（12/26） ----
  //   候補は各系統の次の 1 個（最大 3）。新しく解放できる物が増えた回だけ。はじめは何も選ばない＝続けて押しても勝手に SP を使わない。
  //   「あとで」なら SP は残る。結果の画面に出す物は 1 回に 1 つ：最初のスキルの贈り物・コツの図・名前の入力の回は、次の回にゆずる。
  //   自動操作のブラウザでは出さない（もう一度のボタンを覆って検査が止まる。確かめるときは ?skillPick=1）。
  const pickOff = params.get('skillPick') === '0' || (navigator.webdriver === true && params.get('skillPick') !== '1') || !!flag;
  let pickBox = null, pickId = '', pickOpenedAt = 0, pickRun = 0;
  const offers = () => core.NODES.filter(n => ['', 'cost'].includes(tree.why(n.id)));
  const fresh = () => tree.affordable().filter(id => !tree.told('pick:' + id));
  const pickShown = () => !!pickBox && !pickBox.hidden;
  // 図の中の名前（色の定義）を分ける：スキルの画面にも同じ絵があり、隠れた方の定義を読むと色が抜ける。
  const ownIds = (svg, tag) => svg.replace(/\bid="([^"]+)"/g, `id="${tag}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${tag}-$1)`).replace(/href="#([^"]+)"/g, `href="#${tag}-$1"`);
  function buildPick() {
    pickBox = make('div', { id: 'skillPick', hidden: true });
    pickBox.setAttribute('role', 'dialog'); pickBox.setAttribute('aria-modal', 'true'); pickBox.setAttribute('aria-labelledby', 'skillPickTitle');
    pickBox.innerHTML = `<div class="sk-card"><header><h2 id="skillPickTitle">スキルを解放できる</h2><p class="sk-sp"><b>0</b><small>SP</small></p></header>
      <div class="sp-cards"></div><p class="sp-note"></p><footer><button type="button" class="sp-later">あとで</button><button type="button" class="sk-buy" disabled><span>解放する</span><em hidden><b></b><small>SP</small></em></button></footer></div>`;
    document.body.append(pickBox);
    pickBox.addEventListener('click', event => {
      if (performance.now() - pickOpenedAt < 450) return;   // 出た瞬間の連打は数えない
      if (event.target.closest?.('.sp-later')) { SFX.pick(); closePick(); return; }
      const card = event.target.closest?.('.sp-card');
      if (card) { choose(card.dataset.id); return; }
      if (event.target.closest?.('.sk-buy') && pickId) buyPicked();
    });
  }
  function choose(id) {
    if (!pickBox || pickBox.dataset.got) return;
    const n = core.node(id), short = tree.why(id) === 'cost';
    for (const card of pickBox.querySelectorAll('.sp-card')) card.setAttribute('aria-pressed', String(card.dataset.id === id));
    pickBox.querySelector('.sp-note').textContent = n.note;
    pickId = short ? '' : id;
    const buy = pickBox.querySelector('.sk-buy'); buy.disabled = short;
    buy.querySelector('em').hidden = false; buy.querySelector('b').textContent = String(n.cost);
    if (short) SFX.deny(); else SFX.pick();
  }
  function buyPicked() {
    const id = pickId, out = tree.buy(id); if (!out.ok) return;
    pickId = ''; pickBox.dataset.got = id; SFX.unlock(); paintHome();
    pickBox.querySelector('.sk-sp b').textContent = String(out.sp);
    pickBox.querySelector('.sk-buy').disabled = true; pickBox.querySelector('.sk-buy span').textContent = '解放済み'; pickBox.querySelector('.sk-buy em').hidden = true;
    const card = pickBox.querySelector(`.sp-card[data-id="${id}"]`); card.dataset.state = 'owned'; burst(card);
    const next = document.querySelector('#unityResultSkill .sk-next'); if (next) next.hidden = true;
    const run = pickRun; setTimeout(() => { if (run === pickRun) closePick(); }, calm() ? 500 : 1100);
  }
  function openPick() {
    const card = $('unityResultCard');
    if (window.__game?.mode !== 'over' || !card || card.hidden || card.dataset.complete !== 'true') return false;
    if (window.skyFirstGift?.visible || card.dataset.tips === 'true' || window.skyOnboarding?.dialogVisible) return false;
    if (!fresh().length) return false;
    if (!pickBox) buildPick();
    const list = offers();
    pickId = ''; pickRun++; delete pickBox.dataset.got;
    pickBox.querySelector('.sk-sp b').textContent = String(tree.sp);
    pickBox.querySelector('.sp-note').textContent = '';
    const buy = pickBox.querySelector('.sk-buy'); buy.disabled = true; buy.querySelector('span').textContent = '解放する'; buy.querySelector('em').hidden = true;
    pickBox.querySelector('.sp-cards').innerHTML = list.map(n => { const short = tree.why(n.id) === 'cost';
      return `<button type="button" class="sp-card" data-id="${n.id}" data-state="${short ? 'short' : 'open'}" aria-pressed="false"><small>${esc(core.LINES.find(l => l.id === n.line).name)}</small><i class="sp-art">${ownIds(art?.art(n.id) || '', 'sp-' + n.id)}</i><b>${esc(n.name)}</b>${short
        ? `<em class="sp-short"><span>SPが足りない</span> <strong>${n.cost - tree.sp}</strong></em>` : `<em><strong>${n.cost}</strong> <small>SP</small></em>`}</button>`; }).join('');
    pickBox.hidden = false; pickOpenedAt = performance.now();
    for (const id of tree.affordable()) tree.tell('pick:' + id);
    tree.tell('firstBuy');   // ここで見たら、ホームで「スキル」を照らす案内はいらない
    pickBox.querySelector('.sp-later').focus({ preventScroll: true });
    SFX.ready();
    return true;
  }
  function closePick() {
    if (!pickShown()) return;
    pickBox.hidden = true; pickRun++; paintHome();
    const next = $('unityNext'), retry = next && !next.hidden ? next : $('unityRetry');
    if (window.__game?.mode === 'over') retry?.focus({ preventScroll: true });
  }
  // 開いている間は、結果の「もう一度」のキー（R・Enter・Space）を通さない。押しているボタンの決定はそのまま効く。
  addEventListener('keydown', event => {
    if (!pickShown()) return;
    if (event.code === 'Escape') closePick();
    if (['KeyR', 'Enter', 'Space', 'Escape'].includes(event.code)) event.stopImmediatePropagation();
    if (event.code === 'KeyR') event.preventDefault();
  }, true);

  // ---- プレイ中 ----
  let hud, lastT = 1e9, shownUntil = 0, noteUntil = 0, announced = new Set(), hudKey = '', popNote = false;
  function buildHud() {
    const host = $('hud'); if (!host || $('skillTaskHud')) return;
    hud = make('div', { id: 'skillTaskHud', hidden: true }, `<h3>デイリーミッション</h3><ul></ul><p class="sk-note" hidden><span>ミッション達成</span> <b></b> <em>+${core.EARN.task} SP</em></p>`);
    hud.setAttribute('aria-live', 'polite');
    // 左上の表示の列（難易度・ライフ・操作の一言）の下に並べる：ほかの表示と重ならない。
    (document.querySelector('.hud-tl') || host).append(hud);
  }
  function startRun() {
    tree.ensure(ctx()); Object.assign(base, outside()); announced = new Set(); hudKey = '';
    // 始まりの 6 秒に今日の課題。今日の分が全部済んでいれば出さない。
    shownUntil = introduced() && tree.left() > 0 ? performance.now() + 6000 : 0; noteUntil = 0;
  }
  // 結果の画面を通らずに終わったラン（一時停止から「ホームへ」「やり直す」・ページを閉じる）：達成と出した課題の分は払う（12/21。前は消えていた）。
  let unsettled = null;
  function bankRun() {
    const run = unsettled; unsettled = null;
    if (run && tree.bank(run)) { paintHome(); watchSpot(); }
  }
  function tick() {
    const g = window.__game; if (!g || !hud) return;
    if (pickShown() && g.mode !== 'over') closePick();
    const mode = g.mode, live = (mode === 'play' || mode === 'pause') && real();
    if (mode === 'menu') bankRun();
    if (!live) { if (mode !== 'pause') lastT = 1e9; if (!hud.hidden) hud.hidden = true; return; }
    const t = +g.GAME?.t || 0;
    if (mode === 'play') { if (t < lastT - .5) { stopAll(); bankRun(); startRun(); } lastT = t; }
    const run = { seconds: t, cleared: false, c: counters() }, rows = tree.progress(run), now = performance.now();
    if (introduced()) unsettled = run;
    if (mode === 'play' && introduced()) for (const row of rows) {
      if (!row.done || row.earlier || announced.has(row.id)) continue;
      announced.add(row.id); noteUntil = now + 2600;
      hud.querySelector('.sk-note b').textContent = row.text;
      SFX.task(announced.size - 1); popNote = true;
    }
    // 一時停止の間は、得点の内訳の下に出す（HUD は一時停止で消えるので）。
    if (mode === 'pause' && introduced()) {
      let box = $('skillPauseTasks'); const anchor = $('unityScorePause');
      if (!box && anchor) { box = make('aside', { id: 'skillPauseTasks' }, '<h3>デイリーミッション</h3><ul></ul>'); anchor.after(box); }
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
    if (popNote) restart(hud, 'sk-pop');
    popNote = false;
  }

  // ---- リザルト ----
  let settled = null, lastRun = null;
  // リザルト：数え上げ → 課題を 1 つずつ → 次のスキルまでの棒。動きを減らす設定では最後の形だけ。
  function resultBlock(summary) {
    const best = $('unityResultBest'); if (!best) return;
    let el = $('unityResultSkill');
    if (!el) { el = make('div', { id: 'unityResultSkill' }); (best.closest('.uc-points') || best.parentNode).append(el); }
    stopAll();
    el.hidden = !summary; if (!summary) { el.innerHTML = ''; return; }
    const g = summary.gain, before = summary.sp - g.total, goal = nextGoal();
    el.innerHTML = `<p class="sk-gain"><b>+0</b><small>SP</small>${summary.paid
        ? '<span class="sk-split">(<span>生存</span> <i>0</i> + <span>ミッション</span> <i>0</i>)</span>'
        : '<span class="sk-split">(<span>クリア済み：ミッションのみ</span>)</span>'}</p>
      <ul class="sk-tasks">${summary.results.map(row => row.earlier
        ? `<li data-done="true" class="sk-earlier sk-shown"><i aria-hidden="true"></i><span>${esc(row.text)}</span><b>+${core.EARN.task}</b></li>`
        : `<li data-done="false" data-will="${row.done}"><i aria-hidden="true"></i><span>${esc(row.text)}</span><b>+${core.EARN.task}</b></li>`).join('')}${g.bonus
        ? `<li class="sk-bonus" data-done="false" data-will="true" data-gain="${g.bonus}"><i aria-hidden="true"></i><span>全部達成ボーナス</span><b>+${g.bonus}</b></li>` : ''}</ul>
      ${goal ? `<div class="sk-next"><p class="sk-next-head"><span>次のスキル</span> <b></b></p><i class="sk-bar" aria-hidden="true"><u></u></i><p class="sk-next-n"><b>${before}</b><small> / ${goal.cost} SP</small></p><p class="sk-ready" hidden><span>解放できる！</span></p></div>`
        : '<p class="sk-all"><span>全スキル解放済み</span></p>'}`;
    if (goal) el.querySelector('.sk-next-head b').textContent = goal.name;
    // 前のランで済ませた課題は、最初から ✓（数えない・鳴らさない）。
    const gainEl = el.querySelector('.sk-gain b'), split = [...el.querySelectorAll('.sk-split i')], put = (i, value) => { if (split[i]) split[i].textContent = String(value); }, rows = [...el.querySelectorAll('.sk-tasks li:not(.sk-earlier)')];
    let got = 0, surv = 0;
    // 表示は「生存の分（数え上げ中）＋課題の分」。順番がずれても数字が戻らない。
    const show = () => {
      const value = surv + got;
      gainEl.textContent = '+' + value;
      if (!goal) return;
      const have = before + value;
      el.querySelector('.sk-next-n b').textContent = String(Math.min(have, goal.cost));
      el.querySelector('.sk-bar u').style.transform = `scaleX(${Math.min(1, have / goal.cost)})`;
    };
    const ready = (loud) => {
      if (!goal || before + g.total < goal.cost) return;
      const box = el.querySelector('.sk-next'); box.dataset.full = 'true';
      el.querySelector('.sk-ready').hidden = false; el.querySelector('.sk-next-n').hidden = true;
      if (loud) { restart(box, 'sk-pop'); SFX.ready(); }
    };
    if (calm()) {
      surv = g.survival; got = g.tasks; show(); put(0, g.survival); put(1, g.tasks);
      rows.forEach(li => { li.dataset.done = li.dataset.will; li.classList.add('sk-shown'); });
      ready(false); if (g.tasks) SFX.task(0); return;
    }
    show();
    // 結果の札が出そろってから（challenge-score.js の出し方：0.9 秒）。生存の数え上げ → 課題を 1 つずつ → 解放できるか。
    const tasks = () => {
      rows.forEach((li, i) => later(180 + i * 380, () => {
        li.classList.add('sk-shown');
        if (li.dataset.will !== 'true') return;
        li.dataset.done = 'true'; restart(li, 'sk-pop');
        got += +li.dataset.gain || core.EARN.task; show(); put(1, got);
        restart(gainEl, 'sk-bump'); SFX.task(i);
      }));
      later(180 + rows.length * 380 + 120, () => ready(before < (goal?.cost ?? Infinity)));
    };
    if (!g.survival) later(750, tasks);
    else later(750, () => roll(0, g.survival, Math.min(700, 120 + g.survival * 55), (value, step) => {
      surv = value; show(); put(0, value); if (step) SFX.tick(step);
    }, tasks));
  }
  function settle(b, reason, paid) {
    if (settled === b) return; settled = b; unsettled = null;
    if (!real() || !b) { resultBlock(null); return; }
    // 始まりを見逃したラン（タブを隠していた等）でも、課題の枠は埋めてから数える。
    if (!tree.tasks().length) tree.ensure(ctx());
    const run = { seconds: +b.elapsed || 0, cleared: reason === 'time', paid, c: counters() };
    const summary = tree.finish(run);
    lastRun = { gain: summary.gain, paid: summary.paid, done: summary.results.filter(row => row.done).map(row => row.id), tasks: summary.results.map(row => row.id) };
    window.skyFirstGift?.result(tree);   // 12/23 最初の 1 回：スキルを 1 つ渡す（「次のスキル」の棒より先に）
    resultBlock(summary); paintHome(); watchSpot();
    // 数え上げと課題が終わってから出す。先にもう一度を押した人には、次の回に。
    if (!pickOff) later(calm() ? 1200 : 750 + Math.min(700, 120 + summary.gain.survival * 55) + summary.results.length * 380 + 1100, openPick);
  }
  function hookResult() {
    const score = window.skyChallengeScore; if (!score || score.__skillHooked) return;
    const show = score.showResult;
    score.showResult = function (b, reason, ...rest) {
      // 逃げ切った印（difficulty-unlock.js）は show の中でも付くので、呼ぶ前に見る：初めて逃げ切ったランには SP が入る。
      const paid = !window.skyUnlock?.cleared?.(mapHere(), window.skyChallenge?.id);
      window.skyFirstGift?.hide();   // 前の結果の並びを戻してから：コツの図（tip-cards.js）が札の高さを測る
      const out = show.call(this, b, reason, ...rest);
      try { settle(b, reason, paid); } catch (error) { console.warn('skill tree', error); }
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
    buy(id) { const out = tree.buy(id); paintHome(); return out; }, paint: paintHome, open: openDialog, close: closeDialog, openTasks, closeTasks,
    sound(name) { SFX[name]?.(); },
  };
  document.addEventListener('DOMContentLoaded', () => {
    if (!onMap() || quiet() || params.has('practice') || params.has('learn') || params.has('ownerReplay') || params.has('replay')) return;
    hookResult(); attachLog(); buildHome(); buildHud();
    setInterval(tick, 400); watchSpot();
    // 別のタブ・「戻る」で開き直した前のページは、古い SP を持ったまま上書きしていた（12/21）。端末の保存を読み直す。
    addEventListener('pagehide', bankRun);
    addEventListener('pageshow', event => { if (event.persisted) { tree.reload(); paintHome(); } });
    addEventListener('storage', event => { if (event.key === core.SAVE || event.key === null) { tree.reload(); paintHome(); } });
  });
})();
