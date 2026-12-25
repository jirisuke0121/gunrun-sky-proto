// 素手の一撃の 1.3 倍の条件（12/25、challenge-score.js）：記録サーバーが bareBonus を返すときだけ「撃たなければ 1.3 倍」になる。
// 返さない（古い Worker・つながらない）ときは「撃たず・倒さず」のまま。そうしないと、ランキングの検算で外れる。docs/STRIKE_2026-12-25.md
//   node bench/strike-bonus-browser.cjs
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = +process.env.SKY_TEST_PORT || 18968, base = `http://127.0.0.1:${port}/`;
let n = 0; const ok = name => { n++; console.log('ok', name); };
(async () => { let server, browser; try {
  server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async (health, url) => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { window.__hold = true; localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/workers\.dev\/$/.test(r.request().url()) ? health : { top: [], total: 0 }) }));
    const page = await ctx.newPage(); page.setDefaultTimeout(90000); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + url); await page.waitForFunction(() => window.__game && window.skyChallengeScore); await page.waitForTimeout(800);
    const r = await page.evaluate(() => { const e = skyChallengeScore.evaluate(120, 3, 'normal', { damage: 300, gunShots: 0 });
      return { on: !!window.SKY_STRIKE?.on, bare: !!e.bare, parkour: e.parkour, rule: [...document.querySelectorAll('.unity-score-rule')].map(p => p.textContent).join('') }; });
    assert.deepEqual(errors, []); await ctx.close(); return r;
  };
  for (const file of ['index.html', 'temple.html']) {
    const old = await run({ ok: true }, file);
    assert.equal(old.on, true, '切り替えなしで素手の一撃が入る'); assert.equal(old.bare, false); assert.equal(old.parkour, false, '古いサーバー：倒すと 1.3 倍は付かない'); assert.doesNotMatch(old.rule, /倒すのはよい/);
    ok(file + '：サーバーが古い間は「撃たず・倒さず」のまま');
    const now = await run({ ok: true, bareBonus: 1 }, file);
    assert.equal(now.bare, true); assert.equal(now.parkour, true); assert.match(now.rule, /倒すのはよい/);
    ok(file + '：サーバーが bareBonus を返したら「撃たなければ 1.3 倍」');
    const off = await run({ ok: true, bareBonus: 1 }, file + '?strike=0');
    assert.equal(off.on, false); assert.equal(off.parkour, false); ok(file + '：?strike=0 は前のまま');
  }
  console.log(`strike bonus: ${n} 項目`);
} finally { await browser?.close(); server?.kill(); } })().catch(e => { console.error(e); process.exitCode = 1; });
