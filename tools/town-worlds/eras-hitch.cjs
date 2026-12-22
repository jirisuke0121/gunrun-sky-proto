// 時代の切り替え（?eras=1）で止まらないか：ランの時計を 27 秒へ進め、そのまま 9 秒ふつうに動かして、鐘（30 秒）をまたぐ間の
// 1 コマごとの間隔・処理時間と、GPU へ新しく送った物（シェーダー・頂点・画像）を数える。1 回の起動＝初めての切り替え 1 回。
//   Q=eras=1 SLOW=4 node tools/town-worlds/eras-hitch.cjs     SLOW … CPU を何分の 1 に落とすか（スマホの代わりの目安。実機ではない）
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), Q = process.env.Q || 'eras=1', SLOW = +(process.env.SLOW || 1);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP' }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message));
    const t0 = Date.now(); await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&channel=dev&${Q}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation && window.skyContactShadow, null, { polling: 100 });
    const load = Date.now() - t0; await p.waitForTimeout(4000);                                         // ホームの下準備（home-warm.js）
    await p.locator('#bStart').click(); await p.waitForTimeout(1500);
    await p.evaluate(() => { const g = __game; g.P.invuln = 1e9; __skyInternals.z.t = 27; });
    if (SLOW > 1) { const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW }); }
    await p.waitForTimeout(700);
    const r = await p.evaluate(() => new Promise(done => {
      const S = __skyInternals, R = __game.debug.renderer, gl = R.getContext(), n = { link: 0, buf: 0, big: 0, tex: 0 }, size = d => typeof d === 'number' ? d : d?.byteLength || 0;
      const wrap = (k, f) => { const o = gl[k]; gl[k] = function (...a) { f(a); return o.apply(gl, a); }; };
      wrap('linkProgram', () => n.link++); wrap('bufferData', a => { n.buf += size(a[1]); if (size(a[1]) > 65536) n.big++; }); wrap('bufferSubData', a => { n.buf += size(a[2]); }); for (const k of ['texImage2D', 'texSubImage2D', 'texStorage2D']) wrap(k, () => n.tex++);
      const frames = []; let last = performance.now(), before = { ...n }, start = 0; const calls = R.render; let cost = 0; R.render = function (...a) { const t = performance.now(); calls.apply(R, a); cost += performance.now() - t; };
      const loop = now => { const t = S.z.t; frames.push({ t, dt: now - last, render: cost, link: n.link - before.link, buf: n.buf - before.buf, big: n.big - before.big, tex: n.tex - before.tex }); cost = 0; last = now; before = { ...n }; if (t < 35.5 && (start ||= now, now - start < 14000)) return requestAnimationFrame(loop); done({ frames, programs: R.info.programs.length, k: window.skyEra?.k, hidden: document.hidden }); }; requestAnimationFrame(loop);
    }));
    const part = (a, b) => { const f = r.frames.slice(1).filter(x => x.t >= a && x.t < b), d = f.map(x => x.dt).sort((x, y) => x - y), sum = k => f.reduce((s, x) => s + x[k], 0), q = p => +(d[Math.min(d.length - 1, Math.floor(d.length * p))] || 0).toFixed(1); return { frames: f.length, p50: q(.5), p95: q(.95), max: q(1), over50: d.filter(x => x > 50).length, render: +(sum('render') / f.length).toFixed(2), renderMax: +Math.max(...f.map(x => x.render)).toFixed(1), programs: sum('link'), bigBuffers: sum('big'), kbPerFrame: +(sum('buf') / 1024 / f.length).toFixed(0), textures: sum('tex') }; };
    console.log(JSON.stringify({ q: Q, slow: SLOW, load, k: r.k, before: part(27.5, 30), wave: part(30, 33.9), after: part(33.9, 35.5), errors }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1200)); process.exit(1); });
