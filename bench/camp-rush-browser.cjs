// node bench/camp-rush-browser.cjs — 居座りの対策（camp-rush.js）を実ゲームで確かめる。docs/MAP_WIDE_2026-12-07.md 9 章
// 1 フレームは実機と同じ g.frameOnce（進行＋カメラ。描画だけ空にする）。g.advance だけだと自動射撃が撃たれない。
const assert = require('assert');
const { open } = require('../tools/temple/harness.cjs');
const SEEDS = +(process.env.CAMP_SEEDS || 4);
const run = async (page, at, seeds, mover) => page.evaluate(({ at, seeds, mover }) => {
  const g = __game, c = g.P, out = [];
  const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  for (let k = 0; k < seeds; k++) {
    let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
    g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
    let most = 0, cap = -99;
    for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) {
      g.frameOnce(1 / 60);
      // 動く人：8 秒ごとに 2 つの屋上（6 m より離れている）を行き来する
      if (mover && i % 480 === 479) { const to = (i / 480 | 0) % 2 ? mover[0] : mover[1]; g.placeAt({ x: to[0], y: to[1] + .02, z: to[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos); c.life = 99; }
      if (mover) c.life = 99;
      // 上限（その時刻の同時に出る数）をどれだけ超えたか。大物・追跡者は上限の外なので数えない。
      const alive = g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker).length;
      most = Math.max(most, alive); cap = Math.max(cap, alive - window.skyChallenge.cap(0));
    }
    out.push({ t: Math.round(g.GAME.t * 10) / 10, most, over: cap, ...window.skyCampRush.stats });
  }
  return { out, off: window.skyCampRush.off };
}, { at, seeds, mover });
(async () => {
  // 1) 旧市街：高い柱の頭（前は止まって撃つだけで 2 分持った）で、居座ると近くに追手が降りてきて 2 分は持たない
  let h = await open({ page: 'index.html', port: 8891, difficulty: 'normal' });
  const pillar = [-45, 13.5, -2];
  const camp = await run(h.page, pillar, SEEDS);
  console.log('柱の頭', JSON.stringify(camp.out));
  assert.ok(camp.out.every(r => r.t < 119), '柱の頭で止まって撃つ：2 分は持たない');
  assert.ok(camp.out.every(r => r.waves >= 1 && r.drops >= 1), '居座ると追手が降りてくる');
  assert.ok(camp.out.every(r => r.over <= 0), '追手の数は上限を超えない');
  // 2) 動いている人には何も起きない
  const mover = await run(h.page, [0, 8, 0], 1, [[0, 8, 0], [-10, 8, 8]]);
  console.log('行き来する人', JSON.stringify(mover.out));
  assert.ok(mover.out.every(r => r.waves === 0 && r.dwellMax < 15), '8 秒ごとに動く人は居座りにならない');
  assert.deepStrictEqual(h.errors, []);
  await h.close();
  // 3) ?campRush=0 で外れる
  h = await open({ page: 'index.html', port: 8891, query: '&campRush=0', difficulty: 'normal' });
  const off = await run(h.page, pillar, 1);
  console.log('?campRush=0', JSON.stringify(off.out));
  assert.ok(off.off && off.out[0].waves === 0, '?campRush=0 で外れる');
  await h.close();
  // 4) 寺：同じ決まりが動く（どこでも、居座れば降りてくる）
  h = await open({ page: 'temple.html', port: 8891, difficulty: 'normal' });
  const start = await h.page.evaluate(() => [__game.P.pos.x, __game.P.pos.y, __game.P.pos.z]);
  const temple = await run(h.page, start, 2);
  console.log('寺の開始位置', JSON.stringify(temple.out));
  assert.ok(temple.out.every(r => r.t < 119 && (r.waves >= 1 || r.t < 16)), '寺：居座ると追手が降りてくる');
  assert.ok(temple.out.every(r => r.over <= 0), '寺：追手の数は上限を超えない');
  assert.deepStrictEqual(h.errors, []);
  await h.close();
  // 5) 戻りの先回り（12/13、docs/RETURN_RUSH_2026-12-13.md）：旧市街の地面 → フックで中央の屋上（追手は大回り）。
  //    1 回めは何も起きない／離れて 40 秒以内に同じ近道で戻ると、そばに追手が降りてくる（数は上限を超えない）／?returnRush=0 で外れる
  const hookTwice = async (page, gapSeconds) => page.evaluate(gap => {
    const g = __game, c = g.P, S = window.skyCampRush.stats; const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
    let v = 4242 >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
    const safe = () => { c.invuln = g.time + 99; c.life = 5; };
    for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > .5); i++) { safe(); g.frameOnce(1 / 60); }
    const a = g.HOOKS.reduce((b, h) => Math.hypot(h[0] + 13.6, h[1] - 9.6, h[2] - 8) < Math.hypot(b[0] + 13.6, b[1] - 9.6, b[2] - 8) ? h : b);
    const yawTo = (x, z) => Math.atan2(-(x - c.pos.x), -(z - c.pos.z));
    const hook = () => {            // 地面の (-18.7, 0, -5.2) からフック → 屋上の (-11, 8, 7) へ歩いて着く
      g.placeAt({ x: -18.7, y: .02, z: -5.2, yaw: 0 }); c.vel.set(0, 0, 0); c.hookCD = 0;
      for (let i = 0; i < 20; i++) { safe(); g.frameOnce(1 / 60); }      // 床に立つまで待つ（近道の「離れた所」は、最後に床にいた点）
      let went = false;
      for (let i = 0; i < 60 * 6; i++) {
        safe();
        if (c.state === 'hook') went = true;
        if (!went) { g.keys.KeyW = false; c.yaw = yawTo(a[0], a[2]); c.pitch = Math.atan2(a[1] - c.pos.y - 1.6, Math.hypot(a[0] - c.pos.x, a[2] - c.pos.z)) * .8; if (i % 20 === 2) { c.hookPick = a; c.hookPressed = true; } }
        else if (c.state !== 'hook') { c.yaw = yawTo(-11, 7); g.keys.KeyW = Math.hypot(-11 - c.pos.x, 7 - c.pos.z) > .8; }
        g.frameOnce(1 / 60);
        if (went && c.onGround && c.pos.y > 7.5 && c.state === 'normal' && !g.keys.KeyW) break;
      }
      g.keys.KeyW = false;
      for (let i = 0; i < 90; i++) { safe(); g.frameOnce(1 / 60); }      // 着いた後、道のりの場の更新と追手の落下を待つ
      return [c.pos.x, c.pos.y, c.pos.z].map(n => Math.round(n * 10) / 10);
    };
    const first = hook(), afterFirst = { shortcuts: S.shortcuts, returns: S.returns, drops: S.returnDrops };
    // 離れる：東の屋上（30 m 先）に置いて待つ
    g.placeAt({ x: 12, y: 8.02, z: 2, yaw: 0 }); c.vel.set(0, 0, 0);
    for (let i = 0; i < 60 * gap; i++) { safe(); if (i % 300 === 299) g.placeAt({ x: i % 600 === 599 ? 12 : 2, y: 8.02, z: 2, yaw: 0 }); g.frameOnce(1 / 60); }   // 居座りにならないよう 5 秒ごとに動く
    const second = hook();
    let over = -99, near = 99; const alive = g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker);
    over = alive.length - window.skyChallenge.cap(0);
    for (const e of alive) if (e.born === 'camp') near = Math.min(near, Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z));
    return { first, second, afterFirst, shortcuts: S.shortcuts, returns: S.returns, drops: S.returnDrops, miss: S.returnMiss, over, near: Math.round(near * 10) / 10, log: S.returnLog, off: window.skyCampRush.returnOff };
  }, gapSeconds);
  h = await open({ page: 'index.html', port: 8891, difficulty: 'normal' });
  const back = await hookTwice(h.page, 12);
  console.log('戻り（12 秒あけて同じフック）', JSON.stringify(back));
  assert.ok(back.first[1] > 7.5 && back.second[1] > 7.5, 'フックで屋上に着いた');
  assert.deepStrictEqual(back.afterFirst, { shortcuts: 1, returns: 0, drops: 0 }, '1 回めは近道に数えるだけで、何も起きない');
  assert.ok(back.shortcuts === 2 && back.returns === 1 && back.drops >= 1, '離れて戻ると、追手が降りてくる');
  assert.ok(back.over <= 0, '追手の数は上限を超えない');
  const forgot = await hookTwice(h.page, 45);
  console.log('45 秒あけた', JSON.stringify({ shortcuts: forgot.shortcuts, returns: forgot.returns, drops: forgot.drops }));
  assert.ok(forgot.shortcuts === 2 && forgot.returns === 0 && forgot.drops === 0, '40 秒たてば忘れる');
  assert.deepStrictEqual(h.errors, []);
  await h.close();
  h = await open({ page: 'index.html', port: 8891, query: '&returnRush=0', difficulty: 'normal' });
  const noReturn = await hookTwice(h.page, 12);
  assert.ok(noReturn.off && noReturn.shortcuts === 0 && noReturn.returns === 0 && noReturn.drops === 0, '?returnRush=0 で外れる');
  await h.close();
  // 6) 大きい一周の先回り（12/28、docs/BIG_LAP_2026-12-28.md）：公開中の町を回り続ける（橋 → 北の通り → 谷 → 中央屋上。本物の入力で 6 m/s、1 周 約 30〜37 秒。噛まれても倒れない）。
  //    1 周めは何も起きない・2 周めに入ってから行く手に降りてくる・数は上限を超えない・人から 6 m 以内には落ちない／?bigLap=0 で外れる
  //    12/30 まで、走者は体の位置を直に動かしていて、1 周 15 秒＝人の倍近い速さだった。本物の速さにすると、噛まれる・降りる間の途切れで、出る時刻が回ごとに変わる（16 通りのうち 15 通りで出て、最初は 44〜74 秒）ので、乱数を替えて 4 回まで試し、2 回出ることを見る。
  const laps = (page, seed) => page.evaluate(seed => { const g = __game, c = g.P, S = window.skyCampRush.stats, r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
    let v = seed; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
    for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
    g.placeAt({ x: 10, y: 8, z: -6, yaw: 0 }); LOOP.start(0); let over = -99, near = 99, seen = 0, lapEnd = 0, run = 0, was = c.pos.clone(); const t0 = g.GAME.t;   // lapEnd：6 区間（3 か所の行きと戻り）＝1 周めの終わり
    for (let i = 0; i < 60 * 108 && !g.GAME.over; i++) { c.life = 99; LOOP.step(); g.frameOnce(1 / 60); if (!lapEnd) { run += Math.hypot(c.pos.x - was.x, c.pos.z - was.z); if (LOOP.state.log.length >= 6) lapEnd = g.GAME.t; } was.copy(c.pos); over = Math.max(over, g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker).length - window.skyChallenge.cap(0));
      for (; seen < S.lapLog.length; seen++) for (const q of S.lapLog[seen].to) near = Math.min(near, Math.hypot(q[0] - S.lapLog[seen].at[0], q[2] - S.lapLog[seen].at[2])); }
    return { seed, t: +g.GAME.t.toFixed(1), laps: S.laps, drops: S.lapDrops, first: S.lapFirst, max: S.lapMax, loops: S.loops, lapEnd: +lapEnd.toFixed(1), speed: +(run / (lapEnd - t0)).toFixed(1), warps: LOOP.state.warps, over, near: +near.toFixed(1), off: window.skyCampRush.bigOff }; }, seed);
  for (const q of ['', '&bigLap=0']) {
    h = await open({ page: 'index.html', port: 8891, query: '&manualFire=1' + q, difficulty: 'normal' });
    await h.page.evaluate(() => { window.__WEST = 'bridge+north+valley:0:walk'; });
    for (const f of ['tools/wall-kicks/run.js', 'tools/loop-bot/drive.js', 'tools/loop-bot/wall-kicks.js']) await h.page.addScriptTag({ path: require('path').join(__dirname, '..', f) });
    let hit = 0; const all = [];
    for (const seed of q ? [4242] : [4242, 1, 2, 3]) {
      const lap = await laps(h.page, seed); all.push(lap); console.log('町の一周' + q, JSON.stringify(lap));
      assert.ok(lap.lapEnd > 20 && lap.lapEnd < 45 && lap.speed < 7 && lap.warps <= 2, '走者が町を回っていない（立ち往生・人より速い） ' + JSON.stringify(lap));
      if (q) { assert.ok(lap.off && lap.laps === 0, '?bigLap=0 で外れる'); break; }
      assert.ok(lap.over <= 0, '追手の数は上限を超えない'); if (lap.laps) { assert.ok(lap.first > lap.lapEnd, '1 周めは何も起きない ' + JSON.stringify([lap.first, lap.lapEnd])); assert.ok(lap.near >= 5.9, '人のすぐそばには落ちない ' + lap.near); }
      if (lap.laps >= 2 && lap.drops >= 2 && ++hit >= 2) break;
    }
    if (!q) assert.ok(hit >= 2, '回り続けると、行く手に降りてくる ' + JSON.stringify(all));
    assert.deepStrictEqual(h.errors, []); await h.close();
  }
  console.log('PASS camp-rush-browser');
})().catch(e => { console.error(e); process.exit(1); });
