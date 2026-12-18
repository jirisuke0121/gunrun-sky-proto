// R3 を赤回避から通す（置き直しなし）：北東の 7.4 m の屋根へ走り込む → 追手 1 体の赤に合わせて押す → 11.4 m の屋根 → フックで橋 → 続き。docs/COMBO_PLAN_2026-12-17.md 12 章
//   node tools/combo-map/red-through.cjs [port]    OUT=…
// 続き：tower＝橋を東へ歩いて塔へよじ登る → 斜面を滑る → 筒 → 西の広場／zip＝橋の北の縁 → ジップ → 壁走り。
// 追手は普通の 1 体だけ（赤回避の後も消さない）。走り込み：屋根の点の 3 m 手前から走り、1.2 m 手前で追手を点の 1.6 m 先に置く（攻撃まで 0.45 秒）。
// 入力は自動。ランの出現・追手の数は再現していない（赤回避から先がつながるかだけを見る）。
const fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
(async () => {
  const { page, close, errors } = await open({ page: 'index.html', port: +process.argv[2] || 9395, viewport: { width: 640, height: 360 } });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && __skyInternals.Jt.some(z => !z.dead));
    const data = await page.evaluate(() => {
      const g = __game, c = g.P, s = __skyInternals, A = skyAutoDodge, P = skyParry, K = g.keys, U = s.U; const rr = g.debug.renderer; rr.render = rr.clear = () => {};
      const step = () => g.frameOnce(1 / 60), key = t => dispatchEvent(new KeyboardEvent(t, { code: 'Space' })), pos = () => [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1));
      const yawTo = (dx, dz) => Math.atan2(-dx, -dz), jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
      const goto = (x, z, r = .85, rate = .12) => { const dx = x - c.pos.x, dz = z - c.pos.z, d = yawTo(dx, dz) - c.yaw, df = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.max(-rate, Math.min(rate, df)); K.KeyW = Math.abs(df) < 1.2; return Math.hypot(dx, dz) < r; };
      const node = g.NAV.nodes.filter(p => Math.abs(p.y - 7.4) < .3 && Math.hypot(p.x - 30, p.z + 18.5) <= 2).sort((l, r) => Math.hypot(l.x - 30, l.z + 18.5) - Math.hypot(r.x - 30, r.z + 18.5))[0];
      const out = [];
      for (const cont of ['tower']) for (const dir of [0, 5, 6, 7]) for (const runIn of [false]) {   // 走り込み（runIn）と zip の続きは、走者の舵が合わず未測定（zip の先は combo-run.cjs の h2 と同じ道）
        const dx = Math.sin(dir * Math.PI / 4), dz = Math.cos(dir * Math.PI / 4), row = { cont, dir, runIn, ev: [] };
        g.startGame(); for (let f = 0; f < 120 && !s.Jt.some(z => !z.dead); f++) step();
        g.S.sendLog = g.S.autoFire = g.S.aimAuto = g.S.gunOn = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
        const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
        key('keyup'); A.reset(); P.reset(); P.cool = 3; skyDodgeShow.reset?.(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel?.();
        const back = runIn ? 3 : 0; g.placeAt({ x: node.x - dx * back, y: node.y, z: node.z - dz * back, yaw: yawTo(dx, dz) }); c.vel.set(0, 0, 0); Object.assign(c, { life: 3, invuln: 0, onGround: true, state: 'normal', jumpBuf: 0 });
        const setZ = () => { Z.pos.set(node.x + 1.6 * dx, node.y, node.z + 1.6 * dz); Z.vel.set(0, 0, 0); Object.assign(Z, { dead: false, remove: false, stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, boss: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true }); };
        const f0 = g.stats.falls || 0, tun0 = g.stats.towerTunnel || 0; let placed = false, t = 0;
        if (!runIn) { setZ(); placed = true; } else Z.pos.set(node.x + 30, node.y, node.z);
        // 1) 赤を待って押す
        for (let i = 0; i < 90 && P.shown !== 'red'; i++, t++) { if (runIn) { c.yaw = yawTo(dx, dz); const d = (node.x - c.pos.x) * dx + (node.z - c.pos.z) * dz; K.KeyW = d > .15; if (!placed && d < 1.2) { setZ(); placed = true; } } step(); }
        row.shown = P.shown; row.at = pos(); K.KeyW = false;
        if (P.shown !== 'red') { row.fail = 'no-red'; out.push(row); continue; }
        key('keydown'); step(); key('keyup'); row.kind = A.flight?.kind; row.red = !!A.flight?.red;
        for (let i = 0; i < 210 && (A.flying || !c.onGround); i++, t++) step();
        row.roof = pos(); if (!(Math.abs(c.pos.y - 11.4) < .3 && c.life === 3)) { row.fail = 'not-roof'; out.push(row); continue; }
        // 2) 橋へフック（照準だけ合わせ、的はゲームが選ぶ）
        { const hx = 29 - c.pos.x, hz = -10 - c.pos.z; c.yaw = yawTo(hx, hz); c.pitch = Math.atan2(13 - c.pos.y - c.eye, Math.hypot(hx, hz)); g.frameOnce(0); row.pick = g.hookTarget()?.slice(0, 3) || null; c.hookPressed = true; step(); row.hooked = c.state === 'hook';
          for (let j = 0; j < 240 && (c.state === 'hook' || !c.onGround); j++, t++) step(); row.bridge = pos(); row.tBridge = +(t / 60).toFixed(1); }
        if (!(c.pos.y > 11.5 && c.pos.y < 12.6)) { row.fail = 'not-bridge'; out.push(row); continue; }
        // 3) 続き
        let k = 0, slid = false, last = 0, done = false, mv = { x: c.pos.x, z: c.pos.z, t: 0 }, minZ = 99, zipped = false, wall = 0;
        for (let i = 0; i < 60 * 22; i++, t++) { K.KeyW = false; const zd = Math.hypot(Z.pos.x - c.pos.x, Z.pos.y - c.pos.y, Z.pos.z - c.pos.z); if (!Z.dead) minZ = Math.min(minZ, zd);
          if ((g.stats.falls || 0) > f0) { row.fail = 'fall'; break; } if (c.life < 3) { row.bitten = (row.bitten || 0) + 1; }
          if (cont === 'tower') {
            if (k === 0 && goto(31, -3.5, .9)) k = .5;
            else if (k === .5 && goto(37.5, -3.6, .9)) k = 1;
            else if (k === 1) { goto(41.5, -6.4, .8); if (c.onGround && c.pos.y < 13) { if (++mv.t % 12 === 1) jump(); } if (c.onGround && c.pos.y > 14) k = 2; }
            else if (k === 2 && goto(41.3, -8.1, .7)) k = 3;
            else if (k === 3 && goto(38, -8.1, 1.1) && c.onGround) { c.yaw = Math.PI / 2; c.crouchPressed = true; k = 4; row.tSlide = +(t / 60).toFixed(1); }
            else if (k === 4) { c.yaw = Math.PI / 2; K.KeyW = c.pos.x > 34; if (c.state === 'slide') slid = true; if ((g.stats.towerTunnel || 0) > tun0 && c.onGround && c.pos.x < -14) { done = true; break; } }
          } else {
            if (c.state === 'zip') { zipped = true; } else if (c.state === 'wallrun') { wall++; K.KeyW = true; }
            else if (!zipped) { if (k === 0 && goto(23.5, -5.6, .7)) k = 1; else if (k === 1) { goto(26.5, -8.2, .6); if (c.onGround && !g.st(c.pos.x - Math.sin(c.yaw) * .9, c.pos.z - Math.cos(c.yaw) * .9).some(v => Math.abs(v - c.pos.y) < .5)) jump(); } }
            else { if (wall === 0) { goto(29.6, -25.2, .5, .1); if (c.onGround && c.pos.x > 27.8 && Math.abs(c.pos.z + 25) < 1.6) jump(); } else { c.yaw = yawTo(1, 0); K.KeyW = true; if (c.onGround && c.pos.x > 37) { done = true; break; } } }
          }
          step(); }
        K.KeyW = false; row.done = done; row.slid = slid; row.zipped = zipped; row.wallFrames = wall; row.end = pos(); row.sec = +(t / 60).toFixed(1); row.minZ = +minZ.toFixed(1); row.life = c.life; out.push(row);
      }
      return out; });
    fs.writeFileSync(process.env.OUT || '/tmp/red-through.json', JSON.stringify(data));
    for (const r of data) console.log(JSON.stringify(r));
    if (errors.length) console.log('errors', errors.slice(0, 3));
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
