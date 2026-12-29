// 寺の角（12/29、temple-world.js の CORNER、docs/TEMPLE_CORNERS_2026-12-29.md）：行き止まりの隅だった所を、前へ倒すだけで走り抜けられる。
//   node bench/temple-corners-browser.cjs        ?tv=nocorner（前の配置）では、同じ線の多くが止まる（検査が見ている物が合っているかの確かめ）
// ジャンプは押さない・走る向きは固定・追手なし。線は設計の座標 [名前, 始点 (E, N, 高さ), 向き (E, N), 抜けたと見る所（向きに進んだ距離 m）]
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs'), port = +process.env.PORT || 18961;
const LINES = [
  ['五重塔の初層：北 → 南', [67.5, 40, 0], [0, -1], 14], ['五重塔の初層：南 → 北', [67.5, 26, .25], [0, 1], 13], ['五重塔の初層：西の脇から中へ', [60.5, 33.5, .25], [1, 0], 6],
  ['金堂：西 → 東（南の列）', [25.6, 29.3, 1.2], [1, 0], 20], ['金堂：東 → 西（北の列）', [46.6, 34.7, 1.2], [-1, 0], 20],
  ['講堂：西 → 東（南の列）', [20, 50, 0], [1, 0], 29], ['講堂：東 → 西（南の列）', [52, 50, 0], [-1, 0], 29], ['講堂：北東の隅から外へ', [41.5, 56, 0], [1, 0], 8],
  ['回廊の南西の潜り門 → 池', [24, 21, 0], [-1, 0], 9], ['山門の石段の下', [43, 13, 0], [0, -1], 8], ['山門の石段の下（南から）', [43, 4, 0], [0, 1], 8],
  ['滑滝の下の抜け道：南 → 北', [72.1, 49.5, 0], [0, 1], 10], ['滑滝の下の抜け道：北 → 南', [72.1, 60.3, 0], [0, -1], 10],
  ['東僧房の前の路地', [79.42, 30.1, 0], [0, 1], 7], ['中庭の石柱の裏', [51.42, 44.4, 0], [0, -1], 9], ['塔の側の張り出しの下', [56.42, 26, 0], [0, 1], 11]];
const RUN = L => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE, dt = 1 / 60, key = (k, t) => dispatchEvent(new KeyboardEvent(t, { code: k })); g.debug.renderer.render = () => {}; g.debug.renderer.clear = () => {};
  const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; }; clear(); g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, dropShare: 0 });
  return L.map(([name, at, dir, need]) => { for (const k of ['KeyW', 'Space']) key(k, 'keyup'); skySwing.reset(); clear(); g.GAME.over = false; g.GAME.t = 20; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.setMode('play'); const [x, y, z] = T.at(...at), yaw = Math.atan2(-dir[0], dir[1]); g.placeAt({ x, y: y + .02, z, yaw }); for (let i = 0; i < 6; i++) g.advance(dt);
    const p0 = c.pos.clone(); key('KeyW', 'keydown'); let gone = 0, sec = null, still = 0; for (let i = 0; i < 60 * (need / 6 + 3); i++) { c.yaw = yaw; g.advance(dt); gone = (c.pos.x - p0.x) * dir[0] - (c.pos.z - p0.z) * dir[1]; if (i > 12 && c.onGround && Math.hypot(c.vel.x, c.vel.z) < 1.5) still += dt; if (gone >= need) { sec = +(i * dt).toFixed(2); break; } } key('KeyW', 'keyup');
    return { name, need, gone: +gone.toFixed(1), sec, still: +still.toFixed(2) }; }); };
(async () => { const res = {}; for (const [k, tv] of [['now', 'noambush'], ['old', 'noambush,nocorner']]) { const { page, close, errors } = await open({ port, query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&tv=' + tv }); try { res[k] = await page.evaluate(RUN, LINES); assert.deepEqual(errors.filter(e => !/404|Failed to load/.test(e)), []); } finally { await close(); } }
  for (const [i, r] of res.now.entries()) console.log(r.sec === null ? '✗' : '✓', r.name, r.sec === null ? `${r.gone}/${r.need} m で止まる` : `${r.sec} 秒（止まった ${r.still} 秒）`, '｜前：', res.old[i].sec === null ? `${res.old[i].gone} m で止まる` : `${res.old[i].sec} 秒`);
  assert.deepEqual(res.now.filter(r => r.sec === null || r.still > .35).map(r => r.name), [], '走り抜けられる'); const was = res.old.filter(r => r.sec === null).length; assert.ok(was >= 9, `前の配置では止まる線（${was}）`); console.log('ok temple-corners：', res.now.length, '本とも走り抜ける・前は', was, '本が止まる'); })().catch(e => { console.error(e); process.exit(1); });
