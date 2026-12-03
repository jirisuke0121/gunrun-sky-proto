const { open } = require('./harness.cjs');
(async () => {
  const { page, errors, close } = await open({});
  const info = await page.evaluate(() => {
    const g = __game, s = __skyInternals, N = g.NAV;
    const kinds = {};
    for (const e of N.E) { if (!e) continue; const k = e.kind; const r = kinds[k] || (kinds[k] = { n: 0, climbMax: 0, fallMax: 0, lenMax: 0, climbMin: 9 }); r.n++; r.climbMax = Math.max(r.climbMax, e.climb || 0); r.climbMin = Math.min(r.climbMin, e.climb || 0); r.fallMax = Math.max(r.fallMax, e.fall || 0); r.lenMax = Math.max(r.lenMax, e.len || 0); }
    const byY = {}; for (const n of N.nodes) { const y = n.y.toFixed(1); byY[y] = (byY[y] || 0) + 1; }
    const t0 = performance.now(); for (let i = 0; i < 600; i++) g.advance(1 / 60); const ms = performance.now() - t0;
    return { kinds, byY, advanceMsPer600: ms, zombies: g.zombies.length, t: g.GAME.t, life: g.P.life, buildMs: N.buildMs,
      zkeys: g.zombies[0] ? Object.keys(g.zombies[0]).slice(0, 70) : null, Skeys: Object.keys(g.S).slice(0, 5), GAME: Object.keys(g.GAME) };
  });
  console.log(JSON.stringify(info)); console.log('errors', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
