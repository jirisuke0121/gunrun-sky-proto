// 初見の人の 1〜4 回め（docs/FIRST_THREE_2026-12-23.md）を、人と同じ条件（navigator.webdriver=false）で通す。
//   node bench/first-three-browser.cjs [--port=23977] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const shots = arg('shots', '');
(async () => {
  const server = await serve(+arg('port', 23977)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const open = async (url, { w = 844, h = 390, touch = true, lang = 'ja', human = true, store = {} } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); await quiet(context);
    if (human) await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
    await context.addInitScript(o => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, store);
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    p.shot = name => shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null;
    await p.goto(server.url + url + (url.includes('?') ? '&' : '?') + 'clearScene=0&climb=0&lang=' + lang); return p;   // climb=0：場所が変わる場面（輸送機）は town-climb の検査で見る。ここは最初の 3 回の流れだけ
  };
  const end = async (p, t, reason) => {
    await p.evaluate(([t, reason]) => { __game.GAME.t = t; __game.endGame(reason); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, [t, reason]);
    await p.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await p.waitForTimeout(3000);
  };
  const again = async (p, sel) => { await p.click(sel); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); };
  const seen = p => p.evaluate(() => { const c = document.getElementById('unityResultContent'), n = document.getElementById('unityNext');
    return { level: skyChallenge.id, goal: document.getElementById('unityResultGoal').textContent, gift: skyFirstGift.visible, owned: skySkills.owned, next: n?.checkVisibility() ? n.textContent : null, retry: document.getElementById('unityRetry').textContent,
      name: !document.getElementById('onboarding').hidden, tips: !document.getElementById('unityTips').hidden, unlock: document.getElementById('unityResultUnlock')?.checkVisibility() ? document.getElementById('unityResultUnlock').textContent : '',
      cut: c.scrollHeight - c.clientHeight, inside: document.getElementById('unityResultActions').getBoundingClientRect().bottom <= innerHeight }; });
  try {
    for (const [tag, size] of [['phone', {}], ['small-th', { w: 667, h: 375, lang: 'th' }], ['pc', { w: 1280, h: 720, touch: false }]]) {
      const ja = tag !== 'small-th', p = await open('index.html', size);
      await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; }); await p.click('#onbStart'); await p.waitForFunction(() => __game.mode === 'play');
      // 1 回め（イージー・37 秒で捕まる）：スキルを 1 つ。はじめから選ばれている。名前はまだ聞かない。12/29 から、30 秒を越えたので次の目標は残り 60 秒。始めるボタンは 1 つ（12/31、docs/CONFUSING_SIX_2026-12-31.md）。
      await end(p, 37, 'caught'); let s = await seen(p); await p.shot(tag + '-1');
      assert.deepEqual([s.gift, s.owned, s.name, s.tips, s.next], [true, ['rescue'], false, false, null], JSON.stringify(s)); if (ja) assert.deepEqual([s.retry, s.goal, s.unlock], ['これを持ってもう1回', '次の目標まで あと23.0秒', '目標達成！']); else assert.equal(s.goal, 'ก่อนถึงเป้าหมายถัดไป อีก 23.0 วิ');
      assert.ok(s.cut <= 1 && s.inside, tag + ' 1: ' + JSON.stringify(s));
      await p.click('.ug-card[data-id=startGun]'); assert.deepEqual((await seen(p)).owned, ['startGun']); assert.equal(await p.getAttribute('.ug-card[data-id=startGun]', 'aria-checked'), 'true');
      // 2 回め（イージーを逃げ切る）：選んだスキルで始まり、次は「ノーマルで 60 秒」。コツの図はここで 1 度だけ。
      await again(p, '#unityRetry'); assert.deepEqual(await p.evaluate(() => [__skyInternals.U.gunOn, skyChallenge.id]), [true, 'easy'], '同じイージーを、ハンドガンを持って始まる');
      await end(p, 120, 'time'); s = await seen(p); await p.shot(tag + '-2');
      assert.deepEqual([s.gift, s.tips, s.name], [false, true, false], JSON.stringify(s)); if (ja) assert.deepEqual([s.next, s.retry], ['ノーマルで残り60秒まで逃げる', 'もう一度逃げる']);
      assert.ok(s.cut <= 12 && s.inside, tag + ' 2: ' + JSON.stringify(s));
      // 3 回め（ノーマル・75 秒）：プレイ中に目標と達成が左上に出て、結果で次の目標。名前はここで聞く。
      await again(p, '#unityNext'); assert.equal(await p.evaluate(() => skyChallenge.id), 'normal');
      await p.evaluate(() => { __game.P.life = 99; __game.GAME.t = .5; }); await p.waitForFunction(() => { const e = document.getElementById('nightGoal'); return e && !e.hidden && e.dataset.kind === 'goal'; });
      await p.evaluate(() => { __game.GAME.t = 59.9; for (let i = 0; i < 12; i++) __game.frameOnce(1 / 60); }); await p.waitForFunction(() => { const e = document.getElementById('nightGoal'); return !e.hidden && e.dataset.kind === 'done'; });
      if (ja) assert.match(await p.textContent('#nightGoal'), /^目標達成！ 次は残り30秒まで$/);
      await end(p, 75.3, 'caught'); s = await seen(p); assert.equal(s.name, true, '名前は 3 回めで聞く'); await p.click('#onbMain'); await p.shot(tag + '-3'); s = await seen(p);
      if (ja) assert.deepEqual([s.next, s.goal, s.unlock], [null, '次の目標まで あと14.7秒', '目標達成！']); assert.ok(s.cut <= 3 && s.inside, tag + ' 3: ' + JSON.stringify(s));
      // 4 回め：目標まで届かず
      await again(p, '#unityRetry'); await end(p, 50.2, 'caught'); s = await seen(p); assert.equal(s.level, 'normal'); assert.equal(s.next, null); assert.equal(s.gift, false); if (ja) assert.equal(s.goal, '目標まで あと39.8秒');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log(tag, 'ok');
    }
    // 出さない人：ノーマルを逃げ切った人には段階の目標なし・スキルを持っている人と自動操作のブラウザには贈り物なし・寺でも動く
    const home = { 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}', 'gunrun-next-hint-v1': '{"down":2}', 'gunrun-challenge-difficulty-v1': 'normal' };
    const run = async (url, opts) => { const p = await open(url, opts); await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled); await p.evaluate(() => document.getElementById('bStart').click()); await p.waitForFunction(() => __game.mode === 'play'); await end(p, 41, 'caught'); const s = await seen(p); assert.deepEqual(p.errors, []); await p.context().close(); return s; };
    let s = await run('index.html?namegate=0', { store: { ...home, 'gunrun-difficulty-clears-v1': '{"old-town":{"normal":1}}', 'gunrun-skill-tree-v1': '{"sp":0,"runs":5,"owned":{"shock2":1},"seeded":true}' } });
    assert.equal(s.goal, '夜明けまで あと79.0秒'); assert.equal(s.gift, false);
    s = await run('temple.html?namegate=0', { store: home }); assert.equal(s.goal, '目標まで あと19.0秒'); assert.equal(s.gift, true, '寺でも、まだ何も持っていない人には渡す');
    s = await run('index.html', { human: false }); assert.equal(s.gift, false, '自動操作のブラウザでは出さない');
    s = await run('index.html?firstGift=0&nightSteps=0&namegate=0', { store: home }); assert.equal(s.gift, false); assert.equal(s.goal, '夜明けまで あと79.0秒');
    console.log('first-three: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
