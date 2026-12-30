// 壁を 1 回蹴る道（?kicks=1）を「輪が出たらジャンプ」だけで通す走者。opt：spot・at（始めの所 [x, y, z]）・aim（向ける先 [x, z] の並び）・delay()・skip（押さない技）・mash（連打）
window.WALL_KICK_RUN = function (opt) {
  const g = window.__game, c = g.P, K = g.keys, S = window.skyWallKicks, L = S.list[opt.spot], delay = opt.delay || (() => .15), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', leg = 0, still = 0, tail = 0; const marks = [], P = { marks, done: null, presses: 0 }, aim = opt.aim || [];
  const name = () => S.active ? { land: '離した', wall: S.active.t < S.active.p.T0 ? '壁へ' : '壁', kick: '蹴る', leap: '跳ぶ', miss: '離れた' }[S.active.id] : window.skySwing?.active ? '鉄棒' : c.state !== 'normal' ? c.state : c.swingFlight ? '飛び' : c.onGround ? '走り' : '宙';
  // opt.lag：技の間は指を離し、着いて lag 秒で倒し直す人（9＝離したまま）。一度見えた輪には、消えても反応の秒で押す
  let offT = 9, began = false; const thumb = () => { const busy = S.active || began && window.skySwing?.active; offT = busy ? 0 : offT + 1 / 60; if (S.active) began = true; K.KeyW = opt.lag == null || !began || !busy && offT >= opt.lag; };
  P.start = () => [...opt.at, aim[0] ? yawTo(aim[0][0] - opt.at[0], aim[0][1] - opt.at[2]) : 0];
  P.tick = () => { if (P.done) return; i++; if (up && --up === 0) key('keyup'); thumb(); const p = c.pos;
    if (leg < aim.length && Math.hypot(aim[leg][0] - p.x, aim[leg][1] - p.z) < (aim[leg][2] || 1.1)) leg++; if (!S.active && leg < aim.length && !window.skySwing?.active) c.yaw = yawTo(aim[leg][0] - p.x, aim[leg][1] - p.z);
    if (L.lean && opt.lean !== false && window.skySwing?.active && [L.bar, L.after].includes(window.skySwing.active.bar.id)) { const d = window.skySwing.active.direction; c.yaw = yawTo(d[0] + L.lean[0], d[1] + L.lean[1]); }   // 12/29：壁の側へ斜めに倒して離す（lean: false で、まっすぐのまま）
    const barNow = window.skySwing?.active, other = barNow && ![L.bar, L.after].includes(barNow.bar.id);
    if (opt.mash) { if (i % 8 === 0) { key('keydown'); up = 3; P.presses++; } } else { const id = (L.link || L.twin) && P.base && S.stats[opt.spot].kick > P.base.kick ? null : S.next() /* 谷くぐりの壁（link）：この場所の 1 回だけを見るので、続きは押さない */, k = id && [].concat(id).join('.'), on = S.ready && (id || !(L.link || L.twin)) || other && !barNow.want; if (opt.lag != null && began) { if (on && !wait) wait = { n: k || 'bar', t: delay(k) }; if (wait && !up && (wait.t -= 1 / 60) <= 0) { if (!(id && opt.skip === id[1])) { key('keydown'); up = 3; P.presses++; if (!on) (P.dark ||= []).push(wait.n); } wait = null; } } else if (on && !up) { const n = k || 'bar'; if (!wait || wait.n !== n) wait = { n, t: other ? opt.barDelay ?? .35 : delay(k) }; else if ((wait.t -= 1 / 60) <= 0 && !(id && opt.skip === id[1])) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!on) wait = null;
      if (opt.jumpAt && c.onGround && !P.jumped && Math.hypot(opt.jumpAt[0] - p.x, opt.jumpAt[1] - p.z) < .7) { P.jumped = true; key('keydown'); up = 3; } }
    const n = name(); if (n !== was) { marks.push([n, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1)), +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]); was = n; }
    still = Math.hypot(c.vel.x, c.vel.z) < .4 && c.onGround ? still + 1 / 60 : 0; const last = L.leap && !L.link ? 'leap' : 'kick', st = S.stats[opt.spot]; if (P.base === undefined) P.base = { ...st };
    if (st[last] > P.base[last] && (!S.active || (L.link || L.twin) && (S.active.k !== opt.spot || S.active.id === 'leap'))) { if (++tail > (opt.tail ?? 20)) P.done = '着いた'; } else if (st.wall > P.base.wall && !S.active && c.onGround && still > (opt.lag == null ? .4 : 3) || st.kick === P.base.kick && st.wall > P.base.wall && c.onGround && !S.active) P.done = '× 降りた'; else if (i > 60 * (opt.max || 9)) P.done = '× 時間 ' + n; if (P.done) { P.sec = +(i / 60).toFixed(2); P.at = p.toArray().map(v => +v.toFixed(1)); key('keyup'); K.KeyW = false; } };
  return P;
};
// 場所ごとの入り方。[名前, 始めの所, 向ける先]
window.WALL_KICK_WAYS = {
  alley: [['鉄棒から', [-1, 4, 17], [[-30, 17]], { jumpAt: [-3.6, 17] }], ['台の上から', [-17, 4.2, 16.5], [[-14.6, 10.5]]], ['台のまんなかから', [-15.5, 4.2, 15], [[-14.6, 10.5]]], ['根もとで壁を向いて', [-14.9, 4.2, 10.95], [[-13, 10.7]]]],
  tower: [['柱の縁から', [33, 7, -0.6], [[35.6, -0.9], [37.7, -6.6]], { jumpAt: [35.95, -1.7] }], ['縁の東から', [36.2, 7, -0.1], [[37.5, -6.4]], { jumpAt: [36.5, -1.5] }], ['根もとで壁を向いて', [38, 7.4, -10.6], [[41, -9.8]]]],
  cliff: [['裏山の段から', [51, 4.6, -18.2], [[56.2, -10.8]]], ['裏山の上の段から', [51.5, 6.9, -21.1], [[56.2, -11]]], ['山の鳥居から', [48.2, 6, -4.8], [[48.2, -16.4, 1.6], [56.2, -10.8]], { jumpAt: [48.2, -7.4], max: 12 }]],
  bridge: [['屋上の東の縁へ', [10, 8, -5.1], [[17.4, -6.3]]], ['縁の手前から', [13, 8, -5.4], [[17.4, -6.3]]], ['樽の南から', [9.8, 8, -4.9], [[13.6, -5.2], [17.8, -6.3]]], ['根もとの坂から', [16.3, 8.5, -8.2], [[18, -5]]]],
  north: [['北の通りを東へ', [18.6, 0, -24], [[23.4, -23.6], [25.6, -19.5]]], ['壁の前から', [24.4, 0, -24.4], [[25.6, -19.5]]], ['通りの南の縁から', [22, 0, -22.9], [[25.6, -19.5]]]],
  valley: [['低い床のまんなかから', [16.8, -3.5, -11], [[20.3, -6.3]]], ['奥から', [15.4, -3.5, -12], [[20.3, -6.3]]], ['西の壁ぎわから', [15, -3.5, -10.6], [[20.3, -6.3]]], ['根もとで壁を向いて', [17.6, -3.5, -7.6], [[18.6, -3]]]],
  valleyBack: [['渡り廊下の下を西へ', [32.8, 0, -7.2], [[26.9, -6.3]]], ['戸口の前から', [30.6, 0, -7], [[26.9, -6.3]]], ['縁で壁を向いて', [29.3, 0, -6.8], [[27, -5.2]]]],
  window: [['壁へ向けて', [-16.6, 0, -3.6], [[-13.2, -4.2]]], ['路地を北へ来て壁へ', [-15.6, 0, 1.6], [[-15.6, -1.4], [-13.2, -3]]], ['奥から壁へ', [-16.6, 0, -6.9], [[-13.2, -7.3]]]],
};
