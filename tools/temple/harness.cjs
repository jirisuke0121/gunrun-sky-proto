// お寺マップの白箱を実ゲームで開く共通部品。node tools/temple/<名前>.cjs から使う。
const path = require('node:path'), { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
async function open({ port = +process.env.TEMPLE_PORT || 8830, query = '', difficulty = 'normal', touch = false, viewport = { width: 1280, height: 720 }, page: file = 'temple.html', api = '{"top":[],"total":0,"ok":true}' } = {}) {   // api: 記録サーバーの代わりに返す中身
  const { chromium } = require('playwright');
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { if (await fetch(`http://127.0.0.1:${port}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ locale: 'ja-JP', viewport, hasTouch: touch, isMobile: touch });
  await context.addInitScript(() => { window.__hold = true; });
  await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: api }));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:${port}/${file}?challengeDebug=1${query}`);
  await page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyStartReadiness?.ready);
  if (difficulty) {
    const level = page.locator(`[data-difficulty=${difficulty}]`).first();
    await page.evaluate(() => { for (const el of document.querySelectorAll('details')) el.open = true; });
    await level.click({ force: true }).catch(async () => { await page.evaluate(d => document.querySelector(`[data-difficulty=${d}]`)?.click(), difficulty); });
    await page.locator('#bStart').click({ force: true }).catch(async () => { await page.evaluate(() => document.querySelector('#bStart')?.click()); });
    await page.waitForFunction(() => __game.mode === 'play');
  }
  const close = async () => { await browser.close(); server.kill(); };
  return { page, errors, close, context, browser };
}
module.exports = { open, root };
