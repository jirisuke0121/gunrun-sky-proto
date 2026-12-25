// ページの中の舞台（tools/strike/shots.cjs が読み込む）：まっすぐな通路を走る人の前に追手を置き、決めた距離でかわし（red：赤）を合わせる。動き・カメラはゲームのまま。
(() => {
  const g = __game, I = __skyInternals, c = I.c, K = g.keys, rr = g.debug.renderer, cam = g.debug.camera, dt = 1 / 60;
  const real = rr.render.bind(rr), clr = rr.clear.bind(rr); let draw = false, side = null;
  rr.clear = (...a) => { if (draw) clr(...a); };
  // 横から撮るときも 1 コマに 1 回だけ描く（ゲームのそのコマの描画のカメラを差し替える。2 回描くと追手の姿勢が 2 重に掛かる）
  rr.render = (sc, k, ...a) => { if (!draw) return; if (!side || k !== cam) return real(sc, k, ...a);
    const p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, w = side.follow ? (c.pos.x - side.at[0]) * side.d[0] + (c.pos.z - side.at[2]) * side.d[1] : 0, V = p.constructor;
    const mid = new V(side.at[0] + side.d[0] * (w + side.ahead), side.at[1] + side.look, side.at[2] + side.d[1] * (w + side.ahead)), a0 = side.angle, nx = side.d[0] * Math.sin(a0) - side.d[1] * Math.cos(a0), nz = side.d[1] * Math.sin(a0) + side.d[0] * Math.cos(a0);
    cam.position.set(mid.x + nx * side.dist, mid.y + side.up, mid.z + nz * side.dist); cam.lookAt(mid); cam.fov = side.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); real(sc, k, ...a);
    cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
  const free = (x, y, z) => g.freeAt(x, y + .1, z, .35, 1.7) && !!I.raycast(x, y + .4, z, 0, -1, 0, .6);
  function lanes(L, W = .8, minY = -9) { const out = []; for (const q of g.NAV.nodes) { if (q.y < minY) continue; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, dx = Math.cos(a), dz = Math.sin(a); let ok = true; for (let d = -1; ok && d <= L; d += .5) for (const s of [-W, 0, W]) if (!free(q.x + dx * d - dz * s, q.y, q.z + dz * d + dx * s)) { ok = false; break; } if (ok) out.push({ x: q.x, y: q.y, z: q.z, d: [dx, dz] }); } } return out; }
  for (const k of ['skyDash', 'skyJumpPickups', 'skyWeaponDrops']) if (window[k]) window[k].step = () => {};   // 拾い物・DASH の輪は使わない（拾った回だけ速くなる）
  I.ue.traverse?.(o => { if (o.name === 'DASH pickups and effects') Object.defineProperty(o, 'visible', { get: () => false, set() {} }); });
  let CLOCK = null; const calm = () => { c.invuln = 0; I.z.spawnT = I.z.surgeT = 1e9; if (CLOCK === null) I.z.t = Math.min(Math.max(I.z.t, 20), 40); c.life = 3; I.U.gunOn = false; };
  let cast = [], S = null, sk = window.skyStrike;
  // o：{ lane, zs:[[前 m, 横 m],…], press:いちばん近い追手との距離で押す, start:助走, view, dog, big, standing, seed }
  function start(o) {
    side = null; draw = false; for (const k of Object.keys(K)) K[k] = false; window.skyDodgeShow?.reset?.(); window.skyAutoDodge?.reset?.(); window.skyParry?.reset?.(); window.skyFlowVault?.reset?.(); calm();
    CLOCK = o.clock ?? null; I.z.t = CLOCK ?? 20;   // 舞台の時計は 20 秒（clock があればその秒）から進む。止めると、当たった追手が放されない
    const L = o.lane, [dx, dz] = L.d, need = o.zs.length; let guard = 0; I.z.spawnT = 0; while (I.Jt.filter(z => !z.dead && !z.remove && !z.dog).length < need && guard++ < 1200) { c.invuln = 1e9; I.z.t = Math.min(I.z.t, 40); g.advance(dt); } calm();
    const list = I.Jt.filter(z => !z.dead && !z.remove && !z.dog && !z.boss); cast = list.slice(0, need); if (o.dog) { cast[0].kind = null; cast[0].dog = false; window.skyZombieTypes.dressDog(cast[0]); } if (o.boss) { const b = window.skyBossZombie, q = b.build ? b.build(g, L.x, L.y, L.z) : new g.Zombie(L.x, L.y, L.z); b.dress(q, 12); if (!I.Jt.includes(q)) I.Jt.push(q); cast[0] = q; } for (const z of I.Jt) if (!cast.includes(z)) { z.dead = true; z.remove = true; if (z.m?.root) z.m.root.visible = false; } for (let i = 0; i < 3; i++) g.advance(dt);
    g.placeAt({ x: L.x, y: L.y + .002, z: L.z, yaw: Math.atan2(-dx, -dz) }); c.vel.set(0, 0, 0); c.pitch = 0; c.state = 'normal'; window.skyRush?.reset?.(); sk.reset(); sk.charges = o.charges ?? 1;
    const put = () => cast.forEach((z, i) => { const [f, s] = o.zs[i]; z.pos.set(L.x + dx * f - dz * s, L.y + .002, L.z + dz * f + dx * s); z.vel.set(0, 0, 0); z.act = z.rise = z.fall = null; z.spawnT = 0; z.stun = .2; z.atkT = 0; z.atkCD = 1; z.onGround = true; z.hp = o.hp ?? 8; z.yaw = Math.atan2(dx, dz); });
    for (let i = 0; i < 40; i++) { put(); calm(); c.pos.set(L.x, L.y + .002, L.z); c.vel.set(0, 0, 0); g.frameOnce(dt); }
    cast.forEach(z => { z.stun = 0; }); S = { o, i: 0, pressed: -1, front: -1, L };
    if (o.view === 'side') side = { at: [L.x, L.y, L.z], d: L.d, follow: o.follow !== false, ahead: o.ahead ?? 1.4, look: 1.05, up: .55, dist: o.dist ?? 4.6, angle: (o.angle ?? 0) * Math.PI / 180, fov: 48 };
  }
  function one(shoot) {
    const { o, L } = S; calm(); for (const z of I.Jt) { if (!cast.includes(z)) { z.dead = z.remove = true; if (z.m?.root) z.m.root.visible = false; } else if (o.safe !== false) { z.atkCD = 5; z.atkT = 0; } } c.yaw = Math.atan2(-L.d[0], -L.d[1]); K.KeyW = !o.standing; if (o.still && S.pressed < 0) for (const z of cast) { z.stun = .1; z.vel.x = z.vel.z = 0; }   // still：押すまで追手をその場に立たせておく（横を走り抜ける場面）
    const near = Math.min(...cast.map(z => Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z)));
    
    if (S.pressed < 0 && (o.after !== undefined ? S.front >= 0 && S.i - S.front >= o.after : o.press !== undefined ? near <= o.press : S.i >= (o.at ?? 0))) { S.pressed = S.i; S.took = window.skyAutoDodge.tryDodge(cast[0], { manual: true, red: !!o.red, floorOnly: !o.red }); }
    if (o.jump !== undefined && S.pressed >= 0 && S.i - S.pressed === o.jump) c.jumpBuf = .15;
    if (o.hopAt !== undefined && S.pressed < 0 && near <= o.hopAt && !S.hopped) { S.hopped = true; c.jumpBuf = .15; }
    if (o.slideAt !== undefined && S.pressed < 0 && near <= o.slideAt && !S.slid) { S.slid = true; c.crouchPressed = true; }
    draw = shoot; g.frameOnce(o.real ? dt * window.skyTimeScale(dt) : dt); draw = false; S.i++;   // real：実時間で進める（見せ場のスローをそのまま撮る）
    const m = sk.move; return { i: S.i - 1 - S.pressed, near: +near.toFixed(2), phase: m?.phase || '', p: m ? +sk.rules.progress(m.t, m.contact, m.swing).toFixed(2) : -1, y: +(c.pos.y - L.y).toFixed(2), fly: window.skyAutoDodge.flying ? 1 : 0, v: +Math.hypot(c.vel.x, c.vel.z).toFixed(2), z: cast.map(z => [+Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z).toFixed(1), +(z.pos.y - L.y).toFixed(2), +(z.stun || 0).toFixed(1), z.dead ? 1 : 0]), n: sk.charges, tri: sk.view?.count };
  }
  window.STAGE = { start, one, lanes, get cast() { return cast; }, get S() { return S; }, url: () => rr.domElement.toDataURL('image/jpeg', .9) };
})();
