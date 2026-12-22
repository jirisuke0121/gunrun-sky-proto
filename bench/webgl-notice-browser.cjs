// 12/23 docs/PC_QUALITY_2026-12-21.md 6: a browser that cannot create WebGL is told what to do, in its language, above every cover,
// and sends one error instead of the chain; a normal browser never sees the notice. Pages are served under a made-up host
// (nothing leaves the machine) because localhost sends no telemetry.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), host = 'http://sky.example.test/';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const open = async (url, { lang = 'ja-JP', w = 1280, h = 720, noGL = true, touch = false } = {}) => {
      const ctx = await browser.newContext({ locale: lang, viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), sent = [], errors = [];
      await ctx.addInitScript(noGL => {
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
        if (noGL) { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/i.test(type) ? null : get.call(this, type, ...rest); }; }
      }, noGL);
      await ctx.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin + '/' !== host) { if (/\/telemetry$/.test(url.pathname)) sent.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }); }
        const file = path.join(root, decodeURIComponent(url.pathname));
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: TYPE[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
      });
      const page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => errors.push(e.message));
      await page.goto(host + url, { waitUntil: 'load' }); return { ctx, page, sent, errors };
    };
    const state = page => page.evaluate(() => {
      const box = document.getElementById('webglNotice'), b = document.getElementById('webglNoticeReload').getBoundingClientRect();
      const at = (x, y) => box.contains(document.elementFromPoint(x, y));
      return { text: box.innerText, shown: box.checkVisibility({ visibilityProperty: true }), top: [[5, 5], [innerWidth - 5, 5], [innerWidth / 2, innerHeight / 2], [b.x + b.width / 2, b.y + b.height / 2]].every(p => at(...p)),
        inside: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth && box.scrollWidth <= innerWidth, focus: document.activeElement.id, size: b.height, count: document.querySelectorAll('#webglNotice').length };
    });
    const cases = [['index.html', {}], ['index.html?go=1', {}], ['temple.html?go=1', {}], ['canyon.html?learn=1', {}],
      ...['en-US', 'th-TH', 'vi-VN', 'pt-BR', 'tr-TR', 'es-ES'].map(lang => ['index.html', { lang, w: 667, h: 375, touch: true }]), ['index.html', { w: 390, h: 844, touch: true }], ['index.html', { lang: 'th-TH', w: 320, h: 568, touch: true }]];
    const check = async ([url, options]) => {
      const { ctx, page, sent, errors } = await open(url, options), name = url + ' ' + JSON.stringify(options);
      await page.waitForSelector('#webglNotice'); await page.waitForTimeout(1500);   // later files fail, the first-visit card opens
      const s = await state(page);
      assert.ok(s.shown && s.top && s.inside, name + ' ' + JSON.stringify(s)); assert.equal(s.count, 1); assert.ok(s.size >= 44, name + ': the button keeps its size'); assert.equal(s.focus, 'webglNoticeReload', name);
      if (options.lang) assert.doesNotMatch(s.text, /[぀-ヿ一-鿿]/, name); else assert.match(s.text, /ハードウェアアクセラレーション/);
      const mine = sent.filter(p => p.event === 'error');
      assert.ok(errors.length > 1, name + ': the chain still happens'); assert.equal(mine.length, 1, name + ' ' + JSON.stringify(mine)); assert.match(mine[0].detail, /Error creating WebGL context/);
      if (process.env.SHOT_DIR && url !== 'index.html?go=1') await page.screenshot({ path: path.join(process.env.SHOT_DIR, `notice-${url.split('.')[0]}-${options.lang || 'ja'}-${options.w || 1280}.png`) });
      if (url === 'index.html' && !options.lang && !options.w) { await Promise.all([page.waitForEvent('load'), page.click('#webglNoticeReload')]); await page.waitForSelector('#webglNotice'); }
      await ctx.close();
    };
    const queue = [...cases]; await Promise.all([0, 1, 2].map(async () => { while (queue.length) await check(queue.shift()); }));   // three pages at a time
    const { ctx, page, sent, errors } = await open('index.html', { noGL: false });
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    assert.equal(await page.evaluate(() => !!document.getElementById('webglNotice') || !!window.skyNoWebGL), false); assert.deepEqual(errors, []); assert.equal(sent.filter(p => p.event === 'error').length, 0);
    await ctx.close();
    console.log(`PASS WebGL notice: ${cases.length} starts without WebGL (3 pages, 7 languages, small and tall screens) show it on top with one error sent; a normal start does not`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
