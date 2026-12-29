// 人は跳んで渡れるのに追手が跳べなかった隙間（zombie-gaps.js、12/08）を、実ゲームで確かめる。docs/ZOMBIE_GAPS_2026-12-08.md
//   node bench/zombie-gaps-browser.cjs
// 1) ?zombieGaps=0 は前の網（隙間の辺 0）／既定：洗い出した組がほぼ全部、網の辺になる
// 2) 代表の隙間ごとに、向かいの床に人を立たせ、踏み切りの床に追手を 1 体置く → 跳んで渡って来るか（前は大回りか来られない）
//    着いたかは、人が実際に立っている高さで見る（12/22 の切妻の屋根では、人は書いた床より 1.2 m 高い所に立つ。書いた高さで見ると、
//    届かない所で立ち止まった追手まで「着いた」と数えていた）。横は 2 m 以内（12/24：2.5 m だと、坂の上 (-19, 7.3, 1.5) に立っただけの追手を
//    「跳ばずに着いた」と数える回が 30 回に 1 回あった）
//    あとから地形が変わって隙間でなくなった所は、変える前の地図（?c1Bridge=0・?roofs=0）でも同じ隙間を跳ばせる＝跳びの確かめを減らさない
// 3) 屋根（切妻・寄棟の段）の経路の点が、床の無い高さに浮いていない（12/25：着地の決まりを緩めたら、点 47 個が横へ 0.2 m ずれて浮いた。追手は来るので 2 では気づけない）
// 4) ページのエラーなし
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
// [名前, 追手, 人, 地図（URL）, 歩いて渡れる]
const SPOTS = [
  // 12/08 夜（22b0340）に、この路地へ渡り板が付いた（map-links.js の c1-west-bridge）。既定では歩いて来る。跳びは板の無い地図で見る
  ['北の倉の屋根 → 隣の家（路地を跳ぶ。渡り板なし）', [21, 8.6, -20], [27, 7.4, -20], '&c1Bridge=0'],
  ['北の倉の屋根 → 隣の家（渡り板）', [21, 8.6, -20], [27, 7.4, -20], '', true],
  ['北東の家の屋根 → 隣の家（4 m 下）', [33, 11.4, -22], [29, 7.4, -20]],
  ['城壁の上 → 西の塔の上（2 m 下）', [-43, 15, 3], [-45.5, 13, 4], '', true],   // 12/27 つながる道の棟の梁（town-line.js の LEDGE）が塔まで届いたので、歩いて来る
  ['東の橋の坂 → 北の通路（5 m・4 m 下）', [27, 11.3, -8], [27, 7.4, -14.5]],
  ['北の通り → 下の通り（4.4 m の溝を越えて 3.5 m 下。溝の底に床を張る前の地図）', [-25, 0, -23], [-25, -3.5, -17], '&ways=0'],
  ['北の通り → 下の通り（降りるだけ）', [-25, 0, -23], [-25, -3.5, -17], '', true],   // 12/29 夜に溝の底へ床を張った（trap-spots.js の underyard）ので、縁から降りて走って来る
  ['西の高い通路 → 地面（4.2 m 下）', [-15, 4.2, 12], [-15, 0, 9.5]],
  ['隠し板の坂 → 屋根（3.3 m。平らな屋根の地図）', [-24, 6.5, 1.4], [-18.5, 7, 4], '&roofs=0'],
  ['隠し板の坂 → 切妻の屋根（3.3 m）', [-24, 6.5, 1.4], [-18.5, 7, 4]],
];
const setup = () => {
  const g = __game, I = __skyInternals, c = I.c;
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99; c.invuln = 1e9;
};
const chase = ([zp, me]) => {
  const g = __game, I = __skyInternals, c = I.c;
  g.placeAt({ x: me[0], y: me[1] + .02, z: me[2], yaw: 0 });
  for (let i = 0; i < 60; i++) { c.invuln = 1e9; g.advance(1 / 60); }
  for (const z of g.zombies.slice(1)) I.ue.remove(z.m.root); g.zombies.length = Math.min(1, g.zombies.length); g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = g.zombies[0]; z.pos.set(zp[0], zp[1] + .02, zp[2]); z.vel.set(0, 0, 0); z.act = null; z.edge = -1; z.node = g.nodeAt(zp[0], zp[1] + .1, zp[2]);
  const falls = skyZombieRouting.stats.fellShort; let arrive = null, leaped = false;
  for (let i = 0; i < 60 * 25 && arrive === null; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60);
    if (z.act?.kind === 'leap') leaped = true;
    if (z.onGround && Math.abs(z.pos.y - c.pos.y) < .4 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 2) arrive = +(i / 60).toFixed(1); }
  return { arrive, leaped, slip: skyZombieRouting.stats.fellShort > falls, at: [z.pos.x, z.pos.y, z.pos.z].map(v => +v.toFixed(1)) };
};
(async () => {
  const res = { 前: { spots: [], errors: [] }, 既定: { spots: [], errors: [] } };
  let port = 8981;
  for (const map of [...new Set(SPOTS.map(s => s[3] || ''))].sort()) for (const [tag, query] of [['前', '&zombieGaps=0'], ['既定', '']]) {
    // 追手 1 体で測る：居座り・戻り・小さい輪の先回り（camp-rush.js）が追手を足さないように、3 つとも止める
    const a = await open({ page: 'index.html', port: port++, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0' + map + query });
    if (!map) res[tag].info = await a.page.evaluate(() => ({ ...SKY_ZOMBIE_GAPS, gapEdges: __game.NAV.E.filter(e => e.gap).length - (window.skyGapFar?.added || 0) - (window.SKY_TRAP_FIX?.leaps || 0),   // 広い隙間の決め技の辺（gap-far-pairs.js、12/26）と、詰みやすい所の直しで足した跳び（trap-spots.js の leaps、12/29）は別に数える
     
      // 屋根の段の上にある点で、点の高さに床が無い物（＝宙に浮いた点）
      floating: __game.NAV.nodes.filter(n => { const b = __skyInternals.near(n.x, n.z, n.x, n.z).filter(b => !b.off && n.x >= b.minX && n.x <= b.maxX && n.z >= b.minZ && n.z <= b.maxZ);
        return b.some(b => b.roofTown && Math.abs(b.maxY - n.y) < .6) && !b.some(b => Math.abs(b.maxY - n.y) < .12); }).length }));
    for (const [i, s] of SPOTS.entries()) if ((s[3] || '') === map) {
      // イージー・ノーマルの追手は、下に地面のある隙間でときどき（ノーマル 12%）わざと届かず落ちる（zombie-routing.js の LEAP_LOAD）。
      // 道があるかを見る検査なので、その回だけはやり直す
      for (let k = 0; k < 5 && (!k || res[tag].spots[i].slip); k++) { await a.page.evaluate(setup); res[tag].spots[i] = await a.page.evaluate(chase, [s[1], s[2]]); }
    }
    res[tag].errors.push(...a.errors); await a.close();
  }
  const b = res['前'].info, d = res['既定'].info;
  check(!b.on && b.gapEdges === 0, '?zombieGaps=0 は前の網（隙間の辺 0）', JSON.stringify(b));
  check(d.on && d.added >= d.pairs * .9 && d.gapEdges === d.added, '既定：洗い出した組の 9 割以上が網の辺になる', JSON.stringify(d));
  check(d.floating === 0, '屋根の点が、段の上に浮いていない', `${d.floating} 点`);
  // 渡り板の合格の線は、同じ路地を跳んで渡ったときの秒数 ＋ 1 秒（回り道は 17〜22 秒）
  const walkLimit = (res['既定'].spots[0].arrive ?? -1) + 1;
  SPOTS.forEach((s, i) => {
    const o = res['前'].spots[i], n = res['既定'].spots[i];
    // 歩いて渡れる所は、跳ばなくてよい代わりに、前の網（?zombieGaps=0）でもまわり道をしない
    const ok = s[4] ? n.arrive !== null && o.arrive !== null && n.arrive < walkLimit && o.arrive < walkLimit : n.arrive !== null && n.leaped && (o.arrive === null || n.arrive < o.arrive - 2);
    check(ok, s[0] + (s[4] ? '：追手が歩いて来る' : '：追手が跳んで来る'), `前 ${o.arrive ?? '来ない'} 秒 → ${n.arrive ?? '来ない'} 秒（跳んだ ${n.leaped}）止まった所 ${n.at.join(', ')}`);
  });
  check(!res['前'].errors.length && !res['既定'].errors.length, 'ページのエラーなし', [...res['前'].errors, ...res['既定'].errors].slice(0, 3).join(' / '));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nzombie-gaps-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
