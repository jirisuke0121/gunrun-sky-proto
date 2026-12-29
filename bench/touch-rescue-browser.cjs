// ボタンの上で始まったタッチがキャンバスへ届いても、そのボタンの入力として扱う（touch-rescue.js）。
// 実機の記録では、ジャンプボタンの中心へのタップがキャンバスのタップ（フックの空振り）として届き、ジャンプが出ない例があった。
// ここでは、その届き方をキャンバスへ直接イベントを送って再現する。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.TOUCH_RESCUE_PORT || '8879', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const url of ['index.html', 'index.html?nearTap=0']) {
      const near = !url.includes('nearTap=0');
      const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
      await context.addInitScript(() => { window.__hold = true; });
      await context.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => window.__game && window.skyTouchRescue && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      const out = await page.evaluate(() => {
        const g = __game, c = g.P, canvas = document.getElementById('c'), probe = window.skyTelemetryProbe;
        g.S.sendLog = false; g.startGame(); c.invuln = Infinity;
        for (const enemy of g.zombies) { enemy.dead = true; enemy.remove = true; }
        g.GAME.spawnT = Infinity;
        for (let i = 0; i < 30; i++) g.advance(1 / 60);
        const jump = document.getElementById('tJump'), r = jump.getBoundingClientRect();
        const centre = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
        let id = 100;
        const send = (target, type, x, y, pointerId) => target.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', isPrimary: true,
          clientX: x, clientY: y, button: 0, buttons: type === 'pointerdown' ? 1 : 0, bubbles: true, cancelable: true }));
        const tap = (target, x, y) => { const p = id++; send(target, 'pointerdown', x, y, p); const down = jump.classList.contains('down'); send(target, 'pointerup', x, y, p); return down; };
        const counts = () => { const run = probe.inspect(); return { jumps: run.jumps.length, hooks: run.hooks.length, rescued: window.skyTouchRescue.stats.rescued }; };
        const result = { visible: jump.getClientRects().length > 0 && !document.getElementById('touch').hidden, rect: [r.left, r.top, r.width, r.height].map(Math.round) };
        const start = counts();
        // 1. The reported case: the touch starts on the jump button's centre but the canvas receives it.
        result.downShown = tap(canvas, centre[0], centre[1]);
        result.afterCanvasCentre = counts(); result.jumpBuffered = c.jumpBuf > 0;
        result.downCleared = !jump.classList.contains('down');
        // 2. Normal delivery to the button itself: exactly one jump, nothing forwarded twice.
        tap(jump, centre[0], centre[1]);
        result.afterButton = counts();
        // 3. 円のすぐ外（四角の角。縁から約 15 px）：カメラおまかせの人ではジャンプ。自分で見回す人（右側を指でなぞる）と ?nearTap=0 では、今までどおりキャンバス。
        tap(canvas, r.left + 2, r.top + 2);
        result.afterCorner = counts();
        // 3b. 縁から 40 px 外（真上）はキャンバス
        tap(canvas, centre[0], centre[1] - r.height / 2 - 40);
        result.afterAway = counts();
        // 3c. 自分で見回す人
        skyFollowCamera.setMode('before', false); tap(canvas, r.left + 2, r.top + 2); result.afterLook = counts(); skyFollowCamera.setMode('after', false);
        // 3d. ボタンのすき間にフックの印が出ていて、印そのものを叩いたら、印のもの（ジャンプにしない）
        { const mark = document.getElementById('hookMark'), was = mark.getAttribute('style') || ''; mark.classList.add('on'); mark.classList.remove('cd'); mark.style.left = (r.left + 2) + 'px'; mark.style.top = (r.top + 2) + 'px'; const m = mark.getBoundingClientRect();
          result.markAt = [Math.round((m.left + m.right) / 2 - r.left), Math.round((m.top + m.bottom) / 2 - r.top)]; tap(canvas, r.left + 2, r.top + 2); mark.classList.remove('on'); mark.setAttribute('style', was); }
        result.afterMark = counts();
        // 3e. 射撃ボタンとジャンプのすき間：近い方のボタンの物。どちらも押されないことは無い
        { const fire = document.getElementById('tFire'), hid = fire.hidden; fire.hidden = false; const f = fire.getBoundingClientRect(), x = (f.left + f.right) / 2, y = f.bottom + 3; let got = 0; const on = () => { got++; }; fire.addEventListener('pointerdown', on);
          result.fireShown = f.width > 0; tap(canvas, x, y); fire.removeEventListener('pointerdown', on); fire.hidden = hid; result.fireGot = got; }
        result.afterFire = counts();
        // 3f. 円の外から押した指も、押した印が付き、離す・取り消すで必ず離れる（ジャンプ・射撃）
        { const fire = document.getElementById('tFire'), hid = fire.hidden; fire.hidden = false; const f = fire.getBoundingClientRect(); result.held = [];
          for (const [b, x, y] of [[jump, r.left + 2, r.top + 2], [fire, (f.left + f.right) / 2, f.top - 8]]) for (const end of ['pointerup', 'pointercancel']) { const p = id++; send(canvas, 'pointerdown', x, y, p); const on = b.classList.contains('down'); send(canvas, end, x, y, p); result.held.push([b.id, end, on, b.classList.contains('down')]); }
          fire.hidden = hid; }
        result.afterHeld = counts();
        // 4. A tap far from any button is an ordinary canvas tap (recorded as a hook attempt).
        tap(canvas, 520, 120);
        result.afterFar = counts();
        // 5. A hidden button is never rescued (the slide button is hidden off a slope).
        const slide = document.getElementById('tSlide'); result.slideHidden = slide.hidden || !slide.getClientRects().length;
        const s = slide.getBoundingClientRect(); const before = counts();
        if (result.slideHidden) { slide.hidden = false; const shown = slide.getBoundingClientRect(); slide.hidden = true; tap(canvas, (shown.left + shown.right) / 2, (shown.top + shown.bottom) / 2); }
        result.afterHiddenSlide = counts(); result.beforeHiddenSlide = before;
        result.start = start; result.miss = g.recorder?.miss;
        return result;
      });
      assert.ok(out.visible, url + ': the touch controls are shown ' + JSON.stringify(out.rect));
      assert.equal(out.afterCanvasCentre.jumps - out.start.jumps, 1, url + ': a canvas-delivered press on the jump button jumps');
      assert.equal(out.afterCanvasCentre.hooks - out.start.hooks, 0, url + ': and is not a hook tap');
      assert.equal(out.afterCanvasCentre.rescued - out.start.rescued, 1, url + ': counted once');
      assert.ok(out.jumpBuffered && out.downShown && out.downCleared, url + ': the button shows the press and releases it ' + JSON.stringify(out));
      assert.equal(out.afterButton.jumps - out.afterCanvasCentre.jumps, 1, url + ': a normal press still jumps exactly once');
      assert.equal(out.afterButton.rescued, out.afterCanvasCentre.rescued, url + ': a normal press is not forwarded');
      assert.equal(out.afterCorner.jumps - out.afterButton.jumps, near ? 1 : 0, url + ': 円のすぐ外は、カメラおまかせの人だけジャンプ');
      assert.equal(out.afterCorner.hooks - out.afterButton.hooks, near ? 0 : 1, url + ': そのときフックの空振りにしない');
      assert.equal(out.afterAway.jumps, out.afterCorner.jumps, url + ': 縁から 40 px 外はジャンプにならない');
      assert.equal(out.afterLook.jumps, out.afterAway.jumps, url + ': 自分で見回す人の、円のすぐ外は今までどおり');
      assert.equal(out.afterMark.jumps, out.afterLook.jumps, url + ': 印そのものを叩いたらジャンプにしない ' + JSON.stringify(out.markAt));
      if (near) assert.ok(out.fireShown && out.fireGot === 1, url + ': 射撃ボタンのすぐ外は射撃 ' + JSON.stringify([out.fireShown, out.fireGot]));
      assert.equal(out.afterFire.jumps, out.afterMark.jumps, url + ': 射撃の側のすき間ではジャンプしない');
      for (const [button, end, on, still] of out.held) { assert.equal(on, near, `${url}: ${button} の円のすぐ外から押すと、押した印が付く（${end}）`); assert.equal(still, false, `${url}: ${button} は ${end} で必ず離れる`); }
      assert.equal(out.afterFar.jumps, out.afterHeld.jumps, url + ': a far tap does not jump');
      assert.ok(out.afterFar.hooks > out.afterButton.hooks, url + ': ordinary canvas taps still reach the hook logic');
      assert.equal(out.afterHiddenSlide.rescued, out.beforeHiddenSlide.rescued, url + ': a hidden button is not rescued');
      console.log(`PASS ${url}: canvas-delivered jump press -> jump (+1), no hook tap; normal press +1; ${near ? '縁の外 34 px までジャンプ・射撃のすき間は射撃・印と見回しは今までどおり' : '?nearTap=0 は円の中だけ'}; hidden slide not rescued`);
      await context.close();
    }
    // 6. 本物のタッチ（CDP）で：灰色のスライドの上を通して届く指・SR で覗いている間の横スワイプ
    for (const query of ['', '&nearTap=0']) {
      const near = !query, context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }); await context.addInitScript(() => { window.__hold = true; });
      await context.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' })); const page = await context.newPage(); page.on('pageerror', e => errors.push('real: ' + e.message));
      await page.goto(base + 'index.html?manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0' + query, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForFunction(() => window.__game && window.skySniper && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      const cdp = await context.newCDPSession(page), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints }), tap = (x, y, id = 5) => Promise.all([send('touchStart', [{ x, y, id }]), send('touchEnd', [{ x, y, id }])]);
      const at = await page.evaluate(() => { const g = __game, I = __skyInternals, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.S.sendLog = false; g.startGame(); for (let i = 0; i < 60; i++) g.frameOnce(1 / 60); g.SCR.off = g.PACE.off = g.MARK.off = true; g.GAME.spawnT = g.GAME.surgeT = 1e9;
        for (const e of [...I.Jt]) { I.ue.remove(e.m.root); if (e.pool) I.ue.remove(e.pool); } I.Jt.length = 0; const live = window.__live = [0, 1].map(k => { const e = new I.ri(k * 2, 60, 0); e.spawnT = 0; I.Jt.push(e); return e; });
        // 遠くに 2 体が見える所を探して、SR を持つ
        const N = g.NAV.nodes.filter(n => n.x > -70) /* 西の端に足した板の道（12/29）は選ばない：2 体の向きの差が小さく、端末によって払いで切り替わらない */, sees = (a, b) => { const dx = b.x - a.x, dy = b.y - .05 - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); return !I.raycast(a.x, a.y + 1.55, a.z, dx / l, dy / l, dz / l, l - .5); }; let best = null;
        for (let i = 0; i < N.length && !best; i += 11) { const A = N[i]; if (I.raycast(A.x, A.y + .3, A.z, 0, 1, 0, 4)) continue; const near = []; for (let k = 0; k < N.length && near.length < 14; k += 5) { const d = Math.hypot(A.x - N[k].x, A.z - N[k].z); if (d < 14 || d > 28 || Math.abs(N[k].y - A.y) > 2 || !sees(A, N[k])) continue; near.push(N[k]); }
          for (const p of near) for (const q of near) { const a = Math.atan2(A.x - p.x, A.z - p.z), b = Math.atan2(A.x - q.x, A.z - q.z), s = Math.atan2(Math.sin(a - b), Math.cos(a - b)); if (!best && s > .15 && s < .5) best = { A, p, q, yaw: a }; } }
        const { c, U, Et } = I; window.__scene = scope => { const { A, p, q, yaw } = best; [p, q].forEach((n, i) => { const e = live[i]; Object.assign(e, { dead: false, remove: false, hp: 100, stun: 1e6, spawnT: 0 }); e.pos.set(n.x, n.y + .01, n.z); e.vel.set(0, 0, 0); }); c.pos.set(A.x, A.y + .02, A.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.pitch = 0; c.jumpBuf = 0; c.life = 3; c.invuln = 1e9; c.state = 'normal'; c.onGround = true;
          U.gunOn = scope; if (scope) { I.equipWeapon(13); Object.assign(Et, { mag: 5, ammo: 5, reserve: 0, reloadT: 0, autoReload: 0, fireCD: 0, held: false, trigger: 0 }); } skyFollowCamera.reset?.(); for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); };
        window.__see = n => { for (let i = 0; i < n; i++) g.frameOnce(1 / 60); const run = skyTelemetryProbe.inspect(); return { scope: skySniper.state, target: skySniper.target ? live.indexOf(skySniper.target.enemy || skySniper.target) : null, ammo: Et.ammo, jumps: run.jumps.length, hooks: run.hooks.length, grey: skyTouchRescue.stats.grey }; };
        window.__scene(false); const box = id => { const b = document.getElementById(id), q = b.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, r: q.width / 2, off: b.disabled, shown: !b.hidden && q.width > 0 }; }; return { found: !!best, jump: box('tJump'), slide: box('tSlide'), fire: box('tFire') }; });
      assert.ok(at.found && at.slide.shown && at.slide.off, 'real: 平らな床では、灰色のスライドが出ている ' + JSON.stringify(at)); const J = at.jump, S = at.slide; let a = await page.evaluate(() => __see(2));
      { const l = Math.hypot(S.x - J.x, S.y - J.y), k = (J.r + 24) / l; await tap(J.x + (S.x - J.x) * k, J.y + (S.y - J.y) * k); const b = await page.evaluate(() => __see(2)); assert.equal(b.jumps - a.jumps, near ? 1 : 0, 'real: 灰色のスライドの上でも、ジャンプの縁から 24 px ならジャンプ ' + JSON.stringify([a, b])); assert.equal(b.hooks, a.hooks); await page.evaluate(() => { __see(40); __scene(false); }); a = await page.evaluate(() => __see(2)); }
      await tap(S.x - S.r * .5, S.y); { const b = await page.evaluate(() => __see(2)); assert.ok(b.jumps === a.jumps && b.hooks === a.hooks && b.grey === a.grey + 1, 'real: 灰色のスライドの残りは、今までどおり何も起きない ' + JSON.stringify([a, b])); }
      if (near) { const F = await page.evaluate(() => { __scene(true); const q = document.getElementById('tFire').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, r: q.width / 2 }; });
        for (const [name, x, y] of [['射撃の円の 10 px 外', F.x - F.r - 10, F.y], ['ジャンプの円の 30 px 外', J.x - (J.r + 30) * .8, J.y - (J.r + 30) * .6]]) {
          await page.evaluate(() => __scene(true)); await tap(F.x, F.y); const p = await page.evaluate(() => __see(16)); assert.equal(p.scope, 'on', 'real: 射撃ボタンで覗く ' + JSON.stringify(p)); const dx = p.target === 1 ? -70 : 70;
          await send('touchStart', [{ x, y, id: 6 }]); for (let k = 1; k <= 4; k++) { await send('touchMove', [{ x: x + dx * k / 4, y, id: 6 }]); await page.evaluate(() => __see(1)); } await send('touchEnd', [{ x: x + dx, y, id: 6 }]); const q = await page.evaluate(() => __see(10));
          assert.ok(q.scope === 'on' && q.ammo === p.ammo && q.jumps === p.jumps && q.target !== p.target, `real: 覗いている間、${name}から払うと相手が切り替わる（撃たない・跳ばない） ` + JSON.stringify([p, q])); await page.evaluate(() => { __skyInternals.keys.KeyW = true; __see(40); __skyInternals.keys.KeyW = false; }); } }
      { const n = await page.evaluate(() => { const s = skyTouchRescue.stats, was = s.rescued + s.near + s.grey; skyPerfTrace.reset(); return [was, s.rescued + s.near + s.grey, Object.keys(s.byButton).length]; }); assert.ok(n[0] > 0 && n[1] === 0 && n[2] === 0, 'real: 数は 1 ランごと（新しいランで 0 に戻る） ' + JSON.stringify(n)); }
      console.log(`PASS 本物のタッチ${query}：${near ? '灰色のスライドの上でもジャンプ・残りは何も起きない・覗いている間の払いは相手の切り替え' : '灰色のスライドの上は何も起きない'}`); await context.close();
    }
    assert.deepEqual(errors, [], 'no page errors');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
