// 12/23 docs/ANDROID_DRAWS_2026-12-23.md: draw-batch.js changes the number of draw calls, not the picture.
// The same frozen moment is drawn with the batch and without it (clocks stopped) along a recorded human run, and the pixels are compared;
// then things change under it (a barrel goes off, a prop moves, a colour changes, the quality changes, home and a new run) and the pictures must still agree.
//   PAGE=temple.html … ／ SHOT_DIR=… で違いの大きい 1 枚を書き出す
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), host = 'https://sky.example.test/', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const pages = process.env.PAGE ? [process.env.PAGE] : ['index.html', 'temple.html'];
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const check = async (page0, shadows) => {
    const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', page0[0] === 't' ? 'trajectory-temple-extreme-120s.json' : 'trajectory-old-town-hard-120s.json'))).samples;
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'ja-JP' }), errors = [];
    await ctx.addInitScript(q => { window.__hold = true; try { localStorage.setItem('gunrun-render-quality-v1', q); } catch {} const now = performance.now.bind(performance); performance.now = () => window.__stopped ?? now(); }, shadows ? 'balanced' : 'phone');
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin + '/' !== host) return r.fulfill({ contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' });
      const f = path.join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); return r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] || 'application/octet-stream' }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/draw batch|Shader Error|WebGLProgram/.test(m.text())) errors.push(m.text()); });
    await p.goto(`${host}${page0}?lang=ja&camera=after&controlpick=0&hookGuide=0&unlock=all&manualFire=1`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && window.skyDrawBatch?.passes >= 2);
    await p.evaluate(T => {
      const G = __game, S = __skyInternals, R = G.debug.renderer, gl = R.getContext(), c = S.c, B = window.skyDrawBatch;
      document.getElementById('challengeDifficulty').value = 'hard'; G.startGame();
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      const place = t => { let i = 0; while (i < T.length - 2 && T[i + 1][0] <= t) i++; const a = T[i]; c.pos.set(a[1], a[2], a[3]); c.vel.set(0, 0, 0); c.yaw = wrap(a[4]); c.pitch = a[5]; G.P.invuln = 1e9; };
      const shot = () => { const calls0 = R.info.render.calls; R.render(S.ue, S.Se); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, w, h, calls: R.info.render.calls }; };
      window.__cmp = (name, t) => {
        if (t !== undefined) { place(t); G.frameOnce(1 / 30); }
        window.__stopped = performance.now(); const random = Math.random; Math.random = () => .5; const r0 = R.info.autoReset; R.info.autoReset = true;
        try {
          R.shadowMap.needsUpdate = true; shot(); const on = shot(), out = B.out; const again = shot(); B.off(); R.shadowMap.needsUpdate = true; shot(); const off = shot(); B.on(); shot();
          let shake = 0, diff = 0, big = 0, noise = 0, max = 0; for (let i = 0; i < on.px.length; i += 4) { const d = Math.max(Math.abs(on.px[i] - off.px[i]), Math.abs(on.px[i + 1] - off.px[i + 1]), Math.abs(on.px[i + 2] - off.px[i + 2])); if (d > 2) diff++; if (d > 24) big++; if (d > max) max = d;
            const w = Math.max(Math.abs(on.px[i] - again.px[i]), Math.abs(on.px[i + 1] - again.px[i + 1]), Math.abs(on.px[i + 2] - again.px[i + 2])); if (Math.abs(on.px[i] - again.px[i]) > 2) noise++; if (w > 24) shake++; }
          const flip = s => { const cv = document.createElement('canvas'); cv.width = s.w; cv.height = s.h; const im = new ImageData(s.w, s.h); for (let y = 0; y < s.h; y++) im.data.set(s.px.subarray((s.h - 1 - y) * s.w * 4, (s.h - y) * s.w * 4), y * s.w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; cv.getContext('2d').putImageData(im, 0, 0); return cv.toDataURL(); };
          const r = { name, diff, big, noise, shake, max, on: on.calls, off: off.calls, out }; if (big > (window.__worst?.big ?? 0)) window.__worst = { big, name, on: flip(on), off: flip(off) }; return r;
        } finally { Math.random = random; R.info.autoReset = r0; window.__stopped = undefined; }
      };
    }, T);
    const rows = []; for (let t = 2; t < 118; t += Number(process.env.STEP || 16)) rows.push(await p.evaluate(t => __cmp('t=' + t, t), t));
    // under change: the item must leave the batch and be drawn by itself
    rows.push(await p.evaluate(() => { const B = skyDrawBatch; window.__moved = []; for (const b of B.batches) { const i = b.items.find(i => i.o.parent === __skyInternals.ue && i.o.matrixAutoUpdate); if (i) { i.o.position.y += 1.5; __moved.push(i.o); } } B.watch.call(null); __skyInternals.ue.updateMatrixWorld(true); return 0; }).then(() => p.evaluate(() => {
      const B = skyDrawBatch; B.watch(); const n = B.out; const G = __game; const S = __skyInternals; return { moved: __moved.length, out: n, drawn: __moved.every(o => o.layers.mask === 1) }; })));
    const moved = rows.pop(); assert.ok(moved.moved > 0 && moved.out >= moved.moved && moved.drawn, 'a moved prop is drawn by itself ' + JSON.stringify(moved));
    await p.evaluate(() => { for (const o of __moved) o.position.y -= 1.5; __skyInternals.ue.updateMatrixWorld(true); skyDrawBatch.watch(); }); assert.ok((await p.evaluate(() => skyDrawBatch.out)) < moved.out, 'and goes back when it returns');
    assert.ok(await p.evaluate(() => { const B = skyDrawBatch, b = B.batches.find(b => b.mesh.material.vertexColors), m = b.items[0].m, hex = m.color.getHex(), was = B.out; m.color.setHex(0x123456); B.watch(); const out = B.out > was, mine = b.items.filter(i => i.m === m).every(i => i.o.layers.mask === 1); m.color.setHex(hex); B.watch(); return out && mine && B.out === was; }), 'a recoloured material leaves and returns');
    assert.ok(await p.evaluate(() => { const B = skyDrawBatch, i = B.batches[0].items[0], was = B.out; i.o.visible = false; B.watch(); const out = B.out > was; i.o.visible = true; B.watch(); return out && B.out === was; }), 'a hidden prop leaves the picture');
    const quality = await p.evaluate(() => { const was = skyDrawBatch.out; skyRenderQuality.apply(); __skyInternals.ue.traverse(o => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; }); skyDrawBatch.watch(); return [was, skyDrawBatch.out]; }); assert.equal(quality[0], quality[1], 'rebuilt shaders do not break the batch');
    rows.push(await p.evaluate(() => __cmp('after changes')));
    const blast = await p.evaluate(() => { const S = skyBlastBarrels, B = skyDrawBatch, b = S.barrels.find(b => { let r; b.mesh?.traverse?.(o => { if (o.isMesh && o.layers.mask === 0) r = 1; }); return r; }) || S.barrels[0], was = B.out; S.detonate(b); for (let i = 0; i < 40; i++) __game.frameOnce(1 / 30); return [was, B.out]; });
    if (page0[0] === 'i') assert.ok(blast[1] > blast[0], 'an exploded barrel leaves the batch ' + blast);
    rows.push(await p.evaluate(() => __cmp('after a blast')));
    await p.evaluate(() => { __game.setMode('menu'); }); await p.waitForTimeout(3500); await p.evaluate(() => { __game.startGame(); }); rows.push(await p.evaluate(() => __cmp('second run', 20)));
    if (process.env.SHOT_DIR) { const w = await p.evaluate(() => window.__worst || null); if (w) for (const k of ['on', 'off']) fs.writeFileSync(path.join(process.env.SHOT_DIR, `batch-${page0.split('.')[0]}-${k}.png`), Buffer.from(w[k].split(',')[1], 'base64')); if (w) console.log('worst', w.name, w.big); }
    if (process.env.VERBOSE) for (const r of rows) console.log(JSON.stringify(r));
    const mean = k => rows.reduce((n, r) => n + r[k], 0) / rows.length;
    console.log(`${page0} ${shadows ? 'shadows' : 'phone'}: ${rows.length} moments, draw calls ${mean('off').toFixed(0)} -> ${mean('on').toFixed(0)}, pixels off by >2: mean ${mean('diff').toFixed(0)} max ${Math.max(...rows.map(r => r.diff))}, by >24: max ${Math.max(...rows.map(r => r.big))}, noise max ${Math.max(...rows.map(r => r.noise))} of 230400`);
    assert.deepEqual(errors, []); assert.ok(mean('on') < mean('off') * (page0[0] === 't' ? .9 : .75), 'fewer draw calls');
    // shake：同じ描き方で 2 回撮っただけでも変わる画素（お寺の揺れる木・霧）。12/28 に 64・65（上限 60）で 2 回落ちたので、その分は引く
    for (const r of rows) assert.ok(r.big - r.shake <= 60 && r.diff <= 700, 'the picture is the same ' + JSON.stringify(r));
    await ctx.close();
  };
  try {
    const jobs = pages.flatMap(p => p[0] === 't' ? [[p, false]] : [[p, false], [p, true]]), errors = [];
    await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const j = jobs.shift(); await check(...j).catch(e => errors.push(e)); } }));
    if (errors.length) { for (const e of errors) console.error(e.message.slice(0, 900)); process.exitCode = 1; } else console.log('PASS draw batch: fewer draw calls, same picture, follows what moves, hides or changes');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
