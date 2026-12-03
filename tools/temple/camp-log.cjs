// 止まって撃つ 1 回を、5 秒ごとに「人の位置・近くの追手の位置」で書き出す（どこで粘れているかを見る）。
// node tools/temple/camp-log.cjs E,N,H 種 [tv]
const { open } = require('./harness.cjs');
(async () => {
  const at = process.argv[2].split(',').map(Number), sd = +process.argv[3] || 1, tv = process.argv[4] || '';
  const { page, errors, close } = await open({ difficulty: 'normal', page: 'temple.html', query: tv ? '&tv=' + tv : '' });
  const log = await page.evaluate(({ at, sd }) => {
    const g = __game, c = g.P, T = window.SKY_TEMPLE, M = T.MAP, r1 = v => Math.round(v * 10) / 10;
    let v = sd >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    T.startAt = at; g.startGame(); T.startAt = null; Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
    const D = p => [r1(p.x + M.origin.e), r1(M.origin.n - p.z), r1(p.y)], out = []; let t = 0;
    for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) { g.advance(1 / 60); t += 1 / 60;
      if (i % 300 === 0) out.push({ t: r1(t), me: D(c.pos), state: c.state, life: c.life, kills: g.stats.kills ?? g.stats.kill, near: g.zombies.filter(e => !e.dead && !e.remove && e.spawnT <= 0 && Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < 9).map(e => D(e.pos).join(',')) }); }
    out.push({ end: r1(g.GAME.t), reason: g.GAME.reason, me: D(c.pos) }); return out;
  }, { at, sd });
  for (const l of log) console.log(JSON.stringify(l)); await close();
})();
