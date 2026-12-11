// 手動射撃（2026-12-06 に操作設定の選択として作り、12/10 に自動射撃を廃止して唯一の撃ち方にした。docs/START_UNARMED_2026-12-10.md）。
//   * 本人（12/10）「自動射撃は廃止する。射撃なくても逃げることはできるから」。実際に遊ぶ人は、PC・スマホ・どの操作・入門コースでも手動：
//     PC は左クリック、スマホは右下の射撃ボタン（#tFire。弾丸の絵で出す）。照準は自動のまま（撃った弾は狙っている相手へ飛ぶ）。
//   * 設定の項目は無い（`#manualFireOption` は置き場だけ。隠したまま）。保存もしない。
//   * 自動操作のブラウザ（検査・測定の道具）は従来の自動射撃のまま（`?manualFire=1` で手動）。`?manualFire=0` はその訪問だけ自動射撃（開発用）。
//   * 自動のナイフは残す。練習場は自分で autoFire:false を決めているので触らない。
//   * 選ぶと U.autoFire=false。ランキングの対象条件（ranked-rules.js）には入らない。
//   * プレイ記録の diagnostics.gun.manual に、手動で遊んだかが入る（auto-fire-gate.js）。
(() => {
  const game = window.__skyInternals, fc = window.skyFollowCamera;
  if (!game || document.getElementById('manualFireOption')) return;
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});
  const box = make('div', { id: 'manualFireOption', className: 'manual-fire-option' });
  box.hidden = true;
  // 12/10：自動射撃は廃止（本人「射撃なくても逃げることはできるから」）。実際に遊ぶ人は、PC・スマホ・どの操作でも手動で撃つ
  //   （PC は左クリック、スマホは右下の射撃ボタン。照準だけ自動）。設定の項目は無い（box は置き場だけで隠したまま）。
  //   自動操作のブラウザ（検査・測定の道具）は従来の自動射撃のまま（`?manualFire=1` で手動）。`?manualFire=0` はその訪問だけ自動射撃（開発用）。
  const query = (() => { try { return new URLSearchParams(location.search).get('manualFire'); } catch { return null; } })();
  const manual = query === '0' ? false : query === '1' ? true : navigator.webdriver !== true;
  const input = { checked: manual, addEventListener() {}, dispatchEvent() {} };   // 古い検査が触る名前だけ残す
  // 練習場は自分で autoFire:false を決めている。入門コースも手動（入門に撃つ場面は無い）
  const excluded = () => !!window.skyPracticeMode;
  const touch = () => !!fc?.touchDevice;
  const allowed = () => !excluded();
  const fire = document.getElementById('tFire');
  let active = null, shown = false;
  function apply() {
    const on = manual && allowed();
    if (on !== active) {
      active = on;
      document.documentElement.classList.toggle('manual-fire', on);
      if (!excluded()) game.U.autoFire = !on;   // 保存はしない（Ua を呼ばない）。auto-fire-controls.js の既定 true はそのまま
    }
    // スマホの射撃ボタン：ジャンプガンを持っている間（武器 12）はジャンプガンの物なので触らない
    // 出したのがこのファイルのときだけ隠す（ほかの用途で出ているボタンには触らない）
    if (fire && (game.U.weapon | 0) !== 12) {
      const show = on && touch() && game.U.gunOn && game.modeRef() === 'play';
      if (show && !shown) { shown = true; fire.hidden = false; fire.classList.add('manual-fire-button'); }
      else if (!show && shown) { shown = false; fire.hidden = true; fire.classList.remove('manual-fire-button'); }
      // 装填も予備も 0（撃てない）の間は射撃ボタンを薄くする（押しても出ない）
      const dry = shown && (game.Et?.ammo | 0) <= 0 && (game.Et?.reloadT || 0) <= 0 && (game.U.reserveAmmo | 0) < 99 && (game.Et?.reserve | 0) <= 0;
      if (dry !== fire.classList.contains('manual-fire-dry')) fire.classList.toggle('manual-fire-dry', dry);
    } else if (shown) { shown = false; fire.classList.remove('manual-fire-button', 'manual-fire-dry'); }
  }
  const loop = () => { apply(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const style = make('style', { id: 'manualFireStyle' });
  // 射撃ボタンは文字（本体が毎フレーム「起爆」などを書く）を隠し、弾丸の絵だけを出す（言葉に頼らない。照準の的は「狙う」に見えるので使わない）。
  // 12/10 夜（本人「弾丸のボタン、違和感ある」）：touch-controls.css の html.touch #tFire{font-size:11px} のほうが強く、絵の上に
  //   「起爆」が出ていた → !important で消す。置き場も、廃止した自動射撃の切り替え（#tAutoFire）の横のままで、
  //   宙に浮いて残弾の箱（minimap.css が横へ寄せる）と重なっていた → 射撃・ナイフのボタンはジャンプの真上、残弾の箱はその左（スライドの真上）。
  style.textContent = `
#app>.manual-fire-option,.manual-fire-option[hidden]{display:none}
#ovPause .manual-fire-option .note{margin:2px 0 0 30px;font-size:11px;line-height:1.4;color:#9fb0bd}
html.touch.manual-fire #tFire{right:calc(var(--touch-right) + (var(--touch-main) - var(--touch-secondary)) / 2)!important;bottom:calc(var(--touch-bottom) + var(--touch-main) + var(--touch-gap))!important;width:var(--touch-secondary)!important;height:var(--touch-secondary)!important}
html.touch.manual-fire #hud .ammo{right:calc(var(--touch-right) + var(--touch-main) + var(--touch-gap))!important;top:auto!important;bottom:calc(var(--touch-bottom) + var(--touch-main) + var(--touch-gap) + (var(--touch-secondary) - 40px) / 2)!important}
#tFire.manual-fire-button.manual-fire-dry{opacity:.4}
#tFire.manual-fire-button{font-size:0!important;background-image:url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%20fill='white'%3E%3Cg%20transform='rotate%2840%2016%2016%29'%3E%3Cpath%20d='M16%202.5C19.2%204.6%2021.2%208.6%2021.2%2013.2H10.8C10.8%208.6%2012.8%204.6%2016%202.5Z'/%3E%3Crect%20x='10.8'%20y='14.6'%20width='10.4'%20height='11.4'%20rx='1'/%3E%3Crect%20x='9.2'%20y='27.2'%20width='13.6'%20height='2.8'%20rx='1.2'/%3E%3C/g%3E%3C/svg%3E");background-repeat:no-repeat;background-position:center;background-size:52%}`;
  document.head.append(style);
  // true while the phone's fire button should be on screen (the page's HUD update reads it, so it does not hide the button again every frame)
  window.skyManualFire = { box, input, manual, get active() { return !!active; }, get fireButton() { return !!active && touch() && game.U.gunOn && game.modeRef() === 'play' && (game.U.weapon | 0) !== 12; }, apply };
  // pause-focus.js が操作タブへ移すまでは置き場（#app の直下）に隠れている
  (document.getElementById('app') || document.body).append(box);
})();
