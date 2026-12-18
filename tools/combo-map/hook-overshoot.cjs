// 東の塔のフック：掛ける距離・速さ・押したあとの前入力で、塔に着くか・飛び越えるかを測る（docs/COMBO_PLAN_2026-12-17.md の 11 章）。
//   node tools/combo-map/hook-overshoot.cjs [回数 5] [port]     OUT=… で JSON
// 橋の上（y 12、z −3.6）を東へ。フックの的までの水平の距離が D 以下になった最初のコマ（的が有効なとき）に押す。
// 型：run＝走ったまま・押したあと前を離す／hold＝走ったまま・前を押し続ける／jump＝跳んで宙で押す・前を押し続ける／stand＝D の所に立って押す。
// 回ごとに始めの横ずれ ±0.3 m・向き ±5°。地図も決まりも変えない（測るだけ）。
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const MODES = (process.env.MODE || 'run,hold,jump,stand').split(',');   // 型を分けて回す（1 ページで全部回すとメモリで落ちる）
const RUNS = +process.argv[2] || 5, PORT = +process.argv[3] || 9330;
(async () => {
  const { page, close } = await open({ page: 'index.html', port: PORT, difficulty: 'normal', query: process.env.QUERY || '', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const out = await page.evaluate(({ RUNS, MODES }) => {
    const { g, c, K, yawTo, reset, quiet, jump } = F; const HA = __skyInternals.hookAssist();
    const H = g.HOOKS.map(h => { const p = h.position || h.pos || h.p || h; return { h, x: p.x ?? p[0], y: p.y ?? p[1], z: p.z ?? p[2] }; });
    const A = H.slice().sort((p, q) => Math.hypot(p.x - 44, p.y - 15.6, p.z + 5) - Math.hypot(q.x - 44, q.y - 15.6, q.z + 5))[0];
    let seed = 1218; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1;
    const EAST = yawTo(1, 0), Z0 = -3.6, res = [];
    const one = (mode, D) => {
      const off = sym() * .3, dyaw = sym() * .087; const dist0 = mode === 'stand' ? D : Math.max(D + 7, 12);
      const x0 = A.x - Math.sqrt(Math.max(0, dist0 * dist0 - (A.z - Z0) ** 2)); if (!(x0 > 14.6)) return null;   // 橋の西の端より手前からは始めない
      reset(x0, 12.02, Z0 + off, EAST + dyaw); const f0 = g.stats.falls || 0; let pressed = null, phase = 0, land = null, top = 0, i = 0, jumpedAt = -1, exitV = 0, wasHook = false;
      for (; i < 60 * 9; i++) { quiet(); const d = Math.hypot(A.x - c.pos.x, A.z - c.pos.z), st = c.state;
        if (!pressed) { c.yaw = EAST + dyaw; K.KeyW = mode !== 'stand';
          if (mode === 'jump' && jumpedAt < 0 && d <= D + 1.6 && c.onGround) { jump(); jumpedAt = i; }
          const ready = d <= D && (mode !== 'jump' || (jumpedAt >= 0 && !c.onGround)) && (mode !== 'stand' || i > 6);
          if (ready && i % 2 === 0) { const y0 = c.yaw, p0 = c.pitch; c.yaw = yawTo(A.x - c.pos.x, A.z - c.pos.z); c.pitch = Math.atan2(A.y - c.pos.y - 1.6, d); g.frameOnce(0);
            if (HA.valid(A.h)) { c.hookPick = A.h; c.hookPressed = true; pressed = { d: +d.toFixed(1), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(1), air: !c.onGround, x: +c.pos.x.toFixed(1) }; } else { c.yaw = y0; c.pitch = p0; if (d < 4 || c.pos.x > 40) break; } } }
        else { K.KeyW = mode === 'hold' || mode === 'jump'; if (st === 'hook') wasHook = true; else if (wasHook && !exitV) exitV = +Math.hypot(c.vel.x, c.vel.z).toFixed(1); }
        if (c.hookPressed) g.frameOnce(1 / 60); else g.advance(1 / 60); top = Math.max(top, c.pos.y);
        if ((g.stats.falls || 0) > f0) { land = 'fall'; break; }
        if (pressed && wasHook && c.state !== 'hook' && c.onGround) { phase++; if (phase > 12) { land = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)); break; } } else phase = 0; }
      for (const k of Object.keys(K)) K[k] = false;
      const where = !pressed ? 'no-hook' : land === 'fall' ? 'fall' : !land ? 'none' : land[1] > 13.5 ? 'tower' : land[1] > 11 ? 'bridge' : land[0] > 46 ? 'ring' : 'low';
      return { mode, D, pressed, where, land, top: +top.toFixed(1), exitV, sec: +(i / 60).toFixed(1) }; };
    for (const mode of MODES) for (let D = 6; D <= 30; D += 1) for (let r = 0; r < RUNS; r++) { const o = one(mode, D); if (o) res.push(o); }
    return { anchor: [A.x, A.y, A.z], res };
  }, { RUNS, MODES });
  fs.writeFileSync(process.env.OUT || '/tmp/hook-overshoot.json', JSON.stringify(out));
  console.log('的', out.anchor.join(','));
  for (const mode of MODES) { console.log(mode);
    for (let D = 6; D <= 30; D++) { const R = out.res.filter(r => r.mode === mode && r.D === D); if (!R.length) continue; const n = {}; for (const r of R) n[r.where] = (n[r.where] || 0) + 1;
      const pr = R.filter(r => r.pressed); const avg = a => a.length ? (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1) : '-';
      console.log('  D', String(D).padStart(2), '押した距離', avg(pr.map(r => r.pressed.d)), '速さ', avg(pr.map(r => r.pressed.v)), '抜け', avg(pr.map(r => r.exitV)), JSON.stringify(n), R.find(r => r.land && r.land !== 'fall')?.land?.join(',') || ''); } }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
