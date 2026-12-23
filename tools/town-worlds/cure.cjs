// 踏んだ建物の色が戻る試作（?eras=cure）を、本物の 120 秒のランの足あと（bench/data/night-trails.json）どおりに進めて撮る。1 枚の左＝今の夜明け、右＝踏んで色が戻る。
//   OUT=フォルダ VIEW=roof,west,back AT=5,40,75,110 [RUN=a7cb6e34] node tools/town-worlds/cure.cjs     back … 足あとの走者を後ろから
//   FILM=back:20:32:6,wide:1:119:5 [FROM=0] … 視点:ランの秒:ランの秒:動画の秒。1 秒 20 コマの JPEG
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), out = process.env.OUT || '/tmp', VIEWS = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : require('./views.json');
const views = (process.env.VIEW || 'roof,back').split(','), times = (process.env.AT || '5,40,75,110').split(',').map(Number), trail = require('../../bench/data/night-trails.json').trails[process.env.RUN || 'a7cb6e34'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 480 }, locale: 'ja-JP' }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /skipped|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&channel=dev&eras=cure&clockAt=.2`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && window.skyCure?.ready && window.skyContactShadow, null, { polling: 250 });
    await p.waitForTimeout(1500); await p.locator('#bStart').click(); await p.waitForTimeout(1200);
    await p.evaluate(() => { const S = __skyInternals, G = __game; G.P.invuln = 1e9; G.GAME.spawnT = G.GAME.surgeT = 1e9; for (const z of G.zombies) S.ue.remove(z.m.root); G.zombies.length = 0; skyCure.hold = true; });
    // 1 コマ：秒 t までに踏んだ建物を戻し（戻り途中の色も時刻から決める）、同じ視点を夜明け・色が戻るの順に描いて横に並べる
    const shot = (t, view, type) => p.evaluate(({ t, view, trail, type }) => { const C = skyCure, S = __skyInternals, R = __game.debug.renderer, cam = S.Se;
      const at = u => { const k = Math.min(trail.length - 2, Math.max(0, trail.findIndex(q => q[0] > u) - 1)), A = trail[k], B = trail[k + 1], f = Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))); return [1, 2, 3].map(i => A[i] + (B[i] - A[i]) * f); };
      if (!window.__when) { window.__when = new Map(); C.reset(); for (let u = 0; u < 120; u += .1) { const id = C.visit(...at(u), true); if (id) window.__when.set(id, u); } }
      C.reset(); let n = 0; for (const [id, u] of window.__when) if (u <= t) { C.poke(id, (t - u) / .55); n++; } C.flush();
      skyDawnClock.setFrozen(.18 + .8 * t / 120); let from, to; if (view) [from, to] = view; else { const c = at(t), a = at(t - 1.2), b = at(t + 1.6), d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, x = (b[0] - a[0]) / d, z = (b[2] - a[2]) / d; from = [c[0] - x * 5.5, c[1] + 4.6, c[2] - z * 5.5]; to = [c[0] + x * 6, c[1] + .6, c[2] + z * 6]; }
      const canvas = window.__pair ||= document.createElement('canvas'), W = canvas.width = 1284, H = canvas.height = 480, g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { cam.position.set(...from); cam.lookAt(...to); cam.fov = 74; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        for (const on of [0, 1]) { C.uniforms.cureOn.value = on; R.render(S.ue, cam); g.drawImage(R.domElement, on * 644, 0, 640, H); g.font = '600 20px sans-serif'; g.fillStyle = 'rgba(15,24,34,.8)'; const text = on ? `踏んで色が戻る　${n} / ${C.count}` : '今の夜明け'; g.fillRect(on * 644, 0, g.measureText(text).width + 24, 34); g.fillStyle = '#fff'; g.fillText(text, on * 644 + 12, 24); }
        done([canvas.toDataURL(type, .92), n]); }))); }, { t, view: view === 'back' ? null : VIEWS[view], trail, type });
    const save = (name, url) => fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64')), info = {};
    if (process.env.FILM) { let n = +(process.env.FROM || 0); for (const part of process.env.FILM.split(',')) { const [v, a, b, sec] = part.split(':'), N = Math.round(sec * 20); for (let i = 0; i < N; i++) save(`f${String(n++).padStart(4, '0')}.jpg`, (await shot(+a + (b - a) * i / (N - 1), v, 'image/jpeg'))[0]); } info.frames = n; }
    else for (const t of times) for (const v of views) { const [url, n] = await shot(t, v, 'image/png'); info[t] = n; save(`cure_${v}_${t}.png`, url); }
    console.log(JSON.stringify({ info, errors: [...new Set(errors)].slice(0, 4) }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
