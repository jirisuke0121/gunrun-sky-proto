// 追手の体の動きを画面に出る分だけにする直し（zombie-pose.js、12/24、docs/DEVICE_FPS_2026-12-24.md）：
//   (1) あり（既定）と なし（?zombiePose=0）で、同じランなら、人と追手の数字（位置・速さ・向き・噛みつき・体力・道・点・ライフ・乱数の回数）が
//       全部のコマで 1 ビットも違わない（1 秒に 60 コマと 20 コマの両方。旧市街のハード＝素手と自動射撃・寺のハード）
//   (2) 骨の計算は減っている（見えない・同じコマの途中の回）。見えた追手の行列は bench/hidden-matrix-browser.cjs
//   node bench/zombie-pose-browser.cjs [秒=20]
const assert = require('node:assert/strict'); const { serve, launch } = require('../tools/entry/browser.cjs'), { open } = require('../tools/device-fps/same-run.cjs');
const SECONDS = +process.argv[2] || 20;
const run = ({ fps, seconds, seed }) => {
  const g = __game, c = g.P, dt = 1 / fps, player = window.__sameRun(seed), rows = [], pose0 = { ...window.skyZombiePose.stats }; let seen = 0, shown = 0;
  for (let i = 0; i < Math.round(fps * seconds) && !g.GAME.over; i++) {
    player.press(i * dt); g.frameOnce(dt); window.__vclock.step(1000 / fps);
    const f = [i, player.calls, c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z, c.state, c.life, g.GAME.t, g.stats.kills || 0];
    for (const z of g.zombies) {
      f.push(z.pos.x, z.pos.y, z.pos.z, z.vel.x, z.vel.y, z.vel.z, z.yaw, z.atkT, z.hp, z.stun, z.edge, z.node, z.dead ? 1 : 0, z.act?.kind || '');
      const m = z.m?.root; if (!m || z.dead) continue; seen++; if (m.visible) shown++;
    }
    rows.push(f.map(v => typeof v === 'number' ? (Object.is(v, -0) ? 0 : v) : String(v)).join(','));
  }
  player.stop(); const s = window.skyZombiePose.stats;
  return { rows, seen, shown, poses: { drawn: s.drawn - pose0.drawn, merged: s.merged - pose0.merged, unseen: s.unseen - pose0.unseen }, zombies: g.zombies.length, kills: g.stats.kills || 0 };
};
(async () => {
  const server = await serve(+process.env.PORT || 23141), browser = await launch(), out = { on: {}, off: {} };
  try {
    for (const map of ['index.html', 'temple.html']) for (const gun of map === 'index.html' ? [false, true] : [false]) for (const [name, query] of [['on', ''], ['off', '&zombiePose=0']]) {
      const { page, context, errors, start } = await open(browser, server.url, { map, gun, query }); await start();
      for (const fps of [60, 20]) for (const seed of gun || map !== 'index.html' ? [1] : [1, 2])
        out[name][`${map === 'index.html' ? '旧市街' : '寺'}・${gun ? '自動射撃' : '素手'}・${fps}/秒・乱数${seed}`] = await page.evaluate(run, { fps, seconds: SECONDS, seed });
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.stop(); }
  for (const key of Object.keys(out.on)) {
    const a = out.on[key], b = out.off[key]; let at = a.rows.findIndex((r, i) => r !== b.rows[i]); if (a.rows.length !== b.rows.length && at < 0) at = Math.min(a.rows.length, b.rows.length);
    const p = a.poses, all = p.drawn + p.merged + p.unseen;
    console.log(`${key}：コマ ${a.rows.length}・追手 ${a.zombies}・倒した ${a.kills}・最初に違うコマ ${at < 0 ? 'なし' : at}・骨の計算 ${all} → ${p.drawn}（途中の回 ${p.merged}・見えない ${p.unseen}）・見えた割合 ${(100 * a.shown / Math.max(1, a.seen)).toFixed(0)}%`);
    if (at >= 0) { const x = a.rows[at]?.split(',') || [], y = b.rows[at]?.split(',') || []; console.log('  違う列', x.map((v, i) => v !== y[i] ? `${i}:${v}/${y[i]}` : '').filter(Boolean).slice(0, 12).join('  ')); }
    assert.equal(at, -1, key + '：あり・なしで数字が違う'); assert.ok(a.shown > 0 && p.drawn > 0);
    assert.ok(p.drawn < all * (key.includes('・20/') ? .5 : .9), '骨の計算が減っていない'); assert.equal(b.poses.drawn + b.poses.merged + b.poses.unseen, 0);
  }
  console.log('PASS zombie-pose');
})().catch(e => { console.error(e); process.exit(1); });
