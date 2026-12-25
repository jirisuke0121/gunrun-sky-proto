// Tips (controlled browser checks, not a human test): the コツ screen and the one-time cards on the 2nd game-over screen.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18811), base = `http://127.0.0.1:${port}/`;
(async () => { let browser, server; try {
  server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const KEY = 'gunrun-tip-usage-v1';
  const mk = async (seed, size = { width: 844, height: 390 }) => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: size, hasTouch: true, isMobile: true });
    await ctx.addInitScript(s => { window.__hold = true; localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); if (s) localStorage.setItem('gunrun-tip-usage-v1', s); }, seed);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    return ctx;
  };
  const open = async (ctx, url) => { const page = await ctx.newPage(); page.setDefaultTimeout(90000); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    await page.goto(base + url); await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready); return page; };
  const finish = async page => { await page.evaluate(() => { __game.GAME.t = 40; __game.endGame('caught'); __game.advance(1.5); });
    await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await page.waitForTimeout(300); };
  const start = async page => { await page.click('#bStart'); await page.waitForFunction(() => __game.mode === 'play'); };
  const retry = async page => { await page.click('#unityRetry'); await page.waitForFunction(() => __game.mode === 'play'); };
  const usage = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  const strip = page => page.evaluate(() => ({ visible: !document.getElementById('unityTips').hidden, cards: [...document.querySelectorAll('#unityTips .ut-card b')].map(b => b.textContent), canvases: document.querySelectorAll('.ut-canvas').length,
    retryY: Math.round(document.getElementById('unityRetry').getBoundingClientRect().y), cardH: Math.round(document.getElementById('unityResultCard').getBoundingClientRect().height),
    content: (c => [c.scrollHeight, c.clientHeight])(document.getElementById('unityResultContent')) }));

  // 1st run: nothing; 2nd run: the two top unused moves, same button position; 3rd run: never again.
  let ctx = await mk(null), page = await open(ctx, 'index.html'); await start(page); await finish(page);
  const first = await strip(page); assert.equal(first.visible, false, 'no tips after the 1st run'); assert.equal((await usage(page)).runs, 1);
  await retry(page); await finish(page);
  const second = await strip(page);
  assert.equal(second.visible, true, 'tips after the 2nd run'); assert.deepEqual(second.cards, ['かわし', '止まらず越える'], 'two cards, priority order, no reason text');
  assert.equal(second.canvases, 2); // 同じ結果画面で、カードがあってもなくてもボタンの位置は同じ（1回目とは、自己ベストの行の有無で高さが違う）。
  const plain = await page.evaluate(() => { const c = document.getElementById('unityResultCard'), y = () => [document.getElementById('unityRetry').getBoundingClientRect().y, c.getBoundingClientRect().height].map(Math.round); const h = c.style.height; c.removeAttribute('data-tips'); c.style.height = ''; document.getElementById('unityTips').hidden = true; const r = y(); document.getElementById('unityTips').hidden = false; c.dataset.tips = 'true'; c.style.height = h; return r; });
  assert.ok(Math.abs(second.retryY - plain[0]) <= 1 && Math.abs(second.cardH - plain[1]) <= 1, '"もう一度逃げる" does not move: ' + [second.retryY, second.cardH, ...plain]);
  assert.ok(second.content[0] <= second.content[1] + 1, 'the score lines are not cut off: ' + second.content);
  assert.equal((await usage(page)).shown, true);
  assert.equal(await page.locator('.ut-card').first().boundingBox().then(b => b.width > 250), true, 'cards are wide enough to read');
  await retry(page); assert.equal((await strip(page)).canvases, 0, 'demos are removed when the next run starts');
  await finish(page); const third = await strip(page); assert.equal(third.visible, false, 'shown once only'); assert.equal((await usage(page)).runs, 3);
  assert.deepEqual(page.errors, []); await ctx.close();

  // Moves already used are skipped; with only one unused move there is one card. Nothing unused: no strip.
  ctx = await mk(JSON.stringify({ runs: 1, moves: { dodge: 1, hook: 1, hang: 1, wallrun: 4, items: 1, rope: 1, zip: 1, blast: 1, jumpgun: 1, bar: 0, leap: 1, gap: 1, strike: 1 } })); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.deepEqual((await strip(page)).cards, ['鉄棒']); await ctx.close();
  ctx = await mk(JSON.stringify({ runs: 1, moves: { dodge: 1, hook: 1, hang: 1, wallrun: 1, items: 1, rope: 1, zip: 1, blast: 1, jumpgun: 1, bar: 1, leap: 1, gap: 1, strike: 1 } })); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.equal((await strip(page)).visible, false, 'a player who used everything sees no tips'); await ctx.close();

  // (12/06: the 渓谷 page no longer opens a real run - it forwards to the old town - so its "not counted" case is gone.)

  // Very short screens skip the strip and keep it for later.
  ctx = await mk(JSON.stringify({ runs: 1, moves: {} }), { width: 568, height: 320 }); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.equal((await strip(page)).visible, false); assert.equal((await usage(page)).shown, false, 'not marked as shown when it could not be shown'); await ctx.close();

  // 12/25 大物：本物の大物に殴られて負けたランの結果に「大物」を 1 つ・1 回だけ（とどめが別の追手でも）。殴られていない・逃げ切ったランでは出ない。
  ctx = await mk(JSON.stringify({ runs: 9, moves: {}, shown: true }), { width: 667, height: 375 }); await ctx.addInitScript(() => localStorage.setItem('gunrun-challenge-difficulty-v1', 'hard'));
  page = await open(ctx, 'index.html?unlock=all&campRush=0&returnRush=0&loopRush=0');
  const bigRun = (life, cleared) => page.evaluate(([life, cleared]) => { const g = __game, s = __skyInternals, c = g.P, B = window.skyBossZombie, N = g.NAV.nodes; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.advance(1.5); s.z.t = 80; c.life = life < 0 ? 1 : life; c.invuln = 0; g.S.gunOn = false;
    const clear = () => { for (const z of s.Jt) z.dead = z.remove = true; s.Jt.length = 0; }; clear(); let u, q;
    for (const n of N) { if (Math.abs(n.x) > 40 || !s.oe(n.x, n.y + .1, n.z, .5, 3.6)) continue; q = N.find(m => { const d = Math.hypot(m.x - n.x, m.z - n.z); return d > 2.4 && d < 3.6 && Math.abs(m.y - n.y) < .01 && [0, .25, .5, .75, 1].every(k => s.oe(n.x + (m.x - n.x) * k, n.y + .1, n.z + (m.z - n.z) * k, .5, 3.6) && g.nodeAt(n.x + (m.x - n.x) * k, n.y + .1, n.z + (m.z - n.z) * k) >= 0); }); if (q) { u = n; break; } }
    const home = () => { c.pos.set(u.x, u.y + .001, u.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; };
    const put = boss => { home(); const z = boss ? B.build(g, q.x, q.y + .001, q.z) : new g.Zombie(q.x, q.y + .001, q.z); if (boss) { B.dress(z, 12); B.bosses.push(z); } else z.kind = 'walker'; z.spawnT = 0; z.onGround = true; z.yaw = Math.atan2(-(u.x - q.x), -(u.z - q.z)); g.zombies.push(z); return z; };
    const only = (z, n, end) => { for (let i = 0; i < n && !end(); i++) { for (const o of [...s.Jt]) if (o !== z) { o.dead = o.remove = true; s.Jt.splice(s.Jt.indexOf(o), 1); } s.z.t = Math.min(s.z.t, 90); g.advance(1 / 60); } };
    if (life > 0) { const z = put(true); only(z, 600, () => s.z.over || c.life < life); } const punched = c.life < life || s.z.over, byLast = s.z.over;
    if (!s.z.over && cleared) { clear(); g.endGame('time'); } else if (!s.z.over) { clear(); g.advance(1.2); c.life = 1; c.invuln = 0; const z = put(false); only(z, 900, () => s.z.over); } g.advance(1.5); return { punched, byLast, reason: s.z.reason }; }, [life, cleared]);
  const bigCard = async (life, cleared) => { const r = await bigRun(life, cleared); await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true', null, { timeout: 60000 }); await page.waitForTimeout(400); const s = await strip(page); return { ...r, visible: s.visible, cards: s.cards, content: s.content, steps: await page.evaluate(() => [document.querySelectorAll('#unityTips li').length, document.querySelectorAll('#unityTips li.on').length]) }; };
  const forget = () => page.evaluate(k => localStorage.setItem(k, JSON.stringify({ runs: 9, moves: {}, shown: true })), KEY);
  await start(page); let bz = await bigCard(-1); assert.ok(!bz.punched || bz.reason === 'caught'); assert.equal(bz.visible, false, 'ふつうの追手に負けたら出ない ' + JSON.stringify(bz));
  await retry(page); bz = await bigCard(3); assert.deepEqual([bz.punched, bz.byLast, bz.reason, bz.cards, bz.steps], [true, false, 'caught', ['大物'], [3, 1]], 'とどめは別の追手 ' + JSON.stringify(bz)); assert.ok(bz.content[0] <= bz.content[1] + 1, '得点の行が切れない ' + bz.content);
  assert.deepEqual(await usage(page).then(u => [u.bigShown, u.shown]), [true, true]);
  await retry(page); bz = await bigCard(1); assert.ok(bz.byLast && !bz.visible, '1 回だけ ' + JSON.stringify(bz));
  await forget(); await retry(page); bz = await bigCard(1); assert.deepEqual([bz.byLast, bz.cards], [true, ['大物']], 'とどめが大物 ' + JSON.stringify(bz));
  await forget(); await retry(page); bz = await bigCard(3, true); assert.ok(bz.punched && bz.reason === 'time' && !bz.visible, '逃げ切ったら出ない ' + JSON.stringify(bz));
  assert.deepEqual(page.errors, []); await ctx.close();

  // コツ screen: unused moves carry an orange dot and the first unused move is selected; one demo at a time.
  ctx = await mk(JSON.stringify({ runs: 5, moves: { dodge: 2, hook: 1, wallrun: 3, rope: 1 } })); page = await open(ctx, 'index.html');
  await page.click('#homeGuide'); await page.waitForSelector('#onbTipList button');
  const dots = await page.evaluate(() => [...document.querySelectorAll('#onbTipList button')].map(b => [b.dataset.id, b.querySelector('.onb-dot').classList.contains('on')]));
  assert.deepEqual(dots, [['dodge', false], ['leap', true], ['gap', true], ['strike', true], ['hook', false], ['items', true], ['wallrun', false], ['blast', true], ['jumpgun', true], ['zip', true], ['rope', false], ['bar', true], ['hang', true], ['big', true]]);
  assert.equal(await page.getAttribute('#onbTipList button[data-id=leap]', 'aria-current'), 'true'); assert.equal(await page.locator('#onbTipStage canvas').count(), 1);
  await page.click('#onbTipList button[data-id=bar]'); await page.waitForTimeout(500);
  assert.equal(await page.locator('#onbTipStage canvas').count(), 1); 
  // 手順は 3 つとも見え、いまの 1 つだけが光る。図は動いている（止まる瞬間があるので、離れた 2 コマで比べる）。
  assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#onbTipCap li').length, document.querySelectorAll('#onbTipCap li.on').length]), [3, 1]);
  const hash = () => page.evaluate(() => document.querySelector('#onbTipStage canvas').toDataURL().length);
  const frames = new Set(); for (let i = 0; i < 4; i++) { frames.add(await hash()); await page.waitForTimeout(700); } assert.ok(frames.size > 1, 'the diagram moves');
  // どの項目・どの言語でも、一覧・図・手順・ボタンがカードの中に収まる（スクロールなし）。
  for (const id of await page.evaluate(() => skyTips.ORDER)) { await page.click(`#onbTipList button[data-id=${id}]`);
    const over = await page.evaluate(() => { const c = document.querySelector('.onb-card'); return [c.scrollHeight - c.clientHeight, c.scrollWidth - c.clientWidth]; }); assert.ok(over[0] <= 1 && over[1] <= 1, id + ' fits: ' + over); }

  assert.equal(await page.textContent('#onbTitle'), 'コツ'); await page.click('#onbMain'); assert.equal(await page.locator('#onbTipStage canvas').count(), 0, 'the demo stops when the screen closes');
  assert.deepEqual(page.errors, []); await ctx.close();
  console.log('tip cards ok');
} finally { await browser?.close(); server?.kill(); } })().catch(e => { console.error(e); process.exit(1); });
