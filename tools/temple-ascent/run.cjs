// 塔へ登る道：入り方・押す間合いをばらつかせて通す。node tools/temple-ascent/run.cjs [回数]　TRACE=1 で線、SKIP=<技> で押さない、LAG=秒（技の間は指を離し、着いて何秒で倒し直すか。9＝離したまま）、LOOK=1（始めの技の後は、着いて 0.6〜1.4 秒見てから押す）、DIFF・FOES=1 で追手あり
const { open } = require('../temple/harness.cjs'), path = require('node:path'); const N = +process.argv[2] || 8, E = process.env;
(async () => {
  const o = await open({ port: +E.PORT || 8960, difficulty: E.DIFF || 'normal', query: '&channel=dev&paraglider=0&manualFire=1' + (E.FOES ? '' : '&pack=0&flingFoe=0') + (E.Q || '') });
  await o.page.addScriptTag({ path: path.join(__dirname, 'ring.js') }); await o.page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
  const rows = await o.page.evaluate(([N, skip, trace, foes, lag, look]) => { const g = __game, I = __skyInternals, c = g.P, out = []; g.debug.renderer.render = () => {}; let q = 7; const rnd = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) { document.querySelector('#bStart') && 0; if (!foes) for (const z of g.zombies) z.dead = z.remove = true; g.GAME.t = 0; g.GAME.over = false; c.life = 3; c.invuln = 0;
      const R = ASCENT_RING({ e: 36 + (rnd() - .5) * 2.2, n: 5.6 + rnd() * .6, yaw: (rnd() - .5) * .16, skip, lag: lag ?? undefined, delay: () => look && R.marks.length ? .6 + rnd() * .8 : .05 + rnd() * .4 }), tr = []; let bites = 0, l = c.life;
      for (let k = 0; k < 60 * 26 && !R.done; k++) { R.tick(1 / 60); g.advance(1 / 60); if (!foes) for (const z of g.zombies) z.dead = z.remove = true; if (c.life < l) bites++; l = c.life; if (trace && k % 6 === 0) tr.push([(k / 60).toFixed(1), (c.pos.x + 36).toFixed(1), (32 - c.pos.z).toFixed(1), c.pos.y.toFixed(1), c.state, c.onGround ? 1 : 0, skyAscent.next(), skyAscent.ready ? 'R' : '', skyAscent.active?.id || ''].join(' ')); }
      R.stop(); for (let k = 0; k < 40; k++) g.advance(1 / 60); out.push({ done: R.done, t: +R.t.toFixed(2), bites, dark: (R.dark || []).join(), marks: R.marks.map(m => m.join('@')).join(' '), at: [c.pos.x + 36, 32 - c.pos.z, c.pos.y].map(v => +v.toFixed(1)).join(','), tr }); }
    return out; }, [N, E.SKIP || null, !!E.TRACE, !!E.FOES, E.LAG == null ? null : +E.LAG, !!E.LOOK]);
  for (const r of rows) { console.log(r.done, r.t, '噛', r.bites, r.marks, '→', r.at, r.dark ? '消えた輪 ' + r.dark : ''); if (E.TRACE) console.log(r.tr.join('\n')); }
  console.log('三層', rows.filter(r => r.done === '三層').length, '/', rows.length); const bad = o.errors.filter(e => !/ERR_|Failed to load|403/.test(e)); if (bad.length) console.log('errors', bad.slice(0, 5)); await o.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
