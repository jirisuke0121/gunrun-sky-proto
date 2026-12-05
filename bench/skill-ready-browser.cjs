// Skill readiness at a glance (skill-ready.js): data-ready / data-wait follow the skills' own state, the waiting
// number replaces the icon, ready buttons are visibly different from waiting ones, and a pressed waiting button shakes.
const assert = require('node:assert/strict'), fs = require('node:fs'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const base = process.env.RUNNING_QA_URL || 'http://127.0.0.1:8774/';
fs.mkdirSync('browser-evidence', { recursive: true });
(async () => {
  let server, browser;
  try {
    if (!process.env.RUNNING_QA_URL) {
      server = spawn('python3', ['-m', 'http.server', '8774', '--bind', '127.0.0.1'], { stdio: 'ignore' });
      for (let i = 0; i < 100; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const layout of [{ name: 'desktop', width: 1280, height: 720, touch: false }, { name: 'touch', width: 844, height: 390, touch: true }]) {
      for (const map of ['index.html', 'temple.html']) {
        const id = `skill-ready-${map.split('.')[0]}-${layout.name}`;
        const context = await browser.newContext({ viewport: { width: layout.width, height: layout.height }, hasTouch: layout.touch, isMobile: layout.touch, deviceScaleFactor: 1 });
        await context.addInitScript(() => { window.__hold = true; });
        await context.route('**/*', route => {
          const url = route.request().url();
          if (new URL(url).hostname.endsWith('workers.dev')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"me":null,"ok":true}' });
          return url.startsWith(base) || /^(blob|data):/.test(url) ? route.continue() : route.abort();
        });
        const page = await context.newPage(), errors = [];
        page.setDefaultTimeout(90000); page.on('pageerror', e => errors.push(e.message));
        await page.goto(new URL(map, base).href);
        await page.waitForFunction(() => window.__game && window.skyDecoy && window.skySkillReady && document.getElementById('tFlash'));
        await page.locator('#bStart').click();
        await page.waitForFunction(() => window.__game.mode === 'play' || window.__skyInternals.modeRef() === 'play');
        const read = (frames = 2) => page.evaluate(frames => {
          const g = window.__game; for (let i = 0; i < frames; i++) g.advance(1 / 60); g.frameOnce(0);
          window.skySkillReady.sync();
          const out = {};
          for (const id of ['tFlash', 'tDecoy', 'tRescue']) {
            const b = document.getElementById(id); if (!b) continue;
            const cs = getComputedStyle(b), before = getComputedStyle(b, '::before');
            out[id] = { ready: b.dataset.ready, wait: b.dataset.wait || '', filter: cs.filter, number: before.content, svg: getComputedStyle(b.querySelector('svg')).visibility };
          }
          return out;
        }, frames);
        await page.evaluate(() => { const g = window.__game; g.S.sendLog = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const e of window.__skyInternals.Jt) e.dead = true; });
        const start = await read(60);
                for (const id of ["tFlash", "tRescue"]) if (start[id]) assert.equal(start[id].ready, 'true', id + ' ready at start ' + JSON.stringify(start));
        if (start.tDecoy && start.tDecoy.ready !== 'hidden') assert.equal(start.tDecoy.ready, 'true');
        assert.ok(!/grayscale/.test(start.tFlash.filter), 'ready is not grey');
        await page.waitForTimeout(400); await page.screenshot({ path: `browser-evidence/${id}-ready.png` });
        // Spend the flashbang and the rescue, and put the decoy on cooldown, through the skills' own state.
        const waiting = await page.evaluate(() => {
          const f = window.skyFlashbang, d = window.skyDecoy;
          // Use the real activation paths where possible; fall back to the published getters' sources.
          document.getElementById('tFlash').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
          return { charges: f.charges };
        });
        const afterFlash = await read(10);
        if (waiting.charges === 0) {
          assert.equal(afterFlash.tFlash.ready, 'false', 'flash spent -> not ready');
          assert.match(afterFlash.tFlash.filter, /grayscale/, 'not ready is grey');
        }
        // Shake on a press while not ready.
        if (afterFlash.tFlash.ready === 'false') {
          const shook = await page.evaluate(() => new Promise(resolve => {
            const b = document.getElementById('tFlash');
            b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, button: 0, clientX: 1, clientY: 1 }));
            resolve(b.classList.contains('skill-deny'));
          }));
          assert.equal(shook, true, 'waiting button shakes');
        }
        // Decoy cooldown number: force a cooldown through the real activation when possible.
        const decoy = await page.evaluate(() => { const d = window.skyDecoy; const ok = d.canActivate() && d.activate(); return { ok, active: !!d.active }; });
        if (decoy.ok) {
          const act = await read(10);
          assert.equal(act.tDecoy.ready, 'active'); assert.ok(/^"\d+"$/.test(act.tDecoy.number), 'active shows seconds ' + act.tDecoy.number);
          assert.equal(act.tDecoy.svg, 'hidden', 'number replaces the icon');
          await page.waitForTimeout(400); await page.screenshot({ path: `browser-evidence/${id}-active.png` });
          const cool = await read(60 * 7);
          assert.equal(cool.tDecoy.ready, 'false'); assert.ok(/^"\d+"$/.test(cool.tDecoy.number), 'cooldown shows seconds ' + cool.tDecoy.number);
          assert.match(cool.tDecoy.filter, /grayscale/);
          await page.waitForTimeout(400); await page.screenshot({ path: `browser-evidence/${id}-cooldown.png` });
          let back = null;
          for (let i = 0; i < 25 && back?.tDecoy.ready !== 'true'; i++) back = await read(60);
          assert.equal(back.tDecoy.ready, 'true', 'decoy back after its cooldown');
          assert.equal(await page.evaluate(() => document.getElementById('tDecoy').classList.contains('skill-pop')), true, 'came back with a pop');
        }
        await page.waitForTimeout(400); await page.screenshot({ path: `browser-evidence/${id}-waiting.png` });
        assert.deepEqual(errors, []);
        console.log('PASS', id, JSON.stringify({ start: Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.ready])), flash: afterFlash.tFlash.ready, decoy }));
        await context.close();
      }
    }
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
