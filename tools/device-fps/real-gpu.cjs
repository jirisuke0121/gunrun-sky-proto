// 測定の見込み（quality-probe.js）が、本物の GPU でどれだけ当たるか（12/24、docs/DEVICE_FPS_2026-12-24.md）。
//   窓の大きさと CPU の遅さを変えて、① ホームでの測定（いまの設定の見込み・選んだ設定・その見込み）② 前の設定のまま 12 秒走った 1 コマの時間 ③ 選んだ設定で 12 秒走った時間、を並べる。
//   ②③は交互に REPEAT 回ずつ（借り物の Mac は同じ設定でも 1 割以上揺れる）。何も変えないと決めた端末では ② だけを回す（＝揺れの大きさ）。
//   画面の 60 コマの上限は外して測る（--disable-frame-rate-limit）。GPU の無い環境では、とても遅い GPU としての確かめになる。
//   node tools/device-fps/real-gpu.cjs            全部 ／ CASES=pc-small:1,pc-full:4 SECONDS=8 一部だけ
const { serve, launch, quiet } = require('../entry/browser.cjs');
const DEVICES = {
  'pc-small': { viewport: { width: 640, height: 360 }, deviceScaleFactor: 1.5 }, 'pc-mid': { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  'pc-full': { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }, 'pc-4k': { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 },
  android: { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
};
const CASES = (process.env.CASES || 'pc-small:1,pc-small:4,pc-mid:1,pc-full:1,pc-full:4,pc-full:6,pc-4k:1,android:1,android:4,android:6').split(',').map(c => c.split(':')), SECONDS = +process.env.SECONDS || 12, REPEAT = +process.env.REPEAT || 2, MAP = process.env.MAP || 'index.html';
// 走り続け、乱数で曲がり、跳ぶ人。実時間で回す（噛まれてもライフを戻す）。scene（12/25）：bite＝噛まれた直後の赤が出たまま・dash＝初めに DASH を取る
const play = async arg => {
  const { seconds, scene } = typeof arg === 'number' ? { seconds: arg, scene: '' } : arg;
  const g = __game, c = g.P; let v = 7; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296), key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  g.S.sendLog = false; g.keys.KeyW = true; key('KeyW', 'keydown'); let turn = 0, dashed = false; const t0 = performance.now();
  await new Promise(done => { const f = () => { const t = (performance.now() - t0) / 1000; if (t > turn) { c.yaw += (rnd() - .5) * 2.2; turn = t + .4 + rnd(); if (rnd() < .4) { key('Space', 'keydown'); setTimeout(() => key('Space', 'keyup'), 90); } } c.life = 3; if (scene === 'bite') __skyInternals.z.bloodT = .15 + .6 * (1 - t % 1.4 / 1.4); if (scene === 'dash' && !dashed && t > .3) { const d = skyDash.pickups.find(q => q.cooldown <= 0); dashed = true; if (d) c.pos.set(d.position[0], d.position[1] - .9, d.position[2]); } if (t > seconds) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  key('KeyW', 'keyup'); g.keys.KeyW = false; const r = g.debug.renderer, s = skyPerfTrace.snapshot(), b = s.buckets.filter(x => x.n > 20), mean = k => b.reduce((a, x) => a + x[k] * x.n, 0) / b.reduce((a, x) => a + x.n, 0), part = k => b.reduce((a, x) => a + x.s[k][0] * x.n, 0) / b.reduce((a, x) => a + x.n, 0);
  return { iv: mean('iv'), cpu: mean('cpu'), render: part('render'), adv: part('adv'), hv: part('hv'), ratio: r.getPixelRatio(), shadows: r.shadowMap.enabled, over: g.GAME.over };
};
module.exports = { DEVICES, play };
if (require.main === module) (async () => {
  const server = await serve(+process.env.PORT || 23161), browser = await launch(['--disable-frame-rate-limit', '--disable-gpu-vsync', '--ignore-gpu-blocklist']); const rows = [];
  try {
    for (const [name, rate] of CASES) {
      const open = async storage => {
        const context = await browser.newContext({ ...DEVICES[name], locale: 'en-US' }); await quiet(context);
        await context.addInitScript(storage => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); const P = WebGL2RenderingContext.prototype, f = P.getParameter; window.__gpu = null; P.getParameter = function (k) { if (k === 37446) { window.__gpu = f.call(this, k); return 'Hidden'; } return f.call(this, k); };
          try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'BOT'); localStorage.setItem('gunrun-first-run-guide-v1', '{"mission":1,"bonus":1}'); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch {} }, storage);
        const page = await context.newPage(); page.setDefaultTimeout(240000); const cdp = await context.newCDPSession(page);
        await page.goto(`${server.url}${MAP}?lang=en&entry=0&unlock=all&hookGuide=0&paraglider=0&dev=1`); await page.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyGameExtensionsReady === 'true');
        if (+rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate }); return { context, page };
      };
      const run = async page => { await page.evaluate(() => { const s = document.getElementById('challengeDifficulty'); s.value = 'normal'; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); }); await page.waitForFunction(() => __game.mode === 'play'); return page.evaluate(play, SECONDS); };
      const a = await open({}); await a.page.waitForFunction(() => !['wait', 'busy'].includes(skyQualityProbe.state)); const probe = await a.page.evaluate(() => ({ ...skyQualityProbe.log, state: skyQualityProbe.state, gpu: window.__gpu })); await a.context.close();
      const same = probe.to === probe.from && !probe.pixels, played = { before: [], after: [] }, one = async (mode, pixels) => { const b = await open({ 'gunrun-render-probe-v1': JSON.stringify({ v: 1, at: Date.now(), mode, pixels }) }); await b.page.waitForTimeout(6000); const r = await run(b.page); await b.context.close(); return r; };
      for (let k = 0; k < REPEAT; k++) { played.before.push(await one(probe.from, 0)); if (!same) played.after.push(await one(probe.to, probe.pixels)); }
      const mean = list => list.length ? Object.fromEntries(Object.keys(list[0]).map(k => [k, typeof list[0][k] === 'number' ? list.reduce((x, r) => x + r[k], 0) / list.length : list[0][k]])) : null, before = mean(played.before), after = mean(played.after);
      if (!rows.length) console.log('GPU', probe.gpu); const f = v => v.toFixed(1), row = { name, rate, probe, played }, each = list => list.map(r => f(r.iv)).join('・'); rows.push(row);
      console.log(`${name} CPU1/${rate}｜測定 送り出し/全体 いま ${probe.base} 小 ${probe.small} 影なし ${probe.plain}｜前の設定 見込み ${probe.was} → 実際 ${f(before.iv)}［${each(played.before)}］（JS ${f(before.cpu)}・描画 ${f(before.render)}・進行 ${f(before.adv)}・人 ${f(before.hv)}）｜${same ? '変えない' : `選んだ ${probe.to} ${probe.pixels ? (probe.pixels / 1e6).toFixed(2) + 'MP' : '上限なし'} 見込み ${probe.ms} → 実際 ${f(after.iv)}［${each(played.after)}］（JS ${f(after.cpu)}・描画 ${f(after.render)}・倍率 ${after.ratio.toFixed(2)}）`}｜測定 ${probe.n} 回 ${probe.took} ms`);
    }
  } finally { await browser.close(); server.stop(); }
  if (process.env.OUT) require('node:fs').writeFileSync(process.env.OUT, JSON.stringify(rows));
})().catch(e => { console.error(e); process.exit(1); });
