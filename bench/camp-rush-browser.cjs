// node bench/camp-rush-browser.cjs — 居座りの対策（camp-rush.js）を実ゲームで確かめる。docs/MAP_WIDE_2026-12-07.md 9 章
// 1 フレームは実機と同じ g.frameOnce（進行＋カメラ。描画だけ空にする）。g.advance だけだと自動射撃が撃たれない。
const assert = require('assert');
const { open } = require('../tools/temple/harness.cjs');
const SEEDS = +(process.env.CAMP_SEEDS || 4);
const run = async (page, at, seeds, mover) => page.evaluate(({ at, seeds, mover }) => {
  const g = __game, c = g.P, out = [];
  const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  for (let k = 0; k < seeds; k++) {
    let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
    g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
    let most = 0, cap = -99;
    for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) {
      g.frameOnce(1 / 60);
      // 動く人：8 秒ごとに 2 つの屋上（6 m より離れている）を行き来する
      if (mover && i % 480 === 479) { const to = (i / 480 | 0) % 2 ? mover[0] : mover[1]; g.placeAt({ x: to[0], y: to[1] + .02, z: to[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos); c.life = 99; }
      if (mover) c.life = 99;
      // 上限（その時刻の同時に出る数）をどれだけ超えたか。大物・追跡者は上限の外なので数えない。
      const alive = g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker).length;
      most = Math.max(most, alive); cap = Math.max(cap, alive - window.skyChallenge.cap(0));
    }
    out.push({ t: Math.round(g.GAME.t * 10) / 10, most, over: cap, ...window.skyCampRush.stats });
  }
  return { out, off: window.skyCampRush.off };
}, { at, seeds, mover });
(async () => {
  // 1) 旧市街：高い柱の頭（前は止まって撃つだけで 2 分持った）で、居座ると近くに追手が降りてきて 2 分は持たない
  let h = await open({ page: 'index.html', port: 8891, difficulty: 'normal' });
  const pillar = [-45, 13.5, -2];
  const camp = await run(h.page, pillar, SEEDS);
  console.log('柱の頭', JSON.stringify(camp.out));
  assert.ok(camp.out.every(r => r.t < 119), '柱の頭で止まって撃つ：2 分は持たない');
  assert.ok(camp.out.every(r => r.waves >= 1 && r.drops >= 1), '居座ると追手が降りてくる');
  assert.ok(camp.out.every(r => r.over <= 0), '追手の数は上限を超えない');
  // 2) 動いている人には何も起きない
  const mover = await run(h.page, [0, 8, 0], 1, [[0, 8, 0], [-10, 8, 8]]);
  console.log('行き来する人', JSON.stringify(mover.out));
  assert.ok(mover.out.every(r => r.waves === 0 && r.dwellMax < 15), '8 秒ごとに動く人は居座りにならない');
  assert.deepStrictEqual(h.errors, []);
  await h.close();
  // 3) ?campRush=0 で外れる
  h = await open({ page: 'index.html', port: 8891, query: '&campRush=0', difficulty: 'normal' });
  const off = await run(h.page, pillar, 1);
  console.log('?campRush=0', JSON.stringify(off.out));
  assert.ok(off.off && off.out[0].waves === 0, '?campRush=0 で外れる');
  await h.close();
  // 4) 寺：同じ決まりが動く（どこでも、居座れば降りてくる）
  h = await open({ page: 'temple.html', port: 8891, difficulty: 'normal' });
  const start = await h.page.evaluate(() => [__game.P.pos.x, __game.P.pos.y, __game.P.pos.z]);
  const temple = await run(h.page, start, 2);
  console.log('寺の開始位置', JSON.stringify(temple.out));
  assert.ok(temple.out.every(r => r.t < 119 && (r.waves >= 1 || r.t < 16)), '寺：居座ると追手が降りてくる');
  assert.ok(temple.out.every(r => r.over <= 0), '寺：追手の数は上限を超えない');
  assert.deepStrictEqual(h.errors, []);
  await h.close();
  console.log('PASS camp-rush-browser');
})().catch(e => { console.error(e); process.exit(1); });
