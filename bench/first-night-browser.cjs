// 最初の 1 回だけの始まり方（first-night.js、初めての人の入り方で開く（12/29。?firstNight=1 で開くとキーの受け口の順番が変わり、PC の缶で詰まるのを見逃した）、docs/FIRST_NIGHT_2026-12-28.md）。node bench/first-night-browser.cjs
//   ① 好きに走る → 後ろから追手 → 光った所で止まる → 押すと技 → 2 体めは止めずにゆっくり → 押すと技 → その場から本番（時計・点・ライフは始めから・追手の数はイージーと同じ）
//   ② 止まった画面は、長く待っても同じ・追手の体が動かない  ③ 2 体めを一度も押さない人：ライフは減らず、理由を言い、3 回で本番へ → 本番の最初の合図でもう一度だけ止まる
//   ④ ジャンプを連打する人も、ライフを減らさず本番まで行く  ⑤ 動かない人：3 秒で操作の絵、20 秒で先へ・途中でホームへ戻れる・もう一度はいつもの開幕
//   （2 体めの後の 1 周は bench/first-lap-browser.cjs。ここでは「本番へ」＝Enter で抜ける）
//   ⑥ 本番の 1 回め：時計・ライフ・ジャンプだけで始まり、道具は要る場面で 1 つずつ出て残る・道は光らない  ⑦ ?firstNight=0 は前のまま（12/29 から既定で出る。出る人・記録・言語は bench/first-night-default-browser.cjs）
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
      // 屋上をまわる道（本番では、逃げ道の探しの答え）へ向けて走り、until() が真になるまで進める。each は 1 コマごと。合図の色は描画のコマで決まるので、時々ブラウザに渡す
      const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0;
      window.walk = async (sec, until, each) => { let route = null; for (let i = 0; i < sec * 60; i++) { if (until()) { __game.keys.KeyW = false; return i / 60; } if (skyFirstNight.stage === 'lap') dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true })); const c = __game.P; let q = null;
        if (skyFirstNight.live) { if (i % 40 === 0 || !route) route = skyEasyHelp.findRoute()?.line || route; q = route?.out.find(o => Math.hypot(o.x - c.pos.x, o.z - c.pos.z) > 2.6); }
        else { if (Math.hypot(W[at][0] - c.pos.x, W[at][1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; q = { x: W[at][0], z: W[at][1] }; }
        if (q && !skyFirstNight.frozen) { const w = Math.atan2(-(q.x - c.pos.x), -(q.z - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); c.yaw += Math.max(-.08, Math.min(.08, d * .15)); } __game.keys.KeyW = true;
        if (skyFirstNight.stage === 'run' && skyFirstNight.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !window.railed) { window.railed = true; space(); }
        each?.(i); run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } __game.keys.KeyW = false; return -1; };
      window.seen = id => { const e = document.getElementById(id); return !!e && e.checkVisibility(); }; window.words = () => { const e = document.getElementById('firstNightSay'); return e && !e.hidden ? e.textContent : ''; };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const land = p => p.evaluate(() => { run(16, () => !['off', 'air'].includes(skyFirstNight.stage) ? false : undefined); return skyFirstNight.stage; });
  const live = p => p.evaluate(() => ({ stage: skyFirstNight.stage, t: __game.GAME.t, life: __game.P.life, max: skyChallenge.maxLives(3), n: __game.zombies.length, want: skyChallenge.initial(5), id: skyChallenge.id, startAt: __skyInternals.z.startAt }));
  const isLive = o => { assert.equal(o.stage, 'off'); assert.ok(o.t < .1, '時計は 0 から ' + o.t); assert.equal(o.life, o.max, 'ライフは満タン'); assert.equal(o.n, o.want, '追手の数は、ふつうのイージーと同じ'); /* 置く所が見つからない 1 体は、開始の中で選び直す（12/29、tools/corner-slip-patch.py。前は 1 割の回で 1 体少なかった） */ assert.equal(o.id, 'easy'); assert.equal(o.startAt, null); };
  try {
    {
      const p = await open('&stopGuide=0' /* この人は本番で押さないので、初めての技で止まる画面に入ると、そのまま 30 秒止まっていた（2027-01-02、ときどき落ちていた原因） */); assert.equal(await land(p), 'run');
      const at = await p.evaluate(() => [__game.P.pos.x, __game.P.pos.z, __game.zombies.length, __game.GAME.t]); assert.ok(Math.hypot(at[0] + 12.6, at[1] + 13.1) < 1.5, '決まった屋上に降りる'); assert.equal(at[2], 0, '追手はいない'); assert.ok(at[3] < .1, '時計は動かない');
      await p.evaluate(() => run(4)); assert.equal(await p.evaluate(() => seen('firstNightDemo')), true, '3 秒動かなければ、キーの絵'); await p.evaluate(() => walk(1, () => false)); assert.equal(await p.evaluate(() => seen('firstNightDemo')), false, '動いたら消える');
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
      const HUD = ['unityTime', 'hLife', 'tFlash', 'tRescue', 'skyMinimap', 'unityTotal', 'unityDifficulty', 'autoDodgeGauge']; const hud = () => p.evaluate(ids => ids.map(seen).map(Number).join(''), HUD);
      await p.evaluate(() => run(.2)); assert.equal(await hud(), '11000000', '時計とライフだけ'); assert.equal(await p.evaluate(() => skyFirstNight.reteach), false);
      const shown = await p.evaluate(async () => { const out = []; let lit = 0, was = ''; __game.P.life = 8;
        await walk(30, () => skyFirstNight.open.includes('flash') || __game.GAME.over, () => { __game.P.life = 8; lit += skyEasyHelp.showing ? 1 : 0; const w = words(); if (w !== was) out.push([+__game.GAME.t.toFixed(1), was = w]); const c = __game.P;
          if (__game.GAME.t > 12) { let k = 0; for (const z of __game.zombies) if (!z.dead && k < 2) { z.pos.set(c.pos.x + (k ? 2.6 : -2.6), c.pos.y, c.pos.z + 2); z.stun = 1; k++; } } });
        return { out, lit, open: skyFirstNight.open, flash: seen('tFlash'), rescue: seen('tRescue') }; });
      assert.equal(shown.lit, 0, '道は光らない'); assert.ok(shown.open.includes('flash') && shown.flash, '囲まれたら衝撃玉が出る ' + JSON.stringify(shown)); assert.equal(shown.rescue, shown.open.includes('rescue')); console.log(JSON.stringify(shown));
      const res = await p.evaluate(async () => { await walk(8, () => skyFirstNight.open.includes('rescue') || __game.GAME.over, () => { __game.P.life = 4; }); return [seen('tRescue'), seen('tFlash'), words()]; }); assert.deepEqual(res.slice(0, 2), [true, true], '半分に減ったら緊急退避・出した物は残る'); assert.ok(res[2].includes('緊急退避'), res[2]);
      await p.evaluate(() => { __skyInternals.br(null); run(.2); }); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'off', 'もう一度は、いつもの開幕'); assert.equal(await p.evaluate(() => skyParaglider.phase), 'glide'); await p.evaluate(() => run(.2)); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('sky-first-run')), false, '2 回めは、いつもの画面');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 通し');
    }
    // 早押し：光る前だけ押す人（12/29。正面から来る追手は 2.8 m より遠くで光り、まだゆっくりになっていない＝そこで押すと正しく決まり、「早かった」と言われないまま終わる回があった）
    // 本番の最初の合図までの秒は、走る道しだいで 6〜57 秒（12/28、2 つの版で 27 回。前の上限 40 秒では、ときどき落ちていた）
    for (const kind of ['押さない', '早押し', '連打']) {
      const p = await open(''); await land(p);
      const out = await p.evaluate(async kind => { const mash = kind === '連打'; let low = 9; const took = await walk(60, () => skyFirstNight.stage === 'off', i => { low = Math.min(low, __game.P.life); if (mash ? i % 7 === 0 && skyFirstNight.stage !== 'run' : skyFirstNight.frozen) space(); const f = skyFirstNight; if (kind === '早押し' && f.stage === 'chase' && f.turn === 2 && !f.slowing && !skyParry.cue /* 光った直後の押しは「できた」になる */ && Math.hypot(f.chaser.pos.x - __game.P.pos.x, f.chaser.pos.z - __game.P.pos.z) < 4.8) space(); if (/^早かった/.test(words())) window.told = true; }); return { took, low, parries: skyParry.stats.parries, bites: skyFirstNight.log.filter(x => x.stage === 'bite' && x.turn === 2).length, why: skyFirstNight.log.filter(x => x.stage === 'bite' && x.turn === 2).map(x => x.why).join(), reteach: skyFirstNight.reteach }; }, kind);
      assert.ok(out.took > 0, '本番まで行く'); assert.equal(out.low, 8, 'ライフは減らない'); isLive(await live(p)); if (kind === '押さない') { assert.deepEqual([out.parries, out.bites, out.why, out.reteach], [1, 3, 'none,none,none', true], '3 回で本番へ');
        const re = await p.evaluate(async () => { const took = await walk(90, () => skyFirstNight.frozen || __game.GAME.over, () => { __game.P.life = 8; }), t = __game.GAME.t; run(5); const held = __game.GAME.t - t; space(); await walk(1, () => skyParry.stats.parries > 1); const parries = skyParry.stats.parries; const again = await walk(20, () => skyFirstNight.frozen, () => { __game.P.life = 8; }); return { took, held, parries, again }; });
        assert.ok(re.took >= 0, '本番の最初の合図で止まる'); assert.ok(re.held < 1e-6); assert.equal(re.parries, 2); assert.equal(re.again, -1, '止めるのは 1 回だけ'); console.log(JSON.stringify(re));
      } else if (kind === '早押し') { assert.ok(/early/.test(out.why), out.why); assert.ok(await p.evaluate(() => window.told), '早かった、と言う'); } else assert.equal(out.parries, 2, '連打でも 2 体かわせる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS', kind, JSON.stringify(out));
    }
    {
      const p = await open('', true); await land(p); await p.evaluate(() => run(2)); assert.equal(await p.evaluate(() => seen('firstNightDemo')), false); await p.evaluate(() => run(2)); assert.equal(await p.evaluate(() => seen('firstNightDemo') && document.getElementById('firstNightDemo').parentElement.id), 'stick', '3 秒で、スティックの上に指の絵');
      await p.evaluate(() => run(15)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'run'); await p.evaluate(() => run(3)); assert.equal(await p.evaluate(() => skyFirstNight.stage), 'chase', '動かない人も先へ進む');
      assert.ok(await p.evaluate(async () => { for (let i = 0; i < 60 * 12 && !skyFirstNight.frozen; i++) { run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } return skyFirstNight.frozen; }));
      await p.evaluate(() => __skyInternals.An('menu')); await p.evaluate(() => run(.2)); assert.deepEqual(await p.evaluate(() => [skyFirstNight.stage, skyFirstNight.frozen, seen('firstNightDemo'), !!skyFirstNight.spot]), ['off', false, false, true], 'ホームへ戻れる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 動かない人・ホームへ');
    }
    {
      const p = await open('&firstNight=0'); assert.deepEqual(await p.evaluate(() => [skyFirstNight.on, skyFirstNight.spot, skyFirstNight.stage, !!skyEntry.coach, !!window.skyContextTutorial, document.documentElement.className.includes('sky-first'), skyEasyHelp.glowOn()]), [false, null, 'off', true, false, false, true], '?firstNight=0 は前のまま'); await p.context().close(); console.log('PASS 既定');
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
