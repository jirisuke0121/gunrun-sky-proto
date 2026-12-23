// イージーの補助（easy-help.js、docs/EASY_HELP_2026-12-23.md）。node bench/easy-help-browser.cjs
//   (1) 立ち止まると逃げ道が光る・道は床の上・追手より先に着ける  (2) 走り出すと消える  (3) 遠くの目印は、光る人には出ない
//   (4) ノーマルは 60 秒を越えるまで・ハードでは出ない・?help=0 で全部なし  (5) hold：10 m 進むまで最初の追手は動かない・12 秒で動く・ノーマルでは働かない
//   (6) 寺でも出る。keep は bench/easy-keep-browser.cjs
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
(async () => {
  const server = await serve(+process.env.PORT || 23341), browser = await launch();
  const open = async (level, query = '', page = 'index.html', best = null) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 640, height: 360 } }); await quiet(context);
    await context.addInitScript(b => { window.__hold = true; localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-render-quality-v1', 'minimum'); if (b) localStorage.setItem('gunrun-night-steps-v1', JSON.stringify({ 'old-town': b })); }, best);
    const p = await context.newPage(), errors = []; p.setDefaultTimeout(240000); p.on('pageerror', e => errors.push(e.message));
    await p.goto(`${server.url}${page}?challengeDebug=1&paraglider=0&skills=0${page === 'index.html' ? '&start_spot=north-roof' : ''}${query}`);
    await p.waitForFunction(() => window.__game && window.skySwing && window.skyParry && window.skyEasyHelp && window.skyStartReadiness?.ready);
    await p.evaluate(d => { const s = document.getElementById('challengeDifficulty'); s.value = d; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); }, level);
    await p.waitForFunction(() => __game.mode === 'play'); return { p, close: async () => { assert.deepEqual(errors, []); await context.close(); } };
  };
  const stand = s => { const g = __game; for (let i = 0; i < s * 60; i++) g.advance(1 / 60); const H = skyEasyHelp; H.paint(.3, 1); const m = __skyInternals.ue.getObjectByName('Easy help glow');
    return { t: g.GAME.t, showing: H.showing, visible: !!m?.visible, tris: m?.geometry.drawRange.count || 0, pts: H.route?.pts.length || 0, len: H.line?.length || 0, feet: H.line?.feet.length || 0, margin: H.route?.margin ?? null,
      floor: (H.line?.out || []).filter(q => !q.air).every(q => __skyInternals.near(q.x - .1, q.z - .1, q.x + .1, q.z + .1).some(s => !s.off && Math.abs(s.maxY - q.y + .05) < .5)), beam: g.MARK_BEAM.some(b => b.visible) }; };
  try {
    let a = await open('easy');
    let r = await a.p.evaluate(stand, 3); console.log('立ち止まる', JSON.stringify(r));
    assert.ok(r.showing && r.visible && r.tris > 100 && r.pts >= 2 && r.len >= 4 && r.feet >= 1, '光らない'); assert.ok(r.margin === null || r.margin > -.7, '追手が先に着く道'); assert.ok(r.floor, '床の無い所を光らせている');
    await a.p.evaluate(() => { window.__hold = false; }); await a.p.waitForFunction(() => document.documentElement.classList.contains('sky-easy-help')); await a.p.waitForTimeout(500);
    assert.equal(await a.p.evaluate(() => __game.MARK_BEAM.some(b => b.visible) || getComputedStyle(document.getElementById('markMark')).display !== 'none'), false, '遠くの目印が残っている');
    r = await a.p.evaluate(() => { window.__hold = true; const g = __game, c = g.P; g.GAME.spawnT = 1e9; for (const z of g.zombies) z.remove = true; let off = null, moved = 0;   // 光る道を走る
      for (let i = 0; i < 60 * 8 && off === null; i++) { const q = skyEasyHelp.route?.pts.find((q, k) => k && Math.hypot(q.x - c.pos.x, q.z - c.pos.z) > .8); if (q) { c.yaw = Math.atan2(-(q.x - c.pos.x), -(q.z - c.pos.z)); if (q.kind && c.onGround && i % 30 === 0) c.jumpBuf = .15; }
        g.keys.KeyW = true; const x = c.pos.x, z = c.pos.z; g.advance(1 / 60); moved += Math.hypot(c.pos.x - x, c.pos.z - z); if (!skyEasyHelp.showing) off = i / 60; } g.keys.KeyW = false; return { off, moved }; });
    console.log('走り出す', JSON.stringify(r)); assert.ok(r.off !== null && r.moved > 5, '走っても消えない'); await a.close();
    for (const [level, best, query, want] of [['normal', null, '', true], ['normal', 61, '', false], ['hard', null, '&unlock=all', false], ['easy', null, '&help=0', false]]) {
      a = await open(level, query, 'index.html', best); r = await a.p.evaluate(stand, 3); console.log(level, best || '', query, JSON.stringify({ showing: r.showing, visible: r.visible, beam: r.beam }));
      assert.equal(r.showing && r.visible, want); if (!want) assert.ok(r.beam, '目印まで消えている'); await a.close(); }
    const hold = ({ walk, s }) => { const g = __game, c = g.P, at = g.zombies.map(z => [z, z.pos.x, z.pos.z]); let first = null; if (walk) c.yaw = -Math.PI / 2;
      for (let i = 0; i < s * 60 && first === null; i++) { g.keys.KeyW = walk; g.advance(1 / 60); if (at.some(([z, x, y]) => Math.hypot(z.pos.x - x, z.pos.z - y) > .4)) first = +g.GAME.t.toFixed(1); } g.keys.KeyW = false; return { first, n: at.length, held: skyEasyHelp.stats.held }; };
    a = await open('easy', '&help=hold'); const still = await a.p.evaluate(hold, { walk: false, s: 16 }); await a.close();
    a = await open('easy', '&help=hold'); const walk = await a.p.evaluate(hold, { walk: true, s: 16 }); await a.close();
    a = await open('easy', '&help=0'); const plain = await a.p.evaluate(hold, { walk: false, s: 16 }); await a.close();
    a = await open('normal', '&help=hold'); const normal = await a.p.evaluate(hold, { walk: false, s: 16 }); await a.close();
    console.log('最初の追手が動く', JSON.stringify({ still, walk, plain, normal }));
    assert.ok(still.first >= 12 && still.first < 14); assert.ok(walk.first < 6 && walk.held > 0); assert.ok(plain.first < 4 && normal.first < 4);
    a = await open('easy', '', 'temple.html'); r = await a.p.evaluate(stand, 3); console.log('寺', JSON.stringify(r)); assert.ok(r.showing && r.visible && r.floor); await a.close();
    console.log('PASS easy-help');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
