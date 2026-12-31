// Keep the existing game controls and listeners; only arrange the lobby.
// 2026-11-21: the home is one full-screen picture (a chase over the rooftops) with the title, one line, the start button
// and the difficulty tabs at the bottom left; Tips, Ranking and Settings sit at the top right. Everything else is small
// (best score, credits, privacy, language) or lives elsewhere (nickname → ranking, key guide → Tips and Settings).
(() => {
  if (window.skyPracticeMode || new URLSearchParams(location.search).has('practice')) return;
  const plate = document.querySelector('#ovStart .plate');
  if (!plate || document.getElementById('homeHero')) return;
  const $ = id => document.getElementById(id);
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});
  const canyon = location.pathname.endsWith('canyon.html');
  const temple = !!window.SKY_TEMPLE_MAP; // temple.html（暁鐘の寺）。SKY_CANYON_MAP も同じ物を指すので、先にこちらで見分ける
  const hero = make('div', { id: 'homeHero' });
  document.body.classList.add('sky-lobby');
  hero.dataset.map = temple ? 'temple' : canyon ? 'canyon' : 'old-town';

  // Background picture. 旧市街: four zombies reach from a high roof edge for a runner leaping out over the cloud sea toward
  // the castle (in-engine render of the current town, 2026-11-23; promo/README.md).
  const scene = make('div', { className: 'home-scene' });
  scene.setAttribute('aria-hidden', 'true');
  // 12/20：寺のホームは 12/13 から通らない（寺のページを直接開いたときだけ）ので、専用の絵（160 KB、pool/assets/lobby/）をやめ、マップ一覧の寺の止め絵を使う。
  scene.style.backgroundImage = temple ? `url('./assets/lobby/post/temple.webp?v=20261227-isles')` : canyon ? `url('./assets/lobby/canyon.svg')` : `url('./assets/lobby/old-town-chase.webp?v=20261227key')`;

  // 2026-12-27 (docs/HOME_PLACES_2026-12-27.md): the level decides the place (港町 → 密林 → 雲の城 → 星空, town-climb.js / star-world.js), so the
  // picture and the small name over the title follow the selected level. All four pictures are the same shot, so only the place changes.
  // The castle stays underneath (it is the first paint); the others are fetched when the page has settled, open levels only.
  const placeOf = !temple && !canyon ? window.skyHomePlace : null, placeUrls = window.skyBoot?.places || {};
  const PLACE_NAMES = { sea: '港町', ruins: '密林', castle: '雲の城', stars: '星空' };
  const placeName = make('p', { className: 'home-place', hidden: !placeOf?.climb });
  let place = 'castle', firstPlace = true;
  function showPlace(id) {
    if (!placeOf || !placeUrls[id]) return;
    if (placeName.textContent !== PLACE_NAMES[id] && placeName.dataset.place !== id) { placeName.textContent = PLACE_NAMES[id]; placeName.dataset.place = id; }
    if (id === place) return;
    place = id; hero.dataset.place = id;
    const quick = firstPlace || matchMedia('(prefers-reduced-motion: reduce)').matches; firstPlace = false;
    const picture = new Image(); picture.src = placeUrls[id];
    const put = () => {
      if (place !== id) return;   // another level was picked while this one was loading
      const old = [...scene.children], layer = make('i'); layer.style.backgroundImage = `url('${placeUrls[id]}')`;
      const done = () => { for (const el of old) el.remove(); };
      if (quick) { scene.append(layer); done(); return; }
      layer.className = 'home-scene-in'; layer.addEventListener('animationend', () => { layer.className = ''; done(); }, { once: true });
      scene.append(layer);
    };
    if (picture.decode) picture.decode().then(put, () => {}); else picture.onload = put;
  }
  function fetchPlaces() {
    if (!placeOf?.climb || navigator.connection?.saveData) return;
    for (const p of levels) if (!window.skyUnlock?.isOpen || window.skyUnlock.isOpen(p.id)) { const url = placeUrls[placeOf(p.id)]; if (url) new Image().src = url; }
  }

  // Top right: Ranking and Settings only.
  const top = make('header', { className: 'home-top' });
  const actions = make('div', { className: 'home-heading-actions' });
  const rankButton = make('button', { id: 'homeRankingButton', type: 'button' }, 'ランキング');
  rankButton.setAttribute('aria-haspopup', 'dialog'); rankButton.setAttribute('aria-expanded', 'false');
  const settings = make('button', { id: 'homeSettings', type: 'button' }, '設定');
  settings.addEventListener('click', () => $('bSettings')?.click());
  actions.append(rankButton, settings);

  // 2026-12-07 (docs/TONIGHT_POST_2026-12-07.md): each map in the list shows a short flight over it (about 8 s, no sound, looping),
  // filmed in the game with a moving camera: the whole place from the air, a pass through it at running height (under the
  // beams / through the torii), then the thing only that map has. It is a video and not a live 3D view because the town
  // behind the home is drawn 4 times a second on purpose (render-idle.js) and the other map lives on another page.
  // The still (the video's first frame) and the video are fetched when the list is first opened, never on the home's first
  // paint. Reduced motion or a data-saving connection: the still only. Retake: tools/home/post-flight.cjs -> post-video.py.
  // Top left: the map (2026-12-04). The default is 旧市街 (index.html, the page players land on); 変更 opens the list and
  // moves to the chosen map's page. The choice is not remembered: opening the game again starts in 旧市街.
  // 暁鐘の寺 is a trial map: its runs are kept on the device only (no ranking yet, run-records.js / ranking.js).
  const goOn = new URLSearchParams(location.search).get('mapGo') !== '0';
  const pageUrl = page => {
    const next = new URL(page, location.href), q = new URLSearchParams(location.search);
    for (const key of ['lang', 'dev', 'cameraTrial', 'districts', 'mapGo', 'vault', 'gapTrick', 'gapFar', 'bigLeap', 'gapAuto', 'gapRush', 'nearVoice', 'strike', 'strikeSet', 'strikeLook', 'line', 'east', 'kicks', 'kickFoot', 'valley', 'ascent', 'cross', 'hall', 'taki', 'climb', 'runCapture']) if (q.has(key)) next.searchParams.set(key, q.get(key));   // gapTrick：12/24 マップを選ぶ・ホームへ戻ると試作のスイッチが落ちて、本人の実機の確認が切のまま遊ばれていた
    return next;
  };
  // The cover while a page loads (or while leaving for another page): the picture, where you are going, a bar
  // (boot-cover.js, 2026-12-25; it used to be a black page with the map's name). The bar follows the steps that have really
  // finished (files, start-readiness.js, shader-load.js, then home-warm.js), so it never runs ahead; it only moves forward.
  let cover = null;
  const levelName = () => window.skyChallenge?.levels?.find(p => p.id === window.skyChallenge.id)?.name || '';
  // Leaving: shown at once on this page, and again as the first thing on the next one (translated words travel with it).
  const moveTo = url => window.skyPageRelease ? window.skyPageRelease.go(url) : location.assign(url);   // 12/30 前のページを残さない（page-release.js）
  const showCover = words => { cover = window.skyBoot.leave(words); };
  const toMap = m => ({ kicker: levelName(), title: m.name, line: BOOT_LINE, map: m.id });
  const BOOT_LINE = window.skyDawn?.themed || temple ? '夜明けまで、生き延びろ。' : '';
  function progress(value, label) {
    if (!cover) return;
    window.skyBoot.at(value);
    const line = cover.querySelector('small'); if (label && line.textContent !== label) line.textContent = label;
  }
  const STEPS = [['人物を読み込み中…', .2], ['銃を読み込み中…', .35], ['ゲームを準備中…', .5], ['ゾンビを読み込み中…', .62], ['演出を読み込み中…', .72]];
  function readinessProgress() {
    const state = window.skyStartReadiness?.state;
    if (!state) return;
    if (state.phase === 'ready') { progress(.8, 'ゲームを準備中…'); return; }
    const step = STEPS.find(([message]) => message === state.message);
    if (step) progress(step[1], step[0]);
  }
  const hideCover = () => { if (cover) cover.hidden = true; document.documentElement.classList.remove('sky-go'); };
  // While the list is open (its flights are playing), the other map's page and the files only it uses are fetched
  // into the browser cache, so a tap does not wait on the network for them. Not on a data-saving connection.
  const prefetched = new Set();
  function prefetchPage(url) {
    if (prefetched.has(url.pathname) || navigator.connection?.saveData) return;
    prefetched.add(url.pathname);
    const have = new Set(performance.getEntriesByType('resource').map(e => e.name).concat([...document.scripts].map(x => x.src)));
    fetch(url.href, { credentials: 'same-origin' }).then(r => r.ok ? r.text() : '').then(html => {
      for (const [, ref] of html.matchAll(/(?:src|href)="(\.\/[^"#]+\.(?:js|css)(?:\?[^"]*)?)"/g)) {
        const file = new URL(ref, url).href;
        if (!have.has(file)) { have.add(file); fetch(file, { credentials: 'same-origin' }).catch(() => {}); }
      }
    }).catch(() => {});
  }
  function prefetchMaps() {
    if (!goOn) return;
    for (const m of MAPS) if (m !== here) { const url = pageUrl(m.page); url.searchParams.set('go', '1'); prefetchPage(url); }
  }
  // 2026-12-25: コツ (onboarding.js) holds the button to the 入門 course, which is another page as well.
  window.skyPrefetchCourse = () => { const url = pageUrl('canyon.html'); url.searchParams.set('learn', '1'); prefetchPage(url); };
  const MAPS = [
    { id: 'old-town', page: 'index.html', name: '旧市街', line: window.skyHomePlace?.climb ? '屋根と路地を跳び移る町。難易度で場所が変わる。' : '雲海の上の城塞の町。屋根と路地を跳び移る。' },
    { id: 'temple', page: 'temple.html', name: '暁鐘の寺', line: '回廊と五重塔の寺。鐘を撞いて追手を落とす。', trial: true },
  ];
  const here = MAPS.find(m => m.id === hero.dataset.map);
  // 12/23 結果の画面から、もう一方のマップで始める（difficulty-unlock.js の #unityNext）。一覧のタップと同じ道（?go=1）。
  // 記録の送信が始まってから移る（寺の「ホームへ」と同じ 0.4 秒）。難易度は呼ぶ側が先に保存しておく。
  window.skyMapGo = {
    on: goOn && !!here, name: id => MAPS.find(m => m.id === id)?.name || '', prefetch: () => prefetchMaps(),
    start(id) {
      const m = MAPS.find(x => x.id === id); if (!goOn || !here || !m || m === here) return false;
      const next = pageUrl(m.page); next.searchParams.set('go', '1');
      showCover(toMap(m)); setTimeout(() => moveTo(next.href), 400); return true;
    },
  };
  const mapButton = make('button', { id: 'homeMapButton', type: 'button' }, `<small>マップ</small><b>${here ? here.name : '岩壁渓谷'}</b><span>変更</span>`);
  mapButton.setAttribute('aria-haspopup', 'dialog'); mapButton.setAttribute('aria-expanded', 'false');
  const mapDialog = make('div', { id: 'homeMapDialog', hidden: true });
  mapDialog.setAttribute('role', 'dialog'); mapDialog.setAttribute('aria-modal', 'true'); mapDialog.setAttribute('aria-labelledby', 'homeMapTitle');
  const mapCard = make('div', { className: 'home-map-card' });
  const mapHead = make('header', { className: 'home-map-head' }, '<h2 id="homeMapTitle">マップを選ぶ</h2>');
  const POST_VERSION = '20261227-isles';
  const stillOnly = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
  const mapList = make('div', { className: 'home-map-list' });
  for (const m of MAPS) {
    const item = make('button', { type: 'button', className: 'home-map-item' },
      `<b>${m.name}</b>${m.trial ? '<small>試作</small>' : ''}${m === here ? '<em>選択中</em>' : ''}<strong class="home-map-go">このマップで始める</strong><span>${m.line}</span>`);
    item.dataset.map = m.id; if (m === here) item.setAttribute('aria-current', 'true');
    const post = make('i', { className: 'home-map-post' }); post.setAttribute('aria-hidden', 'true');
    const gone = el => { el.remove(); if (!post.children.length) post.hidden = true; }; // nothing arrived: the map is still chosen by its name and line
    const still = make('img', { alt: '', decoding: 'async', draggable: false });
    still.dataset.src = `./assets/lobby/post/${m.id}.webp?v=${POST_VERSION}`; still.addEventListener('error', () => gone(still));
    const film = make('video', { muted: true, defaultMuted: true, loop: true, playsInline: true, preload: 'none', disablePictureInPicture: true, tabIndex: -1 });
    for (const name of ['muted', 'playsinline', 'disableremoteplayback']) film.setAttribute(name, '');
    film.dataset.src = `./assets/lobby/post/${m.id}.mp4?v=${POST_VERSION}`; film.addEventListener('error', () => gone(film));
    film.addEventListener('playing', () => { post.dataset.playing = 'true'; });
    post.append(still, film); item.prepend(post);
    // 2026-12-13 (本人「選択画面タップでそのまま、そのコースでゲーム開始がいい」): a tap starts a run on that map. The same
    // map starts here; another map's page opens with ?go=1, loads behind a plain loading cover and starts by itself, so its
    // own home screen is never shown. `?mapGo=0` keeps the old behaviour (the list only switches the page).
    item.addEventListener('click', () => {
      // 12/21: open the sound inside this tap (the start itself can come later, when the page is ready)
      if (m === here) { closeMaps(); if (goOn) { window.skyAudioRecovery?.unlock('map-list'); startWhenReady(false); } return; }
      const next = pageUrl(m.page);
      if (goOn) next.searchParams.set('go', '1');
      showCover(toMap(m)); moveTo(next.href);
    });
    mapList.append(item);
  }
  const mapClose = make('button', { type: 'button', className: 'home-map-close' }, '閉じる');
  if (!goOn) for (const go of mapList.querySelectorAll('.home-map-go')) go.remove();
  mapHead.append(mapClose); mapCard.append(mapHead);
  mapCard.append(mapList); mapDialog.append(mapCard);
  // Opening the list fetches the stills and (unless motion is reduced) starts the flights; closing it stops them.
  const playPosts = () => { for (const el of mapList.querySelectorAll('.home-map-post img[data-src]')) { el.src = el.dataset.src; delete el.dataset.src; }
    for (const film of mapList.querySelectorAll('.home-map-post video')) { if (stillOnly()) continue;
      if (film.dataset.src) { film.src = film.dataset.src; delete film.dataset.src; }
      const going = film.play(); if (going?.catch) going.catch(() => {}); } }; // autoplay refused (e.g. Low Power Mode): the still stays
  const stopPosts = () => { for (const film of mapList.querySelectorAll('.home-map-post video')) film.pause(); };
  const openMaps = () => { if (window.__game && window.__game.mode !== 'menu') return; playPosts(); setTimeout(prefetchMaps, 600); mapDialog.hidden = false; mapButton.setAttribute('aria-expanded', 'true'); (mapList.querySelector('[aria-current]') || mapClose).focus({ preventScroll: true }); };
  function closeMaps() { if (mapDialog.hidden) return; stopPosts(); mapDialog.hidden = true; mapButton.setAttribute('aria-expanded', 'false'); mapButton.focus({ preventScroll: true }); }
  // 12/24: the words of the list take one to three lines a row (language, the device's own font), so the pictures get the height that is left:
  // measure the list with the pictures at their smallest, then share out the rest. Runs when the list appears and when the frame changes.
  const POST_MIN = 56;
  function fitPosts() {
    if (mapDialog.hidden) return;
    const posts = [...mapList.querySelectorAll('.home-map-post:not([hidden])')]; if (!posts.length) return;
    mapList.style.setProperty('--post-room', POST_MIN + 'px');
    const pad = getComputedStyle(mapDialog), room = mapDialog.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    const used = mapCard.scrollHeight + mapCard.offsetHeight - mapCard.clientHeight, rows = new Set(posts.map(el => Math.round(el.getBoundingClientRect().top))).size;
    mapList.style.setProperty('--post-room', Math.max(POST_MIN, Math.floor(POST_MIN + (room - used) / rows)) + 'px');
  }
  if (window.ResizeObserver) new ResizeObserver(fitPosts).observe(mapDialog);
  mapButton.addEventListener('click', openMaps); mapClose.addEventListener('click', closeMaps);
  mapDialog.addEventListener('click', event => { if (event.target === mapDialog) closeMaps(); });
  mapDialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeMaps(); } });
  new MutationObserver(() => { if ($('ovStart')?.hidden) closeMaps(); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });
  top.append(mapButton, actions); document.body.append(mapDialog);

  // Bottom left: title, one line, start, difficulty, small links.
  const main = make('section', { className: 'home-play', ariaLabel: '逃走の準備' });
  const heading = make('header', { className: 'home-heading' }, '<h1>空中回廊<span>追跡</span></h1>');
  // 2026-11-29 (dawn.js): the 2 minutes are the end of the night, and the difficulty is how deep the night is.
  // The story (docs/STORY_2026-11-29.md): each night one runner is dropped into the town of the dead and draws them until sunrise.
  // 2026-12-07: the headline is the same two lines as the first-visit card (onboarding.js), not the story's own word
  // 「夜番」 (a coined word that says nothing to someone who does not know the story yet). The story stays in what happens
  // (the plane, the bell, the helicopter), not in words.
  const dawn = window.skyDawn?.themed ? window.skyDawn : null;
  const copy = make('div', { className: 'home-scene-copy' }, `<h2>${dawn ? '夜明けまで、生き延びろ。' : '屋根を跳び、ゾンビから2分間逃げ切れ。'}</h2><p>${dawn ? '朝日が昇れば、ゾンビは動けない。それまで屋根を跳んで逃げ回れ。' : '跳ぶ。壁を走る。追跡を引き離す。'}</p>`);
  const difficulty = make('div', { id: 'homeDifficulty' });
  const selector = $('challengeDifficulty'); selector.hidden = true;
  const choices = make('div', { className: 'home-difficulty-choices', role: 'group', ariaLabel: '難易度' });
  const details = make('p', { className: 'home-difficulty-detail' });
  const levels = window.skyChallenge.levels.filter(p => p.id !== 'legacy');
  const LEVEL_FOR = { easy: '初見の人向け', normal: 'マップを覚えた人向け', hard: '追手を見て逃げ道を選べる人向け', extreme: 'ベテラン向け', mid: 'イージーを逃げ切った人向け' };
  for (const [index, p] of levels.entries()) {
    // 12/20 (difficulty-unlock.js): the top tier is the reward for clearing Hard on both maps, so it is a tab like the
    // others (no 試作 label; it scores like Hard, ×1.2, on the shared board).
    const button = make('button', { type: 'button' }, `<span>${p.name}</span>`);
    button.dataset.difficulty = p.id;
    if (dawn) button.dataset.night = p.id;
    button.addEventListener('click', () => {
      if (selector.disabled || window.__game.mode !== 'menu') return;
      selector.value = p.id; selector.dispatchEvent(new Event('change', { bubbles: true }));
    }); choices.append(button);
    // One line per level, built once (so the translator sees static text) and shown for the selected level.
    // 12/20 (本人「どのくらい難しいか一言で」): who the level is for, lives, score factor. The night names and the zombie
    // count are gone (flavour / a number nobody feels). The top tier scores like Hard (×1.2). The score stays the last span
    // (first-run-guide.js lights it).
    const line = make('span', {}, `<span class="home-level-for">${LEVEL_FOR[p.id] || ''}</span><span data-lives="${p.lives}">ライフ${p.lives}</span><span><em>スコア</em><b>×${(p.factor ?? (p.trial ? 1.2 : 1 + .1 * index)).toFixed(1)}</b></span>`);
    line.dataset.difficulty = p.id; line.hidden = true; details.append(line);
  }
  const bonus = $('challengeScoreBonus'); bonus.classList.add('home-sr-only');
  // 2026-11-23: the selected level's line and the best score share one row (the bottom-left block is five rows:
  // title, one line, start, difficulty, this row). Tips moved to the top right next to Ranking and Settings.
  const links = make('div', { className: 'home-links' });
  const meta = make('div', { className: 'home-meta' }); meta.append(details, links);
  difficulty.append(choices, meta, selector, bonus);
  const startButton = $('bStart');
  // Start once the page can: the start button is enabled, and (on a page opened from the list) the home-screen warm-up
  // (home-warm.js: zombie routing, weapon supplies, textures and shaders) has run, so the first seconds do not stutter.
  // 2026-12-13: only the zombie routing and the weapon supplies are waited for (they otherwise land in the start tap);
  // the shader warm-up is not (it never finished behind the cover and cost the full wait). At most 2.5 s after the page
  // is ready; after 40 s the cover goes and the home shows instead.
  // 12/21 (本人「BGM等が鳴らないバグある」): a page opened from the list has no user activation, and iOS counts no touch made
  // while the stick is held, so such a run stayed silent. Where the page may not make sound yet (audio-recovery.js needsTap:
  // phones, volume above 0), the finished cover waits for one tap; a tap on the cover while it loads is enough too.
  // 12/21: a computer that turns the view with the mouse needs one real click as well (a browser gives pointer lock only
  // from a gesture; without it the whole run would be right-button drag). The automatic camera needs none.
  const needsClick = () => !!window.matchMedia?.('(any-pointer: fine)').matches && !window.matchMedia('(any-pointer: coarse)').matches
    && window.skyFollowCamera?.manualLook !== false && !document.pointerLockElement;
  // The run after the 入門 course is Easy, or the level of someone who has cleared Easy (guided-intro.js picks it once the page is ready): do not start before it has.
  const learnedWait = new URLSearchParams(location.search).get('learned') === '1' ? 2500 : 0;
  function startWhenReady(warm) {
    const began = performance.now(); let readyAt = 0, waiting = false, begun = false;
    const sound = window.skyAudioRecovery;
    let asked = !warm || !sound?.autoplay;
    if (!asked) sound.autoplay().catch(() => {}).then(() => { asked = true; });
    const begin = () => { if (begun) return; begun = true; startButton.click(); setTimeout(() => { progress(1); hideCover(); }, waiting ? 0 : 500); };
    if (warm) cover?.addEventListener('click', event => { if (event.isTrusted && waiting) begin(); });   // the sound itself: boot-cover.js, on the same tap
    const tick = () => {
      if (window.__game?.mode && window.__game.mode !== 'menu') { progress(1); hideCover(); return; }
      const now = performance.now();
      if (now - began > 40000 || window.skyStartReadiness?.state?.phase === 'error') { hideCover(); return; }   // an error: the home has the words and the button to load again
      readinessProgress();
      if (!startButton.disabled && window.skyStartReadiness?.ready !== false) {
        readyAt ||= now;
        const st = window.skyHomeWarm?.stats;
        if (st?.routing) progress(.9);
        const warmed = (!warm || !st || st.supplies || now - readyAt > 2500)
          && (!learnedWait || window.skyLearnedLevel && window.skyChallenge?.id === window.skyLearnedLevel || now - readyAt > learnedWait);
        if (warmed && asked) {
          const click = needsClick();
          if (!warm || !cover || !(click || sound?.needsTap?.())) { progress(.97); begin(); return; }
          waiting = true; progress(1); cover.dataset.tap = 'true'; cover.removeAttribute('role');
          const tap = make('button', { id: 'homeGoTap', type: 'button' }, click ? 'クリックしてスタート' : 'タップしてスタート');
          cover.querySelector('.sb-box').append(tap); tap.focus({ preventScroll: true });
          return;
        }
      }
      setTimeout(tick, 100);
    };
    tick();
  }
  {
    const params = new URLSearchParams(location.search);
    if (goOn && params.get('go') === '1' && here) {
      params.delete('go');
      try { history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch {}
      cover = window.skyBoot.el || window.skyBoot.leave(toMap(here));
      // Opened by its address (no page before this one gave the words): the map's own name
      if (!cover.querySelector('p').textContent) window.skyBoot.say({ title: here.name, line: BOOT_LINE });
      startWhenReady(true);
    }
    // There is no home screen of its own for a map other than 旧市街 any more: 「ホームへ」 on the result and 「タイトルへ」
    // in the pause menu go back to 旧市街's home. The page's own handler runs first (the run is closed and its record
    // sent), then the page changes. 「もう一度逃げる」 stays on this map.
    if (goOn && here && here.page !== 'index.html') {
      for (const id of ['bMenu2', 'bMenu']) $(id)?.addEventListener('click', () => {
        showCover({ map: 'old-town' }); setTimeout(() => moveTo(pageUrl('index.html').href), 400);
      });
    }
  }
  heading.prepend(placeName);
  main.append(heading, copy, startButton, $('startReadyStatus'));
  for (const button of [...plate.querySelectorAll(':scope > [data-retry-start]')]) main.append(button);
  main.append(difficulty);
  // 12/20: the best score sits under the Ranking button, not in the difficulty row (it read as the selected level's best,
  // but Easy, Normal and Hard share one best).
  const best = $('bestLine');
  const rankWrap = make('div', { className: 'home-rank-wrap' }); rankButton.before(rankWrap); rankWrap.append(rankButton, best);

  // 12/27: a new best was saved but this line kept the old one until the page was loaded again; read it whenever the home comes back.
  new MutationObserver(() => { if (!$('ovStart').hidden) window.__skyInternals?.refreshChallengeBest?.(); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });

  // Bottom right: key guide (PC), credits, privacy, language, and the developer tab (?dev=1).
  const foot = make('footer', { className: 'home-foot' });
  // Keep the unfinished guided course in the collapsed development tab on the home screen.
  // Players reach the course from the first-visit card (onboarding.js) and from コツ.
  // The tab is shown only in developer mode (?dev=1, home-focus.css). The credits link must stay visible to players
  // (CC BY attribution), so it lives in its own footer slot instead of inside the tab (credits.js).
  const development = make('details', { id: 'homeDevelopment' });
  const footer = make('div', { id: 'homeFooter' });
  if (new URLSearchParams(location.search).get('dev') === '1') development.dataset.devUrl = '1';
  development.append(make('summary', {}, '開発用'));
  const developmentButton = make('button', { id: 'bGuidedIntro', type: 'button' }, '入門モードで遊ぶ');
  development.append(developmentButton);
  const syncDevelopment = () => { developmentButton.disabled = startButton.disabled; };
  new MutationObserver(syncDevelopment).observe(startButton, { attributes: true, attributeFilter: ['disabled'] });
  syncDevelopment();
  const controls = make('p', { className: 'home-controls' }, '<span class="home-controls-desktop"><kbd>W A S D</kbd> 移動　<kbd>マウス</kbd> 視点　<kbd>Space</kbd> ジャンプ　<kbd>Q</kbd>/<kbd>右クリック</kbd> 技（フック・爆破）　<kbd>E</kbd> スライド</span><span class="home-controls-touch">左ドラッグで移動 · 右ドラッグで視点 · ボタンでジャンプ</span>');
  const trial = new URLSearchParams(location.search).get('cameraTrial');
  {
    const originalControls = controls.innerHTML;
    const syncTrialControls = () => {
      const automatic = window.skyFollowCamera?.mode === 'after';
      const fixed = automatic && trial === 'fixed';
      controls.innerHTML = fixed ? '<span class="home-controls-desktop"><kbd>W A S D</kbd> 画面の方向へ移動　<kbd>Space</kbd> ジャンプ · 視点操作なし</span><span class="home-controls-touch">左スティックで画面の方向へ移動 · ボタンでジャンプ · 視点操作なし</span>' : originalControls;
      if (automatic && !fixed && window.skyFollowCamera.manualLook === false) controls.innerHTML = '<span class="home-controls-desktop">W/S：前後、A/D：旋回、Space：ジャンプ。カメラは自動。</span><span class="home-controls-touch">左側で移動 · ボタンでジャンプ · 視点は自動</span>';
    };
    new MutationObserver(syncTrialControls).observe(document.body, { attributes: true, attributeFilter: ['data-sky-camera-mode','data-sky-camera-look'] });
    syncTrialControls();
  }
  const footLinks = make('div', { className: 'home-foot-links' });
  footLinks.append(footer);
  if ($('langToggle')) footLinks.append($('langToggle'));
  foot.append(controls, footLinks, development);
  // Sending is always on and needs no notice. Only the comparison trials, which send nothing, say so.
  const notSent = ['follow','follow-legacy','follow-turn'].includes(trial) || (trial && ['localhost', '127.0.0.1'].includes(location.hostname));
  if (notSent) {
    const notice = make('p', { id: 'homeSendNotice' });
    notice.textContent = 'ローカル比較用の試作です。ランキング・プレイ記録は送信しません。';
    main.append(notice);
  }
  hero.append(scene, top, main, foot);
  plate.prepend(hero);

  // Ranking overlay (NIGHTLINE style); the nickname is edited from its header, next to the board it appears on.
  const rankSlot = make('section', { id: 'homeRanking', ariaLabel: 'ランキング' });
  // One card: the header stays put and only the list scrolls (a short phone screen keeps 閉じる and the tabs in view).
  const rankCard = make('div', { className: 'home-ranking-card' }); rankSlot.append(rankCard);
  const rankHead = make('div', { className: 'home-ranking-head' }, '<h2>ランキング<small></small></h2>');
  const more = make('details', { id: 'homeMore' });
  more.append(make('summary', {}, '開発者向け（?dev=1）'));
  const body = make('div', { className: 'homeMoreBody' }); more.append(body);
  const mainControls = new Set(main.children), linkControls = new Set(links.children);
  const rotFlip = $('rotFlip'); plate.insertBefore(rankSlot, rotFlip || null); plate.insertBefore(more, rotFlip || null);
  // The ranking module adds #titleRanking next to the (hidden) map switch, which sits in the fold: bring it out.
  const adoptRanking = () => {
    const box = $('titleRanking'); if (!box || box.parentElement === rankCard) return;
    rankCard.append(box);
    const where = box.querySelector('h3 small'), label = rankHead.querySelector('h2 small');
    if (where && label) label.textContent = where.textContent;
  };
  const sweep = () => {
    for (const child of [...plate.children]) if (![hero, rankSlot, more, rotFlip].includes(child)) body.append(child);
    adoptRanking();
  };
  sweep(); new MutationObserver(sweep).observe(plate, { childList: true });
  new MutationObserver(adoptRanking).observe(body, { childList: true, subtree: true });
  rankSlot.setAttribute('role', 'dialog'); rankSlot.setAttribute('aria-modal', 'true'); rankSlot.setAttribute('aria-label', 'ランキング'); rankSlot.hidden = true;
  const rankClose = make('button', { id: 'homeRankingClose', type: 'button', ariaLabel: 'ランキングを閉じる' }, '閉じる');
  // Nickname chip (like NIGHTLINE's racer chip): the name is visible beside the board and one tap edits it.
  const nameChip = make('button', { id: 'homeName', type: 'button' });
  const syncName = () => {
    const name = window.skyOnboarding?.name?.() || '';
    nameChip.innerHTML = name ? `<small>ニックネーム</small><b></b><i aria-hidden="true">✎</i>` : '<b><span class="home-name-long">ニックネームを決める</span><span class="home-name-short">ニックネーム</span></b><i aria-hidden="true">✎</i>';
    if (name) nameChip.querySelector('b').textContent = name;
    nameChip.setAttribute('aria-label', name ? `ニックネーム ${name}（変更する）` : 'ニックネームを決める');
  };
  nameChip.addEventListener('click', () => window.skyOnboarding?.open('name'));
  document.addEventListener('sky-name-change', syncName); syncName(); addEventListener('load', syncName);
  const rankTools = make('div', { className: 'home-ranking-tools' }); rankTools.append(nameChip, rankClose);
  rankHead.append(rankTools); rankCard.prepend(rankHead); adoptRanking();
  const openRanking = () => { rankSlot.hidden = false; rankButton.setAttribute('aria-expanded', 'true'); window.skyRanking?.refreshTitle?.(); rankClose.focus({ preventScroll: true }); };
  const closeRanking = () => { if (rankSlot.hidden) return; rankSlot.hidden = true; rankButton.setAttribute('aria-expanded', 'false'); rankButton.focus({ preventScroll: true }); };
  rankButton.addEventListener('click', openRanking); rankClose.addEventListener('click', closeRanking);
  rankSlot.addEventListener('click', event => { if (event.target === rankSlot) closeRanking(); });
  rankSlot.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); closeRanking(); return; }
    if (event.key !== 'Tab') return;
    const items = [...rankSlot.querySelectorAll('button:not([disabled]),select,a[href]')].filter(el => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  // The nickname dialog opens above the ranking; returning from it keeps the ranking open.
  new MutationObserver(() => { if ($('ovStart')?.hidden) closeRanking(); }).observe($('ovStart'), { attributes: true, attributeFilter: ['hidden'] });
  // Spot/ranking modules insert beside bestLine after the lobby has loaded.
  const adoptExtras = () => {
    for (const child of [...main.children]) if (!mainControls.has(child)) body.append(child);
    for (const child of [...links.children]) if (!linkControls.has(child) && child.id !== 'homeGuide') body.append(child);
    adoptRanking();
  };
  adoptExtras(); new MutationObserver(adoptExtras).observe(main, { childList: true }); new MutationObserver(adoptExtras).observe(links, { childList: true });
  function updateDifficulty() {
    for (const button of choices.children) {
      button.setAttribute('aria-pressed', String(button.dataset.difficulty === selector.value && !selector.disabled));
      button.disabled = selector.disabled;
    }
    for (const line of details.children) line.hidden = line.dataset.difficulty !== selector.value;
    if (placeOf) showPlace(placeOf(selector.value));
  }
  document.addEventListener('sky-difficulty-change', updateDifficulty);
  selector.addEventListener('change', updateDifficulty);
  updateDifficulty();
  if (placeOf?.climb) { const later = () => setTimeout(fetchPlaces, 1500); if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true }); }
  const fit = () => {
    hero.dataset.compact = String($('app').clientHeight < 500);
    hero.dataset.tiny = String($('app').clientHeight < 350);
    hero.dataset.narrow = String($('app').clientWidth < 620);
    hero.style.setProperty('--hero-w', $('app').clientWidth + 'px');   // held upright the frame is wider than the window (scaled), so vw is wrong
  };
  new ResizeObserver(fit).observe($('app')); fit();
  document.body.dataset.skyHomeFocus = 'true';
})();
