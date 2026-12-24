// ページの中の走者（shots.cjs・film.cjs が読み込む）。決まった所をまっすぐ走り、段の手前でジャンプを 1 回押す。動き・カメラはゲームのまま。
(() => {
  const g = __game, I = __skyInternals, c = g.P, K = g.keys, rr = g.debug.renderer, U = I.U, cam = g.debug.camera;
  const real = rr.render.bind(rr), clr = rr.clear.bind(rr); let draw = false, side = null, sideCam = null;
  rr.render = (scene, camera, ...a) => { if (!draw) return; if (side && camera === cam) { sideCam ||= cam.clone(); sideCam.fov = 42; sideCam.aspect = cam.aspect; sideCam.near = side.near; sideCam.far = cam.far; { const w = side.follow ? Math.max(0, (c.pos.x - side.to[0]) * R.d[0] + (c.pos.z - side.to[2]) * R.d[1]) : 0, x = R.d[0] * w, y = side.follow ? side.rise * Math.min(1, Math.max(0, 1 + ((c.pos.x - side.to[0]) * R.d[0] + (c.pos.z - side.to[2]) * R.d[1]) / 1.5)) : 0, z = R.d[1] * w; sideCam.position.set(side.at[0] + x, side.at[1] + y, side.at[2] + z); sideCam.up.set(0, 1, 0); sideCam.lookAt(side.to[0] + x, side.to[1] + y, side.to[2] + z); } sideCam.updateProjectionMatrix(); sideCam.updateMatrixWorld(true); camera = sideCam; } real(scene, camera, ...a); };
  rr.clear = (...a) => { if (draw) clr(...a); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 0; c.life = 3; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } U.gunOn = false; };
  let R = null;
  // s：{ from:[x,y,z], dir:[dx,dz], edge:縁までの距離（from から）, sec }。o.fast＝描かず体の動きだけ進める（数を回すとき）
  function start(s, o = {}) {
    for (const k of Object.keys(K)) K[k] = false; Object.assign(I.inputState, { on: false, id: null, x: 0, y: 0 }); window.skySwing?.reset?.(); window.skyDash?.reset?.(false); window.skyFlowVault?.reset?.(); quiet(); g.setMode('play');
    const l = Math.hypot(...s.dir), d = [s.dir[0] / l, s.dir[1] / l]; draw = false; side = null;
    g.placeAt({ x: s.from[0], y: s.from[1], z: s.from[2], yaw: yawTo(...d) }); c.vel.set(0, 0, 0); c.pitch = 0; window.skyRush?.reset?.();
    Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, edgeJump: false, edgeOff: null });
    for (let i = 0; i < (o.fast ? 10 : 40); i++) { quiet(); o.fast ? g.advance(1 / 60) : g.frameOnce(1 / 60); }
    R = { s, d, i: 0, fast: !!o.fast, press: o.press ?? .2, pressed: false, after: 0, done: false };
    if (o.side) { const m = s.edge + .3, h = s.look ?? 1.1, w = s.dist ?? 6.2, q = s.flip ? -1 : 1; const a = (o.angle ?? 0) * Math.PI / 180, ux = d[0] * Math.sin(a) - d[1] * Math.cos(a) * q, uz = d[1] * Math.sin(a) + d[0] * Math.cos(a) * q;   // angle：0＝真横、正＝前から。follow：人が縁を越えたら横を並んで走る
      side = { follow: !!o.follow, rise: 0, near: s.near ?? Math.max(.1, w - 1.9), at: [s.from[0] + d[0] * m + ux * w, s.from[1] + h + .5, s.from[2] + d[1] * m + uz * w], to: [s.from[0] + d[0] * m, s.from[1] + h, s.from[2] + d[1] * m] }; }
  }
  function one(shoot) {
    quiet(); const { s, d } = R, gone = (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1], v = Math.hypot(c.vel.x, c.vel.z);
    c.yaw = yawTo(...d); K.KeyW = !R.release; if (R.walk !== undefined) K.ShiftLeft = !!R.walk;   // release・walk：tools/gap/scan.cjs（前を離す・歩く）
    if (!R.pressed && c.onGround && v > 4 && s.edge - gone - .32 <= R.press * v) { R.pressed = R.press >= 0; if (R.pressed) c.jumpBuf = U.jumpBuffer || .15; }
    draw = shoot; R.fast ? g.advance(1 / 60) : g.frameOnce(1 / 60); draw = false; R.i++; if (R.i >= (s.sec || 1.9) * 60) R.done = true;
  }
  window.VAULT = { start, one, get R() { return R; }, frame(steps, shoot = true) {
    for (let k = 0; k < steps && !R.done; k++) one(shoot && k === steps - 1);
    K.KeyW = !R.done; return { done: R.done, i: R.i, p: [c.pos.x, c.pos.y, c.pos.z].map(q => +q.toFixed(2)), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(2), s: c.state, g: c.onGround ? 1 : 0, clip: document.body.dataset.skyHumanAction, ph: window.skyFlowVault?.pose()?.phase, url: shoot ? rr.domElement.toDataURL('image/jpeg', .85) : null };
  } };
})();
