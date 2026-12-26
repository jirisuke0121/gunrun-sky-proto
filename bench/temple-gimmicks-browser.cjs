// 寺の鉄棒と滑る坂（docs/TEMPLE_GIMMICKS_2026-12-26.md）：①山の鳥居 ②朽ちた渡り廊下 ③滑滝 ④登廊の滑り。実ゲームで、入り方をばらつかせて走らせる。
//   node bench/temple-gimmicks-browser.cjs   （N=8 で回数）
// (1) 鉄棒 2 か所は走って跳べばつかめ、離すと先の床に着く  (2) 坂は自分でスライディングしたときだけ滑る  (3) 登廊 → 鳥居がつながる  (4) 滑滝は人も追手も歩いて上がれる
// (5) 坂の上・裏山の上に人がいても、追手が来る  (6) ?tv=nogim で前の地形
const { open } = require('../tools/temple/harness.cjs'), N = +process.env.N || 8, port = +process.env.PORT || 18961;
const RUN = N => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 120, key = (code, t) => dispatchEvent(new KeyboardEvent(t, { code })), f = v => +v.toFixed(2), D = () => [f(c.pos.x + 36), f(32 - c.pos.z), f(c.pos.y)];
  const clear = () => { for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; }; clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
  let q0 = 7; const R = () => { q0 = (q0 * 16807) % 2147483647; return q0 / 2147483647 * 2 - 1; };
  const calm = () => { c.invuln = 9; c.life = 5; g.GAME.over = false; g.GAME.t = s.z.t = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; };
  const put = (start, yaw) => { for (const k of ['Space', 'KeyW']) key(k, 'keyup'); skySwing.reset(); c.state = 'normal'; calm(); g.setMode('play'); const [x, y, z] = T.at(...start); g.placeAt({ x, y, z, yaw }); Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, crouchPressed: false, hookPressed: false }); c.vel.set(0, 0, 0); for (let i = 0; i < 24 || (i < 480 && c.slideCD > 0) || i < 60; i++) { calm(); g.advance(dt); } };   // 前の走りのスライディングの待ち（約 2 秒）が切れるまで待つ
  // まっすぐ走る：jumpAt で跳ぶ・slideAt でスライディング・鉄棒は rel の角度で離す
  function run({ start, dir, jumpAt, slideAt, sec = 5, rel = .65 }) { const yaw = Math.atan2(-dir[0], dir[1]); put(start, yaw); key('KeyW', 'keydown'); const bars = [], o = { slide: 0, top: 0, land: null }; let up = -1, t = 0, jumped = false, slid = false, air = false;
    for (let k = 0; k < 120 * sec; k++) { if (c.state !== 'swing' && c.state !== 'ledge') c.yaw = yaw; const p = D(), q = p[0] * dir[0] + p[1] * dir[1];
      if (jumpAt != null && !jumped && q >= jumpAt && c.onGround) { key('Space', 'keydown'); up = t; jumped = true; } if (slideAt != null && !slid && q >= slideAt && skySlopeSlide.canStart()) { c.crouchPressed = true; slid = true; }
      if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } const a = skySwing.active; if (a && a.bar.id !== bars.at(-1)) bars.push(a.bar.id); if (a && a.angle >= rel && a.omega > 1.1 && up < 0) { key('Space', 'keydown'); up = t; }
      calm(); g.advance(dt); t += dt; if (c.state === 'slide') { o.slide += dt; o.top = Math.max(o.top, Math.hypot(c.vel.x, c.vel.z)); }
      if (!c.onGround) air = true; else if (air) { air = false; if (!o.land && (jumpAt == null || bars.length)) { o.land = D(); o.sec = f(t); if (jumpAt != null) break; } } }
    key('KeyW', 'keyup'); key('Space', 'keyup'); return { bars, ...o, slide: f(o.slide), top: f(o.top), end: D() }; }
  const many = (n, mk, ok) => { let good = 0; const bad = []; for (let i = 0; i < n; i++) { const o = run(mk(R(), R(), R())); if (ok(o)) good++; else bad.push(o); } return { good, n, bad: bad.slice(0, 3) }; }, out = {};
  out.yama = many(N, (a, b, e) => ({ start: [84.2 + a * .35, 34.5, 6.1], dir: [0, 1], jumpAt: 39 + b * .45, rel: .7 + e * .17 }), o => o.bars[0] === 'yama-torii' && o.land && o.land[2] >= 4.5 && o.land[1] > 46);
  out.rouka = many(N, (a, b, e) => ({ start: [-14.6 + a * .5, 42.4, 3.5], dir: [0, -1], jumpAt: -39.6 + b * .45, rel: .7 + e * .17 }), o => o.bars.length === 2 && o.land && o.land[2] >= 3.4 && o.land[1] < 24);
  out.taki = many(N, (a, b) => ({ start: [79, 56 + a * .4, 6.9], dir: [-1, 0], slideAt: -75.3 + b * .4, sec: 4 }), o => o.slide > 1.2 && o.top > 12 && o.end[2] > -.1 && o.end[0] < 52.6);
  out.walk = many(3, a => ({ start: [79, 56 + a * .4, 6.9], dir: [-1, 0], sec: 3.4 }), o => o.slide === 0 && o.end[2] > -.1 && o.end[0] < 61);   // 走って下りるだけでは滑らない
  out.up = many(3, a => ({ start: [56.6, 56 + a * .4, 0], dir: [1, 0], sec: 5 }), o => o.end[2] > 6.7);
  out.slope = many(N, (a, b) => ({ start: [70.6, 36.8 + a * .3, 10.6], dir: [1, 0], slideAt: 72.7 + b * .5, sec: 2 }), o => o.slide > .5 && o.top > 7);
  // (3) 五重塔の三層 → 登廊を滑る → 北へ曲がる → 鳥居の棒 → 奥の院の側
  { let good = 0; const bad = []; for (let i = 0; i < N; i++) { const jr = R(), jl = R(), jj = R(), turn = 81.5 + R() * 1.4; put([70.6, 36.8 + jl * .3, 10.6], -Math.PI / 2); key('KeyW', 'keydown'); let ph = 0, up = -1, t = 0, grab = false, end = null;
      for (let k = 0; k < 120 * 7; k++) { const p = D(); if (ph < 2) c.yaw = -Math.PI / 2; if (ph === 0 && p[0] >= 72.6 + jr * .3) { c.crouchPressed = true; ph = 1; } else if (ph === 1 && p[0] >= turn) ph = 2;
        else if (ph >= 2 && c.state !== 'swing') { const want = Math.atan2(-(84.2 - p[0]), (p[1] < 39 ? Math.max(p[1] + 3, 40) : 54) - p[1]); let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 7); }
        if (ph === 2 && p[1] >= 39.2 + jj * .35 && c.onGround) { key('Space', 'keydown'); up = t; ph = 3; } if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } const a = skySwing.active; if (a) { grab = true; if (a.angle >= .68 && a.omega > 1.1 && up < 0) { key('Space', 'keydown'); up = t; } }
        calm(); g.advance(dt); t += dt; if (grab && !skySwing.active && c.onGround) { end = [f(t), ...D()]; break; } }
      if (end && end[3] >= 4.5) good++; else bad.push([ph, turn, ...D()]); } key('KeyW', 'keyup'); key('Space', 'keyup'); out.chain = { good, n: N, bad: bad.slice(0, 3) }; }
  // (5) 追手：人をその場に留めて、下から 1 体
  const chase = (to, from) => { clear(); put(to, 0); const P0 = c.pos.clone(), [x, y, z0] = T.at(...from), z = new g.Zombie(x, y + .01, z0); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; z.hp = 1e6; g.zombies.push(z); let sd = 7; const r0 = Math.random; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; }; let t = 99;
    for (let k = 0; k < 60 * 25; k++) { calm(); c.pos.copy(P0); c.vel.set(0, 0, 0); g.advance(1 / 60); if (z.pos.distanceTo(P0) < 1.7) { t = f(k / 60); break; } } Math.random = r0; clear(); return t; };
  out.chase = [['坂の下 → 坂の上', [78.5, 56, 6.9], [56.6, 56, 0]], ['坂の上 → 坂の下', [57, 56, 0], [79, 56, 6.9]], ['坂の上 → 坂の途中', [67, 56, 3.6], [79, 56, 6.9]], ['東僧房の下 → 裏山', [84.2, 48.5, 4.6], [70, 46, 0]]].map(([n, a, b]) => [n, chase(a, b)]);
  return out; };
(async () => { let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= !!v; };
  let { page, errors, close } = await open({ query: '&campRush=0&returnRush=0&loopRush=0', port }); let r;
  try { r = await page.evaluate(RUN, N); } finally { await close(); }
  const say = (k, text, need) => check(r[k].good >= Math.ceil(r[k].n * need), `${text} ${r[k].good}/${r[k].n}` + (r[k].bad.length ? ' ' + JSON.stringify(r[k].bad) : ''));
  say('yama', '①東僧房 → 山の鳥居 → 裏山', .85); say('rouka', '②西僧房 → 渡り廊下 2 本 → 経蔵の側', .85); say('taki', '③滑滝を滑って下の流れまで越える', .85); say('slope', '④登廊を滑る', .85); say('chain', '④ → ① 五重塔 → 滑り → 鳥居', .75);
  say('walk', '③走って下りるだけでは滑らない', 1); say('up', '③坂を走って上がれる', 1);
  check(r.chase.every(q => q[1] < 20), '追手が来るまで ' + r.chase.map(q => q.join(' ')).join(' / ') + ' 秒'); check(!errors.length, 'エラーなし ' + errors.slice(0, 2));
  ({ page, errors, close } = await open({ query: '&tv=nogim', port: port + 1 })); try { const o = await page.evaluate(() => ({ bars: SKY_TEMPLE.MAP.bars.map(b => b.id), slides: __game.solids.filter(b => b.slideSlope).length, toro: __game.solids.some(b => /^toro-2/.test(b.temple || '')) })); check(o.bars.length === 1 && !o.slides && o.toro, '?tv=nogim で前の地形 ' + JSON.stringify(o)); } finally { await close(); }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
