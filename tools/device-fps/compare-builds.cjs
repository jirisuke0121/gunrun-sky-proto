// 2 つの版（フォルダ）を、同じ端末のまね・同じ画質で交互に走らせ、1 コマの時間を比べる（12/24、docs/DEVICE_FPS_2026-12-24.md の 2 章）。
//   画面の 60 コマの上限は外して測る。画質の自動の変更は両方とも止める（?autoQuality=0&probe=0）。
//   git worktree add ../before <前の版> && BEFORE=../before node tools/device-fps/compare-builds.cjs     CASES=android:4,pc-mid:4  SECONDS=15  REPEAT=3  MAP=index.html
//   SCENE=bite（噛まれた直後の赤が出たまま）| dash（初めに DASH を取る。SECONDS=12 くらいで）   AFTER=<後の版のフォルダ>（無ければ、この道具のある版）
const path = require('node:path'), { spawn } = require('node:child_process'), { launch, quiet, root } = require('../entry/browser.cjs'), { DEVICES, play } = require('./real-gpu.cjs');
const BEFORE = path.resolve(process.env.BEFORE || '../before'), AFTER = path.resolve(process.env.AFTER || root), SCENE = process.env.SCENE || '', CASES = (process.env.CASES || 'android:1,android:4,pc-mid:1,pc-mid:4').split(',').map(c => c.split(':')), SECONDS = +process.env.SECONDS || 15, REPEAT = +process.env.REPEAT || 3, MAP = process.env.MAP || 'index.html';
const serve = async (cwd, port) => { const url = `http://127.0.0.1:${port}/`, child = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { if (await fetch(url + 'favicon.svg').then(r => r.ok, () => false)) return { url, stop: () => child.kill() }; await new Promise(r => setTimeout(r, 100)); } throw Error('server did not start in ' + cwd); };
(async () => {
  const before = await serve(BEFORE, 23181), after = await serve(AFTER, 23182), browser = await launch(['--disable-frame-rate-limit', '--disable-gpu-vsync', '--ignore-gpu-blocklist']);
  const one = async (server, name, rate) => {
    const context = await browser.newContext({ ...DEVICES[name], locale: 'en-US' }); await quiet(context);
    await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'BOT'); localStorage.setItem('gunrun-first-run-guide-v1', '{"mission":1,"bonus":1}'); } catch {} });
    const page = await context.newPage(); page.setDefaultTimeout(240000); const cdp = await context.newCDPSession(page);
    await page.goto(`${server.url}${MAP}?lang=en&entry=0&unlock=all&hookGuide=0&paraglider=0&dev=1&autoQuality=0&probe=0`); await page.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyGameExtensionsReady === 'true');
    if (+rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate }); await page.waitForTimeout(6000);
    await page.evaluate(() => { const s = document.getElementById('challengeDifficulty'); s.value = 'normal'; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); }); await page.waitForFunction(() => __game.mode === 'play');
    const r = await page.evaluate(play, { seconds: SECONDS, scene: SCENE }); await context.close(); return r;
  };
  const middle = a => a.slice().sort((x, y) => x - y)[a.length >> 1], f = v => v.toFixed(1);
  try {
    for (const [name, rate] of CASES) {
      const runs = { before: [], after: [] }; for (let k = 0; k < REPEAT; k++) for (const side of k % 2 ? ['after', 'before'] : ['before', 'after']) runs[side].push(await one(side === 'before' ? before : after, name, rate));   // 順番も入れ替える
      const line = side => `1 コマ ${f(middle(runs[side].map(r => r.iv)))}［${runs[side].map(r => f(r.iv)).join('・')}］（JS ${f(middle(runs[side].map(r => r.cpu)))}・描画 ${f(middle(runs[side].map(r => r.render)))}・進行 ${f(middle(runs[side].map(r => r.adv)))}・人 ${f(middle(runs[side].map(r => r.hv)))}）`, gain = k => Math.round((middle(runs.after.map(r => r[k])) / middle(runs.before.map(r => r[k])) - 1) * 100);
      console.log(`${MAP} ${SCENE ? SCENE + ' ' : ''}${name} CPU1/${rate}｜前 ${line('before')}｜後 ${line('after')}｜1 コマ ${gain('iv')}%・JS ${gain('cpu')}%`);
    }
  } finally { await browser.close(); before.stop(); after.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
