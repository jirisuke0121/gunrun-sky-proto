// 南回りに頼り続ける走者がどれだけ持つか（通す → 中央屋上を回って待つ → また通す）。BASE=1 で、中央屋上を回るだけ。
//   LV=normal|hard node tools/south-line/loop.cjs [回数 8] [秒 150]
const { open } = require('../temple/harness.cjs'), E = process.env;
(async () => { const N = +process.argv[2] || 8, MAX = +process.argv[3] || 150, { page, close, errors } = await open({ page: 'index.html', port: +E.PORT || 9741, difficulty: E.LV || 'normal', query: '&south=1&paraglider=0', viewport: { width: 480, height: 270 } });
  try { await page.addScriptTag({ path: __dirname + '/ring.js' }); const out = [];
    for (let r = 0; r < N; r++) out.push(await page.evaluate(({ r, base, MAX }) => { const g = __game, c = g.P, K = g.keys, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; let s = 104729 * (r + 1) + 7; Math.random = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
      for (const z of g.zombies) z.dead = z.remove = true; g.GAME.t = .5; g.GAME.over = false; g.GAME.spawnT = 1; g.GAME.surgeT = 20; g.setMode('play'); g.placeAt({ x: -1.5, y: 8, z: 9.9, yaw: 2.6 }); c.life = 3; c.invuln = 0; c.state = 'normal'; c.vel.set(0, 0, 0); g.advance(1 / 60);
      const yawTo = (dx, dz) => Math.atan2(-dx, -dz), LOOP = [[-9, 6], [-9, 12], [9, 12], [9, 4.5]]; let P = null, w = 0, laps = 0, t = 0, onS = 0; const left = () => { for (const k in K) K[k] = false; };
      while (t < MAX && !g.GAME.over && c.life > 0 && g.mode === 'play') { t += 1 / 60;
        if (P) { P.tick(); onS++; if (P.done) { if (P.done === '終点') laps++; P = null; left(); } }
        else { const q = LOOP[w % 4]; if (Math.hypot(q[0] - c.pos.x, q[1] - c.pos.z) < 1.5) w++; K.KeyW = true; c.yaw = yawTo(q[0] - c.pos.x, q[1] - c.pos.z); if (!base && c.onGround && c.pos.y > 7.5 && !skySouth.barred('fuchi') && Math.hypot(c.pos.x + 1.5, c.pos.z - 11) < 4) P = SOUTH_RING({ delay: () => .1 + Math.random() * .3 }); }
        g.advance(1 / 60); }
      left(); return { t: +t.toFixed(0), laps, south: +(onS / 60).toFixed(0), mode: g.mode, y: +c.pos.y.toFixed(1), life: c.life }; }, { r, base: !!E.BASE, MAX }));
    const v = out.map(o => o.t); console.log(E.LV || 'normal', E.BASE ? '屋上だけ' : '南回り', '平均', (v.reduce((a, b) => a + b, 0) / N).toFixed(0), '秒・120 秒以上', v.filter(x => x >= 120).length + '/' + N, JSON.stringify(out.map(o => [o.t, o.laps, o.south, o.mode, o.y]))); console.log(errors.filter(e => !/404/.test(e)).slice(0, 3)); } finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
