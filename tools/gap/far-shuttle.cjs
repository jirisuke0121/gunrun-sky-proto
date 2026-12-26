// 広い隙間の決め技（`?gapFar=1`、docs/GAP_FAR_2026-12-26.md）で 2 つの足場を往復するだけの走者。追手ありで何秒持つか・2 分持つ回があるかを見る。
//   node tools/gap/far-shuttle.cjs <index.html|temple.html> <難易度> <乱数の数> [corner|auto:<上位いくつ>]
//   MODE=loop（止まらず往復。既定）／wait（追手が 4.5 m に来るまで待ってから跳ぶ＝一番ずるい使い方）   NOZ=1：追手の跳びの辺を使えなくする（表が無かったらどうなるかを見る）
const { open } = require('../temple/harness.cjs'); const [file = 'index.html', diff = 'hard', seeds = 8, what = 'corner'] = process.argv.slice(2), MODE = process.env.MODE || 'loop', NOZ = process.env.NOZ === '1';
(async () => {
  const start = async () => { const s = await open({ page: file, port: +process.env.PORT || 8884, difficulty: diff, query: '&paraglider=0&manualFire=1&gapFar=1' + (process.env.QUERY || '') }); if (NOZ) { await s.page.addInitScript(() => { window.skyGapFarPairs = []; }); await s.page.reload(); await s.page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyStartReadiness?.ready); await s.page.evaluate(d => { document.querySelector(`[data-difficulty=${d}]`)?.click(); document.querySelector('#bStart')?.click(); }, diff); await s.page.waitForFunction(() => __game.mode === 'play'); await s.page.evaluate(() => { skyGapFar.linked = () => true; }); } return s; };
  let s = await start(), list;
  if (what === 'corner') list = [[[13, 8, -13], [20, 8.6, -16]]];
  else list = await s.page.evaluate(n => {   // 行きも帰りも広い隙間で渡れる足場の組を、離れた所から選ぶ
    const L = skyGapFar.live, out = []; for (const p of L) { const back = L.filter(q => Math.hypot(q[0] - p[3], q[2] - p[5]) < 2.6 && Math.abs(q[1] - p[4]) < .5 && Math.hypot(q[3] - p[0], q[5] - p[2]) < 2.6 && Math.abs(q[4] - p[1]) < .5); if (!back.length) continue; if (out.some(o => Math.hypot(o[0][0] - p[0], o[0][2] - p[2]) < 6 && Math.abs(o[0][1] - p[1]) < 1.5 || Math.hypot(o[1][0] - p[0], o[1][2] - p[2]) < 6 && Math.abs(o[1][1] - p[1]) < 1.5)) continue; out.push([[p[0], p[1], p[2]], [p[3], p[4], p[5]]]); } return out.slice(0, n); }, +what.split(':')[1] || 8);
  console.log(file, diff, MODE, NOZ ? '追手は跳べない' : '追手も跳ぶ', '組', list.length);
  for (const [i, pair] of list.entries()) { const rows = []; if (i && i % 3 === 0) { await s.close(); s = await start(); }
    for (let k = 0; k < +seeds; k++) rows.push(await s.page.evaluate(([[A, B], k, mode]) => {
      const g = __game, c = g.P, K = g.keys, I = __skyInternals, F = skyFlowVault, rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {}; I.Ut.ctx = null;
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (const q of Object.keys(K)) K[q] = false; g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
      const P = [A, B].map(p => ({ x: p[0], y: p[1], z: p[2] })), stand = (x, y, z) => F.world.top(x, z, y - .3, y + .3) !== null && I.oe(x, y + .4, z, .3, 1.3);
      // それぞれの足場の、助走の始め（縁の点から奥へ 3 m まで）
      const homes = P.map((p, i) => { const o = P[1 - i], l = Math.hypot(p.x - o.x, p.z - o.z), d = { x: (p.x - o.x) / l, z: (p.z - o.z) / l }; let r = 0; while (r < 3 && stand(p.x + d.x * (r + .3), p.y, p.z + d.z * (r + .3))) r += .3; return { x: p.x + d.x * r, z: p.z + d.z * r }; });
      g.placeAt({ x: homes[0].x, y: P[0].y + .05, z: homes[0].z, yaw: 0 }); c.vel.set(0, 0, 0); let at = 0, go = false, stuck = 0, crossings = 0, fell = 0, off = 0, bites = [], life = c.life, tr = g.stats.gapTricks || 0, t0 = g.GAME.t, zj = 0; const seen = new Map();
      for (let f = 0; f < 60 * 125 && !g.GAME.over; f++) {
        const side = P.findIndex(p => Math.abs(c.pos.y - p.y) < .8 && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 7), fly = F.active;
        if (!fly && c.onGround) { if (side < 0) { off++; if (off > 90) { fell++; g.placeAt({ x: homes[at].x, y: P[at].y + .05, z: homes[at].z, yaw: 0 }); off = 0; go = false; } } else { off = 0; if (side !== at) { at = side; crossings++; go = false; } } }
        const h = homes[at], e = P[at], o = P[1 - at]; let near = 99; for (const z of g.zombies) if (!z.dead && !z.remove && Math.abs(z.pos.y - c.pos.y) < 1.6) near = Math.min(near, Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z));
        if (!go && Math.hypot(c.pos.x - h.x, c.pos.z - h.z) < .7 && (mode === 'loop' || near < 4.5)) { go = true; stuck = 0; } if (!go && mode === 'loop' && near < 2.5) go = true;
        const to = go ? o : h, dx = to.x - c.pos.x, dz = to.z - c.pos.z, D = Math.hypot(dx, dz); if (!fly) c.yaw = Math.atan2(-dx, -dz); K.KeyW = go || D > .5; for (const q of ['KeyA', 'KeyD', 'KeyS', 'Space']) K[q] = false;
        if (go && c.onGround && !fly) { stuck++; const q = F.lookGap(true); if (!q.why || q.why === 'wait') c.jumpBuf = .15; if (stuck > 240) { go = false; stuck = 0; } }
        g.frameOnce(1 / 60); if (c.life < life) bites.push(+(g.GAME.t - t0).toFixed(1)); life = c.life;
        for (const z of g.zombies) { const a = z.act && z.act.kind === 'leap' ? z.act : null; if (a && seen.get(z) !== a) { seen.set(z, a); if (Math.hypot(a.sx - a.tx, a.sz - a.tz) > 5 && Math.hypot(a.tx - o.x, a.tz - o.z) + Math.hypot(a.tx - e.x, a.tz - e.z) < Math.hypot(e.x - o.x, e.z - o.z) + 5) zj++; } }
      }
      return { t: +(g.GAME.t - t0).toFixed(1), win: !g.GAME.over || g.GAME.t >= 119.5, crossings, fell, bites, zj, rush: { ...(window.skyCampRush?.stats || {}) }, far: (g.stats.gapTricks || 0) - tr };
    }, [pair, k, MODE]));
    const T = rows.map(r => r.t).sort((a, b) => a - b); console.log(' ', JSON.stringify(pair), '秒', T.join(' '), '中央', T[T.length >> 1], '2 分', rows.filter(r => r.win).length + '/' + rows.length, '渡った', rows.map(r => r.crossings).join(','), '追手の跳び', rows.map(r => r.zj).join(','), '外れて戻した', rows.map(r => r.fell).join(','));
  }
  await s.close();
})().catch(e => { console.error(e); process.exit(1); });
