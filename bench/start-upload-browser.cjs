// 12/19：最初のランの最初のフレームで GPU へ送る物（docs/PERF_CONTROLS_2026-12-19.md）。
//   (1) モーフの頂点バッファ（WebGL2 では使われない）を送っていない：最初のランの頂点の転送は 6 MB 未満（前は 24〜27 MB・約 3,500 個）
//   (2) ホームの下準備（home-warm.js の 4）が走者を先に描いてある：ランの間にモーフの 3D テクスチャを作らない
//   (3) その下準備がシェーダーを増やさない・走者を見える状態に残さない・画面の切り抜きを元に戻す
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.START_UPLOAD_PORT || '8897', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const url of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(() => {
        const C = window.__glc = { buf: 0, bytes: 0, tex3d: 0, link: 0 }, P = WebGL2RenderingContext.prototype;
        const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { fn(a); return o.apply(this, a); }; };
        wrap('bufferData', a => { C.buf++; C.bytes += a[1]?.byteLength || (typeof a[1] === 'number' ? a[1] : 0); });
        wrap('texStorage3D', () => C.tex3d++); wrap('linkProgram', () => C.link++);
      });
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      await page.goto(base + url);
      await page.waitForFunction(() => window.__game && window.skyHomeWarm && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      // 下準備が走者を描く直前と直後を拾う
      await page.waitForFunction(() => window.skyHomeWarm.stats.compiles >= 1, null, { timeout: 120000 });
      const pre = await page.evaluate(() => ({ programs: __game.debug.renderer.info.programs.length, primed: window.skyHomeWarm.stats.primed }));
      await page.waitForFunction(() => window.skyHomeWarm.stats.primed, null, { timeout: 60000 });
      const home = await page.evaluate(() => { const g = __game, r = g.debug.renderer, s = g.debug.scene, box = { copy(v) { this.v = [v.x, v.y, v.z, v.w]; return this; } };
        return { programs: r.info.programs.length, tex3d: __glc.tex3d, stats: window.skyHomeWarm.stats, scissorTest: r.getScissorTest(), viewport: r.getViewport(box).v,
          shown: ['Unity challenge human', 'Occluded player silhouette'].filter(n => s.children.find(o => o.name === n)?.visible), size: [r.domElement.clientWidth, r.domElement.clientHeight] }; });
      const run = await page.evaluate(async () => { const C = __glc, b = { ...C }; __game.startGame();
        // 走者が描かれるまで（開幕の機内では隠れている回がある）。最長 600 フレーム
        const human = () => !!__game.debug.scene.children.find(o => o.name === 'Unity challenge human')?.visible; let seen = -1, n = 0; const trace = [];
        await new Promise(done => { const tick = () => { n++; if (n % 20 === 1) trace.push([n, +__game.GAME.t.toFixed(2), window.skyParaglider?.phase || '', human() ? 1 : 0]); if (human() && seen < 0) seen = n; (seen > 0 && n >= seen + 12) || n >= 600 ? done() : requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        return { buf: C.buf - b.buf, mb: +((C.bytes - b.bytes) / 1048576).toFixed(2), tex3d: C.tex3d - b.tex3d, link: C.link - b.link, human: seen > 0, seen, trace: trace.slice(0, 8) }; });
      console.log(url, JSON.stringify({ pre, home, run }));
      assert.ok(home.tex3d > 0, url + ': ホームでモーフのテクスチャが作られていない（走者を先に描けていない）');
      assert.equal(home.stats.errors, 0, url + ': 下準備でエラー');
      if (!pre.primed) assert.equal(home.programs, pre.programs, url + ': 走者を先に描く段でシェーダーが増えた');
      assert.deepEqual(home.shown, [], url + ': 走者が見える状態で残った');
      assert.equal(home.scissorTest, false, url + ': 切り抜きが戻っていない');
      assert.ok(home.viewport[2] > 100 && home.viewport[3] > 100, url + ': 描画範囲が戻っていない ' + home.viewport);
      assert.ok(run.human, url + ': ランで走者が出ていない');
      assert.equal(run.tex3d, 0, url + ': ランの最初にモーフのテクスチャを作った');
      assert.ok(run.mb < 6, url + `: 最初のランの頂点の転送が ${run.mb} MB（6 MB 未満のはず）`);
      await ctx.close();
    }
    assert.deepEqual(errors, []);
    console.log('start-upload browser checks passed');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
