// 自動のかわしの「決めの一瞬のスロー」を実ページで確かめる（dodge-show.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 16 章）。
//   1. 既定は無効（本番の遊びは変えない）。?dodgeSlow=1 と確認用の入口（?dodgeDemo=1）で有効。
//   2. 有効のとき：かわしの間に遅い拍が来る・1 回のかわしで延びる実時間は上限以内・着地したあとは 1 に戻り、四隅の暗がりも消える。
//      ゲームの時間で見ると技は同じ：走りより速くならない（6 m/s）・着地点は「なし」と同じ（0.6 m 以内）・噛まれない。
//   3. 欄の切り替え（なし／決めの一瞬／全編）が効く。全編は技の間ずっと 0.4 倍。
//   4. 動きを減らす設定（prefers-reduced-motion）では遅くしない。
//   5. 3 ページのループが window.skyTimeScale を掛けている（返り値 0.25 でゲームの時計が約 1/4 の速さ）。
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18937), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async (url, { hold = true, reducedMotion = 'no-preference' } = {}) => {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 }, reducedMotion });
      if (hold) await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      await p.goto(base + url);
      await p.waitForFunction(() => window.skyAutoDodge && window.skyDodgeShow && window.skyTimeScale && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      return { ctx, p, errors };
    };
    const startDemo = async p => {
      await p.waitForFunction(() => window.skyDodgeDemo);
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && document.body.dataset.skyDodgeDemo === 'on');
      await p.evaluate(() => {
        __game.S.sendLog = false;
        // 1 つの場面を、ループと同じ順（時間の速さを掛けてから進める）で最後まで回す。
        window.__runScene = (kind, seed) => {
          const g = __game, c = g.P, dt = 1 / 60, show = window.skyDodgeShow, dodge = window.skyAutoDodge;
          if (!window.skyDodgeDemo.setup(kind, seed)) return null;
          const start = dodge.counts.dodges, life = c.life, own = window.skyDodgeDemo.own;
          const r = { kind, steps: 0, slowSteps: 0, minK: 1, added: 0, real: 0, game: 0, clock0: g.time, maxH: 0, flyK: [], veilMax: 0, tailK: 1, hurt: false, chosen: null };
          let after = -1, was = false;
          for (let i = 0; i < 60 * 8; i++) {
            const k = window.skyTimeScale(dt), gdt = dt * k, x = c.pos.x, z = c.pos.z;
            g.advance(gdt); g.cam(gdt); window.skyHumanView.update(gdt);
            r.steps++; r.real += dt; r.game += gdt;
            const flying = dodge.flying;
            if (dodge.counts.dodges > start && !r.chosen) r.chosen = JSON.parse(document.body.dataset.skyAutoDodge || '{}').kind;
            if (flying) { was = true; r.flyK.push(+k.toFixed(2)); if (gdt > 1e-5) r.maxH = Math.max(r.maxH, Math.hypot(c.pos.x - x, c.pos.z - z) / gdt); }
            if (k < 1) { r.slowSteps++; r.minK = Math.min(r.minK, k); r.added += (1 - k) * dt; }
            r.veilMax = Math.max(r.veilMax, +(document.getElementById('dodgeSlowVeil')?.style.opacity || 0));
            if (c.life < life) r.hurt = true;
            if (was && !flying && c.onGround && after < 0) { after = i; r.land = [c.pos.x, c.pos.z]; r.near = Math.min(...own.filter(o => !o.dead).map(o => Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z))); }
            if (after >= 0 && i - after >= 36) { r.tailK = k; break; }
            if (!was && i > 60 * 5) break;
          }
          r.clock = g.time - r.clock0; r.veilEnd = +(document.getElementById('dodgeSlowVeil')?.style.opacity || 0); r.beat = show.beat ? show.beat.name : null;
          for (const key of ['added', 'real', 'game', 'clock', 'maxH', 'minK', 'near']) r[key] = +(+r[key]).toFixed(3);
          return r;
        };
      });
    };
    const out = {};

    // 1. 既定は無効。?dodgeSlow=1 で有効。
    {
      const { ctx, p, errors } = await open('index.html');
      const d = await p.evaluate(() => ({ mode: skyDodgeShow.slowMode, k: [0, 1, 2].map(() => skyTimeScale(1 / 60)), veil: !!document.getElementById('dodgeSlowVeil') }));
      assert.equal(d.mode, 'off', '既定は無効'); assert.deepEqual(d.k, [1, 1, 1]); assert.equal(d.veil, false);
      assert.deepEqual(errors, []); await ctx.close();
      const on = await open('index.html?dodgeSlow=1');
      assert.equal(await on.p.evaluate(() => skyDodgeShow.slowMode), 'peak', '?dodgeSlow=1 で有効');
      await on.ctx.close();
      const no = await open('index.html?dodgeDemo=1&dodgeSlow=0');
      assert.equal(await no.p.evaluate(() => skyDodgeShow.slowMode), 'off', '?dodgeSlow=0 は入口でも無効');
      await no.ctx.close();
      out.default = d.mode;
    }

    // 2・3. 確認用の入口：有効で始まる。場面ごとに、なし と 決めの一瞬 を比べる。
    {
      const { ctx, p, errors } = await open('index.html?dodgeDemo=1&shakeMoment=0');
      await startDemo(p);
      assert.equal(await p.evaluate(() => skyDodgeShow.slowMode), 'peak', '入口は「決めの一瞬」で始まる');
      await p.waitForFunction(() => document.querySelector('#dodgeDemo [data-slow="peak"]')?.getAttribute('aria-pressed') === 'true');
      const budget = await p.evaluate(() => skyDodgeShow.slow.budget);
      for (const kind of ['kick', 'roll', 'chain']) {
        // 追手の歩みは回ごとに少し違うので、狙った技が出る回を探す（tools/dodge-film.cjs と同じ）。
        const want = kind === 'chain' ? 'over' : kind;
        let seed = 0, offRun = null;
        await p.evaluate(() => skyDodgeShow.slowMode = 'off');
        for (seed = 1; seed <= 6; seed++) { offRun = await p.evaluate(([k, s]) => window.__runScene(k, s), [kind, seed]); if (offRun?.chosen === want) break; }
        assert.equal(offRun?.chosen, want, `${kind}: 技が出る`);
        assert.equal(offRun.slowSteps, 0, `${kind}: なし では遅くならない`); assert.equal(offRun.veilMax, 0);
        await p.evaluate(() => skyDodgeShow.slowMode = 'peak');
        let run = null;
        for (let n = 0; n < 4; n++) { run = await p.evaluate(([k, s]) => window.__runScene(k, s), [kind, seed]); if (run?.chosen === want) break; }
        assert.equal(run?.chosen, want, `${kind}: スローでも同じ技`);
        assert.ok(run.minK <= .25, `${kind}: 遅い拍が来る（最も遅い所 ${run.minK}）`);
        assert.ok(run.added > .15 && run.added <= budget + .02, `${kind}: 延びる実時間 ${run.added} s（上限 ${budget}）`);
        assert.ok(run.veilMax > .5, `${kind}: 四隅の暗がりが出る`);
        assert.equal(run.tailK, 1, `${kind}: 着地のあとは元の速さ`); assert.equal(run.veilEnd, 0, `${kind}: 暗がりが残らない`); assert.equal(run.beat, null);
        assert.ok(Math.abs(run.clock - run.game) < 1e-6, `${kind}: 時計は世界と同じだけ進む`);
        assert.ok(Math.abs(run.real - run.game - run.added) < 1e-6);
        assert.ok(run.maxH <= 6.2, `${kind}: 走りより速くならない（${run.maxH} m/s）`);
        assert.equal(run.hurt, false, `${kind}: 噛まれない`);
        const drift = Math.hypot(run.land[0] - offRun.land[0], run.land[1] - offRun.land[1]);
        assert.ok(drift < .6, `${kind}: 着地点は「なし」と同じ（ずれ ${drift.toFixed(2)} m）`);
        assert.ok(run.near >= 2.5, `${kind}: 着地で離れている（${run.near} m）`);
        out[kind] = { seed, minK: run.minK, added: run.added, drift: +drift.toFixed(2), near: [offRun.near, run.near], maxH: run.maxH, slowSteps: run.slowSteps };
      }
      // 全編（見比べ用）：技の間ずっと 0.4 倍。PC はラン中マウスが画面に固定されるので、キー 0 で切り替える（欄の印も合う）。
      await p.keyboard.press('0');
      assert.equal(await p.evaluate(() => skyDodgeShow.slowMode), 'full', 'キー 0：決めの一瞬 → 全編');
      assert.equal(await p.locator('#dodgeDemo [data-slow="full"]').getAttribute('aria-pressed'), 'true');
      const full = await p.evaluate(() => window.__runScene('roll', 1));
      // 最初の 1 コマは、技が始まる前に決めた速さ（1）で進む。
      assert.ok(full.flyK.length > 20 && full.flyK.slice(1).every(k => k === .4), `全編：技の間ずっと 0.4 倍（${full.flyK.slice(0, 6)}…）`); assert.equal(full.tailK, 1);
      await p.keyboard.press('0');
      assert.equal(await p.evaluate(() => skyDodgeShow.slowMode), 'off', 'キー 0：全編 → なし');
      // キー . と , で場面を送る。
      await p.evaluate(() => window.skyDodgeDemo.setup('over'));
      await p.keyboard.press('.');
      assert.equal(await p.evaluate(() => window.skyDodgeDemo.last), 'kick', 'キー . で次の場面');
      await p.keyboard.press(',');
      assert.equal(await p.evaluate(() => window.skyDodgeDemo.last), 'over', 'キー , で前の場面');
      // マウスで押すとき：一時停止（Esc でマウスが出る）の間に欄を押すと、スローはすぐ切り替わり、場面は再開で始まる。
      await p.evaluate(() => document.exitPointerLock());
      await p.waitForFunction(() => __game.mode === 'pause' && !document.pointerLockElement);
      await p.locator('#dodgeDemo [data-slow="peak"]').click();
      assert.equal(await p.evaluate(() => skyDodgeShow.slowMode), 'peak');
      await p.locator('#dodgeDemo [data-scene="roll"]').click();
      assert.match(await p.locator('#dodgeDemo .dd-status').textContent(), /再開すると始まります/);
      assert.equal(await p.evaluate(() => window.skyDodgeDemo.last), 'over', '一時停止の間は、まだ始めない');
      await p.evaluate(() => __game.setMode('play'));
      await p.waitForFunction(() => window.skyDodgeDemo.last === 'roll');
      out.full = { steps: full.flyK.length, added: full.added };
      assert.deepEqual(errors, []); await ctx.close();
    }

    // 4. 動きを減らす設定では遅くしない。
    {
      const { ctx, p, errors } = await open('index.html?dodgeDemo=1&shakeMoment=0', { reducedMotion: 'reduce' });
      await startDemo(p);
      const run = await p.evaluate(() => window.__runScene('kick', 1));
      assert.ok(run.chosen, '動きを減らす設定でも技は出る'); assert.equal(run.slowSteps, 0, '動きを減らす設定では遅くしない'); assert.equal(run.veilMax, 0);
      out.reduced = { chosen: run.chosen, slowSteps: run.slowSteps };
      assert.deepEqual(errors, []); await ctx.close();
    }

    // 5. 3 ページのループが skyTimeScale を掛けている。
    for (const url of ['index.html', 'temple.html', 'canyon.html?practice=1']) {
      const { ctx, p, errors } = await open(url, { hold: false });
      // 毎コマ：ゲームの時計の進み＝ループが渡した dt × 返した速さ（描画の遅い端末でも同じ。コマ数では測らない）。
      const calls = await p.evaluate(async () => {
        const keep = window.skyTimeScale, calls = [];
        window.skyTimeScale = dt => { calls.push([dt, __game.time]); return .25; };
        await new Promise(done => { const tick = () => calls.length >= 4 ? done() : setTimeout(tick, 50); tick(); });
        window.skyTimeScale = keep;
        return calls.slice(0, 4);
      });
      for (let i = 0; i + 1 < calls.length; i++) {
        const [dt, t0] = calls[i], step = calls[i + 1][1] - t0;
        assert.ok(dt > 0 && dt <= .05 + 1e-9, `${url}: ループが渡す dt（${dt}）`);
        assert.ok(Math.abs(step - dt * .25) < 1e-9, `${url}: 0.25 倍でゲームの時計が 1/4（dt ${dt}、進み ${step}）`);
      }
      out[url] = calls.length;
      assert.deepEqual(errors, []); await ctx.close();
    }
    console.log('dodge slow browser ok', JSON.stringify(out));
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
