// 止まって撃つだけで 2 分持つ所（安全地帯）の写真。docs/MAP_WIDE_2026-12-07.md 7 章
//   node tools/camp-shots.cjs [query] [outPrefix] [spotsJson] [秒]
//   spotsJson：{"名前": [x, y, z, カメラの向き（度。0＝南から）], ...}。その場所に立って止まって自動で撃ち、[秒]（既定 45）たった所を斜め上から撮る。
//   立ち位置に赤い柱を立てる。ノーマル。HUD は隠す。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..'), query = process.argv[2] || '', out = process.argv[3] || 'camp', SPOTS = JSON.parse(fs.readFileSync(process.argv[4], 'utf8')), SECONDS = +(process.argv[5] || 45);
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'}[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, {'content-type': type}); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const ctx = await browser.newContext({viewport: {width: 960, height: 540}, locale: 'ja-JP'});
    await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'high'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}'}));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => console.log('PAGEERR', e.message));
    await p.goto(base + `index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1${query}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo);
    await p.evaluate(d => document.querySelector(`[data-difficulty=${d}]`)?.click(), 'normal');
    await p.locator('#bStart').click(); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = window.__skyInternals, r = window.__game.debug.renderer, orig = r.render.bind(r); r.render = (s, c) => { const w = window.__v; if (w && c === g.Se) { c.position.set(w[0], w[1], w[2]); c.lookAt(w[3], w[4], w[5]); c.fov = w[6]; c.updateProjectionMatrix(); } orig(s, c); };
      const G = g.Geom, m = new G.Mesh(new G.Cylinder(.07, .07, 5, 8), new G.Basic({ color: 0xff2244 })); m.name = 'camp marker'; g.ue.add(m); window.__mark = m; });
    await p.addStyleTag({content: 'body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}'});
    for (const [name, [x, y, z, deg = 0, dist = 11, up = 7]] of Object.entries(SPOTS)) {
      const r = await p.evaluate(({ at, T, deg, dist, up }) => { const g = __game, c = g.P; let v = 1000; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false }); g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
        for (let i = 0; i < T * 60 && !g.GAME.over; i++) g.advance(1 / 60);
        const a = deg * Math.PI / 180; window.__mark.position.set(c.pos.x, c.pos.y + 4.6, c.pos.z);
        window.__v = [c.pos.x + Math.sin(a) * dist, c.pos.y + up, c.pos.z + Math.cos(a) * dist, c.pos.x, c.pos.y + .6, c.pos.z, 58];
        return { t: +g.GAME.t.toFixed(1), over: !!g.GAME.over, at: [c.pos.x, c.pos.y, c.pos.z].map(n => +n.toFixed(1)), near: g.zombies.filter(z => !z.dead && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 14).length }; }, { at: [x, y, z], T: SECONDS, deg, dist, up });
      await p.waitForTimeout(700); await p.screenshot({path: `${out}_${name}.png`}); console.log('shot', name, JSON.stringify(r));
    }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
