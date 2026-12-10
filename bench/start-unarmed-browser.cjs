const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
// 12/10: the run starts with empty hands (knife only). The handgun is a crate the opening puts down (weapon-drops.js).
//  * the ranking rules do not change: the record's fixedSettings still say gunOn: true (skyRankedRules.eligible stays true)
//  * pause / resume does not hand the gun back (challenge-difficulty.js applySettings)
//  * taking the HG crate gives the usual 8 + 24 rounds; ?startGun=1 starts armed as before
const PAGE = process.env.PAGE || "index.html";
const dir = path.resolve(__dirname, '..'), port = process.argv[2] || '18861';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore', cwd: dir });
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const open = async (query, difficulty = 'normal', device = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 270 }, ...device });
    await ctx.addInitScript(() => { window.__hold = true; });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(120000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/${PAGE}?lang=ja&${query}`);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    await page.locator(`#homeDifficulty [data-difficulty="${difficulty}"]`).first().click();
    await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; }); // the checks are about state, not pixels
    return { ctx, page, errors };
  };
  const info = page => page.evaluate(() => {
    const g = __skyInternals, U = g.U, d = JSON.parse(document.body.dataset.skyWeaponDrops || '{}');
    const ch = __skyInternals.z.challenge || {};
    return { gunOn: U.gunOn, weapon: U.weapon | 0, ammo: g.Et.ammo, reserve: g.Et.reserve, unarmed: skyWeaponDrops.unarmed(),
      phase: window.skyParaglider?.phase, items: d.items || [], fixedGun: ch.fixedSettings?.gunOn,
      eligible: skyRankedRules.eligible({ challenge: ch }), hud: document.getElementById('hAmmo')?.textContent,
      crates: window.skyParaglider?.stats?.crates || [] };
  });
  const land = page => page.evaluate(() => {
    for (let i = 0; i < 60 * 120 && skyParaglider.phase !== 'off'; i++) { __skyInternals.c.jumpBuf = 1; __game.frameOnce(1 / 60); }
    return skyParaglider.phase;
  });

  // 1. Default: unarmed, one HG crate, ranking rules untouched.
  {
    const { ctx, page, errors } = await open('paraglider=1&manualFire=1');
    const s = await info(page);
    assert.equal(s.gunOn, false, 'no gun at the start');
    assert.equal(s.unarmed, true);
    assert.ok(s.crates.some(c => c.weapon === 'HG'), 'an HG crate is in the opening: ' + JSON.stringify(s.crates));
    assert.equal(s.crates.filter(c => c.weapon === 'HG').length, 1);
    assert.equal(s.fixedGun, true, 'record fixedSettings.gunOn is still true');
    assert.equal(s.eligible, true, 'ranked-rules still accept the run');
    // pause / resume must not give the gun back
    await page.evaluate(() => { const o = document.getElementById('ovPause'); o.hidden = false; });
    await page.waitForTimeout(200);
    await page.evaluate(() => { const o = document.getElementById('ovPause'); o.hidden = true; });
    await page.waitForTimeout(200);
    assert.equal((await info(page)).gunOn, false, 'pause / resume keeps the hands empty');
    assert.equal(await land(page), 'off');
    // fire is impossible: auto-fire never spends a round
    const before = await info(page);
    await page.evaluate(() => { for (let i = 0; i < 120; i++) __game.frameOnce(1 / 60); });
    const mid = await info(page);
    assert.equal(mid.ammo, before.ammo, 'no round is fired without a gun');
    assert.equal(mid.gunOn, false);
    // take the HG crate
    const hg = mid.items.find(i => i.weapon === 'HG');
    assert.ok(hg, 'the HG crate is still on the ground');
    await page.evaluate(([x, y, z]) => {
      const c = __skyInternals.c; c.pos.set(x, y + .02, z); c.vel.set(0, 0, 0);
      for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60);
    }, hg.position);
    const got = await info(page);
    assert.equal(got.gunOn, true, 'the gun is drawn after the pickup');
    assert.equal(got.weapon, 0);
    assert.equal(got.ammo, 8); assert.equal(got.reserve, 24);
    assert.equal(got.unarmed, false);
    assert.equal(got.fixedGun, true);
    // The manual shot (left click; the PC default for a real player, asked for here because the browser is automated). Auto-fire stays off, a click spends one round.
    assert.equal(await page.evaluate(() => skyManualFire.active), true, 'manual shot is on');
    assert.equal(await page.evaluate(() => __skyInternals.U.autoFire), false);
    await page.evaluate(() => { for (let i = 0; i < 90; i++) __game.frameOnce(1 / 60); });
    assert.equal((await info(page)).ammo, 8, 'no automatic shot while the button is not pressed');
    await page.mouse.move(240, 135); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up();
    await page.evaluate(() => { for (let i = 0; i < 20; i++) __game.frameOnce(1 / 60); });
    assert.ok((await info(page)).ammo < 8, 'a click fires the handgun');
    assert.match(await page.evaluate(() => document.querySelector('.hud-tr').textContent), /射撃/, 'the hint line says 射撃');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS unarmed start → HG pickup', JSON.stringify(s.crates.map(c => c.weapon)));
    await ctx.close();
  }
  // 2. ?startGun=1: the old start (gun in hand, no HG crate).
  {
    const { ctx, page, errors } = await open('paraglider=1&startGun=1');
    const s = await info(page);
    assert.equal(s.gunOn, true); assert.equal(s.unarmed, false);
    assert.ok(!s.crates.some(c => c.weapon === 'HG'), 'no HG crate when starting armed');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS ?startGun=1 keeps the gun');
    await ctx.close();
  }
  // 3. No opening (?paraglider=0): nothing to pick up, so the run keeps its gun.
  {
    const { ctx, page, errors } = await open('paraglider=0');
    const s = await info(page);
    assert.equal(s.gunOn, true, 'without the opening the gun stays');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS no opening keeps the gun');
    await ctx.close();
  }
  // 4. A phone (screen-stick view): empty hands show the knife button; the HG gives a fire button that does not
  //    overlap the other buttons and spends one round per tap. There is no automatic shot any more.
  {
    const phone = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
    const { ctx, page, errors } = await open('paraglider=1&manualFire=1', 'normal', phone);
    assert.equal(await page.evaluate(() => skyManualFire.active), true, 'a phone shoots by hand (no automatic shot)');
    assert.equal(await page.evaluate(() => skyManualFire.box.hidden), true, 'there is no setting for it');
    assert.equal(await page.evaluate(() => skyFollowCamera.mode), 'after', 'default phone view is the screen stick');
    assert.equal(await land(page), 'off');
    await page.evaluate(() => { for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60); });
    const knife = await page.evaluate(() => { const b = document.getElementById('tFire'); return { hidden: b.hidden, text: b.textContent }; });
    assert.equal(knife.hidden, false, 'empty hands: the knife button is shown'); assert.equal(knife.text, 'ナイフ');
    const hg = (await info(page)).items.find(i => i.weapon === 'HG');
    await page.evaluate(([x, y, z]) => { const c = __skyInternals.c; c.pos.set(x, y + .02, z); c.vel.set(0, 0, 0); for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60); }, hg.position);
    await page.evaluate(() => { for (let i = 0; i < 10; i++) __game.frameOnce(1 / 60); });
    await page.waitForTimeout(400); // the button is placed by manual-fire-option.js's own animation-frame loop
    const g = await page.evaluate(() => {
      const r = id => { const b = document.getElementById(id); if (!b || b.hidden) return null; const q = b.getBoundingClientRect(); return q.width ? { id, x: q.left, y: q.top, w: q.width, h: q.height } : null; };
      const fire = r('tFire'), others = [...document.querySelectorAll('.tb')].filter(b => b.id !== 'tFire').map(b => b.id).map(r).filter(Boolean);
      return { fire, others, ammo: __skyInternals.Et.ammo, gunOn: __skyInternals.U.gunOn, autoFire: __skyInternals.U.autoFire };
    });
    assert.equal(g.gunOn, true); assert.equal(g.autoFire, false); assert.ok(g.fire, 'the fire button is shown after the pickup');
    assert.ok(g.fire.w >= 40 && g.fire.h >= 40, 'fire button is big enough: ' + JSON.stringify(g.fire));
    for (const o of g.others) {
      const hit = g.fire.x < o.x + o.w && o.x < g.fire.x + g.fire.w && g.fire.y < o.y + o.h && o.y < g.fire.y + g.fire.h;
      assert.ok(!hit, `fire button overlaps ${o.id}: ${JSON.stringify([g.fire, o])}`);
    }
    await page.touchscreen.tap(g.fire.x + g.fire.w / 2, g.fire.y + g.fire.h / 2);
    await page.evaluate(() => { for (let i = 0; i < 20; i++) __game.frameOnce(1 / 60); });
    assert.ok((await info(page)).ammo < 8, 'a tap on the fire button fires the handgun');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS phone: knife button → HG → fire button', JSON.stringify(g.fire), 'others', g.others.length);
    await ctx.close();
  }
  // 5. PC with the easy (auto camera) view: the left click still fires by hand.
  {
    const { ctx, page, errors } = await open('paraglider=1&manualFire=1&camera=after');
    assert.equal(await page.evaluate(() => skyFollowCamera.mode), 'after');
    assert.equal(await land(page), 'off');
    const hg = (await info(page)).items.find(i => i.weapon === 'HG');
    await page.evaluate(([x, y, z]) => { const c = __skyInternals.c; c.pos.set(x, y + .02, z); c.vel.set(0, 0, 0); for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60); }, hg.position);
    await page.evaluate(() => { for (let i = 0; i < 90; i++) __game.frameOnce(1 / 60); });
    assert.equal((await info(page)).ammo, 8, 'no automatic shot in the easy view');
    await page.mouse.move(240, 135); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up();
    await page.evaluate(() => { for (let i = 0; i < 20; i++) __game.frameOnce(1 / 60); });
    assert.ok((await info(page)).ammo < 8, 'a click fires the handgun in the easy view too');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('PASS easy view: click fires, nothing fires by itself');
    await ctx.close();
  }
  await browser.close(); server.kill();
})().catch(e => { console.error(e); process.exit(1); });
