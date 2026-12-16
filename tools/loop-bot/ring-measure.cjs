// 小さい輪の候補を走者に回らせる。docs/LOOP_RUSH_2026-12-16.md 9 章
//   RINGS='[{"c":[-51,4.1,10.5],"R":5,"dir":1}]' PAGE=temple.html node tools/loop-bot/ring-measure.cjs quiet 1 normal
//   （quiet＝追手なし・無敵で 40 秒＝道が回れるか。live＝ふつうの夜で 2 分）。QUERY='&loopRush=0' で先回りなし。PRESS=react で合図を見て押す。
// 候補の中心は `DETOUR=8 PAGE=temple.html node tools/zombie-gaps.cjs` の「同じ高さの隙間が 3 つ以上まとまる所」。
const { open } = require('../temple/harness.cjs');
const [mode, seeds, diff, port] = [process.argv[2] || 'quiet', +process.argv[3] || 1, process.argv[4] || 'normal', +process.argv[5] || 8920];
const RINGS = JSON.parse(process.env.RINGS || '[]');
(async () => {
  const { page, close } = await open({ page: process.env.PAGE || 'temple.html', port, difficulty: diff, query: '&manualFire=1' + (process.env.QUERY || '') });
  await page.addScriptTag({ path: __dirname + '/ring-loop.js' });
  for (const ring of RINGS) for (let k = +process.env.SEED0 || 0; k < (+process.env.SEED0 || 0) + seeds; k++) {
    const r = await page.evaluate(({ mode, k, ring, model, reactMean }) => {
      const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) g.frameOnce(1 / 60);
      LOOP.start(ring);
      const P = window.skyParry; P?.reset?.();
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      let rv = (77 + k * 104729) >>> 0; const rnd = () => ((rv = (Math.imul(rv, 1664525) + 1013904223) >>> 0) / 4294967296);
      const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
      let upAt = -1, lastPress = -9, lastSeq = P?.cueSeq ?? 0, reactAt = -1;
      const press = t => { key('Space', 'keydown'); upAt = t + .05; lastPress = t; };
      window.__keyJump = model === 'none' ? null : () => { if (g.GAME.t - lastPress > .15) press(g.GAME.t); };
      const lifeLog = []; let life = c.life;
      for (let i = 0; i < 60 * (mode === 'quiet' ? 40 : 125) && !g.GAME.over; i++) {
        if (mode === 'quiet') quiet();
        const t = g.GAME.t;
        if (upAt >= 0 && t >= upAt) { key('Space', 'keyup'); upAt = -1; }
        if (model === 'react' && P?.on) { if (P.cueSeq !== lastSeq) { lastSeq = P.cueSeq; if (P.cue && reactAt < 0) reactAt = t + Math.max(.18, Math.min(.55, reactMean + .06 * gauss())); }
          if (reactAt >= 0 && t >= reactAt - 1e-6) { reactAt = -1; if (!(P.coolLeft > 0)) press(t); } }
        LOOP.step(); g.frameOnce(1 / 60);
        if (c.life < life) lifeLog.push(+g.GAME.t.toFixed(1)); life = c.life;
      }
      key('Space', 'keyup');
      const cr = window.skyCampRush?.stats || {};
      return { ring, k, ...LOOP.state, t: +g.GAME.t.toFixed(1), over: g.GAME.over, lives: c.life, bites: lifeLog, parries: P?.stats?.parries || 0,
        rush: { waves: cr.waves, returns: cr.returns, loops: cr.loops, loopDrops: cr.loopDrops, first: cr.loopFirst } };
    }, { mode, k, ring, model: process.env.PRESS || 'none', reactMean: +process.env.REACT || .3 });
    console.log(JSON.stringify(r));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
