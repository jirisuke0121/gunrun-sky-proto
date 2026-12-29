// 試作：難易度ごとに場所が変わる。次の夜は、輸送機で次の場所へ運ばれる（town-climb.js・climb-scene.js、docs/TOWN_CLIMB_2026-12-25.md）
//  0. 人の画面では、何も付けなくても場所が変わる（12/25 から既定）。?climb=0 と、設定で選んだ景色は前の町
//  1. 自動操作のブラウザは、?climb=1 が無ければ何も読まない・町は前のまま（ほかの検査・測定はこの町）
//  2. イージー＝港町・ノーマル＝密林。形・当たり・はしご・フックは普段の町と同じ
//  3. イージーを逃げ切った後は、いつものヘリの場面（朝のまま・港町のまま）。結果の「次」は「次の夜：密林へ（ノーマル）」
//  4. 押すと、読み込み直さずにノーマルが始まる
//  5. 初めてノーマルを始めると輸送機の場面：港町の夕方 → 霧 → 密林の夜。霧の中で入れ替わり、世界は待つ。新しいシェーダーは無い。終わりは、いつもの機上
//  6. 2 回目からは場面なしで密林。とばしても同じ終わり方。動きを減らす設定では場面なし
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const Q = '?controlpick=0&hookGuide=0&guides=0&lang=ja&firstGift=0&nightSteps=0';
(async () => {
  await new Promise(r => server.listen(+(process.env.SKY_TEST_PORT || 0), '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // store：端末に残っている物（イージーの逃げ切りなど）
  const EASY = { 'gunrun-difficulty-clears-v1': JSON.stringify({ 'old-town': { easy: 1 } }) };
  const open = async (query, reducedMotion = 'no-preference', store = {}, human = false) => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, reducedMotion }); await ctx.addInitScript(store => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); for (const [k, v] of Object.entries(store)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {} }, store);
    if (human) await ctx.addInitScript(() => Object.defineProperty(Object.getPrototypeOf(navigator), 'webdriver', { get: () => false, configurable: true }));
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true,"recordProtocol":2}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.errors = []; p.got = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (/Shader Error|skipped/.test(m.text())) p.errors.push(m.text().slice(0, 300)); }); p.on('request', q => { if (/town-worlds|town-climb|climb-scene|climb-route/.test(q.url())) p.got.push(q.url()); });
    await p.goto(base + Q + query); await ready(p, human ? !/climb=0/.test(query) && !store['gunrun-scenery-v1'] && !['hard', 'extreme'].includes(store['gunrun-challenge-difficulty-v1']) : /climb/.test(query)); return p;
  };
  const ready = (p, climb) => p.waitForFunction(climb => window.skyStartReadiness?.ready && window.skyLookInfo && window.skyFarScenery && window.skyTownFoundation && (!climb || window.skyClimb?.ready), climb);
  const shape = p => p.evaluate(() => JSON.stringify([__skyInternals.jn.map(b => [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.solid, b.off]), __game.LADDERS.map(l => [l.x, l.z, l.y0, l.y1]), __game.HOOKS]));
  const pick = (p, id) => p.evaluate(id => { const e = document.getElementById('challengeDifficulty'); e.value = id; e.dispatchEvent(new Event('change')); }, id);
  const tapStart = async p => { await p.waitForFunction(() => window.__game?.mode === 'play' || document.getElementById('homeGoTap')); if (await p.evaluate(() => window.__game.mode !== 'play')) await p.locator('#homeGoTap').click({ force: true });   // 本物のタップだけが数えられる
    await p.waitForFunction(() => window.__game?.mode === 'play'); };
  // 走り出すと箱の off が未設定から false になるので、そろえて比べる
  const flat = text => text.replace(/,null\]/g, ',false]');
  const look = p => p.evaluate(() => ({ stage: skyClimb.stage, paint: skyClimb.uniforms.uClimb.value, sky: skyClimb.mixed, far: skyFarScenery === skyClimb.stages[skyClimb.stage].skyFarScenery, seen: skyClimb.stages.map(s => s.groups.skyFarScenery.visible + '/' + s.groups.skyTownFoundation.visible), fog: [__skyInternals.ue.fog.near, __skyInternals.ue.fog.far] }));
  const SEA = { stage: 0, paint: 0, sky: 0, far: true, seen: ['true/true', 'false/false'], fog: [14, 200] }, JUNGLE = { stage: 1, paint: 1, sky: 1, far: true, seen: ['false/false', 'true/true'], fog: [14, 200] };
  // ホームの下準備が済んでから始める（場面の途中で初めて GPU へ送る物が無いかを見るため）
  const warm = p => p.waitForFunction(() => { const w = window.skyHomeWarm; return !w || w.stats?.rest || w.stats?.errors; }, null, { timeout: 60000 }).catch(() => {});
  const start = async p => { await warm(p); await p.evaluate(() => { __game.startGame(); window.__hold = true; for (let i = 0; i < 6; i++) __game.frameOnce(1 / 30); }); };
  const win = async p => { await p.evaluate(() => { const g = __game; g.P.pos.set(-3, 8.1, 11.5); g.P.vel.set(0, 0, 0); g.P.invuln = 1 / 0; for (let i = 0; i < 20; i++) g.frameOnce(1 / 30); g.GAME.t = g.RUN_LEN - .04; for (let i = 0; i < 4; i++) g.frameOnce(1 / 30); }); await p.waitForFunction(() => skyClearScene.active()); };
  const play = (p, seconds) => p.evaluate(s => { for (let t = 0; t < s - 1e-6 && __game.mode === 'play'; t += 1 / 15) __game.frameOnce(1 / 15); }, seconds);
  const flight = p => p.evaluate(() => ({ on: skyClimbScene.active(), t: +skyClimbScene.time().toFixed(2), phase: skyParaglider.phase, clock: __game.GAME.t, mist: __skyInternals.ue.children.filter(o => /^Climb (veil|puffs)/.test(o.name)).map(o => o.visible), stage: skyClimb.stage, seen: skyClimb.stages.map(s => s.groups.skyFarScenery.visible + '/' + s.groups.skyTownFoundation.visible), p: +skyDawnClock.progress().toFixed(2) }));
  try {
    // ---- 既定（人の画面） ----
    const facts = p => p.evaluate(() => [!!window.skyClimb, window.skySceneryOption?.choice, window.skyChallenge?.id]);
    const d = await open('&paraglider=0', 'no-preference', {}, true); assert.deepEqual([await facts(d), await look(d)], [[true, 'auto', 'easy'], SEA], '初めての人は、イージー＝港町'); assert.deepEqual(d.errors, []); await d.context().close();
    for (const [query, store, choice, note] of [['&paraglider=0&climb=0', {}, 'town', '?climb=0 は前の町'], ['&paraglider=0', { 'gunrun-scenery-v1': 'town' }, 'town', '「いつもの町」を選んだ端末'], ['&paraglider=0', { 'gunrun-scenery-v1': 'neon' }, 'neon', '景色を選んだ端末']]) {
      const k = await open(query, 'no-preference', store, true); assert.deepEqual((await facts(k)).slice(0, 2), [false, choice], note); assert.deepEqual(k.errors, [], note); await k.context().close(); }
    const h = await open('&paraglider=0', 'no-preference', { 'gunrun-challenge-difficulty-v1': 'hard', 'gunrun-difficulty-clears-v1': JSON.stringify({ 'old-town': { easy: 1, normal: 1 } }) }, true).catch(e => e); assert.ok(!(h instanceof Error), 'ハードを選んでいる人は、普段の町'); assert.deepEqual([await facts(h), await h.evaluate(() => !!window.skyWorld)], [[false, 'auto', 'hard'], false]); await h.context().close();

    const star = await open('&paraglider=0', 'no-preference', { 'gunrun-challenge-difficulty-v1': 'extreme', 'gunrun-difficulty-clears-v1': JSON.stringify({ 'old-town': { easy: 1, normal: 1, hard: 1 }, temple: { hard: 1 } }) }, true); await star.waitForFunction(() => window.skyWorldInfo);
    assert.deepEqual([await facts(star), await star.evaluate(() => [window.skyWorld?.id, window.skyWorldInfo.id])], [[false, 'auto', 'extreme'], ['stars', 'stars']], '超ベリーハードを選んでいる人は、星空の町'); assert.deepEqual(star.errors, []); await star.context().close();

    const plain = await open('&paraglider=0'), town = await shape(plain); assert.deepEqual([plain.got.length, await plain.evaluate(() => [!!window.skyClimb, !!window.skyWorld])], [0, [false, false]], '試作のスイッチが無ければ、何も読まない'); assert.deepEqual(plain.errors, []); await plain.context().close();

    // ---- 港町で逃げ切る → いつものヘリ → 結果の「次」 → その場でノーマル ----
    const p = await open('&paraglider=0&climb=1'); assert.equal(await shape(p), town, '形・当たり・はしご・フックは同じ'); assert.equal(await p.evaluate(() => skyRuleFlags.inSearch('?climb=1').length), 0, '見た目だけ＝記録の扱いは同じ'); assert.equal(await p.evaluate(() => skyRuleFlags.inSearch('?climb=1&climbDemo=1').length), 1, '確認用の入口は記録を分ける');
    assert.deepEqual(await look(p), await p.evaluate(() => skyChallenge.id) === 'easy' ? SEA : JUNGLE); await pick(p, 'normal'); assert.deepEqual(await look(p), JUNGLE, 'ノーマル＝密林'); await pick(p, 'easy'); assert.deepEqual(await look(p), SEA, 'イージー＝港町');
    assert.deepEqual(await p.evaluate(() => ['easy', 'normal', 'hard'].map(id => skyDawn.nightName(id))), ['港町', '密林', '月のない夜']);
    await p.evaluate(() => { window.__samePage = true; }); await start(p); assert.deepEqual(await look(p), SEA, '始めても港町');
    await win(p); const hold = await p.evaluate(() => skyClearScene.hold());
    assert.deepEqual([await p.evaluate(() => skyClimbScene.active()), hold > 2.2 && hold < 7.5], [false, true], '逃げ切った後は、いつものヘリの場面（町は昇らない）');
    await play(p, 1.6); const side = await p.evaluate(() => { const h = skyClearScene.helicopter().position, c = __game.P.pos, s = skyMood.sun.dir, a = Math.atan2(s[2], s[0]) + .6; return [(h.x - c.x) * Math.cos(a) + (h.z - c.z) * Math.sin(a), Math.abs(-(h.x - c.x) * Math.sin(a) + (h.z - c.z) * Math.cos(a))]; });
    assert.ok(side[0] > 30 && side[1] < 6, `ヘリは、次の行き先の山の方から来る（${side.map(v => v.toFixed(1))}）`);
    await play(p, 3); assert.deepEqual([await p.evaluate(() => [skyClearScene.hoisting(), !!skyClearScene.helicopter()?.visible]), await look(p)], [[true, true], SEA], 'ヘリが迎えに来る。景色は港町の朝のまま');
    await play(p, 3); assert.equal(await p.evaluate(() => __game.mode), 'over', '結果の画面へ'); await p.evaluate(() => { window.__hold = false; });
    await p.waitForFunction(() => document.getElementById('unityNext')?.textContent === '次の夜：密林へ（ノーマル）'); assert.deepEqual(await look(p), SEA, '結果の画面も港町の朝');
    await p.locator('#unityNext').click(); await p.waitForFunction(() => __game.mode === 'play');
    assert.deepEqual([await p.evaluate(() => [window.__samePage, skyChallenge.id, skyClimbScene.active()]), await look(p)], [[true, 'normal', false], JUNGLE], '押すと、読み込み直さずに密林で始まる（自動操作のブラウザは開幕を飛ばすので、場面なし）');
    await p.evaluate(() => { window.__hold = true; __game.GAME.t = 100; }); await p.evaluate(() => { for (let i = 0; i < 4; i++) __game.frameOnce(1 / 30); });
    // 空はゲームの 1 コマではなく、ブラウザの描画のコマ（requestAnimationFrame）で塗り直す。混んだ端末では、すぐ読むと前の値のまま（12/29）
    await p.waitForFunction(() => skyDawnClock.progress() > .7, null, { timeout: 60000 }).catch(() => assert.fail('空はランの時計で進む'));
    await p.evaluate(() => { __game.setMode('menu'); }); await pick(p, 'easy'); assert.deepEqual(await look(p), SEA, 'イージーへ戻ると港町'); assert.deepEqual(p.errors, []); await p.context().close();

    // ---- イージーを逃げ切っていない人には、港町を離れる場面を出さない ----
    const n = await open('&paraglider=1&climb=1'); await pick(n, 'normal'); await start(n); let s = await flight(n); assert.deepEqual([s.on, s.phase, s.stage], [false, 'plane', 1], '場面なしで、密林の機上'); assert.equal(await n.evaluate(() => localStorage.getItem('gunrun-climb-v1')), null, '見ていないことのまま'); assert.deepEqual(n.errors, []); await n.context().close();

    // ---- 初めてのノーマル：輸送機の場面 ----
    const f = await open('&paraglider=1&climb=1', 'no-preference', EASY); await pick(f, 'normal'); assert.deepEqual(await look(f), JUNGLE); await warm(f);
    await f.evaluate(() => { window.__hold = true; __game.startGame(); __game.frameOnce(1 / 30); });
    s = await flight(f); assert.deepEqual([s.on, s.phase, s.stage, s.seen, s.mist], [true, 'plane', 0, SEA.seen, [true, true]], '始めると、港町の空を飛ぶ場面から'); assert.ok(s.p > .7, '夕方から');
    await play(f, 1); await f.evaluate(() => { window.__programs = new Set(__game.debug.renderer.info.programs.map(q => q.id)); window.__zombies = __skyInternals.Jt.map(e => [e.pos.x, e.pos.z]).join(); window.__me = __game.P.pos.toArray().join(); });
    await play(f, 3); s = await flight(f); assert.deepEqual([s.on, s.stage, s.seen, s.clock], [true, 0, SEA.seen, 0], '霧に入るまでは港町。ランの時計は 0 のまま'); assert.ok(s.p < .45 && s.p > .18, '空は暗くなっていく');
    assert.deepEqual(await f.evaluate(() => [__skyInternals.Jt.map(e => [e.pos.x, e.pos.z]).join() === window.__zombies, __game.P.pos.toArray().join() === window.__me]), [true, true], '場面の間、追手も走者も待つ');
    await play(f, .8); s = await flight(f); assert.deepEqual([s.on, s.stage, s.seen, s.phase], [true, 1, JUNGLE.seen, 'plane'], '霧の中で町の外が入れ替わる');
    await play(f, .6); assert.equal(await f.locator('#climbPlace').innerText(), 'ノーマル\n密林');
    await play(f, .8); s = await flight(f); assert.deepEqual([s.on, s.mist, s.phase, s.p], [false, [false, false], 'plane', .18], '霧が晴れたら、いつもの機上（密林の夜）'); assert.deepEqual(await look(f), JUNGLE);
    assert.deepEqual(await f.evaluate(() => __game.debug.renderer.info.programs.filter(q => !window.__programs.has(q.id)).map(q => q.name + '|' + q.cacheKey.replace(/\s+/g, ' ').slice(0, 60))), [], '場面の間に、新しいシェーダーを組まない');
    assert.equal(await f.evaluate(() => JSON.parse(localStorage['gunrun-climb-v1']).flown), 1);
    await play(f, 5); assert.equal(await f.evaluate(() => !!document.getElementById('climbPlace')), false, '場所の名前は消える');
    await f.evaluate(() => { __game.setMode('menu'); }); await f.evaluate(() => { __game.startGame(); __game.frameOnce(1 / 30); }); s = await flight(f); assert.deepEqual([s.on, s.phase, s.stage, s.seen], [false, 'plane', 1, JUNGLE.seen], '2 回目からは、場面なしで密林の機上'); assert.deepEqual(f.errors, []); await f.context().close();

    // ---- とばす・動きを減らす ----
    const q = await open('&paraglider=1&climb=again'); await pick(q, 'normal'); await start(q); await play(q, .6); await q.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown'))); s = await flight(q); assert.deepEqual([s.on, s.t >= 4.2, s.stage], [true, true, 0], 'タップで霧の中へ');
    await play(q, .4); s = await flight(q); assert.deepEqual([s.stage, s.seen], [1, JUNGLE.seen]); await play(q, 1.2); s = await flight(q); assert.deepEqual([s.on, s.phase, s.mist, s.clock], [false, 'plane', [false, false], 0], 'とばしても、同じ終わり方（機上から。飛び降りていない）'); assert.deepEqual(await look(q), JUNGLE); assert.deepEqual(q.errors, []); await q.context().close();

    const r = await open('&paraglider=1&climb=1', 'reduce', EASY); await pick(r, 'normal'); await start(r); assert.deepEqual([await r.evaluate(() => skyClimbScene.active()), await look(r)], [false, JUNGLE], '動きを減らす設定では場面なし・景色だけ密林'); assert.deepEqual(r.errors, []); await r.context().close();
    // ---- ハード＝雲の城（普段の町）：ノーマルを逃げ切る → 「次の夜：雲の城へ」→ 読み込み直してそのまま始まる → ノーマルへ戻ると密林 ----
    const c = await open('&paraglider=0&climb=1&firstLevel=0'); await start(c); assert.deepEqual([await c.evaluate(() => skyChallenge.id), await look(c)], ['normal', JUNGLE]);
    await win(c); await play(c, 9); await c.evaluate(() => { window.__hold = false; });
    await c.waitForFunction(() => document.getElementById('unityNext')?.textContent === '次の夜：雲の城へ（ハード）');
    await Promise.all([c.waitForURL(/[?&]go=1/), c.locator('#unityNext').click()]); await ready(c, false); await tapStart(c);
    assert.deepEqual(await c.evaluate(() => [skyChallenge.id, !!window.skyClimb, !!window.skyWorld, skySceneryChoice, skyDawn.nightName('hard'), skyFarScenery.world ?? null]), ['hard', false, false, 'town', '雲の城', null], 'ハードは、普段の町そのもの');
    assert.equal(flat(await shape(c)), flat(town));
    await c.evaluate(() => __game.setMode('menu')); await c.waitForFunction(() => !skyUnlock.pending);   // 解放の演出がハードを選び直すのを待ってから
    await pick(c, 'normal'); assert.equal(await c.evaluate(() => !!window.skyClimb), false, '難易度を選んだだけでは、読み込み直さない');
    await Promise.all([c.waitForURL(/[?&]go=1/), c.evaluate(() => document.getElementById('bStart').click())]); await ready(c, true); await tapStart(c);
    assert.deepEqual([await c.evaluate(() => skyChallenge.id), await look(c)], ['normal', JUNGLE], '始めるときに、密林の町へ移る'); assert.deepEqual(c.errors, []); await c.context().close();

    // ---- 超ベリーハード＝星空：始めるときに読み込み直して移る ----
    const x = await open('&paraglider=0&climb=1&unlock=all&firstLevel=0'); await pick(x, 'extreme'); assert.equal(await x.evaluate(() => !!window.skyClimb), true, '難易度を選んだだけでは、読み込み直さない');
    await Promise.all([x.waitForURL(/[?&]go=1/), x.evaluate(() => document.getElementById('bStart').click())]); await ready(x, false); await tapStart(x); await x.waitForFunction(() => window.skyWorldInfo);
    assert.deepEqual(await x.evaluate(() => [skyChallenge.id, !!window.skyClimb, window.skyWorld?.id, skyDawn.nightName('extreme')]), ['extreme', false, 'stars', '星空'], '超ベリーハードは、星空の町');
    assert.equal(flat(await shape(x)), flat(town), '形・当たり・はしご・フックは普段の町と同じ'); await play(x, 2); assert.deepEqual(x.errors, []); await x.context().close();

    console.log('場所が変わる試作：普段は読まない・形は同じ・逃げ切りはいつものヘリ・次の夜は輸送機で密林へ・2 回目は場面なし・とばしても同じ・イージー未クリアは場面なし・ハードは雲の城・超ベリーハードは星空 ✓');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
