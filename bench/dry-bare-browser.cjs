const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// 12/25: once the last round is gone the gun leaves the hand (weapon-drops.js). Run: node bench/dry-bare-browser.cjs
//  * after the last recoil: empty hands, the fire button stabs (kick; ?strike=0: knife), the 0 and crossed-out mark stay
//  * pause / resume keeps the hands empty, the next crate gives the gun back, the next run is not left dry
//  * ?dryBare=0 is the game as before. PAGE=temple.html for the temple; SHOTS=<folder> saves pictures.
const PAGE = process.env.PAGE || 'index.html', SHOTS = process.env.SHOTS;
const dir = path.resolve(__dirname, '..'), port = process.argv[2] || '18871';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore', cwd: dir });
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
  const open = async (query, device = PHONE) => {
    const ctx = await browser.newContext(device);
    await ctx.addInitScript(() => { window.__hold = true; });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(180000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/${PAGE}?lang=ja&manualFire=1&${query}`);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    await page.locator('#homeDifficulty [data-difficulty="normal"]').first().click();
    await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    if (!SHOTS) await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    return { ctx, page, errors };
  };
  const frames = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) { __game.frameOnce(1 / 60); __skyInternals.z.inv = 9; } }, n);
  const info = async page => {
    await page.waitForTimeout(350); // the marks are drawn by their own animation frames
    await frames(page, 2); // the page's HUD writes its buttons on a game frame
    return page.evaluate(() => {
      const g = __skyInternals, U = g.U, box = document.getElementById('ammoBox'), fire = document.getElementById('tFire');
      const shown = el => !!el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
      const note = document.getElementById('ammoEmptyNote');
      return { gunOn: U.gunOn, unarmed: skyWeaponDrops.unarmed(), ranDry: skyWeaponDrops.ranDry(), ammo: g.Et.ammo, reserve: g.Et.reserve,
        box: shown(box), boxText: document.getElementById('hAmmo')?.textContent, note: shown(note), noteAt: note && [Math.round(parseFloat(note.style.left)), Math.round(parseFloat(note.style.top))],
        fire: shown(fire), fireText: fire?.textContent, fireClass: fire?.className || '', pin: !!window.skyEdgePins?.pinMode,
        knife: g.nn.cd > 0, strikeBare: window.skyStrike?.bare ?? null, weapon: U.weapon | 0 };
    });
  };
  const shot = async (page, name) => { if (!SHOTS) return; await frames(page, 1); await page.screenshot({ path: path.join(SHOTS, `${PAGE.replace('.html', '')}-${name}.png`) }); };
  const arm = (page, ammo, reserve) => page.evaluate(([ammo, reserve]) => {
    const g = __skyInternals; g.U.gunOn = true; Object.assign(g.Et, { ammo, reserve, reloadT: 0, autoReload: 0, fireCD: 0 });
  }, [ammo, reserve]);
  const press = async page => { await page.evaluate(() => { __skyInternals.nn.cd = 0; }); await page.locator('#tFire').dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true }); await frames(page, 2); await page.locator('#tFire').dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true }); };

  for (const strike of [false, true]) {
    const label = strike ? 'strike' : 'normal';
    const { ctx, page, errors } = await open(`startGun=1${strike ? '' : '&strike=0'}`);
    await frames(page, 90);
    await arm(page, 3, 0); await frames(page, 60);
    let s = await info(page);
    assert.equal(s.gunOn, true, `${label}: with rounds left the gun stays`);
    assert.equal(s.ranDry, false);
    await shot(page, `${label}-1-armed`);
    await arm(page, 0, 8); await frames(page, 5);
    assert.equal((await info(page)).gunOn, true, `${label}: a magazine in reserve (reload) keeps the gun`);
    await frames(page, 200);
    assert.equal((await info(page)).gunOn, true, `${label}: still held after the reload`);
    await arm(page, 0, 0); await frames(page, 6);
    assert.equal((await info(page)).gunOn, true, `${label}: not dropped during the last recoil`);
    await frames(page, 60);
    s = await info(page);
    assert.deepEqual([s.gunOn, s.unarmed, s.ranDry], [false, true, true], `${label}: empty hands ${JSON.stringify(s)}`);
    assert.equal(s.box, true, `${label}: the 0 stays`);
    assert.equal(s.note, true, `${label}: the crossed-out gun stays`);
    assert.ok(s.noteAt[0] > 0 && s.noteAt[1] > 0, `${label}: the mark sits over the count ${s.noteAt}`);
    assert.equal(s.fire, true, `${label}: the button stays on screen ${JSON.stringify(s)}`);
    assert.ok(!s.fireClass.includes('manual-fire-dry'), `${label}: and is not faded ${s.fireClass}`);
    if (strike) assert.ok(s.fireClass.includes('strike-face'), 'strike: the kick button ' + s.fireClass);
    else assert.equal(s.fireText, 'ナイフ', 'the knife button');
    await shot(page, `${label}-2-bare`);
    await page.evaluate(() => { for (let i = 0; i < 20; i++) __game.frameOnce(1 / 60); });
    await press(page);
    s = await info(page);
    if (!strike) assert.equal(s.knife, true, 'the button stabs');
    assert.equal(s.gunOn, false);
    // pause / resume
    await page.evaluate(() => { document.getElementById('ovPause').hidden = false; }); await page.waitForTimeout(200);
    await page.evaluate(() => { document.getElementById('ovPause').hidden = true; }); await frames(page, 5);
    assert.equal((await info(page)).gunOn, false, `${label}: pause / resume keeps the hands empty`);
    // the next crate
    const took = await page.evaluate(() => {
      const c = __skyInternals.c;
      for (let i = 0; i < 1500 && !skyWeaponDrops.crates().length; i++) { __game.frameOnce(1 / 60); __skyInternals.z.inv = 9; }
      const k = skyWeaponDrops.crates()[0]; if (!k) return null;
      c.pos.set(k.x, k.y - 1 + .02, k.z); c.vel.set(0, 0, 0);
      for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60);
      return k.weapon;
    });
    assert.ok(took, `${label}: a crate lands`);
    await frames(page, 10);
    s = await info(page);
    assert.deepEqual([s.gunOn, s.unarmed, s.ranDry, s.note], [true, false, false, false], `${label}: the gun is back ${JSON.stringify(s)}`);
    assert.ok(s.ammo > 0);
    await shot(page, `${label}-3-again`);
    // dry again, then a new run
    await arm(page, 0, 0); await frames(page, 60);
    assert.equal((await info(page)).ranDry, true);
    await page.evaluate(() => { skyWeaponDrops.reset(); });
    s = await info(page);
    assert.deepEqual([s.gunOn, s.ranDry, s.unarmed], [true, false, false], `${label}: the next run is not left dry ${JSON.stringify(s)}`);
    assert.deepEqual(errors, []);
    await ctx.close();
    console.log('ok', PAGE, label);
  }
  {
    const { ctx, page, errors } = await open('startGun=1&dryBare=0');
    await frames(page, 90); await arm(page, 0, 0); await frames(page, 90);
    const s = await info(page);
    assert.deepEqual([s.gunOn, s.ranDry, s.note], [true, false, true], '?dryBare=0 is as before ' + JSON.stringify(s));
    assert.deepEqual(errors, []);
    await ctx.close();
    console.log('ok', PAGE, '?dryBare=0');
  }
  await browser.close(); server.kill();
})().catch(e => { console.error(e); process.exit(1); });
