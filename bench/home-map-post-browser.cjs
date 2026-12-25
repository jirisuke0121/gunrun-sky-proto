// The map list on the home (docs/TONIGHT_POST_2026-12-07.md): each map shows a short flight over it (a looping, silent video
// filmed in the game) over a still. Nothing is fetched before the list is first opened; opening plays, closing pauses;
// the list fits a phone in landscape and held upright without scrolling (every language); files that do not arrive leave
// the map choosable; reduced motion shows the still only. The wording is the plain マップ / マップを選ぶ. Runs its own server.
// A browser without H.264 (Playwright's own Chromium) cannot play the video: the still must stay, and the run says so.
//   node bench/home-map-post-browser.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path');
  const body = await fs.promises.readFile(name), type = TYPES[path.extname(name)] || 'application/octet-stream', range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range) { const a = +range[1], b = range[2] ? +range[2] : body.length - 1; res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${body.length}`, 'content-length': b - a + 1 }); res.end(body.subarray(a, b + 1)); }
  else { res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': body.length }); res.end(body); } } catch { res.writeHead(404); res.end(); } });
const POST = /\/assets\/lobby\/post\/([a-z-]+\.(?:webp|mp4))/;
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const read = p => p.evaluate(() => { const card = document.querySelector('.home-map-card'), frame = document.getElementById('homeMapDialog').getBoundingClientRect();
      const inside = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= frame.top - .5 && r.bottom <= frame.bottom + .5 && r.left >= frame.left - .5 && r.right <= frame.right + .5; };
      return { title: document.getElementById('homeMapTitle').textContent, lead: !!document.querySelector('.home-map-lead'),
        scroll: card.scrollHeight > card.clientHeight + 1, inFrame: [...document.querySelectorAll('.home-map-item')].every(inside),
        flush: [...document.querySelectorAll('.home-map-item')].flatMap(item => [...item.querySelectorAll('b, small, em, .home-map-go, :scope > span')].filter(el => el.getBoundingClientRect().left < item.getBoundingClientRect().left + 12).map(el => el.textContent)),
        items: [...document.querySelectorAll('.home-map-item')].map(item => { const post = item.querySelector('.home-map-post'), still = post.querySelector('img'), film = post.querySelector('video');
          return { map: item.dataset.map, current: item.getAttribute('aria-current') === 'true', hidden: post.hidden, still: !!still && still.naturalWidth > 0, film: !!film,
            playing: !!film && !film.paused && film.currentTime > 0, shown: post.dataset.playing === 'true', time: film ? film.currentTime : 0, muted: !film || film.muted, loop: !film || film.loop,
            height: Math.round(post.getBoundingClientRect().height) }; }) }; });
    const open = async ({ page = 'index.html', query = '', width = 667, height = 375, block = null, reduced = false } = {}) => {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'ja-JP', reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      if (block) await ctx.route(block, r => r.abort());
      const p = await ctx.newPage(), errors = [], asked = new Set(); p.setDefaultTimeout(120000);
      p.on('pageerror', e => errors.push(e.message)); p.on('request', r => { const m = POST.exec(r.url()); if (m) asked.add(m[1]); });
      await p.goto(base + page + '?controlpick=0&hookGuide=0' + query);
      await p.waitForFunction(() => document.getElementById('homeMapButton') && window.skyStartReadiness?.ready);
      const before = asked.size;
      const label = await p.evaluate(() => document.querySelector('#homeMapButton small').textContent);
      await p.locator('#homeMapButton').tap();
      await p.waitForFunction(() => [...document.querySelectorAll('.home-map-post img')].every(i => i.complete && !i.dataset.src));
      await p.waitForTimeout(400);
      return { p, ctx, errors, asked, before, label, seen: await read(p) };
    };

    // The words are as wide as the device's own font makes them (12/24: Spanish fitted here and not on GitHub's machines), so every
    // language is also looked at in a shorter phone (640x320) and with letters set about 12% wider than this machine's font.
    const tight = async (p, name) => { for (const wide of [false, true]) { if (wide) await p.addStyleTag({ content: '.home-map-card *{letter-spacing:.06em}' });
      for (const [width, height] of [[640, 320], [667, 375]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(250);
        // the pictures are resized on the next free frame; behind the home the warm-up (home-warm.js) can hold a slow machine for a moment (12/25)
        await p.waitForFunction(() => { const c = document.querySelector('.home-map-card'); return c.scrollHeight <= c.clientHeight + 1; }, null, { timeout: 5000 }).catch(() => {});
        const r = await read(p), at = `${name} ${width}x${height}${wide ? ' wide letters' : ''}: `;
        assert.ok(!r.scroll && r.inFrame, at + 'fits without scrolling');
        assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.home-map-item > span:not(.home-map-post)')].filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 1).map(e => e.textContent)), [], at + 'no line of the words is cut off');
        assert.ok(r.items.every(i => i.height >= 56), at + 'the picture stays ' + JSON.stringify(r.items.map(i => i.height)));
        assert.deepEqual(r.flush, [], at + "a word that drops to the next line keeps the text's left edge"); } } };

    // 1. 旧市街・日本語：文言、開く前は読み込まない、開くと止め絵と動画、スクロールなし
    const a = await open({ query: '&lang=ja' });
    const h264 = await a.p.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.4d401e"') !== '');
    assert.equal(a.before, 0, 'nothing is fetched before the list is opened: ' + [...a.asked]);
    assert.equal(a.label, 'マップ'); assert.equal(a.seen.title, 'マップを選ぶ'); assert.equal(a.seen.lead, false, 'no story line in the list');
    assert.ok(!a.seen.scroll && a.seen.inFrame, '667x375: both maps without scrolling');
    assert.ok(a.seen.items.every(i => i.still && !i.hidden && i.height >= 90 && i.muted && i.loop), 'a still per map: ' + JSON.stringify(a.seen.items));
    assert.deepEqual(a.seen.items.map(i => [i.map, i.current]), [['old-town', true], ['temple', false]]);
    if (h264) {
      await a.p.waitForFunction(() => [...document.querySelectorAll('.home-map-post')].every(e => e.dataset.playing === 'true' && e.querySelector('video').currentTime > .2));
      assert.deepEqual([...a.asked].sort(), ['old-town.mp4', 'old-town.webp', 'temple.mp4', 'temple.webp']);
      // closing pauses both; opening again plays without fetching anything new
      await a.p.locator('.home-map-close').tap();
      assert.ok(await a.p.evaluate(() => [...document.querySelectorAll('.home-map-post video')].every(v => v.paused)), 'closed: paused');
      await a.p.locator('#homeMapButton').tap();
      await a.p.waitForFunction(() => [...document.querySelectorAll('.home-map-post video')].every(v => !v.paused));
      assert.equal(a.asked.size, 4, 'opened twice, the same four files');
    } else {
      // the video cannot be decoded here: it is dropped and the still stays
      await a.p.waitForFunction(() => !document.querySelector('.home-map-post video'));
      const left = await read(a.p); assert.ok(left.items.every(i => i.still && !i.hidden && !i.film), 'no H.264: the still stays: ' + JSON.stringify(left.items));
    }
    await Promise.all([a.p.waitForURL(/temple\.html/), a.p.locator('.home-map-item[data-map=temple]').tap()]);
    assert.deepEqual(a.errors, []); await a.ctx.close();

    // 1b. every language fits a short phone too (640x320: a small phone held sideways, the browser's bar taken off) on the page people choose from.
    // The picture gives way (12/24; before, the bottom of the cards was cut off by 14-29 px)
    for (const lang of ['ja', 'en', 'th', 'vi', 'pt', 'tr', 'es']) { const s = await open({ query: '&lang=' + lang, width: 640, height: 320 });
      assert.ok(!s.seen.scroll && s.seen.inFrame, lang + ': fits 640x320 without scrolling'); assert.ok(s.seen.items.every(i => i.height >= 56), lang + ': the picture stays ' + JSON.stringify(s.seen.items.map(i => i.height))); assert.deepEqual(s.seen.flush, [], lang + ': a tag that drops to the next line keeps the text\'s left edge'); assert.deepEqual(s.errors, []); await s.ctx.close(); }

    // 2. every language fits a 667x375 phone on the temple page (the longer map name is the selected one there)
    for (const lang of ['en', 'th', 'vi', 'pt', 'tr', 'es']) {
      const b = await open({ page: 'temple.html', query: '&lang=' + lang });
      assert.ok(!b.seen.scroll && b.seen.inFrame, lang + ': fits without scrolling');
      assert.ok(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(b.label + b.seen.title), lang + ': no Japanese left: ' + b.label + ' / ' + b.seen.title);
      assert.deepEqual(b.seen.items.map(i => i.current), [false, true], lang + ': the temple is the selected one on its page');
      await tight(b.p, lang);
      assert.deepEqual(b.errors, []); await b.ctx.close();
    }

    // 3. held upright (the landscape frame is letterboxed): still no scrolling
    const c = await open({ query: '&lang=ja', width: 390, height: 844 });
    assert.ok(!c.seen.scroll && c.seen.inFrame, 'portrait: fits without scrolling');
    await tight(c.p, 'ja'); await c.ctx.close();

    // 4. nothing arrives: the boxes go away, the maps are still there to choose
    const e = await open({ query: '&lang=ja', block: '**/assets/lobby/post/**' });
    await e.p.waitForFunction(() => [...document.querySelectorAll('.home-map-post')].every(el => el.hidden));
    const gone = await read(e.p); assert.ok(!gone.scroll && gone.inFrame);
    await Promise.all([e.p.waitForURL(/temple\.html/), e.p.locator('.home-map-item[data-map=temple]').tap()]);
    await e.ctx.close();

    // 5. reduced motion: the still only, the video is never fetched
    const f = await open({ query: '&lang=ja', reduced: true });
    await f.p.waitForTimeout(600);
    assert.deepEqual([...f.asked].sort(), ['old-town.webp', 'temple.webp'], 'reduced motion fetches the stills only');
    assert.ok((await read(f.p)).items.every(i => i.still && !i.playing && !i.shown)); await f.ctx.close();

    console.log('PASS home map flights: plain wording, nothing fetched before the list opens, ' + (h264 ? 'both videos play / pause on close / replay without refetch' : 'NO H.264 IN THIS BROWSER: checked that the still stays (playback not checked)') + ', fits 667x375 in 7 languages and upright, missing files, reduced motion');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
