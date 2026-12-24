// 押しの明細と、ランごとの記録の数え直し（12/11、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 27.5、parry.js の notePress・auto-dodge.js の lockInput）を実ページで確かめる。
//   1 赤で押す → pressLog に tier red・toBite 0〜0.15 s・res parry・床（g 1）・追手の距離。
//   2 押さずに噛まれて、その 2 コマ後に押す → biteLog の pressAfter・lateTap、pressLog の after（噛まれた後に押した）。
//   3 追手のいない所の押しは明細に残さない（presses の数だけ）。
//   4 ランの時計（z.t）が戻ったら、かわしの記録（parry）と赤の理由（autoDodge）が 0 に戻る（前はリトライしても足されたままだった）。
//   5 プレイ記録の diagnostics.perf.parry に pressLog が乗る。
//   node bench/parry-press-browser.cjs [--page=index.html] [--port=8879]
const assert = require('node:assert/strict');
const { open } = require('../tools/temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const file = arg('page', 'index.html'), port = +arg('port', 8879);

(async () => {
  const { page, errors, close } = await open({ page: file, port, query: '&campRush=0&returnRush=0&loopRush=0', difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && __skyInternals.Jt.some(z => !z.dead));
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    const r = await page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, dt = 1 / 60, n = g.NAV.nodes;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      const tap = () => { key('Space', 'keydown'); key('Space', 'keyup'); };
      const flat = n.find(a => [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [1, 0], [1.5, 0], [2.6, 0]].every(([dx, dz]) => { const k = g.nodeAt(a.x + dx, a.y + .1, a.z + dz); return k >= 0 && Math.abs(n[k].y - a.y) < .05 && s.oe(a.x + dx, a.y + .05, a.z + dz, .35, 2.8); })
        && s.oe(a.x, a.y + .05, a.z, .35, 2.8));
      for (let i = 0; i < 240; i++) g.frameOnce(dt);
      const setup = (d, atkT) => {
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup');
        A.reset(); P.reset(); window.skyBite?.reset?.(); window.skyDodgeShow?.reset?.(); window.skyZombieVault?.cancel?.();
        c.pos.set(flat.x, flat.y, flat.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.coyote = 0; c.jumpBuf = 0; c.invuln = -1; c.life = 3; c.airT = 0;
        c.yaw = Math.PI / 2;
        Z.pos.set(flat.x + d, flat.y, flat.z); Z.vel.set(0, 0, 0);
        Object.assign(Z, { stun: 0, atkT, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true, __parryLen: undefined });
      };
      const hold = () => { c.pos.set(flat.x, flat.y, flat.z); c.vel.set(0, 0, 0); };
      const out = { flat: !!flat };
      // 1 赤で押す
      setup(1, .3);
      for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) { hold(); g.frameOnce(dt); }
      tap(); g.frameOnce(dt);
      out.red = { last: P.last, log: P.stats.pressLog.at(-1) || null, presses: P.stats.presses };
      for (let i = 0; i < 200 && (A.flying || !c.onGround); i++) g.frameOnce(dt);
      // 2 押さずに噛まれて、2 コマ後に押す
      setup(1, .3);
      { const before = P.stats.biteLog.length;
        for (let i = 0; i < 60; i++) { hold(); g.frameOnce(dt); if (P.stats.biteLog.length > before) break; }
        out.bitten = P.stats.biteLog.length > before;
        g.frameOnce(dt); g.frameOnce(dt); tap(); g.frameOnce(dt);
        out.bite = P.stats.biteLog.at(-1) || null; out.lateLog = P.stats.pressLog.at(-1) || null; out.lateTap = P.stats.lateTap; }
      // 3 追手のいない所の押し
      setup(30, 0); Z.atkT = 0;
      for (let i = 0; i < 5; i++) { hold(); g.frameOnce(dt); }
      { const k = P.stats.pressLog.length, p0 = P.stats.presses; tap(); g.frameOnce(dt); out.quiet = { logged: P.stats.pressLog.length - k, counted: P.stats.presses - p0 }; }
      for (let i = 0; i < 120 && !c.onGround; i++) g.frameOnce(dt);
      // 5 プレイ記録（4 で消す前に）
      setup(1, .3);
      for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) { hold(); g.frameOnce(dt); }
      tap(); g.frameOnce(dt);
      for (let i = 0; i < 200 && (A.flying || !c.onGround); i++) g.frameOnce(dt);
      A.counts.redWhy.test = 1; A.counts.redLog.push({ test: 1 });
      const perf = window.skyPerfTrace?.snapshot?.()?.parry;
      out.perf = perf ? { n: perf.pressLog?.length ?? null, hasCe: (perf.biteLog || []).some(e => 'ce' in e), presses: perf.presses } : null;
      // 4 ランの時計が戻る
      out.beforeRun = { presses: P.stats.presses, log: P.stats.pressLog.length, red: Object.keys(A.counts.redWhy).length };
      s.z.t = 50; g.frameOnce(dt); s.z.t = 0; g.frameOnce(dt);
      out.afterRun = { presses: P.stats.presses, log: P.stats.pressLog.length, bites: P.stats.biteLog.length, parries: P.stats.parries, red: Object.keys(A.counts.redWhy).length, redLog: A.counts.redLog.length };
      return out;
    });
    console.log(JSON.stringify(r, null, 1));
    assert.ok(r.flat, '平らな床の点');
    assert.equal(r.red.last, 'parry', '赤で押して合わせる');
    assert.ok(r.red.log, '赤の押しが明細に残る');
    assert.equal(r.red.log.tier, 'red'); assert.equal(r.red.log.res, 'parry'); assert.equal(r.red.log.g, 1);
    assert.ok(r.red.log.toBite > 0 && r.red.log.toBite <= .16, `噛みつきまでの残り ${r.red.log.toBite}`);
    assert.ok(r.red.log.d > .5 && r.red.log.d < 1.5, `追手の距離 ${r.red.log.d}`);
    assert.ok(r.red.log.lag === null || (r.red.log.lag >= 0 && r.red.log.lag < 2000), `端末の遅れ ${r.red.log.lag}`);
    assert.equal(r.bitten, true, '押さずに噛まれる');
    assert.equal(r.bite.why, 'noPress');
    assert.ok(r.bite.pressAfter > 0 && r.bite.pressAfter < .1, `噛まれた後の押し ${r.bite.pressAfter}`);
    assert.equal(r.lateTap, 1, '噛まれて 0.4 s 以内の押しを数える');
    assert.ok(r.lateLog && r.lateLog.after > 0 && r.lateLog.after < .1, `明細の after ${JSON.stringify(r.lateLog)}`);
    assert.deepEqual(r.quiet, { logged: 0, counted: 1 }, '追手のいない所の押しは数だけ');
    assert.ok(r.perf && r.perf.n >= 1 && r.perf.hasCe === false, `プレイ記録に pressLog（内部の ce は出さない） ${JSON.stringify(r.perf)}`);
    assert.ok(r.beforeRun.presses >= 1 && r.beforeRun.red >= 1, `消す前は数がある ${JSON.stringify(r.beforeRun)}`);
    assert.deepEqual(r.afterRun, { presses: 0, log: 0, bites: 0, parries: 0, red: 0, redLog: 0 }, 'ランの時計が戻ったら 0 から');
    assert.deepEqual(errors.filter(e => !/favicon|Failed to load resource/.test(e)), [], 'ページのエラーなし');
    console.log('parry-press-browser: ok');
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
