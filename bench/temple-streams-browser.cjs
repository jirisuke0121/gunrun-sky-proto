// 寺の遣水（地面を切った流れ）と、屋根から飛び降りる決め技（docs/TEMPLE_STREAMS_2026-12-25.md）。実ゲームで走らせて確かめる。
//   node bench/temple-streams-browser.cjs
// (1) 走るだけで全部の流れを両方向に渡る（落ちない）  (2) 縁で押すと決め技で渡る  (3) 飛び石は③のピタッと止まる技でつながる  (4) 落ちても、人はどの流れからも出られる
// (5) 塀（3.5 m）・回廊の屋根（4.6 m）から押すと④の前宙で降りる  (6) 向こう岸の追手が渡って来る
const { steady } = require('../tools/loop-bot/steady.cjs');
const RUN = ([list, stones]) => { const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault, rr = g.debug.renderer, out = []; rr.render = () => {}; rr.clear = () => {}; if (!window.__on) { __vclock.on(); window.__on = 1; }
  Object.assign(g.S, { sendLog: false, autoFire: false, gunOn: false }); g.PACE.off = g.SCR.off = g.MARK.off = true;
  const step = () => { __vclock.step(1000 / 60); g.advance(1 / 60); }, quiet = keep => { for (const z of g.zombies) if (z !== keep) z.dead = z.remove = true; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.over = false; c.life = 9; if (g.GAME.t > 100) g.GAME.t = 20; };
  const at = (e, n, h) => SKY_TEMPLE.at(e, n, h), put = (e, n, h, d, v = 6) => { for (const k of Object.keys(g.keys)) g.keys[k] = false; F.reset(); skySwing.reset?.(); const [x, y, z] = at(e, n, h); c.state = 'normal'; c.ledge = null; c.jumpBuf = 0; c.invuln = 0; c.pos.set(x, y + .01, z); c.lastGround.copy(c.pos); c.vel.set(d[0] * v, 0, -d[1] * v); c.yaw = Math.atan2(-d[0], d[1]); if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = c.yaw; c.onGround = true; };
  const run = (e, n, h, d, { press = -1, sec = 3, stop = 1e9 } = {}) => { quiet(); put(e, n, h, d); const [x0, , z0] = at(e, n, h), yaw = c.yaw; let low = 9, t0 = g.stats.gapTricks || 0, kinds = [], pressed = false, s = 0, k = 0; g.keys.KeyW = true;
    for (; k < sec * 60; k++) { quiet(); c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; s = (c.pos.x - x0) * d[0] - (c.pos.z - z0) * d[1]; if (press >= 0 && !pressed && s >= press && c.onGround) { pressed = true; c.jumpBuf = I.U.jumpBuffer; } step(); const n1 = g.stats.gapTricks || 0; if (n1 > t0) { t0 = n1; kinds.push(F.last.kind); } const way = window.skyAscent?.active?.id; if (way && !kinds.includes('道:' + way)) kinds.push('道:' + way); /* 道の入口（滝の道の柱回り）にかかる流れでは、決め技の代わりに道の技で渡る（12/28） */ low = Math.min(low, c.pos.y); if (s >= stop && c.onGround && !F.active) break; }
    g.keys.KeyW = false; return { s: +s.toFixed(1), y: +c.pos.y.toFixed(2), low: +low.toFixed(2), kinds, sec: +(k / 60).toFixed(2), st: c.state }; };
  // 助走は縁の 2.6 m 手前から。足場の点が無ければ（物の中）飛ばす
  const free = (e, n) => { const [x, , z] = at(e, n, 0); return I.oe(x, .05, z, .33, 1.7) && F.world.top(x, z, -.1, .1) !== null; };
  for (const [id, e0, e1, n0, n1] of list) { const ew = !/^(east|west|monk|court-[we])/.test(id), lo = ew ? n0 : e0, hi = /^north/.test(id) ? Math.min(n1, 59.6) : ew ? n1 : e1; if (id === 'garden') continue;   // 北の 2 本は、塀をやめて延びた分（鳥居・幡竿の柱に当たる線になる）を測らない
    for (const q of [.25, .5, .75]) for (const sign of [1, -1]) { const side = lo + (hi - lo) * q, a = sign > 0 ? (ew ? e0 : n0) : (ew ? e1 : n1), from = ew ? [a - sign * 2.6, side] : [side, a - sign * 2.6], d = ew ? [sign, 0] : [0, sign], w = 3;
      const to = ew ? [a + sign * 4.4, side] : [side, a + sign * 4.4]; if (!free(...from) || !free(...to)) { out.push({ id, q, sign, skip: true }); continue; }
      const r = run(...from, 0, d, { stop: 2.6 + w + .4 }), p = run(...from, 0, d, { press: 1.9, stop: 2.6 + w + .4 }); out.push({ id, q, sign, run: r, trick: p }); } }
  // (3) 飛び石：西の岸から石を狙って走る・押す
  const stone = stones.map(([e, n]) => { const g0 = e - .6 - 61.3, r = run(58.7, n, 0, [1, 0], { press: 1.9, stop: 2.6 + g0 + .2, sec: 2.5 }); return { e, n, r }; });
  // (4) 流れの底から出る：底に置いて、岸へ向けて走りながら 0.5 秒ごとに跳ぶ
  const climb = list.map(([id, e0, e1, n0, n1]) => { const ew = !/^(east|west|monk|court-[we])/.test(id); quiet(); const e = (e0 + (id === 'garden' ? e0 + 3 : e1)) / 2, n = (n0 + n1) / 2 + (id === 'garden' ? .5 : 0), d = ew ? [-1, 0] : [0, 1]; put(e, n, -1.8, d, 0); const yaw = c.yaw; g.keys.KeyW = true; let k = 0; for (; k < 360; k++) { quiet(); c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; if (k % 30 === 15) c.jumpBuf = I.U.jumpBuffer; step(); if (c.pos.y > -.1 && c.onGround && c.state === 'normal') break; } g.keys.KeyW = false; return { id, sec: +(k / 60).toFixed(2) }; });
  // (5) 高い所から
  const drops = [['西僧房（一）の下屋 3.5 m', -13, 41, 3.5, [1, 0], 1], ['西僧房（二）の下屋 3.5 m', -5.2, 42.3, 3.5, [-1, 0], 1.2], ['北回廊 → 中庭 4.6 m', 26, 46.6, 4.9, [0, -1], 1.6], ['南回廊 → 参道 4.6 m', 18, 17, 4.9, [0, -1], 2]].map(([name, e, n, h, d, lip]) => { const r = run(e, n, F.world.top(...(p => [p[0], p[2]])(at(e, n, h)), h - 1, h + .5) ?? h, d, { press: Math.max(0, lip - .7), sec: 2.2 }); return { name, r }; });
  // (6) 追手：向こう岸の 5 m 先に 1 体。人は手前 5 m で止まる
  const chase = []; for (const [id, e0, e1, n0, n1] of list) { const ew = !/^(east|west|monk|court-[we])/.test(id), m = ew ? (n0 + n1) / 2 : (e0 + e1) / 2; for (const sign of [1, -1]) { const A = ew ? [sign > 0 ? e0 - 3 : e1 + 3, m] : [m, sign > 0 ? n0 - 3 : n1 + 3], B = ew ? [sign > 0 ? e1 + 2.5 : e0 - 2.5, m] : [m, sign > 0 ? n1 + 2.5 : n0 - 2.5]; if (!free(...A) || !free(...B)) continue;
      quiet(); for (const q of g.NAV.E) if (q.jamT) q.jamT = 0; put(...A, 0, [1, 0], 0); let sd = 7; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; }; const [bx, , bz] = at(...B, 0), z = new g.Zombie(bx, .01, bz); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; z.hp = 1e6; g.zombies.push(z); let t = null, low = 9; const P0 = c.pos.clone();
      for (let k = 0; k < 60 * 12; k++) { quiet(z); c.pos.copy(P0); c.vel.set(0, 0, 0); c.invuln = 1e9; step(); low = Math.min(low, z.pos.y); if (Math.hypot(z.pos.x - P0.x, z.pos.z - P0.z) < 1.6 && Math.abs(z.pos.y - P0.y) < 1) { t = k / 60; break; } } chase.push({ id, sign, t: t && +t.toFixed(1), low: +low.toFixed(1) }); } }
  return { out, stone, climb, drops, chase }; };
// 分身：地面の経路の点のうち「足場がない」と断られる割合（流れで床の箱が細かく分かれ、継ぎ目の上で断られて 5 → 15% になっていた）。鐘楼：回廊の屋根の追手が、すぐ隣の鐘楼へ歩いて来るまでの秒（溝で経路が切れ、30 秒の遠回りをしていた）。
const MORE = () => { const g = __game, c = g.P, nodes = g.NAV.nodes.filter(n => n.y < .5), keep = c.pos.clone(); let no = 0;
  skyDecoy.reset(); for (const n of nodes) { c.state = 'normal'; c.onGround = true; c.pos.set(n.x, n.y + .01, n.z); if (!skyDecoy.canActivate()) no++; } c.pos.copy(keep);
  const z = g.zombies.find(q => !q.dead); for (const q of g.zombies) if (q !== z) q.pos.set(900, 0, 900); __skyInternals.U.gunOn = false;
  const bell = [[-19.8, 7.2], [-21.8, 2.8], [-18, 6]].map(([x, y]) => { g.placeAt({ x: -23, y: 4.62, z: 6, yaw: 0 }); z.pos.set(x, 4.95, y); z.vel.set(0, 0, 0); z.spawnT = z.stun = z.navT = 0; z.edge = -1; z.act = z.rise = z.fall = null;
    for (let i = 0; i < 60 * 40; i++) { c.invuln = 9; z.hp = 9; c.pos.set(-23, 4.61, 6); g.advance(1 / 60); if (z.pos.distanceTo(c.pos) < 1.4) return +(i / 60).toFixed(1); } return 99; });
  return { no: +(no / nodes.length).toFixed(3), bell }; };
(async () => { const s = await steady({ page: 'temple.html', difficulty: 'normal', port: +process.env.PORT || 18937, query: '&campRush=0&returnRush=0&loopRush=0&autoDodge=0&fallSave=0' + (process.env.Q || '') }); let r;
  try { await s.fresh(); const D = await s.page.evaluate(() => { const f = SKY_TEMPLE.MAP.footprint.find(q => q.what === '遣水'); return [f.streams, f.stones]; }); r = await s.page.evaluate(RUN, D); await s.fresh(); r.more = await s.page.evaluate(MORE); } finally { await s.close(); }
  let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= !!v; };
  const done = r.out.filter(o => !o.skip), dry = q => q.low > -.5 && q.y > -.1; if (process.env.SHOW) { for (const o of r.out) console.log(JSON.stringify(o)); console.log(JSON.stringify(r.stone)); }
  const bad = done.filter(o => !dry(o.run)), badT = done.filter(o => !dry(o.trick)), no = done.filter(o => !o.trick.kinds.length);
  check(!bad.length, `走るだけで渡る ${done.length - bad.length}/${done.length}（置けない所 ${r.out.length - done.length}）` + (bad.length ? ' ' + JSON.stringify(bad.map(o => [o.id, o.q, o.sign, o.run])) : ''));
  check(!badT.length && !no.length, `押すと決め技で渡る ${done.length - no.length}/${done.length} ` + JSON.stringify(done.reduce((m, o) => (o.trick.kinds.forEach(k => m[k] = (m[k] || 0) + 1), m), {})) + (no.length || badT.length ? ' ' + JSON.stringify([...no, ...badT].map(o => [o.id, o.q, o.sign, o.trick])) : ''));
  check(r.stone.filter(q => q.r.kinds[0] === 'precision').length >= 3, '飛び石に③で着く ' + r.stone.map(q => q.r.kinds.join('+') || 'なし').join(' / '));
  check(r.climb.every(q => q.sec < 4), '底から岸へ上がる ' + r.climb.map(q => q.id + ' ' + q.sec).join(' / '));
  check(r.drops.every(q => q.r.kinds[0] === 'flip' && Math.abs(q.r.y) < .1), '高い所から前宙で降りる ' + r.drops.map(q => `${q.name}：${q.r.kinds.join('+') || 'なし'} 着地 ${q.r.y}`).join(' / '));
  const slow = r.chase.filter(q => q.t === null || q.t > 8); check(!slow.length, `追手が渡って来る ${r.chase.length - slow.length}/${r.chase.length}・中央 ${r.chase.map(q => q.t ?? 99).sort((a, b) => a - b)[r.chase.length >> 1]} 秒・底へ降りた ${r.chase.filter(q => q.low < -1).length}` + (slow.length ? ' ' + JSON.stringify(slow) : ''));
  check(r.more.no < .07, `地面で分身が断られる割合 ${r.more.no}`); check(r.more.bell.every(t => t < 10), `回廊の屋根から鐘楼へ追手が来るまで ${r.more.bell.join(' / ')} 秒`);
  check(!s.errors.length, 'エラーなし ' + s.errors.slice(0, 3)); console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
