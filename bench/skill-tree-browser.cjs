// node bench/skill-tree-browser.cjs — スキルポイント・課題・スキルツリー（skill-tree.js、docs/SKILL_TREE_2026-12-20.md）
//   （素手で始まるのは開幕の降下があるときだけ＝自動操作のブラウザでは ?paraglider=1 を付ける）
//   1) 初めての端末：スキルも課題も出ない。効果も無い（緊急退避 2 回・ライフ 5・衝撃玉 1 個・素手）
//   2) やられても SP が入る（生き延びた 10 秒ごとに 1・課題 1 つで 3）。リザルトに出る。2 回数えない
//   3) ホームに「スキル」（文字だけ）と右下の「デイリーミッション」の札（3 つと ✓・押すと一覧・全部済んだら 1 行）が出て、解放できるときは 1 回だけ照らす
//   4) スキルの画面で解放 → SP が減り、次のランから効く（緊急退避 3 回）。プレイ中は始まりに課題・達成で 1 行
//   5) ?skills=all：9 個の効果（かわしの待ちは SKILL_PARRY=1 node bench/parry-browser.cjs）
//   6) ?skills=0 は効果なし。入門コースでは効果なし
//   7) 寺：12/20 の毎ランの保存は今日の課題に入れ替わる（旧市街だけの課題は出ない）   7b) 逃げ切った難易度は生存の SP が 0（マップごと）・途中でやめても達成した課題は残る   8) 前から遊んでいる端末は履歴から SP（上限 30）   9) 英語で日本語が残らない
const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), PORT = 8898, base = `http://127.0.0.1:${PORT}/`;
const SAVE = 'gunrun-skill-tree-v1';
const end = (page, t, reason) => page.evaluate(async ([t, reason]) => {
  const g = __game, r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  if (reason === 'time') { g.GAME.t = g.RUN_LEN - .05; for (let i = 0; i < 400 && g.mode !== 'over'; i++) { g.P.life = 9; g.P.invuln = 1e9; g.frameOnce(1 / 60); } }
  else { g.GAME.t = t; g.endGame(reason); for (let i = 0; i < 300 && g.mode !== 'over'; i++) g.frameOnce(1 / 60); }
  return { mode: g.mode, reason: g.GAME.reason };
}, [t, reason]);
const start = async (page, id) => {
  if (id) await page.evaluate(id => document.querySelector(`#homeDifficulty button[data-difficulty="${id}"]`).click(), id);
  await page.evaluate(() => document.getElementById('bStart').click());
  await page.waitForFunction(() => __game.mode === 'play', null, { timeout: 120000 });
};
const home = async page => {
  await page.evaluate(() => { document.getElementById('unityMenu').disabled = false; document.getElementById('unityMenu').click(); });
  await page.waitForFunction(() => __game.mode === 'menu' && !document.getElementById('ovStart').hidden, null, { timeout: 30000 });
};
const state = page => page.evaluate(() => ({ sp: skySkills.sp, runs: skySkills.runs, owned: skySkills.owned, tasks: skySkills.tasks.map(t => t.id), last: skySkills.last,
  button: !document.getElementById('homeSkillButton')?.hidden, card: !document.getElementById('homeTaskButton')?.hidden, left: document.querySelector('#homeTaskButton .tk-head b')?.textContent.trim(),
  marks: [...document.querySelectorAll('#homeTaskButton .tk-row')].map(el => el.dataset.done === 'true'),
  skill: document.getElementById('homeSkillButton')?.textContent, can: document.getElementById('homeSkillButton')?.classList.contains('sk-can'),
  rows: skySkills.tasks.length }));
const run = page => page.evaluate(() => ({ rescue: skyRescue.charges, life: __game.P.life, shock: skyFlashbang.charges, unarmed: skyWeaponDrops.unarmed(), gunOn: __skyInternals.U.gunOn,
  ammo: __skyInternals.Et.ammo, reserve: __skyInternals.Et.reserve, label: document.getElementById('tFlash')?.getAttribute('aria-label') || '',
  hud: !document.getElementById('skillTaskHud').hidden, hudRows: document.querySelectorAll('#skillTaskHud li').length }));
// 開幕の降下を終わらせる（素手で始まるか・ハンドガンを持って始まるかは、着地して武器箱が置かれてから決まる）。
const land = page => page.evaluate(() => { const g = __game, r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  for (let i = 0; i < 60 * 120 && window.skyParaglider?.phase && skyParaglider.phase !== 'off'; i++) { __skyInternals.c.jumpBuf = 1; g.frameOnce(1 / 60); } return window.skyParaglider?.phase; });
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const fresh = async (init, arg) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    if (init) await context.addInitScript(init, arg);
    // 鳴らした音の数（合成の音の 1 つ＝オシレーター 1 つ）
    await context.addInitScript(() => { window.__notes = 0; const A = window.AudioContext; if (A) { const o = A.prototype.createOscillator; A.prototype.createOscillator = function () { window.__notes++; return o.call(this); }; } });
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push(e.message));
    return { context, page };
  };
  const open = async (page, file) => {
    await page.goto(base + file);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && document.querySelector('#homeDifficulty button') && window.skySkills, null, { timeout: 240000 });
  };
  try {
    { // 1)〜4)
      const { context, page } = await fresh();
      await open(page, 'index.html?lang=ja&unlock=all&paraglider=1&skillSpot=1');   // skillSpot=1：自動操作のブラウザでも案内を出す
      let s = await state(page);
      assert.deepEqual([s.sp, s.runs, s.button, s.card], [0, 0, false, false], '初めての端末：スキルも課題も出ない ' + JSON.stringify(s));
      await start(page, 'normal'); await land(page);
      let r = await run(page);
      assert.deepEqual([r.rescue, r.life, r.shock, r.unarmed], [2, 5, 1, true], '効果なし ' + JSON.stringify(r));
      assert.ok(r.label.includes('周囲8m'), r.label);
      await page.waitForTimeout(900);
      assert.equal((await run(page)).hud, false, '最初のランでは課題を出さない');
      // 2) 101 秒でやられる：生存 10 ＋「30秒生き延びる」3
      assert.deepEqual(await end(page, 101, 'caught'), { mode: 'over', reason: 'caught' });
      await page.waitForFunction(() => skySkills.last);
      s = await state(page);
      assert.equal(s.last.gain.survival, 10); assert.ok(s.last.done.includes('s30'), JSON.stringify(s.last));
      assert.equal(s.sp, s.last.gain.total); assert.ok(s.sp >= 13 && s.runs === 1, JSON.stringify(s));
      // 数え上げ → 課題を 1 つずつ → 次のスキルまでの棒（12/20 その 2）。終わるまで待って最後の形を見る。音も鳴る。
      await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
      await page.waitForFunction(() => !document.querySelector('#unityResultSkill .sk-ready')?.hidden, null, { timeout: 15000 });
      const shown = await page.evaluate(() => { const el = document.getElementById('unityResultSkill'); return { on: el && !el.hidden && el.getBoundingClientRect().height > 0, gain: el?.querySelector('.sk-gain b')?.textContent, rows: el?.querySelectorAll('li').length,
        done: el?.querySelectorAll('li[data-done=true]').length, goal: el?.querySelector('.sk-next-head b')?.textContent, bar: el?.querySelector('.sk-bar u')?.style.transform }; });
      assert.deepEqual(shown, { on: true, gain: '+' + s.sp, rows: 3, done: s.last.done.length, goal: '緊急退避 +1回', bar: 'scaleX(1)' }, 'リザルトに SP・課題・次のスキル ' + JSON.stringify(shown));
      assert.ok(await page.evaluate(() => window.__notes) > 0, 'リザルトで音が鳴る');
      // 同じ結果をもう一度描いても 2 回数えない
      await page.evaluate(() => { const card = document.getElementById('unityResultCard'); skyChallengeScore.showResult(skyChallengeScore.freeze(), 'caught'); return card.hidden; });
      assert.equal((await state(page)).sp, s.sp, '2 回数えない');
      assert.equal(s.tasks[0], 's30', '同じ日のうちは課題が入れ替わらない（済んだ物は ✓ のまま）');
      if (process.env.SHOTS) await page.screenshot({ path: '/tmp/skill-result.png' });
      // 3) ホーム
      await home(page);
      await page.waitForFunction(() => document.querySelector('#firstRunGuide[data-kind=skill]'), null, { timeout: 15000 });
      assert.equal(await page.evaluate(() => document.querySelector('#firstRunGuide h2').textContent), 'スキルを解放できる');
      await page.evaluate(() => document.querySelector('#firstRunGuide .fg-ok').click());
      s = await state(page);
      assert.deepEqual([s.button, s.card, s.skill, s.can, s.rows, s.left, s.marks.filter(Boolean).length], [true, true, 'スキル', true, 3, `${s.last.done.length} / 3`, s.last.done.length], 'ホームに「スキル」（文字だけ・光る）とデイリーミッションの札 ' + JSON.stringify(s));
      // 課題の一覧：今日の 3 つ＋全部達成ボーナス、済んだ物に ✓
      await page.evaluate(() => document.getElementById('homeTaskButton').click());
      const list = await page.evaluate(() => ({ open: !document.getElementById('taskDialog').hidden, title: document.getElementById('taskTitle').textContent,
        rows: [...document.querySelectorAll('#taskDialog li')].map(li => [li.querySelector('span').textContent, li.dataset.done]) }));
      assert.equal(list.open, true); assert.equal(list.title, 'デイリーミッション');
      assert.equal(list.rows.length, 4); assert.deepEqual(list.rows[0], ['30秒生き延びる', 'true']); assert.deepEqual(list.rows[3], ['全部達成ボーナス', 'false']);
      if (process.env.SHOTS) await page.screenshot({ path: '/tmp/skill-tasks.png' });
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.getElementById('taskDialog').hidden), true);
      // 4) 解放
      await page.evaluate(() => document.getElementById('homeSkillButton').click());
      assert.equal(await page.evaluate(() => document.getElementById('skillDialog').hidden), false);
      const before = s.sp;
      const states = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.sk-node')].map(el => [el.dataset.id, el.dataset.state])));
      let st = await states();
      assert.deepEqual([st.rescue, st.shock2, st.startGun, st.parry, st.life], ['open', 'open', 'open', 'locked', 'locked'], JSON.stringify(st));
      await page.evaluate(() => document.querySelector('.sk-node[data-id="parry"]').click());
      assert.deepEqual(await page.evaluate(() => ({ buy: document.querySelector('.sk-buy').hidden, why: document.querySelector('.sk-why').textContent })), { buy: true, why: '上のスキルを先に解放' });
      assert.ok(await page.evaluate(() => document.querySelector('.sk-node[data-id="parry"]').classList.contains('sk-shake')), 'まだ取れない段は揺れる');
      await page.evaluate(() => document.querySelector('.sk-node[data-id="rescue"]').click());
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sk-cmp s, .sk-cmp b, .sk-cmp small')].map(e => e.textContent)), ['2', '3', '回'], '前 → 後');
      const notes0 = await page.evaluate(() => window.__notes);
      await page.evaluate(() => document.querySelector('.sk-buy').click());
      assert.ok(await page.evaluate(() => window.__notes) - notes0 >= 8, '解放の音');
      assert.ok(await page.evaluate(() => document.querySelector('.sk-node[data-id="parry"]').classList.contains('sk-wire')), '次の段へ線が伸びる');
      s = await state(page); st = await states();
      assert.deepEqual([s.sp, s.owned, st.rescue, st.parry], [before - 10, ['rescue'], 'owned', before - 10 >= 20 ? 'open' : 'short'], JSON.stringify([s, st]));
      assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).owned, SAVE), { rescue: 1 }, '端末に残る');
      await page.evaluate(() => document.querySelector('.sk-close').click());
      assert.equal(await page.evaluate(() => document.querySelector('#firstRunGuide')), null, '照らすのは 1 回だけ');
      await start(page);
      r = await run(page);
      assert.equal(r.rescue, 3, '緊急退避 +1回 ' + JSON.stringify(r));
      await page.waitForFunction(() => !document.getElementById('skillTaskHud').hidden && document.querySelectorAll('#skillTaskHud li').length === 3, null, { timeout: 5000 });
      // 移動の技の課題を済ませる → 達成の 1 行
      await page.evaluate(() => Object.assign(__game.stats, { slides: 5, zips: 5, hooks: 5, wallruns: 5, ropeSwings: 5, blastLaunches: 5, windowDives: 5 }));
      await page.waitForFunction(() => { const el = document.getElementById('skillTaskHud'); return !el.hidden && (el.querySelector('li[data-done=true]') || !el.querySelector('.sk-note').hidden); }, null, { timeout: 5000 });
      if (process.env.SHOTS) await page.screenshot({ path: '/tmp/skill-play.png' });
      const spBefore = (await state(page)).sp;
      assert.deepEqual(await end(page, 20, 'caught'), { mode: 'over', reason: 'caught' });
      s = await state(page);
      assert.deepEqual(s.last.gain, { survival: 2, tasks: 3, bonus: 0, total: 5 }, '30 秒の課題は済んでいるので数えない ' + JSON.stringify(s.last)); assert.equal(s.sp, spBefore + 5); assert.equal(s.runs, 2);
      assert.equal(await page.evaluate(() => document.querySelectorAll('#unityResultSkill li.sk-earlier').length), 1, 'リザルト：前のランで済ませた課題は最初から ✓');
      await context.close();
    }
    { // 5) 9 個の効果
      const { context, page } = await fresh();
      await open(page, 'index.html?lang=ja&unlock=all&skills=all&paraglider=1');
      assert.equal(await page.evaluate(() => document.querySelector('#homeDifficulty .home-difficulty-detail > span:not([hidden]) [data-lives]')?.textContent), 'ライフ6', 'ホームのライフも 1 つ多い');
      await start(page, 'normal'); await land(page);
      const r = await run(page);
      assert.deepEqual([r.rescue, r.life, r.shock, r.unarmed, r.gunOn, r.ammo, r.reserve], [3, 6, 2, false, true, 8, 24], '緊急退避・ライフ・衝撃玉・ハンドガン ' + JSON.stringify(r));
      assert.ok(r.label.includes('周囲10m'), '衝撃玉の範囲 ' + r.label);
      const more = await page.evaluate(() => {
        const g = __game, s = __skyInternals, r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
        for (let i = 0; i < 60 * 30 && window.skyParaglider?.phase && skyParaglider.phase !== 'off'; i++) { s.c.jumpBuf = 1; g.frameOnce(1 / 60); }
        const out = { life: skyChallenge.maxLives(), dots: skyChallenge.lifeDisplay(6) };
        // 分身：出した後の待ちが 14 秒
        s.c.invuln = 1e9;
        // 分身は足場の上でしか出せない（開幕の着地点はランダム）。出せるまで、経路の網の点へ立ち直して試す。
        out.decoy = skyDecoy.activate();
        for (const n of g.NAV.nodes.filter((_, i) => i % 37 === 0).slice(0, 40)) { if (out.decoy) break; s.c.pos.set(n.x, n.y + .01, n.z); s.c.vel.set(0, 0, 0); s.c.onGround = true; for (let i = 0; i < 3; i++) g.frameOnce(1 / 60); out.decoy = skyDecoy.activate(); }
        out.decoyCool = skyDecoy.cooldown;
        // 武器箱：近くに落ちる（道のりの倍率 0.8 × 0.7）、拾うと予備が 1 マガジン多い
        skyWeaponDrops.spawnNow(); out.drop = skyWeaponDrops.lastDrop();
        // 拾えない箱がある（消える直前・はしごの上など）ので、拾えるまで次の箱へ。12/25：1 つだけ試していて、20 回に 2〜3 回落ちていた
        const tried = new Set();
        for (let round = 0; round < 4 && !out.got; round++) {
          for (let i = 0; i < 60 * 8 && !skyWeaponDrops.crates().some(c => c.weapon !== 'SR' && !tried.has(c.x + ',' + c.z)); i++) g.frameOnce(1 / 60);
          for (const crate of skyWeaponDrops.crates().filter(c => c.weapon !== 'SR' && !tried.has(c.x + ',' + c.z))) {
            tried.add(crate.x + ',' + crate.z); out.crate = crate.weapon; const had = g.stats.weaponPickups || 0;
            s.c.state = 'normal'; s.c.pos.set(crate.x, crate.y, crate.z); s.c.vel.set(0, 0, 0); for (let i = 0; i < 30; i++) g.frameOnce(1 / 60);
            if ((g.stats.weaponPickups || 0) <= had) continue;
            const p = s.WP[s.U.weapon | 0]; out.got = { weapon: s.U.weapon | 0, ammo: s.Et.ammo, reserve: s.Et.reserve, mag: p.mag, res: p.res }; break;
          }
          if (!out.got) skyWeaponDrops.spawnNow();
        }
        out.tried = tried.size;
        return out;
      });
      assert.deepEqual([more.life, more.dots], [6, '●●●●●●'], JSON.stringify(more));
      assert.ok(more.decoy === true && more.decoyCool === 14, '分身の再使用 14 秒 ' + JSON.stringify(more));
      assert.equal(more.drop?.scale, .56, '武器箱が近くに落ちる ' + JSON.stringify(more.drop));
      assert.ok(more.got && more.got.reserve === more.got.res + more.got.mag, '予備の弾 +1マガジン ' + JSON.stringify(more));
      const perf = await page.evaluate(() => skyPerfTrace.snapshot()?.skills);
      assert.equal(perf?.owned.length, 9, 'プレイ記録に持っているスキル ' + JSON.stringify(perf));
      assert.ok((await page.evaluate(() => skyRuleFlags.inSearch(location.search))).includes('skills'), '?skills= の記録は channel:dev');
      await context.close();
    }
    { // 6) ?skills=0・入門コース
      const owned = { sp: 5, earned: 65, runs: 9, best: 80, owned: { rescue: 1, parry: 1, life: 1 }, tasks: [], done: {}, seeded: true, told: { firstBuy: 1 } };
      const { context, page } = await fresh(([key, value]) => { try { if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch {} }, [SAVE, JSON.stringify(owned)]);
      await open(page, 'index.html?lang=ja&unlock=all&skills=0');
      await start(page, 'normal');
      let r = await run(page);
      assert.deepEqual([r.rescue, r.life], [2, 5], '?skills=0 は効果なし ' + JSON.stringify(r));
      await open(page, 'index.html?lang=ja&unlock=all&paraglider=1');
      await start(page, 'easy'); await land(page);
      r = await run(page);
      assert.deepEqual([r.rescue, r.life, r.shock, r.unarmed], [3, 9, 1, true], '持っている物だけ効く（イージーはライフ 8＋1） ' + JSON.stringify(r));
      await page.goto(base + 'canyon.html?learn=1&lang=ja&skills=all');
      await page.waitForFunction(() => window.__game && window.skySkills && window.skyGuidedMode !== undefined, null, { timeout: 240000 });
      assert.deepEqual(await page.evaluate(() => [!!window.skyGuidedMode, skySkills.has('life'), skySkills.has('rescue'), !!document.getElementById('homeSkillButton')]), [true, false, false, false], '入門コースでは効果も画面も無い');
      await context.close();
    }
    { // 7) 寺
      const seeded = { sp: 12, earned: 12, runs: 2, best: 20, owned: {}, tasks: [{ id: 's30', miss: 0 }, { id: 'window1', miss: 0 }, { id: 'parry1', miss: 0 }], done: {}, seeded: true, told: { firstBuy: 1 } };
      const { context, page } = await fresh(([key, value]) => { try { if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch {} }, [SAVE, JSON.stringify(seeded)]);
      await open(page, 'temple.html?lang=ja&unlock=all');
      let s = await state(page);
      assert.ok(s.button && s.card && s.rows === 3 && !s.tasks.includes('window1') && s.tasks[0] === 's30', '寺：前の保存は今日の課題に入れ替わる ' + JSON.stringify(s));
      await start(page, 'easy');
      assert.deepEqual(await end(page, 0, 'time'), { mode: 'over', reason: 'time' });
      s = await state(page);
      assert.equal(s.last.gain.survival, 12, '逃げ切りは 12 SP ' + JSON.stringify(s.last)); assert.ok(s.last.done.includes('s30'));
      // 7b) 12/21：同じ難易度をもう一度逃げ切っても、生存の SP は 0。リザルトに理由が出て、最後まで進む
      // （寺の「ホームへ」は旧市街へ移るので、寺のページを開き直す）
      const again = async (id, t, reason) => { await open(page, 'temple.html?lang=ja&unlock=all'); await start(page, id); await end(page, t, reason); return state(page); };
      let sp = s.sp; s = await again('easy', 0, 'time');
      assert.deepEqual([s.last.paid, s.last.gain.survival, s.sp - sp], [false, 0, s.last.gain.tasks], '寺のイージー 2 回め ' + JSON.stringify(s.last));
      await page.waitForTimeout(3500);
      assert.deepEqual(await page.evaluate(() => [document.querySelector('#unityResultSkill .sk-split').textContent, document.querySelector('#unityResultSkill .sk-gain b').textContent]), ['(クリア済み：ミッションのみ)', '+' + s.last.gain.total]);
      if (process.env.SHOTS) { await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500); await page.screenshot({ path: '/tmp/skill-cleared.png' }); await page.setViewportSize({ width: 1280, height: 720 }); }
      s = await again('normal', 40, 'caught');
      assert.deepEqual([s.last.paid, s.last.gain.survival], [true, 4], '寺のノーマルはまだ：やられても入る ' + JSON.stringify(s.last));
      s = await again('hard', 0, 'time'); assert.equal(s.last.gain.survival, 12, 'ハードの初めての逃げ切り ' + JSON.stringify(s.last));
      s = await again('normal', 40, 'caught'); assert.equal(s.last.gain.survival, 0, 'ハードを逃げ切ったら、ノーマルも逃げ切った扱い ' + JSON.stringify(s.last));
      // 旧市街は別：イージーでも入る。途中でやめても、達成と出た課題の SP は残る
      await page.evaluate(key => { const v = JSON.parse(localStorage.getItem(key)); v.tasks = ['clear', 'slide3', 'weapon1'].map(id => ({ id, done: false })); v.bonus = false; localStorage.setItem(key, JSON.stringify(v)); }, SAVE);
      await open(page, 'index.html?lang=ja&unlock=all');
      for (const leave of ['bMenu', 'bRestart']) {
        const task = leave === 'bMenu' ? { slides: 5 } : { weaponPickups: 2 };
        await start(page, 'easy'); sp = (await state(page)).sp;
        await page.evaluate(task => { __game.GAME.t = 12; Object.assign(__game.stats, task); }, task);
        // このランで達成したミッションの行に ✓ が付くまで待つ（12/21。前は「どれかが ✓」で、1 周目の ✓ が残る 2 周目は待たずに押していた）
        // 行の一覧が出ているのは始まりの 6 秒だけ。混んだ機械ではその前に数を足せず、✓ が付かないまま時間切れになっていた（12/24、20 回中 5 回）ので、一覧が消えた後の「ミッション達成」の名前でもよい。
        await page.waitForFunction(row => { const box = document.getElementById('skillTaskHud'), task = skySkills.core.TASKS.find(t => t.id === skySkills.tasks[row].id); return box.querySelectorAll('li')[row]?.dataset.done === 'true' || box.querySelector('.sk-note b').textContent === task.text; }, leave === 'bMenu' ? 1 : 2, { timeout: 60000 });
        await page.evaluate(id => document.getElementById(id).click(), leave);
        await page.waitForFunction(sp => skySkills.sp === sp + 3, sp, { timeout: 30000 }).catch(async error => { throw new Error(leave + ' ' + JSON.stringify([sp, await state(page), await page.evaluate(() => [__game.mode, __game.GAME.t])]) + error.message); });
        if (leave === 'bRestart') await page.waitForFunction(() => __game.mode === 'play', null, { timeout: 60000 });
        else await page.waitForFunction(() => __game.mode === 'menu', null, { timeout: 60000 });
      }
      await end(page, 25, 'caught'); s = await state(page);
      assert.deepEqual(s.last.gain, { survival: 2, tasks: 0, bonus: 0, total: 2 }, '旧市街のイージーはまだ。やめたランの課題は 2 回払わない ' + JSON.stringify(s.last));
      // 別のタブで増えた SP を、古い数で上書きしない
      const other = await context.newPage(); await other.goto(base + 'README.md');
      await other.evaluate(key => { const v = JSON.parse(localStorage.getItem(key)); v.sp += 100; localStorage.setItem(key, JSON.stringify(v)); }, SAVE);
      await page.waitForFunction(sp => skySkills.sp === sp + 100, s.sp, { timeout: 5000 });
      await context.close();
    }
    { // 8) 前から遊んでいる端末
      const rows = [{ map: 'old-town', difficulty: 'normal', reason: 'caught', t: 64 }, { map: 'temple', difficulty: 'hard', reason: 'time', t: 120 }, { map: 'rock-canyon', difficulty: 'normal', reason: 'time', t: 120 }, { map: 'old-town', difficulty: 'easy', reason: 'time', t: 120 }, { map: 'old-town', difficulty: 'easy', reason: 'time', t: 120 }];
      const { context, page } = await fresh(value => { try { if (!localStorage.getItem('gunrun-run-history-v1')) localStorage.setItem('gunrun-run-history-v1', value); } catch {} }, JSON.stringify(rows));
      await open(page, 'index.html?lang=ja');
      const s = await state(page);
      assert.deepEqual([s.sp, s.runs, s.button, s.card], [30, 4, true, true], '履歴から 30 SP（上限）。渓谷は数えない ' + JSON.stringify(s));
      await context.close();
    }
    { // 8b) 札の形：今日の 3 つが済んだら 1 行・SP が足りなければ「スキル」は光らない・鍵つきの難易度に ✓ を出さない。小さい画面でも重ならない
      const day = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date());
      const saveOf = done => JSON.stringify({ sp: 19, earned: 49, runs: 9, best: 120, owned: { rescue: 1, shock2: 1, startGun: 1 }, day, tasks: ['clear', 'slide3', 'weapon1'].map((id, i) => ({ id, done: i < done })), bonus: done === 3, done: {}, seeded: true, told: { firstBuy: 1 } });
      for (const [done, lang, width, height] of [[1, 'ja', 844, 390], [3, 'ja', 844, 390], [0, 'ja', 667, 375], [0, 'pt', 667, 375], [0, 'th', 844, 390], [1, 'es', 844, 390], [1, 'ja', 1280, 720]]) {
        const { context, page } = await fresh(([key, value]) => { try { localStorage.setItem(key, value); localStorage.setItem('gunrun-difficulty-clears-v1', JSON.stringify({ 'old-town': { extreme: 1 } })); } catch {} }, [SAVE, saveOf(done)]);
        await page.setViewportSize({ width, height });
        await open(page, 'index.html?lang=' + lang);
        await page.waitForTimeout(800);
        const s = await state(page), where = `${lang} ${width}x${height} 済み${done} `;
        assert.equal(s.can, false, where + '次のスキルは 20 SP＝19 SP では光らない');
        assert.equal(s.marks.length, done === 3 ? 0 : 3, where + JSON.stringify(s));
        if (lang === 'ja') assert.equal(s.left, done === 3 ? '✓ 全部達成' : `${done} / 3`);
        const lay = await page.evaluate(() => { const box = q => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
          const card = box('#homeTaskButton'), hit = q => { const o = box(q); return o.r > o.l && card.l < o.r && o.l < card.r && card.t < o.b && o.t < card.b; };
          return { card, over: ['.home-top', '#bestLine', '#bStart', '#homeDifficulty .home-difficulty-choices', '.home-difficulty-detail', '#homeFooter', '#langToggle'].filter(hit), out: card.r > innerWidth || card.b > innerHeight || card.t < 0,
            cut: [...document.querySelectorAll('#homeTaskButton span')].some(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline'),
            lockMark: getComputedStyle(document.querySelector('#homeDifficulty button[data-difficulty=extreme] .home-cleared')).display, locked: document.querySelector('#homeDifficulty button[data-difficulty=extreme]').classList.contains('du-locked') }; });
        if (process.env.SHOTS) await page.screenshot({ path: `/tmp/home-${lang}-${width}-${done}.png` });
        assert.deepEqual([lay.over, lay.out, lay.cut], [[], false, false], where + JSON.stringify(lay));
        assert.deepEqual([lay.locked, lay.lockMark], [true, 'none'], where + '鍵の間は ✓ を出さない');
        await context.close();
      }
    }
    { // 9) 英語
      const seeded = { sp: 24, earned: 34, runs: 3, best: 42, owned: { rescue: 1 }, tasks: [], done: {}, seeded: true, told: { firstBuy: 1 } };
      const { context, page } = await fresh(([key, value]) => { try { if (!localStorage.getItem(key)) localStorage.setItem(key, value); } catch {} }, [SAVE, JSON.stringify(seeded)]);
      for (const lang of ['en', 'th']) {
        await open(page, `index.html?lang=${lang}&unlock=all`);
        await page.evaluate(() => document.getElementById('homeSkillButton').click());
        await page.waitForTimeout(600);
        for (const id of ['parry', 'rescue', 'dropNear']) { await page.evaluate(id => document.querySelector(`.sk-node[data-id="${id}"]`).click(), id); await page.waitForTimeout(150);
          const text = await page.evaluate(() => document.getElementById('skillDialog').innerText + '\n' + document.getElementById('homeTaskButton').innerText + '\n' + document.getElementById('homeSkillButton').innerText);
          assert.ok(!/[぀-ヿ一-鿿]/.test(text), `${lang}: 日本語が残っている\n${text}`); }
        if (lang === 'en') assert.equal(await page.evaluate(() => document.querySelector('#homeSkillButton span').textContent), 'Skills');
        await page.evaluate(() => { document.querySelector('#skillDialog .sk-close').click(); document.getElementById('homeTaskButton').click(); });
        await page.waitForTimeout(300);
        const tasks = await page.evaluate(() => document.getElementById('taskDialog').innerText);
        assert.ok(!/[぀-ヿ一-鿿]/.test(tasks), `${lang}: 課題の一覧に日本語が残っている\n${tasks}`);
        if (process.env.SHOTS) await page.screenshot({ path: `/tmp/skill-${lang}.png` });
      }
      await context.close();
    }
    assert.deepEqual(errors, [], 'ページのエラーなし');
    console.log('skill-tree-browser ok');
  } finally { await browser.close(); server.kill(); }
})().catch(error => { console.error(error); process.exit(1); });
