// 自動のかわしの「決めの一瞬のスロー」を実ページで確かめる（dodge-show.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 16 章）。
//   1. 12/08 から既定で有効（仮値）。?dodgeSlow=0 で無効。確認用の入口（?dodgeDemo=1）も有効で始まる。
//   2. 有効のとき：かわしの間に遅い拍が来る・1 回のかわしで延びる実時間は上限以内・着地したあとは 1 に戻り、四隅の暗がりも消える。
//      ゲームの時間で見ると技は同じ：走りより速くならない（6 m/s）・着地点は「なし」と同じ（0.6 m 以内）・噛まれない。
//   3. 欄の切り替え（なし／決めの一瞬／全編）が効く。全編は技の間ずっと 0.4 倍。
//   4. 動きを減らす設定（prefers-reduced-motion）では遅くしない。
//   5. 3 ページのループが window.skyTimeScale を掛けている（返り値 0.25 でゲームの時計が約 1/4 の速さ）。
//   6. 大きいスロー（12/07 夜、20 章）：追手が 2 体以上そばにいる場面では、噛みつきが届く前から 0.25 倍になり、技の間にカメラが回り込んで
//      着地までに戻る。1 体だけの場面は前のまま。「なし」（?dodgeBig=0）は前のまま、「毎回」（?dodgeBig=all）は 1 体でも出る。
//      そのランの最初のかわしは 1 体でも出る。噛みつきが来なかったら、すぐ元の速さへ戻る。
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
      await p.goto(base + url + (url.includes('temple') ? '' : (url.includes('?') ? '&' : '?') + 'roofs=0'));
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
          const r = { kind, steps: 0, slowSteps: 0, minK: 1, added: 0, real: 0, game: 0, clock0: g.time, maxH: 0, flyK: [], veilMax: 0, tailK: 1, hurt: false, chosen: null,
            pre: 0, preMin: 1, preReal: 0, orbitMax: 0, orbitEnd: null, yawMax: 0, yawEnd: null, bigs0: show.stats.bigs, misses0: show.stats.misses, sfx0: { ...show.stats.sfx } };
          // 描いたカメラの向き（水平）が、ゲームの視点の向き（c.yaw）からどれだけ回っているか（rad）。
          const yawOff = () => { const e = g.debug.camera.matrixWorld.elements, a = Math.atan2(e[8], e[10]) - c.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
          let after = -1, was = false;
          for (let i = 0; i < 60 * 8; i++) {
            const k = window.skyTimeScale(dt), gdt = dt * k, x = c.pos.x, z = c.pos.z;
            g.advance(gdt); g.cam(gdt); window.skyHumanView.update(gdt);
            r.steps++; r.real += dt; r.game += gdt;
            const flying = dodge.flying;
            if (dodge.counts.dodges > start && !r.chosen) r.chosen = JSON.parse(document.body.dataset.skyAutoDodge || '{}').kind;
            // 技が始まる前の遅いコマ（大きいスローだけにある）。
            if (dodge.counts.dodges === start && k < 1) { r.pre++; r.preMin = Math.min(r.preMin, k); r.preReal += dt; }
            if (flying) { r.orbitMax = Math.max(r.orbitMax, Math.abs(show.orbit)); r.yawMax = Math.max(r.yawMax, yawOff()); }
            if (was && !flying && r.orbitEnd === null) { r.orbitEnd = Math.abs(show.orbit); r.yawEnd = yawOff(); }
            if (flying) { was = true; r.flyK.push(+k.toFixed(2)); if (gdt > 1e-5) r.maxH = Math.max(r.maxH, Math.hypot(c.pos.x - x, c.pos.z - z) / gdt); }
            if (k < 1) { r.slowSteps++; r.minK = Math.min(r.minK, k); r.added += (1 - k) * dt; }
            r.veilMax = Math.max(r.veilMax, +(document.getElementById('dodgeSlowVeil')?.style.opacity || 0));
            if (c.life < life) r.hurt = true;
            if (was && !flying && c.onGround && after < 0) { after = i; r.land = [c.pos.x, c.pos.z]; r.near = Math.min(...own.filter(o => !o.dead).map(o => Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z))); }
            if (after >= 0 && i - after >= 36) { r.tailK = k; break; }
            if (!was && i > 60 * 5) break;
          }
          r.clock = g.time - r.clock0; r.veilEnd = +(document.getElementById('dodgeSlowVeil')?.style.opacity || 0); r.beat = show.beat ? show.beat.name : null;
          r.bigs = show.stats.bigs - r.bigs0; r.misses = show.stats.misses - r.misses0;
          r.sfx = { warp: show.stats.sfx.warp - r.sfx0.warp, light: show.stats.sfx.light - r.sfx0.light }; delete r.sfx0;
          // 時計の検査は丸める前の値で（3 桁に丸めた 3 つの値の差は、丸めだけで 0.001 ずれることがある。12/08 夜、場面の場所が変わって表に出た）
          r.clockGap = Math.abs(r.clock - r.game); r.realGap = Math.abs(r.real - r.game - r.added);
          for (const key of ['added', 'real', 'game', 'clock', 'maxH', 'minK', 'near', 'preMin', 'preReal', 'orbitMax', 'orbitEnd', 'yawMax', 'yawEnd']) r[key] = +(+r[key]).toFixed(3);
          return r;
        };
      });
    };
    const out = {};

    // 1. 12/08 から既定で有効（技が出ていない間は遅くしない）。?dodgeSlow=0 で無効（12/07 までの既定）。
    {
      const { ctx, p, errors } = await open('index.html');
      const d = await p.evaluate(() => ({ mode: skyDodgeShow.slowMode, k: [0, 1, 2].map(() => skyTimeScale(1 / 60)), veil: !!document.getElementById('dodgeSlowVeil') }));
      assert.equal(d.mode, 'peak', '既定は有効'); assert.deepEqual(d.k, [1, 1, 1], '技が出ていない間は遅くしない'); assert.equal(d.veil, false);
      assert.deepEqual(errors, []); await ctx.close();
      const off = await open('index.html?dodgeSlow=0');
      assert.equal(await off.p.evaluate(() => skyDodgeShow.slowMode), 'off', '?dodgeSlow=0 で無効');
      await off.ctx.close();
      const no = await open('index.html?dodgeDemo=1&dodgeSlow=0');
      assert.equal(await no.p.evaluate(() => skyDodgeShow.slowMode), 'off', '?dodgeSlow=0 は入口でも無効');
      await no.ctx.close();
      out.default = d.mode;
    }

    // 2・3. 確認用の入口：有効で始まる。場面ごとに、なし と 決めの一瞬 を比べる。
    {
      const { ctx, p, errors } = await open('index.html?dodgeDemo=1&shakeMoment=0&parry=0');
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
        assert.ok(run.clockGap < 1e-6, `${kind}: 時計は世界と同じだけ進む（${run.clockGap}）`);
        assert.ok(run.realGap < 1e-6, `${kind}: 実時間＝世界の時間＋延びた分（${run.realGap}）`);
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

    // 6. 大きいスロー。
    {
      const { ctx, p, errors } = await open('index.html?dodgeDemo=1&shakeMoment=0&parry=0');
      await startDemo(p);
      assert.equal(await p.evaluate(() => skyDodgeShow.bigMode), 'auto', '大きいスローは「見せ場だけ」で始まる');
      await p.waitForFunction(() => document.querySelector('#dodgeDemo [data-big="auto"]')?.getAttribute('aria-pressed') === 'true');
      const S = await p.evaluate(() => ({ budget: skyDodgeShow.slow.budget, big: skyDodgeShow.slow.big, orbit: skyDodgeShow.slow.orbit }));
      const scene = (kind, seed, mode) => p.evaluate(([k, s, m]) => { skyDodgeShow.slowMode = 'peak'; skyDodgeShow.bigMode = m; return window.__runScene(k, s); }, [kind, seed, mode]);
      // 群れ（正面に 3 体）：なし → 見せ場だけ。
      const packOff = await scene('pack', 1, 'off');
      assert.ok(packOff?.chosen, '群れ：技が出る');
      assert.equal(packOff.pre, 0, '群れ・なし：技の前は遅くならない（12/06 の形）'); assert.equal(packOff.orbitMax, 0); assert.equal(packOff.bigs, 0);
      assert.ok(packOff.added <= .9 + .02, `群れ・なし：延びる実時間は前と同じ 0.9 s 以内（${packOff.added}）`);
      let pack = null;
      for (let n = 0; n < 4; n++) { pack = await scene('pack', 1, 'auto'); if (pack?.chosen === packOff.chosen) break; }
      assert.equal(pack?.chosen, packOff.chosen, '群れ：大きいスローでも同じ技');
      assert.equal(pack.bigs, 1, '群れ：大きいスローが出る');
      assert.equal(pack.sfx.warp, 1, `群れ：時空が歪む音が 1 回（${JSON.stringify(pack.sfx)}）`); assert.equal(packOff.sfx.warp, 0, '群れ・大スローなし：歪む音は鳴らない'); assert.ok(packOff.sfx.light >= 1, '群れ・大スローなし：軽い音');
      assert.ok(pack.pre >= 12 && pack.preReal >= .25 && pack.preReal <= .7, `群れ：噛みつきが届く前から遅い（${pack.pre} コマ・実時間 ${pack.preReal} s）`);
      assert.ok(Math.abs(pack.preMin - S.big.min) < .02, `群れ：届く前に ${S.big.min} 倍まで下がる（${pack.preMin}）`);
      assert.ok(pack.added >= .5 && pack.added <= S.budget + .02, `群れ：延びる実時間 ${pack.added} s（上限 ${S.budget}）`);
      assert.ok(pack.orbitMax >= S.orbit.angle * .6 && pack.orbitMax <= S.orbit.angle + 1e-6, `群れ：技の間にカメラが回り込む（${pack.orbitMax} rad）`);
      assert.ok(pack.yawMax >= S.orbit.angle * .55, `群れ：描いたカメラが実際に回っている（${pack.yawMax} rad）`);
      assert.equal(pack.orbitEnd, 0, '群れ：着地までに回り込みが戻る'); assert.ok(pack.yawEnd < .06, `群れ：操作が戻るときのカメラの向きは元のまま（ずれ ${pack.yawEnd} rad）`);
      assert.equal(pack.tailK, 1); assert.equal(pack.veilEnd, 0); assert.equal(pack.beat, null); assert.equal(pack.hurt, false, '群れ：噛まれない');
      assert.ok(pack.clockGap < 1e-6 && pack.realGap < 1e-6, `群れ：時計は世界と同じだけ進む（${pack.clockGap}・${pack.realGap}）`);
      assert.ok(pack.maxH <= 6.2, `群れ：走りより速くならない（${pack.maxH} m/s）`);
      // 着地点は比べない：噛みつきが届くまでのコマ数が増えるので、追手の歩み（コマごとの乱数）が回ごとに変わり、3 体めの位置しだいで
      // 踏む頭が 1 つ／2 つに分かれる（「なし」どうしでも分かれる。144 Hz の画面で遊ぶのと同じ揺れ）。技の種類・速さ・離れ方で見る。
      assert.ok(pack.near >= 2.5, `群れ：着地で離れている（${pack.near} m）`);
      pack.drift = +Math.hypot(pack.land[0] - packOff.land[0], pack.land[1] - packOff.land[1]).toFixed(2);
      // 1 体だけ（蹴り）：見せ場ではないので前のまま。「毎回」なら出る。
      let seed = 1, kick = null;
      for (; seed <= 6; seed++) { kick = await scene('kick', seed, 'auto'); if (kick?.chosen === 'kick') break; }
      assert.equal(kick?.chosen, 'kick'); assert.equal(kick.pre, 0, '蹴り（1 体）：技の前は遅くならない'); assert.equal(kick.orbitMax, 0); assert.equal(kick.bigs, 0);
      assert.ok(kick.added > .15 && kick.added <= .9 + .02, `蹴り（1 体）：短いスローのまま（${kick.added} s）`);
      assert.equal(kick.sfx.warp, 0, '蹴り（1 体）：見せ場ではないので歪む音は鳴らない'); assert.ok(kick.sfx.light >= 1, `蹴り（1 体）：軽い音（${JSON.stringify(kick.sfx)}）`);
      // スローの音の切り替え（欄・キー -）：軽い＝見せ場でも前の軽い音／なし＝鳴らさない。
      assert.equal(await p.evaluate(() => skyDodgeShow.sfxMode), 'warp', 'スローの音は「歪み」で始まる');
      await p.waitForFunction(() => document.querySelector('#dodgeDemo [data-sfx="warp"]')?.getAttribute('aria-pressed') === 'true');
      await p.keyboard.press('Minus'); assert.equal(await p.evaluate(() => skyDodgeShow.sfxMode), 'light', 'キー -：歪み → 軽い');
      assert.equal(await p.locator('#dodgeDemo [data-sfx="light"]').getAttribute('aria-pressed'), 'true');
      let packLight = null; for (let n = 0; n < 4; n++) { packLight = await scene('pack', 1, 'auto'); if (packLight?.bigs === 1) break; }
      assert.equal(packLight?.bigs, 1); assert.equal(packLight.sfx.warp, 0, '軽い：見せ場でも歪む音は鳴らない'); assert.ok(packLight.sfx.light >= 1, '軽い：前の軽い音');
      await p.keyboard.press('Minus'); assert.equal(await p.evaluate(() => skyDodgeShow.sfxMode), 'off', 'キー -：軽い → なし');
      let packQuiet = null; for (let n = 0; n < 4; n++) { packQuiet = await scene('pack', 1, 'auto'); if (packQuiet?.bigs === 1) break; }
      assert.deepEqual(packQuiet?.sfx, { warp: 0, light: 0 }, 'なし：スローでも音は鳴らない');
      await p.keyboard.press('Minus'); assert.equal(await p.evaluate(() => skyDodgeShow.sfxMode), 'warp', 'キー -：なし → 歪み');
      const kickAll = await scene('kick', seed, 'all');
      assert.ok(kickAll?.chosen, '蹴り・毎回：技が出る'); assert.equal(kickAll.bigs, 1, '蹴り・毎回：1 体でも大きいスロー'); assert.ok(kickAll.pre >= 12); assert.equal(kickAll.orbitEnd, 0); assert.equal(kickAll.hurt, false);
      // そのランの最初のかわしは 1 体でも出る（入口は場面をやり直すので数えない。ここでは入口の印を外して確かめる）。
      const first = await p.evaluate(([k, s]) => { skyDodgeShow.bigMode = 'auto'; const A = skyAutoDodge, keep = A.counts.dodges; A.demo = false; A.counts.dodges = 0; const a = window.__runScene(k, s), b = window.__runScene(k, s); A.demo = true; A.counts.dodges += keep; return [a, b]; }, ['kick', seed]);
      assert.equal(first[0]?.bigs, 1, 'ランの最初のかわし：1 体でも大きいスロー'); assert.equal(first[1]?.bigs, 0, '2 回めからは、1 体なら短いスロー');
      // 噛みつきが来なかった（届く前に離れた）：すぐ元の速さへ。技は出ない。
      const miss = await p.evaluate(() => {
        skyDodgeShow.bigMode = 'auto';
        const g = __game, c = g.P, dt = 1 / 60, show = skyDodgeShow, A = skyAutoDodge;
        if (!window.skyDodgeDemo.setup('pack', 1)) return null;
        const n0 = A.counts.dodges, m0 = show.stats.misses, life = c.life, own = window.skyDodgeDemo.own;
        let pre = 0, real = 0, tail = null, at = null;
        for (let i = 0; i < 60 * 4; i++) {
          const k = window.skyTimeScale(dt); g.advance(dt * k); g.cam(dt * k); window.skyHumanView.update(dt * k);
          if (k < 1) { pre++; real += dt; }
          // 遅くなり始めたら、追手を遠ざける（人が離れたのと同じ：噛みつきは届かない）。
          if (pre === 4 && at === null) { at = i; for (const z of own) { z.pos.x += 30; z.atkT = 0; } }
          if (at !== null && i - at >= 40) { tail = k; break; }
        }
        return { pre, real: +real.toFixed(3), tail, dodges: A.counts.dodges - n0, misses: show.stats.misses - m0, hurt: c.life < life, beat: show.beat, big: show.big, veil: +(document.getElementById('dodgeSlowVeil')?.style.opacity || 0) };
      });
      assert.ok(miss && miss.pre >= 4, '届く前に遅くなり始める'); assert.equal(miss.dodges, 0, '離れたら技は出ない'); assert.equal(miss.misses, 1);
      assert.ok(miss.real <= .45, `噛みつきが来なければ、すぐ戻る（遅いのは実時間 ${miss?.real} s）`); assert.equal(miss.tail, 1); assert.equal(miss.beat, null); assert.equal(miss.big, null); assert.equal(miss.veil, 0); assert.equal(miss.hurt, false);
      // キー 8 で切り替え（見せ場だけ → なし → 毎回）。
      await p.keyboard.press('8');
      assert.equal(await p.evaluate(() => skyDodgeShow.bigMode), 'off', 'キー 8：見せ場だけ → なし');
      assert.equal(await p.locator('#dodgeDemo [data-big="off"]').getAttribute('aria-pressed'), 'true');
      await p.keyboard.press('8');
      assert.equal(await p.evaluate(() => skyDodgeShow.bigMode), 'all', 'キー 8：なし → 毎回');
      out.big = { pack: { chosen: pack.chosen, pre: pack.pre, preReal: pack.preReal, added: pack.added, orbit: pack.orbitMax, yaw: pack.yawMax, yawEnd: pack.yawEnd, drift: pack.drift, near: [packOff.near, pack.near] },
        packOff: { added: packOff.added }, kick: { added: kick.added }, kickAll: { added: kickAll.added, orbit: kickAll.orbitMax }, miss: { pre: miss.pre, real: miss.real } };
      assert.deepEqual(errors, []); await ctx.close();
      for (const [q, want] of [['dodgeBig=0', 'off'], ['dodgeBig=all', 'all']]) {
        const o = await open('index.html?dodgeSlow=1&' + q);
        assert.equal(await o.p.evaluate(() => skyDodgeShow.bigMode), want, `?${q}`);
        await o.ctx.close();
      }
    }

    // 4. 動きを減らす設定では遅くしない。
    {
      const { ctx, p, errors } = await open('index.html?dodgeDemo=1&shakeMoment=0&parry=0', { reducedMotion: 'reduce' });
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
