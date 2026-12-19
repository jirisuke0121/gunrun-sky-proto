// 12/19：スマホのフックのタップ（docs/PERF_CONTROLS_2026-12-19.md）。印が出ている間は、印から外れた所のタップでもその支点へ掛かる。
//   (1) 印が出ている：印から遠い所のタップ → 掛かる（記録に any:1）。?hookTapAny=0 では外れ（前のまま）
//   (2) 印が出ていない：どこをタップしても外れ（前のまま）
//   (3) 左のスティックの指のタップは数えない／ぶら下がり中は今までどおり断る
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.HOOK_TAP_PORT || '8898', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const [url, any] of [['index.html', true], ['temple.html', true], ['index.html?hookTapAny=0', false]]) {
      const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      await page.goto(base + url);
      await page.waitForFunction(() => window.__game && window.__skyInternals && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      const out = await page.evaluate(() => {
        const g = __game, I = __skyInternals, P = g.P, assist = I.hookAssist(), probe = window.skyTelemetryProbe;
        window.__hold = true; g.startGame(); for (let i = 0; i < 30; i++) { P.invuln = 1e9; g.advance(1 / 60); }
        for (const z of g.zombies) { z.dead = true; z.deadT = 9; }
        const W = innerWidth, H = innerHeight, tapOf = g.hookTap;
        const last = () => probe.snapshot().hooks.at(-1);
        // 印の出る立ち位置を探す：支点から 8〜16 m の経路の点に立ち、支点の方を向く
        const stand = wantMark => { for (const a of g.HOOKS) for (const n of g.NAV.nodes) {
          const d = Math.hypot(a[0] - n.x, a[1] - n.y - 1.6, a[2] - n.z); if (d < 8 || d > 16 || a[1] < n.y + 2) continue;
          P.pos.set(n.x, n.y + .02, n.z); P.vel.set(0, 0, 0); P.state = 'normal'; P.hookCD = 0; P.hookPressed = false;
          P.yaw = Math.atan2(-(a[0] - n.x), -(a[2] - n.z)) + (wantMark ? 0 : Math.PI); P.pitch = wantMark ? .25 : 0;
          g.frameOnce ? g.frameOnce(0) : g.advance(0);
          const t = assist.target(); if (!!t === wantMark) return { anchor: t, node: n.id }; }
          return null; };
        const res = {};
        const m = stand(true); if (!m) return { noSpot: true };
        const mark = assist.inspect(m.anchor), R = assist.tapRadius();
        // 印から一番遠い画面の隅（ボタンの無いキャンバスの上）。どの掛けられる支点からも半径より遠い所だけ使う
        const corners = [[W * .5, H * .12], [W * .3, H * .15], [W * .7, H * .15], [W * .5, H * .5]].filter(([x, y]) => Math.hypot(x - mark.x, y - mark.y) > R + 45 && !assist.pick(x, y));
        res.corner = corners.length;
        if (corners.length) { const [x, y] = corners[0]; res.farTap = tapOf(x, y); res.farLog = last(); res.pressed = P.hookPressed; P.hookPressed = false; P.hookPick = null;
          res.stickTap = tapOf(x, y, undefined, true); res.stickLog = last().result; P.hookPressed = false;
          P.state = 'ledge'; res.ledgeTap = tapOf(x, y); res.ledgeLog = last().result; P.state = 'normal';
          // 掛かるところまで進める
          tapOf(x, y); for (let i = 0; i < 4; i++) g.advance(1 / 60); res.state = P.state; res.launched = last(); }
        P.state = 'normal'; P.hookCD = 0; P.hookPressed = false;
        const none = stand(false); res.noMark = !!none; if (none) { res.noMarkTap = tapOf(W * .5, H * .3); res.noMarkLog = last().result; }
        return res;
      });
      console.log(url, JSON.stringify(out));
      assert.ok(!out.noSpot && out.corner > 0 && out.noMark, url + ': 試す立ち位置が見つからない');
      assert.equal(out.stickTap, false, url + ': スティックの指のタップで掛かった');
      assert.equal(out.ledgeLog, 'blocked_state', url + ': ぶら下がり中のタップを断っていない');
      assert.equal(out.noMarkTap, false, url + ': 印が出ていないのに掛かった');
      if (any) { assert.equal(out.farTap, true, url + ': 印から外れたタップで掛からない'); assert.equal(out.farLog.any, 1); assert.equal(out.state, 'hook', url + ': フックが始まっていない'); assert.equal(out.launched.result, 'started'); }
      else { assert.equal(out.farTap, false, url + ': ?hookTapAny=0 なのに掛かった'); assert.notEqual(out.state, 'hook'); }
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('hook-tap-any browser checks passed');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
