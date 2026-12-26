// 逃げ切った後に勧める物（difficulty-unlock.js の suggest、docs/FIRST_THREE_2026-12-23.md の 5 章）を、人と同じ条件で通す。
//   node bench/next-after-clear-browser.cjs [--port=23981] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d, shots = arg('shots', '');
(async () => {
  const server = await serve(+arg('port', 23981)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const seed = clears => ({ 'gunrun-name': 'TESTER', 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}', 'gunrun-tip-usage-v1': '{"runs":5,"moves":{},"shown":true}',
    'gunrun-skill-tree-v1': '{"sp":0,"runs":5,"owned":{"rescue":1},"seeded":true,"told":{"firstBuy":1}}', 'gunrun-difficulty-clears-v1': JSON.stringify(clears), 'gunrun-challenge-difficulty-v1': 'easy' });
  const open = async (url, clears, { w = 844, h = 390, lang = 'ja' } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); await quiet(context);
    await context.addInitScript(o => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, seed(clears));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(150000);
    await p.goto(server.url + url + '?clearScene=0&lang=' + lang); await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled); return p;
  };
  const play = async (p, id, reason = 'time', t = 120) => {
    await p.evaluate(id => { if (__game.mode === 'menu') { const s = document.getElementById('challengeDifficulty'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); } else document.getElementById('unityRetry').click(); }, id);
    await p.waitForFunction(() => window.__game?.mode === 'play' && __game.GAME.t < 5, null, { timeout: 240000 });   // ハードは場所が変わるので、読み込み直してから始まる（climb-route.js）
    assert.equal(await p.evaluate(() => skyChallenge.id), id);
    await p.evaluate(([t, reason]) => { __game.GAME.t = t; __game.endGame(reason); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, [t, reason]);
    await p.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await p.waitForTimeout(400);
    return p.evaluate(() => { const n = document.getElementById('unityNext'), box = id => document.getElementById(id).getBoundingClientRect(), row = document.getElementById('unityResultActions');
      return { next: n?.checkVisibility() ? n.textContent : null, map: n?.dataset.map || null, weak: row.dataset.clear === 'true', retryAfterMenu: box('unityRetry').left > box('unityMenu').right - 1, border: getComputedStyle(document.getElementById('unityRetry')).borderTopColor,
        fits: row.scrollWidth <= row.clientWidth + 1 && row.getBoundingClientRect().bottom <= innerHeight && [...row.children].filter(b => b.checkVisibility()).every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= row.getBoundingClientRect().right + 1) }; });
  };
  const shot = (p, name) => shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null;
  try {
    // 初めてイージー → ノーマル。もう一度イージーを逃げ切る → 寺のイージー。負けた回は「もう一度逃げる」が主役のまま。
    let p = await open('index.html', {}), s = await play(p, 'easy'); assert.deepEqual([s.next, s.map, s.weak, s.retryAfterMenu], ['次の夜：密林へ（ノーマル）', null, true, true]); assert.equal(s.border, 'rgba(0, 0, 0, 0)'); assert.ok(s.fits); await shot(p, 'a-first-easy');
    s = await play(p, 'easy', 'caught', 80); assert.deepEqual([s.next, s.weak, s.retryAfterMenu], [null, false, false], '負けたとき');
    s = await play(p, 'easy'); assert.deepEqual([s.next, s.map], ['暁鐘の寺でイージーに挑戦', 'temple']); assert.ok(s.fits); await shot(p, 'b-again-easy');
    // 押すと、寺のホームを通らずに寺のイージーが始まる
    await p.click('#unityNext'); await p.waitForURL(/temple\.html/); await p.waitForFunction(() => window.__game?.mode === 'play', null, { timeout: 240000 });
    assert.deepEqual(await p.evaluate(() => [skyChallenge.id, !!window.SKY_TEMPLE_MAP]), ['easy', true]); assert.deepEqual(p.errors, []); await p.context().close(); console.log('easy → temple ok');
    // ノーマルまで済んだ人のイージー → ハード（前は何も出ず、再戦が主役だった）。両マップともハードまで → 超ベリーハード。全部済み → 再戦が主役。
    for (const [clears, id, want, map] of [
      [{ 'old-town': { easy: 1, normal: 1 } }, 'easy', '次の夜：雲の城へ（ハード）', null],
      [{ 'old-town': { normal: 1 } }, 'hard', '暁鐘の寺でハードに挑戦', 'temple'],
      [{ 'old-town': { normal: 1 }, temple: { hard: 1 } }, 'hard', '次の夜：星空へ（超ベリーハード）', null],
      [{ 'old-town': { extreme: 1 }, temple: { extreme: 1 } }, 'hard', null, null],
    ]) { p = await open('index.html', clears); s = await play(p, id); assert.deepEqual([s.next, s.map], [want, map], JSON.stringify(clears) + id); if (!want) assert.equal(s.weak, false); assert.deepEqual(p.errors, []); await p.context().close(); }
    p = await open('temple.html', { 'old-town': {}, temple: { easy: 1 } }); s = await play(p, 'easy'); assert.deepEqual([s.next, s.map], ['旧市街でイージーに挑戦', 'old-town'], '寺からは旧市街'); await p.context().close(); console.log('choices ok');
    // 長い訳でも、小さい画面のボタンの列に収まる
    for (const lang of ['th', 'vi', 'pt', 'tr', 'es', 'en']) { p = await open('index.html', { 'old-town': { easy: 1 } }, { w: 667, h: 375, lang }); s = await play(p, 'easy'); await shot(p, 'c-' + lang); assert.equal(s.map, 'temple'); assert.doesNotMatch(s.next, /[ぁ-んァ-ヶ]/); assert.ok(s.fits, lang + ' ' + JSON.stringify(s)); await p.context().close(); }
    console.log('next-after-clear: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
