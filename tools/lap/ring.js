// 東回りを「輪が出たらジャンプ」で通す走者。スティックは次の技の方へ倒したまま。
//   opt：err(id)＝縮む輪とのずれ（秒、−＝早い）  delay(id)＝輪が出てから押すまで  skip＝押さない技  mash＝連打  hunt＝左右に寄せて追手をはねる  after＝着いた後も走る
window.LAP_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, S = window.skyLapLine, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  const AIM = { null: [47, -13], ita: [62, -8], tomaru: opt.quit ? [60.6, 2] : [57.5, -7.2], korobi: [60.6, 2], hane: [54, 3], otiru: [50, 2.4], oku: [36, 11] };
  const FAIL = ['korobi', 'otiru'], END = 'oku';
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); let i = 0, up = 0, wait = null, was = '', last = null, aim = null, off = 0, prev = null, slow = 0; const marks = [], P = { marks, done: null, presses: 0, order: [], jump: 0, far: 0, idle: 0, stops: 0 };
  // opt.lag：技の間は指を離し、着いてから lag 秒で倒し直す人（9 なら、離したまま）。一度見えた輪には、消えていても反応の秒で押す（P.dark）。無ければ、いつも倒したまま
  let offT = 9, began = false; const thumb = () => { const busy = S.active; offT = busy ? 0 : offT + 1 / 60; if (S.active) began = true; K.KeyW = opt.lag == null || !began || !busy && offT >= opt.lag; };
  P.start = () => opt.solo ? [60.7, 3.6, -9.8, yawTo(-3, 2)] : [opt.x ?? 41.6, 14.4, opt.z ?? -7.6, yawTo(2, -5)]; if (opt.solo) last = 'tomaru';   // solo：戸板を使わず、外周の板から風車だけ
  P.tick = () => { if (P.done) { if (opt.after) K.KeyW = true; return; } i++; if (up && --up === 0) key('keyup'); thumb(); K.KeyA = K.KeyD = false; const p = c.pos, now = S.active?.id || null; if (S.active) last = now;
    if (now !== was) { marks.push([now || '走り', +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); if (now) P.order.push(now); } was = now;
    if (!S.active) { let a = AIM[last]; if (!last && p.z > -11.6) a = [43, -12.6]; c.yaw = yawTo(a[0] - p.x, a[1] - p.z); }
    if (opt.hunt && S.active?.id === 'ita') { let e = null, best = 9; for (const q of g.zombies) { const dx = q.pos.x - p.x; if (q.dead || S.herd.flying.has(q) || dx < .3 || dx > best || Math.abs(q.pos.z - p.z) > 2 || Math.abs(q.pos.y - p.y) > 3) continue; best = dx; e = q; } if (e && Math.abs(e.pos.z - p.z) > .2) K[e.pos.z > p.z ? 'KeyD' : 'KeyA'] = true; }
    if (opt.rest?.[last] && !S.active) { P.held = (P.at === last ? P.held : 0) + 1 / 60; P.at = last; if (P.held < opt.rest[last]) { K.KeyW = false; return; } }   // rest：着いた所で、立ち止まる秒
    if (opt.mash && i % 8 === 0) { key('keydown'); up = 3; P.presses++; }
    const cue = !opt.mash && S.cue?.(); if (cue && !cue.got && !cue.off && opt.skip !== cue.id) { if (aim?.id !== cue.id) aim = { id: cue.id, e: opt.err ? opt.err(cue.id) : 0, t: 0, done: false }; if (cue.wait <= 0) aim.t += 1 / 60; if (!aim.done && !up && (aim.e < 0 ? cue.wait <= -aim.e : aim.t >= aim.e + 1 / 60)) { aim.done = true; key('keydown'); up = 3; P.presses++; } } else if (!cue) aim = null;
    const id = S.next(), on = !opt.mash && !cue && S.active?.p.just == null && S.ready; if (opt.lag != null) { if (on && !wait) wait = { id, t: delay(id) }; if (wait && !up && (wait.t -= 1 / 60) <= 0) { if (opt.skip !== wait.id) { key('keydown'); up = 3; P.presses++; if (!on) (P.dark ||= []).push(wait.id); } wait = null; } } else if (on && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!on && (off = (off || 0) + 1) > 18) wait = null; if (on) off = 0;
    if (prev) { const d = Math.hypot(p.x - prev[0], p.y - prev[1], p.z - prev[2]); if (d > .5) (P.pops ||= []).push([was, +d.toFixed(2), ...p.toArray().map(v => +v.toFixed(1))]); P.jump = Math.max(P.jump, d); if (marks.length > 1) P.far += d; } prev = p.toArray(); if (!now && marks.length > 1) P.idle += 1 / 60;
    if (marks.length > 1 && Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 2) { if (!slow++) P.stops++; } else slow = 0;
    const end = w => { P.done = w; P.sec = +((i - 60 * (marks.find(m => m[0] !== '走り')?.[1] || 0)) / 60).toFixed(2); key('keyup'); for (const k of ['KeyW', 'KeyA', 'KeyD']) K[k] = false; };
    if ((last === END || opt.quit && last === 'tomaru') && !S.active && c.onGround) end('終点'); else if (!last && (i > 60 * 7 || p.x > 46.4)) end('始められず（追手に止められた）'); else if (__skyInternals.z.over) end('× 終わり（' + last + '）'); else if (p.y < -6) end('× 奈落（' + last + ' の後）'); else if (FAIL.includes(last) && !S.active && (P.after = (P.after || 0) + 1) > 60 * 5) end('外れ（' + last + '）'); else if (i > 60 * 32) end('× 時間（' + last + ' の後） @' + p.toArray().map(v => v.toFixed(1))); };
  return P;
};
