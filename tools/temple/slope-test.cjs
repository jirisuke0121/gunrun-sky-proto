// 屋根の斜面を「どの向きにも走れるか・止まって滑らないか」を実ゲームで測る。
//   node tools/temple/slope-test.cjs [出力.json]   環境変数 TEMPLE_TV（?tv=）, SLOPE_CASES（JSON ファイル）
const fs = require('node:fs'); const { open } = require('./harness.cjs');
// 西僧房（二）：棟 E −2.2（南北）、西の斜面 E −5.4〜−2.8、軒 4.6 m、棟 6.1 m、N 44〜57
const deg = a => a * Math.PI / 180;
const CASES = process.env.SLOPE_CASES ? JSON.parse(fs.readFileSync(process.env.SLOPE_CASES, 'utf8')) : [
  ...[15, 30, 45, 60, 75, 90].map(a => ({ id: 'up-' + a, name: `軒から棟へ、棟の向きから ${a}° で斜めに上がる`, start: [-5.9, 45, 4.6], dir: [Math.sin(deg(a)), Math.cos(deg(a))], stopE: -2.2, sec: 4 })),
  ...[15, 30, 45, 60, 75, 90].map(a => ({ id: 'down-' + a, name: `棟から軒へ、棟の向きから ${a}° で斜めに下りる`, start: [-2.2, 45, 6.1], dir: [-Math.sin(deg(a)), Math.cos(deg(a))], stopE: -5.9, sec: 4 })),
  { id: 'contour', name: '斜面の中ほどを棟と平行に走る（高さが変わらないか）', start: [-4.1, 45, 5.35], dir: [0, 1], stopN: 56, sec: 4 },
  { id: 'over', name: '西の軒 → 棟を越えて → 東の軒', start: [-5.9, 50, 4.6], dir: [1, 0], stopE: 1.4, sec: 4 },
  { id: 'still', name: '斜面の中ほどで 3 秒止まる（滑らないか）', start: [-4.1, 50, 5.35], dir: null, sec: 3 },
  { id: 'still-jump', name: '斜面の中ほどでその場跳び 3 回（ずり落ちないか）', start: [-4.1, 50, 5.35], dir: null, sec: 3.6, hops: 3 },
  { id: 'end', name: '南の妻側の軒の帯から、斜面の中ほどへ北向きに入る', start: [-4.1, 43.4, 4.6], dir: [0, 1], stopN: 48, sec: 4 },
];
(async () => {
  const out = process.argv[2] || '/home/claude/work/slope-test.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const result = await page.evaluate(async ({ CASES }) => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: true, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const D = () => [r2(c.pos.x + M.origin.e), r2(M.origin.n - c.pos.z), r2(c.pos.y)];
    const res = [];
    for (const C of CASES) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(...C.start), yaw = C.dir ? Math.atan2(-C.dir[0], C.dir[1]) : 0; // 東 = +x、北 = −z
      g.placeAt({ x, y, z, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 24; i++) g.advance(dt);
      const from = D(); if (C.dir) key('KeyW', 'keydown');
      const states = new Set(), path = []; let t = 0, speedSum = 0, n = 0, minSpeed = 99, maxDev = 0, air = 0, hops = 0, upT = -1;
      const line = p => C.dir ? Math.abs((p[0] - from[0]) * C.dir[1] - (p[1] - from[1]) * C.dir[0]) : 0; // 進む線からの横ずれ
      for (let step = 0; step < 120 * C.sec; step++) {
        if (C.dir) c.yaw = yaw;
        if (C.hops && hops < C.hops && c.onGround && step % 120 === 30) { key('Space', 'keydown'); upT = t; hops++; }
        if (upT >= 0 && t - upT > 0.05) { key('Space', 'keyup'); upT = -1; }
        g.advance(dt); t += dt; states.add(c.state); if (!c.onGround) air++;
        const p = D(), sp = Math.hypot(c.vel.x, c.vel.z);
        if (t > 0.5) { speedSum += sp; n++; minSpeed = Math.min(minSpeed, sp); }
        maxDev = Math.max(maxDev, line(p));
        if (step % 6 === 0) path.push([...p, c.state === 'normal' ? (c.onGround ? 'g' : 'a') : c.state]);
        if (C.stopE != null && (C.dir[0] > 0 ? p[0] >= C.stopE : p[0] <= C.stopE)) break;
        if (C.stopN != null && p[1] >= C.stopN) break;
        if (c.pos.y < -30 || c.life < 5) break;
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const end = D();
      res.push({ id: C.id, name: C.name, from, end, seconds: r2(t), states: [...states], meanSpeed: n ? r2(speedSum / n) : null, minSpeed: n ? r2(minSpeed) : null, sideDrift: r2(maxDev), airFrames: air, moved: r2(Math.hypot(end[0] - from[0], end[1] - from[1])), dH: r2(end[2] - from[2]), path });
    }
    return res;
  }, { CASES });
  fs.writeFileSync(out, JSON.stringify(result));
  for (const r of result) console.log(`${r.states.length === 1 && r.states[0] === 'normal' ? 'ok  ' : 'STATE'} ${r.id.padEnd(10)} ${r.seconds}秒 E${r.from[0]} N${r.from[1]} H${r.from[2]} → E${r.end[0]} N${r.end[1]} H${r.end[2]}  速さ 平均${r.meanSpeed} 最低${r.minSpeed}  横ずれ${r.sideDrift}  空中${r.airFrames}コマ  状態 ${r.states.join('/')}`);
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
