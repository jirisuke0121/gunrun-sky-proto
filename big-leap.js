// 犬の大跳びと、壁・箱を蹴って返り討ちにする技（2026-12-26、docs/BIG_LEAP_2026-12-26.md）。試作：?bigLeap=1 のときだけ（?bigLeap=all＝犬が必ずいて、間隔も短い。見るため）。rule-flags.js の RULE。
// 本人「犬やゾンビが飛びかかってくる攻撃パターンを入れて、人間側もタイミングよくジャンプ交わしを入れると、近くの壁や障害物を使って、このシーンみたいに技決められるといいよね」→「そうして」
//   ・犬：4.5〜7 m 先で 0.45 秒沈んでうなる → 約 0.8 秒の弧で跳ぶ。着く所は踏み切った瞬間に決める（動けば避けられる）。1 体ずつ・間隔をあける。
//   ・赤で合わせる（着くまで 0.5 秒から）：近くの壁か箱を蹴って上がり → 宙で振り返り → 跳んで来た犬を横から蹴り飛ばす。どちらも無ければ、床から跳んで同じ横蹴り。
//   ・オレンジで合わせる：今の横でんぐり返し（犬は上を越えて先へ着く）。
// 人を動かすのは auto-dodge.js の flight（速さの上限・無敵・入力の固定は今の技と同じ口）。ここは犬の動き・行き先の計画・姿勢・カメラ・時間の速さ。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), flag = q.get('bigLeap'), ON = flag === '1' || flag === 'all', ALL = flag === 'all';
  const LEAP = Object.freeze({
    near: 4.4, far: 12, dy: .6,                // m：踏み切る時の人との距離の下限・探す距離・高さの差
    min: 4, max: 13.8,                        // m：跳ぶ長さ（人の行き先まで）
    crouch: .5, lock: .10, follow: 4.2, base: .76, per: .022, tMin: .84, tMax: 1.02,   // s：構える長さ・構えながら追う速さの上限（m/s。逃げる人には走りながら低く構え、向かって来る人には止まって沈む）・宙の長さ＝base + per × 跳ぶ長さ
    arc: 1.15, land: .35, lead: .96,           // m：弧の高さ・着く時の高さ（噛む高さ）・人の動きを先読みする割合（12/26：まっすぐ走り続けると噛まれる。前の .85 では 1.5 m 後ろに落ちて、押さなくても噛まれなかった）
    gap: ALL ? 4 : 15, first: ALL ? 3 : 10, retry: 1.2,   // s：次までの間隔・ランの始めから・条件が合わなかった時
    red: 1.04, cueR: 1.7, bite: 1.3, biteY: 1.25, stun: .55,   // 着くまで red 秒から赤・着く所が cueR m 以内なら合図・噛む範囲・外した後の止まり
    // 人の技（どれもゲームの秒・m）
    wall: 3.4, wallNear: .40, wallUp: .72, box: 3.4, boxMin: .45, boxMax: 1.35, speed: 6, jump: .20, off0: .95, plant: .10, turn: .36, hang: .06, meet: 1.15, meetFloor: 1.25, up: 1.1, upFloor: .72, dogMin: 4.0, dogV: 9.5,
    skim: .14, off: .72, foot: .94, dogR: .50, dogUp: .50, bow: 1.25, eye: 1.2, stand: 1.7, tilt: 0,   // off：壁から離れて蹴る距離・foot：足が届く距離・dogR：犬の体の中心から鼻先側の厚み・dogUp：犬の足元から、足が当たる高さまで（絵で合わせた：足先が首に来る）・bow：横へふくらむ弧（カメラの真上を通って画面をふさがない）・eye：これより近い犬は描かない
    fling: 12, flingUp: 3.6, g: 21, damage: 9, bowl: 1.0,
    film: Object.freeze({ run: 1, air: .72, slow: .36, stop: .07, stopK: .04, hold: .14, holdK: .36, out: .24, back: .55, angle: 2.9, cut: 1.9, distance: -.25, height: -.05, focusMax: .95 }),
  });
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // 宙の犬の位置。s：0 踏み切り → 1 着く。land：着く時の高さ
  function arcAt(a, s) { const b = Math.sin(Math.PI * clamp(s)); return { x: mix(a.sx, a.tx, s) + (a.bx || 0) * b, z: mix(a.sz, a.tz, s) + (a.bz || 0) * b, y: mix(a.sy, a.ty, s) + a.arc * 4 * s * (1 - s) }; }
  // 技の時間割。d：壁・箱までの横の距離（0＝床から）
  //   run：床を走る → touch：足が壁・箱に着く → leave：蹴って離れる → kick：当たる → end。床からは run の間しゃがんで溜める
  function timing(d, kind, P = LEAP) { if (kind === 'floor') { const l = d; return { run: l, touch: l, leave: l, kick: l + .30, end: l + .30 + P.hang }; } const run = Math.max(0, d - P.off0) / P.speed, jump = P.jump * (d < P.off0 ? mix(.75, 1, clamp(d / P.off0)) : 1), touch = run + jump, leave = touch + P.plant, kick = leave + P.turn; return { run, touch, leave, kick, end: kick + P.hang }; }
  // 姿勢の進み（human-dodge.js の leapKick と合わせてある）：0 踏み切り → .20 足が着く → .30 離れる → .60 当たる → .70 引く → 1 着地
  function poseAt(t, T, total) { const k = [[T.touch > T.run ? T.run : 0, 0], ...(T.touch > T.run ? [[T.touch, .20]] : []), [T.leave, .30], [T.kick, .60], [T.end, .70], [total, 1]]; if (t <= k[0][0]) return 0; for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const [a, u] = k[i - 1], [b, v] = k[i]; return b > a ? u + (v - u) * (t - a) / (b - a) : v; } return 1; }
  // 時間の速さ。t：技のゲームの秒・hit：当たってからの実時間（null＝まだ）
  // 遅いのは当たる直前だけ（飛んでいる間ずっと遅いと、宙に浮いて見えた）
  function filmScale(t, T, hit, F = LEAP.film) { if (hit === null) return mix(mix(F.run, F.air, smooth(T.leave - .02, T.leave + .10, t)), F.slow, smooth(T.kick - .16, T.kick - .05, t)); if (hit < F.stop) return F.stopK; return hit < F.stop + F.hold ? F.holdK : mix(F.holdK, 1, smooth(F.stop + F.hold, F.stop + F.hold + F.out, hit)); }
  root.SKY_BIG_LEAP = Object.freeze({ on: ON });   // human-dodge.js が、専用の姿勢を足すかを見る
  const rules = { LEAP, arcAt, timing, poseAt, filmScale };
  if (typeof module === 'object' && module.exports) { module.exports = rules; return; }
  if (!ON) return;

  let I = null, lastT = 0, lastCe = 0, next = LEAP.first, cur = null, act = null, film = null, flung = null, dust = 0;
  const fresh = () => ({ leaps: 0, cancelled: 0, bites: 0, missed: 0, rolled: 0, kicks: 0, wall: 0, box: 0, floor: 0, late: 0, walls: 0, falls: 0, shot: 0, why: {}, log: [] }); let stats = fresh();
  const sky = () => I ||= root.__skyInternals, G = () => root.__game, calm = () => !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const pan = z => { try { return I.wn(z.pos.x, z.pos.z); } catch { return 0; } }, bite = (n, o) => { try { return !!root.skyBite?.play?.(n, o); } catch { return false; } }, boom = (n, o) => { try { return !!root.skyImpact?.play?.(n, o); } catch { return false; } };
  const playing = () => !!sky() && I.modeRef?.() === 'play' && !I.z.over && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && !I.demoActive?.();
  function floor(x, z, top, down) {
    let best = null; for (const r of I.near(x - .1, z - .1, x + .1, z + .1)) { if (!r.solid || r.off || r.type === 'mono' || r.type === 'rail' || x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ || r.maxY > top || r.maxY < top - down) continue; if (best === null || r.maxY > best) best = r.maxY; } return best;
  }
  const node = (x, y, z) => (G().nodeAt?.(x, y + .1, z) ?? -1) >= 0;

  // ---- 犬 ----
  function aimFor(z, from = z.pos, c0 = I.c.pos, why = null, v = I.c.vel) {   // 跳ぶ先と弧。null＝跳べない。人の行き先（先読み）へ。床が無い・間がふさがっていれば、手前へ
    const d0 = Math.hypot(c0.x - from.x, c0.z - from.z); let T = clamp(LEAP.base + LEAP.per * d0, LEAP.tMin, LEAP.tMax);
    for (const k of [LEAP.lead, LEAP.lead * .7, LEAP.lead * .4]) {
      for (let i = 0; i < 3; i++) T = clamp(LEAP.base + LEAP.per * Math.hypot(c0.x + v.x * T * k - from.x, c0.z + v.z * T * k - from.z), LEAP.tMin, LEAP.tMax);   // 跳ぶ長さと宙の時間は互いに決まるので、合わせてから
      const tx = c0.x + v.x * T * k, tz = c0.z + v.z * T * k, y = floor(tx, tz, c0.y + .5, 1.1); if (y === null || !I.oe(tx, y + .1, tz, .3, .9)) { if (why) why.r = 'floor'; continue; }
      const d = Math.hypot(tx - from.x, tz - from.z); if (d < LEAP.min || d > LEAP.max) { if (why) why.r = 'len'; return null; } T = clamp(LEAP.base + LEAP.per * d, LEAP.tMin, LEAP.tMax);
      const a = { sx: from.x, sy: from.y, sz: from.z, tx, ty: y + LEAP.land, tz, arc: LEAP.arc * clamp(.55 + d * .09, .7, 1.15), T, floor: y };
      // 後ろから跳ぶ犬は、カメラの横をかすめて来る：カメラの右（人は画面の左寄り）→ 左 → まっすぐ の順に、通れる弧
      const yaw = I.c.yaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), px = -(tz - from.z) / d, pz = (tx - from.x) / d, side = px * rx + pz * rz >= 0 ? 1 : -1, w = LEAP.bow * clamp(d / 6, .3, 1);
      for (const b of [side * w, -side * w, side * w * .5, 0]) { a.bx = px * b; a.bz = pz * b; let ok = true; for (let s = .06; s < .97 && ok; s += .06) { const p = arcAt(a, s); if (!I.oe(p.x, p.y + .12, p.z, .28, .7)) ok = false; } if (ok) return a; } if (why) why.r = 'path';
    }
    return null;
  }
  // 人が犬から離れて行く速さ（m/s。負＝向かって来る）
  const away = z => { const c = I.c, dx = c.pos.x - z.pos.x, dz = c.pos.z - z.pos.z, d = Math.hypot(dx, dz) || 1; return (c.vel.x * dx + c.vel.z * dz) / d; };
  const idle = z => z.dog && z.dogBody && !z.dead && !z.remove && z.onGround && !z.act && !z.fall && !z.rise && !(z.spawnT > 0) && !(z.stun > 0) && !(z.atkT > 0) && !z.skyHeld && !z.lost && z.h >= 1;
  const no = why => { stats.why[why] = (stats.why[why] || 0) + 1; return null; };
  function pick() {
    const c = I.c; if (c.state !== 'normal' && c.state !== 'slide' || root.skyAutoDodge?.flying || root.skyFlowVault?.active || root.skyBite?.locked || root.skyBigAttack?.flying) return no('busy');
    if (I.ceRef() + LEAP.crouch + .4 < c.invuln || (root.skyParry?.gauge ?? 1) < 1) return no('safe');
    let best = null, d1 = 99; for (const z of I.Jt) { if (!idle(z)) continue; const d = Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z); if (d > LEAP.far || Math.abs(z.pos.y - c.pos.y) > LEAP.dy) continue;
      // 構えの間の動きを見込む：踏み切る時の人と犬の所
      const run = clamp(away(z), 0, LEAP.follow), ux = (c.pos.x - z.pos.x) / d, uz = (c.pos.z - z.pos.z) / d, at = { x: z.pos.x + ux * run * LEAP.crouch, y: z.pos.y, z: z.pos.z + uz * run * LEAP.crouch }, c1 = { x: c.pos.x + c.vel.x * LEAP.crouch, y: c.pos.y, z: c.pos.z + c.vel.z * LEAP.crouch };
      if (Math.hypot(c1.x - at.x, c1.z - at.z) < LEAP.near) continue; if (d < d1 && aimFor(z, at, c1)) { best = z; d1 = d; } }
    if (best && I.Jt.some(z => z !== best && !z.dead && z.atkT > 0)) return no('other'); return best || no('none');
  }
  function begin(z) {
    act = { kind: 'leap', wait: 9, sx: z.pos.x, sy: z.pos.y, sz: z.pos.z, tx: z.pos.x, ty: z.pos.y, tz: z.pos.z, t: 0, dur: 1, arc: 0, fall: false };
    z.act = act; z.vel.set(0, 0, 0); z.edge = -1; z.atkT = 0; cur = { z, phase: 'crouch', t: 0, T: LEAP.crouch }; z.skyLeap = { cue: false, red: LEAP.red, phase: 'crouch', p: 0 };
    I.Tt.growl?.(pan(z)); try { I.Tt.roar(pan(z), .55); } catch {} try { root.skyVoice?.attack?.(z); } catch {}
  }
  // カメラのすぐ前の犬は描かない（脚だけが画面をふさぐ）
  function near(z, on = true) { const w = z.dogBody?.wrapper, e = I.Se?.matrixWorld?.elements; if (w && e) w.visible = !on || Math.hypot(e[12] - z.pos.x, e[13] - z.pos.y - .5, e[14] - z.pos.z) > (z.skyLeap?.phase === 'flung' ? 2 : LEAP.eye); }
  function release(stun = 0) { const z = cur?.z; if (z) { near(z, false); if (z.act === act) z.act = null; z.skyLeap = null; z.atkT = 0; z.atkCD = Math.max(z.atkCD || 0, .5); z.navT = 0; z.edge = -1; if (stun) z.stun = Math.max(z.stun || 0, stun); } cur = null; act = null; next = I.z.t + LEAP.gap; }
  const lockAt = t => { const k = cur.lock; return { x: k.x + k.v.x * (t - k.t), y: k.y, z: k.z + k.v.z * (t - k.t) }; };
  function stepDog(dt) {
    const z = cur.z, c = I.c, L = z.skyLeap; if (z.dead || z.remove || z.act !== act || !L) { near(z, false); if (z.skyLeap) z.skyLeap = null; stats.shot++; cur = null; act = null; next = I.z.t + LEAP.gap * .5; return; }
    act.wait = 9; cur.t += dt; near(z);
    if (cur.phase === 'crouch') {
      L.p = clamp(cur.t / cur.T); z.yaw += wrap(Math.atan2(-(c.pos.x - z.pos.x), -(c.pos.z - z.pos.z)) - z.yaw) * (1 - Math.exp(-14 * dt)); const run = clamp(away(z) + .2, 0, LEAP.follow) * (away(z) > 1 ? 1 : 0), d = Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z) || 1, nx = z.pos.x + (c.pos.x - z.pos.x) / d * run * dt, nz = z.pos.z + (c.pos.z - z.pos.z) / d * run * dt;
      if (run > 0) { const y = floor(nx, nz, z.pos.y + .3, .6); if (y !== null && I.oe(nx, y + .06, nz, .28, .7)) z.pos.set(nx, y + .002, nz); } z.vel.set((c.pos.x - z.pos.x) / d * run, 0, (c.pos.z - z.pos.z) / d * run); L.run = run; if (cur.t >= LEAP.lock) {   // 狙う先はここで決める（合図もここから）。この後に曲がれば、外れる
        cur.lock ||= { x: c.pos.x, y: c.pos.y, z: c.pos.z, v: { x: c.vel.x, z: c.vel.z }, t: cur.t }; const left = cur.T - cur.t, a = aimFor(z, { x: z.pos.x + z.vel.x * left, y: z.pos.y, z: z.pos.z + z.vel.z * left }, lockAt(cur.T), null, cur.lock.v), all = a ? left + a.T : 0;
        z.atkT = all; L.cue = !cur.fooled && !!a && Math.hypot(c.pos.x + c.vel.x * all * LEAP.lead - a.tx, c.pos.z + c.vel.z * all * LEAP.lead - a.tz) < LEAP.cueR; } if (cur.t < cur.T) return;
      const a = aimFor(z, z.pos, lockAt(cur.T), null, cur.lock.v); if (!a) { stats.cancelled++; release(); next = I.z.t + LEAP.retry; return; }
      Object.assign(cur, { phase: 'fly', t: 0, T: a.T, a }); L.phase = 'fly'; stats.leaps++; bite('whoosh', { gain: .8, rate: .75, pan: pan(z) }); I.ur?.(z.pos.x, z.pos.y + .05, z.pos.z, 10, 'dust', 1.8, .5);
    }
    const a = cur.a, u = cur.t - (cur.phase === 'meet' ? a.wait || 0 : 0); if (u < 0) { L.phase = 'crouch'; L.p = 1; L.run = 0; z.vel.set(0, 0, 0); z.yaw = Math.atan2(-(a.tx - a.sx), -(a.tz - a.sz)); return; } if (cur.phase === 'meet') L.phase = 'meet'; const s = clamp(u / a.T), p = arcAt(a, s); L.p = s; z.vel.set((a.tx - a.sx) / a.T, 0, (a.tz - a.sz) / a.T); z.vel.y = a.arc * 4 * (1 - 2 * s) / a.T; z.pos.set(p.x, p.y, p.z); z.onGround = false; z.yaw = Math.atan2(-(a.tx - a.sx), -(a.tz - a.sz));
    if (cur.phase === 'meet') return;   // 蹴られに行く間は、下の技が時間を持つ
    const left = cur.T - cur.t; z.atkT = Math.max(.001, left);
    const px = c.pos.x + c.vel.x * left * LEAP.lead, pz = c.pos.z + c.vel.z * left * LEAP.lead; L.cue = cur.phase === 'fly' && !cur.fooled && Math.hypot(px - a.tx, pz - a.tz) < LEAP.cueR && Math.abs(c.pos.y - a.floor) < 1.3;
    if (cur.phase === 'over') L.cue = false; if (s < 1) return;
    const hit = cur.phase === 'fly' && Math.hypot(c.pos.x - z.pos.x, c.pos.z - z.pos.z) < LEAP.bite && Math.abs(c.pos.y - a.floor) < LEAP.biteY; z.pos.y = a.floor + .002; z.onGround = true; const over = cur.phase === 'over';
    I.ur?.(z.pos.x, a.floor + .05, z.pos.z, 12, 'dust', 2, .55); I.Tt.thud?.(.7, pan(z)); release(hit ? 0 : over ? 1.3 : LEAP.stun); z.vel.set((a.tx - a.sx) / a.T * .35, 0, (a.tz - a.sz) / a.T * .35);
    if (hit && I.ceRef() >= c.invuln) { stats.bites++; I.hurtPlayerFromZombie(z); } else if (!over) stats.missed++;
  }
  // オレンジでかわされた：跳びを打ち切らず、人のいた所を越えて先へ着く
  function rolled(z, keep) {
    if (!cur || cur.z !== z) return; if (cur.phase === 'crouch') { z.act = act = keep; act.wait = 9; z.stun = 0; cur.fooled = true; z.skyLeap.cue = false; stats.rolled++; return; }   // 構えの間にかわされた：決めた所（人がいた所）へ、そのまま跳ぶ
    z.act = act = keep; act.wait = 9; z.stun = 0; stats.rolled++; const p = z.pos, a = cur.a, dx = a.tx - a.sx, dz = a.tz - a.sz, d = Math.hypot(dx, dz) || 1, left = Math.max(.18, cur.T - cur.t); let far = 0, y = a.floor;
    for (let s = .3; s <= 2.4; s += .3) { const f = floor(a.tx + dx / d * s, a.tz + dz / d * s, a.floor + .4, .8); if (f === null || !I.oe(a.tx + dx / d * s, f + .15, a.tz + dz / d * s, .3, .7)) break; far = s; y = f; }
    cur.a = { sx: p.x, sy: p.y, sz: p.z, tx: a.tx + dx / d * far, ty: y, tz: a.tz + dz / d * far, arc: .25, T: left + far / 7, floor: y }; Object.assign(cur, { phase: 'over', t: 0, T: cur.a.T }); z.skyLeap.phase = 'over'; z.skyLeap.cue = false; z.atkT = 0;
  }

  // ---- 人の技の計画 ----
  // 行き先の候補：まわり 24 方向の壁（高さ 2 m まで続く面）・箱（0.45〜1.35 m で上が空いている）。どちらも無ければ床から。
  function spots(p, ud) {
    const out = [];
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, u = { x: Math.sin(a), z: Math.cos(a) }, dot = u.x * ud.x + u.z * ud.z; if (dot < -.55) continue;   // 犬の来る方へは走らない（ud：犬 → 人）
      for (let d = .4; d <= LEAP.box; d += .1) {
        const x = p.x + u.x * d, z = p.z + u.z * d; if (I.oe(x, p.y + .32, z, .14, 1.3)) continue;
        const ix = x + u.x * .16, iz = z + u.z * .16, top = floor(ix, iz, p.y + LEAP.boxMax, LEAP.boxMax - LEAP.boxMin), high = [.7, 1.3, 1.9].every(h => !I.oe(ix, p.y + h, iz, .06, .12));
        if (high && d <= LEAP.wall) out.push({ kind: 'wall', u, d: Math.max(0, d + .14 - LEAP.wallNear), x: x + u.x * (.14 - LEAP.wallNear), z: z + u.z * (.14 - LEAP.wallNear), y: p.y + LEAP.wallUp, side: 1 - Math.abs(dot) });
        else if (top !== null && I.oe(ix + u.x * .12, top + .05, iz + u.z * .12, .25, 1.7)) out.push({ kind: 'box', u, d: d + .22, x: x + u.x * .22, z: z + u.z * .22, y: top + LEAP.skim, side: 1 - Math.abs(dot) }); break;
      }
    }
    return out;
  }
  const clearPath = (A, B, up, n = 6, r = .24, h = 1.5) => { for (let i = 1; i <= n; i++) { const s = i / n; if (!I.oe(mix(A.x, B.x, s), mix(A.y, B.y, s) + up * 4 * s * (1 - s) + .08, mix(A.z, B.z, s), r, h)) return false; } return true; };
  function planFrom(z, p, ud, o, why) {
    // 床から：走っていたら、踏ん張って止まり、振り返ってから跳ぶ
    const sp = Math.hypot(I.c.vel.x, I.c.vel.z); if (o.kind === 'floor') o = { ...o, d: sp > 2.5 ? .24 : .14 };
    const back = p; if (o.kind === 'floor' && sp > 2.5) { const g = .24 * .30; p = { x: p.x + I.c.vel.x * g, y: p.y, z: p.z + I.c.vel.z * g }; const f = floor(p.x, p.z, p.y + .3, .6); if (f === null || Math.abs(f - p.y) > .12 || !clearPath(back, p, 0, 3)) p = back; }
    const T = timing(o.d, o.kind), run = o.kind === 'floor' ? 0 : T.run * LEAP.speed / Math.max(.01, o.d), S = { x: mix(p.x, o.x ?? p.x, run), y: p.y, z: mix(p.z, o.z ?? p.z, run) }; if (run > .05) { const f = floor(S.x, S.z, p.y + .3, .6); if (f === null || Math.abs(f - p.y) > .12) { why.step = 1 + (why.step || 0); return null; } }
    const W = o.kind === 'floor' ? { x: p.x, y: p.y, z: p.z } : { x: o.x, y: o.y, z: o.z }; if (o.kind !== 'floor' && !clearPath(p, { x: mix(p.x, W.x, .9), y: W.y, z: mix(p.z, W.z, .9) }, .1)) { why.way = 1 + (why.way || 0); return null; }
    // 蹴る所：壁なら面から離れながら・箱ならその上へ・床なら少し下がりながら。少しだけ、犬の来た道から外れる側へ
    //   犬の方へ飛び込む（12/26 その 3。前は壁から離れるだけで、横から見ると宙に浮いて止まっていた）
    const go = o.kind === 'floor' ? LEAP.meetFloor : o.go ?? LEAP.meet, push = { x: -ud.x * go - (o.kind === 'wall' ? o.u.x * LEAP.off : 0), z: -ud.z * go - (o.kind === 'wall' ? o.u.z * LEAP.off : 0) }, pl = Math.hypot(push.x, push.z); if (pl > 1.7) { push.x *= 1.7 / pl; push.z *= 1.7 / pl; } const up = o.kind === 'box' ? Math.max(p.y + LEAP.up, W.y + .5) : p.y + (o.kind === 'floor' ? LEAP.upFloor : LEAP.up), K = { x: W.x + push.x, y: up, z: W.z + push.z };
    if (!clearPath({ x: mix(W.x, K.x, .15), y: W.y, z: mix(W.z, K.z, .15) }, K, .12) || o.kind !== 'floor' && !I.oe(mix(W.x, K.x, .7), K.y + .2, mix(W.z, K.z, .7), .2, 1.7)) { why.air = 1 + (why.air || 0); return null; }
    const dx = K.x - z.pos.x, dz = K.z - z.pos.z, d = Math.hypot(dx, dz); if (d < 1.2) { why.close = 1 + (why.close || 0); return null; } if (o.kind !== 'floor' && cur.phase === 'fly' && (d - LEAP.foot - LEAP.dogR) / T.kick < LEAP.dogMin) { why.slow = 1 + (why.slow || 0); return null; }   // 遅い犬は、宙で待つ形になる（前は 1 秒近く、人の横に浮いて見えた）
    const v = { x: dx / d, z: dz / d }, M = { x: K.x - v.x * (LEAP.foot + LEAP.dogR), y: K.y + .98 - LEAP.dogUp, z: K.z - v.z * (LEAP.foot + LEAP.dogR) };
    const arc = { sx: z.pos.x, sy: z.pos.y, sz: z.pos.z, tx: M.x, ty: M.y, tz: M.z, arc: .3, T: T.kick, wait: 0, floor: p.y }; if (cur.phase === 'crouch') { arc.T = Math.min(T.kick, clamp((d - LEAP.foot) / LEAP.dogV, .42, .95)); arc.wait = T.kick - arc.T; arc.arc = .45; } for (let s = .12; s < 1; s += .12) { const a = arcAt(arc, s); if (!I.oe(a.x, a.y + .15, a.z, .2, .55)) { why.dog = 1 + (why.dog || 0); return null; } }
    let best = null; for (const [f, s] of [[-.15, 0], [.1, .3], [.1, -.3], [.35, 0], [.35, .6], [.35, -.6], [.75, 0], [1.2, 0]]) {   // 着く所：蹴って勢いが消え、ほぼ真下（床が無ければ下がる）
      const x = K.x + v.x * f - v.z * s, zz = K.z + v.z * f + v.x * s, y = floor(x, zz, p.y + .5, 1.1); if (y === null || !I.oe(x, y + .05, zz, .34, LEAP.stand) || !node(x, y, zz) || !clearPath(K, { x, y, z: zz }, 0, 4, .24, 1.4)) continue;
      const crowd = I.Jt.filter(o2 => o2 !== z && !o2.dead && Math.hypot(o2.pos.x - x, o2.pos.z - zz) < 1.5).length; if (!best || crowd < best.crowd) best = { x, y, z: zz, crowd }; if (!crowd) break;
    }
    if (!best) { why.land = 1 + (why.land || 0); return null; } const g = 20, tk = T.kick - T.leave, vk = (K.y - W.y) / tk - g * tk / 2, h = Math.max(.1, K.y - best.y), down = Math.max(.24, (vk + Math.sqrt(vk * vk + 2 * g * h)) / g), total = T.kick + down;   // down：当たった後も落ちる速さが続く（宙で止まらない）
    return { ...o, T, S, W, K, from: back, M, v, arc, land: best, down, total, g, score: (o.kind === 'floor' ? -3 : 0) + (o.side || 0) * 1.2 - o.d * .35 - best.crowd * 1.5 + (o.kind === 'wall' ? .3 : 0) };
  }
  function plan(z) {
    const c = I.c, p = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, dx = p.x - z.pos.x, dz = p.z - z.pos.z, d = Math.hypot(dx, dz) || 1, ud = { x: dx / d, z: dz / d }, why = {}, all = [];
    for (const o of [...spots(p, ud), { kind: 'floor', u: { x: -ud.x, z: -ud.z }, d: 0, side: 0 }]) { let r = null; for (const go of o.kind === 'floor' ? [0] : [LEAP.meet, .7, .35]) if (r = planFrom(z, p, ud, { ...o, go }, why)) break;   // 犬がもう近ければ、前へ出る分を減らす
      if (r) all.push(r); } stats.lastWhy = why; all.sort((a, b) => b.score - a.score);
    // 上から順に、カメラが人から 2.2 m 以上離れて撮れるものを選ぶ（撮れない壁より、撮れる床。12/26 その 3）
    let best = null, room = -1; const seen = {}; for (const P of all) { if ((seen[P.kind] = (seen[P.kind] || 0) + 1) > 4) continue; shoot(P, z); const v = film.room; if (v > room + .2) { best = P; room = v; } if (v >= 2.2) break; } film = null; return best;
  }
  // 赤で合わせた（auto-dodge.js の tryDodge）。飛び方の段（auto-dodge.js の flight）を返す。null＝今までの技
  function counter(z) {
    if (!cur || cur.z !== z || cur.phase !== 'fly' && cur.phase !== 'crouch') return null; const ms = performance.now(), P = plan(z); if (!P) { stats.late++; return null; }
    const T = P.T, c = I.c, seg = (A, B, t) => ({ vx: (B.x - A.x) / t, vz: (B.z - A.z) / t, vy: 0, landY: B.y, T: t }), at0 = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, phases = [];
    if (P.kind === 'floor') phases.push({ at: 0, vx: (P.W.x - at0.x) / T.leave * 1.7, vy: 0, vz: (P.W.z - at0.z) / T.leave * 1.7, hold: true, spin: true }, { at: T.leave * .5, vx: (P.W.x - at0.x) / T.leave * .3, vy: 0, vz: (P.W.z - at0.z) / T.leave * .3, hold: true, spin: true }, { at: T.leave, ...seg(P.W, P.K, T.kick - T.leave) });
    else { const go = seg(at0, P.S, Math.max(.01, T.run)); if (T.run > .03) phases.push({ at: 0, vx: go.vx, vz: go.vz, vy: 0, spin: true }); phases.push({ at: T.run > .03 ? T.run : 0, ...seg(P.S, P.W, T.touch - T.run) }, { at: T.touch, vx: 0, vz: 0, vy: P.kind === 'wall' ? .5 : 0, hold: true }, { at: T.leave, ...seg(P.W, P.K, T.kick - T.leave) }); }
    phases.push({ at: T.kick, ...seg(P.K, P.land, P.down), hit: () => kicked() });
    cur.phase = 'meet'; cur.a = P.arc; cur.t = 0; cur.T = T.kick; z.skyLeap.phase = 'meet'; z.skyLeap.cue = false; z.atkT = 0; stats.kicks++; stats[P.kind]++;
    if (stats.log.length < 20) stats.log.push([+I.z.t.toFixed(1), P.kind, +P.d.toFixed(1), +P.total.toFixed(2)]); shoot(P, z); stats.ms = Math.max(stats.ms || 0, +(performance.now() - ms).toFixed(1)); return { phases, total: P.total, land: P.land, dir: { x: -P.v.x, z: -P.v.z }, kind: P.kind, ground: P.kind === 'floor' || T.run > .03 };
  }
  function kicked() {
    const z = cur?.z, c = I.c; if (!z || !film) return; film.hit = 0; const v = film.P.v;
    // 飛ばす向き：来た道から 12〜48° ずらす（もっと横だと、蹴った向きと違う方へ飛んで見えた）。縁へ落ちる・壁に当たる向きを優先
    //   カメラのすぐ前を横切る向きは避ける（脚だけが画面をふさぐ）
    const e = I.Se?.matrixWorld?.elements; let best = null; for (const deg of [14, -14, 26, -26, 6, -6, 38, -38]) { const a = deg * Math.PI / 180, u = { x: -v.x * Math.cos(a) - v.z * Math.sin(a), z: -v.z * Math.cos(a) + v.x * Math.sin(a) }, r = fly(z.pos, u), s = (r.how === 'void' ? 4 : r.how === 'wall' ? (r.wallT < .16 ? -1 : 3 - Math.abs(r.wallT - .34)) : 1.5) - Math.abs(deg) * .008 + (deg * film.k < 0 ? .4 : 0) - (e && r.pts.some((q, i) => i % 3 === 0 && Math.hypot(e[12] - q.x, e[13] - q.y - .5, e[14] - q.z) < 3.4) ? 5 : 0); if (!best || s > best.s) best = { ...r, u, s }; }
    flung = { z, act, path: best, t: 0, hitWall: false, bowled: new Set() }; z.skyLeap.phase = 'flung'; z.skyLeap.spin = 0; z.skyLeap.age = 0; z.skyLeap.side = film.k; cur = null; next = I.z.t + LEAP.gap; stats[best.how === 'wall' ? 'walls' : best.how === 'void' ? 'falls' : 'hitFloor'] = (stats[best.how === 'wall' ? 'walls' : best.how === 'void' ? 'falls' : 'hitFloor'] || 0) + 1;
    c.shake = Math.max(c.shake || 0, .34); I.Tt.kick?.(); bite('thump', { gain: .95, rate: .82 }); bite('thump', { gain: .8, rate: .55, delay: .03 }); boom('shock', { gain: .62, rate: 1.35 }); root.skyRunMusic?.duck?.(.45, .5);
    root.skyStrike?.view?.impact?.([{ z, d: LEAP.foot, u: { x: -v.x, z: -v.z }, way: { dir: best.u }, late: 0, soft: true }]); root.skyFlow?.addLink?.('justVault');
  }
  // 飛ばされた犬の道筋（0.02 秒おき）。how：wall＝壁にぶつかって落ちる・floor＝床・void＝町の外
  function fly(p0, u) {
    const p = { x: p0.x, y: p0.y, z: p0.z }, v = { x: u.x * LEAP.fling, y: LEAP.flingUp, z: u.z * LEAP.fling }, pts = [{ ...p }], dt = .02; let how = 'floor', wallT = null;
    for (let t = dt; t < 2.4; t += dt) {
      v.y -= LEAP.g * dt; const n = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
      if (v.y < 0) { const f = floor(n.x, n.z, p.y + .25, p.y - n.y + .3); if (f !== null && n.y <= f + .02) { p.x = n.x; p.z = n.z; p.y = f; pts.push({ ...p }); return { pts, how, wallT, end: t, u }; } }
      if (!I.oe(n.x, n.y + .15, n.z, .24, .5)) { if (wallT === null && Math.hypot(v.x, v.z) > 3) { wallT = t; how = 'wall'; v.x *= -.14; v.z *= -.14; v.y = Math.min(v.y, -.4); continue; } v.x = v.z = 0; n.x = p.x; n.z = p.z; if (!I.oe(n.x, n.y + .15, n.z, .24, .5)) { n.y = p.y; v.y = 0; if (t > 1.6) return { pts, how, wallT, end: t, u }; } }
      Object.assign(p, n); pts.push({ ...p }); if (p.y < p0.y - 9) return { pts, how: 'void', wallT, end: t, u };
    }
    return { pts, how, wallT, end: 2.4, u };
  }
  function stepFlung(dt) {
    const f = flung, z = f.z, P = f.path; if (z.dead || z.remove || z.act !== f.act) { near(z, false); z.skyLeap = null; flung = null; return; } f.act.wait = 9; f.t += dt; near(z); const s = clamp(f.t / P.end), i = Math.min(P.pts.length - 1, Math.floor(f.t / .02)), a = P.pts[i], b = P.pts[Math.min(P.pts.length - 1, i + 1)], k = clamp(f.t / .02 - i);
    z.pos.set(mix(a.x, b.x, k), mix(a.y, b.y, k), mix(a.z, b.z, k)); const turnEnd = P.wallT ?? P.end; { const k1 = Math.min(1, f.t / turnEnd), q = P.how === 'wall' ? .30 : 1; z.skyLeap.spin = Math.PI * 2 * q * k1 * (1 - (P.how === 'wall' ? smooth(P.wallT, P.end, f.t) : 0)); z.skyLeap.roll = (P.how === 'wall' ? smooth(P.wallT, Math.min(P.end - .04, P.wallT + .30), f.t) : smooth(P.end * .6, P.end - .04, f.t)); } z.skyLeap.p = s; z.skyLeap.age = f.t; z.skyLeap.slam = P.wallT !== null && f.t > P.wallT ? f.t - P.wallT : 0; z.skyLeap.left = P.end - f.t; z.yaw = Math.atan2(P.u.x, P.u.z); z.stun = Math.max(z.stun || 0, .2);
    if (P.wallT !== null && !f.hitWall && f.t >= P.wallT) { f.hitWall = true; I.ur?.(z.pos.x, z.pos.y + .4, z.pos.z, 22, 'dust', 3.2, .7); I.Tt.thud?.(1.1, pan(z)); boom('shock', { gain: .5, rate: .8 }); I.c.shake = Math.max(I.c.shake || 0, .2); }
    if (!f.hitWall) for (const o of I.Jt) { if (o === z || o.dead || o.remove || o.spawnT > 0 || o.skyHeld || o.boss || o.stalker || o.skyLeap || f.bowled.has(o) || Math.abs(o.pos.y - z.pos.y) > 1.7 || Math.hypot(o.pos.x - z.pos.x, o.pos.z - z.pos.z) > LEAP.bowl) continue; f.bowled.add(o); stats.bowled = (stats.bowled || 0) + 1; o.hurt(0, P.u.x, P.u.z, 1.8, 9); root.skyDodgeShow?.react?.(o, 'down', 1.8, P.u); bite('thump', { gain: .6, rate: 1.05 }); }
    if (f.t < P.end) return; near(z, false); z.act = null; z.skyLeap = null; flung = null; z.dogDown = P.how !== 'void'; z.onGround = P.how !== 'void'; z.vel.set(P.u.x * (P.how === 'floor' ? 3 : 0), 0, P.u.z * (P.how === 'floor' ? 3 : 0)); I.ur?.(z.pos.x, z.pos.y + .05, z.pos.z, 14, 'dust', 2.2, .6); I.Tt.thud?.(.9, pan(z));
    z.hurt(Math.max(LEAP.damage, z.hp), P.u.x, P.u.z, 2, 0);
  }

  // ---- 見せ方：時間・カメラ・姿勢 ----
  // 注目点を人と犬の間へ寄せる分。間に柱・壁があれば、その手前まで（柱の中から見る形になり、画面が壁だけになった）
  function focus(p, dx, dz, tight) {
    const F = LEAP.film; let x = dx * (tight ? .15 : .5), z = dz * (tight ? .15 : .5); const l = Math.hypot(x, z); if (l > F.focusMax) { x *= F.focusMax / l; z *= F.focusMax / l; }
    let k = 1; for (let i = 1; i <= 6; i++) if (!I.oe(p.x + x * i / 6, p.y + 1.4, p.z + z * i / 6, .3, .4)) { k = Math.max(0, i - 2) / 6; break; } return { x: x * k, z: z * k };
  }
  // 注目点（頭の高さ）が軒・天井の裏に入る所では、入らない高さまで下げる（入ると、カメラが頭に張り付いて人が消えた）
  const under = (x, y, z) => { for (let d = 0; d <= 1.2; d += .1) if (I.oe(x, y - d - .2, z, .2, .5)) return d; return 0; };
  function shoot(P, z) {
    const e = I.Se?.matrixWorld?.elements, f = e ? { x: -e[8], z: -e[10] } : { x: -Math.sin(I.c.yaw), z: -Math.cos(I.c.yaw) }, l = Math.hypot(f.x, f.z) || 1, down = e ? e[9] : 0, y0 = Math.atan2(f.x / l, f.z / l), aim = Math.atan2(-P.v.x, -P.v.z), F = LEAP.film;
    // 真横から：人と犬の線に直角。壁・柱に当たらない側
    //   横がふさがっている路地では、人の後ろから犬を見る向き（犬がカメラの後ろから来て画面をふさがない）
    //   空きは human-view.js と同じ置き方・同じ太さで調べる（壁に着いた所・蹴る所・着く所。side：肩ごしのずれをやめるか）
    const cam = root.skyDash?.camera || { distance: 3.3, shoulder: .62, height: -.1 }, at = s => arcAt(P.arc, s), tk = P.T.kick - P.T.leave, vk = (P.K.y - P.W.y) / tk + P.g * tk / 2, way = k => ({ x: mix(P.W.x, P.K.x, k), y: P.W.y + vk * tk * k - P.g * (tk * k) ** 2 / 2, z: mix(P.W.z, P.K.z, k) }), mid = k => at(mix(P.T.leave, P.T.kick, k) / P.T.kick);
    // 動く間の点も見る（着いた所と蹴る所だけだと、その間に柱の横を通ってカメラが急に寄った）
    const p0 = I.c.pos, spots = [[{ x: mix(p0.x, P.W.x, .6), y: mix(p0.y, P.W.y, .6), z: mix(p0.z, P.W.z, .6) }, at(P.T.run * .6 / P.T.kick), .3], [P.W, mid(0), .7], ...[.2, .4, .6, .8, .92].map(k => [way(k), mid(k), .8]), [P.K, P.M, 1.3], [{ x: mix(P.K.x, P.land.x, .5), y: mix(P.K.y, P.land.y, .4), z: mix(P.K.z, P.land.z, .5) }, P.K, .7], [P.K, P.K, .8], [P.land, P.land, .3]];   // 当たった後は、注目点が人へ戻る
    const reach = (A, D, yaw, side, tight) => {
      const s = focus(A, D.x - A.x, D.z - A.z, tight), q = { x: A.x + s.x, y: A.y + 1.62 - under(A.x + s.x, A.y + 1.62, A.z + s.z), z: A.z + s.z }, R = cam.distance + F.distance, dx = -Math.sin(yaw) * R * l - Math.cos(yaw) * side, dz = -Math.cos(yaw) * R * l + Math.sin(yaw) * side, dy = cam.height + down * R; if (!I.oe(q.x, q.y - .16, q.z, .16, .32)) return 0;
      for (let i = 1; i <= 14; i++) if (!I.oe(q.x + dx * i / 14, q.y + dy * i / 14 - .16, q.z + dz * i / 14, .16, .32 + .4 * Math.min(1, i / 5))) return seen(A, q, dx, dy, dz, Math.max(0, i - 1.4) / 14);   // 上は .4 m 余分に空ける（跳ぶ間に、カメラは予測より高くなる）
      return seen(A, q, dx, dy, dz, 1);
    };
    // 柱などで体が隠れると、human-view.js がカメラを寄せる（人が画面からはみ出した）ので、隠れる向きは近い扱いにする
    const seen = (A, q, dx, dy, dz, k) => { const L = Math.hypot(dx, dy, dz) * k, x = q.x + dx * k, y = q.y + dy * k, z = q.z + dz * k, ux = A.x - x, uy = A.y + .6 - y, uz = A.z - z, l = Math.hypot(ux, uy, uz); return l > 1.2 && I.raycast(x, y, z, ux / l, uy / l, uz / l, l - .4) ? L * .45 : L; };
    let best = { phi: 0, s: -99, tight: false, side: 0 }; const turns = [wrap(aim - y0), wrap(y0 + Math.PI - y0)]; for (let i = -15; i <= 15; i++) turns.push(F.angle * i / 15);
    for (const tight of [false, true]) for (const phi of turns) {
      const yaw = y0 + phi, across = Math.abs(Math.sin(aim - yaw)), toward = Math.cos(aim - yaw), side = tight ? 0 : cam.shoulder; let room = 9, sum = 0; for (const [A, D, w] of spots) { if (room < .8) { sum += .5 * w; continue; } const v = Math.min(3.4, reach(A, D, yaw, side, tight)); sum += v * w; if (w >= .7) room = Math.min(room, v); }
      const s = Math.max(across * 2, toward * 1.55) - (toward < -.4 ? 1 : 0) - Math.abs(phi) * .12 + sum * .15 - (room < 2.2 ? (2.2 - room) * 2 : 0) - (tight ? .7 : 0) - (Math.abs(phi) > F.cut ? .6 : 0); if (s > best.s) best = { phi, s, room, across, tight, side: tight ? -cam.shoulder : 0 }; }
    // 体の向き：壁・箱を向く → 犬を向く。回る側に合わせて左右を反転（右足で踏み、右足で蹴る）
    const v0 = I.c.vel, wallYaw = P.kind === 'floor' ? (Math.hypot(v0.x, v0.z) > 1 ? Math.atan2(v0.x, v0.z) : I.c.yaw + Math.PI) : Math.atan2(P.u.x, P.u.z), turn = wrap(aim - wallYaw), k = Math.abs(turn) < .25 ? 1 : turn > 0 ? 1 : -1;
    film = { P, z, t: 0, hit: null, k, tight: best.tight, high: best.across < .7 && spots.every(([A]) => I.oe(A.x, A.y + 1.9, A.z, .16, 1.3)) ? 1.25 : 0, side: best.side, room: best.room, cut: !calm() && Math.abs(best.phi) > F.cut, wallYaw, kickYaw: wallYaw + turn, want: calm() ? 0 : best.phi, orbit: 0, w: 0, over: null, slow: !calm() && root.skyDodgeShow?.slowMode !== 'off' };
  }
  function timeScale(dt) {   // dodge-show.js の timeScale が毎コマ呼ぶ（dt：実時間）
    if (!film) return 1; const f = film, F = LEAP.film; dt = Math.min(.05, Math.max(0, dt)); if (f.hit !== null) f.hit += dt; const total = F.stop + F.hold, live = root.skyAutoDodge?.flying; if (!live && f.over === null && f.t > .05 && (f.hit === null || f.hit > total)) f.over = 0; if (f.over !== null) f.over += dt;
    const e = I.Se?.matrixWorld?.elements, p = I.c.pos; if (!f.out && f.hit > F.stop && f.w > .5 && e && Math.hypot(e[12] - p.x, e[13] - p.y - 1, e[14] - p.z) < 1.5) { f.out = f.cut = true; f.hit = Math.max(f.hit, total + .1 + F.back); }   // 当たった後に軒・壁で詰まったら、寄らずに、ふつうのカメラへ切り替える
    f.age = (f.age || 0) + dt; const back = f.hit !== null ? smooth(total + .1, total + .1 + F.back, f.hit) : f.over !== null ? smooth(0, .35, f.over) : 0; if (f.cut) { const on = f.age >= .06 && back < .02 && (f.over === null || f.hit !== null) ? 1 : 0; f.jump = on !== f.w; f.w = on; f.orbit = f.want * on; } else { f.w = smooth(0, .3, f.age) * (1 - back); f.orbit = f.want * smooth(0, .34 + Math.abs(f.want) * .10, f.age) * (1 - back); }   // 路地などで大きく回るときは、壁の中を振り回さずに切り替える（cut）
    if (f.over !== null && f.over > .35 && (f.hit === null || f.hit > total + .1 + F.back)) { film = null; return 1; } return f.slow && !(f.over !== null && f.hit === null) ? filmScale(f.t, f.P.T, f.hit) : 1;
  }
  function camera() {
    const f = film; if (!f || f.w < .01 && !f.jump) return null; const F = LEAP.film, p = I.c.pos, z = f.z, d = f.hit !== null && f.hit > F.stop + F.hold ? 0 : 1; const s = focus(p, z.pos.x - p.x, z.pos.z - p.z, f.tight), near = Math.hypot(s.x, s.z) < Math.hypot(f.sx || 0, f.sz || 0), q = f.cut && f.jump ? 1 : near ? .45 : .2; f.sx = mix(f.sx ?? 0, s.x * d, q); f.sz = mix(f.sz ?? 0, s.z * d, q);
    const low = under(p.x + f.sx, p.y + 1.62, p.z + f.sz); f.sy = f.cut && f.jump ? low : mix(f.sy || 0, low, low > (f.sy || 0) ? .5 : .12);
    return { k: f.w, shift: { x: f.sx * f.w, y: -f.sy * f.w, z: f.sz * f.w }, distance: F.distance * f.w, height: (F.height + f.high) * f.w, side: f.side * f.w, closeMin: .9, orbit: f.orbit, cut: !!f.jump };
  }
  function pose() {   // human-view.js が毎コマ読む（乗り越えの技と同じ形）。壁・箱まで床を走る間は、ふつうの走り
    const f = film; if (!f || !root.skyAutoDodge?.flying || I.modeRef() !== 'play') return null; const T = f.P.T, t = f.t, total = f.P.total; if (f.P.kind !== 'floor' && t < T.run - .06) return null;
    const p = poseAt(t, T, total), k = f.k, t0 = f.P.kind === 'floor' ? 0 : T.run, floorKick = f.P.kind === 'floor', spin = floorKick ? smooth(.02, T.leave + .10, t) : smooth(T.touch + .05, T.leave + (T.kick - T.leave) * .62, t), tilt = smooth(T.leave + .1, T.kick, t) * (1 - smooth(T.end, total, t));
    return { leap: true, quick: 30 + 370 * smooth(t0 + .02, t0 + .14, t), just: 'leapKick',   // 姿勢は細かいコマで焼いてあるので、入った後は遅らせない（遅れると、足が伸び切る前に当たって見えた）
      kind: 'leapKick', phase: p, pitch: 0, twist: 0, roll: k * LEAP.tilt * tilt, clip: 0, hold: smooth(t0 - .06, t0 + .08, t) * (1 - smooth(total - .02, total + .07, t)), moveClip: 'dodgeMove_' + (f.P.kind === 'wall' ? 'leapKick' : f.P.kind === 'box' ? 'leapKickBox' : 'leapKickFloor'), movePhase: p, style: null, mirror: k,
      yaw: mix(f.wallYaw, f.kickYaw, spin), hip: I.c.pos.y + .92 - (f.P.kind === 'box' ? LEAP.skim * (1 - smooth(T.leave, T.kick, t)) : 0) - .32 * (floorKick ? Math.min(1, smooth(0, T.leave * .5, t)) * (1 - smooth(T.leave * .55, T.leave + .04, t)) : 0) - .32 * smooth(total - .10, total + .02, t), floor: Math.min(I.c.pos.y, f.P.land.y) - .02, air: true, up: true };
  }

  function reset() { if (cur?.z) { cur.z.skyLeap = null; if (cur.z.act === act) cur.z.act = null; } if (flung?.z) { flung.z.skyLeap = null; if (flung.z.act === flung.act) flung.z.act = null; } cur = act = film = flung = null; next = LEAP.first; stats = fresh(); }
  // 技の間は、フック・起爆の印を隠す（人の真上に重なって、蹴りが見えなかった）
  let hushed = false; { const css = document.createElement('style'); css.textContent = 'html.leap-film #hookMark,html.leap-film #blastMark{visibility:hidden}'; document.head.appendChild(css); }
  const hush = on => { if (on !== hushed) document.documentElement.classList.toggle('leap-film', hushed = on); };
  // 人の 1 歩の始めに毎歩（auto-dodge.js の lockInput）
  function step() {
    if (!sky()) return; const t = I.z.t, now = I.ceRef(), dt = clamp(now - lastCe, 0, .05); lastCe = now; if (t < lastT - .5) reset(); lastT = t; hush(!!film && !!root.skyAutoDodge?.flying && playing()); if (!playing()) return;
    if (film && root.skyAutoDodge?.flying) film.t += dt;
    if (cur?.phase === 'meet' && !root.skyAutoDodge?.flying) { release(.6); }   // 技が途中で切れた
    if (cur) stepDog(dt); if (flung) stepFlung(dt); if (cur || flung || film) return; if (t < next) return;
    if (ALL && !I.Jt.some(z => z.dog && !z.dead)) { const far = I.Jt.filter(z => !z.dead && !z.remove && !z.boss && !z.stalker && !z.act && Math.hypot(z.pos.x - I.c.pos.x, z.pos.z - I.c.pos.z) > 7)[0]; if (far) { far.kind = null; far.dog = false; root.skyZombieTypes?.dressDog?.(far); } }
    const z = pick(); if (z) begin(z); else next = t + .1;
  }
  const wait = setInterval(() => { const perf = root.skyPerfTrace; if (!perf || typeof perf.snapshot !== 'function') return; clearInterval(wait); const original = perf.snapshot.bind(perf); perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, bigLeap: { ...stats } } : v; }; }, 500);
  root.skyBigLeap = { rules, step, counter, rolled, pose, camera, timeScale, begin, reset, plan, get stats() { return stats; }, get cur() { return cur; }, get film() { return film; }, get flung() { return flung; }, get busy() { return !!(cur || flung || film); }, set next(v) { next = v; }, get next() { return next; } };
})(typeof window !== 'undefined' ? window : globalThis);
