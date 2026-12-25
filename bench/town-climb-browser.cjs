// 試作：逃げ切るたびに町が高い所へ昇る（town-climb.js・climb-scene.js、docs/TOWN_CLIMB_2026-12-25.md）
//  1. ?climb=1 が無ければ何も読まない・町は前のまま
//  2. イージー＝港町・ノーマル＝密林。形・当たり・はしご・フックは普段の町と同じ
//  3. イージーを初めて逃げ切ると町が昇る。場面の間に、新しいシェーダーも大きな送り物も無い。終わりは密林の夜
//  4. 結果の「ノーマル」を押すと、読み込み直さずに密林で始まり、時計が動く
//  5. イージーへ戻ると港町。2 回目に逃げ切ったときは、いつものヘリの場面
//  6. タップでとばしても、同じ終わり方になる。動きを減らす設定では昇らず、景色だけ変わる
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const Q = '?controlpick=0&hookGuide=0&guides=0&paraglider=0&lang=ja&firstGift=0&nightSteps=0';
(async () => {
  await new Promise(r => server.listen(+(process.env.SKY_TEST_PORT || 0), '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (query, reducedMotion = 'no-preference') => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, reducedMotion }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true,"recordProtocol":2}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(180000); p.errors = []; p.got = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (/Shader Error|skipped/.test(m.text())) p.errors.push(m.text().slice(0, 300)); }); p.on('request', q => { if (/town-worlds|town-climb|climb-scene/.test(q.url())) p.got.push(q.url()); });
    await p.goto(base + Q + query); await p.waitForFunction(climb => window.skyStartReadiness?.ready && window.skyLookInfo && window.skyFarScenery && window.skyTownFoundation && (!climb || window.skyClimb?.ready), /climb/.test(query)); return p;
  };
  const shape = p => p.evaluate(() => JSON.stringify([__skyInternals.jn.map(b => [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.solid, b.off]), __game.LADDERS.map(l => [l.x, l.z, l.y0, l.y1]), __game.HOOKS]));
  const pick = (p, id) => p.evaluate(id => { const e = document.getElementById('challengeDifficulty'); e.value = id; e.dispatchEvent(new Event('change')); }, id);
  const look = p => p.evaluate(() => ({ stage: skyClimb.stage, paint: skyClimb.uniforms.uClimb.value, sky: skyClimb.mixed, far: skyFarScenery === skyClimb.stages[skyClimb.stage].skyFarScenery, seen: skyClimb.stages.map(s => s.groups.skyFarScenery.visible + '/' + s.groups.skyTownFoundation.visible), fog: [__skyInternals.ue.fog.near, __skyInternals.ue.fog.far] }));
  const SEA = { stage: 0, paint: 0, sky: 0, far: true, seen: ['true/true', 'false/false'], fog: [14, 200] }, JUNGLE = { stage: 1, paint: 1, sky: 1, far: true, seen: ['false/false', 'true/true'], fog: [14, 200] };
  // ホームの下準備が済んでから始める（場面の途中で初めて GPU へ送る物が無いかを見るため）
  const start = async p => { await p.waitForFunction(() => { const w = window.skyHomeWarm; return !w || w.stats?.rest || w.stats?.errors; }, null, { timeout: 60000 }).catch(() => {}); await p.evaluate(() => { __game.startGame(); window.__hold = true; for (let i = 0; i < 6; i++) __game.frameOnce(1 / 30); }); };
  const win = async p => { await p.evaluate(() => { const g = __game; g.P.invuln = 1 / 0; g.GAME.t = g.RUN_LEN - .04; for (let i = 0; i < 4; i++) g.frameOnce(1 / 30); }); await p.waitForFunction(() => skyClearScene.active()); };
  const play = (p, seconds) => p.evaluate(s => { for (let t = 0; t < s && __game.mode === 'play'; t += 1 / 15) __game.frameOnce(1 / 15); }, seconds);
  try {
    const plain = await open(''), town = await shape(plain); assert.deepEqual([plain.got.length, await plain.evaluate(() => [!!window.skyClimb, !!window.skyWorld])], [0, [false, false]], '試作のスイッチが無ければ、何も読まない'); assert.deepEqual(plain.errors, []); await plain.context().close();

    const p = await open('&climb=1'); assert.equal(await shape(p), town, '形・当たり・はしご・フックは同じ'); assert.equal(await p.evaluate(() => skyRuleFlags.inSearch('?climb=1').length), 0, '見た目だけ＝記録の扱いは同じ'); assert.equal(await p.evaluate(() => skyRuleFlags.inSearch('?climb=1&climbDemo=1').length), 1, '確認用は開発の記録');
    await pick(p, 'normal'); assert.deepEqual(await look(p), JUNGLE, 'ノーマル＝密林'); await pick(p, 'easy'); assert.deepEqual(await look(p), SEA, 'イージー＝港町');
    assert.deepEqual(await p.evaluate(() => ['easy', 'normal', 'hard'].map(id => skyDawn.nightName(id))), ['港町', '密林', '月のない夜']);
    await p.evaluate(() => { window.__samePage = true; }); await start(p); assert.deepEqual(await look(p), SEA, '始めても港町');
    await win(p);
    assert.deepEqual(await p.evaluate(() => [skyClimbScene.active(), skyClearScene.hold(), skyClearScene.hoisting(), !!skyClearScene.helicopter()?.visible]), [true, await p.evaluate(() => skyClimbScene.LEN), false, false], '初めて逃げ切ると町が昇る。ヘリは来ない');
    await play(p, 2); await p.evaluate(() => { window.__programs = new Set(__game.debug.renderer.info.programs.map(q => q.id)); });   // ここまでは今の場面と同じ（追手が焦げる塗りだけは、前からここで組む）
    await play(p, 4.9); assert.deepEqual((({ stage, seen }) => ({ stage, seen }))(await look(p)), { stage: 1, seen: JUNGLE.seen }, '雲の中で町の外が入れ替わる'); assert.ok(await p.evaluate(() => skyClimb.uniforms.uClimb.value > .2 && skyClimb.uniforms.uClimb.value < .8), '壁の苔は途中');
    await play(p, 3.4); assert.equal(await p.locator('#climbPlace').innerText(), 'ノーマル\n密林'); assert.deepEqual(await p.evaluate(() => __game.debug.renderer.info.programs.filter(q => !window.__programs.has(q.id) && !/character-look|zombie/i.test(q.name + q.cacheKey)).map(q => q.name + '|' + q.cacheKey.replace(/\s+/g, ' ').slice(-120))), [], '町が昇る間に、新しいシェーダーは組まない');
    await play(p, 4); assert.equal(await p.evaluate(() => __game.mode), 'over', '結果の画面へ'); await p.evaluate(() => __game.frameOnce(1 / 30)); assert.deepEqual(await look(p), JUNGLE, '終わりは密林（霧も元どおり）');
    assert.deepEqual(await p.evaluate(() => [skyClimbScene.active(), !!document.getElementById('climbPlace'), JSON.parse(localStorage['gunrun-climb-v1']).ruins, __skyInternals.ue.children.filter(o => /^Climb (clouds|puffs)/.test(o.name)).some(o => o.visible)]), [false, false, 1, false]);
    await p.evaluate(() => { window.__hold = false; }); await p.waitForFunction(() => Math.abs(skyDawnClock.progress() - .18) < .01); await p.locator('#unityNext').click(); await p.waitForFunction(() => __game.mode === 'play');
    assert.deepEqual([await p.evaluate(() => [window.__samePage, skyChallenge.id]), await look(p)], [[true, 'normal'], JUNGLE], '「ノーマル」を押すと、読み込み直さずに密林で始まる');
    await p.evaluate(() => { window.__hold = true; __game.GAME.t = 100; }); await p.waitForFunction(() => skyDawnClock.progress() > .7, null, { timeout: 20000 });   // 止めた時計が、ランの時計に戻っている
    await p.evaluate(() => { __game.setMode('menu'); }); await pick(p, 'easy'); assert.deepEqual(await look(p), SEA, 'イージーへ戻ると港町'); await start(p); await win(p); assert.deepEqual(await p.evaluate(() => [skyClimbScene.active(), skyClearScene.hold() < 7]), [false, true], '2 回目は、いつもの場面'); assert.deepEqual(p.errors, []); await p.context().close();

    const q = await open('&climb=again'); await pick(q, 'easy'); await start(q); await win(q); await play(q, 3); await q.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown'))); assert.equal(await q.evaluate(() => skyClearScene.hold()), 0, 'タップですぐ結果へ'); await play(q, .3); await q.evaluate(() => __game.frameOnce(1 / 30));
    assert.deepEqual([await q.evaluate(() => [__game.mode, skyClimbScene.active()]), await look(q)], [['over', false], JUNGLE], 'とばしても、昇り切った後の景色'); assert.deepEqual(q.errors, []); await q.context().close();

    const r = await open('&climb=1', 'reduce'); await pick(r, 'easy'); await start(r); await win(r); assert.deepEqual(await r.evaluate(() => [skyClimbScene.active(), skyClearScene.hold()]), [false, 2.2], '動きを減らす設定では昇らない'); await play(r, 3); await r.evaluate(() => { for (let i = 0; i < 3; i++) __game.frameOnce(1 / 30); }); assert.deepEqual(await look(r), JUNGLE, '景色だけ変わる'); assert.deepEqual(r.errors, []); await r.context().close();
    console.log('町が昇る試作：普段は読まない・形は同じ・昇る・その場で密林へ・2 回目はヘリ・とばしても同じ ✓');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
