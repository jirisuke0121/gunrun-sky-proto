// Y8 版の途中の広告（tools/y8-ads.js、docs/Y8_ADS_2026-12-24.md）。提出 zip を作って開き、にせの SDK で通す。
//   node bench/y8-ads-browser.cjs [--port=23991] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn, execFileSync } = require('node:child_process'), { root, launch } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d, shots = arg('shots', ''), port = +arg('port', 23991);
// mode：ad（広告が出る）・none（在庫なし）・silent（返事なし。5 秒後に遅れて出そうとする）・blocked（SDK が読めない）
const SDK = `(() => { const w = window; w.fake = { calls: [], shown: 0, refused: 0 };
  const api = { init(a, ad) { setTimeout(() => ad.onReady?.(), 50); }, onAuth() {},
    async showAd(o) { w.fake.calls.push({ type: o.type, name: o.name }); const m = w.fakeMode;
      if (m === 'none') { setTimeout(() => o.adBreakDone({ breakStatus: 'noAdPreloaded' }), 30); return; }
      const show = () => { try { o.beforeAd(); } catch { w.fake.refused++; return; } w.fake.shown++; w.fake.close = () => { o.afterAd(); o.adBreakDone({ breakStatus: 'viewed' }); }; };
      setTimeout(show, m === 'silent' ? 5000 : 60); } };
  w.y8 = { sdk: () => api, emitReadyEvent: () => w.dispatchEvent(new Event('y8sdk.ready')) }; w.y8.emitReadyEvent(); })();`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'y8-ads-')); execFileSync('python3', ['tools/make_release_zip.py', dir + '/out.zip', '--ads'], { cwd: root }); execFileSync('python3', ['-m', 'zipfile', '-e', dir + '/out.zip', dir + '/site']);
  const url = `http://127.0.0.1:${port}/`; if (await fetch(url).then(() => true, () => false)) throw Error('port in use');
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: dir + '/site', stdio: 'ignore' });
  for (let i = 0; i < 100 && !await fetch(url + 'favicon.svg').then(r => r.ok, () => false); i++) await new Promise(r => setTimeout(r, 100));
  const browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const open = async (mode, { ads, name = 'TESTER', lang = 'ja', more = '' } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1100, height: 620 } });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    await context.route('https://cdn.y8.com/**', r => mode === 'blocked' ? r.abort() : r.fulfill({ status: 200, contentType: 'text/javascript', body: SDK }));
    await context.addInitScript(o => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); window.fakeMode = o.mode; if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o.seed)) if (v) localStorage.setItem(k, v); } }, { mode, seed: {
      'gunrun-name': name, 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}', 'gunrun-tip-usage-v1': '{"runs":5,"moves":{},"shown":true}',
      'gunrun-skill-tree-v1': '{"sp":0,"runs":5,"owned":{"rescue":1},"seeded":true,"told":{"firstBuy":1}}', 'gunrun-challenge-difficulty-v1': 'easy', 'gunrun-y8-ads-v1': ads } });
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(150000);
    await p.goto(url + '?clearScene=0&lang=' + lang + more); await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled && window.skyY8Ads); return p;
  };
  const start = async p => { await p.evaluate(() => document.getElementById('bStart').click()); await playing(p); };
  const playing = p => p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5);
  const over = async (p, reason = 'caught', t = 40) => {
    await p.evaluate(([t, reason]) => { __game.GAME.t = t; __game.endGame(reason); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, [t, reason]);
    await p.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await p.waitForTimeout(200);
  };
  const calls = p => p.evaluate(() => window.fake?.calls.length ?? 0), st = p => p.evaluate(() => skyY8Ads.state), audio = p => p.evaluate(() => __skyInternals.Ut.ctx?.state);
  const done = async (p, label) => { assert.deepEqual(p.errors, [], label); await p.context().close(); console.log('ok', label); };
  try {
    // 1〜3 回目は SDK を呼ばない。4 回目で広告 → 音が止まる・裏で始まらない → 閉じたら 1 回押して始まる → すぐ次は呼ばない（180 秒）
    let p = await open('ad'); await start(p);
    for (const n of [2, 3]) { await over(p); assert.equal(await calls(p), 0); await p.click('#unityRetry'); await playing(p); assert.equal(await calls(p), 0, n + ' 回目'); assert.equal((await st(p)).runs, n); }
    await over(p); assert.equal((await st(p)).due, true); await p.click('#unityRetry'); await p.waitForFunction(() => fake.shown === 1);
    await p.waitForTimeout(400); assert.equal(await audio(p), 'suspended', '広告の間は音を止める'); await p.evaluate(() => dispatchEvent(new Event('focus'))); await p.waitForTimeout(400); assert.equal(await audio(p), 'suspended', '戻ってきても鳴らさない');
    await p.keyboard.press('r'); await p.keyboard.press('Space'); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => __game.mode), 'over', '裏で始まらない');
    await p.evaluate(() => fake.close()); await p.waitForSelector('#y8AdStart'); assert.equal(await p.evaluate(() => __game.mode), 'over', '閉じただけでは始まらない');
    if (shots) await p.screenshot({ path: shots + '/after-ad.png' });
    await p.click('#y8AdStart'); await playing(p); await p.waitForTimeout(300); assert.equal(await audio(p), 'running'); assert.equal(await p.evaluate(() => !!document.getElementById('y8AdCover')), false); assert.equal((await st(p)).runs, 4);
    await over(p); await p.click('#unityRetry'); await playing(p); assert.equal(await calls(p), 1, '180 秒以内は呼ばない'); await done(p, '1-3 none, 4th ad, gap');
    // 逃げ切った後の「次は◯◯」でも出て、選んだ難易度で始まる
    p = await open('ad', { ads: '{"runs":3,"last":0}' }); await start(p); await over(p, 'time', 120); assert.equal(await p.evaluate(() => document.getElementById('unityNext').dataset.next), 'normal');
    await p.click('#unityNext'); await p.waitForFunction(() => fake.shown === 1); await p.evaluate(() => fake.close()); await p.click('#y8AdStart'); await playing(p); assert.equal(await p.evaluate(() => skyChallenge.id), 'normal'); await done(p, 'next level');
    // 在庫なし・読めない：待たせず、そのまま始まる
    p = await open('none', { ads: '{"runs":3,"last":0}' }); await start(p); await over(p); let t = Date.now(); await p.click('#unityRetry'); await playing(p); t = Date.now() - t; assert.equal(await calls(p), 1); assert.equal(await p.evaluate(() => !!document.getElementById('y8AdCover')), false); assert.equal((await st(p)).last, 0); await done(p, `no ad: ${t} ms`);
    p = await open('blocked', { ads: '{"runs":3,"last":0}' }); await start(p); await over(p); await p.click('#unityRetry'); await playing(p); await done(p, 'sdk blocked');
    // 返事が無い：3 秒で進み、遅れて来た広告はプレイ中に出さない
    p = await open('silent', { ads: '{"runs":3,"last":0}' }); await start(p); await over(p); await p.click('#unityRetry');
    await p.waitForFunction(() => __game.mode === 'play' || document.getElementById('y8AdStart')); if (await p.$('#y8AdStart')) await p.click('#y8AdStart'); await playing(p);
    await p.waitForFunction(() => fake.refused === 1); assert.deepEqual(await p.evaluate(() => [fake.shown, __game.mode]), [0, 'play']); assert.notEqual(await audio(p), 'suspended'); await done(p, 'late ad refused');
    // 英語でも開始のボタンが訳される
    p = await open('ad', { ads: '{"runs":3,"last":0}', lang: 'en' }); await start(p); await over(p); await p.click('#unityRetry'); await p.waitForFunction(() => fake.shown === 1); await p.evaluate(() => fake.close()); await p.waitForSelector('#y8AdStart'); await p.waitForTimeout(300);
    const text = await p.textContent('#y8AdStart'); assert.doesNotMatch(text, /[ぁ-んァ-ヶ]/); if (shots) await p.screenshot({ path: shots + '/after-ad-en.png' }); await done(p, 'english: ' + text);
    // 名前がまだの人は、名前が先・広告は後（12/25 から、名前で開始を止めるのは 5 回目から＝記録が 4 本。onboarding.js の GATE_RUNS）
    p = await open('ad', { ads: '{"runs":4,"last":0}', name: '', more: '&namegate=1' }); await start(p); await over(p);
    await p.evaluate(() => localStorage.setItem('gunrun-run-history-v1', JSON.stringify([1, 2, 3, 4].map(n => ({ clientRunId: 'r' + n, at: '2026-11-27T00:00:00Z', map: 'old-town', difficulty: 'easy', reason: 'caught', t: 30, score: 300, state: 'saved' })))));
    await p.click('#unityRetry'); await p.waitForFunction(() => document.getElementById('onbSave')?.checkVisibility()); await p.waitForTimeout(500); assert.equal(await calls(p), 0, '名前の画面が先');
    await p.fill('#onbName', 'NEWCOMER'); await p.click('#onbSave'); await p.waitForFunction(() => fake.shown === 1); await p.evaluate(() => fake.close()); await p.click('#y8AdStart'); await playing(p); await done(p, 'name first, then ad');
    console.log('y8-ads: ok');
  } finally { await browser.close(); server.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
