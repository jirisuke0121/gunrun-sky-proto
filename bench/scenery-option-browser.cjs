// 景色のおまけ（scenery-option.js・town-worlds.js、docs/TOWN_WORLDS_2026-12-23.md）
//  1. 選んでいない端末：いつもの町のまま。town-worlds.js を読まない。操作タブの「一人称視点（おまけ）」の 1 つ上に出る
//  2. 選んだだけでは変わらず、「切り替える」で読み込み直して変わる。当たり・はしご・フックは同じ。記録の扱いも同じ（dev にならない）
//  3. プレイ中にも切り替えられ、ホームへ戻る。いつもの町へ戻すと保存も消える
//  4. 寺・入門には出ず、保存があっても変わらない  5. 保存できない端末は URL で渡す  6. 6 言語で日本語が残らず、幅に収まる
//  PART=pc|touch|pages|lang で分けて回せる（無ければ全部を同時に）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const KEY = 'gunrun-scenery-v1', Q = '?controlpick=0&hookGuide=0&guides=0&paraglider=0';
(async () => {
  await new Promise(r => server.listen(+(process.env.SKY_TEST_PORT || 0), '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async ({ touch = false, init, w, h } = {}) => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: w || (touch ? 844 : 1280), height: h || (touch ? 390 : 720) }, hasTouch: touch, isMobile: touch }); if (init) await ctx.addInitScript(init);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true,"recordProtocol":2}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.errors = []; p.got = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('request', q => { if (/town-worlds\.js/.test(q.url())) p.got.push(q.url()); }); return p;
  };
  const ready = p => p.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skyFirstPersonOption && window.skyFarScenery && document.body.dataset.skyPauseFocus);
  const facts = p => p.evaluate(() => ({ world: window.skyWorld?.id || null, active: window.skySceneryOption?.active, dev: window.skyRuleFlags ? skyRuleFlags.inSearch(location.search).filter(k => k !== 'paraglider').length > 0 : null,
    boxes: JSON.stringify([__skyInternals.jn.map(b => [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.solid, b.off]), __game.LADDERS.map(l => [l.x, l.z, l.y0, l.y1]), __game.HOOKS]) }));
  const parts = {
    async walk(touch) {
      const tag = touch ? 'スマホ' : 'PC', p = await open({ touch }), hit = s => touch ? p.locator(s).tap() : p.locator(s).click(), settings = async () => { await hit('#homeSettings'); await hit('#pauseTab_controls'); };
      await p.goto(base + 'index.html' + Q); await ready(p); const now = await facts(p);
      assert.deepEqual([now.world, now.active, p.got.length], [null, 'town', 0], `${tag}: 選んでいなければ、いつもの町・余分に読まない`);
      assert.equal(await p.locator('#sceneryOption').isVisible(), false, `${tag}: ホームには出ない`); await settings();
      const box = p.locator('#pausePane_controls #sceneryOption'); assert.equal(await box.isVisible(), true, `${tag}: 操作タブに出る`);
      assert.equal(await p.evaluate(() => document.getElementById('sceneryOption').nextElementSibling?.id), 'firstPersonOption', `${tag}: 一人称のすぐ上`);
      assert.deepEqual(await box.locator('[role=radio]').allInnerTexts(), ['難易度で変わる', 'いつもの町', '港町', '密林', 'ネオン']); assert.equal(await box.locator('[aria-checked=true]').innerText(), 'いつもの町');
      assert.equal(await p.locator('#sceneryApply').isVisible(), false, `${tag}: 変えるまでボタンは出ない`);
      await hit('#sceneryOption [data-look=sea]'); assert.equal(await p.locator('#sceneryApply').isVisible(), true); assert.ok(await p.evaluate(() => { const r = document.getElementById('sceneryApply').getBoundingClientRect(), q = document.getElementById('pausePane_controls').parentElement.getBoundingClientRect(); return r.top >= q.top - 1 && r.bottom <= q.bottom + 1; }), `${tag}: 切り替えるボタンが枠の中に見える`); assert.equal(await p.evaluate(k => localStorage.getItem(k), KEY), null, `${tag}: 選んだだけでは変わらない`);
      const size = await p.evaluate(() => [...document.querySelectorAll('#sceneryOption button')].map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height, b.scrollWidth <= b.clientWidth + 1]; })); assert.ok(size.every(s => s[0] >= 60 && s[1] >= 39.5 && s[2]), `${tag}: 押せる大きさ ${JSON.stringify(size)}`);
      if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `scenery-${touch ? 'touch' : 'pc'}.png`) });
      await Promise.all([p.waitForNavigation(), hit('#sceneryApply')]); await ready(p); const sea = await facts(p);
      assert.deepEqual([sea.world, sea.active, sea.dev, p.got.length], ['sea', 'sea', false, 1], `${tag}: 港町になる・記録の扱いは同じ`); assert.equal(sea.boxes, now.boxes, `${tag}: 当たり・はしご・フックは同じ`);
      await hit('#bStart'); await p.waitForFunction(() => __game.mode === 'play'); await p.waitForFunction(() => window.skyWorldInfo);
      await p.evaluate(() => { __game.P.invuln = 1e9; document.getElementById('bSettings').click(); }); await p.waitForFunction(() => !document.getElementById('ovPause').hidden); await hit('#pauseTab_controls');
      await hit('#sceneryOption [data-look=town]'); await Promise.all([p.waitForNavigation(), hit('#sceneryApply')]); await ready(p); const back = await facts(p);
      assert.deepEqual([back.world, await p.evaluate(k => localStorage.getItem(k), KEY), await p.evaluate(() => __game.mode === 'play')], [null, 'town', false], `${tag}: プレイ中に戻すと、ホームでいつもの町`); assert.equal(back.boxes, now.boxes);
      assert.deepEqual(p.errors, [], tag); console.log(`ok ${tag}`);
    },
    async pages() {
      await Promise.all(['temple.html' + Q, 'canyon.html?learn=1&controlpick=0'].map(async url => { const p = await open({ init: `localStorage.setItem('${KEY}','neon')` }); await p.goto(base + url); await p.waitForFunction(() => window.__game && window.skyFirstPersonOption); await p.waitForTimeout(500);
        assert.deepEqual([await p.evaluate(() => [!!window.skyWorld, !!document.getElementById('sceneryOption')]), p.got.length], [[false, false], 0], url + ': 変わらない'); assert.deepEqual(p.errors, [], url); }));
      const p = await open({ init: () => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; } }); await p.goto(base + 'index.html' + Q); await ready(p); await p.locator('#homeSettings').click(); await p.locator('#pauseTab_controls').click();
      await p.locator('#sceneryOption [data-look=town]').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => document.activeElement.dataset.look), 'ruins', '矢印キーで選べる');
      await Promise.all([p.waitForNavigation(), p.locator('#sceneryApply').click()]); await ready(p); assert.equal((await facts(p)).world, 'ruins', '保存できない端末は URL で変わる'); console.log('ok 寺・入門・保存できない端末');
    },
    async lang() {
      for (const lang of ['en', 'th', 'vi', 'pt', 'tr', 'es']) { const p = await open({ touch: true, w: 667, h: 375 }); await p.goto(base + 'index.html' + Q + '&lang=' + lang); await ready(p); await p.locator('#homeSettings').tap(); await p.locator('#pauseTab_controls').tap(); await p.locator('#sceneryOption [data-look=neon]').tap(); await p.waitForTimeout(300);
        const r = await p.evaluate(() => { const b = document.getElementById('sceneryOption'); return { text: b.innerText, over: [...b.querySelectorAll('button')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1).map(x => x.innerText) }; });
        assert.ok(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(r.text), `${lang}: 日本語が残らない ${r.text}`); assert.deepEqual(r.over, [], `${lang}: 文字がはみ出さない`); await p.context().close(); }
      console.log('ok 6 言語');
    },
  };
  const run = { pc: () => parts.walk(false), touch: () => parts.walk(true), pages: parts.pages, lang: parts.lang }, part = process.env.PART;
  try { await Promise.all((part ? [part] : Object.keys(run)).map(k => run[k]())); console.log('scenery-option ok'); } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
