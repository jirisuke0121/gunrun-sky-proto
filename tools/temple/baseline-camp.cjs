// 比較用：既存マップ（旧市街 index.html / 渓谷 canyon.html）の開始位置で、止まって自動で撃つだけの人が終了するまでの秒。
//   node tools/temple/baseline-camp.cjs --page=index.html --diff=easy --seeds=11,22,33
const { open } = require('./harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
(async () => {
  const { page, errors, close } = await open({ difficulty: arg('diff', 'easy'), page: arg('page', 'index.html') });
  const runs = await page.evaluate(async ({ seeds }) => {
    const g = __game, c = g.P, r1 = v => Math.round(v * 10) / 10, out = [];
    for (const sd of seeds) {
      let v = sd >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
      const life0 = c.life, p0 = c.pos.clone(); let firstHit = null, drift = 0, t = 0;
      for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) { g.advance(1 / 60); t += 1 / 60; if (firstHit === null && c.life < life0) firstHit = r1(t); drift = Math.max(drift, Math.hypot(c.pos.x - p0.x, c.pos.z - p0.z)); }
      out.push({ seed: sd, t: r1(g.GAME.t), firstHit, life: c.life, drift: r1(drift), at: [r1(p0.x), r1(p0.y), r1(p0.z)] });
    }
    return out;
  }, { seeds: arg('seeds', '11,22,33').split(',').map(Number) });
  console.log(arg('page', 'index.html'), arg('diff', 'easy'), runs.map(r => `${r.t}秒(初被弾${r.firstHit ?? '-'} 残${r.life} 動${r.drift} 開始${r.at})`).join(' / '), JSON.stringify(errors).slice(0, 200));
  await close();
})();
