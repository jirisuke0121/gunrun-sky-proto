// 結果画面のスキル選択（12/26）。人と同じ条件（navigator.webdriver=false）で、旧市街と寺を通す。
//   node bench/skill-pick-browser.cjs [--port=23981] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const shots = arg('shots', '');
(async () => {
  const server = await serve(+arg('port', 23981)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const base = { 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}', 'gunrun-next-hint-v1': '{"down":2}', 'gunrun-challenge-difficulty-v1': 'normal' };
  const tree = o => ({ ...base, 'gunrun-skill-tree-v1': JSON.stringify({ seeded: true, runs: 5, ...o }) });
  const open = async (url, store, { w = 844, h = 390, touch = true, lang = 'ja' } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
    await context.addInitScript(o => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, store);
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    p.shot = name => shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null;
    await p.goto(server.url + url + (url.includes('?') ? '&' : '?') + 'clearScene=0&namegate=0&lang=' + lang);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled); await p.evaluate(() => document.getElementById('bStart').click()); await p.waitForFunction(() => __game.mode === 'play');
    return p;
  };
  const end = async (p, t, wait = 6000) => {
    await p.evaluate(t => { __game.GAME.t = t; __game.endGame('caught'); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, t);
    await p.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await p.waitForTimeout(wait);
  };
  const state = p => p.evaluate(() => { const b = document.getElementById('skillPick'), r = b?.querySelector('.sk-card');
    return { shown: !!b && !b.hidden, sp: skySkills.sp, owned: skySkills.owned, mode: __game.mode, cards: b ? [...b.querySelectorAll('.sp-card')].map(c => c.dataset.id + ':' + c.dataset.state) : [],
      cut: r ? r.scrollHeight - r.clientHeight : 0, buy: b ? !b.querySelector('.sk-buy').disabled : false }; });
  try {
    for (const [tag, url, size] of [['phone', 'index.html', {}], ['small-th', 'index.html', { w: 667, h: 375, lang: 'th' }], ['pc', 'index.html', { w: 1280, h: 720, touch: false }], ['temple', 'temple.html', {}]]) {
      // 持っている SP 9＋このランで 4 → 10 SP の 3 つに届く。
      const p = await open(url, tree({ sp: 9, owned: { rescue: 1 } }), size);
      await end(p, 41); let s = await state(p); await p.shot(tag + '-1');
      assert.equal(s.shown, true, tag + JSON.stringify(s)); assert.deepEqual(s.cards, ['parry:short', 'shock2:open', 'startGun:open'], JSON.stringify(s)); assert.equal(s.buy, false, 'はじめは何も選ばない'); assert.ok(s.cut <= 1, tag + ' cut ' + s.cut);
      // R は通さない
      await p.keyboard.press('KeyR'); await p.waitForTimeout(400); assert.equal((await state(p)).mode, 'over', 'R で再開しない');
      await p.click('.sp-card[data-id=parry]'); assert.equal((await state(p)).buy, false, '足りない物は買えない');
      await p.click('.sp-card[data-id=startGun]'); await p.shot(tag + '-2'); const before = (await state(p)).sp;
      await p.click('#skillPick .sk-buy'); s = await state(p); await p.shot(tag + '-3'); assert.deepEqual([s.owned, before - s.sp], [['rescue', 'startGun'], 10], JSON.stringify(s));
      await p.waitForFunction(() => document.getElementById('skillPick').hidden);
      await p.click('#unityRetry'); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); assert.equal(await p.evaluate(() => __skyInternals.U.gunOn), true, '次のランから効く');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log(tag, 'ok');
    }
    // あとで：SP は残る。同じ物では次の回に出ない。新しく届いた回はまた出る。
    let p = await open('index.html', tree({ sp: 9, owned: { rescue: 1 } }));
    await end(p, 41); let s = await state(p); const sp = s.sp; await p.click('.sp-later'); s = await state(p); assert.deepEqual([s.shown, s.sp], [false, sp]);
    await p.click('#unityRetry'); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); await end(p, 11); assert.equal((await state(p)).shown, false, '増えていない回は出さない');
    await p.evaluate(() => { const k = 'gunrun-skill-tree-v1', v = JSON.parse(localStorage.getItem(k)); v.sp = 19; localStorage.setItem(k, JSON.stringify(v)); dispatchEvent(new StorageEvent('storage', { key: k })); });
    await p.click('#unityRetry'); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); await end(p, 21); assert.equal((await state(p)).shown, true, '20 SP に届いた回はまた出す');
    assert.deepEqual(p.errors, []); await p.context().close(); console.log('later ok');
    // 先にもう一度を押した回は出さず、次の回に。
    p = await open('index.html', tree({ sp: 9, owned: { rescue: 1 } }));
    await end(p, 41, 300); await p.click('#unityRetry'); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); await p.waitForTimeout(5000); assert.equal((await state(p)).shown, false, 'プレイ中には出ない');
    await end(p, 11);
    // この端末の 2 回めの結果はコツの図の番：図が出ている回はゆずって、次の回に出す。
    if (await p.evaluate(() => document.getElementById('unityResultCard').dataset.tips === 'true')) { assert.equal((await state(p)).shown, false, 'コツの図と重ねない'); await p.click('#unityRetry'); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); await end(p, 11); }
    assert.equal((await state(p)).shown, true); assert.deepEqual(p.errors, []); await p.context().close(); console.log('early retry ok');
    console.log('skill-pick: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
