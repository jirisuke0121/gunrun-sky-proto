// gzip 出荷のモデルが、どの配信条件でも読めるか（2026-12-10、Y8 Build 007「キャラが歩く・走るアニメーションをしない」）。
// A 通常／B DecompressionStream なし（古い Safari・WebView）／C 配信側が .gz を Content-Encoding: gzip で返す（展開済みが届く）。
// 3 条件 × 3 ページで、人がアニメーション付き（skyHumanAnimated=true）・ゾンビの LOD が読めていること。
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const serve = (port, gzEnc) => new Promise(res => {
  const s = http.createServer((req, rsp) => {
    const u = decodeURIComponent(req.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
    const h = { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' };
    if (f.endsWith('.gz') && gzEnc) { h['Content-Type'] = 'model/gltf-binary'; h['Content-Encoding'] = 'gzip'; }
    rsp.writeHead(200, h); fs.createReadStream(f).pipe(rsp);
  }).listen(port, () => res(s));
});
const cases = [['A', 'native'], ['B', 'js'], ['C', 'plain']];
const pages = ['index.html?dev=1', 'temple.html', 'canyon.html?learn=1'];
(async () => {
  let fail = 0;
  const br = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [mode, gz] of cases) {
    const srv = await serve(8912, mode === 'C');
    for (const page of pages) {
      const pg = await br.newPage({ viewport: { width: 900, height: 500 } });
      if (mode === 'B') await pg.addInitScript(() => { delete window.DecompressionStream; });
      const errors = []; pg.on('pageerror', e => errors.push(e.message));
      await pg.goto('http://localhost:8912/' + page, { waitUntil: 'load' });
      await pg.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 60000 }).catch(() => {});
      await pg.waitForTimeout(8000);
      const d = await pg.evaluate(() => ({ animated: document.body.dataset.skyHumanAnimated, run: document.body.dataset.skyHumanRunStyle, gz: document.body.dataset.skyGzMode, lod: document.body.dataset.skyZombieLodAssets ? Object.values(JSON.parse(document.body.dataset.skyZombieLodAssets)).filter(v => v.ready).length : 0 }));
      const ok = d.animated === 'true' && d.run === 'parkour' && (d.gz || '').split(',').includes(gz) && d.lod > 0 && !errors.length;
      if (!ok) fail++;
      console.log(ok ? 'PASS' : 'FAIL', mode, page, JSON.stringify(d), errors.slice(0, 2).join(' | '));
      await pg.close();
    }
    srv.close();
  }
  await br.close();
  if (fail) { console.error(fail + ' failed'); process.exit(1); }
  console.log('gz-fallback: all passed');
})();
