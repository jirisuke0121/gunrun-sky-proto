// 袋小路の写真（tools/dead-end-scan.cjs の結果を見る）。追手は出さず、人をその場所に立たせて撮る。
//   node tools/dead-end-shots.cjs [query] [出力の頭] [spots.json]
//   spots.json：{"名前": [x, y, z, カメラの向き（度。0＝南から＝北を向く）, 距離, 高さ, 視野角]}。HUD は隠す。立ち位置に赤い柱。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), query = process.argv[2] || '', out = process.argv[3] || 'dead', SPOTS = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, locale: 'ja-JP' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'high'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => console.log('PAGEERR', e.message));
    await p.goto(base + `index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1${query}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo);
    await p.evaluate(d => document.querySelector(`[data-difficulty=${d}]`)?.click(), 'normal');
    await p.locator('#bStart').click(); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = window.__skyInternals, r = window.__game.debug.renderer, orig = r.render.bind(r); r.render = (s, c) => { const w = window.__v; if (w && c === g.Se) { c.position.set(w[0], w[1], w[2]); c.lookAt(w[3], w[4], w[5]); c.fov = w[6]; c.updateProjectionMatrix(); } orig(s, c); };
      const G = g.Geom, m = new G.Mesh(new G.Cylinder(.07, .07, 5, 8), new G.Basic({ color: 0xff2244 })); m.name = 'dead-end marker'; g.ue.add(m); window.__mark = m; });
    await p.addStyleTag({ content: 'body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}' });
    for (const [name, [x, y, z, deg = 0, dist = 11, up = 7, fov = 62]] of Object.entries(SPOTS)) {
      await p.evaluate(({ at, deg, dist, up, fov }) => { const g = __game, c = g.P, s = __skyInternals;
        g.startGame(); Object.assign(g.S, { sendLog: false }); for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
        g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: (deg + 180) * Math.PI / 180 }); g.advance(1 / 60);
        const a = deg * Math.PI / 180; window.__mark.position.set(at[0], at[1] + 4.6, at[2]);
        window.__v = [at[0] + Math.sin(a) * dist, at[1] + up, at[2] + Math.cos(a) * dist, at[0] - Math.sin(a) * 2, at[1] + .8, at[2] - Math.cos(a) * 2, fov]; }, { at: [x, y, z], deg, dist, up, fov });
      await p.waitForTimeout(600); await p.screenshot({ path: `${out}_${name}.png` }); console.log('shot', name);
    }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
