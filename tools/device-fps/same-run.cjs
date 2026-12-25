// 「あり・なし」を同じランで比べるための共通部品（12/24、docs/DEVICE_FPS_2026-12-24.md）。同じ番号なら、ページを開き直しても 1 コマも違わないランになる。
//   仮想の時計（tools/loop-bot/virtual-clock.js）に加えて、次の乱数をゲームの列から外す：見た目と音だけのファイル・追手の動き（anim）の中・効果音の中
//   （効果音を鳴らすかは実時間で決まるので、同じ設定どうしでも回数が変わる）。弾は視点から出す（銃口は人の腕の揺れで数 mm 動く）。開始地点は呼ぶ側が決める。
//   銃の反動（gun-recoil.js）は弾の向きを変える＝ゲームの列のまま。
const fs = require('node:fs'), path = require('node:path'); const { root, quiet } = require('../entry/browser.cjs');
const LOOKS = /\/(wind-fx|three-core|three-loader|voice-sfx|unity-explosion-fx|flow-feel|character-look|paraglider-opening|dog-model|dodge-show|zombie-vault|bite-shove|enhancements|[\w-]*(?:sfx|audio|music))\.js$/;
async function open(browser, url, { map = 'index.html', query = '', difficulty = 'hard', gun = false, locale = 'ja-JP', viewport = { width: 640, height: 360 }, storage = {}, realRender = false, steady = false, from = root } = {}) {   // from：見た目のファイルを読むフォルダ（別の版を開くとき。same-build.cjs）
  const context = await browser.newContext({ locale, viewport }); await quiet(context);
  // steady：見た目・追手の動き・音の乱数を 1 つの値にする（絵を見比べるとき。乱数を引く回数が版で違うと、飾りの位置がずれる）
  await context.addInitScript(({ storage, steady }) => {
    window.__hold = true; window.__realNow = performance.now.bind(performance); Object.defineProperty(navigator, 'webdriver', { get: () => false });
    const list = s => { let v = s; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); }; window.__vrand = steady ? () => .37 : list(12345); window.__arand = steady ? () => .37 : list(777); window.__rng = s => list(s >>> 0);
    try { for (const [k, v] of Object.entries({ 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-name': 'BOT', 'gunrun-render-quality-v1': 'minimum', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}', ...storage })) localStorage.setItem(k, v); } catch {}
  }, { storage, steady });
  // realRender：three.js の描画を本当に通す（GPU への命令だけ空）。既定は行列の計算だけ
  if (realRender) await context.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () { window.__draws = (window.__draws || 0) + 1; }; });
  await context.addInitScript({ path: root + '/tools/loop-bot/virtual-clock.js' });
  await context.route(u => LOOKS.test(u.pathname), r => { const f = new URL(r.request().url()).pathname; r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(from, f), 'utf8').replace(/\bMath\.random\b/g, 'window.__vrand') }); });
  const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
  await page.goto(url + `${map}?challengeDebug=1&unlock=all&paraglider=0&skills=0${/climb=/.test(query) ? '' : '&climb=0'}&${gun ? 'manualFire=0&startGun=1' : 'manualFire=1'}${query}`);
  await page.waitForFunction(() => window.__game && window.skySwing && window.skyParry && window.skyStartReadiness?.ready); await page.waitForLoadState('networkidle');
  // 追手の模型（ふつう 1 ＋ 町の人 4）と犬がそろう前に始めると、体の作り方＝乱数の回数が変わり、別のランになる
  await page.waitForFunction(() => (__skyInternals.zombieModels?.() || []).length >= 5 && (!window.skyDogModel || skyDogModel.ready()), null, { timeout: 90000 }); await page.waitForTimeout(2500);
  const start = async () => {
    await page.evaluate(d => { const s = document.getElementById('challengeDifficulty'); s.value = d; s.dispatchEvent(new Event('change', { bubbles: true }));
      Math.random = window.__rng(4649); document.getElementById('bStart').click(); }, difficulty);   // 1 回めの開始も決まった乱数で：その追手の数（寺で 4 体か 6 体）が、次の __sameRun のランに残る（12/24）
    await page.waitForFunction(() => __game.mode === 'play');
    // 大きいゾンビの模型は、難易度を選んでから読み込まれ、種類の割り当て（乱数の回数）がそれで変わる：そろうまで待つ
    await page.waitForFunction(() => !window.skyZombieTypes?.enabled?.() || (__skyInternals.zombieModels?.() || []).some(m => m.kind === 'unity-evolved'), null, { timeout: 60000 }); await page.waitForLoadState('networkidle');
    await page.evaluate(realRender => {
      const S = __skyInternals, r = __game.debug.renderer, aside = (stream, f) => function (...a) {   // 中で頼んだ「あとで鳴らす」（弾込めの音の setTimeout）も、別の列で
        const keep = Math.random, later = window.setTimeout; Math.random = stream; window.setTimeout = (fn, ms, ...more) => later(typeof fn === 'function' ? aside(stream, fn) : fn, ms, ...more); try { return f.apply(this, a); } finally { Math.random = keep; window.setTimeout = later; } };
      window.__draw = { render: r.render, clear: r.clear };   // 絵も見比べるとき（tools/device-fps/same-picture.cjs）
      if (!realRender) r.clear = () => {};   // 描画の代わりに、three.js が描く前にする行列の計算だけをする
      if (!realRender) r.render = (scene, camera) => { if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld(); if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld(); };
      S.ri.prototype.anim = aside(window.__arand, S.ri.prototype.anim);
      // 音の素材が後から届いて差し替わっても（遅い機械）、差し替わった物も別の列にする
      for (const k of Object.keys(S.Tt)) if (typeof S.Tt[k] === 'function') { let now = aside(window.__vrand, S.Tt[k]); Object.defineProperty(S.Tt, k, { configurable: true, enumerable: true, get: () => now, set: v => { now = typeof v === 'function' ? aside(window.__vrand, v) : v; } }); }
      if (window.skyHumanView) window.skyHumanView.prepareShot = () => null;
      // 同じ番号・同じ開始地点で始める。返り値の press(t)：走り続け、乱数で曲がり・跳ぶ人。
      window.__sameRun = seed => {
        const g = __game, c = g.P; let calls = 0; const game = window.__rng(1000 + seed * 7919), rnd = window.__rng(77 + seed * 104729); Math.random = () => { calls++; return game(); };
        const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })), all = window.skyStartSpots?.SPOTS, spot = all ? all[(seed * 3) % all.length] : window.SKY_PARAGLIDER.spots.choose();
        for (const k of Object.keys(g.keys)) g.keys[k] = false; g.startGame({ x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw }); g.S.sendLog = false; window.skyParry?.reset?.(); window.skyPlayerClarity?.render?.();   // 最後の 1 つは、仮想の時計で止まる HUD の輪（描画の 80 ms おき）を、始まりの姿にそろえる
        g.keys.KeyW = true; key('KeyW', 'keydown');
        let turn = 0, up = -1;
        return { get calls() { return calls; }, press(t) { if (t >= turn) { c.yaw += (rnd() - .5) * 2.4; turn = t + .4 + rnd() * .8; if (rnd() < .5) { key('Space', 'keydown'); up = t + .08; } } if (up >= 0 && t >= up) { key('Space', 'keyup'); up = -1; } if (c.life < 3) c.life = 3; },
          stop() { key('Space', 'keyup'); key('KeyW', 'keyup'); g.keys.KeyW = false; } };
      };
      __vclock.on();
    }, realRender);
  };
  return { page, context, errors, start };
}
// 同じ番号のランを走らせ、人と追手の数字（位置・速さ・向き・噛みつき・体力・道・点・ライフ・乱数の回数）を全コマ書き出す（ページの中で動く）
const record = ({ fps, seconds, seed }) => {
  const g = __game, c = g.P, dt = 1 / fps, player = window.__sameRun(seed), rows = [], pose0 = { ...window.skyZombiePose?.stats }; let seen = 0, shown = 0;
  for (let i = 0; i < Math.round(fps * seconds) && !g.GAME.over; i++) {
    player.press(i * dt); g.frameOnce(dt); window.__vclock.step(1000 / fps);
    const f = [i, player.calls, c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.state, c.life, g.GAME.t, g.stats.kills || 0];
    for (const z of g.zombies) {
      f.push(z.pos.x, z.pos.y, z.pos.z, z.vel.x, z.vel.y, z.vel.z, z.yaw, z.atkT, z.hp, z.stun, z.edge, z.node, z.dead ? 1 : 0, z.act?.kind || '');
      const m = z.m?.root; if (!m || z.dead) continue; seen++; if (m.visible) shown++;
    }
    rows.push(f.map(v => typeof v === 'number' ? (Object.is(v, -0) ? 0 : v) : String(v)).join(','));
  }
  player.stop(); const s = window.skyZombiePose?.stats || {};
  return { rows, seen, shown, poses: { drawn: s.drawn - pose0.drawn, merged: s.merged - pose0.merged, unseen: s.unseen - pose0.unseen }, zombies: g.zombies.length, kills: g.stats.kills || 0 };
};
module.exports = { open, record };
