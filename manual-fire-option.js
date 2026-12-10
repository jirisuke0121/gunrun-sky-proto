// 手動射撃（2026-12-06、docs/AUTO_FIRE_GATE_2026-12-06.md の「手動射撃」）。操作設定に選べるだけの項目。
//   * 既定：PC のマウス視点は手動射撃（12/10。ハンドガンも拾う物になったので、撃つのは自分の判断）。スマホ・かんたん操作は自動射撃
//     （auto-fire-gate.js で撃つ場面を絞った形）。保存は '1'＝手動／'0'＝自動。`?manualFire=0|1` でその訪問だけ変える。
//   * 出すのは、自分で視点を回す操作（PC のマウス視点・スマホの FPS 操作＝skyFollowCamera.mode 'before'）のときだけ。
//     かんたん操作・自動カメラに切り替えると、保存した選択に関係なく自動射撃に戻る（指が足りない・照準を自分で動かさない）。
//     ただし 12/10 から、スマホは画面の向きへ倒す操作のままでも選べる（照準は自動のままなので、要るのは右下のボタンだけ）。
//   * 選ぶと自動射撃を止める（U.autoFire=false。照準の自動は残す＝撃った弾は狙っている相手へ飛ぶ）。
//     PC は左クリック（もともとの手動射撃）、スマホは右下の射撃ボタン（#tFire。ジャンプガン用のボタンを射撃のアイコンで出す）。
//   * 入門コース・練習場では出さない。保存は gunrun-manual-fire-v1。ランキングの対象条件（ranked-rules.js）には入らない。
//   * プレイ記録の diagnostics.gun.manual に、手動で遊んだかが入る（auto-fire-gate.js）。
(() => {
  const game = window.__skyInternals, fc = window.skyFollowCamera;
  if (!game || document.getElementById('manualFireOption')) return;
  const KEY = 'gunrun-manual-fire-v1';
  const make = (tag, props = {}, html = '') => Object.assign(document.createElement(tag), props, html ? { innerHTML: html } : {});
  const box = make('div', { id: 'manualFireOption', className: 'manual-fire-option' });
  const label = make('label', { className: 'tg' });
  const input = make('input', { type: 'checkbox', id: 'manualFireToggle' });
  label.append(input, make('span', {}, '手動で撃つ'));
  box.append(label, make('p', { className: 'note' }, '自動射撃を止めて、自分で撃ちます。PCは左クリック、スマホは右下の射撃ボタン。照準は自動のままです。'));
  // 12/10: on a PC with the mouse view the default is the manual shot (left click; the aim stays automatic). The handgun is a
  // pickup now, so the shot is the player's to spend. A phone keeps the automatic shot unless it was switched on here.
  // The saved choice is '1' (manual) or '0' (automatic); nothing saved = the default. ?manualFire=0|1 overrides for a visit.
  // Automated browsers (tests, bench tools) keep the automatic shot unless ?manualFire=1, like the opening (paraglider-opening.js).
  let saved = !fc?.touchDevice && navigator.webdriver !== true;
  try {
    const stored = localStorage.getItem(KEY), query = new URLSearchParams(location.search).get('manualFire');
    if (query === '0' || query === '1') saved = query === '1';
    else if (stored === '1' || stored === '0') saved = stored === '1';
  } catch {}
  input.checked = saved;
  input.addEventListener('change', () => {
    saved = input.checked;
    try { localStorage.setItem(KEY, saved ? '1' : '0'); } catch {}
    apply();
  });
  const excluded = () => !!(window.skyGuidedMode || window.skyPracticeMode);
  const touch = () => !!fc?.touchDevice;
  // 12/10: a phone can choose it in the default screen-stick view too (the aim is automatic, so only the button is needed). The default
  // on a phone stays the automatic shot until it has been played on real phones (docs/START_UNARMED_2026-12-10.md).
  const allowed = () => !excluded() && (fc?.mode === 'before' || touch());
  const fire = document.getElementById('tFire');
  let active = null, shown = false;
  function apply() {
    box.hidden = !allowed();
    const on = saved && allowed();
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
    } else if (shown) { shown = false; fire.classList.remove('manual-fire-button'); }
  }
  const loop = () => { apply(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const style = make('style', { id: 'manualFireStyle' });
  // 射撃ボタンは文字（本体が毎フレーム「起爆」などを書く）を隠し、照準の絵だけを出す（言葉に頼らない）
  style.textContent = `
#app>.manual-fire-option,.manual-fire-option[hidden]{display:none}
#ovPause .manual-fire-option .note{margin:2px 0 0 30px;font-size:11px;line-height:1.4;color:#9fb0bd}
#tFire.manual-fire-button{font-size:0;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none' stroke='white' stroke-width='2.4'%3E%3Ccircle cx='16' cy='16' r='9'/%3E%3Cpath d='M16 2v8M16 22v8M2 16h8M22 16h8'/%3E%3Ccircle cx='16' cy='16' r='1.6' fill='white'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:center;background-size:46%}`;
  document.head.append(style);
  // true while the phone's fire button should be on screen (the page's HUD update reads it, so it does not hide the button again every frame)
  window.skyManualFire = { box, input, get active() { return !!active; }, get fireButton() { return !!active && touch() && game.U.gunOn && game.modeRef() === 'play' && (game.U.weapon | 0) !== 12; }, apply };
  // pause-focus.js が操作タブへ移すまでは置き場（#app の直下）に隠れている
  (document.getElementById('app') || document.body).append(box);
})();
