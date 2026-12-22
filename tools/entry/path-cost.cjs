// 初回カードを押してから本番が始まるまでの、押す回数・ページの読み込み・待ち時間・転送量を、入口の案ごとに測る（docs/ENTRY_STEP_2026-12-23.md）。
//   tools/entry/quiet.sh node tools/entry/path-cost.cjs [--modes=0,exit,short,direct] [--mbps=20] [--cpu=4] [--port=23114]
// 入門を遊ぶ時間は含まない（着いたらすぐ「練習を終えて本番へ」と同じ finish を呼ぶ）。遊ぶ時間は intro-play.cjs。
// 回線は 1 秒 20 メガビット・往復 40 ms、CPU は 1/4 に絞る（スマホの目安。実機ではない）。転送量は圧縮なしの手元のサーバーの数字。
const { serve, launch, quiet } = require('./browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
(async () => {
  const server = await serve(+arg('port', 23114)), browser = await launch();
  try {
    console.log('案\t押す回数\tページ移動\t待ち 秒（入門まで／本番まで）\t計\t転送 MB');
    for (const mode of arg('modes', '0,exit,short,direct').split(',')) {
      const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })); await quiet(context);
      const p = await context.newPage(); p.setDefaultTimeout(180000); const cdp = await context.newCDPSession(p); await cdp.send('Network.enable');
      let bytes = 0, on = false, taps = 0, loads = 0; cdp.on('Network.loadingFinished', e => { if (on) bytes += e.encodedDataLength; });
      p.on('framenavigated', f => { if (on && f === p.mainFrame()) loads++; });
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
