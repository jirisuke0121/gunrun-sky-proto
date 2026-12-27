// つながる道（?line=1、town-line.js）の台本：前進・ジャンプ・スライディングの入力だけで通す。ページの中で動く（run.cjs・film.cjs・bench/town-line-browser.cjs が読み込む）。
//   tick() を 1 歩ごとに呼び、そのあと g.advance。j＝ばらつき（−1..1 を 6 つ。0 なら毎回同じ）。marks に [名前, 秒, x, y, z, 速さ]。done：'終点'＝中央屋上に着いた
window.TOWN_LINE_PLAY = function (opt = {}) {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, j = opt.j || [0, 0, 0, 0, 0, 0], press = opt.press !== false;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), W = yawTo(-1, 0), E = yawTo(1, 0), S = yawTo(0, 1), L = window.SKY_TOWN_LINE;
  const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
  let ph = 'slide', yaw = W + j[1] * .06, up = 0, i = 0, k = 0, cool = 0, from = 0, one = {}, last = '';
  const marks = [], P = { marks, done: null, top: 0, get phase() { return ph; } };
  const mark = n => marks.push([n, +(i / 60).toFixed(2), ...c.pos.toArray().map(v => +v.toFixed(1)), +Math.hypot(c.vel.x, c.vel.z).toFixed(1)]);
  const turn = (a, r = .12) => { const d = Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); yaw += Math.max(-r, Math.min(r, d)); return Math.abs(d); };
  const to = (x, z, r) => turn(yawTo(x - c.pos.x, z - c.pos.z), r), tap = () => { if (!up) { key('keydown'); up = 4; } };
  const end = why => { mark(why); P.done = why; };
  P.start = () => { c.yaw = W; return [39.2, 14.4, -8 + j[0] * .3, W]; };
  P.tick = () => {
    if (P.done) return; i++; if (up && --up === 0) key('keyup'); const p = c.pos, a = window.skySwing.active, v = Math.hypot(c.vel.x, c.vel.z); K.KeyW = true;
    if (ph === 'slide') { if (c.state === 'slide') one.s = 1; else if (!one.s && opt.dive !== false && window.skyTownLine?.canDive?.()) { if (!one.d) { one.d = 1; mark('飛び込み'); tap(); } } else if (!one.s && !one.d && window.skySlopeSlide.canStart()) c.crouchPressed = true; if (press && !one.p && c.state === 'slide' && p.x < 16 + j[2] * 3.5) { one.p = 1; tap(); } if (window.skyTowerTunnel.active()) { mark('筒'); ph = 'tube'; } else if (i > 420) end('× 滑り'); }
    else if (ph === 'tube') { if (!window.skyTowerTunnel.active()) { mark('打ち上げ'); ph = 'sky'; } }
    else if (ph === 'sky') { P.top = Math.max(P.top, p.y); if (c.onGround) { mark('着地'); if (p.y < 11) return void end(press ? '× 歩廊に届かない' : '広場'); ph = 'towers'; from = i; } }
    else if (ph === 'towers') { const t = [[-32.3, -7], [-38.7, -6.8], [-43.3, -7]][k];
      if (t) { to(t[0], t[1], .14); if (c.onGround && p.y > 12.9 && Math.hypot(t[0] - p.x, t[1] - p.z) < (k === 2 ? 1.2 : 1)) { mark('塔' + 'CBA'[k]); k++; } }
      if (k === 3) { ph = 'bar'; from = i; return; }
      if (cool) cool--; else if (c.onGround && c.state === 'normal') { const x = -Math.sin(yaw), z = -Math.cos(yaw), r = .75 + j[3] * .35, floor = g.st(p.x + x * r, p.z + z * r).some(y => y < p.y + .4 && y > p.y - .6), wall = g.st(p.x + x * .9, p.z + z * .9).some(y => y > p.y + .4 && y < p.y + 3.2); if (!floor || wall) { tap(); cool = 16; } }
      if (p.y < 10 || i - from > 420) end('× 塔'); }
    else if (ph === 'bar') { if (a) { if (!one.b) { one.b = 1; mark('鉄棒②'); one.at = i; } if (a.bar.giant ? i - one.at > 18 + 40 * (1 + j[4]) / 2 && !a.want : a.angle > .75 && a.omega > 1.1) tap(); }
      else if (one.b) { mark('離す'); ph = 'ridge'; } else { if (to(-43, -4.2, .3) < .25 && c.onGround) tap(); if (p.y < 10 || i - from > 300) end('× 鉄棒②'); } }
    else if (ph === 'ridge') { if (!one.r) { turn(S, .2); if (c.onGround) { mark('棟'); if (p.y < 14.5) return void end('× 棟に届かない'); one.r = 1; from = i; } }
      else { turn(yawTo(Math.max(p.x + 2, -41) - p.x, 3.7 - p.z), .14); const s = L.STACK[0]; if (!one.v && p.x > s - 1.95 + j[5] * .35 && p.x < s - .4 && c.onGround) { one.v = 1; tap(); mark('石積み'); } if (p.x > -34.9 && c.onGround && window.skySlopeSlide.canStart()) c.crouchPressed = true; if (c.state === 'slide') { mark('滑り板'); ph = 'board'; from = i; } }
      if (p.y < 12.5 && one.r || p.y < 8 || i - from > 400 && one.r) end('× 棟の先'); }
    else if (ph === 'board') { turn(E); if (a) { mark('荷揚げの棒'); ph = 'crane'; } else if (p.y < 6 || i - from > 240 || c.onGround && p.x > -28) end('× 荷揚げの棒'); else if (!one.f && !c.onGround) { one.f = 1; mark('飛び出し'); } }
    else if (ph === 'crane') { if (a) { if (a.angle >= .76 + j[4] * .12 && a.omega > 1.1) tap(); } else { if (!one.c) { one.c = 1; mark('離す'); } if (c.onGround) end(p.y > 7.9 && p.x > -14.3 ? '終点' : '× 屋上に届かない'); else if (p.y < 3) end('× 屋上に届かない'); } }
    c.yaw = yaw; if (P.done) { K.KeyW = false; key('keyup'); up = 0; }
  };
  return P;
};
