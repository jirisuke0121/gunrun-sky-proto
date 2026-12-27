// 寺の鉄棒と滑る坂（docs/TEMPLE_GIMMICKS_2026-12-26.md）：①山の鳥居 ②朽ちた渡り廊下 ③滑滝 ④登廊の滑り。実ゲームで、入り方をばらつかせて走らせる。
//   node bench/temple-gimmicks-browser.cjs   （N=8 で回数）
// (1) 鉄棒は離すと先の床に着く  (2) 坂は滑ったときだけ滝口から飛び出し、次の鳥居の棒に届く（走る・走って跳ぶでは届かない）  (3) 五重塔 → 滑り板 → 鳥居 → 滑滝 → 鳥居 → 講堂の屋根が 1 本でつながる
// (5) 坂の上・裏山の上に人がいても、追手が来る  (6) ?tv=nogim で前の地形
const { open } = require('../tools/temple/harness.cjs'), N = +process.env.N || 8, port = +process.env.PORT || 18961;
const RUN = N => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 120, key = (code, t) => dispatchEvent(new KeyboardEvent(t, { code })), f = v => +v.toFixed(2), D = () => [f(c.pos.x + 36), f(32 - c.pos.z), f(c.pos.y)];
  const clear = () => { for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; }; clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
  let q0 = 7; const R = () => { q0 = (q0 * 16807) % 2147483647; return q0 / 2147483647 * 2 - 1; };
  const calm = () => { c.invuln = 9; c.life = 5; g.GAME.over = false; g.GAME.t = s.z.t = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; };
  const put = (start, yaw) => { for (const k of ['Space', 'KeyW']) key(k, 'keyup'); skySwing.reset(); c.state = 'normal'; calm(); g.setMode('play'); const [x, y, z] = T.at(...start); g.placeAt({ x, y, z, yaw }); Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, crouchPressed: false, hookPressed: false }); c.vel.set(0, 0, 0); for (let i = 0; i < 24 || (i < 480 && c.slideCD > 0) || i < 60; i++) { calm(); g.advance(dt); } };   // 前の走りのスライディングの待ち（約 2 秒）が切れるまで待つ
  // まっすぐ走る：jumpAt で跳ぶ・slideAt でスライディング・鉄棒は rel の角度で離す
  function run({ start, dir, jumpAt, slideAt, sec = 6, rel = .65, slideJump = false }) { const yaw = Math.atan2(-dir[0], dir[1]); put(start, yaw); key('KeyW', 'keydown'); const bars = [], o = { slide: 0, top: 0, land: null }; let up = -1, t = 0, jumped = false, slid = false, air = false;
    for (let k = 0; k < 120 * sec; k++) { if (c.state !== 'swing' && c.state !== 'ledge') c.yaw = yaw; const p = D(), q = p[0] * dir[0] + p[1] * dir[1];
      if (jumpAt != null && !jumped && q >= jumpAt && (c.onGround || slideJump)) { key('Space', 'keydown'); up = t; jumped = true; } if (slideAt != null && !slid && q >= slideAt && skySlopeSlide.canStart()) { c.crouchPressed = true; slid = true; }
      if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } const a = skySwing.active; if (a && a.bar.id !== bars.at(-1)) bars.push(a.bar.id); if (a && a.angle >= rel && a.omega > 1.1 && up < 0) { key('Space', 'keydown'); up = t; }
      calm(); g.advance(dt); t += dt; if (c.state === 'slide') { o.slide += dt; o.top = Math.max(o.top, Math.hypot(c.vel.x, c.vel.z)); }
      if (!c.onGround) air = true; else if (air) { air = false; if (!o.land && (jumpAt == null || bars.length)) { o.land = bars.length ? D() : null; o.sec = f(t); if (bars.length) break; } } }
    key('KeyW', 'keyup'); key('Space', 'keyup'); return { bars, ...o, slide: f(o.slide), top: f(o.top), end: D() }; }
  const many = (n, mk, ok) => { let good = 0; const bad = []; for (let i = 0; i < n; i++) { const o = run(mk(R(), R(), R())); if (ok(o)) good++; else bad.push(o); } return { good, n, bad: bad.slice(0, 3) }; }, out = {};
  out.yama = many(N, (a, b, e) => ({ start: [84.2 + a * .35, 34.5, 6.1], dir: [0, 1], jumpAt: 39 + b * .45, rel: .7 + e * .17 }), o => o.bars[0] === 'yama-torii' && o.land && o.land[2] >= 4.5 && o.land[1] > 46);
  out.rouka = many(N, (a, b, e) => ({ start: [-14.6 + a * .5, 42.4, 3.5], dir: [0, -1], jumpAt: -39.6 + b * .45, rel: .7 + e * .17 }), o => o.bars.length === 2 && o.land && o.land[2] >= 3.4 && o.land[1] < 24);
  // ③ 滑滝：滝口から飛び出し → 滝見の鳥居 → 講堂の大屋根（軒 6.2 m より上）。離す角度は「今！」の窓の端から端まで
  const roof = o => o.bars.join() === 'taki-torii' && o.top > 9 && o.land && o.land[2] > 6.1 && o.land[0] < 48.1;
  out.taki = many(N, (a, b, e) => ({ start: [79.5, 55.95 + a * .5, 6.9], dir: [-1, 0], slideAt: -75.2 + b * .8, rel: .78 + e * .2 }), roof);
  out.takiEarly = many(N, (a, b, e) => ({ start: [79.5, 55.95 + a * .5, 6.9], dir: [-1, 0], slideAt: -75.2 + b * .8, jumpAt: -66 + e * 1.2, slideJump: true, rel: .78 }), roof);   // 滝口の手前で押したジャンプも、滝口まで待つ
  const L = Math.hypot(.4229, .9062), P0 = 71.3 * .4229 + 37.7 * .9062, ita = { start: [70.05, 35.02, 10.6], dir: [.4229 / L, .9062 / L] };
  out.ita = many(N, (a, b, e) => ({ ...ita, start: [70.05 + a * .3, 35.02, 10.6], slideAt: P0 + .5 + b * .4, rel: .78 + e * .2 }), o => o.bars.join() === 'ita-torii' && o.top > 8.5 && o.land && o.land[2] > 6.8 && o.land[2] < 7);
  // 走るだけでは飛び出さない。滝見の鳥居は、走って跳んでも届かない（滑り板の鳥居は、先の縁で跳べば届く）
  out.walk = many(4, (a, b) => ({ start: [79.5, 56 + a * .4, 6.9], dir: [-1, 0], sec: 5, ...(b > 0 ? { jumpAt: -65 } : {}) }), o => o.slide === 0 && !o.bars.length);
  out.walkIta = many(4, () => ({ ...ita, sec: 4 }), o => o.slide === 0 && !o.bars.length);
  // 通し：五重塔の三層 → 滑り板 → 鳥居 → 裏山 → 西へ曲がって滑滝 → 滝口 → 鳥居 → 講堂の屋根
  { let good = 0; const bad = [], secs = []; for (let i = 0; i < N; i++) { const jr = R(), jl = R(), jt = R(), jn = R(); put([70.05 + jl * .3, 35.02, 10.6], Math.atan2(-.4229, .9062)); key('KeyW', 'keydown'); let ph = 0, up = -1, t = 0, wait = 0, end = null; const bars = []; let land1 = null;
      const W = Math.PI / 2; for (let k = 0; k < 120 * 11; k++) { const p = D(), a = skySwing.active; if (a && a.bar.id !== bars.at(-1)) bars.push(a.bar.id);
        if (ph === 0) { c.yaw = Math.atan2(-.4229, .9062); if ((p[0] - 71.3) * .4229 + (p[1] - 37.7) * .9062 > .5 + jr * .4 && skySlopeSlide.canStart()) { c.crouchPressed = true; ph = 1; } }
        else if (ph === 1 && bars.length === 1 && !a && c.onGround) { ph = 2; land1 = D(); wait = t + .12 + jt * .06; }   // 着地してから、親指で向きを変え始めるまで
        else if (ph === 2 && t > wait) { const want = p[0] > 76.5 ? Math.atan2(p[0] - 73.5, 55.95 - p[1]) : W; let d = want - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 7); if (p[0] < 75.7 + jn * .3 && skySlopeSlide.canStart()) { c.crouchPressed = true; ph = 3; c.yaw = W; } }
        if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } if (a && a.angle >= .78 + jr * .15 && a.omega > 1.1 && up < 0) { key('Space', 'keydown'); up = t; }
        calm(); g.advance(dt); t += dt; if (bars.length === 2 && !skySwing.active && c.onGround) { end = D(); break; } }
      if (end && end[2] > 6.1) { good++; secs.push(f(t)); } else bad.push([ph, bars.join(), land1, ...D()]); } key('KeyW', 'keyup'); key('Space', 'keyup'); out.chain = { good, n: N, bad: bad.slice(0, 3), secs }; }
  // 西の続き（12/27）：講堂の大屋根 → 越屋根 → 滑り板 → 幡竿の大車輪 → 西僧房（二）→ 滑り板 → 小堂 → 渡り廊下の梁 2 本 → 池の門。press＝大車輪で押す角度（null＝押さない）
  const nishi = (from, press) => { const j = [R(), R(), R(), R(), R()], W = Math.PI / 2, to = (e, n) => Math.atan2(D()[0] - e, n - D()[1]); put(from === 'roof' ? [47.2, 55.6 + j[0] * .7, 6.5] : [31.4, 52.5 + j[0] * .35, 8.82], W); key('KeyW', 'keydown'); const bars = [], q = {}; let ph = 0, up = -1, t = 0, since = 0, roof = null, low = 99, spun = 0;
    const tap = () => { if (up < 0) { key('Space', 'keydown'); up = t; } }, turn = (a, r = 7) => { let d = a - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * r); };
    for (let k = 0; k < 120 * 16; k++) { const p = D(), a = skySwing.active, e = p[0], n = p[1]; if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } if (a && a.bar.id !== bars.at(-1)) { bars.push(a.bar.id); since = t; }
      if (a) { if (a.bar.giant) { spun = a.over ? 1 : spun; if (press != null && t - since > press && !a.want) tap(); if (press == null && t - since > 4) break; } else if (a.angle >= .74 + j[1] * .12 && a.omega > 1.1) tap(); }
      else if (ph === 0) { if (c.onGround) { if (e > 31.8) { turn(to(Math.min(e - 1.2, 43), 52.5 + j[3] * .25)); if (e < 35.95 + j[2] * .15 && !q.a) { tap(); q.a = 1; } } else { turn(W); if (e < 28.7 + j[2] * .25 && skySlopeSlide.canStart()) { c.crouchPressed = true; ph = 1; } } } }
      else if (ph === 1) { turn(W); if (bars.length && c.onGround) { ph = 2; roof = D(); if (from === 'hata') break; } }
      else if (ph === 2) { turn(to(-3.2, 54.5)); if (e < -2.5 + j[4] * .25 && skySlopeSlide.canStart()) { c.crouchPressed = true; ph = 3; } }
      else { if (e < -8 && c.onGround) ph = 4; if (ph === 4) { turn(bars.at(-1)?.startsWith('rouka') ? Math.PI : to(-14.6, n > 44 ? 43 : 36.4), 9); if (c.onGround) { if (n < 48.3 && n > 46 && !q.b) { tap(); q.b = 1; } if (n < 39.35 && !q.c) { tap(); q.c = 1; } if (bars.at(-1) === 'rouka-2') { low = p[2]; break; } } } }
      calm(); g.advance(dt); t += dt; if (c.pos.y < 1) break; }
    key('KeyW', 'keyup'); key('Space', 'keyup'); return { bars: bars.join(), ph, roof, spun, sec: f(t), low, end: D() }; };
  const times = (n, mk, ok) => { let good = 0; const bad = [], secs = []; for (let i = 0; i < n; i++) { const o = mk(i); if (ok(o)) { good++; secs.push(o.sec); } else bad.push(o); } return { good, n, bad: bad.slice(0, 3), secs }; }, onB2 = o => o.roof && o.roof[2] >= 4.35 && o.roof[0] < 2 && o.roof[0] > -3;
  out.hata = times(N, () => nishi('hata', .3 + (R() + 1) * .8), onB2);   // つかんでから 0.3〜1.9 秒のどこで押しても、回り切ってから飛ぶ
  out.hataHold = times(2, () => nishi('hata', null), o => o.spun && o.bars === 'hata-sao' && o.end[2] > 5);   // 押さなければ、1 回転のあとは普通の振り
  out.nishi = times(N, () => nishi('roof', .5), o => o.bars === 'hata-sao,rouka-1,rouka-2' && o.low >= 3.4);
  // 南の道（12/27 その 2）：経蔵の小堂 → 池の鳥居 → 弁天堂 → 滑り板 → 南の回廊 → 中門 → 滑り板 → 参道の幡竿 → 山門の楼
  const minami = () => { const j = [R(), R(), R(), R(), R()], S = Math.PI, EA = -Math.PI / 2, to = (e, n) => Math.atan2(D()[0] - e, n - D()[1]); put([-14.6 + j[0] * .4, 18.2, 4.12], S); key('KeyW', 'keydown'); const bars = [], q = {}; let ph = 0, up = -1, t = 0, since = 0;
    const tap = () => { if (up < 0) { key('Space', 'keydown'); up = t; } }, turn = (a, r = 7) => { let d = a - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * r); };
    for (let k = 0; k < 120 * 16; k++) { const p = D(), a = skySwing.active, e = p[0], n = p[1], g0 = c.onGround; if (up >= 0 && t - up > .06) { key('Space', 'keyup'); up = -1; } if (a && a.bar.id !== bars.at(-1)) { bars.push(a.bar.id); since = t; ph = { 'ike-torii': 1, 'yake-1': 3 }[a.bar.id] || 5; }
      if (a) { if (a.bar.giant ? t - since > .3 + (j[1] + 1) * .5 && !a.want : a.angle >= .72 + j[1] * .12 && a.omega > 1.1) tap(); }
      else if (ph === 0) { turn(to(e < -9 ? -8 : 0, 12.9 + j[2] * .5)); if (g0 && e > -7.95 + j[3] * .15 && !q.a) { tap(); q.a = 1; } }
      else if (ph === 1) { turn(EA); if (g0) { turn(to(Math.max(e + 2, 8), 13.4 + j[2] * .2)); if (e > 7.95 + j[3] * .2 && skySlopeSlide.canStart()) { c.crouchPressed = true; ph = 2; } } }
      else if (ph === 2) { turn(to(24, 17)); if (g0 && e > 14 && c.state === 'normal') ph = 3; }
      else if (ph === 3) { turn(to(e < 24 ? 30 : Math.min(e + 3, 34), 17)); if (e > 21.2 + j[4] * .2 && e < 23 && g0 && !q.d) { tap(); q.d = 1; } if (e > 31 + j[4] * .12 && g0 && p[2] < 5.6 && !q.b) { tap(); q.b = 1; } if (e > 32.3 && g0 && p[2] > 6 && c.state === 'normal') ph = 4; }
      else if (ph === 4) { turn(e < 34.4 + j[1] * .25 ? to(36.5, 17) : S, 9); if (n < 16.6 && Math.abs(e - 36) < 1.1 && !q.c && skySlopeSlide.canStart()) { c.crouchPressed = true; q.c = 1; } }
      else { turn(S); if (g0) break; }
      calm(); g.advance(dt); t += dt; if (c.pos.y < 1) break; }
    key('KeyW', 'keyup'); key('Space', 'keyup'); return { bars: bars.join(), ph, sec: f(t), end: D() }; };
  out.minami = times(N, minami, o => o.bars === 'ike-torii,yake-1,sando-sao' && o.end[2] > 7.9);
  // (5) 追手：人をその場に留めて、下から 1 体
  Object.assign(g.S, { autoFire: false, aimAuto: false, gunOn: false });   // 撃つと、跳んで来る追手が落とされる
  const chase = (to, from) => { clear(); put(to, 0); const P0 = c.pos.clone(), [x, y, z0] = T.at(...from), z = new g.Zombie(x, y + .01, z0); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; z.hp = 1e6; g.zombies.push(z); let sd = 7; const r0 = Math.random; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; }; let t = 99;
    for (let k = 0; k < 60 * 25; k++) { calm(); c.pos.copy(P0); c.vel.set(0, 0, 0); g.advance(1 / 60); if (z.pos.distanceTo(P0) < 1.7) { t = f(k / 60); break; } } Math.random = r0; clear(); return t; };
  out.chase = [['庭 → 滝の上', [78.5, 56, 6.9], [56.6, 56, 0]], ['滝の上 → 滝口', [65, 56, 4.2], [79, 56, 6.9]], ['庭 → 滝口', [65, 56, 4.2], [57, 53, 0]], ['庭 → 講堂の屋根（着く所）', [46, 56, 6.8], [57, 53, 0]], ['三層 → 滑り板の先', [73.4, 42.2, 8.8], [70, 32, 10.6]], ['東僧房の下 → 滑り板の先', [73.4, 42.2, 8.8], [76, 34, 0]], ['庭 → 西僧房（二）の屋根', [0, 54, 4.5], [18, 53, 0]], ['講堂の屋根 → 西僧房（二）の屋根', [0, 54, 4.5], [40, 52.5, 8.8]], ['庭 → 弁天堂の棟', [4, 13.7, 4.5], [22, 12, 0]], ['庭 → 南の回廊の屋根', [22, 17, 4.9], [30, 24, 0]], ['中庭 → 中門の棟', [36, 17, 6.4], [30, 24, 0]], ['中庭 → 山門の楼', [36, 5.8, 9.6], [30, 24, 0]], ['庭 → 越屋根', [33.8, 52.5, 9.62], [57, 53, 0]], ['東僧房の下 → 裏山', [84.2, 48.5, 4.6], [70, 46, 0]]].map(([n, a, b]) => [n, chase(a, b)]);
  return out; };
(async () => { let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= !!v; };
  let { page, errors, close } = await open({ query: '&campRush=0&returnRush=0&loopRush=0', port }); let r;
  try { r = await page.evaluate(RUN, N); } finally { await close(); }
  const say = (k, text, need) => check(r[k].good >= Math.ceil(r[k].n * need), `${text} ${r[k].good}/${r[k].n}` + (r[k].bad.length ? ' ' + JSON.stringify(r[k].bad) : ''));
  say('yama', '①東僧房 → 山の鳥居 → 裏山', .85); say('rouka', '②西僧房 → 渡り廊下 2 本 → 経蔵の側', .85); say('taki', '③滑滝 → 滝口 → 滝見の鳥居 → 講堂の大屋根', .85); say('takiEarly', '③滝口の手前で早く押しても飛べる', .85);
  say('ita', '④五重塔 → 滑り板 → 鳥居 → 裏山', .85); say('chain', '④ → ③ 五重塔から講堂の屋根まで通し', .75); console.log('     通しの秒数', r.chain.secs.join(' '));
  say('hata', '⑤講堂の滑り板 → 幡竿の大車輪 → 西僧房（二）の屋根', .85); say('hataHold', '⑤押さなければ普通の振りに戻る', 1); say('nishi', '⑤講堂の大屋根から池の門まで通し', .75); console.log('     西の通しの秒数', r.nishi.secs.join(' '));
  say('minami', '⑥経蔵の小堂から山門の楼まで通し', .75); console.log('     南の通しの秒数', r.minami.secs.join(' '));
  say('walk', '③走る・走って跳ぶだけでは棒に届かない', 1); say('walkIta', '④走るだけでは飛び出さない', 1);
  check(r.chase.every(q => q[1] < 20), '追手が来るまで ' + r.chase.map(q => q.join(' ')).join(' / ') + ' 秒'); check(!errors.length, 'エラーなし ' + errors.slice(0, 2));
  ({ page, errors, close } = await open({ query: '&tv=nogim', port: port + 1 })); try { const o = await page.evaluate(() => ({ bars: SKY_TEMPLE.MAP.bars.map(b => b.id), slides: __game.solids.filter(b => b.slideSlope).length, toro: __game.solids.some(b => /^toro-2/.test(b.temple || '')) })); check(o.bars.length === 1 && !o.slides && o.toro, '?tv=nogim で前の地形 ' + JSON.stringify(o)); } finally { await close(); }
  ({ page, errors, close } = await open({ query: '&tv=nofling', port: port + 2 })); try { const o = await page.evaluate(() => ({ bars: SKY_TEMPLE.MAP.bars.length, lips: __game.solids.filter(b => b.slideSlope?.lip).length, slides: __game.solids.filter(b => b.slideSlope).length })); check(o.bars === 4 && !o.lips && o.slides > 50, '?tv=nofling で 1 つ前の地形 ' + JSON.stringify(o)); } finally { await close(); }
  // ⑦ 追手が坂へ降りてくる：滑ればなぎ倒して飛び、走って下りれば噛まれる（fling-foe.js・roof-bowl.js）
  for (const flag of ['', '&flingFoe=0']) { ({ page, errors, close } = await open({ query: '&pack=0&manualFire=1&campRush=0&returnRush=0&loopRush=0' + flag, port: port + 4 })); try { const o = await page.evaluate(() => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 60, key = t => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' })), R = g.debug.renderer, r0 = Math.random; R.render = () => {}; R.clear = () => {}; g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { autoFire: false, gunOn: false });
      const S = { taki: [[80.5, 56, 6.9], [-1, 0]], kawara: [[37, 52.5, 8.82], [-1, 0]], ita: [[70.05, 34, 10.62], [.4229, .9062]], tsuri: [[1, 12.6, 4.52], [1, .1]] }, out = {}; let clock = 14;
      for (const [id, [p, d]] of Object.entries(S)) for (const mode of ['slide', 'run']) { key('keyup'); skySwing.reset(); for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.over = false; g.GAME.t = clock += 9; c.life = 5; c.invuln = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
        for (const a of [[10, 30, 0], [20, 10, 0], [60, 5, 0]]) { const [x, y, z] = T.at(...a), q = new g.Zombie(x, y + .01, z); q.spawnT = 0; g.zombies.push(q); } for (const L of skyFlingFoe.slopes || []) L.last = -1e9;
        const [x, y, z] = T.at(...p), yaw = Math.atan2(-d[0], d[1]); g.placeAt({ x, y, z, yaw }); Object.assign(c, { jumpBuf: 0, slideBuf: 0, slideCD: 0, crouchPressed: false }); c.vel.set(0, 0, 0); const p0 = skyFlingFoe.stats.posted, b0 = g.stats.roofBowls || 0; Math.random = () => .01; for (let k = 0; k < 20; k++) g.advance(dt); key('keydown'); let slid = 0, post = 0, bit = 0;
        for (let k = 0; k < 60 * 4; k++) { if (!skySwing.active) c.yaw = id === 'tsuri' && c.pos.x + 36 > 7.4 ? Math.atan2(-.9, .436) : yaw; if (mode === 'slide' && !slid && skySlopeSlide.canStart()) { c.crouchPressed = true; slid = 1; } g.advance(dt); post = skyFlingFoe.stats.posted - p0; if (c.life < 5) bit = 1; if (slid && (skySwing.active || (slid === 2 && c.onGround))) break; if (slid === 1 && c.state === 'normal' && !c.onGround) slid = 2; }
        Math.random = r0; key('keyup'); (out[mode] ||= []).push([id, post, (g.stats.roofBowls || 0) - b0, bit]); } return out; });
    if (flag) check(Object.values(o).flat().every(v => !v[1] && !v[2]), '?flingFoe=0 では追手が降りてこない ' + JSON.stringify(o)); else { check(o.slide.every(v => v[1] === 1 && v[2] >= 1 && !v[3]), '⑦滑る：降りてきた追手をなぎ倒し、噛まれない [坂, 降りた, 倒した, 噛まれた] ' + JSON.stringify(o.slide)); check(o.run.filter(v => v[1] === 1 && v[3]).length >= 3, '⑦走って下りると噛まれる ' + JSON.stringify(o.run)); } check(!errors.length, 'エラーなし ' + errors.slice(0, 2)); } finally { await close(); } }
  ({ page, errors, close } = await open({ query: '&tv=nosouth', port: port + 5 })); try { const o = await page.evaluate(() => [SKY_TEMPLE.MAP.bars.length, __game.solids.filter(b => /^(ike|tsuri|chuban|sando)-/.test(b.temple || '')).length]); check(o[0] === 8 /* 焼け残りの梁を足して 7 → 8 */ && !o[1], '?tv=nosouth で南の道を足す前の地形 ' + JSON.stringify(o)); } finally { await close(); }
  ({ page, errors, close } = await open({ query: '&tv=nolong', port: port + 3 })); try { const o = await page.evaluate(() => ({ bars: SKY_TEMPLE.MAP.bars.map(b => b.id), lips: __game.solids.filter(b => b.slideSlope?.lip).length, more: __game.solids.filter(b => /^(koshiyane|kawara|sobo|hata)/.test(b.temple || '')).length })); check(o.bars.length === 6 && !o.more && o.lips > 50, '?tv=nolong で西の続きを足す前の地形 ' + JSON.stringify(o)); } finally { await close(); }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
