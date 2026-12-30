// 堂の中を抜ける道の走者：行く手へ走り、輪が出たらジャンプ、だけ（tools/temple-hall/*.cjs・bench/temple-hall-browser.cjs が読み込む）。
window.HALL_RING = function (opt = {}) {
  const g = __game, c = g.P, A = window.skyAscent, R = { marks: [], t: 0, done: null, wait: null, last: null, want: null };
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : 'w', bubbles: true }));
  const to = (e, n) => Math.atan2(c.pos.x - (e - 36), c.pos.z - (32 - n)), turn = (y, k = .2) => { const d = Math.atan2(Math.sin(y - c.yaw), Math.cos(y - c.yaw)); c.yaw += Math.max(-k, Math.min(k, d)); };
  if (!opt.stay) { const x = (opt.e ?? 36) - 36, z = 32 - (opt.n ?? 20.4); c.pos.set(x, Math.max(...g.st(x, z).filter(v => v < 2)) + .02, z); c.vel.set(0, 0, 0); c.state = 'normal'; c.yaw = opt.yaw || 0; }
  let up = 0, off = 9, began = false, seen = null;
  R.tick = dt => {
    R.t += dt; if (up && R.t > up) { key('keyup', 'Space'); up = 0; } const e = c.pos.x + 36, n = 32 - c.pos.z, h = c.pos.y, bar = window.skySwing?.active, id = A.active?.id || (bar ? 'bar' : c.state === 'slide' && h > 3 ? 'vent' : null);
    if (id !== R.last) { if (id) R.marks.push([id, +R.t.toFixed(2)]); R.last = id; }
    { const busy = A.active || bar || c.state === 'slide'; off = busy ? 0 : off + dt; if (A.active) began = true; key(opt.lag == null || !began || !busy && off >= opt.lag ? 'keydown' : 'keyup', 'KeyW'); }   // lag：技の間は指を離し、着いて lag 秒で倒し直す人（9＝離したまま）
    if (!A.active && !bar && c.state === 'normal' && c.onGround) { if (n < 28.6) turn(to(35.6, 29)); else if (n < 39.6) turn(to(33.2, 40)); else if (n < 45 && e < 38) turn(to(35.8, 47)); else if (n < 54.6 && h < 1.5) turn(to(38.2, 55.4)); }
    if (n > 57.6 && c.onGround && h > 3) R.done ??= '北の長屋'; else if (n > 57.6 && c.onGround) R.done ??= '北の庭 ' + [e, n, h].map(v => v.toFixed(1));
    if (opt.lag != null) { const id = A.ready ? A.next() : null; if (id && !seen) seen = { id, at: R.t + (opt.delay ? opt.delay(id) : .2) }; if (seen && R.t >= seen.at) { if (seen.id !== opt.skip) { key('keydown', 'Space'); up = R.t + .07; if (id !== seen.id) (R.dark ||= []).push(seen.id); } seen = null; } return R; }   // 一度見えた輪には、消えていても反応の秒で押す
    const nx = A.ready ? A.next() : null; if (nx !== R.want) { R.want = nx; R.wait = nx ? R.t + (opt.delay ? opt.delay() : .2) : null; }
    if (nx && R.wait !== null && R.t >= R.wait && nx !== opt.skip) { key('keydown', 'Space'); up = R.t + .06; R.wait = null; }
    return R;
  };
  R.stop = () => { key('keyup', 'KeyW'); key('keyup', 'Space'); };
  return R;
};
