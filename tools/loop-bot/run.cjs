// ループの走者を実ゲームで回す。docs/LOOP_BOT_2026-12-13.md
//   node tools/loop-bot/run.cjs tools/loop-bot/old-town-east.js live 8 normal            （旧市街。START の既定＝鉄棒④の手前から）
//   PAGE=temple.html START='[46.8,9.25,-22.8,3]' node tools/loop-bot/run.cjs tools/loop-bot/temple-summit.js live 8 hard
//   2 つめの引数：quiet＝追手なし・無敵（道が通るかを見る）／live＝ふつうの夜。走者は撃たない・かわさない（手動射撃 ?manualFire=1）。
const fs = require('fs');
const { open } = require('../temple/harness.cjs');
const [script, mode, seeds, diff, port] = [process.argv[2], process.argv[3] || 'quiet', +process.argv[4] || 1, process.argv[5] || 'normal', +process.argv[6] || 8900];
(async () => {
  const PAGE = process.env.PAGE || 'index.html', START = JSON.parse(process.env.START || '[20.25,5.72,3,1]');
  const { page, close } = await open({ page: PAGE, port, difficulty: diff, query: '&manualFire=1' });
  await page.addScriptTag({ path: script });
  const res = [];
  for (let k = 0; k < seeds; k++) {
    const r = await page.evaluate(({ mode, k, START }) => {
      const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      // 開幕の滑空が終わるまで進める
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) g.frameOnce(1 / 60);
      g.placeAt({ x: START[0], y: START[1], z: START[2], yaw: 0 }); c.vel.set(0, 0, 0);
      LOOP.start(START[3]);   // 鉄棒④の手前から
      const lifeLog = []; let life = c.life, minGap = 99;
      const t0 = g.GAME.t;
      for (let i = 0; i < 60 * (mode === 'quiet' ? 90 : 125) && !g.GAME.over; i++) {
        if (mode === 'quiet') quiet();
        LOOP.step(); g.frameOnce(1 / 60);
        if (c.life < life) lifeLog.push({ t: +g.GAME.t.toFixed(1), leg: LOOP.state.leg, at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) }); life = c.life;
        if (LOOP.state.fail && mode === 'quiet') break;
      }
      return { ...LOOP.state, t: +g.GAME.t.toFixed(1), over: g.GAME.over, reason: g.GAME.reason || null, lifeLog, lives: c.life };
    }, { mode, k, START });
    res.push(r); console.log(JSON.stringify(r));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
