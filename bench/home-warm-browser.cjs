// 2026-12-04 (docs/TEMPLE_PERF_2026-12-04.md): home-warm.js does on the home screen what used to land on the start
// tap and the first frames of a run, without changing any answer:
//  1. every zombie leap/drop edge is swept before the run (zombie-routing.js warm finishes);
//  2. the supply spots chosen at the start are the same as without the warm-up (weapon-drops.js landing memo);
//  3. the textures already in the scene are uploaded and their shaders compiled while at home;
//  4. ?homeWarm=0 turns it off.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium, devices } = require('playwright');
const port = process.env.HOME_WARM_PORT || '8881', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  async function open(url) {
    const context = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 420, height: 195 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(url + ': ' + e.message));
    await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0,"recordProtocol":2}' }));
    await page.goto(base + url);
    await page.waitForFunction(() => window.__game && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
    return { context, page };
  }
  // Start a run at a fixed spot and return the supply candidates, timing the start call.
  const start = page => page.evaluate(() => { const g = __game; Object.assign(g.S, g.DEF, { sendLog: false });
    // Same random start spot in both pages.
    let seed = 7; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const a = performance.now(); g.startGame(); const ms = performance.now() - a; g.P.invuln = 1e9;
    return { ms: Math.round(ms), ids: window.skyWeaponDrops.candidateIds().join(',') }; });
  try {
    for (const url of ['temple.html', 'index.html']) {
      const { context, page } = await open(url);
      await page.waitForFunction(() => { const s = window.skyHomeWarm?.stats; return s && s.routing && s.supplies && s.compiles >= 1; }, null, { timeout: 120000 });
      const home = await page.evaluate(() => { const R = __game.debug.renderer, s = window.skyHomeWarm.stats;
        let pending = 0; for (const scene of [__game.debug.scene, __skyInternals.fo]) scene?.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : [])
          for (const k in m) { const t = m[k]; if (t?.isTexture && !t.isRenderTargetTexture && !t.isVideoTexture && t.version > 0 && t.image && t.image.complete !== false && R.properties.get(t).__version !== t.version) pending++; } });
        const checked = window.skyZombieRouting.stats.checked, done = window.skyZombieRouting.warm(0);
        return { ...s, ms: Math.round(s.ms), pending, routingDone: done && window.skyZombieRouting.stats.checked === checked }; });
      assert.ok(home.routingDone, url + ': every leap/drop edge was swept at home ' + JSON.stringify(home));
      assert.equal(home.pending, 0, url + ': no texture in the scene is left for the first frame ' + JSON.stringify(home));
      assert.equal(home.errors, 0, url + ': no warm-up step threw');
      const warm = await start(page);
      await context.close();
      // The same start without the warm-up: identical supply spots.
      const plain = await open(url + '?homeWarm=0');
      const off = await plain.page.evaluate(() => window.skyHomeWarm === undefined);
      assert.ok(off, url + ': ?homeWarm=0 turns it off');
      const cold = await start(plain.page);
      await plain.context.close();
      assert.ok(warm.ids.length > 0, url + ': the run has supply spots');
      assert.equal(warm.ids, cold.ids, url + ': the same supply spots with and without the warm-up');
      console.log(`PASS ${url}: warmed at home in ${home.ticks} ticks (${home.ms} ms, ${home.textures} textures, ${home.compiles} compile pass); ` +
        `start ${cold.ms} ms cold -> ${warm.ms} ms warm; ${warm.ids.split(',').length} supply spots identical`);
    }
    assert.deepEqual(errors, [], 'no page errors');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
