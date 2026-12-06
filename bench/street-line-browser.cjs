// 通りの上の道（street-line.js）を実ゲームの物理で確かめる。docs/STREET_LINE_2026-12-06.md
//   node bench/street-line-browser.cjs [camp の乱数の数=16]
// 1) 既定（着せ替えだけ）と ?street=0 で、当たり箱が完全に同じ（色だけが違う）
// 2) ?street=1：物置（板屋根）・木箱・梁があり、経路の点が乗り、追手の経路で 積み荷 → 屋根 → 梁 → 家の屋根、地面 → 木箱 → 屋根 がつながる
// 3) 東向き：赤い積み荷（4.2 m）→ 3 m 跳ぶ → 庇 → 梁 → 壁をよじ登る → 家の屋根（7 m）→ 中央の屋上（8 m）。踏み切り 3 通り × 横ずれ 3 通り
// 4) 西向き：家の屋根 → 梁へ降りる → 庇 → 3 m 跳ぶ → 赤い積み荷
// 5) 梁の下の地面を走って、頭が当たらない
// 6) 梁の上で「止まって自動で撃つ」（ノーマル）。今ある場所（赤い積み荷の上・家の屋根）より長く持たない／2 分持つ回が無い
const { open } = require('../tools/temple/harness.cjs');
const SEEDS = +(process.argv[2] || 16), SKIP_CAMP = process.argv[3] === 'nocamp';
const boxes = page => page.evaluate(() => __skyInternals.jn.map(b => [b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ, b.type, !!b.off, !!b.hidden].join(',')).join('|'));
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
(async () => {
  // 1) 当たり箱
  let a = await open({ page: 'index.html', port: 8881, query: '&street=0' }); const off = await boxes(a.page); const offInfo = await a.page.evaluate(() => window.SKY_STREET_LINE); await a.close();
  a = await open({ page: 'index.html', port: 8882, query: '' }); const def = await boxes(a.page); const defInfo = await a.page.evaluate(() => ({ ...window.SKY_STREET_LINE, look: window.skyLookInfo })); await a.close();
  check(off === def, '既定と ?street=0 で当たり箱が同じ', `箱 ${def.split('|').length}`);
  check(offInfo.mode === 'off' && defInfo.mode === 'dress' && !defInfo.built && defInfo.dressed === 8, '既定は着せ替えだけ（広場の 8 個）', `着せ替えた箱 ${defInfo.dressed}`);

  const { page, errors, close } = await open({ page: 'index.html', port: 8883, query: '&street=1' });
  const setup = await page.evaluate(() => {
    const g = __game, s = __skyInternals, L = window.SKY_STREET_LINE, N = g.NAV.nodes, E = g.NAV.E;
    const on = (b, y) => N.map((n, i) => ({ n, i })).filter(({ n }) => Math.abs(n.y - y) < .2 && n.x >= b.minX - .01 && n.x <= b.maxX + .01 && n.z >= b.minZ - .01 && n.z <= b.maxZ + .01).map(o => o.i);
    const start = on(L.START, L.START.top), canopy = on(L.CANOPY, L.CANOPY.top), beam = on(L.BEAM, L.BEAM.top), house = on(L.HOUSE, L.HOUSE.top);
    const adj = new Map(); for (const e of E) { if (e.to == null || e.to < 0) continue; (adj.get(e.from) || adj.set(e.from, []).get(e.from)).push(e); }
    const reach = (from, to, kinds) => { const goal = new Set(to), seen = new Set(from), q = [...from]; while (q.length) { const u = q.shift(); if (goal.has(u)) return true; for (const e of adj.get(u) || []) if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); } } return false; };
    const direct = (from, to) => { const t = new Set(to); return E.filter(e => from.includes(e.from) && t.has(e.to)).map(e => e.kind); };
    const step = on(L.STEP, L.STEP.top), ground = N.map((n, i) => ({ n, i })).filter(({ n }) => Math.abs(n.y) < .1 && Math.hypot(n.x + 27.5, n.z - 7) < 2.5).map(o => o.i);
    return { groundStep: direct(ground, step), stepCanopy: direct(step, canopy), stepNodes: step.length, built: L.built, dress: L.dress, lineBoxes: s.jn.filter(b => b.streetLine).length, nodes: { start: start.length, canopy: canopy.length, beam: beam.length, house: house.length },
      edges: { startCanopy: direct(start, canopy), canopyStart: direct(canopy, start), canopyBeam: direct(canopy, beam).length, beamHouse: direct(beam, house), houseBeam: direct(house, beam) },
      chain: reach(start, house) && reach(house, start) };
  });
  check(setup.built && setup.lineBoxes === 21, '?street=1 で足した箱が 21 個（1 回め 4・2 回め 9・3 回め 8＝柱 4 本と台 4 つ）', JSON.stringify({ 小物: setup.dress }));
  check(setup.nodes.canopy >= 2 && setup.nodes.beam >= 3, '屋根と梁に経路の点が乗る', JSON.stringify(setup.nodes));
  check((setup.edges.startCanopy.length > 0 || setup.stepCanopy.length > 0) && setup.edges.canopyBeam > 0 && setup.edges.beamHouse.length > 0, '追手の経路：（積み荷か木箱）→物置の屋根→梁→家の屋根', JSON.stringify(setup.edges));

  check(setup.stepNodes >= 1 && setup.groundStep.length > 0 && setup.stepCanopy.length > 0, '追手の経路：地面→木箱→物置の屋根', JSON.stringify({ 木箱の点: setup.stepNodes, 地面から: setup.groundStep.slice(0, 3), 屋根へ: setup.stepCanopy }));
  // 走らせる道具
  await page.evaluate(() => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    window.__lineRun = (start, legs, seconds = 9) => {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const yawTo = (x, z) => Math.atan2(-(x - c.pos.x), -(z - c.pos.z));
      g.placeAt({ x: start[0], y: start[1] + .02, z: start[2], yaw: 0 }); c.yaw = yawTo(legs[0].to[0], legs[0].to[1]);
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt);
      key('KeyW', 'keydown');
      let k = 0, held = 0, minY = c.pos.y, log = [], states = new Set(), maxSpeed = 0;
      for (let i = 0; i < 120 * seconds && k < legs.length; i++) {
        const leg = legs[k];
        if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = yawTo(leg.to[0], leg.to[1]);
        g.advance(dt); states.add(c.state); minY = Math.min(minY, c.pos.y); maxSpeed = Math.max(maxSpeed, Math.hypot(c.vel.x, c.vel.z));
        if (held > 0 && --held === 0) key('Space', 'keyup');
        if (leg.jump && !leg.done && leg.jump(c.pos) && c.onGround) { key('Space', 'keydown'); held = 4; leg.done = true; }
        if (leg.arrive(c.pos) && c.onGround) { log.push([Math.round(c.pos.x * 100) / 100, Math.round(c.pos.y * 100) / 100, Math.round(c.pos.z * 100) / 100, Math.round(i / 1.2) / 100]); k++; }
        if (c.pos.y < (leg.floor ?? -1e9)) break;
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      return { ok: k === legs.length, leg: k, end: [c.pos.x, c.pos.y, c.pos.z].map(v => Math.round(v * 100) / 100), log, states: [...states].join('/'), maxSpeed: Math.round(maxSpeed * 100) / 100 };
    };
  });
  // 3) 東向き
  const east = await page.evaluate(() => {
    const L = window.SKY_STREET_LINE, out = [];
    for (const before of [.5, .25, .05]) for (const z of [5.6, 6.0, 6.35]) {
      const r = __lineRun([-30.5, 4.2, z], [
        { to: [-25, z], jump: p => p.x >= L.START.maxX - before, arrive: p => Math.abs(p.y - 4.2) < .1 && p.x > L.CANOPY.minX - .1 && p.x < L.CANOPY.maxX, floor: 3.2 },
        { to: [-22, 6.0], arrive: p => Math.abs(p.y - 4.2) < .1 && p.x > -23 && Math.abs(p.z - 6) < .3, floor: 3.2 },
        { to: [-19, 6.0], jump: p => p.x >= -20.9, arrive: p => Math.abs(p.y - 7) < .1 && p.x > -20, floor: 3.2 },
        { to: [-12, 6.0], jump: p => p.x >= -16.3, arrive: p => Math.abs(p.y - 8) < .1 && p.x > -14, floor: 6 },
      ]);
      out.push({ before, z, ok: r.ok, leg: r.leg, end: r.end, t: r.log.map(l => l[3]), states: r.states, maxSpeed: r.maxSpeed });
    }
    return out;
  });
  const eastOk = east.filter(r => r.ok).length;
  check(eastOk === east.length, `東向き：積み荷→物置の屋根→梁→家の屋根→中央の屋上 ${eastOk}/${east.length}`, east.filter(r => !r.ok).map(r => `踏切${r.before} z${r.z} 区間${r.leg} 終${r.end}`).join(' / '));
  const times = east.filter(r => r.ok).map(r => r.t[3]); if (times.length) console.log('     所要', Math.min(...times), '〜', Math.max(...times), '秒（積み荷の上から中央の屋上まで）・各区間', JSON.stringify(east.find(r => r.ok).t), '最高速', Math.max(...east.map(r => r.maxSpeed)));
  // 4) 西向き：家の屋根の縁で跳ぶ → 庇へ降りる（梁は跳び越す）→ 3 m 跳んで赤い積み荷
  const west = await page.evaluate(() => {
    const L = window.SKY_STREET_LINE, out = [];
    for (const before of [.5, .25, .05]) for (const z of [5.4, 5.7, 6.0]) {
      const r = __lineRun([-17.2, 7, z], [
        { to: [-26, z], jump: p => p.x <= L.HOUSE.minX + .32 + before, arrive: p => Math.abs(p.y - 4.2) < .1 && p.x < -20.2 && p.x > L.CANOPY.minX, floor: 3.2 },
        { to: [-30.2, 5.8], jump: p => p.x <= L.CANOPY.minX + .32 + before, arrive: p => Math.abs(p.y - 4.2) < .1 && p.x < L.START.maxX, floor: 3.2 },
      ]);
      out.push({ before, z, ok: r.ok, leg: r.leg, end: r.end, t: r.log.map(l => l[3]), land: r.log[0] });
    }
    return out;
  });
  const westOk = west.filter(r => r.ok).length;
  check(westOk >= west.length - 2, `西向き：家の屋根→物置の屋根→積み荷 ${westOk}/${west.length}`, west.filter(r => !r.ok).map(r => `踏切${r.before} z${r.z} 区間${r.leg} 終${r.end}`).join(' / '));
  console.log('     西向きの着地', JSON.stringify(west.map(r => r.land && r.land.slice(0, 3))));
  // 5) 梁の下と物置の前の地面／地面から木箱・屋根へ
  const under = await page.evaluate(() => [[6.0, -23.4, -23.4, 8.6], [6.9, -28.6, -28.6, 9.4]].map(([z, x0, sx, sz]) => { const r = __lineRun([sx, 0, sz], [{ to: [x0 + .6, z], arrive: p => Math.abs(p.z - z) < .35 }, { to: [-19.5, z], arrive: p => p.x > -20.6 }], 6); return { z, ok: r.ok, t: r.log.map(l => l[3]), end: r.end }; }));
  check(under.every(r => r.ok), '梁の下・物置の前の地面を走り抜けられる', JSON.stringify(under.map(r => [r.z, r.t, r.end])));
  const up = await page.evaluate(() => { const L = window.SKY_STREET_LINE; return [[-28.6, 8.6], [-27.6, 9.2], [-29.4, 7.4]].map(([sx, sz]) => { const r = __lineRun([sx, 0, sz], [
    { to: [-26.7, 6.0], jump: p => Math.hypot(p.x + 26.7, p.z - 6) < 1.5, arrive: p => Math.abs(p.y - L.STEP.top) < .1, floor: -1 },
    { to: [-25, 5.8], jump: p => true, arrive: p => Math.abs(p.y - 4.2) < .1 && p.x > L.CANOPY.minX - .1, floor: -1 }], 6); return { from: [sx, sz], ok: r.ok, leg: r.leg, t: r.log.map(l => l[3]), end: r.end, states: r.states }; }); });
  check(up.some(r => r.ok), `地面→木箱（1.2 m）→物置の屋根（+3.0 m）へ人も上がれる ${up.filter(r => r.ok).length}/${up.length}`, JSON.stringify(up.map(r => [r.ok, r.leg, r.t, r.end])));
  // 7) 試作の 2 回め（先に全部置く。走って通れるかだけ）
  const trial = await page.evaluate(() => {
    const near = (a, b, e = .12) => Math.abs(a - b) < e, runs = {
      '北の梁：#12 → 梁 → #24 の屋根': [[-30, 4.2, -9.5], [{ to: [-30, -1.6], arrive: p => near(p.y, 4.2) && p.z > -2.6 }, { to: [-30, 1], jump: p => p.z >= -2.0, arrive: p => near(p.y, 5.5) && p.z > -1 }]],
      '北の梁（逆）：#24 の屋根 → 梁か #12': [[-30, 5.5, 2.5], [{ to: [-30, -9], jump: p => p.z <= -1 + .32 + .25, arrive: p => near(p.y, 4.2) && p.z < -1.6, floor: 3 }]],
      '東の柱：#12 の東の端 → 柱 → 柱 → 頭上の渡し板': [[-22.4, 4.2, -9], [{ to: [-22, -3.7], jump: p => p.z >= -6.85, arrive: p => near(p.y, 4.2) && p.z > -4.3 && p.z < -3.1, floor: 3 }, { to: [-22, -.9], jump: () => true, arrive: p => near(p.y, 4.2) && p.z > -1.5, floor: 3 }, { to: [-22.2, 2.5], jump: () => true, arrive: p => p.y > 6.1 && p.y < 7.1 && p.z > .8, floor: 3 }]],
      '東の柱 → #25 の屋根': [[-22, 4.2, -.9], [{ to: [-26, -.4], jump: () => true, arrive: p => near(p.y, 6.4) && p.x < -24, floor: 3 }]],
      '東の柱（逆）：柱 → 柱 → #12 の東の端': [[-22, 4.2, -.9], [{ to: [-22, -3.7], jump: () => true, arrive: p => near(p.y, 4.2) && p.z < -3.1 && p.z > -4.6, floor: 3 }, { to: [-22.4, -9], jump: () => true, arrive: p => near(p.y, 4.2) && p.z < -6.4, floor: 3 }]],
      '地面 → 荷車 → 柱の頭': [[-26.5, 0, -4.6], [{ to: [-23.3, -3.7], jump: p => p.x >= -24.9, arrive: p => near(p.y, 1.2) }, { to: [-22, -3.7], jump: () => true, arrive: p => near(p.y, 4.2) && p.x > -22.6 }]],
      '張り出し：西の倉庫の屋根 → 張り出し → 広場の梁の列': [[-52.5, 4.6, 8.2], [{ to: [-47.3, 8.15], jump: p => p.x >= -50.3, arrive: p => near(p.y, 4.5) && p.x > -48.7, floor: 3.5 }, { to: [-44.6, 8.05], jump: p => p.x >= -46.5, arrive: p => near(p.y, 4.4) && p.x > -45.9, floor: 3.5 }]],
      '張り出し（逆）：広場の梁の列 → 張り出し → 西の倉庫の屋根': [[-44.6, 4.4, 8.0], [{ to: [-47.3, 8.15], jump: p => p.x <= -45.5, arrive: p => near(p.y, 4.5) && p.x < -46.0, floor: 3.5 }, { to: [-52, 8.2], jump: p => p.x <= -48.2, arrive: p => near(p.y, 4.6) && p.x < -50, floor: 3.5 }]],
      '広場の柱：青い積み荷 → 柱の頭 → 南のデッキ': [[-31, 4.4, 7.0], [{ to: [-31, 10.8], jump: p => p.z >= 8.1, arrive: p => near(p.y, 4.4) && p.z > 10.1, floor: 3.5 }, { to: [-29.2, 13.6], jump: () => true, arrive: p => near(p.y, 4.6) && p.z > 12.5, floor: 3.5 }]],
      '広場の柱（逆）：南のデッキ → 柱の頭 → 青い積み荷': [[-29.2, 4.6, 14.2], [{ to: [-31, 10.8], jump: p => p.z <= 12.9, arrive: p => near(p.y, 4.4) && p.z < 11.5, floor: 3.5 }, { to: [-31, 7.4], jump: () => true, arrive: p => near(p.y, 4.4) && p.z < 8.5, floor: 3.5 }]],
      '輪（時計回り）：窓破りの台 → 柱 → 柱 → 中の柱 → #12 の東の端 → 東の通りの柱 2 本 → 壁の前の柱 → 家 #67 の屋根': [[-19, 4.2, -12], [
        { to: [-17.2, -8.6], jump: p => p.z >= -11.45, arrive: p => near(p.y, 4.2) && p.z > -9.4 && p.z < -7.8, floor: 3 },
        { to: [-17, -5.8], jump: () => true, arrive: p => near(p.y, 4.2) && p.z > -6.6 && p.z < -5, floor: 3 },
        { to: [-19.6, -6.4], jump: () => true, arrive: p => near(p.y, 4.2) && p.x < -18.8 && p.x > -20.4, floor: 3 },
        { to: [-22.3, -7.2], jump: () => true, arrive: p => near(p.y, 4.2) && p.x < -21.5, floor: 3 },
        { to: [-22, -3.7], jump: p => p.z >= -6.85, arrive: p => near(p.y, 4.2) && p.z > -4.5, floor: 3 },
        { to: [-22, -.9], jump: () => true, arrive: p => near(p.y, 4.2) && p.z > -1.7, floor: 3 },
        { to: [-16.9, .7], jump: () => true, arrive: p => near(p.y, 4.2) && p.x > -17.7, floor: 3 },
        { to: [-17.4, 4.4], jump: () => true, arrive: p => near(p.y, 7) && p.z > 3, floor: 3 }]],
      '輪（逆回り）：壁の前の柱 → 東の通りの柱 2 本 → 中の柱 → 柱 → 柱 → 窓破りの台': [[-16.9, 4.2, .7], [
        { to: [-22, -.9], jump: () => true, arrive: p => near(p.y, 4.2) && p.x < -21.2, floor: 3 },
        { to: [-22, -3.7], jump: () => true, arrive: p => near(p.y, 4.2) && p.z < -2.9, floor: 3 },
        { to: [-19.6, -6.4], jump: () => true, arrive: p => near(p.y, 4.2) && p.x > -20.4 && p.x < -18.8 && p.z < -5.6, floor: 3 },
        { to: [-17, -5.8], jump: () => true, arrive: p => near(p.y, 4.2) && p.x > -17.8, floor: 3 },
        { to: [-17.2, -8.6], jump: () => true, arrive: p => near(p.y, 4.2) && p.z < -7.8, floor: 3 },
        { to: [-18.6, -12], jump: () => true, arrive: p => near(p.y, 4.2) && p.z < -10.8, floor: 3 }]],
      '中の柱：#12 の東の端 → 中の柱 → 壁の前の柱': [[-22.4, 4.2, -9], [
        { to: [-19.6, -6.4], jump: p => p.x >= -21.6 || p.z >= -8.3, arrive: p => near(p.y, 4.2) && p.x > -20.4 && p.x < -18.8 && p.z > -7.2, floor: 3 },
        { to: [-17, -5.8], jump: () => true, arrive: p => near(p.y, 4.2) && p.x > -17.8, floor: 3 }]],
      '中の柱（階段から）：階段の上 → 中の柱': [[-21.3, 4.2, -12.8], [
        { to: [-19.6, -6.4], jump: p => p.z >= -9, arrive: p => near(p.y, 4.2) && p.x > -20.4 && p.z > -7.2, floor: 1.2 }]],
      '南のデッキ → 家 #67 の屋根（何も足さずに跳べる）': [[-15, 4.2, 12.4], [{ to: [-17.5, 7], jump: p => p.z <= 11.4, arrive: p => near(p.y, 7) && p.z < 8.2, floor: 3 }]],
      '広場の柱 → 家 #81 の屋根': [[-31, 4.4, 10.8], [{ to: [-36, 13.5], jump: () => true, arrive: p => near(p.y, 4.0) && p.x < -34.4, floor: 3 }]],
    };
    return Object.entries(runs).map(([name, [start, legs]]) => { const r = __lineRun(start, legs, 9); return { name, ok: r.ok, leg: r.leg, t: r.log.map(l => l[3]), end: r.end, states: r.states }; });
  });
  for (const r of trial) console.log((r.ok ? 'ok   ' : 'NG   ') + '試作 ' + r.name + '  ' + (r.ok ? JSON.stringify(r.t) + ' 秒' : `区間 ${r.leg} で止まる 終 ${r.end} ${r.states}`));
  console.log(`     試作の道 ${trial.filter(r => r.ok).length}/${trial.length} 本が通れる`);
  await close();

  // 6) 止まって撃つ
  if (SKIP_CAMP) { console.log(fail.length ? `\n${fail.length} 件失敗` : '\n全部通過（止まって撃つは省略）'); process.exit(fail.length ? 1 : 0); }
  const camp = await open({ page: 'index.html', port: 8884, query: '&street=1', difficulty: 'normal' });
  const spots = { '梁の上': [-22, 4.2, 6], '物置の屋根の西の角': [-25.9, 4.2, 6.2], '赤い積み荷の上（既存）': [-30, 4.2, 5.8], '家の屋根（既存）': [-18, 7, 5.5] };
  const res = await camp.page.evaluate(async ({ spots, SEEDS }) => {
    const g = __game, c = g.P, out = {};
    for (const [name, at] of Object.entries(spots)) {
      const ts = [];
      for (let k = 0; k < SEEDS; k++) {
        let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
        g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
        for (let i = 0; i < 120 * 60 + 30 && !g.GAME.over; i++) g.advance(1 / 60);
        ts.push(Math.round(g.GAME.t * 10) / 10);
      }
      out[name] = ts;
    }
    return out;
  }, { spots, SEEDS });
  const stat = ts => ({ 最長: Math.max(...ts), 中央: [...ts].sort((x, y) => x - y)[ts.length >> 1], '2分': ts.filter(t => t >= 119.9).length });
  for (const [name, ts] of Object.entries(res)) console.log('     止まって撃つ', name, JSON.stringify(stat(ts)), ts.join(' '));
  const longestOld = Math.max(...res['赤い積み荷の上（既存）'], ...res['家の屋根（既存）']);
  check(stat(res['梁の上'])['2分'] === 0 && stat(res['物置の屋根の西の角'])['2分'] === 0, '梁・物置の屋根で止まって撃って 2 分持つ回が無い');
  check(Math.max(...res['梁の上'], ...res['物置の屋根の西の角']) <= Math.max(longestOld, 118), '梁・物置の屋根は今ある最長（塔の西端 118 秒）より長く持たない', `隣の既存の場所の最長 ${longestOld}`);
  await camp.close();
  if (errors.length) console.log('page errors', errors.slice(0, 3));
  console.log(fail.length ? `\n${fail.length} 件失敗` : '\n全部通過'); process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
