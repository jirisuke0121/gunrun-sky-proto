// 寺の回廊を 4 つの島に（12/27、temple-world.js の ISLES、docs/TEMPLE_ISLES_2026-12-27.md）。実ゲームで、入り方をばらつかせて走らせる。
//   node bench/temple-isles-browser.cjs   （N=8 で回数）
// (1) 中門 → 焼け残りの梁 → 南西の角  (2) 中門 → 綱 → 五重塔の側  (3) 講堂の南西の角 → 滑り板 → 西の島  (4) 五重塔の側 ↔ 北東の角を跳ぶ
// (5) 切った所は地面まで開いていて歩いて通れる  (6) 島の上の人へ追手が来る  (7) ?tv=noisles で前の回廊
const { open } = require('../tools/temple/harness.cjs'), N = +process.env.N || 8, port = +process.env.PORT || 18931;
const RUN = N => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 60, key = (code, t) => dispatchEvent(new KeyboardEvent(t, { code })), f = v => +v.toFixed(2), D = () => [f(c.pos.x + 36), f(32 - c.pos.z), f(c.pos.y)];
  g.debug.renderer.render = () => {}; g.debug.renderer.clear = () => {}; for (let i = 0; i < 900 && !c.onGround; i++) g.frameOnce(dt);
  const clear = () => { for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; }; clear(); g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, dropShare: 0 });
  let q0 = 7; const R = () => { q0 = (q0 * 16807) % 2147483647; return q0 / 2147483647 * 2 - 1; };
  const calm = () => { c.invuln = 9; c.life = 5; g.GAME.over = false; g.GAME.t = s.z.t = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; };
  const put = (start, yaw) => { for (const k of ['Space', 'KeyW']) key(k, 'keyup'); skySwing.reset(); window.skyRopeSwing?.cancel(); c.state = 'normal'; calm(); g.setMode('play'); const [x, y, z] = T.at(...start); g.placeAt({ x, y: y + .02, z, yaw }); Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, crouchPressed: false, hookPressed: false }); c.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) { calm(); g.frameOnce(dt); } };
  // まっすぐ走る：jumpAt で跳ぶ・slideAt でスライディング・鉄棒は rel の角度、綱は緑で離す
  function run({ start, dir, jumpAt, slideAt, sec = 7, rel = .7 }) { const yaw = Math.atan2(-dir[0], dir[1]); put(start, yaw); key('KeyW', 'keydown'); const bars = [], o = { slide: 0, land: null, rope: 0 }; let up = -1, t = 0, jumped = false, slid = false, air = false, low = 99, st = null;
    const press = () => { if (up < 0) { key('Space', 'keydown'); up = t; } };
    for (let k = 0; k < 60 * sec; k++) { const RS = window.skyRopeStations, on = RS?.active?.(); if (c.state !== 'swing' && c.state !== 'ledge' && !on) c.yaw = yaw; const p = D(), q = p[0] * dir[0] + p[1] * dir[1];
      if (jumpAt != null && !jumped && q >= jumpAt && c.onGround) { press(); jumped = true; } if (slideAt != null && !slid && q >= slideAt && skySlopeSlide.canStart()) { c.crouchPressed = true; slid = true; }
      if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } const a = skySwing.active; if (a && a.bar.id !== bars.at(-1)) bars.push(a.bar.id); if (a && a.angle >= rel && a.omega > 1.1) press();
      if (on) { o.rope += dt; const cur = RS.current(); st = window.SKY_ROPE_STATIONS.STATIONS.find(q => q.id === cur.id); if (o.rope > .3 && RS.landing(st, cur.th, cur.w, s.U.gravity, cur.e).ok) press(); }
      calm(); g.frameOnce(dt); t += dt; if (c.state === 'slide') o.slide += dt; if (jumped || slid) low = Math.min(low, c.pos.y);
      if (!c.onGround) air = true; else if (air) { air = false; if (bars.length || o.rope || (jumpAt != null && jumped) || slid) { o.land = D(); if (bars.length || o.rope || jumped || o.slide) break; } } }
    key('KeyW', 'keyup'); key('Space', 'keyup'); return { bars: bars.join(), ...o, slide: f(o.slide), rope: f(o.rope), sec: f(t), end: D() }; }
  const many = (n, mk, ok) => { let good = 0; const bad = [], lands = []; for (let i = 0; i < n; i++) { const o = run(mk(R(), R(), R())); lands.push(o.land && o.land.map(v => +v.toFixed(1)).join(',')); if (ok(o)) good++; else bad.push(o); } return { good, n, bad: bad.slice(0, 3), lands }; }, out = {};
  const L = (o, e0, e1, n0, n1, h) => o.land && o.land[0] > e0 && o.land[0] < e1 && o.land[1] > n0 && o.land[1] < n1 && o.land[2] > h;
  out.yake = many(N, (a, b, e) => ({ start: [36, 17 + a * .5, 6.36], dir: [-1, 0], jumpAt: -32.5 + b * .4, rel: .7 + e * .17 }), o => o.bars === 'yake-1' && L(o, 15.5, 22, 14.7, 19.5, 4.2));
  out.yakeSide = many(N, (a, b, e) => ({ start: [36, 18.2 + a * .2, 5.2], dir: [-1, 0], jumpAt: -32.5 + b * .4, rel: .7 + e * .17 }), o => o.bars === 'yake-1' && L(o, 15.5, 22, 14.7, 19.5, 4.2));
  out.yakeEast = many(N, (a, b, e) => ({ start: [17.5, 17 + a * .5, 4.92], dir: [1, 0], jumpAt: 21.25 + b * .3, rel: .7 + e * .17 }), o => o.bars === 'yake-1' && L(o, 30.6, 41, 13.8, 20.2, 4.2));
  { const r = window.SKY_ROPE_STATIONS.STATIONS.find(q => q.id === 103), p = [r.px + 36, 32 - r.pz], d = [r.dx, -r.dz], u = p[0] * d[0] + p[1] * d[1];
    out.rope = many(N, (a, b) => ({ start: [p[0] - d[0] * 1.3 - d[1] * a * .4, p[1] - d[1] * 1.3 + d[0] * a * .4, 4.8], dir: d, jumpAt: u - .3 + b * .25, sec: 14 }), o => o.rope > .3 && L(o, 51.5, 72, 24, 40.5, 3.3)); }
  { const d = [-.371, -.9286], u = 23.6 * d[0] + 48.2 * d[1]; out.sumi = many(N, (a, b) => ({ start: [23.6 + .371 * 2.8 + a * .35, 48.2 + .9286 * 2.8, 6.3], dir: d, slideAt: u + .5 + b * .4 }), o => o.slide > .2 && L(o, 15.8, 20.2, 24, 37.2, 4.2)); }
  out.north = many(4, (a, b) => ({ start: [54 + a, 34, 4.7], dir: [0, 1], jumpAt: 39.7 + b * .2 }), o => L(o, 51.5, 56.3, 44.7, 49, 4.2));
  out.south = many(4, (a, b) => ({ start: [54 + a, 48.3, 4.7], dir: [0, -1], jumpAt: -45.6 + b * .2 }), o => L(o, 51.5, 56.3, 34, 41, 3.3));
  // 切った所を歩いて通る
  const walk = (start, dir, sec) => { const yaw = Math.atan2(-dir[0], dir[1]); put(start, yaw); key('KeyW', 'keydown'); let lo = 9, hi = -9; for (let k = 0; k < 60 * sec; k++) { c.yaw = yaw; calm(); g.frameOnce(dt); lo = Math.min(lo, c.pos.y); hi = Math.max(hi, c.pos.y); } key('KeyW', 'keyup'); return { end: D(), lo: f(lo), hi: f(hi) }; };
  out.walks = [['南西を北へ', walk([26, 11, 0], [0, 1], 1.6)], ['南東を北へ', walk([50, 11, 0], [0, 1], 2)], ['南東を東へ', walk([49.5, 17, 0], [1, 0], 1.6)], ['北西を西へ', walk([22, 43, 0], [-1, 0], 1.6)]];
  // 追手：人をその場に留めて、下から 1 体
  const chase = (to, from) => { clear(); put(to, 0); const P0 = c.pos.clone(), [x, y, z0] = T.at(...from), z = new g.Zombie(x, y + .01, z0); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; z.hp = 1e6; g.zombies.push(z); let sd = 7; const r0 = Math.random; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; }; let t = 99;
    for (let k = 0; k < 60 * 25; k++) { calm(); c.pos.copy(P0); c.vel.set(0, 0, 0); g.advance(1 / 60); if (z.pos.distanceTo(P0) < 1.7) { t = f(k / 60); break; } } Math.random = r0; clear(); return t; };
  out.chase = [['南西の角', [18, 17, 4.95], [27, 12, 0]], ['西の島の北の端', [18, 36, 4.95], [22, 43, 0]], ['中門の棟', [36, 17, 6.4], [28, 22, 0]], ['五重塔の側', [54, 32, 4.95], [49, 22, 0]], ['五重塔の側の南の端', [54, 27, 4.95], [49, 22, 0]], ['北東の角', [54, 47, 4.95], [50, 42, 0]], ['滑り板の上', [22.6, 45.7, 5.3], [27, 43, 0]]].map(([n, a, b]) => [n, chase(a, b)]);
  return out; };
(async () => { let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= !!v; };
  let { page, errors, close } = await open({ query: '&campRush=0&returnRush=0&loopRush=0&autoDodge=0', port }); let r;
  try { r = await page.evaluate(RUN, N); } finally { await close(); }
  const say = (k, text, need) => check(r[k].good >= Math.ceil(r[k].n * need), `${text} ${r[k].good}/${r[k].n}  着いた所 ${r[k].lands.join(' ')}` + (r[k].bad.length ? '\n       ' + JSON.stringify(r[k].bad) : ''));
  say('yake', '中門の棟 → 焼け残りの梁 → 南西の角', .85); say('yakeSide', '中門の北の屋根 → 焼け残りの梁 → 南西の角', .85); say('yakeEast', '南西の角 → 焼け残りの梁 → 中門（逆向き）', .85); say('rope', '中門 → 綱 → 五重塔の側', .85); say('sumi', '講堂の隅 → 滑り板 → 西の島', .85); say('north', '五重塔の側 → 北東の角', .75); say('south', '北東の角 → 五重塔の側', .75);
  for (const [n, w] of r.walks) check(w.hi < .5 && w.lo > -2, `${n}：地面まで開いている ${JSON.stringify(w)}`);
  check(r.chase.every(q => q[1] < 20), '追手が来るまで ' + r.chase.map(q => q.join(' ')).join(' / ') + ' 秒'); check(!errors.length, 'エラーなし ' + errors.slice(0, 2));
  ({ page, errors, close } = await open({ query: '&tv=noisles', port: port + 1 })); try { const o = await page.evaluate(() => ({ bars: SKY_TEMPLE.MAP.bars.filter(b => /^yake/.test(b.id)).length, ropes: SKY_TEMPLE.MAP.ropes.length, sw: SKY_TEMPLE.MAP.solids.some(b => b.id === 'ring-s-e') })); check(!o.bars && o.ropes === 2 && o.sw, '?tv=noisles で前の回廊 ' + JSON.stringify(o)); } finally { await close(); }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
