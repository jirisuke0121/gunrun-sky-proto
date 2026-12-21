// 12/21 (本人「BGM等が鳴らないバグある」): a run opened from the map list (temple.html?go=1) must have sound from its first second.
//   iphone  the page may not make sound by itself (WebKit; imitated with navigator.vendor and Chrome's strict autoplay policy):
//           the finished cover waits for one tap, and that tap starts the run with the music playing.
//   early   the same phone, tapped while the page still loads: it starts by itself, with sound.
//   muted   the same phone with the volume at 0: no tap is asked for.
//   chrome  the sound permission carries over from the list tap: it starts by itself, with sound.
// The finger that holds the stick is why sound cannot wait for a tap in play: WebKit counts only a lone, short, still touch.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18897), base = `http://127.0.0.1:${port}/`;
const only = process.argv.find(a => a.startsWith('--case='))?.slice(7);
(async () => {
  let server, browser;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    for (const name of ['iphone', 'early', 'muted', 'chrome']) {
      if (only && only !== name) continue;
      const phone = name !== 'chrome';
      browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
        args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--autoplay-policy=${phone ? 'user-gesture-required' : 'document-user-activation-required'}`] });
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(phone => {
        try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); } catch {}
        if (phone) Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' });
      }, phone);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
      const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(150000);
      if (name === 'chrome') {
        await page.goto(base + 'index.html');
        await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
        await page.evaluate(() => { document.getElementById('onbSplash')?.remove(); document.body.classList.remove('onb-open'); });
        await page.locator('#homeMapButton').tap();
        await Promise.all([page.waitForURL(/temple\.html/), page.locator('.home-map-item[data-map=temple]').tap()]);
      } else await page.goto(base + 'temple.html?go=1', { waitUntil: 'commit' });
      await page.evaluate(() => { document.getElementById('onbSplash')?.remove(); });
      if (name === 'muted') await page.waitForFunction(() => { const u = window.__skyInternals?.U; if (!u) return false; u.volume = 0; return true; }, null, { polling: 20 });
      if (name === 'early') {
        await page.waitForFunction(() => document.querySelector('#homeGoCover u') && window.skyAudioRecovery && window.__game?.mode === 'menu', null, { polling: 20 });
        assert.equal(await page.evaluate(() => !!document.getElementById('homeGoTap')), false, 'still loading');
        await page.touchscreen.tap(420, 120);
        assert.ok(await page.evaluate(() => !!__skyInternals.Ut.ctx), 'a tap on the loading cover opens the sound');
      }
      if (name === 'iphone') {
        await page.locator('#homeGoTap').waitFor();
        await page.waitForTimeout(1500);
        const held = await page.evaluate(() => ({ mode: __game.mode, audio: !!__skyInternals.Ut.ctx, text: document.getElementById('homeGoTap').innerText }));
        assert.deepEqual(held, { mode: 'menu', audio: false, text: 'タップしてスタート' });
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
        await page.locator('#homeGoTap').tap();
      }
      await page.waitForFunction(() => window.__game?.mode === 'play');
      const asked = await page.evaluate(() => !!document.getElementById('homeGoTap'));
      assert.equal(asked, name === 'iphone', 'a tap is asked for only where it is needed');
      await page.waitForFunction(() => document.getElementById('homeGoCover')?.hidden !== false, null, { timeout: 8000 });
      // (muted: only that no tap was asked for; Playwright's own evaluate() counts as an activation, so the context proves nothing)
      if (name !== 'muted') {
        // no further input from here on: the music and the master output must be live by themselves
        await page.waitForFunction(() => window.skyRunMusic?.track?.playing || window.skyRunMusic?.track?.failed, null, { timeout: 60000 });
        const heard = await page.evaluate(async () => {
          const { ctx, master } = __skyInternals.Ut, an = ctx.createAnalyser(), d = new Float32Array(an.fftSize); master.connect(an);
          let peak = 0; for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 50)); an.getFloatTimeDomainData(d); for (const v of d) peak = Math.max(peak, Math.abs(v)); }
          return { state: ctx.state, peak: +peak.toFixed(4), created: skyAudioRecovery.stats.created, track: skyRunMusic.track, log: skyPerfTrace.snapshot()?.audio };
        });
        console.log(name, JSON.stringify(heard));
        assert.equal(heard.state, 'running'); assert.ok(heard.peak > .003, 'sound comes out'); assert.equal(heard.track.playing, true);
        if (heard.log) assert.equal(heard.log.none, 0, 'no silent second in the run record');
      }
      assert.deepEqual(errors, []);
      console.log('ok', name); await browser.close(); browser = null;
    }
    console.log('PASS map list start has sound: one tap where the browser needs it, none where it does not');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
