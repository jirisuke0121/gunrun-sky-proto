// 壁走りで落ちない（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 6 章）。実プレイ 160 本の壁走り 132 回を 1 本ずつ見て：
//   ① 角で止まる（9 回・最長 1.5 秒）：走っている先の段の横や、窓枠の 12 cm の出っぱりに当たると、速さが 0 のまま戻らなかった。床より 0.6 m 高い所まで上がっても
//      宙に止まり、そのまま奈落へ落ちていた。→ 走る向きを覚えておき、前が空いたらまた走る／16 cm までの出っぱりは脇を抜ける／目の前の段には、ふつうの跳びと同じに登る。
//   ② 蹴ると必ず落ちる：「JUMP」の印の手前半分で蹴ると、壁から離れる速さ 7 m/s で先の建物の角の向こうへ回り、奈落へ落ちた（北の梁。町の外への落下の 1 番）。
//      → 蹴った瞬間に先を読み、町の外へ落ちるときだけ、壁から離れる速さを、床に着く一番大きい値まで弱める。前への速さ・上への速さは同じ。
//   ③ 壁がすぐ横なのに落ちる：壁の 1.47 m 以内に入らないと走り出さないので、梁の真ん中から跳ぶと届かなかった。
//      → 壁に沿って跳び、そのままだと町の外へ落ちるときだけ、壁へ寄せる（空中の操作と同じ強さ）。
//   ④（同日その 2、docs/WALL_KICKS_2026-12-28.md の 9 章。本人の記録で 2 回）：蹴った後も壁側・外側へ倒したままだと、着くはずの線から流れて奈落へ落ちた。
//      → 倒している向きのままだと町の外へ落ちるときだけ、壁に沿って倒し続けた時の線（着く線）を通す。?kickKeep=0 で前。
//   ⑤（同日その 3、同 11 章）：壁のすぐ横（1.95 m まで）で押して跳び、外へのずれが 20° までなら、落ちない所でも壁へ寄せる。前は壁から 1.3 m で外へ 10° ずれただけで、1 回も走り出さなかった。
//      それより外へ倒していれば、ふつうの跳び。?wallNear=0 で前。
//   新しく着ける所は作らない（着く床・走る壁は前と同じ）。?wallCatch=0 で前（RULE）。
export const WALL_CATCH = Object.freeze({ near: 1.47, far: 2.9, along: .8, pull: 3.2, accel: 14, again: .1, kicks: [.8, .65, .5, .35, .2, .1, 0], slip: [.05, .1, .16], ahead: 2.5, before: 1.2, beside: { off: 1.95, out: Math.sin(20.5 * Math.PI / 180), air: .3, accel: 28 }, free: { along: [1, .75, .5, .3], out: [1, .65, .35], low: 1.2 } });   // out：0.35 より弱いと、もう一度壁に張り付いて落ちた

// 走っている向き（壁の面の向き n と、壁が体のどちら側か side から。index.html の J_ と同じ決め方）。
export const runDirection = (n, side) => [-n.z * side || 0, n.x * side || 0];

// 蹴った速さ [vx, vz] のまま着かないとき、壁から離れる分だけを弱めて、着く一番大きい値を探す。着く・どうしても着かないなら null。
export function softerKick(vx, vz, nx, nz, reaches) {
  const out = vx * nx + vz * nz; if (!(out > .5) || reaches(vx, vz)) return null;
  const tx = vx - nx * out, tz = vz - nz * out;
  for (const k of WALL_CATCH.kicks) if (reaches(tx + nx * out * k, tz + nz * out * k)) return [tx + nx * out * k, tz + nz * out * k];
  return null;
}

if (typeof window !== 'undefined' && window.__skyInternals) (() => {
  const game = window.__skyInternals, { c, U, z } = game, on = !/[?&]wallCatch=0(&|$)/.test(String(location.search || ''));
  const stats = { slips: 0, climbs: 0, resumed: 0, kicks: 0, leans: 0, keeps: 0, beside: 0, free: 0, held: 0 }, besideOn = !/[?&]wallNear=0(&|$)/.test(String(location.search || '')), keepOn = !/[?&]kickKeep=0(&|$)/.test(String(location.search || '')); let flight = null;
  // ① 壁走りの 1 歩ごと（index.html・canyon.html の K_）。(r, a)＝壁に沿う速さ。止められていなければ null／'ledge'＝段に登り始めた／[向き x, 向き z, 壁へ押す速さ]
  let stopped = false;
  function corner(dt, r, a, n) {
    if (!on || !(dt > 0) || !n) return null;
    if (Math.hypot(r, a) >= 1) { if (stopped) { stopped = false; stats.resumed++; } return null; }
    const [dx, dz] = runDirection(n, c.wallSide), fits = (x, y) => game.oe(x, c.pos.y + .03, y, c.r, c.h - .04); stopped = true;
    for (const o of WALL_CATCH.slip) {
      const x = c.pos.x + n.x * o, q = c.pos.z + n.z * o; if (!fits(x, q)) break;
      if (fits(x + dx * .1, q + dz * .1) && fits(x + dx * .3, q + dz * .3)) { game.moveBody(n.x * o, n.z * o); stats.slips++; return [dx, dz, 0]; }
    }
    const vx = c.vel.x, vz = c.vel.z; c.vel.x = dx * U.sprintSpeed; c.vel.z = dz * U.sprintSpeed;
    if (game.vaultToward(dx, dz)) { stopped = false; stats.climbs++; return 'ledge'; }
    c.vel.x = vx; c.vel.z = vz; return [dx, dz, 1.5];
  }

  // 先読み（jump-gun.js の lands）：いま入れている向きのまま飛んで、町の床に着くか、自分で助かる物（段・綱・鉄棒・取っ手）に届くか。壁走りの壁は数えない。
  const town = () => on && window.skyOldTownSwingCourse && !window.skyGuidedMode && !window.skyPracticeMode;
  const help = (...v) => !!window.skyEasyHelp?.grabs?.(...v, false);
  const reaches = (vx, vz, dir) => window.skyJumpGun.reaches(vx, vz, help, dir);
  // ② 蹴った直後（wall-jump-spots.js）
  // 横（k）だけでなく、前への速さ（m）も弱めて、床に着く一番大きい値を探す。つかめる物（綱・鉄棒）は数えない＝床だけ
  // high：最後に立った床より 1.2 m を超えて低い所へは蹴らない（西の壁の手前で蹴ると、3.5 m 下の穴に着いた）
  function soften(nx, nz, high = false) {
    const { x, z: w } = c.vel, out = x * nx + w * nz, tx = x - nx * out, tz = w - nz * out, l = Math.hypot(tx, tz) || 1, dir = [tx / l, tz / l], floor = (a, b, d) => window.skyJumpGun.reaches(a, b, null, d) && (!high || window.skyJumpGun.landedAt > c.lastGround.y - WALL_CATCH.free.low);
    for (const m of WALL_CATCH.free.along) for (const k of WALL_CATCH.free.out) { const v = [tx * m + nx * out * k, tz * m + nz * out * k]; if (!floor(...v) && !(keepOn && l * m > 2 && floor(...v, dir))) continue;
      c.vel.x = v[0]; c.vel.z = v[1]; if (m < 1 || k < 1) stats.kicks++; if (keepOn) flight = { v, dir, on: false, next: z.t }; return true; }
    return false;
  }
  // free：「JUMP」の印の外での蹴り。前へ・横への勢いを弱めても着く所が無ければ false（蹴らずに走り続ける＝押した人を奈落へ落とさない。押しは覚えておき、着ける所まで走ったら出る＝wall-jump-spots.js）
  function kick(nx, nz, free = false) {
    flight = null; if (!town() || !window.skyJumpGun?.reaches) return true;
    if (free) { if (soften(nx, nz, true)) { stats.free++; return true; } stats.held++; return false; }

    const v = softerKick(c.vel.x, c.vel.z, nx, nz, reaches); if (v) { c.vel.x = v[0]; c.vel.z = v[1]; stats.kicks++; }
    if (!keepOn) return true; const { x: vx, z: vz } = c.vel, out = vx * nx + vz * nz, tx = vx - nx * out, tz = vz - nz * out, l = Math.hypot(tx, tz); if (!(out > .5 && l > 2)) return true;
    const dir = [tx / l, tz / l], line = reaches(vx, vz, dir) ? [vx, vz] : softerKick(vx, vz, nx, nz, (a, b) => reaches(a, b, dir)); if (line) flight = { v: line, dir, on: false, next: z.t }; else if (besideOn && !reaches(vx, vz)) soften(nx, nz); return true;   // 着くのは、壁に沿って倒し続けた時の線
  }
  // ④ 蹴ってから着くまで。倒している向きのままで着くなら何もしない
  function steady(dt) {
    if (!flight) return false; if (c.onGround || c.state !== 'normal' || window.skyAutoDodge?.active || window.skyBite?.locked || z.t < flight.next - 1) { flight = null; return false; }
    // 別の壁に沿って滑っている（0.1 秒続けて横へ進めない）間に、横へ離れる勢いを着く線から消す（先読みと同じ）。前は毎コマ戻していて、その壁が終わった所で横へ流れ、着く床の脇を落ちた（北の梁の終わりで蹴った時。12/29 夜、docs/OPEN_WAYS_2026-12-29.md）
    if (flight.sent) for (const [k, at] of [[0, c.pos.x], [1, c.pos.z]]) { const go = flight.sent[k]; if (Math.abs(flight.dir[k]) > .3) continue; flight.hug = go * flight.v[k] > 0 && Math.abs(go) > .01 && (at - flight.sent[k + 2]) / go < .3 ? (flight.hug || 0) + dt : 0; if (flight.hug > .1) flight.v[k] = 0; }
    flight.v = window.skyJumpGun.push(...flight.v, ...flight.dir, 0, dt);
    if (!flight.on && z.t >= flight.next) { flight.next = z.t + .05; if (!reaches(c.vel.x, c.vel.z)) { if (reaches(...flight.v, flight.dir)) { flight.on = true; stats.keeps++; } else { flight = null; return false; } } }
    if (flight.on) { c.vel.x = flight.v[0]; c.vel.z = flight.v[1]; } flight.sent = [c.vel.x * dt, c.vel.z * dt, c.pos.x, c.pos.z];
    if (flight.on) { if (c.vel.y < 0 && game.vaultToward(...flight.dir)) flight = null; return true; } return false;   // 縁の少し下に届いたら、行く手の縁をつかむ（倒した向きのままだと、つかまずに落ちた）
  }

  // ③ 空中の 1 歩ごと（edge-assist.js）。寄せている間は true（着地の補助を重ねない）
  let faces = null, lean = null, next = 0;
  function walls() {
    if (faces) return faces; faces = [];
    for (const { at, normal, run } of window.__skyWallRunRoutes || []) { const [nx, nz] = normal, n = { x: nx, z: nz };
      for (const w of game.near(at[0] - 1, at[2] - 1, at[0] + 1, at[2] + 1)) if (window.__skyCanWallRunOnFace?.(w, n)) { faces.push({ n, plane: nx ? (nx > 0 ? w.maxX : w.minX) : (nz > 0 ? w.maxZ : w.minZ), lo: nx ? w.minZ : w.minX, hi: nx ? w.maxZ : w.maxX, w, run }); break; } }   // run：窓で分かれていても 1 枚の壁（⑤ だけが見る）
    return faces;
  }
  function air(ix, iz, mag, dt) {
    if (steady(dt)) return true;
    if (!town() || c.onGround || c.state !== 'normal' || !c.edgeJump || !(mag > 0) || window.skyJumpGun?.keep && !besideOn) { lean = null; next = 0; return false; }
    const v = Math.hypot(c.vel.x, c.vel.z); if (v < 3.5 || c.vel.y < -7) { lean = null; return false; }
    if (z.t >= next || z.t < next - 1) { const had = lean; next = z.t + WALL_CATCH.again; lean = null;
      for (const f of walls()) { const { n } = f, off = (n.x ? c.pos.x - f.plane : c.pos.z - f.plane) * (n.x || n.z); if (off < 0 || off > WALL_CATCH.far) continue;
        // ⑤ すぐ横：自分で押して跳んだ出だしだけ始め、寄せ始めたら同じ条件のまま続ける
        const side = besideOn && off <= (had?.f === f && had.side ? WALL_CATCH.far : WALL_CATCH.beside.off) && (had?.f === f && had.side || c.airT < WALL_CATCH.beside.air && !window.skyGapAuto?.plan) && ix * n.x + iz * n.z <= WALL_CATCH.beside.out && c.vel.x * n.x + c.vel.z * n.z <= WALL_CATCH.beside.out * v + .05 && !(off < WALL_CATCH.near - .1 && c.vel.x * n.x + c.vel.z * n.z <= 0);   // 近くて壁へ向かっているなら、何もしなくても走り出す
        if (!side && (off < WALL_CATCH.near - .1 || window.skyJumpGun?.keep /* 落ちない補助（イージー・ノーマル）が見ている間、落ちる跳びはそちらに任せる。⑤ はどの難易度でも */)) continue; const vt = n.x ? c.vel.z : c.vel.x, it = n.x ? iz : ix, s = Math.sign(vt), at = n.x ? c.pos.z : c.pos.x; if (Math.abs(vt) < v * WALL_CATCH.along || it * s < .6 || f.w.off) continue;
        const [lo, hi] = side && f.run || [f.lo, f.hi], enter = s > 0 ? lo - at : at - hi, left = s > 0 ? hi - at : at - lo; if (enter > WALL_CATCH.before || left < WALL_CATCH.ahead) continue;   // 壁の始まりの手前〜終わりの手前だけ
        if (c.pos.y + 1 < f.w.minY || c.pos.y + 1 > f.w.maxY || c.wallKey && c.wallKey === (window.__skyWallFaceKey?.(f.w, n) ?? game.jn.indexOf(f.w) + ':' + n.x + ',' + n.z)) continue;
        if (!side && (!window.skyJumpGun?.reaches || reaches(c.vel.x, c.vel.z))) continue; lean = { f, side }; if (!had) stats[side ? 'beside' : 'leans']++; break; } }
    if (!lean) return false; const { n } = lean.f, toward = -(c.vel.x * n.x + c.vel.z * n.z), add = Math.min((lean.side ? WALL_CATCH.beside.accel : WALL_CATCH.accel) * dt, WALL_CATCH.pull - toward); if (!(add > 0)) return true;
    c.vel.x -= n.x * add; c.vel.z -= n.z * add; const now = Math.hypot(c.vel.x, c.vel.z), most = Math.max(v, U.sprintSpeed); if (now > most) { c.vel.x *= most / now; c.vel.z *= most / now; }
    return true;
  }
  window.skyWallCatch = { on, corner, kick, air, stats, get lean() { return lean; } };
})();
