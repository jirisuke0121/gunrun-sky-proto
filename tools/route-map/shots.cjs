// tools/route-map/index.html を撮る（three.js は CDN の代わりに手元の npm の物を渡す）。
//   THREE_DIR=…/three/package node tools/route-map/shots.cjs 出力の頭 [data-default.json] [視点,…] [色] [パネル 1/0] [設計図の候補 A/B/C]
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '../..'), PORT = 8977, T = process.env.THREE_DIR;
const [outHead, data = 'data-default.json', views = 'iso,top,south,west', color = 'height', panel = '1', cand = ''] = process.argv.slice(2);
(async () => { const { chromium } = require('playwright');
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try { const page = await browser.newPage({ viewport: { width: 1400, height: 860 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
    await page.route('https://cdn.jsdelivr.net/**', r => { const u = new URL(r.request().url()), rel = u.pathname.replace(/^\/npm\/three@[^/]+\//, ''); r.fulfill({ path: path.join(T, rel), contentType: 'application/javascript' }); });
    for (const v of views.split(',')) { await page.goto(`http://127.0.0.1:${PORT}/tools/route-map/index.html?data=${data}&view=${v}&color=${color}&panel=${panel}&cand=${cand}`); await page.waitForFunction(() => window.__routeMapReady, null, { timeout: 60000 }); await page.waitForTimeout(1500);
      const f = `${outHead}_${v}.png`; await page.screenshot({ path: f }); console.log('shot', f); }
  } finally { await browser.close(); server.kill(); } })().catch(e => { console.error(e); process.exit(1); });
