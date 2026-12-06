// 通りの上の道：参考動画のコマと並べるための、旧市街・西の町の固定視点の写真（docs/STREET_LINE_2026-12-06.md 12 章）。
//   node tools/street-compare.cjs [query] [outPrefix] [viewsJson]
//     例  node tools/street-compare.cjs "&street=0" /tmp/s0      node tools/street-compare.cjs "&street=1" /tmp/s1
//   viewsJson：{"名前": [カメラ x,y,z, 注視点 x,y,z, 視野角], ...} のファイル（省くと下の VIEWS）。
// 動画のコマと画角を合わせて撮り直すときは、viewsJson にそのコマ用の視点を書く。HUD は隠す。PC の画質（影あり）・16:9。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..'), query = process.argv[2] || '', out = process.argv[3] || 'street', viewsFile = process.argv[4];
const VIEWS = viewsFile ? JSON.parse(fs.readFileSync(viewsFile, 'utf8')) : {
  'alley-from-east': [-18.6, 2.6, -3.9, -28, 2.6, -3.7, 62],      // 北の通り（家 #12 と #25 の間）を交差点から西へ
  'alley-2f-east': [-29.6, 5.4, -3.8, -20, 2.6, -3.2, 62],        // 北の通りを 2 階の高さから東へ（走者の目の高さ）
  'crossing-from-ne': [-15.2, 6.2, -9.6, -24, 2.4, 1, 62],         // 交差点を北東の上から（家 #25 の東の面・#12 の角）
  'east-face-ground': [-17.5, 1.7, -1.5, -24, 3.2, 2.2, 62],      // 家 #25 の東の面を地面から見上げる
  'east-face-south': [-22.6, 2.2, 11.5, -22.6, 3.2, 0, 62],       // 東の通りを南から北へ
  'plaza-2f-east': [-44.5, 6.4, 5.6, -28, 3.4, 6.6, 62],          // 広場の中段を西から東へ
};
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
    await p.locator('#bStart').click(); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = window.__skyInternals, r = window.__game.debug.renderer, orig = r.render.bind(r); r.render = (s, c) => { const w = window.__v; if (w && c === g.Se) { c.position.set(w[0], w[1], w[2]); c.lookAt(w[3], w[4], w[5]); c.fov = w[6]; c.updateProjectionMatrix(); } orig(s, c); }; });
    await p.addStyleTag({content: 'body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}'});
    for (const [name, v] of Object.entries(VIEWS)) {
      await p.evaluate(v => { window.__v = v; }, v); await p.waitForTimeout(900);
      await p.screenshot({path: `${out}_${name}.png`}); console.log('shot', `${out}_${name}.png`);
    }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
