// 北西の綱⑥：緑の合図で離してから何コマ遅れると台（4.2 m、綱の向きに 9.1〜14.4 m）を越えるか・離した後の前入力で変わるかを測る。docs/COMBO_PLAN_2026-12-17.md 12 章
//   node tools/combo-map/rope6-landing.cjs [回数 8] [port]     OUT=…   地図・決まりは変えない（測るだけ）
// 入り方：北西の路地から綱の向きへ走り、跳ぶ位置（−34, −22）の手前で跳んでつかむ。横ずれ ±0.3 m・向き ±6°・踏み切り 0.6〜1.6 m 手前。漕ぐ（前を押したまま）。
// delay＝緑が出た最初のコマから離すまでのコマ数。air＝離した後に 'fwd' 前を押し続ける／'none' 何も押さない。
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const RUNS = +process.argv[2] || 8;
(async () => {
  const { page, close } = await open({ page: 'index.html', port: +process.argv[3] || 9350, difficulty: 'normal', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const out = await page.evaluate(({ RUNS }) => {
    const { g, c, K, yawTo, reset, quiet, jump } = F, U = __skyInternals.U; const S = window.SKY_ROPE_STATIONS.STATIONS.find(q => q.id === 6);
    const key = t => { for (const w of [window, document]) w.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
    const d = [S.dx, S.dz], along = () => (c.pos.x - S.px) * d[0] + (c.pos.z - S.pz) * d[1]; const res = [];
    for (const air of ['fwd', 'none']) for (const delay of [0, 3, 6, 9, 12, 16, 20]) { let seed = 77; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1;
      for (let r = 0; r < RUNS; r++) { const off = sym() * .3, dy = sym() * .105, lead = .6 + rnd(), yaw = yawTo(d[0], d[1]) + dy;
        reset(S.px - d[0] * 4.5 - d[1] * off, S.fs + .02, S.pz - d[1] * 4.5 + d[0] * off, yaw); const f0 = g.stats.falls || 0;
        let jumped = false, on = false, green = -1, rel = -1, tapK = null, land = null, phase = 0, relAt = null, i = 0;
        for (; i < 60 * 12; i++) { quiet(); c.yaw = yaw; const R = window.skyRopeStations.current();
          if (R) { on = true; K.KeyW = true; const ok = S.timing ? S.timing.ready(R.th, R.w) : window.skyRopeStations.landing(S, R.th, R.w, U.gravity, R.e).ok; if (ok && green < 0) green = i;
            if (green >= 0 && i - green >= delay && rel < 0 && tapK == null) { key('keydown'); tapK = 2; rel = i; relAt = { th: +R.th.toFixed(2), w: +R.w.toFixed(2), ok }; } }
          else if (!on) { K.KeyW = true; if (!jumped && c.onGround && along() > -lead) { jump(); jumped = true; } if (i > 200) break; }
          else { K.KeyW = air === 'fwd'; }
          if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; }
          g.advance(1 / 60);
          if ((g.stats.falls || 0) > f0) { land = { where: 'fall' }; break; }
          if (on && !window.skyRopeStations.current() && c.onGround) { if (++phase > 8) { const a = along(); land = { p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), along: +a.toFixed(1), where: Math.abs(c.pos.y - S.land.f) < .4 && a > S.land.edge - .5 && a < S.land.end + .8 ? 'platform' : c.pos.y < 1 ? (a > S.land.end ? 'over' : 'short') : 'other' }; break; } } else phase = 0; }
        for (const k of Object.keys(K)) K[k] = false; key('keyup');
        res.push({ air, delay, grabbed: on, green: green >= 0, rel: relAt, land, hang: on && rel < 0 }); } }
    return res; }, { RUNS });
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out));
  for (const air of ['fwd', 'none']) for (const delay of [0, 3, 6, 9, 12, 16, 20]) { const R = out.filter(r => r.air === air && r.delay === delay), n = {}; for (const r of R) { const w = !r.grabbed ? 'no-grab' : r.hang ? 'no-release' : r.land ? r.land.where : 'none'; n[w] = (n[w] || 0) + 1; }
    console.log(air, 'delay', String(delay).padStart(2), JSON.stringify(n), R.filter(r => r.land && r.land.along != null).map(r => r.land.along).join(' ')); }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
