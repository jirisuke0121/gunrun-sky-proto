// 撮り比べの走者（ページの中で動く。film.cjs が読み込む）。操作だけを台本で決め、動きはゲームの物理・カメラはゲームのまま。
(() => {
  const g = __game, I = __skyInternals, c = g.P, K = g.keys, rr = g.debug.renderer, U = I.U;
  const real = rr.render.bind(rr), clr = rr.clear.bind(rr); let draw = false;
  rr.render = (...a) => { if (draw) real(...a); }; rr.clear = (...a) => { if (draw) clr(...a); };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 0; c.life = 3; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } U.gunOn = false; };
  const floorAt = (x, z, y, tol = .5) => { const f = g.st(x, z).filter(v => Math.abs(v - y) < tol); return f.length ? f.sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0] : null; };
  const jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
  const key = type => { for (const t of [window, document]) t.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); };
  let tapK = null; const tap = () => { if (tapK != null) return; key('keydown'); tapK = 3; }, untap = () => { if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; } };
  function reset(x, y, z, yaw) {
    for (const k of Object.keys(K)) K[k] = false; window.skySwing?.reset?.(); window.skyDash?.reset?.(false); quiet(); g.setMode('play');
    g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); c.pitch = 0;
    Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, edgeJump: false, edgeOff: null });
    for (let i = 0; i < 30; i++) { quiet(); g.frameOnce(1 / 60); }
  }
  // 親指：世界の向き yaw へ倒す（画面の向き基準。スマホの既定の操作と同じ）
  const stick = yaw => { const a = Math.atan2(Math.sin(window.skyFollowCamera.view.yaw - yaw), Math.cos(window.skyFollowCamera.view.yaw - yaw)); Object.assign(I.inputState, { on: true, id: 1, x: Math.sin(a), y: -Math.cos(a) }); };
  let R = null;
  const plays = {
    spine: ch => { const t0 = ch[0]; let back = 0; while (back < 3 && floorAt(t0.A[0] - t0.u[0] * (back + .5), t0.A[2] - t0.u[1] * (back + .5), t0.A[1], .3) != null) back += .5;
      const s = { k: 0, phase: 'approach', jumped: 0, air: 0, ph0: 0, yaw: yawTo(...t0.u) }; ch = ch.map(t => ({ ...t, way: t.way.slice() }));
      reset(t0.A[0] - t0.u[0] * back, t0.A[1], t0.A[2] - t0.u[1] * back, s.yaw);
      const turn = (target, rate) => { const d = Math.atan2(Math.sin(target - s.yaw), Math.cos(target - s.yaw)); s.yaw += Math.max(-rate, Math.min(rate, d)); };
      return { pre(i) { const t = ch[s.k]; if (!t) return true;
        if (t.cls === 'G') return true;
        const dx = t.A[0] - c.pos.x, dz = t.A[2] - c.pos.z, d = Math.hypot(dx, dz), pr = -(dx * t.u[0] + dz * t.u[1]);
        if (s.phase === 'approach') { while (t.way.length > 1 && Math.hypot(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z) < .9) t.way.shift();
          if ((d < .7 || (pr > -.3 && d < 1.6)) && Math.abs(c.pos.y - t.A[1]) < 1) { s.phase = 'do'; s.ph0 = i; s.jumped = 0; s.air = 0; } else if (t.way.length > 1) turn(yawTo(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z), .12); else turn(yawTo(dx, dz), .12); }
        if (s.phase === 'do') { turn(yawTo(...t.u), .2);
          if (t.cls === 'U') { if (c.onGround && c.pos.y < t.B[1] - .3 && s.jumped < 4) { jump(); s.jumped++; } }
          else if (!s.jumped && c.onGround && floorAt(c.pos.x + t.u[0] * .9, c.pos.z + t.u[1] * .9, c.pos.y, .5) == null) { jump(); s.jumped++; } }
        stick(s.yaw); },
      post(i) { const t = ch[s.k]; if (s.phase === 'do') { if (!c.onGround) s.air++;
        const arrived = c.onGround && c.state === 'normal' && (t.cls === 'U' ? c.pos.y >= t.B[1] - .45 && c.pos.y - t.A[1] > .3 : s.jumped && s.air >= 4);
        if (arrived) { s.k++; s.phase = 'approach'; s.ph0 = i; } } if (i - s.ph0 > 240) return true; } }; },
    slide: () => { reset(37, 13.8, -8, yawTo(-1, 0)); let r = 0; return { pre(i) { c.yaw = yawTo(-1, 0); if (i === 0) c.crouchPressed = true; K.KeyW = !(r = r || c.pos.x < 34); if (i > 460) return true; } }; },
    bars: () => { reset(20.25, 5.7, 3, yawTo(1, 0)); return { pre(i) { const a = window.skySwing.active; if (!a) c.yaw = yawTo(1, 0); K.KeyW = true; if (i === 12) jump(); if (a && a.angle >= .7 && a.omega > 1.1) tap(); if (i > 330) return true; } }; },
    // 屋上で円を描いて曲がる → 逆へ切り返す
    turn: () => { reset(-13.5, 8, 9, yawTo(0, 1)); let yaw = yawTo(0, 1); return { pre(i) { const r = i < 25 ? 0 : i < 100 ? 1.75 : i < 175 ? -1.75 : 0; yaw += r / 60; stick(yaw); if (i > 190) return true; } }; },
    // 中央の建物の西の壁を走る
    wall: () => { reset(-14.75, 0, 4, yawTo(0, -1)); return { pre(i) { K.KeyW = true; c.yaw = yawTo(0, -1) - (c.onGround && c.pos.z < 0 ? .12 : 0); if (!c.jd && c.onGround && c.pos.z < -1.2) { jump(); c.jd = 1; } if (i === 0) c.jd = 0; if (i > 170) return true; } }; },
    // 後半の通し（鐘楼の先から）
    spine2: ch => plays.spine(ch.slice(8)),
  };
  window.FILM = {
    start(name, arg) { draw = false; Object.assign(I.inputState, { on: false, id: null, x: 0, y: 0 }); R = plays[name](arg); R.i = 0; R.done = false; },
    frame(steps, shoot = true) {
      for (let s = 0; s < steps && !R.done; s++) { quiet(); if (R.pre(R.i)) { R.done = true; break; } draw = shoot && s === steps - 1; g.frameOnce(1 / 60); untap(); draw = false; if (R.post?.(R.i)) R.done = true; R.i++; }
      const cam = g.debug.camera, e = cam.matrixWorld.elements;
      // 人の足元・頭の画面位置
      const V = cam.position.clone(), pr = (x, y, z) => { V.set(x, y, z).project(cam); return [+((V.x + 1) / 2).toFixed(3), +((1 - V.y) / 2).toFixed(3)]; };
      return { done: R.done, i: R.i, p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(2), vy: +c.vel.y.toFixed(1), s: c.state, g: c.onGround ? 1 : 0, fov: +cam.fov.toFixed(1),
        roll: +(Math.atan2(e[1], Math.hypot(e[0], e[2])) * 57.3).toFixed(1), dist: +Math.hypot(cam.position.x - c.pos.x, cam.position.y - c.pos.y - 1.1, cam.position.z - c.pos.z).toFixed(2), foot: pr(c.pos.x, c.pos.y, c.pos.z), head: pr(c.pos.x, c.pos.y + 1.75, c.pos.z), clear: window.skyCameraClearance, view: document.body.dataset.skyHumanView, url: shoot ? g.debug.renderer.domElement.toDataURL('image/jpeg', .86) : null };
    } };
})();
