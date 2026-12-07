// 「今夜の持ち場」（ホームのマップ一覧。docs/TONIGHT_POST_2026-12-07.md）: the wording follows the night-watch story,
// each map shows three night pictures that are fetched only when the list is first opened, the list fits a phone in
// landscape and held upright without scrolling (every language), a picture that does not arrive leaves the map choosable,
// ?dawn=0 keeps the plain wording, reduced motion shows one still picture. Runs its own server.
//   node bench/home-map-post-browser.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path');
  res.writeHead(200, { 'content-type': TYPES[path.extname(name)] || 'application/octet-stream' }); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
const POST = /\/assets\/lobby\/post\/([a-z-]+)-(\d)\.webp/;
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const open = async ({ page = 'index.html', query = '', width = 667, height = 375, block = null, reduced = false } = {}) => {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'ja-JP', reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      if (block) await ctx.route(block, r => r.abort());
      const p = await ctx.newPage(), errors = [], asked = []; p.setDefaultTimeout(120000);
      p.on('pageerror', e => errors.push(e.message)); p.on('request', r => { const m = POST.exec(r.url()); if (m) asked.push(m[1] + '-' + m[2]); });
      await p.goto(base + page + '?controlpick=0&hookGuide=0' + query);
      await p.waitForFunction(() => document.getElementById('homeMapButton') && window.skyStartReadiness?.ready);
      const before = asked.length;
      const label = await p.evaluate(() => document.querySelector('#homeMapButton small').textContent);
      await p.locator('#homeMapButton').tap();
      await p.waitForFunction(() => [...document.querySelectorAll('.home-map-post img')].every(i => i.complete && !i.dataset.src));
      await p.waitForTimeout(300);
      const seen = await p.evaluate(() => { const card = document.querySelector('.home-map-card'), frame = document.getElementById('homeMapDialog').getBoundingClientRect();
        const inside = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= frame.top - .5 && r.bottom <= frame.bottom + .5 && r.left >= frame.left - .5 && r.right <= frame.right + .5; };
        return { title: document.getElementById('homeMapTitle').textContent, lead: document.querySelector('.home-map-lead')?.textContent || '',
          scroll: card.scrollHeight > card.clientHeight + 1, inFrame: [...document.querySelectorAll('.home-map-item')].every(inside),
          items: [...document.querySelectorAll('.home-map-item')].map(item => { const post = item.querySelector('.home-map-post'), imgs = [...post.querySelectorAll('img')];
            return { map: item.dataset.map, current: item.getAttribute('aria-current') === 'true', hidden: post.hidden, loaded: imgs.filter(i => i.naturalWidth > 0).length,
              height: Math.round(post.getBoundingClientRect().height), moving: imgs.filter(i => getComputedStyle(i).animationName !== 'none').length,
              shown: imgs.filter(i => +getComputedStyle(i).opacity > .5).length, backdrop: /post\//.test(post.style.backgroundImage) }; }) }; });
      return { p, ctx, errors, asked, before, label, seen };
    };

    // 1. 旧市街・日本語：文言、開く前は読み込まない、開くと 6 枚、スクロールなし
    const a = await open({ query: '&lang=ja' });
    assert.equal(a.before, 0, 'no picture is fetched before the list is opened: ' + a.asked);
    assert.equal(a.label, '今夜の持ち場'); assert.equal(a.seen.title, '今夜の持ち場を選ぶ');
    assert.equal(a.seen.lead, '夜番に立つのは、そこで暮らしていた人。屋根の道を知っているから。');
    assert.deepEqual([...new Set(a.asked)].sort(), ['old-town-1', 'old-town-2', 'old-town-3', 'temple-1', 'temple-2', 'temple-3']);
    assert.deepEqual(a.seen.items.map(i => [i.map, i.current, i.loaded, i.hidden]), [['old-town', true, 3, false], ['temple', false, 3, false]]);
    assert.ok(a.seen.items.every(i => i.moving === 3 && i.backdrop && i.height >= 90), 'three moving pictures per map over the first one as the backdrop: ' + JSON.stringify(a.seen.items));
    assert.ok(!a.seen.scroll && a.seen.inFrame, '667x375: both maps without scrolling');
    // closing and opening again does not fetch again; choosing the other map still moves to its page
    await a.p.locator('.home-map-close').tap(); await a.p.locator('#homeMapButton').tap(); await a.p.waitForTimeout(200);
    assert.equal(a.asked.length, 6, 'opened twice, fetched once: ' + a.asked.length);
    await Promise.all([a.p.waitForURL(/temple\.html/), a.p.locator('.home-map-item[data-map=temple]').tap()]);
    assert.deepEqual(a.errors, []); await a.ctx.close();

    // 2. every language fits a 667x375 phone on the temple page (the longer map name is the selected one there)
    for (const lang of ['en', 'th', 'vi', 'pt', 'tr', 'es']) {
      const b = await open({ page: 'temple.html', query: '&lang=' + lang });
      assert.ok(!b.seen.scroll && b.seen.inFrame, lang + ': fits without scrolling');
      assert.ok(!/[぀-ヿ一-鿿]/.test(b.label + b.seen.title + b.seen.lead), lang + ': no Japanese left: ' + b.label + ' / ' + b.seen.title + ' / ' + b.seen.lead);
      assert.deepEqual(b.seen.items.map(i => i.current), [false, true], lang + ': the temple is the selected one on its page');
      assert.deepEqual(b.errors, []); await b.ctx.close();
    }

    // 3. held upright (the landscape frame is letterboxed): still no scrolling
    const c = await open({ query: '&lang=ja', width: 390, height: 844 });
    assert.ok(!c.seen.scroll && c.seen.inFrame, 'portrait: fits without scrolling'); await c.ctx.close();

    // 4. ?dawn=0: the plain wording, no story line; the pictures stay
    const d = await open({ query: '&lang=ja&dawn=0' });
    assert.equal(d.label, 'マップ'); assert.equal(d.seen.title, 'マップを選ぶ'); assert.equal(d.seen.lead, '');
    assert.ok(d.seen.items.every(i => i.loaded === 3)); await d.ctx.close();

    // 5. the pictures do not arrive: the boxes go away, the maps are still there to choose
    const e = await open({ query: '&lang=ja', block: '**/assets/lobby/post/**' });
    assert.deepEqual(e.seen.items.map(i => [i.map, i.hidden, i.loaded]), [['old-town', true, 0], ['temple', true, 0]]);
    assert.ok(!e.seen.scroll && e.seen.inFrame);
    await Promise.all([e.p.waitForURL(/temple\.html/), e.p.locator('.home-map-item[data-map=temple]').tap()]);
    await e.ctx.close();

    // 6. reduced motion: one still picture per map
    const f = await open({ query: '&lang=ja', reduced: true });
    assert.ok(f.seen.items.every(i => i.moving === 0 && i.shown === 1), 'reduced motion: ' + JSON.stringify(f.seen.items)); await f.ctx.close();

    console.log('PASS home map post: wording (story / ?dawn=0), 6 pictures fetched on first open only, fits 667x375 in 7 languages and upright, missing pictures, reduced motion');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
