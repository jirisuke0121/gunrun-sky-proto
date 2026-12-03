// 対面壁路：壁走り → 壁蹴り → 反対の壁 … を、決めた入力で試す。node tools/temple/kick-test.cjs
const { open } = require('./harness.cjs');
(async () => {
  const { page, errors, close } = await open({});
  const out = await page.evaluate(async () => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100, res = [];
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, autoFire: false, aimAuto: false, stalkerOn: false });
    for (const [e0, jumpN, wait] of [[71.15, 18.6, 0.1], [71.15, 18.6, 0.18], [71.15, 18.6, 0.28], [70.9, 18.6, 0.18], [71.4, 18.6, 0.18], [71.15, 20, 0.4]]) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.setMode('play'); for (const z of g.zombies) { s.ue.remove(z.m.root); } g.zombies.length = 0;
      const [x, y, z] = T.at(e0, 12, 0); g.placeAt({ x, y, z, yaw: Math.atan2(0, 1) }); Object.assign(c, { jumpBuf: 0, coyote: 0, invuln: -1 });
      const tgt = T.at(e0, 40, 0); for (let i = 0; i < 12; i++) g.advance(dt); key('KeyW', 'keydown');
      let t = 0, press = -1, wrT = 0, kicks = 0, maxH = 0, log = [], last = c.state, jumped = false, end = null;
      for (let i = 0; i < 120 * 9; i++) {
        if (c.state !== 'wallrun') c.yaw = Math.atan2(-(tgt[0] - c.pos.x), -(tgt[2] - c.pos.z));
        const n = 32 - c.pos.z;
        if (!jumped && n >= jumpN && c.onGround) { key('Space', 'keydown'); press = t; jumped = true; }
        if (c.state === 'wallrun') { wrT += dt; if (wrT >= wait && press < 0) { key('Space', 'keydown'); press = t; kicks++; } } else wrT = 0;
        if (press >= 0 && t - press > 0.05) { key('Space', 'keyup'); press = -1; }
        g.advance(dt); t += dt; maxH = Math.max(maxH, c.pos.y);
        if (c.state !== last) { log.push(`${c.state}@${r2(t)}(${r2(c.pos.x + 36)},${r2(32 - c.pos.z)},${r2(c.pos.y)})`); last = c.state; }
        if (jumped && c.onGround && t > 1.6) { end = [r2(c.pos.x + 36), r2(32 - c.pos.z), r2(c.pos.y)]; if (32 - c.pos.z > 29 || c.pos.y > 4) break; }
        if (32 - c.pos.z > 38) break;
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      res.push({ e0, jumpN, wait, kicks, maxH: r2(maxH), end: end || [r2(c.pos.x + 36), r2(32 - c.pos.z), r2(c.pos.y)], log: log.slice(0, 14).join(' ') });
    }
    return res;
  });
  for (const r of out) console.log(JSON.stringify(r));
  console.log('errors', JSON.stringify(errors).slice(0, 200)); await close();
})();
