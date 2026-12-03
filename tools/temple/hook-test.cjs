// フック点を実ゲームで測る：立つ場所から狙えるか（届く・見える）、引かれたあとどこに降りるか。
//   node tools/temple/hook-test.cjs [出力.json]   環境変数 HOOK_CASES（JSON ファイル）, TEMPLE_TV
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const CASES = process.env.HOOK_CASES ? JSON.parse(fs.readFileSync(process.env.HOOK_CASES, 'utf8')) : require('./hook-cases.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/hook-test.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const result = await page.evaluate(async ({ CASES }) => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: true, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const D = () => [r2(c.pos.x + M.origin.e), r2(M.origin.n - c.pos.z), r2(c.pos.y)];
    const assist = typeof s.hookAssist === 'function' ? s.hookAssist() : s.hookAssist;
    const res = [];
    for (const C of CASES) {
      const hk = M.hooks.find(h => h.id === C.hook); if (!hk) { res.push({ id: C.id, name: C.name, error: 'フック点が無い ' + C.hook }); continue; }
      const A = T.at(...hk.at), anchor = s.us.find(u => Math.abs(u[0] - A[0]) < 0.01 && Math.abs(u[1] - A[1]) < 0.01 && Math.abs(u[2] - A[2]) < 0.01);
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(...T.snap(C.from)), dx = A[0] - x, dy = A[1] - (y + (c.eye || 1.6)), dz = A[2] - z;
      g.placeAt({ x, y, z, yaw: Math.atan2(-dx, -dz) });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, hookCD: 0, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      c.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      for (let i = 0; i < 12; i++) g.advance(dt);
      c.yaw = Math.atan2(-dx, -dz); c.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      // 「画面の中にあるか」の判定はカメラの行列を使う。描画を回さないので、目の位置と向きを手で入れる。
      const cam = s.Se; cam.position.set(c.pos.x, c.pos.y + (c.eye || 1.6), c.pos.z); cam.rotation.order = 'YXZ'; cam.rotation.set(c.pitch, c.yaw, 0); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      const from = D(), info = anchor && assist?.inspect ? assist.inspect(anchor) : null;
      const row = { id: C.id, name: C.name, hook: C.hook, from, distance: info ? r2(info.distance) : null, reason: !anchor ? 'no_anchor' : info ? info.reason : 'no_inspect', started: false, release: null, land: null, seconds: null, life: null, path: [] };
      if (anchor) { c.hookPick = anchor; c.hookPressed = true; }
      let t = 0, wasHook = false, released = false;
      for (let step = 0; step < 120 * 8; step++) {
        g.advance(dt); t += dt;
        if (c.state === 'hook') { wasHook = true; row.started = true; }
        if (wasHook && c.state !== 'hook' && !released) { released = true; row.release = D(); if (C.after) { const [tx, , tz] = T.at(C.after[0], C.after[1], 0); c.yaw = Math.atan2(-(tx - c.pos.x), -(tz - c.pos.z)); key('KeyW', 'keydown'); } }
        if (released && C.after && c.state === 'normal') { const [tx, , tz] = T.at(C.after[0], C.after[1], 0); if (Math.hypot(tx - c.pos.x, tz - c.pos.z) > 0.6) c.yaw = Math.atan2(-(tx - c.pos.x), -(tz - c.pos.z)); else key('KeyW', 'keyup'); }
        if (step % 6 === 0) row.path.push([...D(), c.state]);
        if (released && c.onGround && c.state === 'normal') { row.land = D(); row.seconds = r2(t); break; }
        if (!wasHook && step > 60) break;
        if (c.pos.y < -30) break;
      }
      key('KeyW', 'keyup'); row.life = c.life; row.end = D();
      const L = row.land, E = C.expect;
      row.ok = !!(L && E && L[0] >= E.e[0] - 0.05 && L[0] <= E.e[1] + 0.05 && L[1] >= E.n[0] - 0.05 && L[1] <= E.n[1] + 0.05 && (E.h == null || Math.abs(L[2] - E.h) <= (E.tol ?? 0.2)) && c.life >= 5);
      res.push(row);
    }
    return res;
  }, { CASES });
  fs.writeFileSync(out, JSON.stringify(result));
  for (const r of result) console.log(r.error ? `ERR  ${r.id} ${r.error}` : `${r.ok ? 'ok  ' : 'FAIL'} ${r.id.padEnd(18)} ${r.name}：距離 ${r.distance} m ${r.reason ? '狙えない（' + r.reason + '）' : r.started ? '引かれた' : '始まらない'}  離す ${r.release ? 'E' + r.release.join(' ') : '—'}  着地 ${r.land ? 'E' + r.land[0] + ' N' + r.land[1] + ' H' + r.land[2] + '（' + r.seconds + ' 秒）' : '— 終わり E' + (r.end || []).join(' ')}  体力 ${r.life}`);
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
