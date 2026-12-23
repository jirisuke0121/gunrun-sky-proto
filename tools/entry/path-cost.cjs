// 初回カードを押してから本番が始まるまでの、押す回数・ページの読み込み・待ち時間・転送量を、入口の案ごとに測る（docs/ENTRY_STEP_2026-12-23.md）。
//   tools/entry/quiet.sh node tools/entry/path-cost.cjs [--modes=0,exit,short,direct] [--mbps=20] [--cpu=4] [--port=23114]
// 入門を遊ぶ時間は含まない（着いたらすぐ「練習を終えて本番へ」と同じ finish を呼ぶ）。遊ぶ時間は intro-play.cjs。
// 回線は 1 秒 20 メガビット・往復 40 ms、CPU は 1/4 に絞る（スマホの目安。実機ではない）。転送量は、ホームを開いた後に新しく取った分（圧縮後）。
// 公開先（GitHub Pages）と同じく、文字のファイルは gzip・キャッシュ 10 分で配る。通信の横取り（route）はブラウザのキャッシュを切るので使わず、外への通信は名前が引けないようにして止める。
const { root, launch } = require('./browser.cjs'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', m4a: 'audio/mp4', mp4: 'video/mp4', woff2: 'font/woff2' }, packed = new Map();
const serve = port => new Promise((ok, no) => { const s = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  const ext = f.split('.').pop(), text = /^(html|js|css|json|svg)$/.test(ext); if (!packed.has(f)) packed.set(f, text ? zlib.gzipSync(fs.readFileSync(f)) : fs.readFileSync(f));
  r.writeHead(200, { 'content-type': (TYPES[ext] || 'application/octet-stream') + (text ? '; charset=utf-8' : ''), 'cache-control': 'max-age=600', 'content-length': packed.get(f).length, ...(text ? { 'content-encoding': 'gzip' } : {}) }); r.end(packed.get(f));
}); s.on('error', no); s.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${port}/`, stop: () => s.closeAllConnections() || s.close() })); });
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
(async () => {
  const server = await serve(+arg('port', 23114)), browser = await launch(['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']);
  try {
    console.log('案\t押す回数\tページ移動\t待ち 秒（入門まで／本番まで）\t計\t転送 MB');
    for (const mode of arg('modes', '0,exit,short,direct').split(',')) {
      const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
      const p = await context.newPage(); p.setDefaultTimeout(180000); const cdp = await context.newCDPSession(p); await cdp.send('Network.enable');
      let bytes = 0, on = false, taps = 0, loads = 0; cdp.on('Network.loadingFinished', e => { if (on) bytes += e.encodedDataLength; });
      p.on('domcontentloaded', () => { if (on) loads++; });
      await p.goto(server.url + 'index.html?lang=ja&entry=' + mode);
      await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; }); await p.waitForTimeout(1500);
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: +arg('mbps', 20) * 125000, uploadThroughput: 1e6 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +arg('cpu', 4) });
      const tap = async sel => { taps++; await p.locator(sel).tap(); }, now = () => Date.now(); on = true; const t0 = now(); let a = 0, b = 0;
      await tap('#onbStart');
      if (mode !== 'direct') {
        await p.waitForURL(/canyon\.html/); await p.waitForFunction(() => window.skyGuidedIntro && __game.mode === 'play' && (skyControlsGuide.visible || !document.getElementById('learnChoice').hidden)); a = now() - t0;
        if (mode === '0') await tap('[data-learn-adopt="after"]');
        await p.waitForFunction(() => skyControlsGuide.visible); await tap('.cg-ok'); await p.waitForFunction(() => !skyGuidedIntro.trial);
        if (mode !== 'short') taps++;   // 完了カードの「本番へ進む」、または「練習を終えて本番へ」
        const t1 = now(); await Promise.all([p.waitForURL(/learned=1/), p.evaluate(() => skyGuidedIntro.finish())]); await p.waitForFunction(() => window.__game?.mode === 'play'); b = now() - t1;
      } else { await p.waitForFunction(() => __game.mode === 'play'); b = now() - t0; }
      console.log([mode, taps, loads, (a / 1000).toFixed(1) + '／' + (b / 1000).toFixed(1), ((a + b) / 1000).toFixed(1), (bytes / 1e6).toFixed(1)].join('\t')); await context.close();
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
