// つながる道（?line=1）を「輪が出たらジャンプ」だけで通す走者。向きは塔の口で西へ向けるだけで、あとはスティックを前へ倒したまま、カメラの向きに任せる。
//   opt.delay()：輪が出てから押すまでの秒（人の反応）。opt.skip：押さない技の名前（1 つ飛ばす）。marks：[区間, 秒, x, y, z, 速さ]
window.TOWN_LINE_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, off = !window.skyTownLine /* 前の町（検査で比べる）：滑るボタンで下りるだけ */, L = window.skyTownLine || { canDive: () => false }, M = window.skyLineMoves || { next: () => null }, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', air = 0; const marks = [], P = { marks, done: null, presses: 0, idle: 0 };
  P.start = () => [opt.x ?? 44.4, 14.4, opt.z ?? -8.6, yawTo(-1, 0)];
  const name = () => window.skyTowerTunnel.active() ? '筒' : L.dive ? '飛び込み' : L.flight ? '大飛び' : M.active ? { aerial: '塔の壁', whirl: '柱', tumble: '棟の連続' }[M.active.id] : skySwing.active ? { 'oldtown-high-bar-1': '大車輪', 'line-crane': '荷揚げの棒' }[skySwing.active.bar.id] || '鉄棒' : c.swingFlight ? '宙返り' : c.state === 'slide' ? '滑り' : c.onGround ? '走り' : c.state === 'normal' ? '宙' : c.state;
  // opt.watch：棟に追手がいたら止まって、合図が出て 0.2 秒ほどでかわす（人の反応）。無しだと、止まらず輪だけを見る
  let cue = 0;
  P.tick = () => { if (P.done) return; i++; if (up && --up === 0) key('keyup'); K.KeyW = true; const p = c.pos;
    if (p.x > 14 && !L.flight && !marks.some(m => m[0] === '大飛び')) c.yaw = yawTo(-6, (-8 - p.z) * .9);
    if (opt.mash) { if (i % 8 === 0 && p.x < 42.6) { key('keydown'); up = 3; P.presses++; } }   // 連打：0.13 秒おき
    if (off && c.state !== 'slide' && p.x > 20 && window.skySlopeSlide.canStart()) c.crouchPressed = true;
    const ridge = c.onGround && p.y > 14.5 && p.x < -36 && p.z > 1 && !M.active && !M.queued; if (ridge && window.skyParry?.tier) cue += 1 / 60; else cue = 0;
    if (opt.watch && ridge && M.next() !== 'tumble') { const go = P.dodge && !window.skyParry?.tier; if (go) c.yaw = yawTo(8, (3.7 - p.z) * 3); K.KeyW = !!go; if (cue > (opt.react ?? .2) && !up) { document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })) /* 1 回だけ届ける：key() は 2 か所へ送るので、かわしの判定では連打になる */; up = 3; P.presses++; P.dodge = (P.dodge || 0) + 1; cue = -9; } }
    const now = !opt.mash && L.ready, id = M.next() || (L.canDive() ? 'dive' : 'far'); if (now && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!now) wait = null;
    const n = name(); if (n !== was) { marks.push([n, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1)), +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]); was = n; } if (i > 60 && (n === '走り' || n === '宙')) P.idle += 1 / 60;
    const far = marks.some(m => m[0] === '大飛び'), end = w => { P.done = w; P.sec = +(i / 60).toFixed(2); key('keyup'); K.KeyW = false; };
    if (was === '筒') P.tube = true; if (P.tube && !far && c.onGround && p.y < 1 && p.x < -14) end('広場'); else if (far && marks.some(m => m[0] === '荷揚げの棒') && (c.onGround || p.y < 9.6) && p.y > 7.9 && p.x > -14.3) end('終点'); else if (far && c.onGround && p.y < 9 && p.x < 0) end('× 下に落ちた ' + marks.at(-2)?.[0]); else if (i > 60 * 26) end('× 時間 ' + n); };
  return P;
};
