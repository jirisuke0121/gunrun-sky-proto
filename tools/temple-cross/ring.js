// 境内を横切る道の走者：行く手へ走り、輪が出たらジャンプ、だけ（tools/temple-cross/*.cjs・bench/temple-cross-browser.cjs が読み込む）。
//   opt：delay()＝輪が出てから押すまでの秒、skip＝押さない技、e・n＝始まりの所（既定は五重塔の三層、塔へ登る道の着地のあたり）
window.CROSS_RING = function (opt = {}) {
  const g = __game, c = g.P, A = window.skyAscent, R = { marks: [], t: 0, done: null, wait: null, last: null, want: null };
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : 'w', bubbles: true }));
  const to = (e, n) => Math.atan2(c.pos.x - (e - 36), c.pos.z - (32 - n)), turn = (y, k = .2) => { const d = Math.atan2(Math.sin(y - c.yaw), Math.cos(y - c.yaw)); c.yaw += Math.max(-k, Math.min(k, d)); };
  if (!opt.stay) { const x = (opt.e ?? 60.7) - 36, z = 32 - (opt.n ?? 36.6); c.pos.set(x, Math.max(...g.st(x, z).filter(v => v < 11)) + .02, z); c.vel.set(0, 0, 0); c.state = 'normal'; c.yaw = Math.PI + (opt.yaw || 0); }
  let up = 0, off = 9, began = false, seen = null;
  R.tick = dt => {
    R.t += dt; if (up && R.t > up) { key('keyup', 'Space'); up = 0; } const e = c.pos.x + 36, n = 32 - c.pos.z, h = c.pos.y, rope = window.skyRopeStations.current(), id = A.active?.id || (rope ? 'rope' + rope.id : c.state === 'zip' ? 'zip' : null);
    if (id !== R.last) { if (id) R.marks.push([id, +R.t.toFixed(2)]); R.last = id; }
    { const busy = A.active || rope || c.state === 'zip'; off = busy ? 0 : off + dt; if (A.active) began = true; key(opt.lag == null || !began || !busy && off >= opt.lag ? 'keydown' : 'keyup', 'KeyW'); }   // lag：技の間は指を離し、着いて lag 秒で倒し直す人（9＝離したまま）
    if (!A.active && !rope && c.state === 'normal') { if (h > 10 && e > 58) turn(to(60.4, 33)); else if (h > 6.5) turn(to(24, 32)); else if (e > 16.4) turn(n > 28 ? to(17.4, 27.6) : to(13.4, 26.5)); else if (e > 8) turn(to(6, 26.5)); else if (h > 3 && e < -5 && c.onGround) R.done ??= '池の門'; }
    if (R.marks.length && h < 3 && c.onGround && h < 2.9) R.done ??= '落ちた ' + R.marks.at(-1)[0] + ' ' + [e, n, h].map(v => v.toFixed(1));
    if (opt.lag != null) { const id = A.ready ? A.next() : null; if (id && !seen) seen = { id, at: R.t + (opt.delay ? opt.delay(id) : .2) }; if (seen && R.t >= seen.at) { if (seen.id !== opt.skip) { key('keydown', 'Space'); up = R.t + .07; if (id !== seen.id) (R.dark ||= []).push(seen.id); } seen = null; } return R; }   // 一度見えた輪には、消えていても反応の秒で押す
    const nx = A.ready ? A.next() : null; if (nx !== R.want) { R.want = nx; R.wait = nx ? R.t + (opt.delay ? opt.delay() : .2) : null; }
    if (nx && R.wait !== null && R.t >= R.wait && nx !== opt.skip) { key('keydown', 'Space'); up = R.t + .06; R.wait = null; }
    return R;
  };
  R.stop = () => { key('keyup', 'KeyW'); key('keyup', 'Space'); };
  return R;
};
