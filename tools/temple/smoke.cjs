const { open } = require('./harness.cjs');
(async () => {
  const t0 = Date.now();
  const { page, errors, close } = await open({});
  const info = await page.evaluate(() => {
    const g = __game, s = __skyInternals;
    return { mode: g.mode, solids: s.jn.length, nodes: g.NAV.nodes.length, edges: g.NAV.E.filter(Boolean).length,
      player: [g.P.pos.x, g.P.pos.y, g.P.pos.z].map(v => +v.toFixed(2)), ladders: s.mo?.length, zips: s.$a?.length, hooks: s.us?.length,
      keys: Object.keys(g).slice(0, 80), skeys: Object.keys(s).slice(0, 120), zombies: g.zombies.length };
  });
  console.log(JSON.stringify(info, null, 1)); console.log('errors', errors.slice(0, 8)); console.log('ms', Date.now() - t0);
  await page.screenshot({ path: '/home/claude/work/smoke.png' });
  await close();
})().catch(e => { console.error(e); process.exit(1); });
