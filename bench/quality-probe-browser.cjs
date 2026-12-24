// 最初のプレイの前に測って選ぶ（quality-probe.js、12/24、docs/DEVICE_FPS_2026-12-24.md）を、実ゲームのホームで：
//   (1) 準備ができたら 1 回だけ測り、選んだ設定が端末に残る。カメラ・細かさ・影の設定は元に戻っている（画素の上限を選んだ分だけ変わる）
//   (2) 次に開いたときは測らずに同じ設定で始まる・本人が画質を選んだ端末では測らない・?probe=0 と自動操作のブラウザ（?autoQuality=1 なし）でも測らない
//   (3) 測っている途中で始めたら、何も変えずにやめる。ランは止まらない
//   (4) 選んだ後のランは、その細かさで描かれる・記録（diagnostics.perf.quality）に測った値が載る
//   (5) 決まった速さの端末のまね（描画は数えるだけ・測る間の時計は命令と画素の数だけで進む）：影で詰まる PC＝影を消す・CPU で詰まるスマホと PC・速い PC＝何も変えない・
//       1 回だけ割り込みで遅く出た端末＝もう 1 回測って、変えない
//   (6) 影を消すと決めた後の下準備（home-warm.js）は影なしのシェーダーで済む：走り出して 1 秒より後に、新しいシェーダーを作らない（ハード 25 秒）。ホームで後から画質を替えても、下準備をやり直す
//   この環境の GPU はソフトウェア描画なので、(1) のスマホは「画素で詰まる遅い端末」になる。決め方の場合分けは bench/quality-probe.test.cjs。
//   node bench/quality-probe-browser.cjs
const assert = require('node:assert/strict'); const { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const phone = { viewport: { width: 780, height: 360 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' };
const desktop = { viewport: { width: 960, height: 540 }, locale: 'en-US' };
// GPU の名前が隠れる端末のふり（この環境の名前 SwiftShader は表にあり、最初から最軽量になる）
const hideGpu = () => { const P = WebGL2RenderingContext.prototype, f = P.getParameter; P.getParameter = function (k) { return k === 37446 ? 'Hidden' : f.call(this, k); }; };
// 決まった速さの端末のまね。cpu：命令 1 つの送り出し（ms）・draw：命令 1 つの GPU 側（ms）・mp：100 万画素（ms）・shade：影を調べる分（画素の時間に掛ける）・spike：1 回めの条件だけ遅い（ms）
const emulate = s => {
  const P = WebGL2RenderingContext.prototype, f = P.getParameter; P.getParameter = function (k) { return k === 37446 ? 'Hidden' : f.call(this, k); };
  const real = performance.now.bind(performance), busy = () => window.skyQualityProbe?.state === 'busy'; let frozen = 0, add = 0, last = 0, draws = 0, spike = s.spike || 0;
  performance.now = () => { let v; if (busy()) { frozen ||= real(); v = frozen + add; } else { frozen = add = 0; v = real(); } return last = Math.max(last, v); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[k] = function () { if (busy()) { draws++; add += s.cpu; } };
  const link = P.linkProgram; window.__links = 0; P.linkProgram = function (p) { window.__links++; return link.call(this, p); };
  P.readPixels = function () {
    if (!busy()) return; const { scene, renderer } = __game.debug; let lit = false; if (renderer.shadowMap.enabled) scene.traverse(n => { lit ||= n.receiveShadow; });
    const gpu = 1 + draws * s.draw + this.drawingBufferWidth * this.drawingBufferHeight / 1e6 * s.mp * (lit ? 1 + s.shade : 1), sent = draws * s.cpu; add += .5 + Math.max(0, gpu - sent);
    window.__shots = (window.__shots || 0) + 1; if (window.__shots <= 6) add += spike; draws = 0;
  };
};
(async () => {
  const server = await serve(+process.env.PORT || 23145), browser = await launch();
  const open = async (device, { query = '&autoQuality=1', storage = {}, context: old = null, page: name = 'index.html', init = null, arg } = {}) => {
    const context = old || await browser.newContext(device);
    if (!old) { await quiet(context); await context.addInitScript(storage => { try { if (!localStorage.getItem('gunrun-name')) { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'BOT'); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } } catch {} }, storage); }
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000); if (init) await page.addInitScript(init, arg);
    await page.goto(`${server.url}${name}?lang=en&entry=0&unlock=all&hookGuide=0${query}`); await page.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyGameExtensionsReady === 'true'); return { page, context, errors };
  };
  const state = page => page.evaluate(() => { const r = __game.debug.renderer, c = __game.debug.camera; return { probe: skyQualityProbe.state, log: skyQualityProbe.log, mode: skyRenderQuality.mode, budget: skyRenderQuality.budget, ratio: r.getPixelRatio(), shadows: r.shadowMap.enabled, buffer: [r.domElement.width, r.domElement.height], camera: c.position.toArray().map(v => Math.round(v * 100) / 100), saved: localStorage.getItem('gunrun-render-probe-v1') }; });
  const settle = page => page.waitForFunction(() => !['wait', 'busy'].includes(skyQualityProbe.state), null, { timeout: 200000 });
  try {
    for (const [name, device, map] of [['スマホ・旧市街', phone, 'index.html'], ['スマホ・寺', phone, 'temple.html']]) {
      const a = await open(device, { page: map, init: hideGpu }); await settle(a.page); const s = await state(a.page); console.log(name, JSON.stringify(s));
      assert.equal(s.probe, 'done'); const area = device.viewport.width * device.viewport.height, saved = JSON.parse(s.saved); assert.equal(saved.mode, s.mode); assert.equal(saved.pixels, s.budget);
      // ソフトウェア描画は塗りで詰まる：画素を減らす（0.75〜1.5 倍の間）。下げると決めたので、2 回測っている
      assert.ok(s.budget > 0 && s.buffer[0] * s.buffer[1] <= s.budget * 1.02, '選んだ画素に収まっていない'); assert.ok(s.ratio >= .75 - 1e-6 && s.ratio < 1.5);
      assert.ok(s.log.took > 0 && s.log.base[1] > s.log.small[1]); assert.ok(area > 0); assert.equal(s.log.n, 2);
      if (map === 'index.html') {
        // (4) そのまま始める：同じ細かさ・記録に載る
        await a.page.evaluate(() => { document.getElementById('bStart').click(); }); await a.page.waitForFunction(() => __game.mode === 'play'); await a.page.waitForTimeout(600);
        const run = await a.page.evaluate(() => ({ ratio: __game.debug.renderer.getPixelRatio(), quality: skyPerfTrace.snapshot()?.quality, active: skyRenderQuality.probeWanted })); assert.ok(Math.abs(run.ratio - s.ratio) < .02, `${run.ratio} / ${s.ratio}`); assert.deepEqual(run.quality.log, s.log); assert.equal(run.active, false); assert.deepEqual(a.errors, []); await a.page.close();
        // (2) 開き直し：測らずに同じ
        const b = await open(device, { context: a.context, page: map, init: hideGpu }); await settle(b.page); const t = await state(b.page); assert.equal(t.probe, 'kept'); assert.deepEqual([t.mode, t.budget, t.ratio], [s.mode, s.budget, s.ratio]); assert.equal(await b.page.evaluate(() => skyQualityProbe.ms), 0); assert.deepEqual(b.errors, []); await b.page.close();
      }
      await a.context.close();
    }
    // (5) 決まった速さの端末
    for (const [name, device, arg, mode, pixels, n] of [
      ['影で詰まる PC', desktop, { cpu: .012, draw: .06, mp: 14, shade: .5 }, 'light', null, 2],
      ['CPU で詰まる PC（影の命令も重い）', desktop, { cpu: .04, draw: .02, mp: 4, shade: .1 }, 'light', 0, 2],
      ['速い PC', desktop, { cpu: .004, draw: .004, mp: 1, shade: .2 }, 'high', 0, 1],
      ['CPU で詰まるスマホ', phone, { cpu: .06, draw: .03, mp: 6, shade: 0 }, 'phone', 0, 1],
      ['塗りで詰まるスマホ', phone, { cpu: .01, draw: .02, mp: 40, shade: 0 }, 'phone', null, 2],
      ['1 回だけ割り込まれたスマホ', phone, { cpu: .02, draw: .02, mp: 4, shade: 0, spike: 25 }, 'phone', 0, 2],
    ]) {
      const c = await open(device, { init: emulate, arg }); await settle(c.page); const s = await state(c.page); console.log(name, s.probe, s.mode, s.ratio, JSON.stringify(s.log)); assert.equal(s.probe, 'done'); assert.equal(s.mode, mode, name); assert.equal(s.log.n, n, name);
      assert.equal(s.shadows, mode === 'high'); if (pixels === 0) { assert.equal(s.budget, 0, name); assert.equal(s.ratio, device === phone ? 1.5 : 1, name); }
      if (name === '塗りで詰まるスマホ') assert.ok(s.ratio >= 1 && s.ratio < 1.5, s.ratio);
      // 借りた物は戻っている：影を受ける印・影の設定・カメラ
      const back = await c.page.evaluate(() => { let lit = 0; __game.debug.scene.traverse(n => { if (n.receiveShadow) lit++; }); return { lit, auto: __game.debug.renderer.shadowMap.autoUpdate }; }); assert.ok(back.lit > 100, back.lit); assert.deepEqual(c.errors, []); await c.context.close();
    }
    // (6)
    const warmed = (page, again) => page.waitForFunction(again => { const s = skyHomeWarm.stats; return s.rest && s.primed && (s.again || 0) >= again && skyQualityProbe.state === 'done'; }, again, { timeout: 120000 });
    const built = page => page.evaluate(() => { const g = __game, late = []; window.__hold = true; const sel = document.getElementById('challengeDifficulty'); sel.value = 'hard'; sel.dispatchEvent(new Event('change', { bubbles: true })); g.startGame(); let last = window.__links; const start = last;
      for (let i = 0; i < 60 * 25; i++) { g.P.invuln = 1e9; if (i % 3 === 0) g.frameOnce(1 / 60); else g.advance(1 / 60); if (window.__links > last && g.GAME.t > 1) late.push([+g.GAME.t.toFixed(1), window.__links - last, g.debug.renderer.info.programs.at(-1)?.name]); last = window.__links; } return { late, start: last - start, shadows: g.debug.renderer.shadowMap.enabled, errors: skyHomeWarm.stats.errors }; });
    for (const [name, arg, change, shadows] of [['影を消すと決めた PC', { cpu: .012, draw: .06, mp: 14, shade: .5 }, null, false], ['下準備の後で画質を替えた PC', { cpu: .004, draw: .004, mp: 1, shade: .2 }, 'light', false]]) {
      const c = await open(desktop, { init: emulate, arg }); await warmed(c.page, 0); if (change) { await c.page.evaluate(id => skyRenderQuality.select(id), change); await warmed(c.page, 1); } await c.page.waitForTimeout(2500);
      const r = await built(c.page); console.log(name, JSON.stringify(r), await c.page.evaluate(() => JSON.stringify(skyHomeWarm.stats))); assert.equal(r.shadows, shadows); assert.deepEqual(r.late, [], name + '：ランの途中で新しいシェーダーを作った [秒, 数, 名前]'); assert.equal(r.errors, 0); assert.deepEqual(c.errors, []); await c.context.close();
    }
    for (const [name, options] of [['本人が選んだ', { storage: { 'gunrun-render-quality-v1': 'high' } }], ['遊んで下げてある', { storage: { 'gunrun-render-auto-v1': 'light' } }], ['?probe=0', { query: '&autoQuality=1&probe=0' }], ['自動操作のブラウザ', { query: '' }]]) {
      const c = await open(phone, options); await c.page.waitForTimeout(6000); const s = await state(c.page); console.log(name, s.probe, s.mode, s.ratio); assert.ok(['kept', 'off', 'wait'].includes(s.probe)); assert.equal(s.saved, null); assert.equal(await c.page.evaluate(() => skyQualityProbe.ms), 0); await c.context.close();
    }
    // (3) 1 つめの条件を測った直後に始める
    const d = await open(phone, { init: () => { const t = setInterval(() => { if (window.skyQualityProbe?.state === 'busy') { clearInterval(t); window.__cam0 = __game.debug.renderer.getPixelRatio(); document.getElementById('bStart').click(); } }, 5); } });
    await d.page.waitForFunction(() => window.__cam0 && __game.mode === 'play'); await d.page.waitForTimeout(1500); const e = await state(d.page); console.log('途中で始めた', e.probe, e.ratio, await d.page.evaluate(() => __cam0)); assert.equal(e.probe, 'wait'); assert.equal(e.saved, null); assert.equal(e.ratio, await d.page.evaluate(() => __cam0)); assert.equal(e.budget, 0); assert.deepEqual(d.errors, []); await d.context.close();
  } finally { await browser.close(); server.stop(); }
  console.log('PASS quality-probe');
})().catch(e => { console.error(e); process.exit(1); });
