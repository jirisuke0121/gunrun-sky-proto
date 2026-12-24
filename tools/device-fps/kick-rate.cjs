// 壁の蹴り上がり（enhancements.js の kickStep）が、1 秒に描くコマの数で当たりやすさが変わらないかを測る（12/24、docs/DEVICE_FPS_2026-12-24.md）。
// 旧市街の高い縁（床から 2.2〜3.25 m＝蹴らないと手が届かない高さ）へ、跳ぶ位置を 0.1 m おきにずらして走って跳び、上がれた割合を出す。
//   node tools/device-fps/kick-rate.cjs [点の数=60]     PAGE=temple.html QUERY='&stepKick=0' PORT=8861
// 1 コマ＝走者の計算 120/fps 回。HZ=60,30,20,12（既定）。ゲームの 1 コマ（__game.advance）と同じ順で、蹴りの判定は「ページがしている呼び方」に任せる：
//   直した後（stepKick）は走者の計算の中・直す前は 1 コマに 1 回（oldTownTick。ここでは 1 コマの終わりに kickStep を呼んでまねる）。
const { open } = require('../temple/harness.cjs');
(async () => {
  const want = +(process.argv[2] || 60), HZ = (process.env.HZ || '60,30,20,12').split(',').map(Number);
  const { page, errors, close } = await open({ page: process.env.PAGE || 'index.html', port: +(process.env.PORT || 8861), query: process.env.QUERY || '' });
  await page.waitForFunction(() => window.__skyOldTown);
  const out = await page.evaluate(({ want, HZ }) => {
    const g = __game, s = __skyInternals, c = g.P, J = s.jn, U = s.U, N = g.NAV.nodes;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const live = J.filter(b => !b.off && b.type !== 'door' && b.solid !== false), pts = [];
    for (const b of live) { if (Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < .6) continue;
      for (const [dir, a0, a1, at] of [[[1, 0], b.minZ, b.maxZ, u => [b.minX, u]], [[-1, 0], b.minZ, b.maxZ, u => [b.maxX, u]], [[0, 1], b.minX, b.maxX, u => [u, b.minZ]], [[0, -1], b.minX, b.maxX, u => [u, b.maxZ]]])
        for (let u = a0 + .8; u < a1 - .7; u += 1.6) { const [ex, ez] = at(u), px = ex - dir[0] * 2.6, pz = ez - dir[1] * 2.6;
          const n = N.find(q => Math.hypot(q.x - px, q.z - pz) < .6 && b.maxY - q.y > 2.2 && b.maxY - q.y <= 3.22); if (!n) continue;
          if (!s.oe(ex + dir[0] * .4, b.maxY + .05, ez + dir[1] * .4, .25, 1.6)) continue;
          pts.push({ b, dir, ex, ez, px, pz, y: n.y, rise: b.maxY - n.y }); } }
    const step = Math.max(1, Math.floor(pts.length / want)), use = pts.filter((_, i) => i % step === 0).slice(0, want), res = {}, inner = !!window.skyStepKick?.on;
    const go = (p, before, hz) => {
      const yaw = Math.atan2(-p.dir[0], -p.dir[1]), dt = 1 / hz;
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup'); window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      g.placeAt({ x: p.px, y: p.y + .02, z: p.pz, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(1 / 120); if (!c.onGround || Math.abs(c.pos.y - p.y) > .4) return null;
      key('KeyW', 'keydown'); let jumped = false; const kicks = window.__skyOldTown.stats.kicks;
      for (let t = 0; t < 2.6; t += dt) {
        // 押すのは人なので、コマの途中でも押せる：跳ぶ位置を 1/120 秒の刻みで決め、その位置に来るコマの頭で押す
        const along = (c.pos.x - p.px) * p.dir[0] + (c.pos.z - p.pz) * p.dir[1], next = along + Math.hypot(c.vel.x, c.vel.z) * dt / 2;
        if (!jumped && next >= 2.6 - before) { key('Space', 'keydown'); jumped = true; } else if (jumped) key('Space', 'keyup');
        g.advance(dt); if (c.state !== 'ledge') c.yaw = yaw; if (!inner) window.__skyOldTown.kickStep();
        if (c.onGround && Math.abs(c.pos.y - p.b.maxY) < .15 && c.pos.x > p.b.minX - .28 && c.pos.x < p.b.maxX + .28 && c.pos.z > p.b.minZ - .28 && c.pos.z < p.b.maxZ + .28) return { up: 1, kick: window.__skyOldTown.stats.kicks - kicks };
      }
      return { up: 0, kick: window.__skyOldTown.stats.kicks - kicks };
    };
    for (const hz of HZ) { const r = res[hz] = { n: 0, up: 0, kicked: 0, points: 0, any: 0 };
      for (const p of use) { let any = 0, k = 0; for (let before = .4; before <= 1.61; before += .1) { const q = go(p, before, hz); if (!q) continue; k++; r.n++; r.up += q.up; r.kicked += q.kick > 0; any |= q.up; } if (k) { r.points++; r.any += any; } } }
    return { inner, all: pts.length, used: use.length, rises: [Math.min(...use.map(p => p.rise)), Math.max(...use.map(p => p.rise))].map(v => +v.toFixed(2)), res };
  }, { want, HZ });
  console.log(`${process.env.PAGE || 'index.html'}${process.env.QUERY || ''} 判定は${out.inner ? '走者の計算の中' : '1 コマに 1 回'}・縁 ${out.used}/${out.all} 点（高さ ${out.rises.join('〜')} m）`);
  for (const hz of HZ) { const r = out.res[hz]; console.log(`  ${String(hz).padStart(3)} コマ/秒：上がれた ${(100 * r.up / r.n).toFixed(0).padStart(3)}%（${r.up}/${r.n} 回）・蹴りが出た ${(100 * r.kicked / r.n).toFixed(0)}%・一度でも上がれた縁 ${r.any}/${r.points}`); }
  if (errors.length) console.log('errors', errors.slice(0, 3));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
