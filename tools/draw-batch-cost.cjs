// draw-batch.js のあり・なしで、1 回の描画に掛かる CPU の時間を比べる（docs/ANDROID_DRAWS_2026-12-23.md）。
// 同じページの同じ瞬間を交互に描き、瞬間ごとの最小値を取る。GPU の仕事は空にするので、JavaScript と WebGL の呼び出しの分だけ。
// 他の計測が動いていないときに 1 本だけで回す。混んでいた時の数字は使わない（始めと終わりの負荷を一緒に書き出す）。
//   REAL=1 命令を本当に発行する（画面は 1/20 に縮めて、塗る仕事をほぼ無くす）。命令を GPU のプロセスへ渡すまでの時間が入る。Chrome の gl.finish は描き終わりを待たないので、GPU 側の処理は入らない。1 本 約 3 分
//   PAGE=temple.html node tools/draw-batch-cost.cjs ／ CPU=6 で端末を 6 倍遅く見立てる
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), host = 'https://sky.example.test/', page0 = process.env.PAGE || 'index.html', TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const T = JSON.parse(fs.readFileSync(path.join(root, 'bench/data', page0[0] === 't' ? 'trajectory-temple-extreme-120s.json' : 'trajectory-old-town-hard-120s.json'))).samples;
(async () => {
  const load = os.loadavg()[0].toFixed(1);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'ja-JP' });
    await ctx.addInitScript(() => { window.__hold = true; try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin + '/' !== host) return r.fulfill({ contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' });
      const f = path.join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); return r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] || 'application/octet-stream' }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(120000);
    await p.goto(`${host}${page0}?lang=ja&controlpick=0&hookGuide=0&unlock=all&manualFire=1`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && window.skyDrawBatch?.passes >= 2);
    if (process.env.CPU) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) });
    const out = await p.evaluate(async ([T, real]) => {
      const G = __game, S = __skyInternals, R = G.debug.renderer, gl = R.getContext(), c = S.c, B = window.skyDrawBatch, built = B.ms;
      document.getElementById('challengeDifficulty').value = 'hard'; G.startGame();
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rows = [], min = (n, f) => { let best = Infinity; for (let i = 0; i < n; i++) { const t = performance.now(); f(); best = Math.min(best, performance.now() - t); } return best; };
      const draw = () => { for (let i = 0; i < 4; i++) R.render(S.ue, S.Se); if (real) gl.finish(); };
      if (real) { gl.finish(); R.setPixelRatio(.05); }
      for (let t = 6; t < 116; t += 10) {
        let i = 0; while (i < T.length - 2 && T[i + 1][0] <= t) i++; const a = T[i]; c.pos.set(a[1], a[2], a[3]); c.vel.set(0, 0, 0); c.yaw = wrap(a[4]); c.pitch = a[5]; G.P.invuln = 1e9; G.frameOnce(1 / 30);
        if (real) R.setPixelRatio(.05);
        else for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = () => {};
        const on = [], off = [];
        for (let r = 0; r < 3; r++) { B.on(); draw(); on.push(min(10, draw) / 4); B.off(); draw(); off.push(min(10, draw) / 4); }
        B.on(); const watch = min(20, () => { for (let i = 0; i < 20; i++) B.watch(); }) / 20;
        for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) delete gl[k];
        rows.push([t, Math.min(...on), Math.min(...off), watch]); await new Promise(r => setTimeout(r, 0));
      }
      const build = min(3, () => B.on()); return { rows, build, built };
    }, [T, !!process.env.REAL]);
    const mean = k => out.rows.reduce((n, r) => n + r[k], 0) / out.rows.length;
    if (process.env.VERBOSE) for (const r of out.rows) console.log(r.map(v => v.toFixed(3)).join('\t'));
    console.log(`${page0}${process.env.CPU ? ' CPU x' + process.env.CPU : ''}${process.env.REAL ? ' REAL' : ''}: render ${mean(2).toFixed(2)} -> ${mean(1).toFixed(2)} ms (${((mean(1) / mean(2) - 1) * 100).toFixed(0)}%), of which watching ${mean(3).toFixed(3)} ms; building at home ${out.built} ms, again ${out.build.toFixed(0)} ms; load ${load} -> ${os.loadavg()[0].toFixed(1)}`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
