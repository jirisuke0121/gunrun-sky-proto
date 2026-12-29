// つながる道（12/27 から既定、?line=0 で前。town-line.js、docs/TOWN_LINE_2026-12-27.md）
//   node bench/town-line-browser.cjs      （N=24 で回数）
// (1) ?line=0 は前の町と同じ：足した箱が無い・鉄棒②は普通の振り・お寺の動き（fling-show.js）は切・筒の打ち上げは今までの広場へ
// (2) 既定：入り方をばらつかせて、東の塔 → 中央屋上まで通る。筒で押さなくても大飛びになる（12/29 から）
// (2b) 塔の口：輪が出たら押すと飛び込んで筒で上がる（塔の床・途中・斜め）。走って下りるだけでは滑らない・上りでは輪が出ない
// (2c) 決まった技（line-moves.js）：輪が出たら押すだけで、9 つの技が全部つながる
// (3) 大飛びと棟で、追手が 1 体ずつ（数は増えない）  (4) 走るだけでは滑り板の先から飛び出さない  (5) 記録は channel:dev になる切り替え
const { open } = require('../tools/temple/harness.cjs'), assert = require('assert'), N = +process.env.N || 8;
(async () => {
  const probe = async (query, press, n) => { const { page, close, errors } = await open({ page: 'index.html', port: 8971, difficulty: 'normal', query, viewport: { width: 480, height: 270 } });
    await page.addScriptTag({ path: __dirname + '/../tools/flow/lib.js' }); await page.addScriptTag({ path: __dirname + '/../tools/town-line/ring.js' }); await page.addScriptTag({ path: __dirname + '/../tools/town-line/play.js' });
    const r = await page.evaluate(({ press, n }) => { const g = __game, I = __skyInternals, c = g.P; let s = 7; const R = () => { s = s * 16807 % 2147483647; return s / 2147483647 * 2 - 1; };
      const runs = press.map(p => { const out = []; for (let k = 0; k < (p ? n : 2); k++) { const P = TOWN_LINE_PLAY({ j: [R(), R(), R(), R(), R(), R()], press: p }); if (window.skyTownLine) { skyTownLine.last = -1e9; skyTownLine.count = 0; } F.reset(...P.start()); for (let i = 0; i < 1800 && !P.done; i++) { F.quiet(); g.GAME.t = 5; P.tick(); g.advance(1 / 60); } if (p) (window.__chain ||= []).push([P.marks.map(m => m[0]).join('>'), +P.idle.toFixed(2), P.presses]); out.push(P.done); } return out; });
      // 走るだけで滑り板へ：先の縁で止まる
      F.reset(-36.6, 15, 3.7, F.yawTo(1, 0)); let slid = false; for (let i = 0; i < 180; i++) { F.quiet(); g.GAME.t = 5; c.yaw = F.yawTo(1, 0); F.K.KeyW = true; g.advance(1 / 60); slid ||= c.state === 'slide'; } F.K.KeyW = false;
      const walk = { slid, x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(1) };
      // 塔の口（設計書 7 章）：輪が出たら押す → 飛び込んで筒で上がる。塔の床・斜面の途中・斜めの入り。押さずに走って下りても滑らない・上りでは輪が出ない
      const mouth = [[44, -8.6, 42], [44, -6.8, 41.8], [44.2, -8, 39], [34, -8, 32], [27.5, -8.2, 26]].map(([x, z, at]) => { const y = 14.4 - .246 * Math.max(0, 40 - x) + (x < 40 ? .15 : 0), n0 = g.stats.towerTunnel | 0; F.reset(x, y, z, F.yawTo(-1, 0)); if (window.skyTownLine) skyTownLine.last = 5; let hit = 0, lit = 0, slid = 0, up = false; const d0 = window.skyTownLine?.stats.dives | 0;
        for (let i = 0; i < 480 && !up; i++) { F.quiet(); g.GAME.t = 6; F.K.KeyW = true; c.yaw = F.yawTo(-6, (-8 - c.pos.z) * .9); if (window.skyTownLine?.ready) lit++; if (!hit && c.pos.x < at && window.skyTownLine?.ready) { hit = 1; c.jumpBuf = .15; } g.advance(1 / 60); if (c.state === 'slide' && c.pos.x > 16) slid = 1; up = (g.stats.towerTunnel | 0) > n0; } F.K.KeyW = false; return { x, lit: lit > 5, dive: (window.skyTownLine?.stats.dives | 0) - d0, up }; });
      const plain = (x0, d) => { F.reset(x0, 14.4 - .246 * Math.max(0, 40 - x0) + .15, -8, F.yawTo(d, 0)); let lit = 0, slid = 0; for (let i = 0; i < 90; i++) { F.quiet(); g.GAME.t = 6; F.K.KeyW = true; c.yaw = F.yawTo(d, (-8 - c.pos.z) * .3); g.advance(1 / 60); lit += window.skyTownLine?.ready ? 1 : 0; slid += c.state === 'slide' ? 1 : 0; } F.K.KeyW = false; return { lit, slid }; };
      const walkDown = plain(39, -1), walkUp = plain(26, 1), marks = !!I.ue.getObjectByName?.('Line mouth marks');
      // 連打：塔の上から 0.13 秒おきに押し続けても、滑りが切れず（途中で跳び出して落ちず）筒で上がる
      let mash = false; { F.reset(44.4, 14.4, -8, F.yawTo(-1, 0)); const n0 = g.stats.towerTunnel | 0; for (let i = 0; i < 420 && !mash; i++) { F.quiet(); g.GAME.t = 6; F.K.KeyW = true; c.yaw = F.yawTo(-6, (-8 - c.pos.z) * .9); if (window.skyTownLine?.ride ? i % 8 === 0 : window.skyTownLine?.ready) c.jumpBuf = .1; g.advance(1 / 60); mash = (g.stats.towerTunnel | 0) > n0; } F.K.KeyW = false; }
      return { chain: window.__chain || [], mash, mouth, walkDown, walkUp, marks, boxes: I.jn.filter(b => b.townLine).length, bars: skyOldTownSwingCourse.bars.map(b => b.id + (b.giant ? '*' : '')), fling: !!window.skyFlingShow, runs, walk, stats: window.skyTownLine?.stats, rule: skyRuleFlags.RULE.includes('line') }; }, { press, n });
    // 追手つき：通しの間に 1 体ずつ、数は増えない
    if (!/line=0/.test(query)) r.live = await page.evaluate(() => { const g = __game, c = g.P; let v = 11; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); g.startGame(); const life = () => { c.life = 9; }; for (let i = 0; i < 720; i++) { life(); g.advance(1 / 60); }
      const P = TOWN_LINE_PLAY({}), [x, y, z, yaw] = P.start(); skySwing.reset(); Object.assign(c, { state: 'normal', slideCD: 0, jumpBuf: 0, crouchPressed: false }); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); const s0 = { ...skyTownLine.stats }; let most = 0; for (let i = 0; i < 1300 && !P.done; i++) { life(); P.tick(); g.advance(1 / 60); most = Math.max(most, g.zombies.filter(e => !e.dead && !e.remove).length); }
      return { done: P.done, deck: skyTownLine.stats.deck - s0.deck, ridge: skyTownLine.stats.ridge - s0.ridge, most, cap: skyChallenge.profile().cap ?? skyChallenge.profile().max ?? null }; });
    await close(); return { ...r, errors: errors.filter(e => !/404/.test(e)) }; };
  const base = await probe('&line=0&campRush=0&returnRush=0&loopRush=0', [false], 0), on = await probe('&pack=0', [true, false], N);
  console.log(JSON.stringify({ base, on }));
  assert.strictEqual(base.boxes, 0, '?line=0 に足した箱が無い'); assert.ok(!base.bars.some(b => /\*|line-/.test(b)), '?line=0 の鉄棒は前のまま'); assert.ok(!base.fling, '?line=0 では、お寺の動きは切'); assert.ok(base.runs[0].every(d => d === '広場'), '?line=0 の打ち上げは西の広場へ');
  assert.ok(on.boxes > 20); assert.ok(on.runs[0].filter(d => d === '終点').length >= N - 1, '通し ' + on.runs[0]); assert.ok(on.runs[1].every(d => d === '終点'), '大飛びは押さなくても（12/29、bench/far-auto-browser.cjs） ' + on.runs[1]);
  assert.ok(!on.walk.slid && on.walk.y > 11.8 && on.walk.x < -28.4, '走るだけでは飛び出さない ' + JSON.stringify(on.walk)); assert.ok(on.live.deck === 1 && on.live.ridge === 1, '追手が 1 体ずつ ' + JSON.stringify(on.live));
  assert.ok(base.mouth.every(m => !m.dive && !m.lit) && !base.marks, '?line=0 には輪・飛び込み・矢印が無い'); assert.ok(on.mouth.every(m => m.lit && m.dive === 1 && m.up), '輪が出たら押すと上がる ' + JSON.stringify(on.mouth)); assert.ok(on.marks, '矢印'); assert.ok(on.mash, '連打しても上がる'); assert.ok(on.chain.length === N && on.chain.filter(([k, idle, n]) => ['飛び込み', '滑り', '筒', '大飛び', '塔の壁', '柱', '大車輪', '棟の連続', '荷揚げの棒'].every(m => k.includes(m)) && idle < 1.3 && n <= 9).length >= N - 1, '輪が出たら押すだけで、技が全部つながる（走る・跳ぶだけは 1.3 秒まで） ' + JSON.stringify(on.chain));
  assert.ok(on.walkDown.slid === 0 && on.walkDown.lit > 30, '走って下りるだけでは滑らない・輪は出る ' + JSON.stringify(on.walkDown)); assert.strictEqual(on.walkUp.lit, 0, '上りでは輪が出ない');
  assert.ok(on.rule, 'RULE に入っている'); assert.deepStrictEqual([...base.errors, ...on.errors], []);
  console.log('town-line-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });
