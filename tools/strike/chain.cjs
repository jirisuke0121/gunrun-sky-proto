// 決め技 → 一撃 → 決め技がつながるか（docs/STRIKE_2026-12-25.md 5 章）。追手のいない町で同じ入力を 2 回走らせ、一撃を押した方・押さない方の人の位置と速さを 1 コマずつ比べる。
//   node tools/strike/chain.cjs [town|temple] [試す数=600] [集める数=40]
// 走りごとにゲームを最初から・仮想の時計（tools/gap の place と同じ）なので、同じ入力なら 1 コマも違わない（「くり返し」がその確かめ）。
const path = require('node:path'), { steady } = require('../loop-bot/steady.cjs');
const map = process.argv[2] || 'town', TRY = +process.argv[3] || 600, WANT = +process.argv[4] || 40;
const RUN = ([TRY, WANT]) => {
  const g = __game, I = __skyInternals, c = I.c, S = skyStrike, dt = 1 / 60, n = g.NAV.nodes; AJ.setup(); let v = 4242; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
  // jumps：ジャンプを押すコマ。無ければ、決め技の合図を見て押し、そのコマを覚えて返す（2 回目からは同じコマで押す）
  const go = (q, yaw, press, sec, jumps = null) => {
    AJ.place([q.x, q.y + .002, q.z], yaw); I.U.gunOn = false; S.reset(); S.charges = 3; const out = { path: [], tricks: [], presses: [], jumps: [], moved: 0 }; let seen = g.stats.gapTricks || 0, wait = -1, due = -1;
    for (let i = 0; i < sec * 60; i++) {
      for (const z of I.Jt) { z.dead = z.remove = true; } I.z.spawnT = I.z.surgeT = 1e9; c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; g.keys.KeyW = true;
      if (!jumps && skyFlowVault.ready && wait < 0 && c.onGround) wait = i + 2; if (jumps ? jumps.includes(i) : wait === i) { c.jumpBuf = I.U.jumpBuffer || .15; wait = -1; out.jumps.push(i); }
      if (press && due === i) out.presses.push([i, S.press(), c.state]);
      g.advance(dt); if (S.move) out.moved++; if ((g.stats.gapTricks || 0) > seen) { seen = g.stats.gapTricks; out.tricks.push(i); due = i + 12; }   // 宙にいるうちに押す（着いてから出るか）
      out.path.push([c.pos.x, c.pos.y, c.pos.z, Math.hypot(c.vel.x, c.vel.z)]); if (c.pos.y < -20) break;
    }
    g.keys.KeyW = false; out.whiff = S.counts.whiff; return out;
  };
  const gap = (a, b) => { let d = 0, w = 0; if (a.path.length !== b.path.length) return [99, 99]; a.path.forEach((p, i) => { const q = b.path[i]; d = Math.max(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); w = Math.max(w, Math.abs(p[3] - q[3])); }); return [+d.toFixed(5), +w.toFixed(5)]; };
  const rows = []; let trials = 0;
  for (; trials < TRY && rows.length < WANT; trials++) { const q = n[rnd() * n.length | 0], yaw = (rnd() * 16 | 0) * Math.PI / 8, a = go(q, yaw, false, 5); if (a.tricks.length < 2) continue; const again = go(q, yaw, false, 5, a.jumps), b = go(q, yaw, true, 5, a.jumps);
    rows.push({ at: [q.x, q.y, q.z].map(x => +x.toFixed(1)), 技: a.tricks, 一撃つき: b.tricks, 押し: b.presses.map(p => p[0]), 出た: b.whiff, コマ: b.moved, くり返し: gap(a, again), 差: gap(a, b) }); }
  return { trials, rows };
};
(async () => {
  const s = await steady({ page: map === 'temple' ? 'temple.html' : 'index.html', difficulty: 'normal', port: +process.env.PORT || 8876, query: '&strike=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&manualFire=1&probe=0&fallSave=0&help=0' });
  await s.fresh(); await s.page.addScriptTag({ path: path.join(__dirname, '../gap/page.js') }); await s.page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; __vclock.on(); });
  const r = await s.page.evaluate(RUN, [TRY, WANT]), same = r.rows.filter(x => x.差[0] === 0 && x.差[1] === 0).length;
  for (const x of r.rows.filter(x => x.差[0] > 0 || x.くり返し[0] > 0).slice(0, 12)) console.log(JSON.stringify(x));
  console.log(`${map}：試した ${r.trials}・決め技が続いた道 ${r.rows.length}・一撃が出た回 ${r.rows.reduce((a, x) => a + x.出た, 0)}・位置も速さも 1 コマも違わない道 ${same}・くり返しで揃わない道 ${r.rows.filter(x => x.くり返し[0] > 0).length}・次の決め技が減った道 ${r.rows.filter(x => x.一撃つき.length < x.技.length).length}`);
  const bad = s.errors.filter(e => !/ERR_|Failed|403/.test(e)); if (bad.length) console.log('errors', bad.slice(0, 3)); await s.close();
})().catch(e => { console.error(e); process.exit(1); });
