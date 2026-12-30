// 南回り（south-line.js）を「輪が出たらジャンプ」で通す走者。スティックは、次の技の方へ倒したまま。
//   opt：err(id)＝縮む輪とのずれ（秒、−＝早い）・drop＝綱を降りる時刻・delay(id)＝輪が出てから押すまで・skip＝押さない技・mash＝連打・x, z＝始めの所・after＝着いた後も走る・lag＝指を離す人・north＝南の角の鉄棒で北（路地の壁）へ倒す
window.SOUTH_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, S = window.skySouth, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  // 走る線：その技が終わったら、次にどこへ倒すか
  const AIM = { null: [-5.05, 17.4], fuchi: [-60, 17], bou1: [-37, 16.4], himo: [-56, 16], ochi: [-56, 16], houri: [-56, 14], kata: [-60, 13], tobikomi: [-65.6, -5], tsuri: [-65.6, -5], modoru: [-65.6, -5], ageru: [0, -4], tsuna: [6, -4], suberi: [6, -4], oriru: [6, -2] };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', slow = 0, last = null; const marks = [], P = { marks, done: null, presses: 0, idle: 0, longest: 0, stops: 0, slow: 0, order: [], jump: 0 }; let aim = null, dropped = false, off = 0, gap = 0, prev = null;
  // opt.lag：技の間は指を離し、着いてから lag 秒で倒し直す人（9 なら、次の技が始まるまで離したまま）。無ければ、いつも倒したまま
  let offT = 9, began = false; const thumb = () => { const busy = S.active || skySwing.active; offT = busy ? 0 : offT + 1 / 60; if (S.active) began = true; K.KeyW = opt.lag == null || !began || !busy && offT >= opt.lag; };
  P.start = () => [opt.x ?? -1.5, 8, opt.z ?? 9.9, yawTo(-3, 5)];
  P.tick = () => { if (P.done) { if (opt.after) { K.KeyW = true; c.yaw = yawTo(5, 1); } return; } i++; if (up && --up === 0) key('keyup'); thumb(); const p = c.pos, b = skySwing.active, r = skyRopeStations.current?.();
    const now = S.active?.id || (b ? { 'oldtown-south-corner-bar': 'bou1', 'oldtown-gantry-a-bar': 'bou2' }[b.bar.id] + '-振り' : r ? 'rope-振り' : null); if (S.active) last = S.active.id; if (!r && was === 'rope-振り') last = 'rope';
    if (now !== was && now) { marks.push([now, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); if (S.active) P.order.push(now); } if (now !== was && !now) marks.push(['走り', +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); was = now;
    if (!S.active && !b) { let a = AIM[last]; if ((last === 'ochi' || last === 'houri') && p.x < -54.4) a = [-55.6, 12]; c.yaw = yawTo(a[0] - p.x, a[1] - p.z); } else if (b) c.yaw = opt.north ? yawTo(-1, -2) : yawTo(-1, 0);
    if (opt.rest?.[last] && !S.active) { P.held = (P.at === last ? P.held : 0) + 1 / 60; P.at = last; if (P.held < opt.rest[last]) { K.KeyW = false; return; } }   // rest：着いた所で、立ち止まる秒
    if (opt.mash && i % 8 === 0) { key('keydown'); up = 3; P.presses++; }
    // 縮む輪が出ている技：重なる瞬間から err 秒ずらして押す（−＝早い）
    const cue = !opt.mash && S.cue?.(); if (cue && cue.id !== 'oriru' && !cue.got && !cue.off && opt.skip !== cue.id) { if (aim?.id !== cue.id) aim = { id: cue.id, e: opt.err ? opt.err(cue.id) : 0, t: 0, done: false }; if (cue.wait <= 0) aim.t += 1 / 60; if (!aim.done && !up && (aim.e < 0 ? cue.wait <= -aim.e : aim.t >= aim.e + 1 / 60)) { aim.done = true; key('keydown'); up = 3; P.presses++; } } else if (!cue) aim = null;
    const free = S.active?.id === 'suberi' && opt.drop != null; if (free && !dropped && S.active.t > opt.drop) { dropped = true; key('keydown'); up = 3; }
    const id = S.next(), on = !opt.mash && !cue && S.active?.id !== 'suberi' && !(S.active?.p.just != null) && S.ready || cue?.id === 'oriru' && cue.wait <= 0 && !cue.got; if (opt.lag != null) { /* 一度見えた輪は、消えていても反応の秒が過ぎたら押す（人はこう押す） */ if (on && !wait) wait = { id, t: delay(id) }; if (wait && !up && (wait.t -= 1 / 60) <= 0) { if (opt.skip !== wait.id) { key('keydown'); up = 3; P.presses++; if (!on) (P.dark ||= []).push(wait.id); } wait = null; } } else if (on && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!on && (off = (off || 0) + 1) > 18) wait = null; if (on) off = 0;
    if (prev) { const d = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2]); if (d > .25) (P.pops ||= []).push([was, S.active?.id, +d.toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); P.jump = Math.max(P.jump, d); P.far = (P.far || 0) + Math.hypot(p.x - prev[0], p.z - prev[2]); } prev = p.toArray();
    if (!now && marks.length) { P.idle += 1 / 60; gap += 1 / 60; P.longest = Math.max(P.longest, gap); } else gap = 0; if (marks.length && !b && !r && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 2) { P.slow += 1 / 60; if (!slow++) { P.stops++; (P.halts ||= []).push([was || '走り', c.state, last, ...p.toArray().map(v => +v.toFixed(1))]); } } else slow = 0;
    const end = w => { P.done = w; P.mode = [__skyInternals.modeRef(), __skyInternals.z.over, c.state, !!window.skyBite?.locked].join(); P.sec = +(i / 60).toFixed(2); key('keyup'); K.KeyW = false; };
    if ((last === 'oriru' || last === 'suberi') && !S.active && c.onGround) end('終点'); else if (p.y < 2.6 && !S.active) end('× 下へ（' + last + ' の後） @' + p.toArray().map(v => v.toFixed(1))); else if (i > 60 * 40) end('× 時間（' + last + ' の後） @' + p.toArray().map(v => v.toFixed(1)));
    else if (opt.skip && marks.length && i > 60 * 14 && c.onGround) end('床に残る @' + p.toArray().map(v => v.toFixed(1))); };
  return P;
};
