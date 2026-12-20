// node bench/difficulty-unlock-browser.cjs — 難易度の解放（difficulty-unlock.js、docs/DIFFICULTY_UNLOCK_2026-12-20.md）
//   1) 初めての端末：ハード・超ベリーハードは鍵つきで、押しても選ばれない（案内が出る）
//   2) 旧市街でノーマルを逃げ切る → リザルトに「ハード解放！」→ ホームで鍵が外れて光り、ハードが選ばれる
//   3) 旧市街でハードを逃げ切る → 「あと1つ：暁鐘の寺のハード」。超ベリーハードはまだ鍵つき
//   4) 寺でハードを逃げ切る → 「超ベリーハード解放！」。マップ選択に印が出る
//   5) 前から遊んでいる端末（ハードを選んでいた）は、ハードが開いたまま
//   6) ?unlock=all・?challengeDebug=1 は全部開く
const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), PORT = 8897, base = `http://127.0.0.1:${PORT}/`;
const finish = page => page.evaluate(async () => {
  const g = __game, r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  g.GAME.t = g.RUN_LEN - .05;
  for (let i = 0; i < 400 && g.mode !== 'over'; i++) { g.P.life = 9; g.P.invuln = 1e9; g.frameOnce(1 / 60); }
  return { mode: g.mode, reason: g.GAME.reason };
});
const start = async (page, id) => {
  await page.evaluate(id => document.querySelector(`#homeDifficulty button[data-difficulty="${id}"]`).click(), id);
  assert.equal(await page.evaluate(() => window.skyChallenge.selected), id, id + ' を選べる');
  await page.evaluate(() => document.getElementById('bStart').click());
  await page.waitForFunction(() => __game.mode === 'play');
};
const banner = page => page.evaluate(() => { const el = document.getElementById('unityResultUnlock'); return el && !el.hidden ? el.textContent : ''; });
const locked = page => page.evaluate(() => [...document.querySelectorAll('#homeDifficulty button.du-locked')].map(b => b.dataset.difficulty));
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const fresh = async (init) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    if (init) await context.addInitScript(init);
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    return { context, page };
  };
  const open = async (page, file) => {
    await page.goto(base + file);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && document.querySelector('#homeDifficulty button'));
  };
  try {
    const { context, page } = await fresh();
    await open(page, 'index.html');
    // 1)
    assert.deepEqual(await locked(page), ['hard', 'extreme'], '初めは鍵つき');
    assert.equal(await page.evaluate(() => document.querySelector('#homeDifficulty button[data-difficulty="extreme"] small')), null, '「試作」の表示は無い');
    await page.evaluate(() => document.querySelector('#homeDifficulty button[data-difficulty="hard"]').click());
    assert.notEqual(await page.evaluate(() => window.skyChallenge.selected), 'hard', '鍵つきは選ばれない');
    assert.equal(await page.evaluate(() => document.querySelector('.du-toast')?.textContent), 'ノーマルを逃げ切ると解放');
    // 2)
    await start(page, 'normal');
    assert.deepEqual(await finish(page), { mode: 'over', reason: 'time' });
    assert.equal(await banner(page), 'ハード解放！');
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/unlock-result.png' });
    await page.evaluate(() => document.getElementById('unityMenu').disabled = false);
    await page.waitForTimeout(800);
    await page.evaluate(() => document.getElementById('unityMenu').click());
    await page.waitForFunction(() => document.querySelector('#firstRunGuide[data-kind=unlock]'), null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => window.skyChallenge.selected), 'hard', '開いたハードが選ばれる');
    assert.deepEqual(await locked(page), ['extreme']);
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/unlock-home.png' });
    await page.evaluate(() => window.skyFirstRunGuide.dismiss());
    // 3)
    await start(page, 'hard');
    await finish(page);
    assert.equal(await banner(page), '超ベリーハードまで あと1つ：暁鐘の寺のハード');
    // 4) 寺のページ（同じ端末の保存）
    await open(page, 'temple.html');
    assert.deepEqual(await locked(page), ['extreme'], '寺でもハードは開いている（共通）');
    await start(page, 'hard');
    await finish(page);
    assert.equal(await banner(page), '超ベリーハード解放！');
    await page.evaluate(() => { document.getElementById('unityMenu').disabled = false; document.getElementById('unityMenu').click(); });
    // 寺の「ホームへ」は旧市街のページへ移る：解放の合図は、移った先のホームで出る（移る途中の寺のページで使い切らない）。
    await page.waitForFunction(() => location.pathname.endsWith('index.html') && document.querySelector('#firstRunGuide[data-kind=unlock]'), null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.skyChallenge.selected), 'extreme');
    assert.deepEqual(await locked(page), []);
    await page.evaluate(() => window.skyFirstRunGuide.dismiss());
    await page.evaluate(() => document.getElementById('homeMapButton').click());
    const marks = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.home-map-item[data-map]')].map(item =>
      [item.dataset.map, [...item.querySelectorAll('.du-clears i')].map(i => i.dataset.on === 'true' ? 1 : 0).join('')])));
    assert.deepEqual(marks, { 'old-town': '111', temple: '111' }, 'マップごとの印（上の難易度を逃げ切れば、下の印も付く）');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#homeDifficulty button[data-difficulty] .home-cleared')].map(i => i.closest('button').dataset.difficulty)), ['easy', 'normal', 'hard'], 'ボタンの ✓ も同じ（寺：ハードを逃げ切った）');
    if (process.env.SHOTS) await page.screenshot({ path: '/tmp/unlock-maps.png', timeout: 60000 }).catch(() => {});
    await context.close();
    // 5) 前から遊んでいた端末
    const old = await fresh(() => { if (!localStorage.getItem('gunrun-difficulty-clears-v1')) localStorage.setItem('gunrun-challenge-difficulty-v1', 'hard'); });
    await open(old.page, 'index.html');
    assert.deepEqual(await locked(old.page), ['extreme'], 'ハードを選んでいた端末はハードが開いたまま');
    assert.equal(await old.page.evaluate(() => window.skyChallenge.selected), 'hard');
    await old.context.close();
    // 鍵つきの難易度が保存されていたら、ノーマルに戻す
    const stale = await fresh(() => { localStorage.setItem('gunrun-difficulty-clears-v1', '{}'); localStorage.setItem('gunrun-challenge-difficulty-v1', 'extreme'); });
    await open(stale.page, 'index.html');
    assert.equal(await stale.page.evaluate(() => window.skyChallenge.selected), 'normal');
    await stale.context.close();
    // 6)
    for (const q of ['index.html?unlock=all', 'index.html?challengeDebug=1']) {
      const t = await fresh(); await open(t.page, q);
      assert.deepEqual(await locked(t.page), [], q + ' は全部開く');
      await t.context.close();
    }
    assert.deepEqual(errors, []);
    console.log('difficulty unlock ok');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
