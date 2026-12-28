// 最初の 1 回だけの始まり方（first-night.js、?firstNight=1、docs/FIRST_NIGHT_2026-12-28.md）。node bench/first-night-browser.cjs
//   ① 光る道を走る → 後ろから追手 → 光った所で止まる → 押すと技 → 2 体めは止めずにゆっくり → 押すと技 → その場から本番（時計・点・ライフは始めから・追手の数はイージーと同じ）→ 20 秒は道が光る
//   ② 止まった画面は、長く待っても同じ・追手の体が動かない  ③ 2 体めを一度も押さない人：噛まれてもライフは減らず、3 回で本番へ
//   ④ ジャンプを連打する人も、ライフを減らさず本番まで行く  ⑤ 何もしない人も 45 秒で先へ・途中でホームへ戻れる・もう一度はいつもの開幕  ⑥ URL を付けなければ何も変わらない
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
      // 光る道の少し先へ向けて走り、until() が真になるまで進める。each は 1 コマごと。合図の色は描画のコマで決まるので、時々ブラウザに渡す
      window.walk = async (sec, until, each) => { for (let i = 0; i < sec * 60; i++) { if (until()) { __game.keys.KeyW = false; return i / 60; } const c = __game.P, q = !skyFirstNight.frozen && skyEasyHelp.line?.out.find(o => Math.hypot(o.x - c.pos.x, o.z - c.pos.z) > 2.6);
        if (q) { const w = Math.atan2(-(q.x - c.pos.x), -(q.z - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); c.yaw += Math.max(-.08, Math.min(.08, d * .15)); } __game.keys.KeyW = true;
        if (skyFirstNight.stage === 'run' && skyFirstNight.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !window.railed) { window.railed = true; space(); }
        each?.(i); run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } __game.keys.KeyW = false; return -1; };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const land = p => p.evaluate(() => { run(16, () => !['off', 'air'].includes(skyFirstNight.stage) ? false : undefined); return skyFirstNight.stage; });
  const live = p => p.evaluate(() => ({ stage: skyFirstNight.stage, t: __game.GAME.t, life: __game.P.life, max: skyChallenge.maxLives(3), n: __game.zombies.length, want: skyChallenge.initial(5), id: skyChallenge.id, startAt: __skyInternals.z.startAt }));
  const isLive = o => { assert.equal(o.stage, 'off'); assert.ok(o.t < .1, '時計は 0 から ' + o.t); assert.equal(o.life, o.max, 'ライフは満タン'); assert.equal(o.n, o.want, '追手の数は、ふつうのイージーと同じ'); assert.equal(o.id, 'easy'); assert.equal(o.startAt, null); };
  try {
    {
      const p = await open('&firstNight=1'); assert.equal(await land(p), 'run');
      const at = await p.evaluate(() => [__game.P.pos.x, __game.P.pos.z, __game.zombies.length, __game.GAME.t]); assert.ok(Math.hypot(at[0] + 12.6, at[1] + 13.1) < 1.5, '決まった屋上に降りる'); assert.equal(at[2], 0, '追手はいない'); assert.ok(at[3] < .1, '時計は動かない');
      const took = await p.evaluate(() => walk(20, () => skyFirstNight.stage === 'chase')); assert.ok(took > 2 && took < 10, '追手が来るまで 2〜10 秒 ' + took);
      const back = await p.evaluate(() => { const c = __game.P, e = skyFirstNight.chaser, v = Math.hypot(c.vel.x, c.vel.z) || 1; return ((e.pos.x - c.pos.x) * c.vel.x + (e.pos.z - c.pos.z) * c.vel.z) / v; }); assert.ok(back < 0, '後ろから来る ' + back);
      assert.ok(await p.evaluate(() => walk(12, () => skyFirstNight.frozen)) >= 0, '光った所で止まる');
      const hold = await p.evaluate(() => { const y = () => +__game.zombies[0].m.root.position.y.toFixed(3), a = y(), t = __game.time; run(30); return [a, y(), __game.time - t, skyParry.shown, __game.P.life, skyParry.stats.parries]; });
      assert.equal(hold[0], hold[1], '止まっている間、体が動かない'); assert.ok(hold[2] < 1e-6); assert.ok(['orange', 'red'].includes(hold[3]), hold[3]); assert.equal(hold[4], 8); assert.equal(hold[5], 0);
      await p.evaluate(() => { space(); run(.2); }); assert.equal(await p.evaluate(() => skyParry.stats.parries), 1, '押したら、本番のかわしが出る');
      assert.ok(await p.evaluate(() => walk(20, () => skyFirstNight.slowing)) >= 0, '2 体めはゆっくりになる'); assert.equal(await p.evaluate(() => skyFirstNight.frozen), false, '2 体めは止めない');
      const ahead = await p.evaluate(() => { const t = __game.time; run(.2); return __game.time - t; }); assert.ok(ahead > .01 && ahead < .1, 'ゆっくり進んでいる ' + ahead);
      await p.evaluate(() => { space(); run(.4); }); assert.equal(await p.evaluate(() => skyParry.stats.parries), 2, '自分で押して、かわせる');
      await p.evaluate(() => walk(10, () => skyFirstNight.stage === 'off')); isLive(await live(p));
      const lead = await p.evaluate(async () => { let n = 0, lit = 0; await walk(12, () => __game.GAME.t > 10 || __game.GAME.over, () => { if (__game.GAME.t > 1.5) { n++; lit += skyEasyHelp.showing ? 1 : 0; } }); return [n, lit, skyFirstNight.lead]; });
      assert.ok(lead[0] > 300 && lead[1] / lead[0] > .8, '走っていても、逃げる先が光る ' + lead); assert.equal(lead[2], true);
      await p.evaluate(() => { __game.P.life = 8; __skyInternals.z.t = 20.1; run(.1); }); assert.equal(await p.evaluate(() => skyFirstNight.lead), false, '20 秒で終わる');
      await p.evaluate(() => { __skyInternals.br(null); run(.2); }); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'off', 'もう一度は、いつもの開幕'); assert.equal(await p.evaluate(() => skyParaglider.phase), 'glide');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 通し');
    }
    for (const kind of ['押さない', '連打']) {
      const p = await open('&firstNight=1'); await land(p);
      const out = await p.evaluate(async mash => { let low = 9; const took = await walk(60, () => skyFirstNight.stage === 'off', i => { low = Math.min(low, __game.P.life); if (mash ? i % 7 === 0 && skyFirstNight.stage !== 'run' : skyFirstNight.frozen) space(); }); return { took, low, parries: skyParry.stats.parries, bites: skyFirstNight.log.filter(x => x.stage === 'bite').length }; }, kind === '連打');
      assert.ok(out.took > 0, '本番まで行く'); assert.equal(out.low, 8, 'ライフは減らない'); isLive(await live(p)); if (kind === '押さない') assert.deepEqual([out.parries, out.bites], [1, 3], '3 回で本番へ'); else assert.equal(out.parries, 2, '連打でも 2 体かわせる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS', kind, JSON.stringify(out));
    }
    {
      const p = await open('&firstNight=1', true); await land(p); await p.evaluate(() => run(44)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'run'); await p.evaluate(() => run(3)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'chase', '動かない人も先へ進む');
      assert.ok(await p.evaluate(async () => { for (let i = 0; i < 60 * 12 && !skyFirstNight.frozen; i++) { run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } return skyFirstNight.frozen; }));
      await p.evaluate(() => __skyInternals.An('menu')); await p.evaluate(() => run(.2)); assert.deepEqual(await p.evaluate(() => [skyFirstNight.stage, skyFirstNight.frozen, document.documentElement.classList.contains('sky-first-night')]), ['off', false, false], 'ホームへ戻れる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 動かない人・ホームへ');
    }
    {
      const p = await open(''); assert.deepEqual(await p.evaluate(() => [skyFirstNight.on, skyFirstNight.spot, skyFirstNight.stage, !!skyEntry.coach, !!window.skyContextTutorial]), [false, null, 'off', true, false], '付けなければ前のまま'); await p.context().close(); console.log('PASS 既定');
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
