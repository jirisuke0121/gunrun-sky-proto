// 塔へ登る道の走者：行く手へ走り、輪が出たらジャンプ、だけ（tools/temple-ascent/*.cjs が読み込む）。
//   opt：e・n＝始まりの所、delay()＝輪が出てから押すまでの秒、skip＝押さない技、yaw＝向きのずれ、stop＝着いたら止まる
window.ASCENT_RING = function (opt = {}) {
  const g = __game, c = g.P, I = __skyInternals, A = window.skyAscent, R = { marks: [], t: 0, done: null, low: 99, wait: null, last: null };
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : 'w', bubbles: true }));
  const W = (e, n) => [e - 36, 32 - n], to = (e, n) => { const [x, z] = W(e, n); return Math.atan2(c.pos.x - x, c.pos.z - z); }, turn = (y, k = .2) => { const d = Math.atan2(Math.sin(y - c.yaw), Math.cos(y - c.yaw)); c.yaw += Math.max(-k, Math.min(k, d)); };
  const e0 = opt.e ?? 36, n0 = opt.n ?? 5.8, [x, z] = W(e0, n0), y = Math.max(...g.st(x, z).filter(v => v < 10)); if (!opt.stay) { c.pos.set(x, y + .02, z); c.vel.set(0, 0, 0); c.yaw = opt.yaw || 0; }
  let up = 0, off = 9, began = false, seen = null;
  R.tick = dt => {
    R.t += dt; if (up && R.t > up) { key('keyup', 'Space'); up = 0; } const e = c.pos.x + 36, n = 32 - c.pos.z, h = c.pos.y, id = A.active?.id || (window.skyRopeStations.current() ? 'rope' : null);
    if (id !== R.last) { if (id) R.marks.push([id, +R.t.toFixed(2)]); R.last = id; }
    { const busy = A.active || window.skyRopeStations.current(); off = busy ? 0 : off + dt; if (A.active) began = true; key(opt.lag == null || !began || !busy && off >= opt.lag ? 'keydown' : 'keyup', 'KeyW'); }   // lag：技の間は指を離し、着いて lag 秒で倒し直す人（9＝離したまま）
    if (!A.active && !window.skyRopeStations.current()) { if (h > 10 && e > 59) { if (n > 35 && c.onGround) R.done ??= '三層'; } else if (h > 7.4 && e > 59) turn(to(60.5, 36)); else if (e > 44 && h > 3.8) turn(to(62, 31.4)); else if (n > 13 && h > 4) turn(to(39.6, 18.4)); else turn(opt.yaw || 0); }
    if (R.marks.length && h < 3 && c.onGround) R.done ??= '落ちた ' + R.marks.at(-1)[0];
    if (opt.lag != null) { const id = A.ready ? A.next() : null; if (id && !seen) seen = { id, at: R.t + (opt.delay ? opt.delay(id) : .2) }; if (seen && R.t >= seen.at) { if (seen.id !== opt.skip) { key('keydown', 'Space'); up = R.t + .07; if (id !== seen.id) (R.dark ||= []).push(seen.id); } seen = null; } return R; }   // 一度見えた輪には、消えていても反応の秒で押す
    const nx = A.ready ? A.next() : null; if (nx !== R.want) { R.want = nx; R.wait = nx ? R.t + (opt.delay ? opt.delay() : .2) : null; }
    if (nx && R.wait !== null && R.t >= R.wait && nx !== opt.skip) { key('keydown', 'Space'); up = R.t + .08; R.wait = null; }
    return R;
  };
  R.stop = () => { key('keyup', 'KeyW'); key('keyup', 'Space'); };
  return R;
};
