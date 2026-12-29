// 技ごとの「押しどき」の広さ：前の技が終わった（着いた・つかんだ）瞬間から d 秒後に 1 回だけ押す × スティックの向きのずれ。技が出た割合と、合図の輪が出ている秒を測る
//   node tools/town-line/timing.cjs [aerial,whirl,bar,tumble,crane]   QUERY='&lineCue=0'（前と比べる）  LV=normal
const { open } = require('../temple/harness.cjs'), E = process.env;
(async () => { const ids = (process.argv[2] || 'aerial,whirl,bar,tumble,crane').split(','), { page, close, errors } = await open({ page: 'index.html', port: +E.PORT || 9467, difficulty: E.LV || 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&unlock=all' + (E.QUERY || ''), viewport: { width: 480, height: 270 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const D = [-.5, -.2, .05, .15, .3, .45, .6, .8, 1.1], A = [-.6, -.3, 0, .3, .6];
  for (const id of ids) { const r = await page.evaluate(({ id, D, A }) => { const g = __game, c = g.P, K = F.K, L = skyTownLine, M = skyLineMoves, ORDER = ['aerial', 'whirl', 'bar', 'tumble', 'crane'], at = ORDER.indexOf(id), out = [];
      const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
      const done = (k, s0) => M.stats[k] > s0[k] || k === 'bar' && T1.on && skySwing.active?.bar.giant && skySwing.active.want, T1 = {};   // 棒の押しは、鉄棒の側が先に受けることがある（技は同じ）
      const one = (d, a) => { g.GAME.t = 5; F.reset(44.4, 14.4, -8, F.yawTo(-1, 0)); g.GAME.t = 5; for (let i = 0; i < 2; i++) { F.quiet(); g.advance(1 / 60); } L.last = -1e9; L.count = 0; M.active = M.queued = null; const s0 = { ...M.stats }, f0 = g.stats.falls | 0; let up = 0, t0 = null, pressed = false, lit = 0, first = null, prevDone = -1, yaw0 = 0, lastLit = null;
        const ended = () => at === 0 ? !!L.far0 && c.onGround : id === 'whirl' ? M.stats.aerial > s0.aerial && !M.active : id === 'bar' ? skySwing.active?.bar.id === 'oldtown-high-bar-1' : id === 'tumble' ? M.stats.bar > s0.bar && !skySwing.active && c.onGround : skySwing.active?.bar.id === 'line-crane';
        L.far0 = false; const hist = [];
        // 1 回め：前の技が終わる時刻を先に知るため、押しは「終わりの d 秒前」も試せるよう、同じ走りを 2 回する（仮想の時計なので同じ）
        for (let i = 0; i < 60 * 22; i++) { F.quiet(); g.GAME.t = Math.max(5, g.GAME.t); K.KeyW = true; if (c.pos.x > 14 && !L.flight) c.yaw = F.yawTo(-6, (-8 - c.pos.z) * .9); if (L.flight) L.far0 = true; if (up && --up === 0) key('keyup');
          const nx = M.next(), before = ORDER.slice(0, at), k = ORDER.indexOf(nx);
          if (t0 === null && ended()) { t0 = i; yaw0 = c.yaw; if (id !== 'bar' && id !== 'crane') c.yaw = yaw0 + a; }
          if (!up && (L.canDive() && !L.far0 || k >= 0 && k < at && M.ready)) { key('keydown'); up = 3; }
          if (M.ready && nx === id) { lit++; first ??= i; lastLit = i; }
          const T = one.T0?.[id]; if (!pressed && T != null && i >= T + d * 60 && !up) { pressed = true; key('keydown'); up = 3; }
          g.advance(1 / 60); T1.on = pressed; if (done(id, s0)) { key('keyup'); return { ok: true, t0, lit, lead: first === null ? null : (t0 ?? i) - first, after: lastLit === null || t0 === null ? null : lastLit - t0 }; }
          if ((g.stats.falls | 0) > f0) break; if (t0 !== null && i > t0 + 60 * 2.6) break; }
        key('keyup'); return { ok: false, t0, lit, lead: first === null ? null : (t0 ?? 0) - first, after: lastLit === null || t0 === null ? null : lastLit - t0, fell: (g.stats.falls | 0) > f0, p: c.pos.toArray().map(v => +v.toFixed(1)), n: M.next(), bar: skySwing.active?.want }; };
      one.T0 = {}; const probe = one(99, 0); one.T0[id] = probe.t0; const rows = []; for (const a of id === 'bar' || id === 'crane' ? [0] : A) rows.push([a, D.map(d => one(d, a))]); K.KeyW = false; return { probe, rows }; }, { id, D, A });
    const all = r.rows.flatMap(x => x[1]), ok = all.filter(x => x.ok).length; console.log(`■ ${id}  出た ${ok}/${all.length}   輪：前の技が終わる ${(r.probe.lead / 60).toFixed(2)} 秒前から、終わった ${(r.probe.after / 60).toFixed(2)} 秒後まで（まっすぐ走った時）`); console.log('   ずれ\\押す秒 ' + D.map(d => String(d).padStart(5)).join('')); for (const [a, row] of r.rows) console.log('   ' + String(Math.round(a * 57)).padStart(5) + '°      ' + row.map(x => (x.ok ? '○' : x.fell ? '落' : '×').padStart(4)).join(''));
  if (E.WHY) console.log(JSON.stringify(r.rows.map(x => [x[0], x[1].map((y, i) => y.ok ? 0 : [D[i], y.p, y.n, y.bar])]))); }
  console.log(errors.filter(e => !/404/.test(e)).slice(0, 3)); await close(); })().catch(e => { console.error(e); process.exit(1); });
