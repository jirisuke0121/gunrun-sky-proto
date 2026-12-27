// Settings / pause screen, laid out for a landscape frame: header buttons on top, then a tab list on the
// left (操作 / 画面・音 / ルール・記録) and one pane at a time on the right, so nothing needs scrolling.
// The ~70 raw tuning sliders stay in setGrid under a developer-only tab (?dev=1).
// Only re-parents existing elements, so ids and listeners keep working.
(() => {
  const panel = document.getElementById('ovPause');
  const plate = panel?.querySelector('.plate');
  const grid = document.getElementById('setGrid');
  if (!plate || !grid || plate.dataset.pauseFocus) return;
  plate.dataset.pauseFocus = 'true';
  const $ = id => document.getElementById(id);
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});

  const keys = make('p', { className: 'note pauseKeys pauseKeysDesktop' }, '<b>目的</b> 夜明け（2分）まで生き延びる');
  // 12/05: every PC key in one place, in the 操作 tab where people look for it (it used to sit under ルール・記録 and
  // listed only 1・2). Same set and names as the controls picture shown after the 入門 choice (controls-guide.js).
  const kb = list => list.map(k => `<kbd>${k}</kbd>`).join('');
  const keyRow = (keysHtml, label) => `<li><span class="pk-keys">${keysHtml}</span><span>${label}</span></li>`;
  const pcKeys = make('div', { id: 'pauseKeyList', className: 'pauseKeyList pauseKeysDesktop' },
    '<h4>キー操作</h4><ul>' + [
      keyRow('<span class="keysBefore">' + kb(['W', 'A', 'S', 'D']) + '</span><span class="keysAfter">' + kb(['W', 'S']) + ' ' + kb(['A', 'D']) + '</span>',
        '<span class="keysBefore">移動</span><span class="keysAfter">前後・曲がる</span>'),
      keyRow(kb(['Space']), 'ジャンプ'),
      keyRow(kb(['左クリック']), '射撃（銃を拾ったら）'),
      keyRow(kb(['F']), 'ナイフ'),
      keyRow(kb(['Q']) + '/' + kb(['右クリック']), '技（フック・爆破）'),
      keyRow(kb(['E']), 'スライド'),
      keyRow(kb(['1']), '衝撃玉'),
      keyRow(kb(['2']), '分身'),
      keyRow(kb(['3']), '緊急退避'),
      keyRow(kb(['4']), 'ジャンプ弾'),
      keyRow(kb(['M']), '全体地図'),
      keyRow(kb(['Esc']), '一時停止・つづける'),
    ].join('') + '</ul><p class="pk-auto">照準とナイフは自動です</p>');
  const keysTouch = make('p', { className: 'note pauseKeys pauseKeysTouch' },
    '<b>目的</b> 夜明け（2分）まで生き延びる　<span class="keysAfter">左スティックで移動（視点は自動）、</span><span class="keysBefore">左ドラッグで移動、右ドラッグで視点、</span>「ジャンプ」で跳ぶ');

  const note = $('challengeSettingsNote');
  const resetButton = $('bReset');
  const toolsRow = resetButton?.closest('.row');
  const copyArea = $('copyArea');
  const chooser = window.skyControlStyle?.chooser({ compact: true });

  // ---- Shell: tab list + panes ----
  const defs = [
    { id: 'controls', label: '操作' },
    { id: 'display', label: '画面・音' },
    { id: 'rules', label: 'ルール・記録' },
    { id: 'advanced', label: 'くわしい調整', dev: true },
  ].filter(def => !def.dev || window.skyDevMode);
  const shell = make('div', { id: 'pauseShell', className: 'ps-shell' });
  const tabs = make('div', { id: 'pauseTabs', className: 'ps-tabs', role: 'tablist' });
  tabs.setAttribute('aria-label', '設定の分類'); tabs.setAttribute('aria-orientation', 'vertical');
  const paneBox = make('div', { className: 'ps-panes' });
  const panes = {}, tabButtons = {};
  for (const def of defs) {
    const tab = make('button', { type: 'button', className: 'ps-tab', id: `pauseTab_${def.id}`, role: 'tab' }, def.label);
    tab.setAttribute('aria-controls', `pausePane_${def.id}`);
    const pane = make('section', { id: `pausePane_${def.id}`, className: 'ps-pane', role: 'tabpanel' });
    pane.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => show(def.id));
    tabs.append(tab); paneBox.append(pane); panes[def.id] = pane; tabButtons[def.id] = tab;
  }
  tabs.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const ids = defs.map(def => def.id);
    const at = ids.indexOf(document.activeElement?.id.replace('pauseTab_', ''));
    const next = ids[(at + (event.key === 'ArrowDown' ? 1 : ids.length - 1)) % ids.length];
    show(next); tabButtons[next].focus();
  });
  function show(id) {
    for (const def of defs) {
      const on = def.id === id;
      panes[def.id].hidden = !on;
      tabButtons[def.id].setAttribute('aria-selected', String(on));
      tabButtons[def.id].tabIndex = on ? 0 : -1;
    }
    paneBox.scrollTop = 0;
  }
  shell.append(tabs, paneBox);
  const anchor = $('pauseRunStatus') || plate.querySelector(':scope > .row');
  if (anchor) anchor.after(shell); else plate.prepend(shell);
  show('controls');

  // ---- Fill the panes. Several of these are created later by other scripts, so this re-runs on changes. ----
  const place = (pane, list) => {
    list.filter(Boolean).forEach((el, i) => { if (pane.children[i] !== el) pane.insertBefore(el, pane.children[i] || null); });
  };
  // 12/27: the auto-aim label was one long line in brackets; a name and a note, like the options next to it.
  let aim = null;
  const aimOption = () => {
    const label = $('t_aimAuto')?.closest('label.tg'); if (!label || aim) return aim;
    aim = make('div', { id: 'aimAutoOption', className: 'first-person-option' });
    const words = [...label.childNodes].filter(node => node.nodeType === 3 && node.nodeValue.trim() || node.nodeType === 1 && !node.contains($('t_aimAuto')));
    for (const node of words) node.remove();
    label.append(make('span', { textContent: 'オートエイム' }));
    aim.append(label, make('p', { className: 'note', textContent: '近くの追手へ自動で狙いを合わせます。切ると、画面の中央を狙います。' }));
    return aim;
  };
  const adopt = () => {
    place(panes.controls, [
      chooser?.box,
      $('s_sensitivity')?.closest('.sl'),
      $('t_invertY')?.closest('label.tg'),
      aimOption(),
      $('t_autoFire')?.closest('label.tg'),
      $('autoLeapOption'), // 自動で跳び移る：入／切（gap-show.js）
      $('manualFireOption'), // 手動射撃（manual-fire-option.js）。視点を自分で回す操作のときだけ見える
      document.querySelector('.follow-camera-settings'), // the plain <select>; hidden by CSS, kept in sync by follow-camera.js
      pcKeys,
      $('sceneryOption'), // 旧市街の景色のおまけ（scenery-option.js）。旧市街のページだけ
      $('firstPersonOption'), // 一人称視点のおまけ（first-person-option.js）。操作タブの末尾に置く決まり（AGENTS.md）
    ]);
    place(panes.display, [
      $('s_volume')?.closest('.sl'),
      $('s_fov')?.closest('.sl'),
      $('s_renderScale')?.closest('.sl'),
      $('settingsRenderQuality')?.closest('.sky-quality-control') || $('settingsRenderQuality'),
      $('skyMapControls'),
    ]);
    place(panes.rules, [
      keys, keysTouch, note, $('ghostBest'), $('unityScorePause'),
      $('t_sendLog')?.closest('label.tg'),
      resetButton,
    ]);
    if (panes.advanced) place(panes.advanced, [grid, toolsRow && toolsRow !== resetButton ? toolsRow : null, copyArea]);
    else if (grid.parentElement !== plate) plate.append(grid); // keep setGrid in the page, hidden, for the scripts that read it
  };
  adopt();
  new MutationObserver(adopt).observe(panel, { childList: true, subtree: true });
  if (!panes.advanced) { grid.hidden = true; if (toolsRow) toolsRow.hidden = true; if (copyArea) copyArea.hidden = true; }
  document.body.dataset.skyPauseFocus = 'true';
})();
