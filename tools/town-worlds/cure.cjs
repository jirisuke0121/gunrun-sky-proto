// 浄化の試作（?eras=cure）を、本物の 120 秒のランの足あと（bench/data/night-trails.json）どおりに浄化しながら撮る。
//   OUT=フォルダ VIEW=roof,west AT=5,29,31.5,45,75,110 [RUN=536b67cf] node tools/town-worlds/cure.cjs     VIEW=back … 足あとの走者を後ろから
//   Q='' TAG=now … 同じ視点で元の町
//   CHASE=1 … 追手を 3 体並べて近くから撮る（視点は無視）
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), out = process.env.OUT || '/tmp', VIEWS = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : require('./views.json');
const views = (process.env.VIEW || 'roof').split(','), times = (process.env.AT || '5,29,31.5,45,75,110').split(',').map(Number), trail = require('../../bench/data/night-trails.json').trails[process.env.RUN || '536b67cf'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 480 }, locale: 'ja-JP' }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /skipped|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&channel=dev&${process.env.Q ?? 'eras=cure'}&clockAt=.2`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && window.skyLookInfo && (!window.skyCure || window.skyCure.ready) && window.skyContactShadow, null, { polling: 250 }).catch(e => errors.push('wait: ' + e.message.slice(0, 80)));
    await p.waitForTimeout(1500); await p.locator('#bStart').click(); await p.waitForTimeout(1200);
    await p.evaluate(chase => { const S = __skyInternals, G = __game; G.P.invuln = 1e9; G.GAME.spawnT = G.GAME.surgeT = 1e9; if (chase) G.zombies.length > 3 && G.zombies.splice(3).forEach(z => S.ue.remove(z.m.root)); else { for (const z of G.zombies) S.ue.remove(z.m.root); G.zombies.length = 0; } }, process.env.CHASE === '1');
    const info = {};
    if (process.env.FILM) { // FILM=west:0:36:4,… （視点:ランの秒:ランの秒:動画の秒）。1 秒 20 コマの JPEG を OUT へ
      let n = +(process.env.FROM || 0);
      for (const part of process.env.FILM.split(',')) { const [v, a, b, sec] = part.split(':'), N = Math.round(sec * 20); await p.evaluate(() => skyCure.reset());
        for (let i = 0; i < N; i++) { const t = +a + (b - a) * i / (N - 1);
          const jpg = await p.evaluate(({ t, prev, trail, view }) => { const C = skyCure, S = __skyInternals, R = __game.debug.renderer, cam = S.Se, at = u => { const k = Math.min(trail.length - 2, Math.max(0, trail.findIndex(q => q[0] > u) - 1)), A = trail[k], B = trail[k + 1], f = Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))); return [A[1] + (B[1] - A[1]) * f, A[3] + (B[3] - A[3]) * f]; };
            for (let u = prev; u < t; u += .25) C.visit(...at(u)); C.visit(...at(t)); C.hold = t; C.flush(); skyDawnClock.setFrozen(.18 + .8 * t / 120);
            const set = () => { cam.position.set(...view[0]); cam.lookAt(...view[1]); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
            return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { set(); R.render(S.ue, cam); done([R.domElement.toDataURL('image/jpeg', .92), C.rate()]); }))); }, { t, prev: i ? +a + (b - a) * (i - 1) / (N - 1) : 0, trail, view: VIEWS[v] });
          fs.writeFileSync(path.join(out, `f${String(n).padStart(4, '0')}.jpg`), Buffer.from(jpg[0].split(',')[1], 'base64')); n++; } }
      return console.log(JSON.stringify({ frames: n, errors }));
    }
    for (const t of times) {
      info[t] = await p.evaluate(({ t, trail }) => { const C = window.skyCure; if (!C) { skyDawnClock.setFrozen(.18 + .8 * t / 120); return null; } C.reset(); for (const q of trail) if (q[0] <= t) C.visit(q[1], q[3]); C.hold = t; C.flush(); skyDawnClock.setFrozen(.18 + .8 * t / 120); return [C.visited, C.cells, C.rate()]; }, { t, trail });
      await p.waitForTimeout(120);
      for (const v of process.env.CHASE === '1' ? ['chase'] : views) {
        const back = trail.filter(q => q[0] <= t).slice(-3), now = back.at(-1), was = back[0];
        const png = await p.evaluate(({ v, view, now, was, spot }) => { const S = __skyInternals, R = __game.debug.renderer, cam = S.Se; let from, to;
          if (v === 'chase') { from = [spot[1] - 1.6, spot[2] + 1.5, spot[3]]; to = [spot[1] + 1.4, spot[2] + 1, spot[3]]; }
          else if (v === 'back') { const d = Math.hypot(now[1] - was[1], now[3] - was[3]) || 1, x = (now[1] - was[1]) / d, z = (now[3] - was[3]) / d; from = [now[1] - x * 3.4, now[2] + 3, now[3] - z * 3.4]; to = [now[1] + x * 7, now[2] + .8, now[3] + z * 7]; } else [from, to] = view;
          const set = () => { if (v === 'chase') __game.zombies.forEach((e, i) => { const m = e.m.root; m.visible = true; m.position.set(spot[1] + 1.2, spot[2], spot[3] + (i - 1) * 1.15); m.rotation.set(0, Math.PI / 2, 0); m.updateMatrixWorld(true); }); cam.position.set(...from); cam.lookAt(...to); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }; set();
          return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { set(); R.render(S.ue, cam); done(R.domElement.toDataURL('image/png')); }))); }, { v, view: VIEWS[v], now, was, spot: trail.find(q => q[0] >= 62) });
        fs.writeFileSync(path.join(out, `${process.env.TAG || 'cure'}_${v}_${t}.png`), Buffer.from(png.split(',')[1], 'base64'));
      }
    }
    console.log(JSON.stringify({ info, errors: [...new Set(errors)].slice(0, 4) }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
