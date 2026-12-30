// Dodge key poses (human-dodge.js, docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md STEP 2) in the real page:
//   ?dodgePoses=1            → 256 + 15 layers (12/06 STEP 3: 3〜5 poses per move), the poses exist, the runner draws, no errors
//   ?dodgePoses=1&layerCap=256 (a device that cannot take more) → stays at 256, no errors
//   default → on (12/08 provisional, until the iPhone measurement), 289; ?dodgePoses=0 → off, 256
// Also writes a close-up sheet of the nine poses for the eye (browser-evidence/dodge-poses/sheet.png). Not a phone.
const assert = require('node:assert/strict'), fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18871), base = `http://127.0.0.1:${port}/`, out = 'browser-evidence/dodge-poses';
(async () => {
  let browser, server;
  try {
    fs.mkdirSync(out, { recursive: true });
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const results = {};
    for (const [name, query] of [['on', '?dodgePoses=1'], ['capped', '?dodgePoses=1&layerCap=256'], ['default', ''], ['off', '?dodgePoses=0'], ['gapOff', '?gapTrick=0&line=0'], ['gapLine', '?gapTrick=0']]) {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
      // No __hold: the opening flight must finish so the runner is on screen.
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = [];
      p.on('pageerror', e => errors.push(e.message));
      p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
      p.setDefaultTimeout(240000);
      await p.goto(base + 'index.html' + query);
      await p.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true' && document.body.dataset.skyHumanDodgePoses && window.skyStartReadiness?.ready);
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && __game.debug.scene.getObjectByName('Unity challenge human')?.visible);
      await p.waitForTimeout(1500);
      results[name] = await p.evaluate(() => {
        const g = __game, human = g.debug.scene.getObjectByName('Unity challenge human'), gl = g.debug.renderer.getContext();
        let morphs = 0, names = [];
        human.traverse(o => { if (o.isMesh && o.morphTargetInfluences && o.morphTargetInfluences.length > morphs) { morphs = o.morphTargetInfluences.length; names = Object.keys(o.morphTargetDictionary); } });
        return { flag: document.body.dataset.skyHumanDodgePoses, morphs, poses: names.filter(n => n.startsWith('dodge')), glError: gl.getError(),
          gpu: window.skyGpuCaps?.read?.() };
      });
      if (name === 'on') {
        // Close-up of each pose: stop the game updates, set one pose's weight to 1 on every morphed mesh, turn the body as the move would.
        const turn = { dodgeHandstand: [Math.PI, 0], dodgeDive: [1.25, 0], dodgeSplit: [Math.PI * .85, 0], dodgeLayout: [-.5, 0], dodgeKick: [0, 0], dodgeWallStep: [0, 0] };
        for (const pose of results.on.poses) {
          const data = await p.evaluate(({ pose, rot }) => {
            const g = __game, human = g.debug.scene.getObjectByName('Unity challenge human'), cam = g.debug.camera.clone(), c = g.P;
            human.visible = true;
            human.traverse(o => { if (o.isMesh && o.morphTargetInfluences) { o.morphTargetInfluences.fill(0); const i = o.morphTargetDictionary[pose]; if (i !== undefined) o.morphTargetInfluences[i] = 1; } });
            const base = human.position.clone();
            // Up in the open air (nothing in the way), seen from the side: the body faces -Z, the camera is on +X.
            human.rotation.set(rot[0], 0, rot[1], 'YXZ');
            human.position.y = base.y + 40 + (rot[0] ? .9 : 0);
            human.updateMatrixWorld(true);
            cam.position.set(base.x + 3.4, base.y + 41, base.z); cam.lookAt(base.x, base.y + 40.9, base.z); cam.updateMatrixWorld(true);
            g.debug.renderer.render(g.debug.scene, cam);
            const url = g.debug.renderer.domElement.toDataURL('image/png');
            human.position.copy(base);
            return url;
          }, { pose, rot: turn[pose] || [0, 0] });
          fs.writeFileSync(`${out}/${pose}.png`, Buffer.from(data.split(',')[1], 'base64'));
        }
      }
      results[name].errors = errors;
      await ctx.close();
    }
    console.log(JSON.stringify(results, (k, v) => k === 'gpu' ? undefined : v));
    assert.equal(results.on.flag, 'on'); assert.equal(results.on.morphs, 256 + 110);   // かわし 15＋跳び箱 1＋跳び移りの決め技 6＋素手の一撃 3（12/25 から既定）＋滑って飛ぶ通し 5＋つながる道 3（12/27 から既定）＋滑っている間の動き 8（12/28）＋南回り・東回り 69（12/30 から既定）
    assert.deepEqual(results.on.poses, ['dodgeWallStep', 'dodgeStomp', 'dodgeLayout', 'dodgeReach', 'dodgeHandstand', 'dodgeKick', 'dodgeSplit', 'dodgeDive', 'dodgeLand3',
      'dodgeWallPlant', 'dodgeKickOff', 'dodgeCrouch', 'dodgePike', 'dodgeChamber', 'dodgeRise']);
    assert.equal(results.capped.flag, 'off:layers'); assert.equal(results.capped.morphs, 256);
    assert.equal(results.default.flag, 'on'); assert.equal(results.default.morphs, 256 + 110);
    assert.equal(results.off.flag, 'off:off'); assert.equal(results.off.morphs, 256);
    assert.equal(results.gapOff.flag, 'on'); assert.equal(results.gapOff.morphs, 256 + 19);   // 跳び移りの決め技 6 と、つながる道の 8・滑りの動き 8 を除いた数（?gapTrick=0&line=0）
    assert.equal(results.gapLine.morphs, 256 + 110);   // 決め技が切でも、つながる道は同じ着地の姿勢を使う（12/27：無くて、始められなかった）
    for (const k of ['on', 'capped', 'default', 'off', 'gapOff', 'gapLine']) { assert.equal(results[k].glError, 0, k); assert.deepEqual(results[k].errors, [], k); }
    console.log('PASS dodge poses: 366 layers when allowed (the default), 275 with ?gapTrick=0&line=0, 256 when capped or ?dodgePoses=0, no errors');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
