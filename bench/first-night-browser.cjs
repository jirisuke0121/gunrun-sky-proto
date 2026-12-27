// 最初の 1 回だけの始まり方（first-night.js、?firstNight=1、docs/FIRST_NIGHT_2026-12-28.md）。node bench/first-night-browser.cjs
//   ① 道を走る → 追手 → 赤で止まる → 押すと技 → その場から本番（時計・点・ライフは始めから・追手の数はイージーと同じ）
//   ② 赤で止まった画面は、長く待っても赤のまま・追手の体が動かない  ③ 来てから赤までの連打は捨てる（噛まれない）
//   ④ 何もしない人も、45 秒で追手の段へ進む  ⑤ 途中でホームへ戻れる・もう一度はいつもの開幕  ⑥ URL を付けなければ何も変わらない
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
(async () => {
  const server = await serve(23171), browser = await launch();
  const open = async (query, touch = false) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 960, height: 540 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    await p.goto(server.url + 'index.html?lang=ja' + query); await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; });
    await p.evaluate(() => {
      __game.debug.renderer.render = () => {}; window.__hold = true;   // 描かずに、決まった刻みで進める。止める倍率（skyTimeScale）も本編のループと同じに掛ける
      window.run = (sec, each) => { for (let i = 0; i < sec * 60; i++) { if (each?.(i) === false) return i / 60; const k = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; __game.frameOnce(k / 60); } return sec; };
      window.space = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })) + dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
      window.toward = (x, z) => { const c = __game.P; c.yaw = Math.atan2(-(x - c.pos.x), -(z - c.pos.z)); };
      window.walk = () => { const W = [[-7.8, -5], [-7.6, 3], [-7.6, 6.5], [-5, 8], [5.4, 8]]; let i = 0; return run(20, () => { const c = __game.P; if (skyFirstNight.stage !== 'run') { __game.keys.KeyW = false; return false; }
        if (i < 4 && Math.hypot(W[i][0] - c.pos.x, W[i][1] - c.pos.z) < 1.3) i++; toward(...W[i]); __game.keys.KeyW = true; }); };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const land = p => p.evaluate(() => { run(16, () => !['off', 'air'].includes(skyFirstNight.stage) ? false : undefined); return skyFirstNight.stage; });
  const red = p => p.evaluate(async () => { for (let i = 0; i < 60 * 12 && !skyFirstNight.frozen; i++) { run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } return skyFirstNight.frozen; });
  try {
    {
      const p = await open('&firstNight=1'); assert.equal(await land(p), 'run');
      const at = await p.evaluate(() => [__game.P.pos.x, __game.P.pos.z, __game.zombies.length, __game.GAME.t]); assert.ok(Math.hypot(at[0] + 12.6, at[1] + 13.1) < 1.5, '決まった屋上に降りる'); assert.equal(at[2], 0, '追手はいない'); assert.ok(at[3] < .1, '時計は動かない');
      const took = await p.evaluate(() => walk()); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'come'); assert.ok(took > 3 && took < 10, '道は 3〜10 秒 ' + took);
      const mash = await p.evaluate(() => { run(.9, i => { if (i % 6 === 0) space(); }); return [__game.P.life, skyParry.stats.parries, __game.stats.jumps]; }); assert.equal(mash[1], 0);
      assert.ok(await red(p), '赤で止まる'); const hold = await p.evaluate(() => { const y = () => +__game.zombies[0].m.root.position.y.toFixed(3), a = y(), t = __game.time; run(30); return [a, y(), __game.time - t, skyParry.shown, __game.P.life]; });
      assert.equal(hold[0], hold[1], '止まっている間、体が動かない'); assert.ok(hold[2] < 1e-6); assert.equal(hold[3], 'red'); assert.equal(hold[4], 8);
      await p.evaluate(() => { space(); run(.2); }); assert.equal(await p.evaluate(() => skyParry.stats.parries), 1, '押したら、本番のかわしが出る');
      await p.evaluate(() => run(8, () => skyFirstNight.stage !== 'off' ? undefined : false));
      const live = await p.evaluate(() => ({ stage: skyFirstNight.stage, t: __game.GAME.t, life: __game.P.life, max: skyChallenge.maxLives(3), n: __game.zombies.length, want: skyChallenge.initial(5), score: skyChallengeScore.snapshot?.()?.total ?? 0, id: skyChallenge.id, startAt: __skyInternals.z.startAt }));
      assert.equal(live.stage, 'off'); assert.ok(live.t < .1); assert.equal(live.life, live.max); assert.equal(live.n, live.want, '追手の数は、ふつうのイージーと同じ'); assert.equal(live.id, 'easy'); assert.equal(live.startAt, null);
      const later = await p.evaluate(() => { run(3); return __game.GAME.t; }); assert.ok(later > 2.5, '本番の時計が進む');
      await p.evaluate(() => { __skyInternals.br(null); run(.2); }); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'off', 'もう一度は、いつもの開幕'); assert.equal(await p.evaluate(() => skyParaglider.phase), 'glide');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 通し');
    }
    {
      const p = await open('&firstNight=1', true); await land(p); await p.evaluate(() => run(44)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'run'); await p.evaluate(() => run(3)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'come', '動かない人も先へ進む'); assert.ok(await red(p));
      await p.evaluate(() => __skyInternals.An('menu')); await p.evaluate(() => run(.2)); assert.deepEqual(await p.evaluate(() => [skyFirstNight.stage, skyFirstNight.frozen, document.documentElement.classList.contains('sky-first-night')]), ['off', false, false], 'ホームへ戻れる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 動かない人・ホームへ');
    }
    {
      const p = await open(''); assert.deepEqual(await p.evaluate(() => [skyFirstNight.on, skyFirstNight.spot, skyFirstNight.stage, !!skyEntry.coach, !!window.skyContextTutorial]), [false, null, 'off', true, false], '付けなければ前のまま'); await p.context().close(); console.log('PASS 既定');
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
