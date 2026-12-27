// つながる道の試作（?line=1、town-line.js、docs/TOWN_LINE_2026-12-27.md）
//   node bench/town-line-browser.cjs      （N=24 で回数）
// (1) 既定の町は同じ：足した箱が無い・鉄棒②は普通の振り・お寺の動き（fling-show.js）は切・筒の打ち上げは今までの広場へ
// (2) ?line=1：入り方をばらつかせて、東の塔 → 中央屋上まで通る。筒で押さなければ今までの広場に降りる
// (3) 大飛びと棟で、追手が 1 体ずつ（数は増えない）  (4) 走るだけでは滑り板の先から飛び出さない  (5) 記録は channel:dev になる切り替え
const { open } = require('../tools/temple/harness.cjs'), assert = require('assert'), N = +process.env.N || 8;
(async () => {
  const probe = async (query, press, n) => { const { page, close, errors } = await open({ page: 'index.html', port: 8971, difficulty: 'normal', query, viewport: { width: 480, height: 270 } });
    await page.addScriptTag({ path: __dirname + '/../tools/flow/lib.js' }); await page.addScriptTag({ path: __dirname + '/../tools/town-line/play.js' });
    const r = await page.evaluate(({ press, n }) => { const g = __game, I = __skyInternals, c = g.P; let s = 7; const R = () => { s = s * 16807 % 2147483647; return s / 2147483647 * 2 - 1; };
      const runs = press.map(p => { const out = []; for (let k = 0; k < (p ? n : 2); k++) { const P = TOWN_LINE_PLAY({ j: [R(), R(), R(), R(), R(), R()], press: p }); if (window.skyTownLine) { skyTownLine.last = -1e9; skyTownLine.count = 0; } F.reset(...P.start()); for (let i = 0; i < 1800 && !P.done; i++) { F.quiet(); g.GAME.t = 5; P.tick(); g.advance(1 / 60); } out.push(P.done); } return out; });
      // 走るだけで滑り板へ：先の縁で止まる
      F.reset(-36.6, 15, 3.7, F.yawTo(1, 0)); let slid = false; for (let i = 0; i < 180; i++) { F.quiet(); g.GAME.t = 5; c.yaw = F.yawTo(1, 0); F.K.KeyW = true; g.advance(1 / 60); slid ||= c.state === 'slide'; } F.K.KeyW = false;
      return { boxes: I.jn.filter(b => b.townLine).length, bars: skyOldTownSwingCourse.bars.map(b => b.id + (b.giant ? '*' : '')), fling: !!window.skyFlingShow, runs, walk: { slid, x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(1) }, stats: window.skyTownLine?.stats, rule: skyRuleFlags.RULE.includes('line') }; }, { press, n });
    // 追手つき：通しの間に 1 体ずつ、数は増えない
    if (/line=1/.test(query)) r.live = await page.evaluate(() => { const g = __game, c = g.P; let v = 11; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); g.startGame(); const life = () => { c.life = 9; }; for (let i = 0; i < 720; i++) { life(); g.advance(1 / 60); }
      const P = TOWN_LINE_PLAY({}), [x, y, z, yaw] = P.start(); skySwing.reset(); Object.assign(c, { state: 'normal', slideCD: 0, jumpBuf: 0, crouchPressed: false }); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); const s0 = { ...skyTownLine.stats }; let most = 0; for (let i = 0; i < 1300 && !P.done; i++) { life(); P.tick(); g.advance(1 / 60); most = Math.max(most, g.zombies.filter(e => !e.dead && !e.remove).length); }
      return { done: P.done, deck: skyTownLine.stats.deck - s0.deck, ridge: skyTownLine.stats.ridge - s0.ridge, most, cap: skyChallenge.profile().cap ?? skyChallenge.profile().max ?? null }; });
    await close(); return { ...r, errors: errors.filter(e => !/404/.test(e)) }; };
  const base = await probe('&campRush=0&returnRush=0&loopRush=0', [false], 0), on = await probe('&line=1', [true, false], N);
  console.log(JSON.stringify({ base, on }));
  assert.strictEqual(base.boxes, 0, '既定の町に足した箱が無い'); assert.ok(!base.bars.some(b => /\*|line-/.test(b)), '既定の鉄棒は前のまま'); assert.ok(!base.fling, '既定では、お寺の動きは切'); assert.ok(base.runs[0].every(d => d === '広場'), '既定の打ち上げは西の広場へ');
  assert.ok(on.boxes > 20); assert.ok(on.runs[0].filter(d => d === '終点').length >= N - 1, '通し ' + on.runs[0]); assert.ok(on.runs[1].every(d => d === '広場'), '押さなければ広場へ ' + on.runs[1]);
  assert.ok(!on.walk.slid && on.walk.y > 11.8 && on.walk.x < -28.4, '走るだけでは飛び出さない ' + JSON.stringify(on.walk)); assert.ok(on.live.deck === 1 && on.live.ridge === 1, '追手が 1 体ずつ ' + JSON.stringify(on.live));
  assert.ok(on.rule, 'RULE に入っている'); assert.deepStrictEqual([...base.errors, ...on.errors], []);
  console.log('town-line-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });
