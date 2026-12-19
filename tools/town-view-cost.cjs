// 旧市街：固定の 8 視点を 28 回ずつ描いて、1 回の描画時間を出す（最小／中央値 ms。ソフト描画＝画素の計算と三角形の重さがそのまま出る）。
//   12/19：景観の直し（?town19=0 で前）の画素ごとの重さを、視点ごとに前と比べるために作った。寺の tools/temple/view-cost.cjs と同じ測り方。
//   同じ条件でも 1〜2 割は揺れる：あり・なしを交互に 3 回ずつ回して、最小値どうしで比べる。実機（GPU）の数字ではない。
//   node tools/town-view-cost.cjs ''             （既定）
//   node tools/town-view-cost.cjs '&town19=0'    （12/19 の直しなし）
//   SMALL=1 で 640×360（速い。比べるだけならこれで足りる）。
//   夜（&clockAt=0.18）と夜明け（&clockAt=0.95）で通る枝が違う（夜の色は townNight > 0 の間だけ）。両方で測る。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..'), query = process.argv[2] || '';
// [名前, カメラ, 見る点]：屋上の日時計が画面いっぱい／屋上を横から／屋根の縁から通りを見下ろす（霧）／壁の間近（夜の色）／全景
const VIEWS = [['dial-top', [0, 30, 2.6], [0, 8, 2.5]], ['dial-eye', [-12.5, 10.3, 12.5], [6, 8, -5]], ['roof-nw', [-16.3, 10.8, -15.5], [-6, 8.8, -8]], ['down-west', [-17, 12.5, 5], [-40, 0, 9]],
  ['down-east', [30, 24, 34], [-6, 2, -4]], ['wall-near', [-40.6, 2.8, 9.6], [-32, .8, 5.5]], ['east-high', [15.3, 12.1, -7.2], [26.6, 10.1, -9.5]], ['overview', [-78, 46, 66], [0, 4, 0]], ['edge-out', [58, 12.3, -10], [90, -30, -40]], ['wide-low', [-120, 20, 90], [0, -12, 0]]]; // 末尾の 2 つは 12/19 の 2 部（縁から下町を見下ろす・岩と下町の全景）
const server = http.createServer((req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'}[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, {'content-type': type, 'cache-control': 'no-store'}); fs.createReadStream(name).on('error', () => res.end()).pipe(res); } catch { res.writeHead(404); res.end(); } });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const ctx = await browser.newContext({viewport: process.env.SMALL ? {width: 640, height: 360} : {width: 1280, height: 720}, locale: 'ja-JP'});
    await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}'}));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&autostart=1${query}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo);
    await p.locator('#bStart').click(); await p.waitForTimeout(2500);
    await p.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 10; i++) g.frameOnce(1 / 60); });
    const r = await p.evaluate(VIEWS => { const d = __game.debug, S = __skyInternals, cam = S.Se, R = d.renderer, gl = R.getContext(), px = new Uint8Array(4), out = {};
      for (const [name, from, to] of VIEWS) { cam.fov = 70; cam.position.set(...from); cam.lookAt(...to); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
        const ts = []; for (let i = 0; i < 28; i++) { const t0 = performance.now(); R.render(S.ue, cam); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t0); }
        ts.splice(0, 4); ts.sort((a, b) => a - b); R.info.reset(); R.render(S.ue, cam); out[name] = [Math.round(ts[0] * 10) / 10, Math.round(ts[12] * 10) / 10, R.info.render.calls, R.info.render.triangles]; }
      return { out, size: [R.domElement.width, R.domElement.height], town19: window.skyLookInfo.town19 }; }, VIEWS);
    console.log(JSON.stringify(r), errors.length);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
