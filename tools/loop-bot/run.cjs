// ループの走者を実ゲームで回す。docs/LOOP_BOT_2026-12-13.md
//   node tools/loop-bot/run.cjs tools/loop-bot/old-town-east.js live 8 normal            （旧市街。START の既定＝鉄棒④の手前から）
//   PAGE=temple.html START='[46.8,9.25,-22.8,3]' node tools/loop-bot/run.cjs tools/loop-bot/temple-summit.js live 8 hard
//   QUERY='&returnRush=0' で戻りの先回りなし、SEED0=8 で乱数の 9 回めから。出力の rush＝近道・戻り・落とした数、respite＝落としてから追手が 1.6 m に来るまで
//   2 つめの引数：quiet＝追手なし・無敵（道が通るかを見る）／live＝ふつうの夜。走者は撃たない・かわさない（手動射撃 ?manualFire=1）。
const fs = require('fs');
const { open } = require('../temple/harness.cjs');
const [script, mode, seeds, diff, port] = [process.argv[2], process.argv[3] || 'quiet', +process.argv[4] || 1, process.argv[5] || 'normal', +process.argv[6] || 8900];
(async () => {
  const PAGE = process.env.PAGE || 'index.html', START = JSON.parse(process.env.START || '[20.25,5.72,3,1]');
  const { page, close } = await open({ page: PAGE, port, difficulty: diff, query: '&manualFire=1' + (process.env.QUERY || '') });
  const SEED0 = +process.env.SEED0 || 0;
  if (process.env.DIVE) await page.evaluate(v => { window.__DIVE_X = +v; }, process.env.DIVE);   // town-dive.js：折り返す x
  if (process.env.TO) await page.evaluate(v => { window.__WEST = v; }, process.env.TO);   // town-west.js：乗り直す所
  if (process.env.LATE) await page.evaluate(() => { window.__LATE = true; });   // 壁に付いてから押す（12/31：途中で蹴る人。wall-kicks.js・valley.js）
  if (process.env.SLOW) await page.evaluate(() => { window.__SLOW = true; });
  await page.addScriptTag({ path: require('path').join(__dirname, 'drive.js') });   // 戻りの走り（LOOP_DRIVE）
  for (const p of (process.env.PRE || '').split(',').filter(Boolean)) await page.addScriptTag({ path: p });   // 先に読む走者の部品（wall-kicks.js。コンマで並べる）
  await page.addScriptTag({ path: script });
  const res = [];
  for (let k = SEED0; k < SEED0 + seeds; k++) {
    const r = await page.evaluate(({ mode, k, START }) => {
      const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false }); window.__returnDebug = [];
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      // 開幕の滑空が終わるまで進める
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) g.frameOnce(1 / 60);
      g.placeAt({ x: START[0], y: START[1], z: START[2], yaw: 0 }); c.vel.set(0, 0, 0);
      LOOP.start(START[3]);   // 鉄棒④の手前から
      const lifeLog = []; let life = c.life, minGap = 99;
      const respite = []; let dropsSeen = 0, dropT = null;   // 戻りで落とされてから、追手が 1.6 m 以内に来るまでの秒
      const t0 = g.GAME.t;
      for (let i = 0; i < 60 * (mode === 'quiet' ? 90 : 125) && !g.GAME.over; i++) {
        if (mode === 'quiet') quiet();
        LOOP.step(); g.frameOnce(1 / 60);
        if (c.life < life) lifeLog.push({ t: +g.GAME.t.toFixed(1), leg: LOOP.state.leg, at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) }); life = c.life;
        const cr0 = window.skyCampRush?.stats;
        if (cr0 && cr0.returnDrops > dropsSeen) { dropsSeen = cr0.returnDrops; if (dropT === null) dropT = g.GAME.t; }
        if (dropT !== null) { let near = 99; for (const e of g.zombies) if (!e.dead && !e.remove) near = Math.min(near, Math.hypot(e.pos.x - c.pos.x, e.pos.y - c.pos.y, e.pos.z - c.pos.z)); if (near < 1.6 || g.GAME.t - dropT > 12) { respite.push(+(g.GAME.t - dropT).toFixed(1)); dropT = null; } }
        if (LOOP.state.fail && mode === 'quiet') break;
      }
      const cr = window.skyCampRush?.stats || {};
      return { ...LOOP.state, t: +g.GAME.t.toFixed(1), over: g.GAME.over, reason: g.GAME.reason || null, lifeLog, lives: c.life,
        respite, rush: { shortcuts: cr.shortcuts, returns: cr.returns, returnDrops: cr.returnDrops, returnMiss: cr.returnMiss, waves: cr.waves, loops: cr.loops, loopDrops: cr.loopDrops, laps: cr.laps, lapDrops: cr.lapDrops, lapMiss: cr.lapMiss, lapFirst: cr.lapFirst, lapMax: cr.lapMax, log: cr.returnLog }, arrivals: window.__returnDebug };
    }, { mode, k, START });
    res.push(r); console.log(JSON.stringify(r));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
