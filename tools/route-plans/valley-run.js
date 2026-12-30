// 谷くぐりを「輪が出たらジャンプ」だけで通す走者。opt：at（始め）・aim・delay()・skip（押さない所 '場所.技'）・mash（連打）・hold（スティック。false で倒さない）・lag（技の間は指を離し、着いて何秒で倒し直すか。9＝離したまま。一度見えた輪には、消えても反応の秒で押す＝人の押し方。消えていた押しは P.dark）
window.VALLEY_RUN = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, S = window.skyWallKicks, L = window.skyTownLine, delay = opt.delay || (() => .15), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  let i = 0, up = 0, wait = null, was = '', still = 0, far = false, off = 0; const marks = [], at = opt.at || [6, 8, -5], P = { marks, done: null, presses: 0, low: 99, dark: [] }, f0 = g.stats.falls || 0;
  const name = () => S.active ? S.active.k + '.' + S.active.id : L.dive ? '飛び込み' : c.state === 'slide' ? '滑り台' : L.flight ? '大飛び' : c.onGround ? '走り' : '宙';
  const walls = () => Object.values(S.stats).reduce((a, s) => a + s.wall, 0), w0 = walls();
  P.start = () => { const to = opt.aim || [13.4, -5.2]; // 樽（11.5, −6.5）のふたの下へ入らない線
    return [...at, Math.atan2(-(to[0] - at[0]), -(to[1] - at[2]))]; };
  P.tick = () => { if (P.done) return; i++; if (up && --up === 0) key('keyup'); K.KeyW = opt.hold !== false || i < 60; const p = c.pos, n = name(); if (opt.lag != null && walls() > w0) { off = S.active || c.state === 'wallrun' ? 0 : off + 1 / 60; K.KeyW = off > opt.lag; } if (walls() === w0 && !S.active) { const to = opt.aim || (p.x > 12 ? [17.4, -6.3] : [13.4, -5.2]); c.yaw = Math.atan2(-(to[0] - p.x), -(to[1] - p.z)); } P.low = Math.min(P.low, p.y);
    if (opt.mash) { if (i % 8 === 0) { key('keydown'); up = 3; P.presses++; } } else { const id = S.next(), k = id ? id[1] === 'dive' ? 'dive' : id.join('.') : L.canDive?.() ? 'dive' : null, on = k && (S.ready || k === 'dive'); if (on && !up) { if (wait?.k !== k) wait = { k, t: delay(k) }; else if ((wait.t -= 1 / 60) <= 0 && !(opt.skip && k.endsWith(opt.skip))) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!on && !(opt.lag != null && wait)) wait = null; else if (!on && !up && (wait.t -= 1 / 60) <= 0) { if (!(opt.skip && wait.k.endsWith(opt.skip))) { key('keydown'); up = 3; P.presses++; P.dark.push([wait.k, ...p.toArray().map(v => +v.toFixed(1))]); } wait = null; } }
    if (n !== was) { marks.push([n, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1)), +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]); was = n; } if (L.flight) far = true;
    const used = walls() > w0; still = c.onGround && !S.active && used && c.state === 'normal' && !L.dive ? still + 1 / 60 : 0;
    if ((g.stats.falls || 0) > f0) P.done = '× 落ちた'; else if (far && c.onGround && !L.flight) P.done = '通った'; else if (still > (opt.rest || 2)) P.done = '× 途中で走り'; else if (i > 60 * 40) P.done = '× 時間';
    if (P.done) { P.sec = +(i / 60).toFixed(2); P.at = p.toArray().map(v => +v.toFixed(1)); key('keyup'); K.KeyW = false; } };
  return P;
};
