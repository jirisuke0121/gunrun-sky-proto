// 時代の切り替え（?eras=1）を、走者の視点で時刻ごとに撮る。OUT=フォルダ VIEW=roof AT=29,31.2,31.9,32.6,35 node tools/town-worlds/eras.cjs
//   ランの時計は動かさず、波の時刻だけ skyEra.hold(秒) で決める。夜の進み具合は NIGHT（既定 0.3 ＝ ノーマルの 1 回めの鐘のころ）。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), out = process.env.OUT || '/tmp', VIEWS = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : require('./views.json');
const views = (process.env.VIEW || 'roof').split(','), times = (process.env.AT || '29,31.2,31.9,32.6,35').split(',').map(Number), night = +(process.env.NIGHT || .3);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 480 }, locale: 'ja-JP' }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /skipped|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 1200)); });
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&${process.env.Q || 'eras=1'}&clockAt=${night}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && window.skyLookInfo && window.skyTownFoundation && window.skyContactShadow && window.skyWorldInfo, null, { polling: 250 }).catch(e => errors.push('wait: ' + e.message.slice(0, 80)));
    await p.waitForTimeout(1500); await p.locator('#bStart').click(); await p.waitForTimeout(1200);
    const info = await p.evaluate(() => ({ pairs: skyEra?.pairs.map(q => [q.mesh.name, q.side, q.sent, q.mesh.visible, q.mesh.geometry.attributes.position.count / 3]), colours: skyEra?.colours.length, era: !!skyDawnClock.era }));
    for (const v of views) for (const t of times) {
      const png = await p.evaluate(({ from, to, t }) => { const S = __skyInternals, R = __game.debug.renderer, G = __game, cam = S.Se; for (const z of G.zombies) S.ue.remove(z.m.root); G.zombies.length = 0; G.GAME.spawnT = G.GAME.surgeT = 1e9; G.P.invuln = 1e9;
        cam.position.set(...from); cam.lookAt(...to); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        const E = window.skyEra; if (E) { E.hold(0); E.update(); E.hold(t); E.update(); } return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { E?.update(); cam.position.set(...from); cam.lookAt(...to); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); R.render(S.ue, cam); done(R.domElement.toDataURL('image/png')); }))); }, { from: VIEWS[v][0], to: VIEWS[v][1], t });
      fs.writeFileSync(path.join(out, `${process.env.TAG || 'era'}_${v}_${t}.png`), Buffer.from(png.split(',')[1], 'base64'));
    }
    console.log(JSON.stringify({ info, errors: [...new Set(errors)].slice(0, 5) }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
