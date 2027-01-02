// First visit, modelled on NIGHTLINE's "first drive": no home screen and no form up front.
// A first-time player sees one short start card and is taken straight into the 入門 course
// (canyon.html?learn=1, guided-intro.js); the nickname is asked once after the first real run
// that follows it (skippable). Returning players never see the card; "コツ" on the home
// screen lists the moves with short demos (controls live in 操作設定). Nothing here awards score or changes the rules.
(() => {
  const params = new URLSearchParams(location.search);
  if (window.skyOwnerReplay || params.has('ownerReplay') || window.skyPracticeMode || params.has('practice')) return;
  const $ = id => document.getElementById(id);
  const hero = $('homeHero');
  if (!hero || $('onboarding')) return;
  const STORE = 'gunrun-onboarding-v1', NAME = 'gunrun-name';
  // Any of these means someone has played here before.
  const TRACES = [STORE, NAME, 'gunrun-run-history-v1', 'gunrun-run-outbox-v1', 'gunrun-sky-ghost-v1', 'gunrun-sky-ghost-rock-canyon-v1',
    'gunrun-challenge-difficulty-v1', 'gunrun-follow-camera-v1', 'gunrun-render-quality-v1'];
  const SPECIAL = ['learned', 'practice', 'oldtown_swing', 'dev', 'replay', 'qa'];
  const names = window.skyPlayerName;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
  if (params.get('onboarding') === 'reset') { try { TRACES.forEach(key => localStorage.removeItem(key)); } catch { /* storage unavailable */ } }
  const forced = ['1', 'reset'].includes(params.get('onboarding'));
  // Automated browsers (the existing bench scripts) skip the first-visit card unless it is asked for;
  // ?onboarding=auto applies the normal first-visit rule inside an automated browser (tests).
  const automated = navigator.webdriver === true && params.get('onboarding') !== 'auto';
  const traced = () => TRACES.some(key => Boolean(read(key)));
  // Without working storage the visit can never be remembered (e.g. a blocked third-party iframe), so the card would
  // reappear on every load: skip it there (the course stays reachable from コツ).
  const storageOk = (() => { try { localStorage.setItem('__sky_probe', '1'); localStorage.removeItem('__sky_probe'); return true; } catch { return false; } })();
  const first = forced || (!automated && storageOk && !SPECIAL.some(key => params.has(key)) && !window.skyDevMode && !traced());
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});
  // 12/06 (docs/FIRST_GOAL_2026-12-06.md): with the dawn theme the first words say what wins - stay alive until the sun
  // is up - not "2 minutes" (read as a time limit) and not "escape" (read as "find the exit"). The canyon (no dawn.js)
  // and ?dawn=0 keep the old wording.
  const dawn = !!window.skyDawn?.themed;
  const DAWN_LEAD = '夜明けまで、ゾンビから生き延びよう。自分で移動して逃げ道を選び、拾った銃で撃って逃げる時間を作ります。';
  const state = () => { try { return JSON.parse(read(STORE) || 'null') || {}; } catch { return {}; } };
  const saveState = patch => write(STORE, JSON.stringify({ at: new Date().toISOString(), ...state(), ...patch }));
  const savedName = () => { const value = read(NAME); return value ? names.normalize(value) : ''; };
  // The course opens once the game itself is ready to start (the same readiness as the home start button).
  const startButton = $('bStart');
  const courseReady = () => !!startButton && !startButton.disabled;
  const openCourse = () => window.skyGuidedCourse?.open();

  // ---- Dialog: 遊び方 (reopened from home) and the one-time nickname prompt ----
  const root = make('div', { id: 'onboarding', hidden: true });
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'onbTitle');
  root.innerHTML = `<div class="onb-card">
    <header><p class="onb-kicker">GUNRUN · PARKOUR SURVIVAL</p><h2 id="onbTitle">コツ</h2>
      <p class="onb-lead" data-for="again">${dawn ? DAWN_LEAD : '2分間、ゾンビから逃げ切ろう。自分で移動して逃げ道を選び、拾った銃で撃って逃げる時間を作ります。'}</p>
      <p class="onb-lead" data-for="name">ランキングに表示される名前です。あとからでも決められます。</p>
      <p class="onb-lead" data-for="need">ランキングに記録するため、ニックネームを決めてください。</p></header>
    <ol class="onb-steps">
      <li><b>走る・跳ぶ</b><span class="onb-pc"><kbd>W A S D</kbd> 移動　<kbd>Space</kbd> ジャンプ　<kbd>Q</kbd> 技（フック・爆破）　<kbd>E</kbd> スライド</span><span id="onbTouchMove" class="onb-touch">左側に指を置き、上へずらして押したまま前進。離すと停止。「ジャンプ」で跳ぶ</span></li>
      <li><b id="onbLookTitle">視点を回す</b><span id="onbPcLook" class="onb-pc"><kbd>マウス</kbd> で視点を動かす</span><span id="onbTouchLook" class="onb-touch"></span></li>
      <li><b>技で引き離す</b><span class="onb-pc">壁走り・縁つかみ・はしご・ジップラインに加えて、<kbd>Q</kbd> でフック</span><span class="onb-touch">壁走り・縁つかみ・はしご・ジップラインに加えて、画面の輪をタップでフック</span></li>
      <li><b>銃は拾って撃つ</b><span class="onb-pc">武器箱で銃を拾い、<kbd>クリック</kbd> で撃つ（照準は自動）。<kbd>1</kbd> の衝撃玉で周りのゾンビを吹き飛ばし、<kbd>2</kbd> の分身でおびき寄せます</span><span class="onb-touch">武器箱で銃を拾い、弾丸のボタンで撃つ（照準は自動）。「衝撃玉」ボタンで周りのゾンビを吹き飛ばせます</span></li>
    </ol>
    <section class="onb-tips" aria-label="コツ"><ul id="onbTipList" class="onb-tip-list"></ul>
      <div class="onb-tip-view"><div id="onbTipStage" class="onb-tip-stage"></div><ol id="onbTipCap" class="onb-tip-steps"></ol></div></section>
    <section class="onb-name"><label for="onbName">ニックネーム（ランキングに表示されます）</label>
      <input id="onbName" type="text" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="例：RUNNER">
      <p id="onbError" class="onb-error" role="alert"></p><small>2〜14文字の文字・数字・_・-。あとから変えられます。</small></section>
    <footer><button id="onbSave" type="button" class="onb-primary">保存する</button>
      <button id="onbIntro" type="button" class="onb-primary">入門モードで練習する</button>
      <button id="onbMain" type="button" class="onb-secondary">閉じる</button>
      <button id="onbSettings" type="button" class="onb-link">操作設定を開く</button></footer>
  </div>`;
  ($('app') || document.body).append(root);
  const input = $('onbName'), error = $('onbError');
  // 12/05: a mouse user clicks. Same touch test as the rest of the game (follow-camera.js), with a fallback before it loads.
  const touchUI = () => window.skyFollowCamera ? !!window.skyFollowCamera.touchDevice : matchMedia('(pointer: coarse)').matches;
  let mode = 'again';

  // Returns false (and shows why) when a typed name is not acceptable; an empty field is fine.
  function commitName() {
    const raw = input.value.trim();
    if (!raw) { error.textContent = ''; return true; }
    const name = names.normalize(raw);
    if (!name) { error.textContent = names.blocked(raw) ? names.BLOCKED : names.MESSAGE; input.setAttribute('aria-invalid', 'true'); input.focus(); return false; }
    input.removeAttribute('aria-invalid'); error.textContent = ''; input.value = name; write(NAME, name); document.dispatchEvent(new Event('sky-name-change')); return true;
  }
  // ---- コツ: tip list (left) + one looping demo (right). Orange dot = a move this player has not used yet. ----
  let tipPlayer = null, tipId = null;
  const unusedTips = () => { try { return window.skyTipUsage?.unused?.() || []; } catch { return []; } };
  function pickTip(id) {
    const tips = window.skyTips; if (!tips) return;
    tipId = id;
    $('onbTipList').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === id)));
    tipPlayer?.destroy();
    const stage = $('onbTipStage'); stage.textContent = ''; stage.parentElement.dataset.steps = tips.steps[id].length;   // 4 steps take a second row: onboarding.css makes the picture smaller
    const canvas = make('canvas', { className: 'onb-tip-canvas' }); stage.append(canvas);
    // 手順は 3 つとも出したまま、図がいま見せている所を光らせる（12/21。前は 1 行ずつ入れ替わり、読む前に消えた）
    const cap = $('onbTipCap'); cap.replaceChildren(...tips.steps[id].map(text => make('li', { textContent: text })));
    tipPlayer = tips.createPlayer(canvas, { onStep: (text, k) => [...cap.children].forEach((li, i) => li.classList.toggle('on', i === k)) });
    tipPlayer.show(id);
  }
  function buildTips() {
    const tips = window.skyTips, list = $('onbTipList'); if (!tips) return;
    const unused = unusedTips(); list.textContent = '';
    tips.ORDER.forEach(id => {
      const li = make('li'), b = make('button', { type: 'button' }, `<span class="onb-dot${unused.includes(id) ? ' on' : ''}" aria-hidden="true"></span><span>${tips.names[id]}</span>`);
      b.dataset.id = id; b.addEventListener('click', () => pickTip(id)); li.append(b); list.append(li);
    });
    pickTip(unused[0] || tips.ORDER[0]);
  }
  function stopTips() { tipPlayer?.destroy(); tipPlayer = null; $('onbTipStage').textContent = ''; }
  function syncIntro() {
    const ready = courseReady();
    $('onbIntro').disabled = !ready;
    $('onbIntro').textContent = ready ? '入門モードで練習する' : '読み込み中…';
  }
  // asked: the game opened it (the result of the third run, the start gate), not the player. Then a ready-made name is in the box, so
  // one tap goes on, and a phone's keyboard does not come up over the screen by itself (2026-12-25).
  function openDialog(kind, required = false, asked = required) {
    mode = root.dataset.mode = kind;
    if (required) root.dataset.required = '1'; else delete root.dataset.required;
    input.value = savedName() || (kind === 'name' && asked ? candidate() : ''); error.textContent = ''; input.removeAttribute('aria-invalid');
    $('onbSave').textContent = required ? 'この名前で始める' : asked ? 'この名前にする' : '保存する';
    $('onbTitle').textContent = kind === 'name' ? 'ニックネームを決めよう' : 'コツ';
    $('onbMain').textContent = kind === 'name' ? 'あとで' : '閉じる';
    const fixed = params.get('cameraTrial') === 'fixed' && window.skyFollowCamera?.mode === 'after';
    const automatic = window.skyFollowCamera?.mode === 'after' && window.skyFollowCamera.manualLook === false;
    $('onbLookTitle').textContent = fixed ? 'カメラは固定' : automatic ? 'カメラは自動' : '視点を回す';
    $('onbTouchMove').textContent = fixed ? '左側に指を置き、画面の進みたい方向へずらして押したまま移動。離すと停止。「ジャンプ」で跳ぶ' : '左側に指を置き、上へずらして押したまま前進。離すと停止。「ジャンプ」で跳ぶ';
    $('onbPcLook').innerHTML = fixed ? 'カメラの向きは固定です。視点操作はありません' : automatic ? 'カメラは進む向きへ自動で追従します。視点操作はありません' : '<kbd>マウス</kbd> で視点を動かす';
    $('onbTouchLook').textContent = fixed ? 'カメラの向きは固定です。右側で視点を回す操作はありません' : window.skyFollowCamera?.mode === 'after'
      ? automatic ? 'カメラは進む向きへ自動で追従します。視点操作はありません' : 'カメラは進む向きへ自動で回ります。右側で見回した後は、左の指を離して進む向きを選び直せます'
      : '画面の右側に指を置き、横へ動かして見回します。左側の移動と一緒に使えます';
    $('onbIntro').hidden = !window.skyGuidedCourse;
    root.hidden = false; document.body.classList.add('onb-open'); syncIntro();
    if (kind === 'name') { if (asked && touchUI()) $('onbSave').focus({ preventScroll: true }); else { input.focus({ preventScroll: true }); input.select(); } } else { buildTips(); $('onbMain').focus({ preventScroll: true }); }
  }
  function closeDialog() { stopTips(); root.hidden = true; document.body.classList.remove('onb-open'); }
  // ---- Name gate (2026-11-28, later since 2026-12-25) ----
  // A ranked run needs a nickname in the end, so the board does not fill with bare device tags. Until 12/25 the gate stood in
  // front of the second recorded run: 「もう一度」 after the very first result opened a form with one button and no way past it
  // (on Y8 222 players finished a first run, 90 a second). Now the result of the third run asks once (skippable, below), and
  // only the fifth start waits for a name - with a ready-made one in the box, so one tap goes on. Not in automated
  // browsers (the bench scripts) unless ?onboarding=auto or ?namegate=1, not in dev/qa/replay/practice.
  const GATE_RUNS = 4;   // recorded runs that need no name
  const candidate = () => { let name = state().suggested; if (!names.normalize(name)) { name = 'RUNNER' + String(Math.floor(1000 + Math.random() * 9000)); saveState({ suggested: name }); } return name; };
  const gateOn = storageOk && !window.skyDevMode && !['practice', 'oldtown_swing', 'dev', 'replay', 'qa'].some(key => params.has(key))
    && (navigator.webdriver !== true || params.get('onboarding') === 'auto' || params.get('namegate') === '1') && params.get('namegate') !== '0';
  const recorded = () => { try { return (JSON.parse(read('gunrun-run-history-v1') || '[]') || []).filter(row => row && row.state !== 'excluded').length; } catch { return 0; } };
  const needsName = () => gateOn && !savedName() && ['easy', 'normal', 'hard', 'extreme'].includes(window.skyChallenge?.id) && recorded() >= GATE_RUNS;
  let gated = null;
  document.addEventListener('click', event => {
    const button = event.target.closest?.('#bStart, #bRetry, #unityRetry');
    // A page that starts by itself behind its cover (?go=1: after the 入門 course, another map) is not held back: nobody has pressed anything here.
    if (!button || document.documentElement.classList.contains('sky-go') || !needsName()) return;
    event.preventDefault(); event.stopImmediatePropagation();
    gated = button; openDialog('name', true);
  }, true);
  $('onbSave').addEventListener('click', () => {
    if (!input.value.trim()) { error.textContent = '名前を入力してください'; input.focus(); return; }
    if (!commitName()) return;
    closeDialog();
    // A start that was held back for the name goes on now.
    const held = gated; gated = null; if (held && !needsName()) held.click();
  });
  $('onbIntro').addEventListener('click', () => { if (!commitName() || !courseReady()) return; closeDialog(); openCourse(); });
  $('onbMain').addEventListener('click', () => { if (root.dataset.required) return; if (mode === 'name' && !input.value.trim()) { closeDialog(); return; } if (commitName()) closeDialog(); });
  $('onbSettings').addEventListener('click', () => { if (!commitName()) return; closeDialog(); $('bSettings')?.click(); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); $(mode === 'name' ? 'onbSave' : 'onbIntro').click(); } });
  // 12/05: listen on the document. Focus stays on the button that opened the dialog (outside it), so a listener on the
  // dialog itself never heard Esc with a mouse user.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || root.hidden || root.dataset.required || event.repeat) return;
    event.preventDefault(); event.stopImmediatePropagation(); $('onbMain').click();
  }, true);
  if (startButton) new MutationObserver(syncIntro).observe(startButton, { attributes: true, attributeFilter: ['disabled'] });

  // Always reachable from the home screen: the tips (the nickname is edited from the name chip).
  const guide = make('button', { id: 'homeGuide', type: 'button' }, 'コツ');
  guide.addEventListener('click', () => { openDialog('again'); window.skyPrefetchCourse?.(); });
  (hero.querySelector('.home-heading-actions') || hero.querySelector('.home-links'))?.prepend(guide);

  // ---- First visit: one start card, then straight into the 入門 course ----
  let splash;
  const startLabel = () => touchUI() ? 'タップしてスタート' : 'クリックしてスタート';
  function showSplash() {
    splash = make('div', { id: 'onbSplash' });
    splash.setAttribute('role', 'dialog'); splash.setAttribute('aria-modal', 'true'); splash.setAttribute('aria-labelledby', 'onbSplashTitle');
    // Same full-screen picture as the home (2026-11-21): the first thing a new player sees is the chase, not a text box.
    splash.innerHTML = `<div class="onb-splash-scene" aria-hidden="true"></div><div class="onb-splash-card">
      <h1 id="onbSplashTitle">空中回廊<span>追跡</span></h1>
      <p class="onb-splash-intro">${dawn ? '夜明けまで、生き延びろ。' : 'ゾンビから2分間逃げろ。'}</p>
      <p class="onb-splash-sub">${dawn ? '朝日が昇れば、ゾンビは動けない。それまで屋根を跳んで逃げ回れ。' : '銃・アイテム・地形を駆使して、とにかく逃げ切れ。'}</p>
      <button id="onbStart" type="button" class="onb-start"><span id="onbStartLabel">${startLabel()}</span><span aria-hidden="true">❯❯</span></button>
      ${window.skyEntry?.mode === 'direct' ? '' : '<p class="onb-splash-note">入門は記録・ランキングに反映されません。</p>'}
    </div><div class="onb-lang"></div><a class="onb-privacy" href="./privacy.html" target="_blank" rel="noopener">プライバシーポリシー</a>`;
    splash.querySelector('.onb-splash-scene').style.backgroundImage = `url('./assets/lobby/old-town-chase.webp?v=20261227key')`;
    ($('app') || document.body).append(splash); document.body.classList.add('onb-open');
    const start = $('onbStart');
    const sync = () => { const ready = courseReady(); start.disabled = !ready; $('onbStartLabel').textContent = ready ? startLabel() : '読み込み中…'; };
    sync(); if (startButton) new MutationObserver(sync).observe(startButton, { attributes: true, attributeFilter: ['disabled'] });
    // 12/05: the language selector is shown on the card too (it otherwise appears only on the home screen, after the
    // 入門 course). home-focus.js moves it into the home footer when it loads, so take it once everything has run.
    let langHome = null;
    const adoptLang = () => {
      const lt = $('langToggle'), slot = splash?.querySelector('.onb-lang');
      if (!lt || !slot || !splash.isConnected || lt.parentElement === slot) return;
      langHome = lt.parentElement; slot.append(lt);
    };
    adoptLang(); setTimeout(adoptLang, 0); addEventListener('load', adoptLang, { once: true });
    start.addEventListener('click', () => {
      if (start.disabled) return;
      const lt = $('langToggle'); if (lt && langHome) langHome.append(lt);
      const direct = window.skyEntry?.mode === 'direct';   // 12/23 entry-flow.js：ページを移らずに本番イージー
      saveState({ phase: direct ? 'complete' : 'started' });
      splash.remove(); document.body.classList.remove('onb-open');
      if (!(direct && window.skyEntry.start())) openCourse();
    });
    start.focus({ preventScroll: true });
  }

  // 2026-11-14: the first visit starts with the 入門 course (canyon.html?learn=1), which ends in a real run
  // (index.html?learned=1). Ask for the nickname after that run's result instead (once; "あとで" skips it).
  document.addEventListener('sky-learned-result', () => {
    const due = () => { const current = state(); return current.phase === 'complete' && !current.namePrompted && !savedName(); };
    if (!due()) return;
    // 12/23: not over the skill picker (1st result, first-gift.js) or the コツ cards (2nd): the next result asks instead.
    // Whoever goes home first is asked by the name gate of the start button as before.
    setTimeout(() => {
      if (!due() || !root.hidden || window.__game?.mode !== 'over' || window.skyFirstGift?.visible || $('unityResultCard')?.dataset.tips === 'true') return;
      saveState({ namePrompted: true }); openDialog('name', false, true);
    }, 1600);
  });

  window.skyOnboarding = { first, open: openDialog, name: savedName, commitName,
    get splashVisible() { return !!splash?.isConnected; }, get dialogVisible() { return !root.hidden; } };
  if (first) showSplash();
})();
