// 滑って飛ぶ通しの見せ方（2026-12-27、docs/TEMPLE_GIMMICKS_2026-12-26.md の 6 章。本人「より長く技がカッコよく繋がる感じに…モーション含めて見直しして」）。
//   寺だけ。人の位置・速さ・当たりは変えない（絵とカメラだけ）。?flingShow=0 で前。
//   滑り 3 種（低く飛び込む・半身で片手を水に・立ったまま）→ 滝口で沈んで反る大跳び → 棒 → ひねり／大車輪からの 2 回宙返り → 前転で受けて走る。
//   姿勢の層は human-dodge.js（SKY_FLING.on のときだけ足す）、体の回転はここの pose、カメラは camera。
(root => {
  // 12/27：旧市街は、つながる道（?line=0 で前、town-line.js）のときだけ。長い滑り台・塔の筒・大飛びの形もここ。
  const q = new URLSearchParams(root.location?.search || ''), town = root.SKY_TOWN_LINE, on = (!town || town.on) && q.get('flingShow') !== '0' && !/nogim|nofling/.test(q.get('tv') || '');
  const LINE = !!town?.on;   // 旧市街のつながる道（town-line.js）
  const RIDE_ON = on && q.get('slideRide') !== '0';   // 12/28 滑っている間も体を動かす（human-dodge.js の RD_KEYS）。?slideRide=0 で前（1 つの形のまま滑る）
  root.SKY_FLING = Object.freeze({ on, ride: RIDE_ON });
  if (!on) return;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, TURN = Math.PI * 2;
  const calm = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? .25 : 1;
  const SHOW = { enter: .26, coil: .17, look: { low: { clip: 'flingLow', turn: 0, pitch: 1 }, carve: { clip: 'flingCarve', turn: 1.15, pitch: 0 }, surf: { clip: 'flingSurf', turn: .95, pitch: 0 } } };
  let s = null, last = null, side = 1;
  const cam = { distance: 0, y: 0, x: 0, z: 0, dv: 0 };
  // いまの勢いのまま飛ぶと、何秒後に体が何かに触れるか（宙返りをその前に終える）
  function contact(I, max = 1.6) {
    const { c, U } = I; for (let t = .1; t < max; t += 1 / 60) if (!I.oe(c.pos.x + c.vel.x * t, c.pos.y + .03 + c.vel.y * t - .5 * U.gravity * t * t, c.pos.z + c.vel.z * t, c.r, 1.6)) return t; return max;
  }
  function step(dt) {
    const I = root.__skyInternals, c = I?.c; if (!c) return; if (I.modeRef() !== 'play' || I.z.over) { if (I.modeRef() !== 'pause') s = last = null; return; } if (!(dt > 0)) return;
    const Z = root.skySlopeSlide, plain = RIDE_ON && c.state === 'slide' && !Z?.lip && !(town && Z?.slope?.end && Z.active) && (Z?.active || s?.plain), end = town && Z?.active && !Z.lip ? Z.slope?.end : null, lip = Z?.lip || end && { at: end }, F = c.swingFlight, tube = town && root.skyTowerTunnel?.active?.();
    const D = town && root.skyTownLine?.dive; if (D) { if (!s?.dive) s = { kind: 'fly', t: 0, T: D.T, yaw: Math.atan2(D.x, D.z), side, land: true, dive: true }; s.t += dt; return; }   // 塔の口から頭から飛び込む
    if (tube) { if (s?.kind !== 'tube') s = { kind: 'tube', t: 0, yaw: Math.atan2(-1, 0), side }; s.t += dt; return; }
    if (s?.kind === 'tube' && c.state === 'normal' && !c.onGround) { const G = root.skyTownLine?.flight; s = { kind: 'sky', t: 0, T: G ? G.T : contact(I, 3.2), yaw: Math.atan2(c.vel.x, c.vel.z), side: s.side, far: !!G }; root.skyLandingRoll?.arm?.(s.T + .4, true); }
    if (s?.kind === 'sky' && c.state === 'normal' && !c.onGround) { s.t += dt; return; }
    if (plain) {   // 先の切れていないふつうの坂・屋根：前は、銃を構えてしゃがんだ 1 コマのまま滑っていた。坂を抜けて滑りが終わるまで続け、終わり際に起きる
      if (!s?.plain) { side = -side; s = { kind: 'slide', plain: true, t: 0, look: SHOW.look.low, grade: 0, side }; }
      s.t += dt; s.left = Z.active ? 9 : Math.max(0, 1.2 - (c.slideT || 0)); s.grade += ((Z.active ? Math.atan(Z.slope?.grade || 0) : 0) - s.grade) * (1 - Math.exp(-dt * 12)); if (Math.hypot(c.vel.x, c.vel.z) > .5) s.yaw = Math.atan2(c.vel.x, c.vel.z); s.yaw ??= c.yaw + Math.PI;
      const p = slideP(c); s.p = s.p == null ? p : s.p + clamp(p - s.p, -4 * dt, 5 * dt); ride(c, dt); return;
    }
    if (s?.plain) s = null;
    if (lip) {
      const v = Math.max(1, Math.hypot(c.vel.x, c.vel.z));
      if (s?.kind !== 'slide') { side = -side; s = { kind: 'slide', t: s?.dive ? SHOW.enter * 1.1 : 0, look: SHOW.look[Z.slope?.look] || SHOW.look.low, grade: Math.atan(Z.slope?.grade || 0), side }; }
      s.t += dt; s.left = Math.hypot(lip.at[0] - c.pos.x, lip.at[1] - c.pos.z) / v; s.yaw = Math.atan2(c.vel.x, c.vel.z);
      if (root.skyFlowSmooth) { const p = slideP(c); s.p = s.p == null ? p : s.p + clamp(p - s.p, -4 * dt, 5 * dt); } ride(c, dt);   // 12/28 短い坂では、滑り始めから踏み切り前の形へ 1 コマで飛んでいた：形の進みに上限を付ける
    } else if (s?.kind === 'slide' && c.state === 'normal' && !c.onGround) { s = { kind: 'fly', t: 0, T: contact(I), yaw: s.yaw, side: s.side, land: Z?.lastLip?.to === 'land' }; root.skyLandingRoll?.arm?.(s.T + .3, true); }
    else if (F?.style && c.state === 'normal' && !c.onGround) { if (s?.of !== F) { s = { kind: F.style, of: F, t: 0, T: contact(I), yaw: Math.atan2(F.direction[0], F.direction[1]), side }; root.skyLandingRoll?.arm?.(s.T + .3, true); } }
    else if (s?.kind === 'fly' && !F && c.state === 'normal' && !c.onGround) { /* 着くか、棒をつかむまで */ }
    else if (s) { if (F && !F.style && c.state === 'normal' && !c.onGround) root.skyLandingRoll?.arm?.(.3, true); s = null; }
    else if (F && c.state === 'normal' && !c.onGround) root.skyLandingRoll?.arm?.(.3, true);
    if (s && s.kind !== 'slide') s.t += dt;
  }
  // 滑っている間の動きの進み（1 で 1 周）。速いほど少し速く。体ごとの傾き・向きの振れも、手をつく側に合わせる。周期の違う揺れを足して、同じ動きの繰り返しに見せない
  const RIDE = { low: { sec: 1.9, roll: .15, yaw: .16, nod: .05 }, carve: { sec: 1.3, roll: .07, yaw: .14, nod: .03 }, surf: { sec: 1.0, roll: .10, yaw: .12, nod: .03 } };
  function ride(c, dt) { if (!RIDE_ON) return; const R = RIDE[s.look.clip.slice(5).toLowerCase()], v = Math.hypot(c.vel.x, c.vel.z), go = smooth(.5, 2.5, v); s.go = s.go == null ? go : s.go + (go - s.go) * (1 - Math.exp(-dt * 8)); s.u = (s.u ?? .8) + dt / R.sec * (.85 + .4 * smooth(6, 14, v)) * (1 + .18 * Math.sin(s.t * 2.3)) * s.go; }   // 壁に当たって止まっている間（go 0）は動かさない
  // 長い滑り台（3 秒）は、途中で形を替える：低く → 半身で片手を滑らせる → 立って両腕を広げる → 低く丸まって筒へ
  const Z_LONG = c => LINE && c.pos.z < -6.9 && c.pos.z > -9.8 && c.pos.x > 2;   // 東の塔の長い滑り台：低い姿勢のまま、速くなるほど深く寝る
  const slideP = c => s.left < SHOW.coil ? .6 + .4 * (1 - s.left / SHOW.coil) : Math.min(LINE ? .33 + .15 * smooth(7, 14, Math.hypot(c.vel.x, c.vel.z)) : .55, s.t / SHOW.enter * .4);   // 滑りの形の進み（0.6 から先は、飛び出す前に沈む）
  function pose() {
    const kick = root.skyWallKicks?.pose?.(); if (kick) return kick; if (root.skyWallKicks?.active) return null;   // 壁を 1 回蹴る道（wall-kicks.js、?kicks=1）
    const own = town ? root.skyLineMoves?.pose?.() : root.skyAscent?.pose?.(); if (own) return own; if (town && root.skyLineMoves?.active?.id === 'wall') return null;   // つながる道の決まった技（line-moves.js）。壁を駆け上がる間は、ゲームの壁走りの絵
    const I = root.__skyInternals, c = I?.c; if (!s || !c) return null; const base = { leap: true, just: s.kind, kind: 'fling', twist: 0, roll: 0, clip: 0, hold: 1, style: null, mirror: s.side, quick: 26, needs: true };
    if (s.kind === 'slide') { const long = Z_LONG(c), k = long ? SHOW.look.low : s.look, p = s.p ?? slideP(c), out = 1 - smooth(.6, 1, p), dir = smooth(0, .4, p) * out;
      const name = k.clip.slice(5).toLowerCase(), R = RIDE[name], w = RIDE_ON && s.u != null ? s.go * smooth(.1, .36, s.t) * (1 - smooth(.6, .86, p)) : 0, a = TURN * (s.u || 0), sway = w * calm;
      if (w) return { ...base, phase: p, pitch: s.grade * k.pitch * dir + R.nod * Math.sin(a * 2 + 1) * sway, roll: R.roll * Math.cos(a - .5) * s.side * sway, ride: { clip: 'dodgeMove_ride_' + name, u: s.u - Math.floor(s.u), k: w }, moveClip: 'dodgeMove_' + k.clip, movePhase: p, yaw: s.yaw + (k.turn * dir + R.yaw * Math.sin(a - .3) * sway) * s.side, low: c.pos.y + (root.skyFlowSmooth?.lift || 0), air: false, up: false };
      return { ...base, phase: p, pitch: s.grade * k.pitch * dir, moveClip: 'dodgeMove_' + k.clip, movePhase: p, yaw: s.yaw + k.turn * s.side * dir, low: c.pos.y + (root.skyFlowSmooth?.lift || 0), air: false, up: false }; }
    const air = { hip: c.pos.y + .92, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: s.yaw };
    if (root.skyLineMoves) { const y = root.__game?.st?.(c.pos.x, c.pos.z).filter(v => v < c.pos.y + .3).sort((a, b) => b - a)[0]; if (y != null) air.floor = Math.max(air.floor, y - .02); }   // 旧市街：本当の床の高さ（下と同じ理由）
    if (s.dive) { const M = town.MOUTH; air.floor = M.y - M.grade * Math.max(0, M.x - c.pos.x); }   // 床の高さから浮いた分だけを、着いた後に戻す（−9 のままだと、滑り始めの数コマ、体の絵が 3 m 浮いた）
    if (LINE) {   // 回る・飛ぶは、蹴る・掴む・受けるのどれかから。棒を離した後は、振れの勢いのまま後ろへ（前へ回るのは勢いと逆）
      if (s.dive) { const p = clamp(s.t / s.T); return { ...base, ...air, phase: p, pitch: -.12 * smooth(.3, 1, p), moveClip: 'dodgeMove_lineHop', movePhase: p }; }
      if (s.kind === 'fly') { const p = clamp(s.t / (s.land ? s.T : .62)); return { ...base, ...air, phase: p, pitch: s.land ? 0 : .3 * smooth(.3, .8, p), moveClip: 'dodgeMove_' + (s.land ? 'flingDrop' : 'lineToBar'), movePhase: p }; }
      if (s.kind === 'sky' && s.far) { const p = clamp(s.t / Math.max(.5, s.T - .02)); return { ...base, ...air, phase: p, pitch: -TURN * smooth(.03, .50, p) - .12 * smooth(.84, .97, p), moveClip: 'dodgeMove_lineFar', movePhase: p }; }
      if (s.kind === 'glide') { const p = clamp(s.t / .8); return { ...base, ...air, phase: p, pitch: -.35 * (1 - smooth(0, .35, p)) + .22 * smooth(.35, .8, p), moveClip: 'dodgeMove_lineToBar', movePhase: p }; }   // 棒から棒へ：回らずに伸びて渡る（12/28 登る道）
      if (s.kind === 'giant' || s.kind === 'cork') { const p = clamp(s.t / Math.max(.35, s.T - .03)), from = .75; return { ...base, ...air, phase: p, pitch: -from - (TURN - from) * smooth(0, .84, p) - .1 * smooth(.84, 1, p), moveClip: 'dodgeMove_lineFlyaway', movePhase: p }; }
    }
    if (s.kind === 'fly') { const T = s.land ? s.T : .62, p = clamp(s.t / T); return { ...base, ...air, phase: p, pitch: (s.land ? .34 * smooth(.08, .3, p) * (1 - smooth(.5, .85, p)) : .62 * smooth(.08, .36, p) * (1 - .55 * smooth(.62, .9, p))) * calm, moveClip: 'dodgeMove_' + (s.land ? 'flingDrop' : 'flingFly'), movePhase: p }; }
    // 筒の中は丸まり、抜けたら大の字で町を見渡し、落ちながら 1 回転して足から受ける
    if (s.kind === 'tube') return { ...base, ...air, phase: .5, pitch: -.5 - 1.1 * clamp(s.t / .4), moveClip: 'dodgeMove_flingGiant', movePhase: .45 };
    // 大飛び（遠い方）：1 回転と半分ひねりながら上がり、大の字で町を見渡し、落ちながら 1 回転して足から受ける。近い方は前の形
    if (s.kind === 'sky') { const p = clamp(s.t / Math.max(.5, s.T - .05)); return { ...base, ...air, phase: p, pitch: (.5 * smooth(.16, .5, p)) * calm + (TURN - .5 * calm) * smooth(.62, .93, p), moveClip: 'dodgeMove_flingSky', movePhase: p }; }
    const T = Math.max(.35, s.T - .07), p = clamp(s.t / T);
    if (s.kind === 'giant') return { ...base, ...air, phase: p, pitch: TURN * (s.T > .8 ? 2 : 1) * smooth(.08, .86, p) - .7 * (1 - smooth(0, .2, p)), moveClip: 'dodgeMove_flingGiant', movePhase: p };
    if (s.kind === 'cork') return { ...base, ...air, phase: p, pitch: TURN * smooth(.05, .82, p) - .7 * (1 - smooth(0, .2, p)), twist: TURN * smooth(.18, .8, p) * s.side, moveClip: 'dodgeMove_flingCork', movePhase: p };
    if (s.kind === 'layout') return { ...base, ...air, phase: p, pitch: TURN * smooth(.04, .84, p) - .7 * (1 - smooth(0, .2, p)), moveClip: 'dodgeMove_flingLayout', movePhase: p };   // 体を伸ばしたままの前宙
    return null;
  }
  // カメラ：棒へ飛ぶ間だけ引く。棒を離した後は、速さの分だけ勝手に遠くなって宙返りが小さく見えるので、その分寄せる。大車輪の間は、回る体ではなく棒の下を見続ける（体と一緒に上下に振られない）。
  function camera(dt) {
    const I = root.__skyInternals, c = I?.c; if (!c || !(dt > 0)) return cam; dt = Math.min(dt, .066); if (root.skyLineMoves) cam.orbit = root.skyLineMoves.orbit(dt); else if (root.skyAscent) cam.orbit = root.skyAscent.orbit(dt); if (root.skyWallKicks) cam.orbit = (cam.orbit || 0) + root.skyWallKicks.orbit(dt);
    const G = c.state === 'swing' && c.swing?.bar?.giant && !c.swing.spun ? c.swing : null, far = (root.skyWallKicks?.active ? root.skyWallKicks.near() : root.skyLineMoves?.active ? root.skyLineMoves.near() : root.skyAscent?.active ? root.skyAscent.near() : G ? .9 : s?.kind === "giant" ? -1 : s?.kind === "cork" || s?.kind === "layout" ? -.4 : s?.kind === "fly" ? .9 : s?.kind === 'sky' && s.far && root.skyLineMoves ? -1.1 * smooth(.08, .3, s.t / s.T) * (1 - smooth(.8, 1, s.t / s.T)) : s?.kind === 'sky' ? .7 * (1 - smooth(.72, 1, s.t / s.T)) : 0) * calm, w = far > cam.distance || far < 0 ? 7 : 3.6;
    for (let i = 0; i < 4; i++) { const h = dt / 4; cam.dv += ((far - cam.distance) * w * w - 2 * w * cam.dv) * h; cam.distance += cam.dv * h; }
    if (G) { const k = 1 - Math.exp(-dt * 14), x = G.pivot[0] - c.pos.x, y = G.pivot[1] - 2.15 + .55 - c.pos.y, z = G.pivot[2] - c.pos.z;
      if (last !== G) { last = G; G.camK = 0; } G.camK += (1 - G.camK) * k; cam.x = x * G.camK; cam.y = y * G.camK; cam.z = z * G.camK; cam.on = true; }
    else { const k = Math.exp(-dt * 6); cam.x *= k; cam.y *= k; cam.z *= k; cam.on = Math.hypot(cam.x, cam.y, cam.z) > .02; }
    if (root.skyAscent) { const y = root.skyAscent.low(dt), x = root.skyAscent.west(dt); if (y || x) { cam.x = x; cam.y = y; cam.on = true; } const P = root.skyAscent.pin?.(dt); if (P) { cam.x = x + P[0]; cam.z = P[1]; cam.on = true; } }   // 塔へ登る道（temple-ascent.js）：軒の下でぶら下がる間だけ、カメラを下げる
    return cam;
  }
  root.skyFlingShow = { step, pose, camera, SHOW, get state() { return s; } };
})(typeof window !== 'undefined' ? window : globalThis);
