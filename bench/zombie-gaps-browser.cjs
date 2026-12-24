// 人は跳んで渡れるのに追手が跳べなかった隙間（zombie-gaps.js、12/08）を、実ゲームで確かめる。docs/ZOMBIE_GAPS_2026-12-08.md
//   node bench/zombie-gaps-browser.cjs
// 1) ?zombieGaps=0 は前の網（隙間の辺 0）／既定：洗い出した組がほぼ全部、網の辺になる
// 2) 代表の隙間ごとに、向かいの床に人を立たせ、踏み切りの床に追手を 1 体置く → 跳んで渡って来るか（前は大回りか来られない）
//    あとから渡れる床ができた所（walk）は、跳ばずに 2.5 秒以内に歩いて来ればよい：北の倉の路地＝渡り板（12/08 夜、?c1Bridge=0 で前）・隠し板の坂＝板の継ぎ目で足が止まらなくなった（12/21、zombie-footing.js）
// 3) ページのエラーなし
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
// [名前, 追手, 人]
const SPOTS = [
  ['北の倉の屋根 → 隣の家（路地の渡り板）', [21, 8.6, -20], [27, 7.4, -20], 'walk'],
  ['城壁の上 → 西の塔の上（2 m 下）', [-43, 15, 3], [-45.5, 13, 4]],
  ['東の橋の坂 → 北の通路（5 m・4 m 下）', [27, 11.3, -8], [27, 7.4, -14.5]],
  ['北の通り → 下の通り（4.4 m の溝を越えて 3.5 m 下）', [-25, 0, -23], [-25, -3.5, -17]],
  ['西の高い通路 → 地面（4.2 m 下）', [-15, 4.2, 12], [-15, 0, 9.5]],
  ['隠し板の坂 → 屋根（3.3 m）', [-24, 6.5, 1.4], [-18.5, 7, 4], 'walk'],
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
  let arrive = null, leaped = false;
  for (let i = 0; i < 60 * 25 && arrive === null; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60);
    if (z.act?.kind === 'leap') leaped = true;
    if (z.onGround && Math.abs(z.pos.y - me[1]) < .4 && Math.hypot(z.pos.x - me[0], z.pos.z - me[2]) < 2.5) arrive = +(i / 60).toFixed(1); }
  return { arrive, leaped, at: [z.pos.x, z.pos.y, z.pos.z].map(v => +v.toFixed(1)) };
};
(async () => {
  const res = {};
  for (const [tag, query, port] of [['前', '&zombieGaps=0', 8981], ['既定', '', 8982]]) {
    const a = await open({ page: 'index.html', port, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0' + query });
    const info = await a.page.evaluate(() => ({ ...SKY_ZOMBIE_GAPS, gapEdges: __game.NAV.E.filter(e => e.gap).length }));
    res[tag] = { info, spots: [] };
    for (const s of SPOTS) { await a.page.evaluate(setup); res[tag].spots.push(await a.page.evaluate(chase, [s[1], s[2]])); }
    res[tag].errors = a.errors.slice(); await a.close();
  }
  const b = res['前'].info, d = res['既定'].info;
  check(!b.on && b.gapEdges === 0, '?zombieGaps=0 は前の網（隙間の辺 0）', JSON.stringify(b));
  check(d.on && d.added >= d.pairs * .9 && d.gapEdges === d.added, '既定：洗い出した組の 9 割以上が網の辺になる', JSON.stringify(d));
  SPOTS.forEach((s, i) => {
    const o = res['前'].spots[i], n = res['既定'].spots[i];
    check(s[3] ? n.arrive !== null && n.arrive <= 2.5 : n.arrive !== null && n.leaped && (o.arrive === null || n.arrive < o.arrive - 2), s[0] + (s[3] ? '：追手が歩いて渡って来る（2.5 秒以内）' : '：追手が跳んで来る'), `前 ${o.arrive ?? '来ない'} 秒 → ${n.arrive ?? '来ない'} 秒（跳んだ ${n.leaped}）`);
  });
  check(!res['前'].errors.length && !res['既定'].errors.length, 'ページのエラーなし', [...res['前'].errors, ...res['既定'].errors].slice(0, 3).join(' / '));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nzombie-gaps-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
