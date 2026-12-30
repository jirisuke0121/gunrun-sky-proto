// 登る道（?east=1、line-moves.js、docs/EAST_LINE_2026-12-28.md）を「輪が出たらジャンプ」だけで通す走者。スティックは前へ倒したまま。
//   opt：x・z（始めの所）・bridge（東の橋から）・delay()（輪が出てから押すまで）・skip（押さない技）・mash（連打）・full（塔に着いた後、つながる道を最後まで）
window.EAST_LINE_RING = function (opt = {}) {
  const g = window.__game, c = g.P, K = g.keys, L = window.skyTownLine, M = window.skyLineMoves, delay = opt.delay || (() => .2), key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), EAST = yawTo(1, 0); let i = 0, up = 0, wait = null, was = '', rest = null, slow = 0; const marks = [], P = { marks, done: null, presses: 0, idle: 0, stops: 0 };
  // opt.lag：技・鉄棒の間は指を離し、着いて lag 秒で倒し直す人（9＝離したまま）。一度見えた輪には、消えても反応の秒で押す
  let offT = 9, began = false; const thumb = () => { const busy = M.active || skySwing.active || c.swingFlight; offT = busy ? 0 : offT + 1 / 60; if (busy) began = true; K.KeyW = opt.lag == null || !began || !busy && offT >= opt.lag; };
  P.start = () => opt.bridge ? [opt.x ?? 18, 12, opt.z ?? -2.6, EAST] : [opt.x ?? 11.4, 8, opt.z ?? 1.2, EAST];
  const name = () => M.active ? { leap: '石へ', drop: '橋から', wall: '壁', kick: '蹴る' }[M.active.id] || M.active.id : skySwing.active ? { 'oldtown-east-bar-1': '1本目', 'oldtown-east-bar-2': '2本目', 'oldtown-east-bar-3': '3本目' }[skySwing.active.bar.id] || '鉄棒' : L.dive ? '飛び込み' : c.state === 'slide' ? '滑り' : c.swingFlight ? '飛び' : c.onGround ? '走り' : c.state === 'normal' ? '宙' : c.state;
  P.tick = () => { if (P.done) return; if (rest) { rest.tick(); if (rest.done) { P.done = rest.done; P.rest = rest.marks; P.sec = +((i + rest.sec * 60) / 60).toFixed(2); } return; }
    i++; if (up && --up === 0) key('keyup'); thumb(); const p = c.pos; if (!M.active && p.x < 40) c.yaw = p.x < 18.4 && p.y > 5.9 && p.y < 9 && opt.ramp ? yawTo(p.x < 13 ? 2.5 : 6, 3 - p.z) : EAST; else if (!M.active && p.y > 14) c.yaw = yawTo(-6, (-8 - p.z) * .9);
    if (opt.mash) { if (i % 8 === 0) { key('keydown'); up = 3; P.presses++; } }
    const id = M.next() || (L.canDive() ? 'dive' : null), now = !opt.mash && L.ready; if (opt.lag != null) { if (now && !wait) wait = { id, t: delay(id) }; if (wait && !up && (wait.t -= 1 / 60) <= 0) { if (opt.skip !== wait.id) { key('keydown'); up = 3; P.presses++; if (!now) (P.dark ||= []).push(wait.id); } wait = null; } } else if (now && !up) { if (wait === null || wait.id !== id) wait = { id, t: delay(id) }; else if ((wait.t -= 1 / 60) <= 0 && opt.skip !== id && !(opt.ramp && p.x < 14.3)) { key('keydown'); up = 3; P.presses++; wait = null; } } else if (!now) wait = null;
    const n = name(), v = Math.hypot(c.vel.x, c.vel.y, c.vel.z); if (n !== was) { marks.push([n, +(i / 60).toFixed(2), ...p.toArray().map(v => +v.toFixed(1)), +v.toFixed(1)]); was = n; } if (marks.length > 1 && (n === '走り' || n === '宙')) P.idle += 1 / 60; if (marks.length > 1 && v < .5) { if (!slow++) P.stops++; } else slow = 0;
    const end = w => { P.done = w; P.sec = +(i / 60).toFixed(2); key('keyup'); K.KeyW = false; };
    if (n === '飛び込み' || n === '滑り' && p.x > 20 && p.y > 8) { if (opt.full) { rest = window.TOWN_LINE_RING({ delay }); P.at = +(i / 60).toFixed(2); } else end('塔の口'); }
    else if (marks.length > 1 && c.onGround && p.y < 7 && !M.active) end('× 降りた ' + marks.slice(-3).map(m => m[0]).join('>') + ' @' + p.toArray().map(v => v.toFixed(1))); else if (i > 60 * 16) end('× 時間 ' + n); };
  return P;
};
