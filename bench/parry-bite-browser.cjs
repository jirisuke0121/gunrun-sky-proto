// 噛まれた理由の記録と、合図の直し（12/10、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 27.4、parry.js）を実ページで確かめる。
//   1 押さずに噛まれる → noPress（合図から 0.3 s ほど）。?redWhy=1 では画面に「噛まれた：押していない」。
//   2 体当たり（構え 0.12 s）で噛まれる → late・bump。
//   3 無敵の間でも、噛みつきが無敵の後に届く構えには合図が出て、合わせられる（前は無敵が明けるまで合図が出なかった）。
//   4 合図を出すのは、押したときに判定する追手と同じ範囲（2.2 m）だけ（前は 3.2 m まで出していた）。
//   5 合わせたかわしの後の待ち（灰色）の間に噛まれる → cool。
//   6 プレイ記録の diagnostics.perf.parry に biteWhy・biteLog が乗る（場面ごとに skyParry.reset() で数を消すので、最後の場面の分）。
//   node bench/parry-bite-browser.cjs [--page=index.html] [--port=8878]
const assert = require('node:assert/strict');
const { open } = require('../tools/temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const file = arg('page', 'index.html'), port = +arg('port', 8878);

(async () => {
  // 12/11 から赤で合わせた後は待ちなし。ここは待ち（灰色）の間に噛まれる経路を見る検査なので、赤にも待ちを付ける（`?parryRedCool=3`＝前）。
  const { page, errors, close } = await open({ page: file, port, query: '&campRush=0&returnRush=0&loopRush=0&redWhy=1&parryRedCool=3', difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && __skyInternals.Jt.some(z => !z.dead));
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    const r = await page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, dt = 1 / 60, n = g.NAV.nodes;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
      const ce = () => s.ceRef();
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      // 広い平らな床の点（まわり 3 m が同じ高さ・頭上 2.8 m 空き）。
      const flat = n.find(a => [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [1, 0], [1.5, 0], [2.6, 0]].every(([dx, dz]) => { const k = g.nodeAt(a.x + dx, a.y + .1, a.z + dz); return k >= 0 && Math.abs(n[k].y - a.y) < .05 && s.oe(a.x + dx, a.y + .05, a.z + dz, .35, 2.8); })
        && s.oe(a.x, a.y + .05, a.z, .35, 2.8));
      for (let i = 0; i < 240; i++) g.frameOnce(dt);   // 開始の直後（守り・降下）を避ける
      const setup = (d, atkT, extra = {}) => {
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
        A.reset(); P.reset(); window.skyBite?.reset?.(); window.skyDodgeShow?.reset?.(); window.skyZombieVault?.cancel?.();
        c.pos.set(flat.x, flat.y, flat.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.coyote = 0; c.jumpBuf = 0; c.invuln = -1; c.life = 3; c.airT = 0;
        c.yaw = Math.PI / 2;
        Z.pos.set(flat.x + d, flat.y, flat.z); Z.vel.set(0, 0, 0);
        Object.assign(Z, { stun: 0, atkT, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true, __parryLen: undefined }, extra);
      };
      const hold = () => { c.pos.set(flat.x, flat.y, flat.z); c.vel.set(0, 0, 0); };
      // 噛まれるまで（最大 1 s）。噛まれたら記録の 1 件を返す。
      const untilBite = (onFrame) => {
        const before = P.stats.biteLog.length;
        for (let i = 0; i < 60; i++) { hold(); onFrame?.(i); g.frameOnce(dt); if (P.stats.biteLog.length > before) return P.stats.biteLog.at(-1); }
        return null;
      };
      const out = { flat: !!flat };
      // 1 押さずに噛まれる
      setup(1, .3); out.noPress = untilBite(); out.note1 = document.getElementById('redWhyNote')?.textContent || null;
      // 2 体当たり（構え 0.12 s。合図はいきなり赤）
      setup(.8, .12); out.bump = untilBite();
      // 3 無敵の間に構え始めた追手（噛みつきは無敵の後）：合図が出る・赤で押すと合わせられる
      setup(1, .3); c.invuln = ce() + .22;
      g.frameOnce(dt); out.cueDuringGuard = P.cueShown;
      for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) { hold(); g.frameOnce(dt); }
      out.guardLeft = +(c.invuln - ce()).toFixed(2);
      key('Space', 'keydown'); g.frameOnce(dt); key('Space', 'keyup');
      out.guardParry = { last: P.last, tier: P.lastTier, flying: A.flying, life: c.life };
      for (let i = 0; i < 200 && (A.flying || !c.onGround); i++) g.frameOnce(dt);
      // 3b 噛みつきが無敵の間に来る構えには合図を出さない
      setup(1, .2); c.invuln = ce() + .5; g.frameOnce(dt); out.cueBiteInGuard = P.cueShown;
      // 4 合図の範囲：2.6 m の構えには出さない・1.5 m には出す
      setup(2.6, .3); g.frameOnce(dt); out.cueFar = P.cueShown;
      setup(1.5, .3); g.frameOnce(dt); out.cueNear = P.cueShown;
      // 5 合わせた直後の待ち（灰色）の間に噛まれる
      setup(1, .3);
      for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) { hold(); g.frameOnce(dt); }
      key('Space', 'keydown'); g.frameOnce(dt); key('Space', 'keyup');
      out.firstParry = P.last;
      for (let i = 0; i < 200 && (A.flying || !c.onGround); i++) g.frameOnce(dt);
      c.invuln = -1; Z.pos.set(c.pos.x + 1, c.pos.y, c.pos.z); Object.assign(Z, { stun: 0, atkT: .3, atkCD: 5, act: null, fall: null, rise: null, __parryLen: undefined }); Z.vel.set(0, 0, 0);
      out.coolLeft = +P.coolLeft.toFixed(2);
      { const at = c.pos.clone(), before = P.stats.biteLog.length;
        for (let i = 0; i < 60; i++) { c.pos.copy(at); c.vel.set(0, 0, 0); if (i === 8) { key('Space', 'keydown'); } if (i === 9) key('Space', 'keyup'); g.frameOnce(dt); if (P.stats.biteLog.length > before) break; }
        out.cool = P.stats.biteLog.length > before ? P.stats.biteLog.at(-1) : null; }
      // 6 プレイ記録
      const perf = window.skyPerfTrace?.snapshot?.()?.parry;
      out.perf = perf ? { why: perf.biteWhy, n: perf.biteLog.length } : null;
      return out;
    });
    console.log(JSON.stringify(r, null, 1));
    assert.ok(r.flat, '平らな床の点');
    assert.equal(r.noPress?.why, 'noPress', '押さずに噛まれる → noPress'); assert.ok(r.noPress.lead >= .25, `合図は 0.3 s ほど前から ${r.noPress.lead}`);
    assert.ok(r.note1 && r.note1.startsWith('噛まれた：押していない'), `?redWhy=1 で画面に理由 ${r.note1}`);
    assert.equal(r.bump?.why, 'late', '体当たり（構え 0.12 s）→ 合図が遅い'); assert.equal(r.bump.bump, true, '体当たりの印');
    assert.equal(r.cueDuringGuard, true, '無敵の間でも、噛みつきが無敵の後に届く構えには合図');
    assert.ok(r.guardLeft > 0, `押したのはまだ無敵の間 ${r.guardLeft}`);
    assert.equal(r.guardParry.last, 'parry', `無敵の間に、無敵の後の噛みつきに合わせられる ${JSON.stringify(r.guardParry)}`);
    assert.equal(r.guardParry.life, 3);
    assert.equal(r.cueBiteInGuard, false, '噛みつきが無敵の間に来る構えには合図を出さない');
    assert.equal(r.cueFar, false, '2.6 m の構え（判定の外）には合図を出さない'); assert.equal(r.cueNear, true, '1.5 m の構えには出す');
    assert.equal(r.firstParry, 'parry', '1 回めは合わせられる');
    assert.ok(r.coolLeft > 1, `待ちの間 ${r.coolLeft}`);
    assert.equal(r.cool?.why, 'cool', `待ち（灰色）の間に噛まれる → cool ${JSON.stringify(r.cool)}`);
    assert.ok(r.perf && r.perf.n >= 1 && r.perf.why.cool >= 1, `プレイ記録に乗る（場面ごとに数を消すので最後の 1 件） ${JSON.stringify(r.perf)}`);
    assert.deepEqual(errors.filter(e => !/favicon|Failed to load resource/.test(e)), [], 'ページのエラーなし');
    console.log('parry-bite-browser: ok');
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
