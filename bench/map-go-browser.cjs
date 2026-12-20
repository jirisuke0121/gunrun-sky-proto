// 2026-12-13 (本人「選択画面タップでそのまま、そのコースでゲーム開始がいい」): a map in the list starts a run on it.
//   1. 旧市街 home, Hard chosen, list → 暁鐘の寺: the temple page opens with ?go=1 behind the loading cover, never shows its
//      own home, starts by itself on Hard, and drops ?go=1 from the address.
//   2. 「ホームへ」 on the temple's result goes back to 旧市街's home.
//   3. On 旧市街's home, the list's 旧市街 starts the run right there.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18893), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => {
      try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); } catch {}
      // A page opened with ?go=1 must never show its own home: sample it while the page is still in the menu.
      if (/[?&]go=1/.test(location.search)) {
        window.__homeShown = 0; window.__coverSeen = 0;
        const look = () => {
          const g = window.__game, home = document.getElementById('ovStart'), cover = document.getElementById('homeGoCover');
          if (g?.mode === 'menu' && home && !home.hidden) { if (cover && !cover.hidden) window.__coverSeen++; else window.__homeShown++; }
          if (!g || g.mode === 'menu') setTimeout(look, 100);
        };
        addEventListener('DOMContentLoaded', look);
      }
    });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(150000);
    const asked = []; page.on('request', r => { if (/temple/.test(r.url())) asked.push(r.url()); });
    // 1
    // 12/20: hard is unlocked on this device (difficulty-unlock.js), so the choice carries to the temple page
    await ctx.addInitScript(() => localStorage.setItem('gunrun-difficulty-unlock-v1', '{"hard":1,"extreme":1}'));
    await page.goto(base + 'index.html');
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    await page.locator('#homeDifficulty [data-difficulty="hard"]').first().tap();
    await page.locator('#homeMapButton').tap();
    const labels = await page.locator('.home-map-go').allInnerTexts();
    assert.deepEqual(labels, ['このマップで始める', 'このマップで始める'], 'each map says a tap starts it');
    // 12/13: while the list is open, the temple page and the files only it uses are fetched ahead.
    // (The page's resource timing buffer is full by now, so the requests are watched instead.)
    for (let i = 0; i < 150 && !asked.some(u => /temple-world\.js/.test(u)); i++) await page.waitForTimeout(100);
    assert.ok(asked.some(u => /temple\.html/.test(u)) && asked.some(u => /temple-world\.js/.test(u)), 'temple prefetched: ' + asked.length);
    const t0 = Date.now();
    await Promise.all([page.waitForURL(/temple\.html\?go=1/), page.locator('.home-map-item[data-map=temple]').tap()]);
    await page.waitForFunction(() => window.__game?.mode === 'play');
    const started = await page.evaluate(() => ({ url: location.href, tier: window.skyChallenge.id, homeShown: window.__homeShown,
      coverSeen: window.__coverSeen, coverGone: document.getElementById('homeGoCover')?.hidden !== false,
      warm: window.skyHomeWarm?.stats && { supplies: window.skyHomeWarm.stats.supplies, compiles: window.skyHomeWarm.stats.compiles } }));
    console.log('temple started in', ((Date.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(started));
    assert.ok(!/[?&]go=1/.test(started.url), 'the address loses ?go=1');
    assert.equal(started.tier, 'hard', 'the difficulty chosen on 旧市街 carries over');
    assert.equal(started.homeShown, 0, 'the temple home is never shown');
    assert.ok(started.coverSeen > 0, 'the loading cover was up while the page was in the menu');
    // the bar is filled 0.5 s after the start (home-focus.js): wait for it rather than racing it
    await page.waitForFunction(() => document.getElementById('homeGoCover')?.getAttribute('aria-valuenow') === '100', null, { timeout: 5000 }).catch(() => {});
    assert.equal(await page.evaluate(() => document.getElementById('homeGoCover')?.getAttribute('aria-valuenow')), '100', 'the bar ends full');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('sky-go')), false, 'the page is shown again');
    await page.waitForFunction(() => document.getElementById('homeGoCover')?.hidden !== false, null, { timeout: 5000 });
    // 2
    await page.evaluate(() => { __game.endGame('caught'); __game.advance(1.5); window.skyChallengeScore?.sync(); });
    await page.waitForFunction(() => document.getElementById('unityResultCard')?.dataset.complete === 'true');
    await Promise.all([page.waitForURL(u => /\/index\.html/.test(u.href)), page.locator('#unityMenu').tap()]);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.__game.mode === 'menu');
    // 3
    await page.locator('#homeMapButton').tap();
    await page.locator('.home-map-item[data-map=old-town]').tap();
    await page.waitForFunction(() => window.__game?.mode === 'play');
    assert.ok(/\/index\.html/.test(page.url()), 'the same map starts on its own page');
    assert.deepEqual(errors, []);
    await ctx.close();
    console.log('PASS map list starts the run (temple prefetched, loading bar to 100%): temple without its home (Hard carried over), back to 旧市街 home, 旧市街 starts in place');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
