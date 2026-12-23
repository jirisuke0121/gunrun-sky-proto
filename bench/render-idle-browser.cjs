// 2026-11-29 performance pass (docs/PERF_REVIEW_2026-11-29.md):
//  1. the 3D scene is not drawn at full rate behind the opaque home screen, and is drawn every frame again in play;
//  2. the fixed rope / tunnel markers are merged after the first static merge (旧市街);
//  3. the blood drops are one mesh (one draw call) instead of 140.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium, devices } = require('playwright');
const port = process.env.RENDER_IDLE_PORT || '8876', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  async function open(url) {
    const context = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 420, height: 195 }, deviceScaleFactor: 1 }), page = await context.newPage();
    page.on('pageerror', e => errors.push(url + ': ' + e.message));
    await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0,"recordProtocol":2}' }));
    await page.goto(base + url);
    await page.waitForFunction(() => window.__game && window.skyRenderIdle && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
    return { context, page };
  }
  const frames = (page, ms) => page.evaluate(ms => new Promise(done => { const a = window.skyRenderIdle.snapshot(); let n = 0; const t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick); else { const b = window.skyRenderIdle.snapshot(); done({ frames: n, drawn: b.drawn - a.drawn, skipped: b.skipped - a.skipped, level: b.level }); } };
    requestAnimationFrame(tick); }), ms);
  try {
    for (const url of ['index.html']) {
      const { context, page } = await open(url);
      await page.waitForTimeout(1500);
      const home = await frames(page, 4000);
      assert.equal(home.level, 2, url + ': the home picture covers the canvas: ' + JSON.stringify(home));
      assert.ok(home.drawn >= 4 && home.drawn <= 24, url + ': about 4 draws a second at home: ' + JSON.stringify(home));
      assert.ok(home.skipped > home.drawn, url + ': most home frames are not drawn: ' + JSON.stringify(home));
      await page.evaluate(() => { const g = __game; Object.assign(g.S, g.DEF, { sendLog: false }); g.startGame(); g.P.invuln = 1e9; });
      await page.waitForTimeout(800);
      const play = await frames(page, 3000);
      assert.equal(play.skipped, 0, url + ': every frame is drawn in play: ' + JSON.stringify(play));
      assert.ok(play.drawn >= play.frames - 2, url + ': drawn once per frame in play: ' + JSON.stringify(play));
      // Blood: one mesh, visible only while drops are alive, drawn with as many triangles as live drops.
      const blood = await page.evaluate(async () => { const g = __game, scene = g.debug.scene, cam = g.debug.camera, V = cam.position.constructor; window.__hold = true;
        let mesh = null, loose = 0; scene.traverse(o => { if (o.name === 'Blood drops') mesh = o; });
        for (const o of scene.children) if (o.isMesh && !o.name && o.geometry?.type === 'SphereGeometry' && o.material?.color?.getHex() === 0x9a1010) loose++;
        const d = new V(); cam.getWorldDirection(d); const at = cam.position.clone().addScaledVector(d, 4);
        for (let i = 0; i < 30; i++) window.__gunFx.step(.05); // drops from real hits during the 3 s of play expire first
        const before = mesh.visible; window.__gunFx.hit(true, at, { dead: true, m: null }, d); window.__gunFx.step(.05);
        const live = { visible: mesh.visible, count: mesh.geometry.drawRange.count, perDrop: mesh.geometry.index.count / 140 };
        const p = mesh.geometry.attributes.position.array; let far = 0; for (let i = 0; i < live.count / live.perDrop * (p.length / 140); i += 3) far = Math.max(far, Math.hypot(p[i] - at.x, p[i + 1] - at.y, p[i + 2] - at.z));
        for (let i = 0; i < 30; i++) window.__gunFx.step(.05);
        const after = { visible: mesh.visible, count: mesh.geometry.drawRange.count }; window.__hold = false;
        return { loose, before, live, far, after }; });
      assert.equal(blood.loose, 0, url + ': no separate blood meshes are left');
      assert.equal(blood.before, false, 'hidden with no drops');
      assert.ok(blood.live.visible && blood.live.count === 32 * blood.live.perDrop, url + ': a killing head shot is 32 drops in one mesh: ' + JSON.stringify(blood.live));
      assert.ok(blood.far > .02 && blood.far < 1.5, url + ': the drops are written around the hit point: ' + blood.far);
      assert.ok(!blood.after.visible && blood.after.count === 0, url + ': hidden again once the drops expire: ' + JSON.stringify(blood.after));
      if (url === 'index.html') {
        await page.waitForFunction(() => window.skyLateBatch?.passes >= 2 && window.skyDrawBatch?.passes >= 2, null, { timeout: 40000 });
        const late = await page.evaluate(() => { const scene = __game.debug.scene; let merged = 0, drawn = 0, stripes = 0, ropes = 0;
          scene.traverse(o => { if (o.name === 'Merged static markers') { merged++; if (o.layers.mask) drawn++; } });
          for (const name of ['Rope stations', 'Rope swing', 'Tower tunnel marks']) scene.traverse(o => { if (o.name === name) o.traverse(m => { if (m.isMesh) { m.geometry.type === 'BoxGeometry' && m.geometry.parameters.height === .03 ? stripes++ : ropes++; } }); });
          return { ...window.skyLateBatch, merged, drawn, batches: window.skyDrawBatch.meshes, stripes, ropes, stations: window.SKY_ROPE_STATIONS.STATIONS.length }; });
        // 12/06〜12/08 に足した木の骨組み・倉・石壁の取っ手で、32 m 区画ごとのまとめは 28 個に増えた。12/23 の draw-batch.js がそれをさらに
        // まとめるので、数えるのは、まだ単独で描いている印の数（上限 20 は 11/29 のまま）と、小物のまとめの数。
        // 復帰ロープ1本あたり、柱・腕・床の印9枚の11個（2026-11-29 に7本→2本、大スイングも撤去。前は約111個）。
        assert.ok(late.stations >= 1 && late.objects >= late.stations * 11 && late.merged >= 1 && late.drawn <= 20, 'markers merged into a few meshes: ' + JSON.stringify(late));
        assert.ok(late.batches >= 1 && late.batches <= 45, 'and the small props into a few more: ' + JSON.stringify(late));
        assert.equal(late.stripes, 0, 'no loose floor stripes are left');
        assert.ok(late.ropes >= late.stations * 2, 'the ropes and handles (which move) stay separate: ' + JSON.stringify(late));
        console.log('PASS late batch: ' + late.objects + ' markers -> ' + late.merged + ' meshes, ' + late.ropes + ' moving parts kept');
      }
      await context.close();
      console.log(`PASS ${url}: home ${home.drawn} draws / ${home.frames} frames, play ${play.drawn}/${play.frames}, blood in one mesh`);
    }
    { // ?renderIdle=0 restores drawing every frame at home.
      const { context, page } = await open('index.html?renderIdle=0'); await page.waitForTimeout(1000);
      const home = await frames(page, 2000);
      assert.equal(home.skipped, 0, '?renderIdle=0: ' + JSON.stringify(home));
      await context.close(); console.log('PASS ?renderIdle=0 draws every frame');
    }
    assert.deepEqual(errors, [], 'page errors');
    console.log('render idle browser: ok');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
