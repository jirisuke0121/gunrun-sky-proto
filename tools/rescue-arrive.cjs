// 救済（free-hook.js）は、低い所から押したら本当に高台に着いて、そこに立っていられるか。追手なし・実ゲームの物理。
//   node tools/rescue-arrive.cjs [temple.html|index.html] [出力.json]
// 低い床（2 m 未満、5 m の升に 1 点）に立って救済を押し、4 秒後に 1.5 m 以上高い床に立っていれば「着いた」。
const fs = require('node:fs'); const { open } = require('./temple/harness.cjs');
(async () => { const file = process.argv[2] || 'temple.html', out = process.argv[3];
  const { page, errors, close } = await open({ page: file });
  await page.waitForFunction(() => window.skyRescue);
  const r = await page.evaluate(() => {
    const g = __game, s = __skyInternals, c = g.P, R = window.skyRescue, O = window.SKY_TEMPLE ? SKY_TEMPLE.MAP.origin : null;
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    const N = g.NAV.nodes, seen = new Map(); for (const n of N) { if (n.y > 2 || n.y < -1) continue; const k = Math.floor(n.x / 5) + ',' + Math.floor(n.z / 5); if (!seen.has(k)) seen.set(k, n); }
    const rows = [];
    for (const n of seen.values()) {
      g.GAME.over = false; g.GAME.t = 0; g.GAME.safeT = 0; c.life = 5; g.setMode('play'); clear(); g.GAME.spawnT = g.GAME.surgeT = 1e9; c.state = 'normal'; c.hook = null; c.ledge = null; c.vel.set(0, 0, 0);
      g.placeAt({ x: n.x, y: n.y + 0.02, z: n.z, yaw: 0 }); for (let i = 0; i < 10; i++) { c.invuln = 9; g.advance(1 / 60); }
      R.reset(); const y0 = c.pos.y, at = O ? [+(n.x + O.e).toFixed(1), +(O.n - n.z).toFixed(1), +n.y.toFixed(1)] : [+n.x.toFixed(1), +n.z.toFixed(1), +n.y.toFixed(1)];
      const ok = R.activate(), t = R.last; if (!ok) { rows.push({ at, res: 'none' }); continue; }
      let mx = y0; for (let i = 0; i < 240; i++) { c.invuln = 9; g.advance(1 / 60); mx = Math.max(mx, c.pos.y); }
      const up = c.onGround && c.pos.y >= y0 + 1.5;
      rows.push({ at, res: up ? 'ok' : mx >= t.y - 0.3 ? 'fell' : 'short', target: +t.y.toFixed(1), xz: +t.xz.toFixed(1), end: +c.pos.y.toFixed(1), max: +mx.toFixed(1) });
    }
    return rows; });
  const c = k => r.filter(x => x.res === k).length; console.log(`${file}: ${r.length} か所  着いた ${c('ok')}（${(100 * c('ok') / r.length).toFixed(0)}%）  行き先なし ${c('none')}  届かず ${c('short')}  着いて落ちた ${c('fell')}`);
  const by = {}; for (const x of r) if (x.res === 'short' || x.res === 'fell') by[x.res + ' 目標' + x.target] = (by[x.res + ' 目標' + x.target] || 0) + 1; console.log(JSON.stringify(by), 'errors', errors.slice(0, 2));
  if (out) fs.writeFileSync(out, JSON.stringify(r)); await close();
})().catch(e => { console.error(e); process.exit(1); });
