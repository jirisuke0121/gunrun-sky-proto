// 2026-12-21 (docs/FUNNEL_2026-12-21.md): 入門コースの「本番へ進む」から、ホームを挟まずに本番（イージー）が始まる。
//   PC（マウスで見回す）は読み込みの覆いの上で 1 クリック（ポインターロックはクリックからしか取れない）、
//   PC の自動カメラと Android はそのまま始まる。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18897), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
    for (const [name, touch, camera] of [['PC・マウスで見回す', false, 'before'], ['PC・自動カメラ', false, 'after'], ['スマホ', true, 'after']]) {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1205, height: 678 }, hasTouch: touch, isMobile: touch });
      await ctx.addInitScript(() => {
        try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); } catch {}
        if (!/[?&]go=1/.test(location.search)) return;
        window.__homeShown = 0;
        const look = () => { const g = window.__game, home = document.getElementById('ovStart'), cover = document.getElementById('homeGoCover');
          if (g?.mode === 'menu' && home && !home.hidden && (!cover || cover.hidden)) window.__homeShown++;
          if (!g || g.mode === 'menu') setTimeout(look, 100); };
        addEventListener('DOMContentLoaded', look);
      });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
      const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(150000);
      await page.goto(base + `canyon.html?learn=1&camera=${camera}&controlpick=0&hookGuide=0&guides=0&lang=ja`);
      await page.waitForFunction(() => window.skyGuidedIntro?.finish && window.skyStartReadiness?.ready);
      await Promise.all([page.waitForURL(/index\.html\?learned=1/), page.evaluate(() => window.skyGuidedIntro.finish())]);
      if (camera === 'before') {
        const button = page.locator('#homeGoTap'); await button.waitFor();
        assert.equal(await button.innerText(), 'クリックしてスタート'); assert.equal(await page.evaluate(() => window.__game.mode), 'menu');
        await button.click();
      }
      await page.waitForFunction(() => window.__game?.mode === 'play');
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => ({ tier: window.skyChallenge.id, home: window.__homeShown, url: location.search, camera: window.skyFollowCamera.mode, manual: window.skyFollowCamera.manualLook,
        locked: !!document.pointerLockElement, cover: document.getElementById('homeGoCover')?.hidden !== false, learned: new URLSearchParams(location.search).get('learned') }));
      console.log(name, JSON.stringify(r));
      assert.equal(r.tier, 'easy'); assert.equal(r.home, 0, 'ホームは出ない'); assert.ok(r.cover, '覆いが外れている'); assert.ok(!/[?&]go=1/.test(r.url)); assert.equal(r.learned, '1');
      if (camera === 'before') assert.ok(r.locked, 'マウスで見回せる');
      assert.deepEqual(errors, []); await ctx.close();
    }
    console.log('PASS learned-go');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
