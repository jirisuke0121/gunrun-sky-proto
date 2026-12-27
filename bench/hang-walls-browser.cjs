// 町の壁の取っ手（hang-walls.js、12/08 から既定）を実ゲームの物理で確かめる。docs/HANG_SITES_2026-12-08.md
//   node bench/hang-walls-browser.cjs
// 1) ?hangWalls=0 は前の地図（西の塔・東の橋の取っ手と追手の辺が無い。北の倉の 2 本だけ）
// 2) 既定：取っ手 11 本（塔 3・橋 3・北東の家 5）・追手の辺 6 本（網を作る途中で確保・外れ 0）・見た目・北東の家の当たりの箱
// 3) 人がキー入力だけで：西の塔＝屋根（6.2 m）→ 窓台 → 上の窓台 → 軒 → 塔の屋根（12/22 から低い寄棟。軒 13 m の 0.5 m 上の斜面に立つ）／東の橋＝踊り場（5.5 m）から走って跳ぶ → 持ち送り 2 段 → 軒の石 → 橋の上（12 m）
//    北東の家＝東の倉の台（3.4 m）→ 東の窓台（上へ跳んでも何も無い）→ 左へ跳び移る → 中の窓台 → 上の小窓 → 左へ → 西の窓台 → 軒 → 屋根（11.4 m）
// 4) 地面から取っ手に手が届かない（橋の下の地面で跳ぶ）・踊り場から東の鉄棒 ④ へ跳ぶと、石の持ち送りではなく鉄棒をつかむ
//    北東の家の屋根へ、取っ手を使わずに着かない（隣の家・高い通路・台・北の通りから走って跳ぶ）
// 5) 追手が取っ手を伝って上がる（壁登りではなく）：塔の上・橋の上・北東の家の屋根の人を、下の床に置いた追手が追う
// 6) ぶら下がる人は無敵ではない（12/08 夜、本人「ここにいるだけで無敵状態になってる」）：いちばん下の窓台の人を台の追手が足からつかむ・
//    上の小窓の人へ追手が取っ手を上がって来てつかむ（?hangChase=0 の前はどちらも届かない）
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
const setup = () => {
  const g = __game, I = __skyInternals, c = I.c;
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99; c.invuln = 1e9;
};
const human = () => {
  const g = __game, I = __skyInternals, c = I.c, dt = 1 / 120, H = skyLedgeHang, out = {};
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (sec, until) => { for (let i = 0; i < sec * 120; i++) { c.invuln = 1e9; g.advance(dt); if (until && until()) return true; } return false; };
  const st = () => ({ x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2), hang: H.current()?.hold.id || null, ground: c.onGround });
  const up = () => { run(.2); c.jumpBuf = .15; run(.7); return st(); };
  // 西の塔
  g.placeAt({ x: -48.6, y: 6.22, z: 4.2, yaw: -Math.PI / 2 }); c.vel.set(0, 0, 0); run(.3); c.yaw = -Math.PI / 2;
  key('KeyW', 'keydown'); c.jumpBuf = .15; run(1, () => H.current()); key('KeyW', 'keyup'); out.tower = [st(), up(), up()];
  key('KeyW', 'keydown'); run(1.5, () => c.onGround && c.pos.y > 12.8); key('KeyW', 'keyup'); out.tower.push(st());
  // 東の橋
  g.placeAt({ x: 20.7, y: 5.52, z: 3.4, yaw: 0 }); c.vel.set(0, 0, 0); run(.3); c.yaw = 0;
  key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(2, () => c.pos.z < .85); c.jumpBuf = .15; run(1.2, () => H.current()); key('ShiftLeft', 'keyup'); key('KeyW', 'keyup');
  out.bridge = [st(), up(), up()];
  key('KeyW', 'keydown'); run(1.5, () => c.onGround && c.pos.y > 11.9); key('KeyW', 'keyup'); out.bridge.push(st());
  // 地面から（橋の持ち送りの真下で、壁へ向かって跳ぶ）
  g.placeAt({ x: 20.9, y: .02, z: .2, yaw: 0 }); c.vel.set(0, 0, 0); run(.3); c.yaw = 0;
  key('KeyW', 'keydown'); c.jumpBuf = .15; let grab = null; run(1.2, () => (grab = H.current()?.hold.id || null)); key('KeyW', 'keyup'); out.ground = grab;
  // 踊り場から東の鉄棒 ④ へ（鉄棒の道の始まり）。石の持ち送りにはつかまらない
  g.placeAt({ x: 20.7, y: 5.52, z: 1.5, yaw: -Math.PI / 2 }); c.vel.set(0, 0, 0); run(.3); c.yaw = -Math.PI / 2;
  key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(.6); c.jumpBuf = .15; let hold = null, bar = false;
  run(1.5, () => { if (H.current()) hold = H.current().hold.id; if (c.state && c.state !== 'normal' && c.state !== 'ledge') bar = c.state; return hold || bar; });
  key('ShiftLeft', 'keyup'); key('KeyW', 'keyup'); out.toBar = { hold, state: bar, at: st() };
  // 北東の家：台の東から跳んで東の窓台 → 上へ・左へと押す（12/12 から上へでも左上の窓台へ跳ぶ）→ 屋根
  const side = k => { run(.2); key(k, 'keydown'); run(.05); c.jumpBuf = .15; run(.15); key(k, 'keyup'); run(.6); return st(); };
  g.placeAt({ x: 37.2, y: 3.42, z: -16.6, yaw: 0 }); c.vel.set(0, 0, 0); run(.3); c.yaw = 0;
  key('KeyW', 'keydown'); c.jumpBuf = .15; run(1, () => H.current()); key('KeyW', 'keyup');
  out.ne = [st(), up(), side('KeyA'), up(), side('KeyA'), up()];
  key('KeyW', 'keydown'); run(1.5, () => c.onGround && c.pos.y > 11.2); key('KeyW', 'keyup'); out.ne.push(st());
  // 北東の家の屋根へ、取っ手を使わずに：まわりの床から走って跳ぶ（つかんだ取っ手・いちばん高く上がった足の高さ）
  out.neBypass = [];
  for (const [x, y, z, yaw, cond] of [[28.5, 7.4, -19.6, -Math.PI / 2, () => c.pos.x > 30.1], [28.5, 7.4, -20.2, -Math.PI / 2, () => c.pos.x > 30.1],
    [33, 7.4, -13.8, 0, () => c.pos.z < -14.85], [37, 7.4, -13.8, 0, () => c.pos.z < -14.85], [38.5, 7.4, -13.8, 0, () => c.pos.z < -14.85],
    [37, 3.4, -14, 0, () => c.pos.z < -17.05], [34.6, 0, -24.8, Math.PI, () => c.pos.z > -23]]) {
    g.placeAt({ x, y: y + .02, z, yaw }); c.vel.set(0, 0, 0); run(.3); c.yaw = yaw;
    key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(3, cond); c.jumpBuf = .15; let held = null, top = -99;
    run(2.5, () => { top = Math.max(top, c.onGround ? c.pos.y : -99); if (H.current()) held = H.current().hold.id; return false; });
    key('ShiftLeft', 'keyup'); key('KeyW', 'keyup'); out.neBypass.push({ from: [x, y, z], held, top: +top.toFixed(2) });
  }
  return out;
};
const chaser = (C) => {
  const g = __game, I = __skyInternals, c = I.c, ZH = skyZombieHang;
  Object.assign(g.S, { gunOn: false, autoFire: false, aimAuto: false });
  g.placeAt({ x: C.me[0], y: C.me[1] + .02, z: C.me[2], yaw: 0 });
  for (let i = 0; i < 60; i++) { c.invuln = 1e9; g.advance(1 / 60); }
  for (const z of g.zombies.slice(1)) I.ue.remove(z.m.root); g.zombies.length = Math.min(1, g.zombies.length); g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = g.zombies[0]; z.pos.set(C.z[0], C.z[1] + .02, C.z[2]); z.vel.set(0, 0, 0); z.act = null; z.node = g.nodeAt(C.z[0], C.z[1] + .1, C.z[2]);
  const s0 = ZH.stats.started, f0 = ZH.stats.finished; let pillar = false, arrive = null;
  for (let i = 0; i < 60 * 30 && arrive === null; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60);
    if (z.act?.kind === 'pillar') pillar = true; if (z.onGround && z.pos.y > C.top) arrive = +(i / 60).toFixed(1); }
  return { started: ZH.stats.started - s0, finished: ZH.stats.finished - f0, pillar, arrive };
};
// 人を取っ手にぶら下げ（その取っ手の真ん中）、追手を 1 体置く → 噛まれる（噛みつきが体を止める）までの秒・追手が取っ手を伝い始めたか
const hangBite = (C) => {
  const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, ZH = skyZombieHang;
  const h = H.holds.find(q => q.id === C.hold), p = H.place(h, h.len / 2);
  g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(0, 0, 0);
  for (let i = 0; i < 30; i++) { c.invuln = 0; g.advance(1 / 60); }
  for (const z of g.zombies.slice(1)) I.ue.remove(z.m.root); g.zombies.length = Math.min(1, g.zombies.length); g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = g.zombies[0]; z.pos.set(C.z[0], C.z[1] + .02, C.z[2]); z.vel.set(0, 0, 0); z.act = null; z.edge = -1; z.node = g.nodeAt(C.z[0], C.z[1] + .1, C.z[2]);
  const life0 = window.skyChallenge?.life?.() ?? c.life, s0 = ZH.stats.started; let bitten = null;
  for (let i = 0; i < 60 * 15 && bitten === null; i++) { c.life = 99; g.advance(1 / 60); if (!H.current() && !H.active()) { const hz = H.holds.find(q => q.id === C.hold); g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(hz.n.x, hz.n.z) }); c.vel.set(0, 0, 0); }
    if (window.skyBite?.locked || c.invuln > 0 || (I.z?.bloodT || 0) > 0) bitten = +(i / 60).toFixed(1); }
  return { bitten, climbed: ZH.stats.started - s0 };
};
(async () => {
  const d = await open({ page: 'index.html', port: 8979, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangWalls=0' });
  const r0 = await d.page.evaluate(() => ({ on: SKY_HANG_WALLS.on, holds: skyLedgeHang.holds.map(h => h.id), edges: skyZombieHang.stats.edges }));
  const e0 = d.errors.slice(); await d.close();
  check(!r0.on && r0.holds.join() === 'fw-sill,fw-eave' && r0.edges === 2, '?hangWalls=0 は前の地図（北の倉の取っ手 2 本・追手の辺 2 本だけ）', JSON.stringify(r0));
  const a = await open({ page: 'index.html', port: 8980, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangUp=0' });   // ジャンプで登る道を測る（前に倒すだけの上りは hang-auto-browser）
  const b = await open({ page: 'index.html', port: 8981, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangChase=0' });
  const info = await a.page.evaluate(() => ({ sites: SKY_HANG_WALLS.sites.map(s => s.id), holds: skyLedgeHang.holds.map(h => h.id), edges: skyZombieHang.stats.edges,
    reserved: skyZombieHang.reserved, rejects: skyZombieHang.rejects, dress: SKY_HANG_WALLS.dress, houses: SKY_HANG_WALLS.houses,
    house: __skyInternals.jn.filter(b => b.hangWall === 'northeast' && !b.off).length }));
  check(info.sites.join() === 'tower,bridge,northeast' && info.holds.filter(h => /^(tw|br|ne)-/.test(h)).length === 11 && info.dress > 0, '既定：西の塔・東の橋・北東の家の取っ手 11 本と見た目', JSON.stringify({ sites: info.sites, dress: info.dress }));
  check(info.house === 1 && info.houses === 1, '北東の家の当たりの箱が 1 つ（町の箱の一覧に入る）', JSON.stringify({ house: info.house, houses: info.houses }));
  check(info.edges === 8 && info.reserved === 8 && !info.rejects.length, '追手の取っ手の辺：北の倉 2・西の塔 2・東の橋 2・北東の家 2（網を作る途中で確保・外れなし）', JSON.stringify({ edges: info.edges, reserved: info.reserved, rejects: info.rejects }));
  await a.page.evaluate(setup); const h = await a.page.evaluate(human);
  check(h.tower.map(s => s.hang).slice(0, 3).join() === 'tw-sill,tw-loft,tw-eave' && h.tower[3].ground && h.tower[3].y > 12.95 && h.tower[3].y < 13.85, '西の塔：屋根 → 窓台 → 上の窓台 → 軒 → 塔の屋根（13〜13.8 m）', JSON.stringify(h.tower));
  check(h.bridge.map(s => s.hang).slice(0, 3).join() === 'br-ledge,br-ledge2,br-cap' && h.bridge[3].ground && Math.abs(h.bridge[3].y - 12) < .05, '東の橋：踊り場から跳んで持ち送り → 上の持ち送り → 軒の石 → 橋の上（12 m）', JSON.stringify(h.bridge));
  check(h.ground === null, '橋の下の地面から跳んでも取っ手に手が届かない', String(h.ground));
  check(!h.toBar.hold, '踊り場から東の鉄棒 ④ へ跳んでも、石の持ち送りにはつかまらない', JSON.stringify(h.toBar));
  // 12/12 から、倒さないジャンプは次の取っ手へ（ledge-hang.js の NEXT）：東の窓台で上へ跳ぶと、左上の中の窓台へ跳び移る（前は動かず、左へ倒して跳んだ）
  { const seen = h.ne.map(s => s.hang).filter((v, i, a) => v && v !== a[i - 1]);
    check(seen.join() === 'ne-sill,ne-sill2,ne-loft,ne-sill3,ne-eave' && h.ne[6].ground && Math.abs(h.ne[6].y - 11.4) < .05,
      '北東の家：東の窓台 → 中の窓台 → 小窓 → 西の窓台 → 軒 → 屋根（11.4 m）', JSON.stringify(h.ne)); }
  check(h.neBypass.every(b => b.top < 11), '北東の家の屋根へ、取っ手を使わずに着かない（隣の家・高い通路・台・北の通りから走って跳ぶ）', JSON.stringify(h.neBypass));
  check(h.neBypass[5].held === 'ne-sill' && !h.neBypass[6].held, '台の東から跳ぶと東の窓台（道の入口）につかまる・北の通りからは取っ手に手が届かない', JSON.stringify(h.neBypass.slice(5)));
  for (const [name, C] of [['西の塔', { me: [-45.8, 13, 4.2], z: [-48.4, 6.2, 1.5], top: 12.8 }], ['東の橋', { me: [20.5, 12, -3.8], z: [20.7, 5.5, 2.8], top: 11.8 }], ['北東の家', { me: [34.6, 11.4, -21], z: [36.5, 3.4, -15], top: 11.2 }]]) {
    await a.page.evaluate(setup); const z = await a.page.evaluate(chaser, C);
    check(z.started >= 1 && z.finished >= 1 && !z.pillar && z.arrive !== null, name + '：下の床の追手が取っ手を伝って上がってくる（壁登りなし）', JSON.stringify(z));
  }
  for (const [name, C] of [['いちばん下の窓台（台の追手が足をつかむ）', { hold: 'ne-sill', z: [37.2, 3.4, -16.4] }], ['上の小窓（追手が取っ手を上がって来る）', { hold: 'ne-loft', z: [36.5, 3.4, -15] }]]) {
    await a.page.evaluate(setup); const r = await a.page.evaluate(hangBite, C);
    await b.page.evaluate(setup); const o = await b.page.evaluate(hangBite, C);
    check(r.bitten !== null && r.bitten < 15 && o.bitten === null, '北東の家：ぶら下がる人は無敵ではない：' + name, `前（?hangChase=0）${o.bitten ?? '15 秒届かない'} → ${r.bitten ?? '届かない'} 秒 ${JSON.stringify({ climbed: r.climbed })}`);
  }
  const errs = [...a.errors, ...b.errors]; await a.close(); await b.close();
  check(!e0.length && !errs.length, 'ページのエラーなし', [...e0, ...errs].slice(0, 3).join(' / '));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nhang-walls-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
