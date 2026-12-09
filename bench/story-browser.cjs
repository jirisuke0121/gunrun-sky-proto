// The night-watch story told by the game itself (docs/STORY_2026-11-29.md): the plane flies toward the castle, the castle's
// bell rings once during the descent, the plane passes over the runner as the first supply drops (once a run, not on the
// later drops), the home headline says the goal, ?supplyPlane=0 turns the pass off. Runs its own server.
//   node bench/story-browser.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const run = async query => {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' });
      await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(180000); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + 'index.html?lang=ja&controlpick=0&hookGuide=0&paraglider=1' + query);
      await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      const headline = await p.evaluate(() => document.querySelector('.home-scene-copy h2')?.textContent || '');
      await p.locator('[data-difficulty=normal]').first().tap(); await p.locator('#bStart').tap();
      await p.waitForFunction(() => window.skyParaglider?.phase === 'plane');
      const heading = await p.evaluate(() => { const a = window.skyParaglider.stats.angle, s = window.skySunDir, t = Math.atan2(s.z, s.x); return Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))); });
      // jump off and steer down; read the bell once the glide has started
      let bell = false;
      for (let i = 0; i < 60; i++) { const ph = await p.evaluate(() => window.skyParaglider.phase); if (ph !== 'plane') bell = bell || await p.evaluate(() => !!window.skyDawn?.state?.descentBell); if (ph === 'off' && i > 2) break; await p.locator('#tJump').tap().catch(() => {}); await p.waitForTimeout(400); }
      await p.evaluate(() => { window.__game.P.invuln = 999; });
      // through the first two drops: count the passes of the plane
      // The real-time limits only guard against a hang. The game step is capped at 0.05 s a frame, so where a frame takes about
      // 0.3 s (CI: SwiftShader, no GPU) 21 game seconds take about 2 real minutes (12/09 CI: 18.79 game s in 120 s, the old fixed limit).
      // Keep waiting while the drop clock still moves; stop when it has not moved for 30 s, or after 5 minutes. `real` is the wait in s.
      const passes = await p.evaluate(async () => { let n = 0, was = false; const t0 = performance.now();
        const drops = () => JSON.parse(document.body.dataset.skyWeaponDrops || '{}'), base = drops().spawned; // the opening crates count too
        let seen = drops().elapsed, moved = t0;
        for (;;) {
          const t = performance.now(), e = drops().elapsed;
          if (e >= 21) break;
          if (e > seen) { seen = e; moved = t; }
          if (t - moved > 30000 || t - t0 > 300000) break;
          const now = !!window.skyParaglider.picking; if (now && !was) n++; was = now; window.__game.P.invuln = 999; await new Promise(r => setTimeout(r, 50));
        }
        return { n, timed: drops().spawned - base, elapsed: drops().elapsed, real: Math.round((performance.now() - t0) / 1000) }; });
      await ctx.close();
      return { headline, heading, bell, passes, errors };
    };
    const a = await run('');
    assert.equal(a.headline, '夜明けまで、生き延びろ。', 'the home headline says the goal in the same words as the first-visit card (12/07: no 夜番)');
    assert.ok(a.heading < .65, 'the plane flies toward the castle (the sun side): ' + a.heading.toFixed(2));
    assert.equal(a.bell, true, 'the castle bell rings during the descent');
    assert.ok(a.passes.elapsed >= 21 && a.passes.n === 1, 'one pass of the plane with the first supply, none with the second: ' + JSON.stringify(a.passes));
    assert.deepEqual(a.errors, []);
    const b = await run('&supplyPlane=0');
    assert.ok(b.passes.elapsed >= 21 && b.passes.n === 0, '?supplyPlane=0: no pass: ' + JSON.stringify(b.passes));
    assert.deepEqual(b.errors, []);
    console.log('PASS story: headline, plane toward the castle (' + a.heading.toFixed(2) + ' rad), bell in the descent, one supply pass (' + JSON.stringify(a.passes) + '), ?supplyPlane=0 off');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
