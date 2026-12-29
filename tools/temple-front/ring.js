// お寺の表（temple.html?front=1、temple-front.js）を「輪が出たらジャンプ」で通す走者。スティックは、次の技の方へ倒したまま。
//   opt：delay(id)＝輪が出てから押すまで・skip＝押さない技・mash＝連打・x, z＝始めの所・after＝着いた後も走る・north＝南の角の鉄棒で北（路地の壁）へ倒す
window.FRONT_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, S = window.skyFrontLine, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  // 走る線：その技が終わったら、次にどこへ倒すか
  const AIM = { null: [49, -14], sugi: [48.6, 9], tobu: [47.4, 18], ochiru: [48.6, 9], take: [40, 15.5], modoru: [48.5, 15.5], hajiku: [14, 19], ochiru2: [6, 18], nori: [6, 24], korobu: [6, 18], mon: [-6, 24] };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', slow = 0, last = null; const marks = [], P = { marks, done: null, presses: 0, idle: 0, longest: 0, stops: 0, slow: 0, order: [], jump: 0 }; let off = 0, gap = 0, prev = null;
  P.start = () => [opt.x ?? 48.4, 9.2, opt.z ?? -26.4, yawTo(.3, 5)];
  P.tick = () => { if (P.done) { if (opt.after) { K.KeyW = true; c.yaw = yawTo(-5, 0); } return; } i++; if (up && --up === 0) key('keyup'); K.KeyW = true; const p = c.pos, b = skySwing.active, r = skyRopeStations.current?.();
    const now = S.active?.id || (b ? { 'oldtown-south-corner-bar': 'bou1', 'oldtown-gantry-a-bar': 'bou2' }[b.bar.id] + '-振り' : r ? 'rope-振り' : null); if (S.active) last = S.active.id; if (!r && was === 'rope-振り') last = 'rope';
    if (now !== was && now) { marks.push([now, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); if (S.active) P.order.push(now); } if (now !== was && !now) marks.push(['走り', +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); was = now;
    if (!S.active && !b) { const a = AIM[last]; c.yaw = yawTo(a[0] - p.x, a[1] - p.z); } else if (b) c.yaw = opt.north ? yawTo(-1, -2) : yawTo(-1, 0);
    if (opt.mash && i % 8 === 0) { key('keydown'); up = 3; P.presses++; }
    const id = S.next(), on = !opt.mash && S.ready; if (on && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!on && (off = (off || 0) + 1) > 18) wait = null; if (on) off = 0;
    if (prev) { const d = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2]); if (d > .25) (P.pops ||= []).push([was, S.active?.id, +d.toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); P.jump = Math.max(P.jump, d); P.far = (P.far || 0) + Math.hypot(p.x - prev[0], p.z - prev[2]); } prev = p.toArray();
    if (!now && marks.length) { P.idle += 1 / 60; gap += 1 / 60; P.longest = Math.max(P.longest, gap); } else gap = 0; if (marks.length && !b && !r && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 2) { P.slow += 1 / 60; if (!slow++) { P.stops++; (P.halts ||= []).push([was || '走り', c.state, last, ...p.toArray().map(v => +v.toFixed(1))]); } } else slow = 0;
    const end = w => { P.done = w; P.sec = +(i / 60).toFixed(2); key('keyup'); K.KeyW = false; };
    if (last === 'mon' && !S.active && c.onGround) end('終点'); else if (p.y < 2.6 && !S.active && !['hajiku', 'ochiru2', 'nori', 'korobu', 'tobu', 'take'].includes(last)) end('× 下へ（' + last + ' の後） @' + p.toArray().map(v => v.toFixed(1))); else if (i > 60 * 40) end('× 時間（' + last + ' の後） @' + p.toArray().map(v => v.toFixed(1)));
    else if (opt.skip && marks.length && i > 60 * 14 && c.onGround) end('床に残る @' + p.toArray().map(v => v.toFixed(1))); };
  return P;
};
