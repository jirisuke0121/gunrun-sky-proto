// iPhone のホーム画面アプリ（iOS 27）で、画面は正しいのにタップの判定だけが時計の帯の高さ（縦のときの上の余白。47〜62 px）だけ
// 下へずれ、ボタンが押せなくなる不具合の対策（2026-12-25、docs/TOUCH_ALIGN_2026-12-25.md）。端末を回すと直る。iOS が見えない所で
// ページをその高さだけ巻いたままにするため（scrollY は 0 と答えることがある）。
//   1. heal  … ページを原点へ巻き戻す（iOS に位置を送り直させる）。向き・大きさが変わった後と、ずれたタップを見つけたとき。
//   2. 補正  … ずれている間のタップを、見えている場所のボタンへ届け直す。ずれは 1 回ごとのタップで確かめる（決め打ちにしない）。
// 遊びの決まりは変えない。`?touchAlign=0` で前、`?touchAlign=47` は検査用（ずれの高さを指定）。viewport-runtime.js のすぐ後に読む。
(() => {
  const param = new URLSearchParams(location.search).get('touchAlign');
  const nav = navigator, ios = /iP(hone|od|ad)/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (param === '0' || !(ios || +param > 0)) return;
  const root = document.documentElement, vv = window.visualViewport;
  const ACTION = { tJump: 1, tFire: 1, tSlide: 1 }, CENTRE = 18, KEEP = 4000, PRESSABLE = 'button,a[href],input,select,textarea,summary,label,[role="button"],[role="tab"]';
  const stats = { shift: 0, votes: 0, sent: 0, locks: 0, clears: 0, heals: 0, seen: null };
  let locked = false, against = 0, pending = null, sure = false, quietClick = 0, busy = false, lastNudge = -9999;
  let touching = 0, wanted = false, stuck = 0;
  const live = new Map();

  // 横向きの左右の余白は、縦のときの上の余白（＝ずれの高さ）と同じ値。
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
  root.append(probe);
  let height = 0;
  function measure() {
    if (+param > 0) return height = +param;
    const s = getComputedStyle(probe), inset = Math.max(parseFloat(s.paddingLeft) || 0, parseFloat(s.paddingRight) || 0);
    return height = innerWidth > innerHeight && inset >= 20 ? inset : 0;
  }

  // ---- 1. 位置を戻す ----
  // 文字を入れている間（キーボードが画面をずらすのは正しい動き）は触らない。スライダーなどは数えない。
  const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.isContentEditable || (a.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test(a.type))); };
  const state = () => ({ top: Math.round(vv?.offsetTop || 0), page: Math.round(root.getBoundingClientRect().top), y: Math.round(scrollY), h: innerHeight, vh: Math.round(vv?.height || 0) });
  const moved = s => Math.abs(s.top) > 1 || Math.abs(s.page) > 1 || Math.abs(s.y) > 1;
  function heal(force) {
    if (force) wanted = true;
    if (busy || touching || typing() || (vv && vv.scale > 1.03)) return;
    const s = state();
    if (moved(s)) { stats.seen = s; stats.heals++; scrollTo(0, 0); sure = false; if (++stuck >= 2) wanted = true; } else stuck = 0;
    if (!wanted || performance.now() - lastNudge < 1500) return;
    wanted = false;
    // 原点にいると答える端末では scrollTo(0,0) が何もしないので、1 px だけ動かして戻す。
    lastNudge = performance.now(); busy = true; stats.heals++; if (!stats.seen) stats.seen = s;
    const old = root.style.height; root.style.height = 'calc(100% + 4px)';
    scrollTo(0, 1);
    requestAnimationFrame(() => { scrollTo(0, 0); root.style.height = old; busy = false; sure = false; });
  }
  let timers = [];
  function settle() {
    timers.forEach(clearTimeout);
    timers = [0, 120, 400, 900, 1800].map(ms => setTimeout(() => { measure(); heal(false); }, ms));
  }
  function turned() { locked = false; wanted = false; live.clear(); against = 0; pending = null; sure = false; stats.shift = 0; settle(); }
  addEventListener('orientationchange', turned); screen.orientation?.addEventListener('change', turned);
  addEventListener('resize', settle); vv?.addEventListener('resize', settle); addEventListener('pageshow', settle);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) settle(); });
  document.addEventListener('focusout', settle);   // 名前を入れるキーボードが閉じた後
  setInterval(() => { if (!document.hidden) heal(false); }, 2000);

  // ---- 2. 押した場所の補正 ----
  const pressable = el => { const b = el?.closest?.(PRESSABLE); return b && !b.disabled ? b : null; };
  const at = (x, y) => document.elementFromPoint(x, y);
  // 本編の丸いボタンは、中心のすぐ近くだけを「そこを押した」と数える（ボタンのすき間から始めた視点の動きを取らない）。
  function hit(x, y) {
    const button = pressable(at(x, y)); if (!button || !ACTION[button.id]) return button;
    const r = button.getBoundingClientRect();
    return Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2) <= CENTRE ? button : null;
  }
  function lock() { if (!locked) { locked = true; stats.locks++; stats.shift = height; } sure = true; against = 0; pending = null; }
  function unlock() { locked = false; stats.clears++; stats.shift = 0; sure = true; against = 0; pending = null; }
  // このタップを上へ直して届けるか。
  function judge(e) {
    if (!height) return false;
    const x = e.clientX, y = e.clientY, top = vv?.offsetTop || 0, bottom = top + (vv?.height || innerHeight);
    if (y > bottom + 2) { lock(); return true; }                       // 画面の外：ずれていなければ起こらない
    if (y - height < top - 2) { if (locked) unlock(); return false; }  // ずれていれば、指が画面の上の外にあることになる
    const raw = pressable(e.target), rawHit = raw && hit(x, y), up = hit(x, y - height), above = pressable(at(x, y - height));
    if (up && !raw) {
      stats.votes++; const now = performance.now(), again = pending && pending.button === up && now - pending.t < KEEP;
      const action = !!ACTION[up.id];
      if (locked || again || (action && pending?.action && now - pending.t < KEEP)) lock(); else pending = { button: up, t: now, action };
      return locked || action;
    }
    if (raw && !above) {                                               // ずれていない証拠
      pending = null; if (!locked) return false;
      if (!sure) { if (rawHit) unlock(); return false; }               // 戻した直後は、見えたとおりに届ける
      if (rawHit && ++against >= 2) unlock();
    }
    return locked;
  }
  function send(target, type, e, d) {
    target.dispatchEvent(new PointerEvent(type, { pointerId: e.pointerId, pointerType: 'touch', isPrimary: e.isPrimary, width: e.width, height: e.height,
      pressure: e.pressure, clientX: e.clientX, clientY: e.clientY - d, screenX: e.screenX, screenY: e.screenY - d, button: type === 'pointermove' ? -1 : 0,
      buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1, bubbles: true, cancelable: true, composed: true, view: window }));
  }
  const mine = e => e.isTrusted && e.pointerType === 'touch';
  const stop = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  const options = { capture: true, passive: false };
  addEventListener('pointerdown', e => {
    if (!mine(e) || !judge(e)) return;
    const d = height, target = at(e.clientX, e.clientY - d); if (!target) return;
    stop(e); stats.sent++; live.set(e.pointerId, { target, d, x: e.clientX, y: e.clientY, far: 0 });
    send(target, 'pointerdown', e, d);
  }, options);
  addEventListener('pointermove', e => {
    const press = mine(e) && live.get(e.pointerId); if (!press) return;
    stop(e); press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y)); send(press.target, 'pointermove', e, press.d);
  }, options);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    const press = mine(e) && live.get(e.pointerId); if (!press) return;
    live.delete(e.pointerId); stop(e); send(press.target, type, e, press.d);
    quietClick = performance.now() + 500;
    const button = pressable(press.target);
    if (type === 'pointerup' && button && press.far < 20 && button.contains(at(e.clientX, e.clientY - press.d))) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(button.tagName)) button.focus();
      press.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: e.clientX, clientY: e.clientY - press.d }));
    }
    setTimeout(() => heal(true), 60);   // ずれそのものを戻す（指が残っていれば、全部離れてから）
  }, options);
  // 直して届けたタップの後に、iOS が下の別の場所へ送るクリックは捨てる。
  for (const type of ['mousedown', 'mouseup', 'click']) addEventListener(type, e => { if (e.isTrusted && performance.now() < quietClick) stop(e); }, options);
  for (const type of ['touchstart', 'touchend', 'touchcancel']) addEventListener(type, e => {
    touching = e.touches.length; if (!touching && wanted) setTimeout(() => heal(false), 60);
  }, { capture: true, passive: true });
  addEventListener('blur', () => { touching = 0; live.clear(); });

  measure(); settle();
  window.skyTouchAlign = { stats, heal, snapshot: () => ({ ...stats, height, on: locked, now: state(), app: nav.standalone === true }) };
})();
