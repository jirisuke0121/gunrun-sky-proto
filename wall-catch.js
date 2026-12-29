// 壁走りで落ちない（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 6 章）。実プレイ 160 本の壁走り 132 回を 1 本ずつ見て：
//   ① 角で止まる（9 回・最長 1.5 秒）：走っている先の段の横や、窓枠の 12 cm の出っぱりに当たると、速さが 0 のまま戻らなかった。床より 0.6 m 高い所まで上がっても
//      宙に止まり、そのまま奈落へ落ちていた。→ 走る向きを覚えておき、前が空いたらまた走る／16 cm までの出っぱりは脇を抜ける／目の前の段には、ふつうの跳びと同じに登る。
//   ② 蹴ると必ず落ちる：「JUMP」の印の手前半分で蹴ると、壁から離れる速さ 7 m/s で先の建物の角の向こうへ回り、奈落へ落ちた（北の梁。町の外への落下の 1 番）。
//      → 蹴った瞬間に先を読み、町の外へ落ちるときだけ、壁から離れる速さを、床に着く一番大きい値まで弱める。前への速さ・上への速さは同じ。
//   ③ 壁がすぐ横なのに落ちる：壁の 1.47 m 以内に入らないと走り出さないので、梁の真ん中から跳ぶと届かなかった。
//      → 壁に沿って跳び、そのままだと町の外へ落ちるときだけ、壁へ寄せる（空中の操作と同じ強さ）。
//   ④（同日その 2、docs/WALL_KICKS_2026-12-28.md の 9 章。本人の記録で 2 回）：蹴った後も壁側・外側へ倒したままだと、着くはずの線から流れて奈落へ落ちた。
//      → 倒している向きのままだと町の外へ落ちるときだけ、壁に沿って倒し続けた時の線（着く線）を通す。?kickKeep=0 で前。
//   ⑤ 壁の終わりから奈落へ飛び出す（12/29 夜、直近の実プレイ 14 本の落下 19 回のうち 7 回。中央の建物の西の壁）：壁走りは 9.3 m/s より速いので、壁が切れた先の床
//      （北の下段・北の梁）を越えて落ちていた。→ 壁を離れた瞬間に先を読み、町の外へ落ちるときだけ、その飛びの間、着ける床に合わせて寄せる・遅くする
//      （イージーのふつうのジャンプと同じ守り。jump-gun.js の guard）。着く飛び方・印で蹴る技は同じ。蹴った後は ④ が先。着く線が無いときだけ、こちらが受け持つ。?wallLeave=0 で前。
//   新しく着ける所は作らない（着く床・走る壁は前と同じ）。?wallCatch=0 で前（RULE）。
export const WALL_CATCH = Object.freeze({ near: 1.47, far: 2.9, along: .8, pull: 3.2, accel: 14, again: .1, kicks: [.8, .65, .5, .35, .2, .1, 0], slip: [.05, .1, .16], ahead: 2.5, before: 1.2, gap: 2.6, beside: .3 });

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
  const flag = name => !new RegExp(`[?&]${name}=0(&|$)`).test(String(location.search || '')), keepOn = flag('kickKeep'), leaveOn = on && flag('wallLeave'); let flight = null;
  const stats = { slips: 0, climbs: 0, resumed: 0, kicks: 0, leans: 0, keeps: 0, kept: 0 };
  // ① 壁走りの 1 歩ごと（index.html・canyon.html の K_）。(r, a)＝壁に沿う速さ。止められていなければ null／'ledge'＝段に登り始めた／[向き x, 向き z, 壁へ押す速さ]
  let stopped = false, ran = null, jumped = false;   // ran＝壁を走っていた・蹴った最後の時刻
  function corner(dt, r, a, n) {
    if (!on || !(dt > 0) || !n) return null; ran = z.t; jumped = false;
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
  // 鉄棒だけは、本編のつかむ決まりにそのまま聞く（parkour-swing.js の would）。イージーの補助の目安（棒の向きへ飛んでいるか）では、棒の横を抜けながら手が届く飛びを数えず、
  // 壁を走り終えた人の入力を切って、つかめていた北の角の鉄棒の前を通り過ぎさせていた（12/29 の見直し：1,067 回中 100 回）。
  const help = (x, y, q, vx, vz, vy, ...v) => !!window.skyEasyHelp?.grabs?.(x, y, q, vx, vz, vy, ...v, false) || !!window.skySwing?.would?.(x, y, q, vx, vy, vz);
  const reaches = (vx, vz, dir) => window.skyJumpGun.reaches(vx, vz, help, dir);
  // ② 蹴った直後（wall-jump-spots.js）
  function kick(nx, nz) {
    flight = null; if (!town() || !window.skyJumpGun?.reaches) return; ran = z.t; jumped = true;
    const v = softerKick(c.vel.x, c.vel.z, nx, nz, reaches); if (v) { c.vel.x = v[0]; c.vel.z = v[1]; stats.kicks++; }
    if (!keepOn) return; const { x: vx, z: vz } = c.vel, out = vx * nx + vz * nz, tx = vx - nx * out, tz = vz - nz * out, l = Math.hypot(tx, tz); if (!(out > .5 && l > 2)) return;
    const dir = [tx / l, tz / l], line = reaches(vx, vz, dir) ? [vx, vz] : softerKick(vx, vz, nx, nz, (a, b) => reaches(a, b, dir)); if (line) { flight = { v: line, dir, on: false, next: z.t }; ran = null; }   // 着くのは、壁に沿って倒し続けた時の線。無ければ ⑤
  }
  // ④ 蹴ってから着くまで。倒している向きのままで着くなら何もしない
  function steady(dt) {
    if (!flight) return false; if (c.onGround || c.state !== 'normal' || window.skyAutoDodge?.active || window.skyBite?.locked || z.t < flight.next - 1) { flight = null; return false; }
    flight.v = window.skyJumpGun.push(...flight.v, ...flight.dir, 0, dt);
    if (!flight.on && z.t >= flight.next) { flight.next = z.t + .05; if (!reaches(c.vel.x, c.vel.z)) { if (reaches(...flight.v, flight.dir)) { flight.on = true; stats.keeps++; } else { flight = null; ran = z.t; jumped = true; return false; } } }
    if (flight.on) { c.vel.x = flight.v[0]; c.vel.z = flight.v[1]; if (c.vel.y < 0 && game.vaultToward(...flight.dir)) flight = null; return true; } return false;   // 縁の少し下に届いたら、行く手の縁をつかむ（倒した向きのままだと、つかまずに落ちた）
  }

  // ③ 空中の 1 歩ごと（edge-assist.js）。寄せている間は true（着地の補助を重ねない）
  let faces = null, lean = null, next = 0;
  function walls() {
    if (faces) return faces; faces = [];
    for (const { at, normal } of window.__skyWallRunRoutes || []) { const [nx, nz] = normal, n = { x: nx, z: nz };
      for (const w of game.near(at[0] - 1, at[2] - 1, at[0] + 1, at[2] + 1)) if (window.__skyCanWallRunOnFace?.(w, n)) { faces.push({ n, plane: nx ? (nx > 0 ? w.maxX : w.minX) : (nz > 0 ? w.maxZ : w.minZ), lo: nx ? w.minZ : w.minX, hi: nx ? w.maxZ : w.maxX, w }); break; } }
    return faces;
  }
  // ⑤ 壁を離れた最初の 1 歩。窓の所のように、壁がいったん切れてもすぐ先に続きがあり、体がまだ壁ぎわにあるとき（落ちながら触れれば、また走り出す）は、壁が終わるまで待つ。
  // 待たないと、壁を走っている途中で遅くなり、前は手が掛かっていた北の梁に届かなくなる。
  function onward() {
    const n = c.wallN, v = Math.hypot(c.vel.x, c.vel.z), y = c.pos.y + 1; if (!n || v < 1) return false;
    for (let d = .2; d <= WALL_CATCH.gap; d += .2) { const x = c.pos.x + c.vel.x / v * d, q = c.pos.z + c.vel.z / v * d, X = x - n.x * (c.r + .6), Q = q - n.z * (c.r + .6);
      for (const w of game.near(X, Q, X, Q)) { if (w.off || !(X > w.minX && X < w.maxX && Q > w.minZ && Q < w.maxZ && y > w.minY && y < w.maxY) || !window.__skyCanWallRunOnFace?.(w, n)) continue;
        const off = (n.x ? c.pos.x - (n.x > 0 ? w.maxX : w.minX) : c.pos.z - (n.z > 0 ? w.maxZ : w.minZ)) * (n.x || n.z); if (off < c.r + WALL_CATCH.beside) return true; } }
    return false;
  }
  function leave() {
    const t = ran; ran = null; if (!leaveOn || !(z.t - t >= 0 && z.t - t < .1) || !town() || c.onGround || c.state !== 'normal' || !window.skyJumpGun?.guard) return false;
    if (!jumped && onward()) { ran = z.t; return false; }
    if (!window.skyJumpGun.guard(help)) return false; stats.kept++; return true;
  }
  function air(ix, iz, mag, dt) {
    if (steady(dt)) return true;
    if (c.state === 'wallrun') { ran = z.t; jumped = false; } else if (ran !== null && leave()) return true;   // 窓の縁で、壁に付いた次の 1 歩に離れることがある（corner は呼ばれない）
    if (!town() || c.onGround || c.state !== 'normal' || !c.edgeJump || !(mag > 0) || window.skyJumpGun?.keep /* 落ちない補助が見ている間は任せる */) { lean = null; next = 0; return false; }
    const v = Math.hypot(c.vel.x, c.vel.z); if (v < 3.5 || c.vel.y < -7) { lean = null; return false; }
    if (z.t >= next || z.t < next - 1) { const had = lean; next = z.t + WALL_CATCH.again; lean = null;
      for (const f of walls()) { const { n } = f, off = (n.x ? c.pos.x - f.plane : c.pos.z - f.plane) * (n.x || n.z); if (off < WALL_CATCH.near - .1 || off > WALL_CATCH.far) continue;
        const vt = n.x ? c.vel.z : c.vel.x, it = n.x ? iz : ix, s = Math.sign(vt), at = n.x ? c.pos.z : c.pos.x; if (Math.abs(vt) < v * WALL_CATCH.along || it * s < .6 || f.w.off) continue;
        const enter = s > 0 ? f.lo - at : at - f.hi, left = s > 0 ? f.hi - at : at - f.lo; if (enter > WALL_CATCH.before || left < WALL_CATCH.ahead) continue;   // 壁の始まりの手前〜終わりの手前だけ
        if (c.pos.y + 1 < f.w.minY || c.pos.y + 1 > f.w.maxY || c.wallKey && c.wallKey === (window.__skyWallFaceKey?.(f.w, n) ?? game.jn.indexOf(f.w) + ':' + n.x + ',' + n.z)) continue;
        if (!window.skyJumpGun?.reaches || reaches(c.vel.x, c.vel.z)) continue; lean = f; if (!had) stats.leans++; break; } }
    if (!lean) return false; const { n } = lean, toward = -(c.vel.x * n.x + c.vel.z * n.z), add = Math.min(WALL_CATCH.accel * dt, WALL_CATCH.pull - toward); if (!(add > 0)) return true;
    c.vel.x -= n.x * add; c.vel.z -= n.z * add; const now = Math.hypot(c.vel.x, c.vel.z), most = Math.max(v, U.sprintSpeed); if (now > most) { c.vel.x *= most / now; c.vel.z *= most / now; }
    return true;
  }
  window.skyWallCatch = { on, corner, kick, air, stats, get lean() { return lean; } };
})();
