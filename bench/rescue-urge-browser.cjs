// 緊急退避の使いどきの表示とイージーの自動発動（free-hook.js、12/07、docs/RESCUE_URGE_2026-12-07.md）。旧市街と寺で確かめる：
// 追手がいない＝calm（ボタンは押せるまま）／両側 2.5 m に追手＝now（行き先の印が出て、押すと印の足場へ向かう）か none（灰色）／
// イージーで最後のライフ・追手 2 m＝自動で 1 回使う／ノーマルでは自動で使わない／?rescueUrge=0 では data-urge を付けない。
// 12/29 逃げ道なし（docs/TRAP_SPOTS_2026-12-29.md の 3 章）：行き止まりで、開いた側に追手が 1 体＝光る（now か none）／同じ 1 体でも、ほかへ走れる所では光らない／?rescueTrap=0 では前のまま。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { revealHomeControl } = require('./home-controls.cjs');
const PORT = 8817;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async (file, level, query = '') => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
    await page.goto(`http://127.0.0.1:${PORT}/${file}?challengeDebug=1${query}`);
    await page.waitForFunction(() => window.__game && window.skyRescue);
    const button = page.locator(`[data-difficulty=${level}]`).first(); await revealHomeControl(page, button); await button.click(); await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    const result = await page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, R = window.skyRescue, dt = 1 / 60, B = document.getElementById('tRescue'), out = {};
      for (let i = 0; i < 900 && g.zombies.length < 2; i++) { c.invuln = 1e9; g.advance(dt); } // 最初の追手が出るまで進める（15 秒まで）
      g.GAME.spawnT = g.GAME.surgeT = 1e9;
      s.U.gunOn = false; // 自動射撃が検査用の追手を倒さないように
      // 追手 2 体は毎フレーム決めた位置へ戻す（遠くに置いたままだと奈落へ落ちて消える）。
      const zs = g.zombies.slice(0, 2); let hold = [];
      const keep = () => zs.forEach((z, i) => { if (hold[i]) z.pos.set(...hold[i]); z.vel?.set?.(0, 0, 0); z.stun = 1e9; z.spawnT = 0; z.rise = false; z.hp = 99; }); // hp：近くに置いている間に削られて倒れないように
      const park = () => { hold = zs.map((_, i) => [900 + i * 9, 0, 900]); keep(); };
      for (const z of g.zombies.slice(2)) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = Math.min(2, g.zombies.length);
      out.zombies = zs.length;
      const tick = n => { for (let i = 0; i < n; i++) { c.invuln = 1e9; keep(); g.advance(dt); keep(); R.step(); } };
      const stand = n => { c.state = 'normal'; c.hook = null; c.vel.set(0, 0, 0); g.placeAt({ x: n.x, y: n.y + .02, z: n.z, yaw: 0 }); };
      // 危ない場面：追手が 2 体いれば両側 d m（挟まれた）。開始直後で 1 体だけなら、最後のライフにして 3.5 m（自動発動の距離の外）。
      const maxLife = c.life, pin = d => { if (zs.length > 1) hold = [[c.pos.x + d, c.pos.y, c.pos.z], [c.pos.x - d, c.pos.y, c.pos.z]]; else { c.life = 1; hold = [[c.pos.x + 3.5, c.pos.y, c.pos.z]]; } keep(); };
      // 1) 追手なし
      // 時計は止めない（巻き戻すと新しいランとして回数が戻る）。2 分で夜が明けるので、試す床は全体からならして 40 か所まで（約 35 秒ぶん）。
      const all = g.NAV.nodes.filter(n => n.y <= .5), ground = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 40)) === 0).slice(0, 40);
      stand(ground[0]); park(); tick(30);
      out.calm = { urge: R.urge, data: B.dataset.urge || null, disabled: B.getAttribute('aria-disabled'), mark: R.mark.visible };
      // 2) 挟まれた：行き先のある床と、無い床を探す
      let now = null, none = null;
      for (const n of ground) {
        if (now && none) break;
        stand(n); park(); tick(8); pin(2.5); tick(40);
        if (R.urge === 'now' && !now) {
          const p = R.preview.side ? R.preview.next : R.preview;
          now = { data: B.dataset.urge, disabled: B.getAttribute('aria-disabled'), mark: R.mark.visible, markAt: [R.mark.position.x, R.mark.position.y, R.mark.position.z], target: [p.x, p.y, p.z], charges: R.charges };
        } else if (R.urge === 'none' && !none) none = { data: B.dataset.urge, disabled: B.getAttribute('aria-disabled'), mark: R.mark.visible, charges: R.charges };
      }
      c.life = maxLife; out.now = now; out.none = none; out.plans = { ...R.urgeStats }; out.clock = s.z.t;
      // 2b) 逃げ道なし：走れる向き（12 向き）が、ひとかたまりで 1〜4 向きしか無い床（行き止まり）を探し、その真ん中の 2 m に追手を 1 体だけ立たせる。
      {
        const T = R.URGE.trap, open = n => { stand(n); c.onGround = true; const a = []; for (let k = 0; k < 24; k++) if (R.canRun(Math.sin(k * Math.PI / 12), Math.cos(k * Math.PI / 12))) a.push(k); return a; };   // 本編と同じ 15° おき（12/29：30° おきだと、間に抜け道のある所を行き止まりと数えた）
        const spot = [], wide = []; for (const n of all) { const a = open(n); if (a.length >= 22 && wide.length < 1) wide.push([n, a]); if (!a.length || a.length > 8) continue;
          const m = Math.atan2(a.reduce((q, k) => q + Math.sin(k * Math.PI / 12), 0), a.reduce((q, k) => q + Math.cos(k * Math.PI / 12), 0)); if (a.every(k => Math.cos(k * Math.PI / 12 - m) > Math.cos((T.cone - 5) * Math.PI / 180))) spot.push([n, a, m]); if (spot.length >= 6 && wide.length) break; }
        const one = (n, m) => { stand(n); park(); tick(8); hold = zs.map((_, i) => i ? [900, 0, 900] : [c.pos.x + Math.sin(m) * 2, c.pos.y, c.pos.z + Math.cos(m) * 2]); keep(); c.onGround = true; tick(40); const d = R.danger(); return { urge: R.urge, data: B.dataset.urge || null, trapped: d.trapped, pinched: d.pinched, at: [n.x, n.y, n.z].map(v => +v.toFixed(1)) }; };
        c.life = maxLife; out.trap = spot.slice(0, 4).map(([n, , m]) => one(n, m)); out.open = wide.length ? one(wide[0][0], 1) : null; out.spots = spot.length;
      }
      // 3) 最後のライフで追手がすぐそば
      for (const n of ground) {
        stand(n); park(); tick(8); if (!R.chooseTarget()) continue;
        const before = R.charges, life = c.life; c.life = 1; hold[0] = [c.pos.x + 2, c.pos.y, c.pos.z]; tick(40);
        out.last = { before, after: R.charges, auto: R.urgeStats.auto, state: c.state, level: window.skyChallenge.id, tried: (out.last?.tried || 0) + 1 }; c.life = life;
        if (R.charges < before || out.last.tried >= 12) break; // 追手の位置しだいで行き先が無い床もあるので、使えるまで床を替える（12 か所まで）
      }
      return out;
    });
    await context.close();
    return { ...result, errors };
  };
  try {
    for (const file of ['index.html', 'temple.html']) {
      const n = await run(file, 'normal'); console.log(file, 'normal', JSON.stringify(n));
      assert.deepEqual(n.errors, []); assert.ok(n.zombies >= 1, `${file}: 追手がいる`);
      assert.deepEqual(n.calm, { urge: 'calm', data: 'calm', disabled: 'false', mark: false }, `${file}: 追手なしは calm（押せるまま・印なし）`);
      assert.ok(n.now, `${file}: 挟まれて行き先のある床がある`);
      assert.equal(n.now.data, 'now'); assert.equal(n.now.disabled, 'false'); assert.equal(n.now.mark, true);
      assert.ok(Math.hypot(n.now.markAt[0] - n.now.target[0], n.now.markAt[1] - n.now.target[1], n.now.markAt[2] - n.now.target[2]) < .01, `${file}: 印は行き先の足場の上`);
      if (n.none) { assert.equal(n.none.data, 'none'); assert.equal(n.none.disabled, 'true', `${file}: 行き先なしは先に灰色`); assert.equal(n.none.mark, false); }
      assert.ok(n.trap.length >= 1, `${file}: 行き止まりの床が見つかる`);
      for (const q of n.trap) assert.ok(q.trapped && !q.pinched && (q.urge === 'now' || q.urge === 'none') && q.data === q.urge, `${file}: 逃げ道が無ければ、追手 1 体でも光る ${JSON.stringify(q)}`);
      assert.ok(n.open && !n.open.trapped && n.open.urge === 'calm', `${file}: ほかへ走れる所では、追手 1 体では光らない ${JSON.stringify(n.open)}`);
      assert.ok(n.plans.planMaxMs < 60, `${file}: 行き先探しは 1 回 60 ms 未満（${n.plans.planMaxMs.toFixed(1)} ms）`);
      assert.equal(n.last.after, n.last.before, `${file}: ノーマルは自動で使わない`); assert.equal(n.last.auto, 0);
      const e = await run(file, 'easy'); console.log(file, 'easy', JSON.stringify(e.last));
      assert.deepEqual(e.errors, []); assert.equal(e.last.level, 'easy');
      assert.equal(e.last.after, e.last.before - 1, `${file}: イージーは最後のライフで自動で 1 回使う`); assert.equal(e.last.auto, 1);
      const before = await run(file, 'normal', '&rescueTrap=0'); console.log(file, 'trap off', JSON.stringify(before.trap)); assert.ok(before.trap.every(q => !q.trapped && q.urge === 'calm'), `${file}: ?rescueTrap=0 では、行き止まりでも光らない（前）`);
      const off = await run(file, 'easy', '&rescueUrge=0&rescueAuto=0'); console.log(file, 'off', JSON.stringify(off.calm), JSON.stringify(off.last));
      assert.equal(off.calm.data, null, `${file}: ?rescueUrge=0 は前の見た目`); assert.equal(off.last.after, off.last.before, `${file}: ?rescueAuto=0 は自動で使わない`);
    }
    console.log('rescue urge ok');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
