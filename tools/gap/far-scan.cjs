// 広い隙間・高台の決め技（`?gapFar=1`、docs/GAP_FAR_2026-12-26.md）を、町ぜんたいで実際に押して跳ばせる。
//   node tools/gap/far-scan.cjs <出力.json> [index.html|temple.html]     STILL=1：縁で止まったまま、倒し切って押す
// 経路の点 × 16 方向から、走って来たことにして押す → 決めた床に着いたか・着いた所で体が壁に入っていないか・その後 0.8 秒倒し続けて落ちないか・仕掛けに入らないか。
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path'); const [out, file = 'index.html'] = process.argv.slice(2), STILL = process.env.STILL === '1', PER = 1100;
(async () => {
  const rows = [], errs = []; let total = 1;
  for (let from = 0; from < total; from += PER) {
    const { page, errors, close } = await open({ page: file, port: +process.env.PORT || 8866, difficulty: 'normal', query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0&fallSave=0&help=0&autoDodge=0&gapFar=1' });
    await page.addScriptTag({ path: path.join(__dirname, '../vault/runner.js') });
    const r = await page.evaluate(([from, per, still]) => {
      const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault, U = I.U, N = g.NAV.nodes, res = [], list = []; I.Ut.ctx = null; const seen = new Set();   // 計画を全部見てから走らせる（走らせた後は、前の走りの入力の向きが残る）
      for (let id = from; id < Math.min(N.length, from + per); id++) for (let q = 0; q < 16; q++) {
        const n = N[id], a = q * Math.PI / 8, d = [Math.sin(a), Math.cos(a)]; let edge = null; for (let s = .1; s <= 2.2; s += .1) if (F.world.top(n.x + d[0] * s, n.z + d[1] * s, n.y - .35, n.y + .3) === null) { edge = s; break; } if (edge === null || still && edge > 1.6) continue;
        // 計画だけ先に見る（軽い）：同じ所・同じ技は 1 回
        F.reset(); c.pos.set(n.x, n.y + .001, n.z); c.onGround = true; c.state = 'normal'; c.h = 1.75; c.vel.set(d[0] * 6, 0, d[1] * 6); let p = F.lookGap(true); if (p.why === 'wait') p = p.plan; if (p.why || !p.wide && !p.plunge) continue;
        const key = [p.kind, q >> 1, Math.round(p.x / 1.5), Math.round(p.y), Math.round(p.z / 1.5), Math.round(p.from.x / 1.5), Math.round(p.from.z / 1.5)].join(); if (seen.has(key)) continue; seen.add(key); list.push({ id, q, n, d, edge, p });
      }
      for (const { id, q, n, d, edge, p } of list) {
        VAULT.start({ from: [n.x, n.y, n.z], dir: d, edge, sec: 9 }, { press: -1, fast: true }); const falls = g.stats.falls || 0, tr = g.stats.gapTricks || 0; let bad = 0, k0 = -1, land = null, seenSt = new Set(), fallY = 0;
        if (still) { for (let k = 0; k < 40; k++) VAULT.one(false); } else c.vel.set(d[0] * 6, 0, d[1] * 6);
        c.jumpBuf = U.jumpBuffer || .15;
        for (let k = 0; k < 240; k++) { VAULT.one(false); if (k0 < 0 && (g.stats.gapTricks || 0) > tr) { k0 = k; } const L = F.last;
          if (k0 >= 0 && !F.active && !land) land = { x: c.pos.x, y: c.pos.y, z: c.pos.z, k, off: Math.hypot(c.pos.x - L.to.x, c.pos.z - L.to.z), embed: !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .26, 1.5) };
          if (land) { if (c.state !== 'normal') seenSt.add(c.state); if (c.state === 'normal' && k - land.k <= 6 && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .26, 1.5)) bad++; fallY = Math.max(fallY, land.y - c.pos.y); if (k - land.k > 48) break; } if (k0 < 0 && k > 45) break; }
        res.push({ id, q, kind: F.last && k0 >= 0 ? F.last.kind : null, plan: p.kind, wide: !!p.wide, gap: +p.gapW.toFixed(2), drop: +p.drop.toFixed(2), T: +p.T.toFixed(2), from: [n.x, n.y, n.z], land: land && [land.x, land.y, land.z].map(v => +v.toFixed(2)), off: land && +land.off.toFixed(2), embed: land?.embed || bad > 0, falls: (g.stats.falls || 0) - falls, after: +fallY.toFixed(1), st: [...seenSt].join('+'), why: F.gapWhy });
      }
      return { n: N.length, res };
    }, [from, PER, STILL]);
    total = r.n; rows.push(...r.res); errs.push(...errors.filter(e => !/ERR_|Failed|403/.test(e))); await close();
  }
  fs.writeFileSync(out, JSON.stringify(rows)); const by = f => rows.filter(f).length;
  console.log(file, STILL ? '止まって' : '走って', '試した', rows.length, '出た', by(r => r.kind), '広い隙間', by(r => r.wide && r.kind), '高台', by(r => !r.wide && r.kind), '決めた所に着かない', by(r => r.kind && !(r.off < .3)), 'めり込み', by(r => r.embed), '落下', by(r => r.falls), '着いた後に 1.5 m より落ちた', by(r => r.after > 1.5), '仕掛け・よじ登り', by(r => r.st), errs.slice(0, 2));
})().catch(e => { console.error(e); process.exit(1); });
