// 寺の経路（temple-routes.js・R1 五重塔）を実ゲームの物理で確かめる。docs/TEMPLE_ROUTES_2026-12-08.md
//   node bench/temple-routes-browser.cjs
// 1) ?templeRoutes=0 は前の形（外の木の階段 3 本あり・取っ手 0・追手の取っ手の辺 0）
// 2) ?pagodaClimb=0（12/11 まで の既定）：階段なし・取っ手 4 本・追手の取っ手の辺（行き・帰り）が網を作る途中で確保され、外れ 0。見た目が付く
// 3) 人がキー入力だけで 初層 → 二層 → 三層 → 四層 → 頂 を登る（各切り欠きで跳んで軒の桁をつかみ、登り切る）
// 4) 取っ手を使わずに頂へは着かない（四層の縁から最上の軒へ。?templeRoutes=0 で同じ跳び）
// 5) 初層に置いた追手が、軒の桁を伝って上の層へ上がってくる（取っ手の辺を使う）
// 6) 既定（12/11 から。前は ?pagodaClimb=1 の試作。docs/PAGODA_CLIMB_2026-12-09.md）：初層〜三層は 框 → 高欄の架木 → 親柱の脇で越える の連なり（軒の桁の代わり）。
//    12/10 夜 2：框と架木は切り欠きの 3 辺とも（層ごとに 6 本）・人の通れない高欄の切れ目（切れ目の取っ手 pg*-gap は無い）。
//    前へ倒したままで各層を登り切る・追手の取っ手の辺の外れ 0・追手が初層から二層へ
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
const setup = () => {
  const g = __game, I = __skyInternals, c = I.c;
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99; c.invuln = 1e9;
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
};
const facts = () => ({ stairs: SKY_TEMPLE.MAP.solids.filter(b => /stair-pagoda-[123]/.test(b.id || '')).length, holds: (window.SKY_HANG_HOLDS || []).length,
  hang: { ...window.skyZombieHang?.stats }, rejects: window.skyZombieHang?.rejects?.length || 0, dress: window.SKY_TEMPLE_ROUTES?.dress || 0, built: window.SKY_TEMPLE_ROUTES?.built || [] });
// 切り欠きの床から壁へ走って跳び、軒をつかんで登り切る。戻り値：着いた高さ・つかんだ取っ手
const climb = () => {
  const g = __game, I = __skyInternals, c = I.c, dt = 1 / 120, H = skyLedgeHang, out = [];
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (sec, until) => { for (let i = 0; i < sec * 120; i++) { c.invuln = 1e9; g.advance(dt); if (until && until()) return true; } return false; };
  const legs = [
    ['初層 → 二層', [30, 4.6, -5.8], Math.PI, 7.6], ['二層 → 三層', [24.0, 7.6, 0], -Math.PI / 2, 10.6],
    ['三層 → 四層', [30, 10.6, 5.8], 0, 13.6], ['四層 → 頂', [22.9, 13.6, 4.2], -Math.PI / 2, 17.0],
  ];
  for (const [name, p, yaw, top] of legs) {
    g.placeAt({ x: p[0], y: p[1] + .02, z: p[2], yaw }); c.vel.set(0, 0, 0); run(.3); c.yaw = yaw;
    let grabbed = null; key('KeyW', 'keydown');
    run(.25); c.jumpBuf = .15; run(1.4, () => (grabbed = H.current()?.hold?.id || grabbed) && false || H.current());
    key('ShiftLeft', 'keyup');
    run(.4); if (H.current()) c.jumpBuf = .15; run(1.6, () => c.onGround && c.pos.y > top - .3);   // 前へ倒したままなので、もう登り始めていることがある。登っている間の押しは、登り切ってからのジャンプになる（press-keep.js）
    key('KeyW', 'keyup'); run(.3);
    out.push({ name, grabbed, y: +c.pos.y.toFixed(2), ok: c.onGround && c.pos.y > top - .3 });
  }
  return out;
};
const noHoldTop = () => {   // 四層の西の縁から外へ跳ぶ（取っ手が無ければ頂には着かない）
  const g = __game, I = __skyInternals, c = I.c, dt = 1 / 120;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (sec, until) => { for (let i = 0; i < sec * 120; i++) { c.invuln = 1e9; g.advance(dt); if (until && until()) return true; } return false; };
  const res = [];
  for (const z of [-2, 0, 2]) for (const start of [25.6, 26.6]) {
    g.placeAt({ x: start, y: 13.62, z, yaw: Math.PI / 2 }); c.vel.set(0, 0, 0); run(.3); c.yaw = Math.PI / 2;
    key('KeyW', 'keydown'); key('ShiftLeft', 'keydown'); run(.25); c.jumpBuf = .15; run(.6); key('ShiftLeft', 'keyup'); run(1.6); key('KeyW', 'keyup'); run(.6);
    res.push(c.pos.y > 16.8 && c.onGround);
  }
  return res.filter(Boolean).length;
};
const chaser = () => {
  const g = __game, I = __skyInternals, c = I.c, ZH = skyZombieHang;
  Object.assign(g.S, { gunOn: false, autoFire: false, aimAuto: false });
  g.placeAt({ x: 30, y: 7.62, z: -3.6, yaw: 0 });
  for (let i = 0; i < 120; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60); }
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  const z = new g.Zombie(31, 4.603, -5.4); Object.assign(z, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, pz: false, speedMul: 1 }); g.zombies.push(z); z.pos.set(31, 4.62, -5.4); z.vel.set(0, 0, 0); z.act = null; z.node = g.nodeAt(31, 4.7, -5.4);
  const s0 = ZH.stats.started; let upAt = null;
  for (let i = 0; i < 60 * 25 && upAt === null; i++) { c.invuln = 1e9; c.vel.x = c.vel.z = 0; g.advance(1 / 60); if (z.onGround && z.pos.y > 7.3) upAt = +(i / 60).toFixed(1); }
  return { upAt, started: ZH.stats.started - s0, y: +z.pos.y.toFixed(2) };
};
// ?pagodaClimb=1：route.from から框へ向いて、前へ倒したまま 1 回跳ぶだけで上の層に立つか
const climbChain = () => {
  const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, out = [];
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  for (const r of (window.SKY_HANG_ROUTES || []).filter(r => /^pagoda-[123]-climb$/.test(r.id))) {
    const h = H.holds.find(q => q.id === r.path[0].hold), p = H.place(h, r.path[0].a), dx = p.x - r.from[0], dz = p.z - r.from[2], yaw = Math.atan2(-dx, -dz);
    H.reset?.(); g.placeAt({ x: r.from[0] - dx * .3, y: r.from[1] + .02, z: r.from[2] - dz * .3, yaw }); c.vel.set(0, 0, 0);
    for (let i = 0; i < 18; i++) { c.invuln = 1e9; c.yaw = yaw; g.frameOnce(1 / 60); }
    key('KeyW', 'keydown'); const seen = []; let t = null;
    for (let i = 0; i < 60 * 8; i++) { if (i === 4) { key('Space', 'keydown'); key('Space', 'keyup'); } c.invuln = 1e9; g.frameOnce(1 / 60);
      const id = H.current()?.hold?.id; if (id && seen.at(-1) !== id) seen.push(id);
      if (seen.length && c.onGround && c.state === 'normal' && c.pos.y > r.from[1] + 2.5) { t = +(i / 60).toFixed(2); break; } }
    key('KeyW', 'keyup');
    out.push({ id: r.id, holds: seen, y: +c.pos.y.toFixed(2), t, ok: t !== null && Math.abs(c.pos.y - (r.from[1] + 3)) < .3 && seen.length >= 2 });
  }
  return out;
};
(async () => {
  {
    const { page, errors, close } = await open({ query: '&templeRoutes=0&autoDodge=0&campRush=0&returnRush=0&loopRush=0', port: 8851 });
    await page.evaluate(setup); const f = await page.evaluate(facts);
    check(f.stairs > 0 && f.holds === 0 && !f.hang.edges && f.built.length === 0, '?templeRoutes=0 は前の形（階段あり・取っ手なし）', JSON.stringify(f));
    const top0 = await page.evaluate(noHoldTop);
    check(top0 === 0, '取っ手なしでは四層の縁から頂に着かない', `${top0}/6`);
    check(!errors.length, 'エラーなし（前の形）', errors.slice(0, 3).join(' | ')); await close();
  }
  const { page, errors, close } = await open({ query: '&pagodaClimb=0&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangUp=0', port: 8852 });
  await page.evaluate(setup); const f = await page.evaluate(facts);
  check(f.stairs === 0 && f.holds === 4 && f.built.length === 4, '?pagodaClimb=0：階段なし・取っ手 4 本', JSON.stringify(f));
  check(f.hang.edges >= 8 && f.hang.rejected === 0, '追手の取っ手の辺が網を作る途中で確保される（行き・帰り、外れ 0）', JSON.stringify(f.hang));
  check(f.dress > 0, '軒の桁と組物の見た目', 'meshes ' + f.dress);
  const legs = await page.evaluate(climb);
  for (const l of legs) check(l.ok && (l.grabbed || !l.name.includes('頂')), '人が登る：' + l.name + '（軒の桁か、ふつうのよじ登り。頂は軒の桁だけ）', JSON.stringify(l));
  await page.evaluate(setup);
  const ch = await page.evaluate(chaser);
  check(ch.upAt !== null && ch.started > 0, '追手が初層から軒の桁を伝って二層へ', JSON.stringify(ch));
  check(!errors.length, 'エラーなし（?pagodaClimb=0）', errors.slice(0, 3).join(' | '));
  await close();
  {
    const { page, errors, close } = await open({ query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0', port: 8853 });
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    await page.evaluate(setup); const f = await page.evaluate(facts);
    const climbIds = (await page.evaluate(() => (window.SKY_HANG_HOLDS || []).map(h => h.id)));
    const pg = climbIds.filter(id => /^pg[123]-/.test(id));
    check(f.stairs === 0 && f.built.length === 1 && pg.length === 18 && !pg.some(id => /gap/.test(id)) && [1, 2, 3].every(t => pg.filter(id => id.startsWith('pg' + t + '-rim')).length === 3),
      '既定：初層〜三層は 框 3 辺・架木 3 辺（18 本。切れ目の取っ手なし）、頂の軒は前のまま', JSON.stringify({ ...f, climbIds }));
    check(f.hang.edges >= 8 && f.hang.rejected === 0, '既定：追手の取っ手の辺（外れ 0）', JSON.stringify(f.hang));
    const legs = await page.evaluate(climbChain);
    for (const l of legs) check(l.ok, '既定：前へ倒したまま登り切る ' + l.id, JSON.stringify(l));
    await page.evaluate(setup);
    const ch = await page.evaluate(chaser);
    check(ch.upAt !== null && ch.started > 0, '既定：追手が初層から連なりを伝って二層へ', JSON.stringify(ch));
    check(!errors.length, 'エラーなし（既定）', errors.slice(0, 3).join(' | '));
    await close();
  }
  console.log(fail.length ? `\n${fail.length} 件の不合格` : '\nすべて合格'); process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
