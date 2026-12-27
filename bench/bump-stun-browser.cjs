// 壁に挟んだ追手のよろけが、前へ押し続けるだけで延び続けないか（12/28、bite-shove.js の skyBumpStun、docs/BUMP_STUN_2026-12-28.md）。本物の入力（W）で、旧市街・お寺の壁際 8 か所ずつ。
//   node bench/bump-stun-browser.cjs [index.html|temple.html] [&bumpStun=0]     場所の一覧も出す。2 つめを付けると前の動き（落ちるのが正しい）
const { open } = require('../tools/temple/harness.cjs');
const only = process.argv[2], query = process.argv[3] || ''; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
(async () => { let port = +(process.env.PORT || 8947);
  for (const page of only ? [only] : ['index.html', 'temple.html']) { const g = await open({ page, port: port++, difficulty: 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0' + query });
    try { const r = await g.page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {};
        const rng = s => { let v = s; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
        // 壁際：床が続いて、背より高い壁に突き当たる所（経路の点から 4 方向に探す。並べ方は決め打ちの乱数）
        const N = g.NAV.nodes, mix = rng(7), order = N.map((_, i) => [mix(), i]).sort((a, b) => a[0] - b[0]).map(v => v[1]), walls = [];
        for (const i of order) { if (walls.length >= 8) break; const n = N[i];
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let k = 0; while (k < 30 && I.oe(n.x + dx * k * .25, n.y + .05, n.z + dz * k * .25, .3, 1.75) && !I.oe(n.x + dx * k * .25, n.y - .12, n.z + dz * k * .25, .12, .5)) k++;
            const ex = n.x + dx * (k * .25 + .1), ez = n.z + dz * (k * .25 + .1); if (k < 4 || k >= 30 || I.oe(ex, n.y + 2, ez, .2, .8) || I.oe(ex, n.y + 3.4, ez, .2, .4)) continue;
            const e = (k - 1) * .25 - .65; walls.push({ at: [n.x + dx * e, n.y, n.z + dz * e], dir: [dx, dz] }); break; } }
        const out = []; walls.forEach(({ at, dir }, s) => { Math.random = rng(1000 + s * 7919); g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
          const yaw = Math.atan2(-dir[0], -dir[1]); g.placeAt({ x: at[0], y: at[1], z: at[2], yaw }); c.vel.set(0, 0, 0); for (let i = 0; i < 300 && !g.zombies.some(z => !z.dead); i++) g.frameOnce(1 / 60);
          const z = g.zombies.find(z => !z.dead); if (!z) return; z.act = z.fall = z.rise = null; z.spawnT = 0; z.pos.set(at[0] + dir[0] * .55, at[1] + .01, at[2] + dir[1] * .55); z.vel.set(0, 0, 0); z.stun = .5;
          const t0 = g.GAME.t, life = c.life; let hit = null, stun = 0; for (let i = 0; i < 1200 && hit === null && !z.dead; i++) { c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; g.keys.KeyW = true; g.frameOnce(1 / 60); if (z.stun > 0 && Math.hypot(z.pos.x - at[0], z.pos.z - at[2]) < 1.5) stun++; if (c.life < life) hit = g.GAME.t - t0; }
          g.keys.KeyW = false; out.push({ at: at.map(v => +v.toFixed(1)).join(','), hit: hit === null ? null : +hit.toFixed(1), stun: +(stun / 60).toFixed(1), dead: !!z.dead }); });
        // 押されて動く追手には、今までどおり延ばす（決まりだけを直に見る）
        const e = { pos: { x: 0, z: 0 } }; let moving = true; for (let i = 0; i < 180; i++) { e.pos.x += .05; moving &&= skyBumpStun(e, i / 60); }
        const f = { pos: { x: 0, z: 0 } }; let held = 0; for (let i = 0; i < 180; i++) held += skyBumpStun(f, i / 60); const again = skyBumpStun(f, 4), back = skyBumpStun(f, 0);
        return { out, moving, held: held / 60, again, back }; });
      for (const o of r.out) console.log('    ' + JSON.stringify(o)); const worst = Math.max(...r.out.map(o => o.stun));
      check(r.out.length === 8, page + '：壁際 8 か所で試した'); check(worst <= 2.5, page + '：挟んだ追手のよろけは長くて ' + worst + ' 秒'); check(r.out.every(o => o.hit !== null || o.dead), page + '：20 秒のうちに噛まれる');
      check(r.moving && r.held > .4 && r.held < .6 && r.again && r.back, page + '：押されて動く追手は延びる・動かなければ ' + r.held.toFixed(2) + ' 秒で止まる・当たり直しと次のランで数え直す');
      const bad = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!bad.length, page + '：エラーなし ' + bad.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
