// ページの中で動く共通部品
(() => {
  const g = __game, I = __skyInternals, c = g.P, K = g.keys;
  const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; c.life = 3; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
  const floorAt = (x, z, y, tol = .5) => { const f = g.st(x, z).filter(v => Math.abs(v - y) < tol); return f.length ? f.sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0] : null; };
  const clearKeys = () => { for (const k of Object.keys(K)) K[k] = false; };
  function reset(x, y, z, yaw) {
    clearKeys(); window.skySwing?.reset?.(); window.skyDash?.reset?.(false); quiet(); g.setMode('play');
    g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0);
    Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, edgeJump: false, edgeOff: null });
    for (let i = 0; i < 8; i++) { quiet(); g.advance(1 / 60); }
  }
  // 走らせる。ctl(i, c) が毎歩の操作（true を返すと終わり）。返り値は 60Hz の記録
  function run(sec, yaw, ctl) {
    const log = [];
    for (let i = 0; i < 60 * sec; i++) {
      quiet(); if (yaw != null) c.yaw = yaw; K.KeyW = true; K.ShiftLeft = true;
      const stop = ctl && ctl(i, c);
      g.advance(1 / 60);
      log.push([+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2), +Math.hypot(c.vel.x, c.vel.z).toFixed(2), c.state, c.onGround ? 1 : 0, +c.vel.y.toFixed(1)]);
      if (stop) break;
    }
    clearKeys(); return log;
  }
  window.F = { g, I, c, K, yawTo, quiet, floorAt, reset, run, jump: () => { c.jumpBuf = I.U.jumpBuffer || .15; } };
})();
(() => {
  const { g, I, c, K, yawTo, quiet, floorAt, reset, jump } = F; const N = g.NAV.nodes, SP = I.U.sprintSpeed;
  const stat = () => ({ ...g.stats });
  // 1 本の動き（経路の辺 a→b の向きへ走る）を入力だけで試す。cls：'U' 登る／'J' 縁から跳ぶ（跳び移る・降りる）。mode：'early'＝縁の 2.2 m 手前で跳ぶ（踏み切りが早い失敗）
  F.trial = function (a, b, cls, mode = 'auto', lead = 3) {
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, yaw = yawTo(ux, uz);
    let back = 0; while (back < lead && floorAt(a.x - ux * (back + .5), a.z - uz * (back + .5), a.y, .3) != null) back += .5;
    reset(a.x - ux * back, a.y, a.z - uz * back, yaw);
    const s0 = stat(), proj = () => (c.pos.x - a.x) * ux + (c.pos.z - a.z) * uz, r = v => +v.toFixed(2);
    let i0 = -1, iArr = -1, jumped = 0, jumpAt = null, stall = 0, ledge = 0, air = 0, minAfter = 99, dAfter = 0, pArr = null, lastP = [c.pos.x, c.pos.z], stuck = 0, trim = 0, land = null, stopBy = '', path = 0, pathArr = 0, px = c.pos.x, pz = c.pos.z, out = '', gim = null;
    for (let i = 0; i < 60 * 4.5; i++) {
      quiet(); c.yaw = yaw; K.KeyW = true; const p = proj(), hs = Math.hypot(c.vel.x, c.vel.z);
      if (i0 < 0 && p >= -.05) i0 = i;
      if (iArr < 0) {
        if (cls === 'U') { if (c.onGround && c.pos.y < b.y - .3 && i >= 3 && (p >= -.25 || hs < 1) && jumped < 4) { jump(); jumped++; } }
        else { const ahead = mode === 'early' ? 2.2 : .9; if (!jumped && c.onGround && i >= 4 && floorAt(c.pos.x + ux * ahead, c.pos.z + uz * ahead, c.pos.y, .5) == null) { jump(); jumped++; jumpAt = [r(c.pos.x), r(c.pos.y), r(c.pos.z)]; } }
      }
      g.advance(1 / 60);
      const hs2 = Math.hypot(c.vel.x, c.vel.z), ea = window.skyEdgeAssist.last;
      if (i0 >= 0) path += Math.hypot(c.pos.x - px, c.pos.z - pz); px = c.pos.x; pz = c.pos.z;
      if (i0 >= 0 && iArr < 0) { if (hs2 < SP * .5) stall++; if (c.state === 'ledge') ledge++; if (!c.onGround) air++; if (ea && ea.kind === 'landing') trim++; }
      if (iArr < 0 && i0 >= 0 && ['swing', 'zip', 'hook', 'ladder', 'wallrun'].includes(c.state)) { gim = c.state; iArr = i; pathArr = path; land = [r(c.pos.x), r(c.pos.y), r(c.pos.z)]; break; }
      if (iArr < 0 && i0 >= 0 && c.onGround && c.state === 'normal') {
        const arrived = cls === 'U' ? c.pos.y >= b.y - .45 && c.pos.y - a.y > .3 : jumped && air >= 4;
        if (arrived) { iArr = i; pathArr = path; pArr = [c.pos.x, c.pos.z]; land = [r(c.pos.x), r(c.pos.y), r(c.pos.z)]; }
      } else if (iArr >= 0) { minAfter = Math.min(minAfter, hs2); if (hs2 < 1 && !stopBy) stopBy = ea && (ea.kind === 'steer' || ea.kind === 'limit') ? 'edge' : c.state !== 'normal' ? c.state : 'wall';
        if (i - iArr >= 36) { dAfter = Math.hypot(c.pos.x - pArr[0], c.pos.z - pArr[1]); break; } }
      if (i % 30 === 29) { const d = Math.hypot(c.pos.x - lastP[0], c.pos.z - lastP[1]); stuck = d < .15 && c.onGround ? stuck + 1 : 0; lastP = [c.pos.x, c.pos.z]; if (stuck >= 2 && iArr < 0) break; }
    }
    for (const k of Object.keys(K)) K[k] = false;
    const s1 = stat(), ds = {}; for (const k of Object.keys(s1)) if (typeof s1[k] === 'number' && s1[k] !== s0[k] && k !== 'topSpeed') ds[k] = +(s1[k] - s0[k]).toFixed(2);
    const hit = land && Math.abs(land[1] - b.y) < .6 && Math.hypot(land[0] - b.x, land[2] - b.z) < 2.2;
    return { ok: iArr >= 0, gim, hit: !!hit, land, jumpAt, back, T: iArr >= 0 ? r((iArr - i0) / 60) : null, lost: iArr >= 0 ? r((iArr - i0 + 1) / 60 - pathArr / SP) : null, after: iArr >= 0 && !gim ? r(Math.max(0, .6 - dAfter / SP)) : 0,
      stall: r(stall / 60), ledge: r(ledge / 60), air: r(air / 60), trim: r(trim / 60), stopBy, jumped, ds, end: [r(c.pos.x), r(c.pos.y), r(c.pos.z)], endState: c.state, u: [r(ux), r(uz)] };
  };
  // 落下の着地：平らな所で高さ h から走りの速さで落とす
  F.landing = function (x, y, z, ux, uz, h, jumpFirst) {
    const yaw = yawTo(ux, uz); reset(x, y, z, yaw);
    for (let i = 0; i < 20; i++) { quiet(); c.yaw = yaw; K.KeyW = true; g.advance(1 / 60); }
    if (jumpFirst) jump(); else if (h > 0) { c.pos.y += h; c.onGround = false; c.vel.y = 0; }
    let landed = -1, minV = 99, d = 0, p0 = null, low = 0, impact = 0, roll = 0; const seq = [];
    for (let i = 0; i < 60 * 4; i++) { quiet(); c.yaw = yaw; K.KeyW = true; const vy = c.vel.y; g.advance(1 / 60); const hs = Math.hypot(c.vel.x, c.vel.z);
      if (landed < 0 && i > 2 && c.onGround) { landed = i; p0 = [c.pos.x, c.pos.z]; impact = vy; }
      if (landed >= 0) { minV = Math.min(minV, hs); if (hs < SP * .8) low++; if (window.skyLandingRoll?.active) roll++; seq.push(+hs.toFixed(1)); if (i - landed >= 60) { d = Math.hypot(c.pos.x - p0[0], c.pos.z - p0[1]); break; } } }
    for (const k of Object.keys(K)) K[k] = false;
    return { h, impact: +impact.toFixed(1), minV: +minV.toFixed(2), low: +(low / 60).toFixed(2), d1s: +d.toFixed(2), lost: +((SP - d) / SP).toFixed(2), seq: seq.filter((v, i) => i % 6 === 0).join(' ') };
  };
})();
