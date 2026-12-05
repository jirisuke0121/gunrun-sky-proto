// 止まって撃つ（pursuit.cjs の camp と同じ手順）を 1 回だけ回し、追手が倒れた場所・現れた場所を出す。どこから来て撃たれているかを見る。
//   node tools/temple/camp-trace.cjs E,N,H 乱数 [--tv=...]
const { open } = require('./harness.cjs');
const at = process.argv[2].split(',').map(Number), sd = +process.argv[3], tvArg = (process.argv.find(a => a.startsWith('--tv=')) || '').slice(5);
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', query: tvArg ? '&tv=' + tvArg : '' });
  const r = await page.evaluate(({ at, sd }) => {
    const g = __game, c = g.P, T = window.SKY_TEMPLE, M = T.MAP, r1 = v => Math.round(v * 10) / 10, des = p => [r1(p.x + M.origin.e), r1(M.origin.n - p.z), r1(p.y)];
    let v = sd >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    T.startAt = at; g.startGame(); T.startAt = null; Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
    const seen = new Map(), deaths = [], spawns = []; let t = 0;
    for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) { g.advance(1 / 60); t += 1 / 60;
      for (const e of g.zombies) { let q = seen.get(e); if (!q) { seen.set(e, q = { dead: false, from: des(e.pos), t: r1(t) }); spawns.push([q.t, ...q.from]); }
        if (!q.dead && (e.dead || e.remove)) { q.dead = true; deaths.push([r1(t), ...des(e.pos), 'from', ...q.from, e.state || '', e.act ? (e.act.kind || e.act.type || 'act') : '']); } } }
    return { t: r1(t), over: g.GAME.over, deaths, spawns }; }, { at, sd });
  console.log('終了', r.t, r.over); console.log('倒れた（秒, E, N, H, 出現 E N H, 状態）'); for (const d of r.deaths) console.log('  ' + d.join(' '));
  console.log('errors', JSON.stringify(errors.slice(0, 2))); await close();
})().catch(e => { console.error(e); process.exit(1); });
