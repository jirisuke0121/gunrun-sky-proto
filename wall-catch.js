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
//   ⑥（同日その 3、docs/WALL_KICKS_2026-12-28.md 11 章）：壁のすぐ横（1.95 m まで）で押して跳び、外へのずれが 20° までなら、落ちない所でも壁へ寄せる。前は壁から 1.3 m で外へ 10° ずれただけで、1 回も走り出さなかった。
//      それより外へ倒していれば、ふつうの跳び。?wallNear=0 で前。
//   ⑦ 縁が目の前なのに、浅い角度で跳ぶとつかまずに落ちる（12/29 朝の実プレイ。細い坂の梁 → 東の橋）：奈落へ落ちるときだけ、向きを問わず、手の届く縁をつかむ。?wallBrink=0 で前。
//   ⑧（12/30、本人「壁走り判定されない角度や距離がある」、docs/WALL_KICKS_2026-12-28.md 12 章）：⑥ の寄せる範囲を広げる（壁から 1.95 → 2.7 m・外へ 20 → 27°）。
//      壁から 1.8 m より離れて平行に跳ぶと、当たりの届く 1.47 m にも ⑥ にも入らず、何も起きなかった。?wallWide=0 で前。
//   ⑨（12/30）：鉄棒へ向かう跳びは、⑥⑧ で寄せない。⑧ で範囲を広げてから、東の鉄棒の 3 連へ 35 cm ずれて入った人が壁へ寄せられて列から外れ、27 通りのうち 3 通りで 3 本めに届かなかった。
//      このままの弧が鉄棒に届く時だけ寄せない。床から跳んだ時に寄せるのをやめるのは、⑧ で広げた分だけ（前からの ⑥ の範囲までやめると、東の足場から西へ走る人の壁走りが消えた）。
//      鉄棒を離した後も、次の鉄棒に届かないなら寄せる（全部やめると、西へ離した人が壁へ寄らず低い所へ落ちた）。壁の側へ 20° より多く倒していれば、いつでも寄せる（鉄棒から壁の技へつなぐ決まり ?barLean と同じ）。
//   新しく着ける所は作らない（着く床・走る壁は前と同じ）。?wallCatch=0 で前（RULE）。
export const WALL_CATCH = Object.freeze({ near: 1.47, far: 2.9, along: .8, pull: 3.2, accel: 14, again: .1, kicks: [.8, .65, .5, .35, .2, .1, 0], slip: [.05, .1, .16], ahead: 2.5, before: 1.2, gap: 2.6, snug: .3, hand: .8, most: 3.25, beside: { off: 1.95, out: Math.sin(20.5 * Math.PI / 180), air: .3, accel: 28, bar: Math.sin(20 * Math.PI / 180) }, free: { along: [1, .75, .5, .3], out: [1, .65, .35], low: 1.2 }, wide: { off: 2.7, out: Math.sin(27 * Math.PI / 180) } });   // out：0.35 より弱いと、もう一度壁に張り付いて落ちた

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
  const flag = name => !new RegExp(`[?&]${name}=0(&|$)`).test(String(location.search || '')), keepOn = flag('kickKeep'), leaveOn = on && flag('wallLeave'), besideOn = flag('wallNear'), brinkOn = on && flag('wallBrink'), BESIDE = flag('wallWide') ? { ...WALL_CATCH.beside, ...WALL_CATCH.wide } : WALL_CATCH.beside; let flight = null;
  const stats = { slips: 0, climbs: 0, resumed: 0, kicks: 0, leans: 0, keeps: 0, kept: 0, beside: 0, free: 0, held: 0, brinks: 0 };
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
  // 横（k）だけでなく、前への速さ（m）も弱めて、床に着く一番大きい値を探す。つかめる物（綱・鉄棒）は数えない＝床だけ
  // high：最後に立った床より 1.2 m を超えて低い所へは蹴らない（西の壁の手前で蹴ると、3.5 m 下の穴に着いた）
  function soften(nx, nz, high = false) {
    const { x, z: w } = c.vel, out = x * nx + w * nz, tx = x - nx * out, tz = w - nz * out, l = Math.hypot(tx, tz) || 1, dir = [tx / l, tz / l], floor = (a, b, d) => window.skyJumpGun.reaches(a, b, null, d) && (!high || window.skyJumpGun.landedAt > c.lastGround.y - WALL_CATCH.free.low);
    for (const m of WALL_CATCH.free.along) for (const k of WALL_CATCH.free.out) { const v = [tx * m + nx * out * k, tz * m + nz * out * k]; if (!floor(...v) && !(keepOn && l * m > 2 && floor(...v, dir))) continue;
      c.vel.x = v[0]; c.vel.z = v[1]; if (m < 1 || k < 1) stats.kicks++; if (keepOn) { flight = { v, dir, on: false, next: z.t }; ran = null; } return true; }
    return false;
  }
  // free：「JUMP」の印の外での蹴り。前へ・横への勢いを弱めても着く所が無ければ false（蹴らずに走り続ける＝押した人を奈落へ落とさない。押しは覚えておき、着ける所まで走ったら出る＝wall-jump-spots.js）
  function kick(nx, nz, free = false) {
    flight = null; if (!town() || !window.skyJumpGun?.reaches) return true; const was = [ran, jumped]; ran = z.t; jumped = true;
    if (free) { if (soften(nx, nz, true)) { stats.free++; return true; } [ran, jumped] = was; stats.held++; return false; }
    const v = softerKick(c.vel.x, c.vel.z, nx, nz, reaches); if (v) { c.vel.x = v[0]; c.vel.z = v[1]; stats.kicks++; }
    if (!keepOn) return true; const { x: vx, z: vz } = c.vel, out = vx * nx + vz * nz, tx = vx - nx * out, tz = vz - nz * out, l = Math.hypot(tx, tz); if (!(out > .5 && l > 2)) return true;
    const dir = [tx / l, tz / l], line = reaches(vx, vz, dir) ? [vx, vz] : softerKick(vx, vz, nx, nz, (a, b) => reaches(a, b, dir)); if (line) { flight = { v: line, dir, on: false, next: z.t }; ran = null; } else if (besideOn && !reaches(vx, vz)) soften(nx, nz); return true;   // 着くのは、壁に沿って倒し続けた時の線。無ければ ⑤
  }
  // ④ 蹴ってから着くまで。倒している向きのままで着くなら何もしない
  function steady(dt) {
    if (!flight) return false; if (c.onGround || c.state !== 'normal' || window.skyAutoDodge?.active || window.skyBite?.locked || z.t < flight.next - 1) { flight = null; return false; }
    // 別の壁に沿って滑っている（0.1 秒続けて横へ進めない）間に、横へ離れる勢いを着く線から消す（先読みと同じ）。前は毎コマ戻していて、その壁が終わった所で横へ流れ、着く床の脇を落ちた（北の梁の終わりで蹴った時。12/29 夜、docs/OPEN_WAYS_2026-12-29.md）
    if (flight.sent) for (const [k, at] of [[0, c.pos.x], [1, c.pos.z]]) { const go = flight.sent[k]; if (Math.abs(flight.dir[k]) > .3) continue; flight.hug = go * flight.v[k] > 0 && Math.abs(go) > .01 && (at - flight.sent[k + 2]) / go < .3 ? (flight.hug || 0) + dt : 0; if (flight.hug > .1) flight.v[k] = 0; }
    flight.v = window.skyJumpGun.push(...flight.v, ...flight.dir, 0, dt);
    if (!flight.on && z.t >= flight.next) { flight.next = z.t + .05; if (!reaches(c.vel.x, c.vel.z)) { if (reaches(...flight.v, flight.dir)) { flight.on = true; stats.keeps++; } else { flight = null; ran = z.t; jumped = true; return false; } } }
    if (flight.on) { c.vel.x = flight.v[0]; c.vel.z = flight.v[1]; } flight.sent = [c.vel.x * dt, c.vel.z * dt, c.pos.x, c.pos.z];
    if (flight.on) { if (c.vel.y < 0 && game.vaultToward(...flight.dir)) flight = null; return true; } return false;   // 縁の少し下に届いたら、行く手の縁をつかむ（倒した向きのままだと、つかまずに落ちた）
  }

  // ③ 空中の 1 歩ごと（edge-assist.js）。寄せている間は true（着地の補助を重ねない）
  let faces = null, lean = null, next = 0;
  function walls() {
    if (faces) return faces; faces = [];
    for (const { at, normal, run } of window.__skyWallRunRoutes || []) { const [nx, nz] = normal, n = { x: nx, z: nz };
      for (const w of game.near(at[0] - 1, at[2] - 1, at[0] + 1, at[2] + 1)) if (window.__skyCanWallRunOnFace?.(w, n)) { faces.push({ n, plane: nx ? (nx > 0 ? w.maxX : w.minX) : (nz > 0 ? w.maxZ : w.minZ), lo: nx ? w.minZ : w.minX, hi: nx ? w.maxZ : w.maxX, w, run }); break; } }   // run：窓で分かれていても 1 枚の壁（⑥ だけが見る）
    return faces;
  }
  // ⑤ 壁を離れた最初の 1 歩。窓の所のように、壁がいったん切れてもすぐ先に続きがあり、体がまだ壁ぎわにあるとき（落ちながら触れれば、また走り出す）は、壁が終わるまで待つ。
  // 待たないと、壁を走っている途中で遅くなり、前は手が掛かっていた北の梁に届かなくなる。
  function onward() {
    const n = c.wallN, v = Math.hypot(c.vel.x, c.vel.z), y = c.pos.y + 1; if (!n || v < 1) return false;
    for (let d = .2; d <= WALL_CATCH.gap; d += .2) { const x = c.pos.x + c.vel.x / v * d, q = c.pos.z + c.vel.z / v * d, X = x - n.x * (c.r + .6), Q = q - n.z * (c.r + .6);
      for (const w of game.near(X, Q, X, Q)) { if (w.off || !(X > w.minX && X < w.maxX && Q > w.minZ && Q < w.maxZ && y > w.minY && y < w.maxY) || !window.__skyCanWallRunOnFace?.(w, n)) continue;
        const off = (n.x ? c.pos.x - (n.x > 0 ? w.maxX : w.minX) : c.pos.z - (n.z > 0 ? w.maxZ : w.minZ)) * (n.x || n.z); if (off < c.r + WALL_CATCH.snug) return true; } }
    return false;
  }
  function leave() {
    const t = ran; ran = null; if (!leaveOn || !(z.t - t >= 0 && z.t - t < .1) || !town() || c.onGround || c.state !== 'normal' || !window.skyJumpGun?.guard) return false;
    if (!jumped && onward()) { ran = z.t; return false; }
    if (!window.skyJumpGun.guard(help)) return false; stats.kept++; return true;
  }
  // ⑦ 壁のすぐ横を奈落へ落ちる：縁が手の届く高さ・遠さにあれば、壁へ向かう角度が浅くてもつかむ。本編がつかむのは、体の向きの 0.52・0.82 m 先に段があるとき（壁へ 23° より深い）と、
  //    足から 1.2 m までの縁だけ。その間（浅い角度で、縁が足から 1.2〜2.0 m 上）は、壁をこすりながら落ちていた。届く遠さ・高さは本編のよじ登りと同じ（向きを問わないだけ）。
  let brinkWait = 0;   // 次に先を読むまでの秒（ランの時計は、練習の間は止まっているので使わない）
  function brink(ix, iz, mag, dt) {
    brinkWait -= dt;
    if (!brinkOn || !town() || c.onGround || c.state !== 'normal' || !c.edgeJump || c.vel.y > 0 || c.airT < .15 || c.catchCD > 0 || brinkWait > 0 || !window.skyJumpGun?.reaches) return false;
    const r = WALL_CATCH.hand, high = Math.min(c.pos.y + U.mantleReach, c.lastGround.y + WALL_CATCH.most), clamp = (v, a, b) => Math.max(a, Math.min(b, v)); let best = null;
    for (const w of game.near(c.pos.x - r, c.pos.z - r, c.pos.x + r, c.pos.z + r)) { if (!w.solid || w.off || w.type === 'mono' || w.type === 'rail' || w.maxY <= c.pos.y + .35 || w.maxY > high) continue;
      const dx = clamp(c.pos.x, w.minX, w.maxX) - c.pos.x, dz = clamp(c.pos.z, w.minZ, w.maxZ) - c.pos.z, d = Math.hypot(dx, dz); if (d > r || d < 1e-3) continue;
      const n = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]; if (mag > 0 && ix * n[0] + iz * n[1] < 0) continue; if (!best || d < best.d) best = { d, n }; }   // 壁と反対へ倒している人は、つかませない
    if (!best) return false; if (reaches(c.vel.x, c.vel.z)) { brinkWait = .05; return false; }   // このままで着く・つかめるなら、何もしない
    if (!game.vaultToward(...best.n)) return false; stats.brinks++; return true;
  }
  // ⑨ このままの弧で鉄棒に届くか（届くなら寄せない）
  function toBar(n, ix, iz, off, v) {
    const B = WALL_CATCH.beside, out = ix * n.x + iz * n.z; if (!window.skySwing?.would || !window.skyJumpGun?.reaches || out <= -B.bar) return false;
    if (!c.swingFlight && off <= B.off && out <= B.out && c.vel.x * n.x + c.vel.z * n.z <= B.out * v + .05) return false;   // 床から跳んだ人は、⑥ の範囲なら今までどおり寄せる
    let hit = false; window.skyJumpGun.reaches(c.vel.x, c.vel.z, (x, y, q, vx, vz, vy) => hit ||= !!window.skySwing.would(x, y, q, vx, vy, vz, 1 / 60, true)); return hit;
  }
  function air(ix, iz, mag, dt) {
    if (brink(ix, iz, mag, dt)) return true;
    if (steady(dt)) return true;
    if (c.state === 'wallrun') { ran = z.t; jumped = false; } else if (ran !== null && leave()) return true;   // 窓の縁で、壁に付いた次の 1 歩に離れることがある（corner は呼ばれない）
    if (!town() || c.onGround || c.state !== 'normal' || !c.edgeJump || !(mag > 0) || window.skyJumpGun?.keep && !besideOn) { lean = null; next = 0; return false; }
    const v = Math.hypot(c.vel.x, c.vel.z); if (v < 3.5 || c.vel.y < -7) { lean = null; return false; }
    if (z.t >= next || z.t < next - 1) { const had = lean; next = z.t + WALL_CATCH.again; lean = null;
      for (const f of walls()) { const { n } = f, off = (n.x ? c.pos.x - f.plane : c.pos.z - f.plane) * (n.x || n.z); if (off < 0 || off > WALL_CATCH.far) continue;
        // ⑥ すぐ横：自分で押して跳んだ出だしだけ始め、寄せ始めたら同じ条件のまま続ける
        const side = besideOn && off <= (had?.f === f && had.side ? WALL_CATCH.far : BESIDE.off) && (had?.f === f && had.side || c.airT < BESIDE.air && !window.skyGapAuto?.plan) && ix * n.x + iz * n.z <= BESIDE.out && c.vel.x * n.x + c.vel.z * n.z <= BESIDE.out * v + .05 && !(off < WALL_CATCH.near - .1 && c.vel.x * n.x + c.vel.z * n.z <= 0);   // 近くて壁へ向かっているなら、何もしなくても走り出す
        if (!side && (off < WALL_CATCH.near - .1 || window.skyJumpGun?.keep /* 落ちない補助（イージー・ノーマル）が見ている間、落ちる跳びはそちらに任せる。⑥ はどの難易度でも */)) continue; const vt = n.x ? c.vel.z : c.vel.x, it = n.x ? iz : ix, s = Math.sign(vt), at = n.x ? c.pos.z : c.pos.x; if (Math.abs(vt) < v * WALL_CATCH.along || it * s < .6 || f.w.off) continue;
        const [lo, hi] = side && f.run || [f.lo, f.hi], enter = s > 0 ? lo - at : at - hi, left = s > 0 ? hi - at : at - lo; if (enter > WALL_CATCH.before || left < WALL_CATCH.ahead) continue;   // 壁の始まりの手前〜終わりの手前だけ
        if (c.pos.y + 1 < f.w.minY || c.pos.y + 1 > f.w.maxY || c.wallKey && c.wallKey === (window.__skyWallFaceKey?.(f.w, n) ?? game.jn.indexOf(f.w) + ':' + n.x + ',' + n.z)) continue;
        if (side ? toBar(n, ix, iz, off, v) : !window.skyJumpGun?.reaches || reaches(c.vel.x, c.vel.z)) continue; lean = { f, side }; if (!had) stats[side ? 'beside' : 'leans']++; break; } }
    if (!lean) return false; const { n } = lean.f, toward = -(c.vel.x * n.x + c.vel.z * n.z), add = Math.min((lean.side ? WALL_CATCH.beside.accel : WALL_CATCH.accel) * dt, WALL_CATCH.pull - toward); if (!(add > 0)) return true;
    c.vel.x -= n.x * add; c.vel.z -= n.z * add; const now = Math.hypot(c.vel.x, c.vel.z), most = Math.max(v, U.sprintSpeed); if (now > most) { c.vel.x *= most / now; c.vel.z *= most / now; }
    return true;
  }
  window.skyWallCatch = { on, corner, kick, air, stats, get lean() { return lean; } };
})();
