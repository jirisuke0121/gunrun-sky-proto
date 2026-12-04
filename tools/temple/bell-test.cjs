// v19：鐘を撞いたとき、鐘のまわりの追手がどうなるか。追手を 1 体ずつ決まった場所に置いて鐘を撞き、3 秒後に倒れたか・どこにいるかを見る。
// node tools/temple/bell-test.cjs   （TEMPLE_TV=nobell で鐘なし）
const { open } = require('./harness.cjs');
const CASES = [
  ['鐘楼のまんなか', 12.5, 26.5, 4.6], ['鐘楼の北の縁', 12.5, 29.2, 4.6], ['鐘楼の南の縁', 12.5, 23.8, 4.6], ['鐘楼の東（回廊の側）', 15.3, 26.5, 4.6],
  ['鐘楼の西（綱の側）', 9.8, 27.5, 4.6], ['鐘楼の北東の角', 15.0, 29.0, 4.6], ['鐘楼の南西の角（綱の横）', 9.9, 23.9, 4.6], ['石段の上', 7.5, 26.5, 3.8], ['回廊の屋根（東 6 m）', 18.5, 26.5, 4.6], ['範囲の外（東 13 m）', 25.5, 26.5, 4.6],
];
(async () => {
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(CASES => {
    const g = __game, sky = __skyInternals, T = SKY_TEMPLE, bell = window.skyTempleBell, out = [];
    const clear = () => { for (const z of sky.Jt) { z.dead = true; z.remove = true; } };
    for (const [name, e, n, h] of CASES) for (const P of [[36, 5.8, 9.6], [9.7, 26.5, 4.6]]) {
      T.startAt = P; g.startGame(); T.startAt = null; Object.assign(g.S, { autoFire: false, gunOn: false, aimAuto: false, sendLog: false, stalkerOn: false });
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true; clear(); g.advance(1 / 60); g.P.invuln = 99;
      const [x, y, z] = T.at(...(Math.abs(h - 4.6) < 0.01 && e > 9 && e < 16 && n > 23 && n < 30 ? [e, n, h] : T.snap([e, n, h]))), zb = new g.Zombie(x, y + 0.003, z); Object.assign(zb, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, speedMul: 1 }); g.zombies.push(zb);
      g.advance(1 / 60);
      bell.last = -1e9; const y0 = zb.pos.y, hit = bell ? bell.strike() : 0; let low = zb.pos.y; const tr = [];
      for (let i = 0; i < 180; i++) { g.advance(1 / 60); low = Math.min(low, zb.pos.y); if (i % 10 === 0 && i < 60) tr.push([+(zb.pos.x + 36).toFixed(1), +(32 - zb.pos.z).toFixed(1), +zb.pos.y.toFixed(1)]); }
      const E = zb.pos.x + T.MAP.origin.e, N = T.MAP.origin.n - zb.pos.z;
      out.push({ name: name + (P[0] < 20 ? '／人は綱の所' : ''), hit, dead: !!zb.dead, drop: +(y0 - low).toFixed(1), at: [+E.toFixed(1), +N.toFixed(1), +zb.pos.y.toFixed(1)], tr });
    }
    // 25 秒のあいだは効かない
    const z = sky.z, t = z.t; bell.last = t - 10; const again = bell.strike(); bell.last = t - T.MAP.bell.cool - 1; const ready = bell.ready();
    return { out, again, ready };
  }, CASES);
  for (const r of rows.out) console.log(`${r.name.padEnd(14, '　')} 当たり ${r.hit}  倒れた ${r.dead ? '○' : '×'}  落ちた ${r.drop} m  3 秒後 ${JSON.stringify(r.at)}${process.env.TRACE ? '  ' + JSON.stringify(r.tr) : ''}`);
  console.log(`撞いて 10 秒後にもう一度：当たり ${rows.again}（0 なら効かない）／効くまでの秒＋1 秒後：${rows.ready ? '撞ける' : '撞けない'}`);
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
