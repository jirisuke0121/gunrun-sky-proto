// お寺マップの仕掛け（鳥居の連続スイング・撞木・火薬樽）を実ゲームの物理と入力で試す。node tools/temple/gimmicks.cjs [出力.json]
// 鉄棒は、空中で自動でつかむ → 前へ振れた所でジャンプを押して離す、を人と同じ入力で行う（押す角度は数通り）。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-gimmicks.json';
  const override = process.env.TEMPLE_BARS ? JSON.parse(process.env.TEMPLE_BARS) : null;
  const { page, errors, close, context } = await open({ query: process.env.TEMPLE_QUERY || '' });
  const result = await page.evaluate(async ({ override }) => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: true, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const r2 = v => Math.round(v * 100) / 100;
    const design = () => ({ e: r2(c.pos.x + M.origin.e), n: r2(M.origin.n - c.pos.z), h: r2(c.pos.y) });
    const surf = (p, h) => [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3], [.3, .3], [-.3, .3], [.3, -.3], [-.3, -.3]].some(([a, b]) => Math.abs(p.h - T.snap([p.e + a, p.n + b, h])[2]) < 0.06);
    const reset = (from, dir) => {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false); window.skyBlastBarrels?.reset?.();
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(...T.snap(from)), dx = dir[0], dz = -dir[1], yaw = Math.atan2(-dx, -dz);
      g.placeAt({ x, y, z, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt); return yaw;
    };
    const res = { bars: [], barrels: [] };
    // 鉄棒の列: from から dir へ走り、最初の鉄棒の jumpAt m 手前で跳ぶ。つかんでいる間は前を押し続け、角度 release 以上・前向きに振れている時にジャンプ。
    const chain = (name, from, dir, firstBar, jumpAt, release, target, seconds = 7) => {
      const yaw = reset(from, dir), [bx, , bz] = firstBar, dx = dir[0], dz = -dir[1]; key('KeyW', 'keydown');
      const log = []; let jumped = false, last = null, pressT = -1, land = null, wasAir = false, minH = 99, maxH = -99, t = 0;
      for (let i = 0; i < 120 * seconds; i++) {
        g.advance(dt); t += dt;
        const a = window.skySwing.active;
        if (c.state !== 'swing' && c.state !== 'ledge') c.yaw = yaw;
        const toBar = (bx - c.pos.x) * dx + (bz - c.pos.z) * dz;
        if (!jumped && toBar <= jumpAt) { key('Space', 'keydown'); jumped = true; pressT = t; }
        if (pressT >= 0 && t - pressT > 0.05) { key('Space', 'keyup'); pressT = -1; }
        if (a && a.bar.id !== last) { last = a.bar.id; log.push({ grab: a.bar.id, t: r2(t), angle: r2(a.angle), omega: r2(a.omega), at: design() }); }
        if (a && a.angle >= release && a.omega > 1.1 && pressT < 0 && a.age > 0.05) { log.push({ release: a.bar.id, t: r2(t), angle: r2(a.angle), omega: r2(a.omega) }); key('Space', 'keydown'); pressT = t; }
        if (jumped && !c.onGround) wasAir = true;
        minH = Math.min(minH, c.pos.y); maxH = Math.max(maxH, c.pos.y);
        if (jumped && wasAir && c.onGround && !a && !land) { land = { ...design(), t: r2(t) }; break; }
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const p = land || design();
      const ok = !!land && surf(p, target.h) && p.e >= target.e[0] - .33 && p.e <= target.e[1] + .33 && p.n >= target.n[0] - .33 && p.n <= target.n[1] + .33;
      return { name, jumpAt, release, grabs: log.filter(l => l.grab).map(l => l.grab), log, land: p, maxH: r2(maxH), ok };
    };
    const bars = override ? override : M.bars;
    if (override) {
      // 試し配置: 鉄棒の位置を入れ替える（当たり判定の柱は動かさない）
      const course = window.skySwing.course; course.bars.length = 0;
      for (const b of override) course.bars.push({ id: b.id, at: T.at(b.e, b.n, b.h), direction: [b.dE, -b.dN], width: b.width });
    }
    const toriiBars = bars.filter(b => b.id.startsWith('torii')), first = toriiBars[0];
    if (first) for (const jumpAt of [1.6, 2.0, 2.4, 2.8, 3.2]) for (const release of [0.45, 0.6, 0.75, 0.9])
      res.bars.push(chain('鳥居の連続スイング', [first.e + 7, first.n, 0], [-1, 0], T.at(first.e, first.n, first.h), jumpAt, release, { e: [2, 12], n: [2, 14], h: 4.6 }));
    const sh = bars.find(b => b.id === 'shumoku');
    if (sh) for (const jumpAt of [1.6, 2.0, 2.4, 2.8, 3.2]) for (const release of [0.45, 0.6, 0.75, 0.9])
      res.bars.push(chain('撞木', [sh.e - sh.dE * 5.2, sh.n - sh.dN * 5.2, 4.6], [sh.dE, sh.dN], T.at(sh.e, sh.n, sh.h), jumpAt, release, { e: M.solids.find(b => b.id === 'benten').e0 === undefined ? [0, 0] : [M.solids.find(b => b.id === 'benten').e0, M.solids.find(b => b.id === 'benten').e1], n: [M.solids.find(b => b.id === 'benten').n0, M.solids.find(b => b.id === 'benten').n1], h: M.solids.find(b => b.id === 'benten').h1 }));
    // 火薬樽: 4 m 離れた所から補助式（目印をタップ）で始め、着地まで
    const B = window.skyBlastBarrels;
    for (const barrel of M.barrels) for (const [ox, on] of ({ 'barrel-kondo': [[-4, 0], [3, 0], [-3, -1.2], [2.6, -0.5]], 'barrel-drum-s': [[-4, 0], [0, -4], [0, 4], [-1.5, -4]], 'barrel-drum-w': [[-4, 0], [4, 0], [-3, 3], [3, 3]] }[barrel.id] || [[-4, 0], [4, 0], [0, -4], [3, 3]])) { // 塀の向こう側からは近づけない向きを外す
      reset([barrel.e + ox, barrel.n + on, barrel.h], [-ox, -on]);
      const live = B.barrels.find(b => b.id === barrel.id); let started = false, land = null, wasAir = false, maxH = -9, t = 0;
      if (live) { live.active = true; started = B.startAuto(live); }
      for (let i = 0; i < 120 * 5 && started; i++) { g.advance(dt); t += dt; maxH = Math.max(maxH, c.pos.y); if (!c.onGround && c.pos.y > barrel.h + 2) wasAir = true; if (wasAir && c.onGround) { land = design(); break; } }
      const want = barrel.land, ok = !!land && surf(land, want[2]) && Math.hypot(land.e - want[0], land.n - want[1]) < 1.5;
      res.barrels.push({ id: barrel.id, name: barrel.name, from: [ox, on], started, land, maxH: r2(maxH), seconds: r2(t), ok });
    }
    return res;
  }, { override });
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  const byName = {};
  for (const b of result.bars) (byName[b.name] ||= []).push(b);
  for (const [name, list] of Object.entries(byName)) {
    console.log(`${name}: 着地成功 ${list.filter(b => b.ok).length}/${list.length}`);
    for (const b of list) console.log(`   ${b.ok ? 'ok  ' : '--  '}跳ぶ位置 ${b.jumpAt} m手前・離す角度 ${b.release}: つかんだ [${b.grabs.join(',')}] 着地 E${b.land.e} N${b.land.n} H${b.land.h} 最高 ${b.maxH}`);
  }
  for (const b of result.barrels) console.log(`${b.ok ? 'ok  ' : 'FAIL'} 樽 ${b.name} ${JSON.stringify(b.from)}: 始動 ${b.started} 着地 ${b.land ? `E${b.land.e} N${b.land.n} H${b.land.h}` : 'なし'} 最高 ${b.maxH} ${b.seconds} 秒`);
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
