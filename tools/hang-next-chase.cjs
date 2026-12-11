// 取っ手を登る人に、下の床の追手が追いつくか（12/12、ジャンプで次へ＝ledge-hang.js の NEXT の前後。docs/HANG_NEXT_2026-12-12.md）。
//   node tools/hang-next-chase.cjs [index.html|temple.html]
// 人を道の最初の取っ手の真ん中にぶら下げ、追手を 1 体、道の下の床（route.from）から壁の外へ D m の所に置く。
//   今（既定）：ジャンプだけを 0.15 秒おきに押す／前（?hangNext=0）：前へ倒したまま、ジャンプを 0.15 秒おき（前の作りでいちばん速い押し方）
// 出力：道・追手の距離・上の床に着いた秒（中央値）・噛まれた（つかまれた）回数／回数。
const { open } = require('./temple/harness.cjs');
const PAGE = process.argv[2] || 'index.html';
const ROUTES = PAGE === 'temple.html'
  ? [['pagoda-1-climb', 'pg1-rim', 7.6], ['pagoda-2-climb', 'pg2-rim', 10.6], ['pagoda-3-climb', 'pg3-rim', 13.6]]
  : [['fw-climb', 'fw-sill', 8.6], ['tower-climb', 'tw-sill', 13], ['bridge-climb', 'br-ledge', 12], ['northeast-climb', 'ne-sill', 11.4]];
const run = ({ route, hold, top, D, seed, old }) => {
  const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, dt = 1 / 120;
  let v = (1000 + seed * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
  g.startGame(); Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99;
  const rt = SKY_HANG_ROUTES.find(r => r.id === route), h = H.holds.find(q => q.id === hold), p = H.place(h, h.len / 2);
  g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(0, 0, 0); H.grabAt(hold, h.len / 2); c.yaw = Math.atan2(h.n.x, h.n.z);
  for (const z of g.zombies.slice(1)) I.ue.remove(z.m.root); g.zombies.length = Math.min(1, g.zombies.length); g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = g.zombies[0], zx = rt.from[0] + h.n.x * D, zz = rt.from[2] + h.n.z * D, zy = rt.from[1];
  z.pos.set(zx, zy + .02, zz); z.vel.set(0, 0, 0); z.act = null; z.edge = -1; z.node = g.nodeAt(zx, zy + .1, zz);
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  if (old) key('KeyW', 'keydown');
  let t = 0, next = .2, bites = 0, done = null; const life0 = c.life;
  for (let i = 0; i < 10 * 120; i++) {
    t += dt; if (t >= next) { next += .15; c.jumpBuf = .15; }
    if (old && H.current()) c.yaw = Math.atan2(H.current().hold.n.x, H.current().hold.n.z);   // 前の作りの「壁へ」（カメラの向き＝壁）
    g.advance(dt);
    if (c.life < life0 - bites) bites = life0 - c.life;
    if (window.skyBite?.locked) { bites++; break; }
    if (c.onGround && c.pos.y > top - .15) { done = +(t - .2).toFixed(2); break; }
  }
  if (old) key('KeyW', 'keyup');
  return { done, bites };
};
(async () => {
  const a = await open({ page: PAGE, port: 8961, query: '&autoDodge=0&campRush=0' }), b = await open({ page: PAGE, port: 8962, query: '&autoDodge=0&campRush=0&hangNext=0' });
  for (const [route, hold, top] of ROUTES) for (const D of [2, 5]) {
    const out = [];
    for (const [d, old] of [[a, false], [b, true]]) { const rows = []; for (let seed = 0; seed < 8; seed++) rows.push(await d.page.evaluate(run, { route, hold, top, D, seed, old }));
      const ok = rows.map(r => r.done).filter(x => x != null).sort((p, q) => p - q);
      out.push(`${old ? '前' : '今'} 着 ${ok.length}/8 中央 ${ok.length ? ok[ok.length >> 1] : '-'} 秒 噛まれ ${rows.filter(r => r.bites).length}/8`); }
    console.log([route, `追手 ${D} m`, ...out].join('\t'));
  }
  await a.close(); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
