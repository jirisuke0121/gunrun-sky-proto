// Clear scene (clear-scene.js) in the old town: after a clear the result waits for the morning scene; a tap skips it;
// a lost run goes to the result as before; the HUD steps aside and comes back; charred chasers get their own materials
// and the next run puts the shared ones back; ?clearScene=0 is the old timing. Look only: the record is saved at the end
// of the run either way. Runs its own server.   node bench/clear-scene-browser.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const open = async query => {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' });
      await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(180000); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + 'index.html?lang=ja&controlpick=0&hookGuide=0&paraglider=0' + query);
      await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('[data-difficulty=normal]').first().tap(); await p.locator('#bStart').tap();
      await p.waitForFunction(() => window.__game.mode === 'play'); await p.waitForTimeout(800);
      return { ctx, p, errors };
    };
    // Step the game by hand (60 Hz) from just before the end, and read when the result screen took over (game seconds).
    const toEnd = (p, how) => p.evaluate(async how => {
      const G = window.__game, g = window.__skyInternals; window.__hold = true; G.P.invuln = 999;
      const live = g.Jt.filter(e => !e.dead); live.forEach((e, i) => e.pos.set(G.P.pos.x + 2 + i, G.P.pos.y, G.P.pos.z)); // chasers close by: some must char
      g.z.t = 119.9;
      const out = { classOn: false, burnt: 0, sceneAt: null };
      let n = 0;
      for (; n < 60 * 8 && G.mode === 'play'; n++) {
        G.frameOnce(1 / 60); await new Promise(r => requestAnimationFrame(r)); // dawn.js / clear-scene.js run on animation frames
        if (document.documentElement.classList.contains('sky-clear-scene')) out.classOn = true;
        out.burnt = Math.max(out.burnt, g.Jt.filter(e => e.dawnBurn?.length).length);
        if (how === 'skip' && g.z.over && g.z.overT > .5 && out.sceneAt === null) { out.sceneAt = g.z.overT; window.dispatchEvent(new PointerEvent('pointerdown')); }
      }
      return { ...out, overT: +g.z.overT.toFixed(2), reason: g.z.reason, mode: G.mode, classAfter: document.documentElement.classList.contains('sky-clear-scene') };
    }, how);
    // 1. a clear waits for the scene (about 4 s), the HUD steps aside, chasers char
    const a = await open('');
    const clear = await toEnd(a.p, 'clear');
    assert.equal(clear.reason, 'time'); assert.equal(clear.mode, 'over', 'the result came');
    assert.ok(clear.overT > 3.5 && clear.overT < 5, 'the result waits for the scene: ' + clear.overT);
    assert.ok(clear.classOn && !clear.classAfter, 'the HUD steps aside during the scene and comes back');
    assert.ok(clear.burnt > 0, 'chasers char with their own materials: ' + clear.burnt);
    // the next run puts the shared materials back
    await a.p.evaluate(() => window.__game.startGame?.());
    await a.p.waitForFunction(() => window.__game.mode === 'play'); await a.p.evaluate(() => { window.__skyInternals.z.t = 1; });
    await a.p.waitForFunction(() => !window.__skyInternals.Jt.some(e => e.dawnBurn?.length), null, { timeout: 20000 });
    assert.deepEqual(a.errors, []); await a.ctx.close();
    // 2. a tap skips it
    const b = await open('');
    const skipped = await toEnd(b.p, 'skip');
    assert.ok(skipped.sceneAt !== null && skipped.overT < skipped.sceneAt + .2 && skipped.overT < 1.4, 'a tap goes straight to the result: ' + JSON.stringify(skipped));
    assert.deepEqual(b.errors, []); await b.ctx.close();
    // 3. ?clearScene=0: the old timing
    const c = await open('&clearScene=0');
    const plain = await toEnd(c.p, 'clear');
    assert.ok(plain.overT > 1.3 && plain.overT < 1.6 && !plain.classOn, '?clearScene=0 keeps 1.4 s: ' + JSON.stringify(plain));
    assert.deepEqual(c.errors, []); await c.ctx.close();
    console.log('PASS clear scene: a clear waits ' + clear.overT + ' s with the HUD aside and ' + clear.burnt + ' chasers charred, materials back on the next run, a tap skips at ' + skipped.overT + ' s, ?clearScene=0 keeps ' + plain.overT + ' s');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
