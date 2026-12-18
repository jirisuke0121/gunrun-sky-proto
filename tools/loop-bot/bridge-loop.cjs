// 橋の輪（old-town-bridge.js）を実ゲームで回す。docs/COMBO_PLAN_2026-12-17.md 12 章
//   node tools/loop-bot/bridge-loop.cjs <tower|outer|mini|minitower> <quiet|live> [回数 8] [難易度 normal] [port]     OUT=… SEED0=… QUERY=…
// tower＝橋の端（x 33.5）で押して塔に着く／outer＝橋の中ほど（x 27）で押して塔を飛び越え、外周 → 北の階段 → 塔。
// mini＝飛び越え → 外周 → 北の階段 → 塔 → 橋へ歩いて戻る（東だけの小さい輪）／minitower＝端で押して塔 → 橋へ歩いて戻る（対照）。
// quiet＝追手なし（道が通るか）。live＝ふつうの夜。走者は撃たない・かわさない。最初に橋の西へ置いた後は、置き直し・無敵・フックの待ちの短縮をしない（quiet も無敵にしない）。
// 同じ番号の回は同じ乱数。出力：持った秒・周・噛まれた所・落下・止まっていた秒・いちばん近づいた追手・舵が切れた所（fail）。
const fs = require('fs'); const { open } = require('../temple/harness.cjs');
const [arm, mode, seeds, diff, port] = [process.argv[2] || 'tower', process.argv[3] || 'quiet', +process.argv[4] || 8, process.argv[5] || 'normal', +process.argv[6] || 8930];
(async () => {
  const SEED0 = +process.env.SEED0 || 0, res = [];
  for (let k = SEED0; k < SEED0 + seeds; k++) {   // 1 回ごとに開き直す（続けて回すとメモリで落ちる・前の回の状態を持ち越さない）
    const { page, close } = await open({ page: 'index.html', port, difficulty: diff, query: '&manualFire=1' + (process.env.QUERY || '') });
    await page.addScriptTag({ path: __dirname + '/old-town-bridge.js' });
    const r = await page.evaluate(({ mode, k, arm, secs }) => {
      const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      window.__PRESSX = arm === 'tower' || arm === 'minitower' ? 33.5 : 27; window.__MINI = arm.startsWith('mini');
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) g.frameOnce(1 / 60);
      g.placeAt({ x: 19, y: 12.02, z: -3.6, yaw: -Math.PI / 2 }); c.vel.set(0, 0, 0);
      LOOP.start(1);
      const bites = []; let life = c.life, minGap = 99, stop = 0, falls0 = g.stats.falls || 0, near2 = 0, lapT = [], laps = 0, t0 = g.GAME.t, lastLap = g.GAME.t, gapSum = 0, n = 0;
      for (let i = 0; i < 60 * secs && !g.GAME.over; i++) {
        if (mode === 'quiet') { g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const z of g.zombies) { z.dead = true; z.remove = true; } }
        LOOP.step(); g.frameOnce(1 / 60);
        const S = LOOP.state;
        if (c.life < life) bites.push({ t: +g.GAME.t.toFixed(1), leg: S.leg, at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) }); life = c.life;
        if (S.laps > laps) { laps = S.laps; lapT.push(+(g.GAME.t - lastLap).toFixed(1)); lastLap = g.GAME.t; }
        let near = 99; for (const e of g.zombies) if (!e.dead && !e.remove) near = Math.min(near, Math.hypot(e.pos.x - c.pos.x, e.pos.y - c.pos.y, e.pos.z - c.pos.z));
        minGap = Math.min(minGap, near); gapSum += Math.min(near, 30); n++; if (near < 2) near2++;
        if (c.onGround && c.state === 'normal' && Math.hypot(c.vel.x, c.vel.z) < 1) stop++;
        if (S.fail) break;
      }
      const S = LOOP.state, cr = window.skyCampRush?.stats || {};
      return { arm, seed: k, t: +(g.GAME.t - t0).toFixed(1), over: g.GAME.over, reason: g.GAME.reason || null, lives: c.life, laps: S.laps, lapT, leg: S.leg, fail: S.fail, bites, falls: (g.stats.falls || 0) - falls0,
        stop: +(stop / 60).toFixed(1), minGap: +minGap.toFixed(1), meanGap: +(gapSum / Math.max(1, n)).toFixed(1), near2: +(near2 / 60).toFixed(1),
        lands: S.ev.filter(e => e.k === 'land').map(e => e.area), waited: S.ev.filter(e => e.k === 'press').map(e => e.waited), pressX: S.ev.filter(e => e.k === 'press').map(e => e.x),
        rush: { camp: cr.waves, returns: cr.returns, returnDrops: cr.returnDrops, loops: cr.loops, loopDrops: cr.loopDrops }, log: S.log, dbg: S.dbg };
    }, { mode, k, arm, secs: mode === 'quiet' ? 75 : 125 });
    res.push(r); const { log, dbg, ...short } = r; console.log(JSON.stringify(short));
    fs.writeFileSync(process.env.OUT || `/tmp/bridge-loop-${arm}-${mode}.json`, JSON.stringify(res));
    await close();
  }
})().catch(e => { console.error(e); process.exit(1); });
