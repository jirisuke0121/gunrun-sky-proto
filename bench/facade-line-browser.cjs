// 北の線を東へ（facade-line.js、12/08 から既定）を実ゲームの物理で確かめる。docs/FACADE_LINE_2026-12-08.md
//   node bench/facade-line-browser.cjs
// 1) ?facade=0 は前の地図（家・取っ手・追手の取っ手の辺が 0）
// 2) 既定：家 2 軒・荷揚げ台・手すりの切れ目、取っ手 2 本、追手の取っ手の辺 2 本（網を作る途中で確保・外れ 0）
// 3) 人がキー入力だけで #110 → 荷揚げ台 → 窓台 → 軒 → 北の倉の屋根 → 隣の家 → 高い通路 を通る
// 4) 取っ手を使わずに北の倉の屋根へは着かない（中央の屋上の角・南の坂から跳ぶ／荷揚げ台から軒へ直に＝窓台にしか届かない）
// 5) #110 に置いた追手が、跳んで荷揚げ台 → 取っ手を伝って屋根へ上がってくる（壁登りではなく）。距離の場が取っ手の辺を通る
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
const setup = () => {
  const g = __game, I = __skyInternals, c = I.c;
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99; c.invuln = 1e9;
};
const human = () => {
  const g = __game, I = __skyInternals, c = I.c, dt = 1 / 120, H = skyLedgeHang, F = SKY_FACADE_LINE.parts, W = F.WAREHOUSE, log = {};
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (sec, until) => { for (let i = 0; i < sec * 120; i++) { c.invuln = 1e9; g.advance(dt); if (until && until()) return true; } return false; };
  const st = () => ({ x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2), hang: H.current()?.hold.id || null, ground: c.onGround });
  const onRoof = () => c.pos.y > W.top - .1 && c.pos.x > W.minX - .05 && c.pos.x < W.maxX && c.pos.z > W.minZ && c.pos.z < W.maxZ;
  // 3) 道を通る
  g.placeAt({ x: 10, y: 4.02, z: -15.5, yaw: -Math.PI / 2 }); c.vel.set(0, 0, 0); run(.2); c.yaw = -Math.PI / 2;
  key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(3, () => c.pos.x > 13.2); c.jumpBuf = .15;
  run(1.5, () => c.onGround && c.pos.x > 15.5); log.deck = st();
  key('ShiftLeft', 'keyup'); run(2, () => c.pos.x > W.minX - 1.4); key('KeyW', 'keyup'); run(.15);
  key('KeyW', 'keydown'); key('KeyA', 'keydown'); c.jumpBuf = .15; run(1.0, () => H.current()); key('KeyA', 'keyup'); key('KeyW', 'keyup'); log.sill = st();
  run(.2); c.jumpBuf = .15; run(.6); log.eave = st();
  key('KeyW', 'keydown'); run(1.2, () => c.onGround && c.pos.y > W.top - .1); log.roof = st(); run(.3); key('KeyW', 'keyup');
  key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(3, () => c.pos.x > W.maxX - .6); c.jumpBuf = .15;
  run(2.5, () => c.onGround && c.pos.x > F.NEIGHBOUR.minX + .4 && c.pos.y > 7); log.neighbour = st();
  key('KeyD', 'keydown'); run(2, () => c.pos.x > 31.5); key('KeyD', 'keyup'); key('KeyW', 'keyup'); key('ShiftLeft', 'keyup'); run(.5); log.walkway = st();
  // 4) 取っ手なしの近道
  const trial = (start, yaw, jumpWhen) => {
    g.placeAt({ x: start[0], y: start[1] + .02, z: start[2], yaw }); c.vel.set(0, 0, 0); run(.3); c.yaw = yaw;
    key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(3, jumpWhen); c.jumpBuf = .15;
    let hit = null; run(2.5, () => { if (onRoof()) hit = 'roof'; else if (H.current()) hit = H.current().hold.id; return hit; });
    key('KeyW', 'keyup'); key('ShiftLeft', 'keyup'); run(1.5, () => onRoof()); if (onRoof()) hit = 'roof';
    return hit;
  };
  log.bypass = [];
  for (const [z, yaw] of [[-13.8, -Math.PI / 2], [-13.2, -Math.PI / 2 + .25], [-12, -Math.PI / 2 + .45], [-10.5, -Math.PI / 2 + .7]]) log.bypass.push(['中央の屋上 z' + z, trial([9, 8, z], yaw, () => c.pos.x > 13.85)]);
  for (const [x, yaw] of [[16, 0], [18, 0], [20, 0], [22, 0], [14.5, -.5], [17, -.5]]) log.bypass.push(['南の坂 x' + x + ' 向き' + yaw, trial([x, 10, -7.5], yaw, () => c.pos.z < -8.6)]);
  log.deckToEave = trial([16, 4.6, -15.5], -Math.PI / 2 + .3, () => c.pos.x > W.minX - .7);
  return log;
};
const chaser = () => {
  const g = __game, I = __skyInternals, c = I.c, ZH = skyZombieHang, W = SKY_FACADE_LINE.parts.WAREHOUSE;
  Object.assign(g.S, { gunOn: false, autoFire: false, aimAuto: false });
  g.placeAt({ x: W.minX + 2, y: W.top + .02, z: -18, yaw: 0 });
  for (let i = 0; i < 120; i++) { c.invuln = 1e9; g.advance(1 / 60); }
  const F = g.FIELD || I.FIELD, at = (x, y, z) => +F[g.nodeAt(x, y + .1, z)].toFixed(2);
  const field = { roof: at(W.minX + 1.2, W.top, -18), deck: at(W.minX - .8, 4.6, -16), n110: at(13, 4, -16) };
  for (const z of g.zombies.slice(1)) I.ue.remove(z.m.root); g.zombies.length = 1; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = g.zombies[0]; z.pos.set(9, 4.02, -15.5); z.vel.set(0, 0, 0); z.act = null; z.node = g.nodeAt(9, 4.1, -15.5);
  const s0 = ZH.stats.started, f0 = ZH.stats.finished; let pillar = false, roofAt = null;
  for (let i = 0; i < 60 * 30 && roofAt === null; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60);
    if (z.act?.kind === 'pillar') pillar = true;
    if (z.onGround && z.pos.y > W.top - .1 && z.pos.x > W.minX) roofAt = +(i / 60).toFixed(1); }
  return { field, started: ZH.stats.started - s0, finished: ZH.stats.finished - f0, pillar, roofAt };
};
(async () => {
  const d = await open({ page: 'index.html', port: 8975, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&facade=0&hangWalls=0' });
  const r0 = await d.page.evaluate(() => ({ on: SKY_FACADE_LINE.on, built: SKY_FACADE_LINE.built, holds: skyLedgeHang.holds.length, edges: skyZombieHang.stats.edges, reserved: skyZombieHang.reserved,
    boxes: __skyInternals.jn.filter(b => b.facadeLine).length }));
  const e0 = d.errors.slice(); await d.close();
  check(!r0.on && !r0.built && r0.holds === 0 && r0.edges === 0 && r0.reserved === 0 && r0.boxes === 0, '?facade=0 は前の地図（家・取っ手・追手の取っ手の辺 0）', JSON.stringify(r0));
  const a = await open({ page: 'index.html', port: 8976, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangWalls=0&gapFar=0' });   // gapFar=0：12/26 から、中央の屋上の角からは広い隙間の決め技でも着ける（本人の希望。bench/gap-far-browser.cjs が見る）。ここは、技なしでは着かないこと
  const info = await a.page.evaluate(() => ({ built: SKY_FACADE_LINE.built, gate: SKY_FACADE_LINE.gate, boxes: __skyInternals.jn.filter(b => b.facadeLine).length, dress: SKY_FACADE_LINE.dress,
    holds: skyLedgeHang.holds.map(h => h.id), edges: skyZombieHang.stats.edges, reserved: skyZombieHang.reserved, rejects: skyZombieHang.rejects }));
  check(info.built && info.gate && info.boxes === 5 && info.dress > 0, '既定：家 2 軒・荷揚げ台・手すりの切れ目（当たりの箱 5）と窓・窓台・軒の見た目', JSON.stringify({ boxes: info.boxes, dress: info.dress }));
  check(info.holds.join() === 'fw-sill,fw-eave' && info.edges === 2 && info.reserved === 2 && !info.rejects.length, '取っ手 2 本・追手の取っ手の辺 2 本（行き・帰り。網を作る途中で確保・外れなし）', JSON.stringify(info));
  await a.page.evaluate(setup); const h = await a.page.evaluate(human);
  check(h.deck.ground && Math.abs(h.deck.y - 4.6) < .05, '#110 の手すりの切れ目から荷揚げ台（4.6 m）へ跳ぶ', JSON.stringify(h.deck));
  check(h.sill.hang === 'fw-sill' && h.eave.hang === 'fw-eave', '荷揚げ台から窓台につかまり → 軒へ跳び移る', JSON.stringify([h.sill, h.eave]));
  check(h.roof.ground && Math.abs(h.roof.y - 8.6) < .05, '軒からよじ登って北の倉の屋根（8.6 m）', JSON.stringify(h.roof));
  check(h.neighbour.ground && Math.abs(h.neighbour.y - 7.4) < .05 && h.walkway.ground && h.walkway.x > 31, '路地を跳んで隣の家（7.4 m）→ 高い通路へ', JSON.stringify([h.neighbour, h.walkway]));
  const leaks = h.bypass.filter(([, hit]) => hit === 'roof');
  check(!leaks.length, '取っ手・広い隙間の決め技を使わずに北の倉の屋根へは着かない（中央の屋上の角 4 通り・南の坂 6 通り）', JSON.stringify(h.bypass));
  check(h.deckToEave === 'fw-sill', '荷揚げ台から跳んでも軒には届かず、窓台につかまる', String(h.deckToEave));
  await a.page.evaluate(setup); const z = await a.page.evaluate(chaser);
  check(z.field.deck < z.field.roof + 12 && z.field.n110 < z.field.deck + 15, '追手の距離の場が #110 → 荷揚げ台 → 取っ手の辺 → 屋根を通る', JSON.stringify(z.field));
  check(z.started >= 1 && z.finished >= 1 && !z.pillar && z.roofAt !== null, '#110 の追手が跳んで荷揚げ台 → 取っ手を伝って屋根へ（壁登りなし）', JSON.stringify(z));
  const errs = a.errors.slice(); await a.close();
  check(!e0.length && !errs.length, 'ページのエラーなし', [...e0, ...errs].slice(0, 3).join(' / '));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nfacade-line-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
