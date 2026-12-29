// 走るだけで奈落へ落ちる所を数える：床の点ごとに 24 向きへ 1.8 秒走らせる（ジャンプは押さない）。無駄な穴・縁で止まれない段を見つける（2026-12-29、docs/OPEN_WAYS_2026-12-29.md）。
//   node tools/stuck/falls.cjs       PART=0/6（点を分ける）・REGION=x0,x1,z0,z1[,y0,y1]（既定は地上と下段 −4.2〜2.2 m）・QUERY='&ways=0'・ROOT=<前の版>・PORT=…・DIFF=normal
//   床の点は 1 m おき（経路の点）。命綱（fall-save.js）は切って数える。追手は毎コマ消す。屋上どうしの間は、落ちるのが前提の見せ場なので既定では見ない。
const path = require('node:path'), E = process.env, { open } = require(path.join(path.resolve(E.ROOT || path.join(__dirname, '../..')), 'tools/temple/harness.cjs'));
const A = (E.REGION || '-75,65,-45,45').split(',').map(Number), [pi, pn] = (E.PART || '0/1').split('/').map(Number); if (A.length < 6) A.push(-4.2, 2.2);
(async () => { const { page, close } = await open({ page: 'index.html', port: +(E.PORT || 8985), difficulty: E.DIFF || 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&fallSave=0' + (E.QUERY || '') });
  try { const r = await page.evaluate(([A, pi, pn]) => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
      const fits = n => __skyInternals.oe(n.x, n.y + .05, n.z, .318, 1.7);   // 追手の点は、人の体（半分 0.32 m）には 2 cm 足りない所がある。箱に掛けて置くと、床を抜けて落ちる（ゲームでは立てない所）
      const N = g.NAV.nodes.filter(n => n.x >= A[0] && n.x <= A[1] && n.z >= A[2] && n.z <= A[3] && n.y >= A[4] && n.y <= A[5] && fits(n)).filter((_, i) => i % pn === pi), out = []; let runs = 0, falls = 0;
      for (const n of N) { const dirs = []; for (let d = 0; d < 24; d++) { const yaw = d * Math.PI / 12; g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 20; c.life = 5; c.state = 'normal'; c.invuln = 0; g.placeAt({ x: n.x, y: n.y + .01, z: n.z, yaw }); c.vel.set(0, 0, 0); c.jumpBuf = 0; for (let i = 0; i < 4; i++) g.advance(1 / 60);
          g.keys.KeyW = true; let fell = false; for (let i = 0; i < 108 && !fell; i++) { g.zombies.length = 0; if (c.state === 'normal') c.yaw = yaw; g.advance(1 / 60); fell = c.pos.y < -8; } g.keys.KeyW = false; runs++; if (fell) { falls++; dirs.push(d * 15); for (let i = 0; i < 240 && c.pos.y < -6; i++) g.advance(1 / 60); } }
        if (dirs.length) out.push([+n.x.toFixed(1), +n.y.toFixed(1), +n.z.toFixed(1), dirs]); }
      return { n: N.length, runs, falls, out }; }, [A, pi, pn]);
    console.log(`床の点 ${r.n}・走り ${r.runs}・落ちた ${r.falls}・落ちる点 ${r.out.length}`); for (const [x, y, z, d] of r.out) console.log(`  落ちる ${x}, ${y}, ${z}\t向き ${d.join('/')}°`); } finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
