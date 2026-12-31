// 最初の 1 周が既定で出る人・出ない人と、記録の残り方（docs/FIRST_NIGHT_2026-12-28.md の 12 章）。node bench/first-night-default-browser.cjs [flow|who|lang]
//   公開中のアドレスの形で開く（中身は手元のファイル・送り先は捕まえるだけ）。送信は localhost では止まるため。
//   flow：初回カード → 練習 → 本番。練習の分は、始めた・やめた・ランの記録のどれにも数えない。本番のランは 1 本だけ残り、順位の条件を満たす。2 回めからは出ない
//   who ：途中で閉じた人にはもう 1 回だけ・ほかの難易度を選んだ人／?firstNight=0／自動操作のブラウザには出ない・練習の途中のやり直しとホーム
//   lang：7 言語 × スマホ・PC で、案内の文に日本語が残らない・画面からはみ出さない
// 提出する zip を Y8 と同じ形（y8.com のページの中の枠）で通す：python3 tools/make_release_zip.py out.zip → SITE_ZIP=out.zip node bench/first-night-default-browser.cjs flow
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { root: repo, launch } = require('../tools/entry/browser.cjs');
const zip = process.env.SITE_ZIP, root = zip ? fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'site-zip-')) : repo; if (zip) require('node:child_process').execFileSync('unzip', ['-q', path.resolve(zip), '-d', root]);
const rules = require('../ranked-rules.js'), HOME = zip ? 'https://storage.y8.com/y8-studio/zombie/' : 'https://jirisuke0121.github.io/gunrun-sky-proto/', DIR = new URL(HOME).pathname, only = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.wasm': 'application/wasm' };
(async () => {
  const browser = await launch();
  async function visit({ touch = false, human = true, locale = 'ja-JP' } = {}) {
    const context = await browser.newContext({ locale, viewport: touch ? { width: 844, height: 390 } : { width: 960, height: 540 }, hasTouch: touch, isMobile: touch }), sent = [];
    await context.route('https://**/*', async r => {
      const u = new URL(r.request().url());
      if (u.href.startsWith(HOME)) { const f = path.join(root, decodeURIComponent(u.pathname.slice(DIR.length)) || 'index.html'); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ status: 200, contentType: TYPE[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); }
      if (zip && u.host === 'www.y8.com') return r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe allow="autoplay; fullscreen; gamepad" style="border:0;width:100vw;height:100vh" src="${HOME}index.html${u.search}"></iframe>` });
      if (zip && r.request().resourceType() === 'script') return r.abort();   // Y8 の SDK は、読めないときの動きで通す
      if (r.request().method() === 'POST') { try { sent.push({ to: u.pathname, ...JSON.parse(r.request().postData()) }); } catch { /* 圧縮した本文など */ } }
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"top":[],"total":0,"ok":true,"id":1,"recordProtocol":2,"receipt":{"ranked":true}}' });
    });
    if (human) await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const go = async (query = '', { card = true } = {}) => {
      const page = context.pages()[0] || await context.newPage(); page.setDefaultTimeout(150000); page.errors ||= (page.on('pageerror', e => page.errors.push(e.message)), []); let p = page;
      if (zip) { await page.goto('https://www.y8.com/games/zombie' + query); p = await (await page.waitForSelector('iframe')).contentFrame(); await p.waitForURL(HOME + '**'); p.errors = page.errors; p.close = () => page.close(); } else await page.goto(HOME + 'index.html' + query);
      await p.waitForFunction(card => { const b = document.getElementById(card ? 'onbStart' : 'bStart'); return b && !b.disabled && window.skyFirstNight && window.__game; }, card);
      await p.evaluate(() => {
        __game.debug.renderer.render = () => {}; window.__hold = true; const c = __game.P;
        window.run = (sec, each) => { for (let i = 0; i < sec * 60; i++) { if (each?.(i) === false) return i / 60; const k = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; __game.frameOnce(k / 60); } return sec; };
        const tap = code => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })); };
        const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0, railed = false;
        // 練習を、合図どおりに押して進む人。1 周に入ったら leave なら「本番へ」
        window.teach = async (sec, until, leave = true) => { for (let i = 0; i < sec * 60; i++) { if (until()) { __game.keys.KeyW = false; return true; } const F = skyFirstNight; if (F.stage === 'lap' && leave) tap('Enter');
          if (Math.hypot(W[at][0] - c.pos.x, W[at][1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; const w = Math.atan2(-(W[at][0] - c.pos.x), -(W[at][1] - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); if (!F.frozen) c.yaw += Math.max(-.08, Math.min(.08, d * .15)); __game.keys.KeyW = F.stage !== 'air';
          if (F.stage === 'run' && F.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !railed) { railed = true; tap('Space'); } if ((F.frozen || F.slowing) && i % 24 === 0) tap('Space');
          run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } __game.keys.KeyW = false; return false; };
        window.now = () => ({ on: skyFirstNight.on, stage: skyFirstNight.stage, at: skyFirstNight.at, live: skyFirstNight.live, coach: !!skyEntry.coach, id: skyChallenge.id, hidden: document.documentElement.classList.contains('sky-first-night'), fly: skyParaglider.phase, glow: skyEasyHelp.glowOn() });
      }); return p;
    };
    const press = async (p, id) => { await p.evaluate(id => document.getElementById(id).click(), id); await p.waitForFunction(() => __game.mode === 'play'); await p.evaluate(() => run(.1)); };
    return { context, sent, go, press, close: () => context.close(), tele: name => sent.filter(o => o.to === '/telemetry' && (!name || o.event === name)), runs: () => sent.filter(o => o.to === '/runs') };
  }
  const now = p => p.evaluate(() => now());
  try {
    if (!only || only === 'flow') {
      const v = await visit(), p = await v.go(); assert.equal((await now(p)).on, false, '初回カードを押すまでは何もしない'); await v.press(p, 'onbStart');
      let s = await now(p); assert.deepEqual([s.on, s.stage, s.id, s.coach, s.hidden, s.glow], [true, 'air', 'easy', false, true, false], JSON.stringify(s));
      assert.ok(await p.evaluate(() => teach(80, () => skyFirstNight.stage === 'lap', false)), '1 周まで進む'); await p.evaluate(() => teach(1, () => false, false));
      await p.evaluate(() => { __skyInternals.z.t = 12; }); await p.waitForTimeout(300);
      assert.deepEqual([v.tele('start').length, v.tele('finish').length, v.runs().length], [0, 0, 0], '練習の間は、ランを数えない'); assert.ok(v.tele('learn').some(o => o.reason === 'fn-air1'), '始めたことは残る');
      assert.ok(await p.evaluate(() => teach(30, () => skyFirstNight.live)), '本番へ'); s = await now(p); assert.equal(s.stage, 'off'); assert.equal(s.hidden, false); await p.waitForTimeout(300);
      assert.deepEqual([v.tele('start').length, v.tele('retry').length, v.tele('finish').length, v.runs().length], [1, 0, 0, 0], '本番で 1 回だけ始まる・練習を「やめたラン」にしない'); assert.match(v.tele('learn').at(-1).reason, /^fn-skip-/);
      await p.evaluate(() => { run(3); if (!skyFirstNight.waiting || __game.GAME.t) throw Error('動き出すまで待つ'); __game.keys.KeyW = true; run(2); __game.keys.KeyW = false; run(8); __game.P.life = 1; __skyInternals.xr ? __skyInternals.xr('caught') : 0; }); if (await p.evaluate(() => !__game.GAME.over)) await p.evaluate(() => { for (let i = 0; i < 60 * 100 && !__game.GAME.over; i++) { __game.P.life = 1; __game.P.invuln = -1; run(1 / 60); } }); await p.evaluate(() => run(3)); await p.waitForTimeout(1200);
      assert.equal(v.runs().length, 1, '本番のランは 1 本'); const r = v.runs()[0]; assert.equal(r.channel, 'production'); assert.ok(r.t > 5 && r.t < 110, '時計は本番の分だけ ' + r.t); assert.equal(rules.eligible(r), true, '順位の条件を満たす'); assert.ok(!r.trail?.length || r.trail[0][0] < 2 || r.trail[0].t < 2, '足あとは本番から');
      assert.equal(v.tele('finish').length, 1); assert.deepEqual(p.errors, []);
      const q = await v.go('', { card: false }); await v.press(q, 'bStart'); s = await now(q); assert.deepEqual([s.on, s.hidden, s.id], [false, false, 'easy'], '2 回めからは、いつもの始まり方'); console.log('PASS 初回カード → 練習 → 本番・記録', { learn: v.tele('learn').map(o => o.reason).join(' '), t: r.t }); await v.close();
    }
    if (!only || only === 'who') {
      let v = await visit(), p = await v.go(); await v.press(p, 'onbStart'); assert.ok(await p.evaluate(() => teach(40, () => skyFirstNight.stage === 'chase', false)));
      await p.evaluate(() => { __skyInternals.br(null); run(.1); }); let s = await now(p); assert.deepEqual([s.stage, s.fly], ['air', 'glide'].includes(s.fly) ? [s.stage, s.fly] : ['air', s.fly], '練習の途中のやり直しは、滑空から'); assert.equal(s.stage, 'air');
      await p.close(); p = await v.go('', { card: false }); assert.equal((await now(p)).on, false, '2 回始めた人には、もう出さない'); await v.press(p, 'bStart'); s = await now(p); assert.deepEqual([s.on, s.hidden], [false, false]); await v.close();
      v = await visit(); p = await v.go(); await v.press(p, 'onbStart'); await p.close(); p = await v.go('', { card: false }); assert.equal((await now(p)).on, true, '1 回めの途中で閉じた人には、もう 1 回');
      await p.evaluate(() => { const e = document.getElementById('challengeDifficulty'); e.value = 'normal'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await v.press(p, 'bStart'); s = await now(p); await p.waitForTimeout(200); assert.deepEqual([s.stage, s.id, s.hidden], ['off', 'normal', false], 'ノーマルを選んだら、いつものラン'); assert.equal(v.tele('start').length, 1, 'いつものランは数える');
      await p.evaluate(() => { __skyInternals.An('menu'); run(.2); const e = document.getElementById('challengeDifficulty'); e.value = 'easy'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await v.press(p, 'bStart'); assert.equal((await now(p)).stage, 'air', 'イージーなら練習から'); await p.evaluate(() => { run(8); __skyInternals.An('menu'); run(.2); }); await p.waitForTimeout(200); s = await now(p); assert.deepEqual([s.stage, s.hidden], ['off', false], 'ホームへ戻れる'); assert.match(v.tele('learn').at(-1).reason, /^fn-(air|run)1$/); assert.equal(v.runs().length, 0); assert.deepEqual(p.errors, []); await v.close();
      v = await visit(); p = await v.go('?paraglider=0'); await v.press(p, 'onbStart'); s = await now(p); await p.waitForTimeout(200); assert.deepEqual([s.stage, s.hidden, s.coach, v.tele('start').length], ['off', false, true, 1], '滑空の無い始まり方は、前の 1 行の案内'); await v.close();
      v = await visit(); p = await v.go('?firstNight=0'); await v.press(p, 'onbStart'); s = await now(p); assert.deepEqual([s.on, s.coach, s.hidden, s.glow], [false, true, false, true], '?firstNight=0 は前'); await v.close();
      v = await visit({ human: false }); p = await v.go('?onboarding=auto'); await v.press(p, 'onbStart'); s = await now(p); assert.deepEqual([s.on, s.coach], [false, true], '自動操作のブラウザは前'); await v.close(); console.log('PASS 出る人・出ない人');
    }
    if (!only || only === 'lang') for (const lang of ['en', 'es', 'pt', 'vi', 'th', 'tr', 'ja']) for (const touch of [true, false]) {
      const v = await visit({ touch, locale: lang === 'pt' ? 'pt-BR' : lang }), p = await v.go('?lang=' + lang); await v.press(p, 'onbStart');
      const bad = await p.evaluate(async lang => {
        run(8); const out = [], t = { touch: !!skyFollowCamera.touchDevice, manual: true }, box = document.getElementById('firstNightSay'), stop = document.getElementById('firstNightStop'), app = document.getElementById('app').getBoundingClientRect(), wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const check = (el, id, lines) => { const r = el.getBoundingClientRect(), text = el.textContent; if (lang !== 'ja' && /[ぁ-ヿ一-龠]/.test(text)) out.push([id, '日本語', text]); if (!(r.width > 20)) out.push([id, '出ていない', text]); if (r.left < app.left + 4 || r.right > app.right - 4 || r.top < app.top || r.bottom > app.bottom || el.scrollWidth > el.clientWidth + 1) out.push([id, 'はみ出し', text, r.left | 0, r.right | 0]); if (r.height > parseFloat(getComputedStyle(el).lineHeight) * lines + 30) out.push([id, '行が多い', text]); };
        if (!document.getElementById('firstLapSkip')) skyFirstLap.start({ input: () => t, slow() {}, say() {} }); const skip = document.getElementById('firstLapSkip'); skip.hidden = false; await wait();
        const apart = (el, id) => { const a = el.getBoundingClientRect(), b = skip.getBoundingClientRect(); if (a.right > b.left - 4 && a.bottom > b.top && a.top < b.bottom) out.push([id, '「本番へ」に重なる', el.textContent, a.right | 0, b.left | 0]); };
        for (const [who, set] of [['night', skyFirstNight.TEXT], ['lap', skyFirstLap.TEXT]]) for (const [id, text] of Object.entries(set)) for (const manual of [true, false]) { box.hidden = false; box.dataset.kind = id === 'done' || id === 'all' ? 'done' : ''; box.textContent = text({ ...t, manual }); await wait(); check(box, who + '.' + id, 2); if (who === 'lap') apart(box, who + '.' + id); }
        box.hidden = true; for (const [id, text] of [...Object.entries(skyFirstLap.STOP).map(([k, f]) => [k, typeof f === 'function' ? f(t) : f]), ...skyFirstNight.WORDS.map((w, i) => ['word' + i, w])]) { stop.hidden = false; stop.dataset.at = id === 'hook' ? 'low' : ''; stop.innerHTML = `<b>${text}</b>`; await wait(); check(stop.firstChild, 'stop.' + id, 2); apart(stop.firstChild, 'stop.' + id); }
        stop.hidden = true; check(skip, 'skip', 1); const menu = [...document.querySelectorAll('button')].find(b => b !== skip && b.checkVisibility() && b.getBoundingClientRect().right > app.right - 60 && b.getBoundingClientRect().top < app.top + 40); if (menu && menu.getBoundingClientRect().left < skip.getBoundingClientRect().right + 2) out.push(['menu', 'メニューに重なる', menu.id, menu.getBoundingClientRect().left | 0, skip.getBoundingClientRect().right | 0]); return out; }, lang);
      assert.deepEqual(bad, [], lang + (touch ? ' スマホ' : ' PC')); assert.deepEqual(p.errors, []); await v.close(); console.log('PASS 言語', lang, touch ? 'スマホ' : 'PC');
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
