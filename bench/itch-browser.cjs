// itch.io 版（tools/make_release_zip.py --itch、docs/ITCH_2026-12-28.md）。zip を作り、itch.io のページの中の別オリジンの枠で開いて通す。
// 本番には 1 件も送らない：記録サーバー宛ては、このリポジトリの server/worker.js をメモリ上の DB で動かして受ける。
//   node bench/itch-browser.cjs [--shots=フォルダ] [--gz=plain|encoded]
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const { execFileSync } = require('node:child_process'), { DatabaseSync } = require('node:sqlite'), { root, launch } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || d, shots = arg('shots', '');
const GAME = 'https://html-classic.itch.zone', PAGE = 'https://tester.itch.io', API = 'https://gunrun-runs.jirisuke0121.workers.dev';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
async function backend() {
  const { default: worker } = await import('../server/worker.js'), sql = new DatabaseSync(':memory:');
  for (const f of ['schema.sql', 'telemetry-schema.sql']) sql.exec(fs.readFileSync(path.join(root, 'server', f), 'utf8'));
  const DB = { prepare(query) { let v = []; return { query, bind(...a) { v = a; return this; }, async first() { return sql.prepare(query).get(...v) || null; }, async all() { return { results: sql.prepare(query).all(...v) }; }, async run() { return sql.prepare(query).run(...v); } }; } };
  DB.batch = async list => { const out = []; for (const s of list) out.push(await (/^\s*(SELECT|WITH)\b/i.test(s.query) ? s.all() : s.run())); return out; };
  const allowed = /ALLOWED_ORIGINS = "([^"]+)"/.exec(fs.readFileSync(path.join(root, 'server/wrangler.toml'), 'utf8'))[1];
  return { sql, fetch: req => worker.fetch(req, { DB, ALLOWED_ORIGINS: allowed, ADMIN_TOKEN: 'local-fixture-only' }, { waitUntil() {} }) };
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'itch-')), site = path.join(dir, 'site');
  console.log(execFileSync('python3', ['tools/make_release_zip.py', dir + '/out.zip', '--itch'], { cwd: root }).toString().trim());
  execFileSync('python3', ['-m', 'zipfile', '-e', dir + '/out.zip', site]);
  assert.ok(fs.existsSync(site + '/index.html')); assert.ok(!fs.existsSync(site + '/y8-ads.js')); assert.doesNotMatch(fs.readFileSync(site + '/index.html', 'utf8'), /cdn\.y8\.com|y8-ads/);
  const api = await backend(), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  async function open(label, { block = '', device = {}, attrs = '' } = {}) {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, ...device }), log = { api: [], missing: [], errors: [], outside: [] };
    await context.addInitScript(b => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); if (b === 'storage') for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('denied', 'SecurityError'); } }); }, block);
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin === PAGE) return route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe id="game_drop" allowfullscreen allow="autoplay; fullscreen *; gamepad" ${attrs} style="border:0;width:100vw;height:100vh" src="${GAME}/html/1/index.html?firstNight=0"></iframe>` });
      if (url.origin === GAME) {
        const file = path.join(site, decodeURIComponent(url.pathname.replace(/^\/html\/1/, ''))), ok = file.startsWith(site) && fs.existsSync(file) && fs.statSync(file).isFile();
        if (!ok) { log.missing.push(url.pathname); return route.fulfill({ status: 403, body: '' }); }
        let body = fs.readFileSync(file); if (arg('gz', '') === 'encoded' && file.endsWith('.gz')) body = zlib.gunzipSync(body);   // 配信側が先に展開した形
        return route.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body });
      }
      if (url.origin === API) {
        const origin = req.headers().origin || new URL(req.frame().url()).origin, res = await api.fetch(new Request(req.url(), { method: req.method(), headers: { Origin: origin, 'content-type': 'text/plain' }, ...(req.method() === 'POST' ? { body: req.postDataBuffer() } : {}) }));
        const body = Buffer.from(await res.arrayBuffer()); log.api.push({ path: url.pathname, method: req.method(), status: res.status, origin, sent: req.method() === 'POST' ? JSON.parse(req.postData()) : null, reply: res.ok ? '' : body.toString() });
        return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body });
      }
      if (/^https?:/.test(url.protocol)) { log.outside.push(url.href); return route.abort(); }
      return route.continue();
    });
    const page = await context.newPage(); page.setDefaultTimeout(240000); page.on('pageerror', e => log.errors.push(e.message));
    await page.goto(PAGE + '/zombie-parkour-escape'); const frame = await (await page.waitForSelector('#game_drop')).contentFrame(); await frame.waitForURL(/index\.html/);
    return { label, context, page, frame, log };
  }
  async function play(o) {
    const { page, frame, label, log } = o;
    await frame.waitForFunction(() => window.skyStartReadiness?.ready && document.getElementById('bStart') && !document.getElementById('bStart').disabled);
    if (shots) await page.screenshot({ path: `${shots}/${label}-home.png` });
    // 初めての人のカードのボタンか、ホームの開始ボタン（画面に出ていて押せる物）を、本物のクリックで押す
    const target = await frame.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.disabled).find(e => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return (hit === e || e.contains(hit)) && (e.id === 'bStart' || /play|start/i.test(e.textContent)); }); return b && { id: b.id, text: b.textContent.trim(), x: b.getBoundingClientRect().x + b.offsetWidth / 2, y: b.getBoundingClientRect().y + b.offsetHeight / 2 }; });
    assert.ok(target, label + ': 押せる開始ボタン'); console.log(label, 'button', JSON.stringify(target.text)); await page.mouse.click(target.x, target.y);
    await frame.waitForFunction(() => window.__game?.mode === 'play'); await page.waitForTimeout(1500);
    if (shots) await page.screenshot({ path: `${shots}/${label}-play.png` });
    await frame.evaluate(() => { __game.debug.renderer.render = () => {}; for (let i = 0; i < 1800 && __game.mode === 'play'; i++) __game.frameOnce(1 / 60); });
    await frame.evaluate(() => { if (__game.mode === 'play') __game.endGame('caught'); for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); });
    await frame.waitForFunction(() => __game.mode === 'over'); await page.waitForTimeout(4000);
    assert.deepEqual(log.errors, [], label); assert.deepEqual(log.missing, [], label + ': 無いファイル'); assert.deepEqual(log.outside, [], label + ': よその通信');
  }
  const summary = o => o.log.api.map(a => `${a.method} ${a.path.replace(/[0-9a-f-]{36}/, '<id>')}${a.sent?.event ? ':' + a.sent.event : ''} ${a.status}${a.reply}`);
  try {
    for (const [label, options] of [['desktop', {}], ['no-storage', { block: 'storage' }], ['phone', { device: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 /* 2 だと、Chrome の再現の都合で別オリジンの枠が縦横半分になる */, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' } }]].filter(([l]) => !arg('only', '') || arg('only', '') === l)) {
      const o = await open(label, options); await play(o); console.log(label, summary(o).join('\n  '));
      const posts = o.log.api.filter(a => a.method === 'POST'); assert.ok(posts.every(a => a.origin === GAME && a.sent.source === 'itch' && /-itch-/.test(a.path === '/telemetry' ? a.sent.build : a.sent.build + '-itch-')), label);
      for (const event of ['boot', 'home', 'start', 'finish']) assert.ok(posts.some(a => a.sent.event === event), `${label}: ${event}`);
      if (arg('expect', '') === 'refused') assert.ok(o.log.api.length && posts.every(a => a.status === 403), label + ': 今のサーバーは断る');
      else { assert.ok(o.log.api.every(a => a.status === 200), label + ': 全部届く'); assert.ok(posts.some(a => a.path === '/runs'), label + ': プレイ記録'); }
      await o.context.close(); console.log('ok', label);
    }
    if (arg('expect', '') !== 'refused') { console.log(JSON.stringify({ events: api.sql.prepare('SELECT source, event, COUNT(*) n FROM telemetry_events GROUP BY 1,2').all(), runs: api.sql.prepare('SELECT source, map, difficulty, reason, device, replay FROM owner_runs').all() }, null, 1)); assert.ok(api.sql.prepare("SELECT COUNT(*) n FROM owner_runs WHERE source='itch'").get().n >= 1); }
    console.log('itch: ok');
  } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
