// 救済の2段（free-hook.js、docs/RESCUE_2STEP_2026-12-06.md）：頭上がふさがって行き先が無いとき、先に横へ出てから（段1）上へ引く（段2）。
// 旧市街の「頭上がふさがっている床」3か所で、追手なし・実ゲームの物理で確かめる。
//   既定        ：段1→段2で押す前より 1.5 m 以上高い床に立つ／救済は1回分だけ減る／押している間の連打は無視／噛まれ・モード変更で段2は出ない
//   ?rescue2=0  ：前の動き（行き先なしで何も起きない・救済は減らない）
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), { chromium } = require('playwright');
const { revealHomeControl } = require('./home-controls.cjs');
const SPOTS = [[-53, 0, 12], [9, 0, -16], [12, 0, 0]];   // NAV の生の座標（旧市街）。どれも通常の行き先が無く、頭上が天井でふさがっている。
(async () => {
  const server = spawn('python3', ['-m', 'http.server', '8803', '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch('http://127.0.0.1:8803/').then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async query => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(300000);
    await page.goto('http://127.0.0.1:8803/index.html?challengeDebug=1' + query);
    await page.waitForFunction(() => window.__game && window.skySwing && window.skyRescue);
    const level = page.locator('[data-difficulty=normal]').first(); await revealHomeControl(page, level); await level.click(); await page.locator('#bStart').click();
    const rows = await page.evaluate(async spots => {
      const g = __game, s = __skyInternals, c = g.P, R = window.skyRescue, dt = 1 / 60, out = [];
      const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
      const place = ([x, y, z]) => {
        g.GAME.over = false; g.GAME.t = 0; g.GAME.safeT = 0; c.life = 5; g.setMode('play'); clear(); g.GAME.spawnT = g.GAME.surgeT = 1e9;
        c.state = 'normal'; c.hook = null; c.ledge = null; c.vel.set(0, 0, 0); window.skySwing.reset();
        g.placeAt({ x, y: y + .02, z, yaw: 0 }); for (let i = 0; i < 10; i++) { c.invuln = 1e9; g.advance(dt); }
        R.reset(); R.step();
      };
      const frames = (n, stop) => { for (let i = 0; i < n; i++) { c.invuln = 1e9; g.advance(dt); R.step(); if (stop && stop()) return i; } return n; };
      for (const spot of spots) {
        place(spot); const y0 = c.pos.y, row = { spot, y0, plain: !!(R.chooseTarget() || R.chooseTarget({ ...R.CFG, minZombieGap: 3, pathGap: 2, interior: false })), blocked: R.headBlocked(), twoStep: R.twoStep };
        // 1) 押す：前の動き（?rescue2=0）なら false。既定なら段1が始まり、救済は1回分だけ減る。
        const c0 = R.charges, ok = R.activate(); row.ok = ok; row.chargesAfterPress = R.charges; row.pendingAfterPress = R.pending; row.stage1 = R.twoStats.stage1;
        if (ok) {
          g.advance(dt); R.step(); row.secondPress = R.activate(); row.chargesAfterSecond = R.charges;   // 押している間の連打は無視（pending も busy に数える）
          // 段1 → 段2 の引きが全部終わって立つまで待つ（最大 20 秒）。
          frames(60 * 20, () => !R.pending && R.twoStats.last !== 'stage1' && c.state === 'normal' && c.onGround); frames(30);
          row.stage2 = R.twoStats.stage2; row.last = R.twoStats.last; row.endY = +c.pos.y.toFixed(2); row.chargesEnd = R.charges; row.pendingEnd = R.pending; row.c0 = c0;
        }
        out.push(row);
      }
      // 2) 噛まれた：段1の最中に命が減ったら、段2は出さずに片づける。
      place(spots[1]); R.activate(); frames(5); c.life -= 1; frames(60 * 6, () => !R.pending && c.state === 'normal');
      const bitten = { pending: R.pending, stage2: R.twoStats.stage2, last: R.twoStats.last };
      // 3) モード変更（ポーズ）：段1の最中にポーズしたら、段2は出さずに片づける。
      place(spots[1]); const before = R.twoStats.stage2; R.activate(); frames(5); g.setMode('pause'); R.step(); const paused = { pending: R.pending, last: R.twoStats.last }; g.setMode('play'); frames(60 * 6);
      const pause = { ...paused, stage2Added: R.twoStats.stage2 - before };
      return { rows: out, bitten, pause };
    }, SPOTS);
    await context.close(); return { ...rows, errors };
  };
  try {
    const on = await run(''), off = await run('&rescue2=0');
    for (const r of on.rows) {
      const tag = JSON.stringify(r.spot);
      assert.ok(r.twoStep && !r.plain && r.blocked, `${tag}: 通常の行き先が無く頭上がふさがっている床であること ${JSON.stringify(r)}`);
      assert.ok(r.ok && r.stage1 >= 1, `${tag}: 段1が始まる ${JSON.stringify(r)}`);
      assert.equal(r.chargesAfterPress, r.c0 - 1, `${tag}: 押した直後に救済が1回分だけ減る`);
      assert.equal(r.secondPress, false, `${tag}: 段1の間の連打は無視する`);
      assert.equal(r.chargesAfterSecond, r.c0 - 1, `${tag}: 連打で追加の救済を使わない`);
      assert.ok(r.stage2 >= 1 && r.last === 'stage2', `${tag}: 段2が出る ${JSON.stringify(r)}`);
      assert.equal(r.chargesEnd, r.c0 - 1, `${tag}: 段2で追加の救済を使わない`);
      assert.equal(r.pendingEnd, false, `${tag}: 終わったら段2の待ちが残らない`);
      assert.ok(r.endY >= r.y0 + 1.5, `${tag}: 押す前より 1.5 m 以上高い床に立つ（${r.y0} → ${r.endY}）`);
    }
    assert.equal(on.bitten.pending, false, '噛まれたら段2の待ちを片づける'); assert.notEqual(on.bitten.last, 'stage2', '噛まれたら段2は出ない');
    assert.equal(on.pause.pending, false, 'ポーズしたら段2の待ちを片づける'); assert.equal(on.pause.stage2Added, 0, 'ポーズしたら段2は出ない');
    for (const r of off.rows) {
      const tag = JSON.stringify(r.spot);
      assert.equal(r.twoStep, false, `${tag}: ?rescue2=0 で2段は無効`);
      assert.equal(r.ok, false, `${tag}: ?rescue2=0 では前と同じく行き先なしで何も起きない`);
      assert.equal(r.chargesAfterPress, 2, `${tag}: ?rescue2=0 では救済が減らない`);
    }
    for (const r of [on, off]) assert.deepEqual(r.errors, [], 'ページのエラーが無い');
    console.log('PASS rescue 2-step:', JSON.stringify(on.rows.map(r => [r.spot, r.y0, r.endY])), 'bitten/pause/off ok');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
