// つながる道（旧市街、2026-12-27、docs/TOWN_LINE_2026-12-27.md）。**12/27 から既定**（本人「規定にして」。?line=0 で前の町。遊びの決まりを変えるので rule-flags.js の RULE）。
// 本人「滑った勢いのまま、技が長くカッコよく繋がる道を、旧市街にも」（お寺の滑って飛ぶ通し＝docs/TEMPLE_GIMMICKS_2026-12-26.md の 5・6 章が手本）。
//   東の塔 → 長い滑り台 → 塔の筒 →（筒でジャンプを押すと）広場を越える大飛び → 西の歩廊 → 塔の頭 3 つ → 鉄棒②の大車輪 → 棟 → 石積みを飛び越える → 瓦の滑り板 → 荷揚げの棒 → 中央屋上。約 16 秒。
//   * 足す物は 4 つだけ：瓦の滑り板 BOARD（先は宙で切れる）・荷揚げの棒 CRANE（家 #67 の角の柱から出た腕木）・棟の石積み STACK・棟の梁の西へ 0.8 m（LEDGE）。
//     中央と西の間の通りは空けたまま（12/18 の失敗＝隙間を埋めた・見せ場を隠した、をくり返さない。docs/COMBO_PLAN_2026-12-17.md の 10 章）。
//   * 筒の打ち上げは、滑って入ればいつも大飛び（12/29、設計書の 14 章。本人「スライディングで飛び上がる場所入っても、全然届かない。コツがあるの？わかりづらい」）。スティックを後ろへ倒している人だけ、今までの西の広場。?farAuto=0 で前（滑っている間にジャンプを押した人だけ大飛び）。
//   * 入口（同日その 2、設計書の 7 章）：塔の床に滑り台の口への矢印・口と斜面を西へ走っている間だけ足元に水色の輪 → ジャンプで頭から飛び込んで滑る（勝手には滑らない）。途中（x 24 より上）から滑っても筒で打ち上がる。
//   * 大飛びの間に、遠い追手を 1 体、着く歩廊へ。鉄棒②から棟へ渡ったら、もう 1 体を棟へ（数は増やさない。camp-rush.js の send）。
(root => {
  const BOARD = Object.freeze({ x: -34.8, z0: 2.8, z1: 4.6, y: 15, len: 6, grade: .5, up: 6.4, thick: .3 });
  const CRANE = Object.freeze({ at: [-20.2, 12.2, 4.02], dir: [.978, .208], w: 2.1, post: [-20.34, 4.6, 2.7, -20.06, 14.3, 2.98] });
  const STACK = Object.freeze([-37.8, 15, 2.8, -37.2, 15.7, 4.6]);
  const LEDGE = Object.freeze([-45, 14.7, 2.8, -44.2, 15, 9]);
  const TRESTLE = Object.freeze([[-31.35, 2.85], [-31.35, 4.25]]);          // 滑り板を家の屋根（5.5 m）から支える柱（0.3 m 角）
  const GIANT = Object.freeze({ top: 5, out: 8, up: 6.4, free: true });     // free：離した後は着地の補助（edge-assist.js）に縮めさせない（8 → 1 m/s に落ちて届かなかった）
  const FAR = Object.freeze({ up: 24.8, x: -31.6, y: 11.9, z: -9.6 });      // 大飛びの着く所（西の歩廊の角、3.9 × 4 m の床のまんなか）
  const PURSUE = Object.freeze({ deck: [[-36, 11.9, -11], [-39, 11.9, -11], [-30.4, 11.9, -4], [-33, 11.9, -11]], ridgeBack: [[-43, 15, 8], [-43, 15, 7]], ridgeAhead: [[-36, 15, 0], [-36, 15, 1]],
    guard: [-39.8, 15, 3.4], guardFrom: [-39.8, 13.1, 2.85] });   // ハードから：棟の行く手の縁（北側）にぶら下がって待ち、人が棒を離すとよじ登る
  // 大飛びは 60 秒に 1 回。たまるまでは、押しても今までの広場へ（筒の光が弱い・ジャンプボタンが光らない）。
  //   測った理由：かわさず撃たず回り続けるだけの走者（1 周 約 27 秒）が、待ちなしだとノーマルで 8 回中 4 回、2 分持った。追手の先回りを 4 体まで増やしても 5 回で、止まらなかった。
  const RECHARGE = 60, AGAIN = 60, RETRY = 20, CLIMB = 90;   // AGAIN：同じ道を続けて使ったとみなす秒
  // 滑り台の口（塔の床 x 40、斜面は幅 1.4 m・まんなか z −8）。floor〜low：飛び込める範囲、entry：筒の打ち上げに要る速さ（前は 12.5＝x 31 より上から。12 月の実プレイで、滑った 33 回のうち 10 回は途中から滑って、筒を通ったのに上がらなかった）
  const RUIN = Object.freeze([[-7.4, -6.5, 15.4], [-6.5, -5.5, 14.4], [-5.5, -4.5, 13.2], [-4.5, -3.5, 12], [-3.5, -2.5, 10.7]]);
  const ENTRY = Object.freeze([[11.5, 8, 2.6, 0], [12.9, 8, 2.6, 0], [22.6, 12, -2.9, -.45], [24, 12, -2.25, -.45]]);
  const MOUTH = Object.freeze({ x: 40, y: 14.4, z: -8, grade: .246, floor: 42.8, low: 24.2, side: 1, entry: 10, speed: 7.5, hop: 3, guard: .1, arrows: [44.3, 42.9, 41.5, 38, 34, 30, 26, 22] });
  const api = { MOUTH, BOARD, CRANE, STACK, LEDGE, TRESTLE, GIANT, FAR, PURSUE, RECHARGE };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = new URLSearchParams(root.location?.search || ''), ON = q.get('line') !== '0';   // 12/27 から既定（本人「規定にして」）
  const info = root.SKY_TOWN_LINE = { ...api, on: ON, built: false };
  info.east = ON && q.get('east') !== '0';   // 登る道（12/28、中央屋上 → 東の鉄棒 3 本 → 壁を蹴って塔。line-moves.js、docs/EAST_LINE_2026-12-28.md）。同日から既定（本人「公開して」）。?east=0 で前
  info.auto = ON && q.get('farAuto') !== '0';
  if (!ON) return;
  const WOOD = 0x8ea4bd, lipX = BOARD.x + BOARD.len, midZ = (BOARD.z0 + BOARD.z1) / 2, topAt = x => BOARD.y - BOARD.grade * (x - BOARD.x);

  // ── 当たり ──
  const base = root.buildRoofTown;
  root.buildRoofTown = function (ctx) {
    const out = base?.apply(this, arguments), { ne, jn = [] } = ctx, put = (id, b, type = 'beam') => { const s = ne(...b, type); s.townLine = id; return s; };
    const n = Math.ceil(BOARD.len / .3), steps = [];
    for (let k = 0; k < n; k++) { const a = BOARD.x + BOARD.len * k / n, b = BOARD.x + BOARD.len * (k + 1) / n, top = topAt((a + b) / 2), s = put('board', [a, top - BOARD.thick, BOARD.z0, b, top, BOARD.z1]);
      s.hidden = true; s.slideSlope = { axis: 'x', grade: BOARD.grade, dx: 1, dz: 0, lip: { at: [lipX, midZ], up: BOARD.up }, look: 'low' }; steps.push(s); }
    const flight = root.skyStairWalk?.tag(steps, 'line-board'); if (flight) flight.roof = 'line-board';
    put('ledge', LEDGE).tint = WOOD; put('stack', STACK, 'slab').hidden = true; put('crane', CRANE.post, 'mono').hidden = true;
    for (const [x, z] of TRESTLE) put('trestle', [x, 5.5, z, x + .3, topAt(x + .3) - BOARD.thick, z + .3], 'mono').hidden = true;
    // 長い滑り台：筒へ滑り込む間の姿勢（fling-show.js）。坂そのものは同じ
    for (const b of jn) if (b.slideSlope && b.slideSlope.dx === -1 && b.minZ > -9.7 && b.maxZ < -7 && b.minX > 2) b.slideSlope.look = 'low', b.slideSlope.end = [2.07, -8.35];
    // 登る道（?east=1）：東の塔の向かいに残った、崩れた東門の壁。上は立てないほど細かく欠けた石積み。塔との間（2 m）は奈落のまま・3 本めから東の床へまっすぐ飛ぶ道（z 1.5）は空けてある
    if (info.east) for (const [z0, z1, top] of RUIN) put('ruin', [47.8, -150, z0, 49.2, top - .3, z1], 'mono'), put('ruin', [47.8, top - .3, z0, 49.2, top, z1], 'slab');
    info.built = true; return out;
  };

  // ── 鉄棒：②は大車輪（体が棒の上を通るので、真上の横木を外して、塔 A の頭から斜めの柱 2 本で支える）・荷揚げの棒を足す（12° 南へ向ける：まっすぐだと、屋上の溝の縁 z 4 に着いて溝へ落ちる回があった） ──
  const swing = root.buildOldTownSwingCourse;
  root.buildOldTownSwingCourse = function () {
    const out = swing?.apply(this, arguments), c = root.skyOldTownSwingCourse; if (!c) return out;
    const old = s => [s.from, s.to].some(p => p[1] === 18.4 && p[0] < -41 && p[0] > -46);
    root.skyOldTownSwingCourse = { ...c, supports: [...c.supports.filter(s => !old(s)), { from: [-45.6, 14.4, -6.1], to: [-45.1, 17.6, -3.9] }, { from: [-42.95, 14.4, -6.1], to: [-42.95, 18.3, -6.1] }, { from: [-42.95, 18.05, -6.1], to: [-42.1, 17.7, -3.9] }],
      bars: [...c.bars.map(b => b.id === 'oldtown-high-bar-1' ? { ...b, giant: GIANT } : b), { ...c.bars[0], next: undefined, exitHint: undefined, id: 'line-crane', at: CRANE.at, direction: CRANE.dir, width: CRANE.w, route: 'line', fly: 'cork', late: .78 }] };
    return out;
  };

  // ── 絵：瓦（スレート）の板と軒の木・支えの柱・石積みの笠木・荷揚げの柱と腕木。enhancements.js の屋根と同じ材料の 1 メッシュにまとまる（描画命令は増えない） ──
  const town = root.SKY_ROOF_TOWN, dress = town?.dress;
  if (town) town.dress = kit => { dress?.(kit); const { addTris, addBox, plaster, tile, wood } = kit;
    const beam = (a, b, w) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), z = d.map(v => v / l), h = Math.hypot(z[0], z[2]) || 1, u = Math.hypot(z[0], z[2]) < .01 ? [w / 2, 0, 0] : [z[2] / h * w / 2, 0, -z[0] / h * w / 2], v = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]],
      at = (o, s, t) => o.map((q, i) => q + u[i] * s + v[i] * t), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], A = C.map(c => at(a, ...c)), B = C.map(c => at(b, ...c));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; addTris(wood, [A[i], A[j], B[j], A[i], B[j], B[i]]); addTris(wood, [A[i], B[j], A[j], A[i], B[i], B[j]]); } };
    const { x, z0, z1, grade } = BOARD, o = .1, run = Math.hypot(1, grade), P = (px, z, d = 0) => [px, topAt(px) + .05 - d, z], uv = q => [q[2] * .35, q[0] * run * .35], quad = (m, a, b, c, d, f) => addTris(m, [a, b, c, a, c, d], f);
    quad(tile, P(x, z1 + o), P(lipX, z1 + o), P(lipX, z0 - o), P(x, z0 - o), uv);                                                         // 瓦の面
    quad(wood, P(x, z0 - o, .24), P(lipX, z0 - o, .24), P(lipX, z1 + o, .24), P(x, z1 + o, .24));                                          // 裏板
    quad(wood, P(x, z1 + o, .24), P(lipX, z1 + o, .24), P(lipX, z1 + o), P(x, z1 + o)); quad(wood, P(lipX, z0 - o, .24), P(x, z0 - o, .24), P(x, z0 - o), P(lipX, z0 - o)); quad(wood, P(lipX, z1 + o, .24), P(lipX, z0 - o, .24), P(lipX, z0 - o), P(lipX, z1 + o));
    for (const [tx, tz] of TRESTLE) { const h = topAt(tx + .15) - .24; addBox(wood, tx + .15, (5.5 + h) / 2, tz + .15, .28, h - 5.5, .28); beam([tx + .15, h - 1.7, tz + .15], [lipX - .5, topAt(lipX - .5) - .24, tz + .15], .16); beam([tx + .15, h - 1.5, tz + .15], [tx - 1.6, topAt(tx - 1.6) - .24, tz + .15], .16); }
    { const [tx, za] = TRESTLE[0], zb = TRESTLE[1][1]; for (const y of [7.6, 10.4]) addBox(wood, tx + .15, y, (za + zb) / 2 + .15, .16, .18, zb - za); beam([tx + .15, 7.7, za + .15], [tx + .15, 10.3, zb + .15], .12); }
    { const [a, y0, b, c, y1, d] = STACK; addBox(plaster, (a + c) / 2, (y0 + y1 - .12) / 2, (b + d) / 2, c - a, y1 - y0 - .12, d - b); addBox(tile, (a + c) / 2, y1 - .05, (b + d) / 2, c - a + .16, .12, d - b + .16); }
    { const [a, y0, b, c, y1, d] = CRANE.post, px = (a + c) / 2, pz = (b + d) / 2, arm = CRANE.at[1] + .42, far = CRANE.at[2] + CRANE.w / 2 + .3; addBox(wood, px, (y0 + y1) / 2, pz, c - a, y1 - y0, d - b); addBox(wood, px, y1 + .04, pz, .4, .1, .4);
      const [dx, dz] = CRANE.dir, ax = s => CRANE.at[0] - dz * s, az = s => CRANE.at[2] + dx * s, s0 = (b - CRANE.at[2]) / dx, s1 = far - CRANE.at[2]; beam([ax(s0), arm, az(s0)], [ax(s1), arm, az(s1)], .22); beam([px, y1 - .25, pz], [ax(s1 - .15), arm + .08, az(s1 - .15)], .09); for (const y of [5.1, 6.6]) addBox(wood, px + .2, y, pz + .16, .34, .16, .4);
      for (const s of [-1, 1]) { const q = s * (CRANE.w / 2 - .06); addBox(wood, ax(q), arm - .24, az(q), .07, .34, .07); } }
  };

  // ── 大飛び・追手 ──
  const launch = root.skyTownLine = { want: false, flight: null, count: 0, last: -1e9, sent: { deck: 0, ridge: 0 }, stats: { far: 0, near: 0, deck: 0, ridge: 0 } };
  const game = () => root.__skyInternals;
  // たまっているか（0〜1。筒の光の強さ＝tower-tunnel.js）
  launch.charge = () => Math.max(0, Math.min(1, ((root.__game?.GAME?.t ?? 0) - launch.last) / RECHARGE));
  // 筒へ入る少し手前（x 20）から筒を抜けるまでのジャンプの押しは、跳ばずに「大飛び」として覚える（滑り台の先で早く押しても滑りが切れない）
  launch.zone = () => { const c = game()?.c; return !!c && (root.skyTowerTunnel?.active?.() || root.skyTowerTunnel?.hasTicket?.() || c.state === 'slide' && c.pos.x < (info.auto ? MOUTH.x : 20) && c.pos.x > 2 && c.pos.z > -9.8 && c.pos.z < -6.9 && c.pos.y > (c.pos.x > 14 ? MOUTH.y - MOUTH.grade * (MOUTH.x - c.pos.x) - .8 : 3) /* 斜面の下の地面での滑りは別 */ && c.vel.x < 0 && Math.sqrt(c.vel.x ** 2 + 7.8 * Math.max(0, c.pos.x - 14)) >= MOUTH.entry - .3); };
  // 筒で上がると決まった滑り（飛び込みの宙から筒を抜けるまで）。この間は、ジャンプでもフックでも滑りが切れない（12/29 本人の記録：飛び込んだ 0.7 秒後のタップがフックに掛かり、坂の外へ引かれて 15 m 落ちた。hook-targeting.js が印も出さない）
  launch.holds = () => info.auto && (!!launch.dive || launch.ride || launch.zone());
  // スティックを後ろ（来た方＝東）へ倒している人は、広場へ。練習の通し（first-lap.js）では見ない
  let away = false; launch.steer = i => { const c = game()?.c; if (!c || !i) return; const m = Math.hypot(i.fwdIn, i.strIn); launch.stick = m > .3 ? [(-Math.sin(c.yaw) * i.fwdIn + Math.cos(c.yaw) * i.strIn) / m, (-Math.cos(c.yaw) * i.fwdIn - Math.sin(c.yaw) * i.strIn) / m] : null;   // stick：今倒している世界の向き（line-moves.js）
    away = m > .3 && (-Math.sin(c.yaw) * i.fwdIn + Math.cos(c.yaw) * i.strIn) > .5 * m && !root.skyFirstLap?.riding; };
  launch.entry = MOUTH.entry; launch.dive = null; launch.ride = false; launch.guard = 0; launch.stats.dives = 0;
  // 今ジャンプを押せば飛び込めるか：滑り台の口の手前か斜面の上を、西へ走っている。かわしの合図が出ている間は、かわしが先
  launch.canDive = () => { const I = game(), c = I?.c; if (!c || launch.dive || !c.onGround || c.state !== 'normal' || c.h < 1.5 || c.pos.x > MOUTH.floor || c.pos.x < MOUTH.low || I.modeRef() !== 'play' || I.z.over || root.skyParry?.takes || root.skyBite?.locked) return false;
    const v = Math.hypot(c.vel.x, c.vel.z); if (v < 3.5 || c.vel.x > -.82 * v) return false; const over = Math.max(0, c.pos.x - MOUTH.x), z = c.pos.z + c.vel.z / -c.vel.x * over;
    return Math.abs(z - MOUTH.z) < MOUTH.side + (over > .2 ? .5 : 0) && Math.abs(c.pos.y - (MOUTH.y - MOUTH.grade * Math.max(0, MOUTH.x - c.pos.x))) < .5; };
  // 低く跳んで、斜面に着いたらそのまま滑る。向きは斜面のまんなかへ（細いので、斜めに入っても落ちない）
  function plunge(c, least = 0) { const I = game(), dx = -5, dz = MOUTH.z - c.pos.z, l = Math.hypot(dx, dz), v = Math.max(MOUTH.speed, least, Math.min(9, Math.hypot(c.vel.x, c.vel.z))), g = I.U.gravity;
    // 着くのは必ず斜面の上（床に落ちると、縁で宙に浮いて滑りが切れた）
    const run = Math.max(MOUTH.hop, c.pos.x - MOUTH.x + 1.1), T = run / (v * 5 / l), land = MOUTH.y - MOUTH.grade * (MOUTH.x - c.pos.x + run), up = (land - c.pos.y + g * T * T / 2) / T; launch.dive = { t: 0, T, x: dx / l * v, z: dz / l * v, last: I.z.t };
    c.jumpBuf = 0; c.coyote = 0; c.onGround = false; c.vel.set(launch.dive.x, up, launch.dive.z); launch.stats.dives++; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineDives = (st.lineDives || 0) + 1; } root.skyLandingRoll?.cancel?.(); I.Tt?.jump?.(); root.skyTelemetryProbe?.jumpAccepted?.(I.z.t, 'line_dive'); }
  launch.plunge = plunge;   // 登る道から着いたまま飛び込む（line-moves.js）
  function diving(c, dt) { const D = launch.dive; D.t += dt; if (c.state !== 'normal' || D.t > 1.2 || root.skyBite?.locked) { launch.dive = null; return; }
    c.jumpBuf = 0; c.vel.x = D.x; c.vel.z = D.z; if (c.onGround && D.t > .08) { launch.dive = null; launch.ride = true; launch.guard = MOUTH.guard; c.slideCD = 0; c.crouchPressed = true; root.skyLandingRoll?.cancel?.(); } }
  launch.release = (pos, near, gravity) => { const want = (info.auto ? !away : launch.want) && launch.charge() >= 1; launch.want = false; root.skyTownLine.stats[want ? 'far' : 'near']++; if (!want) return near;
    launch.last = root.__game?.GAME?.t ?? 0; launch.count++;
    const t = (FAR.up + Math.sqrt(FAR.up ** 2 - 2 * gravity * (FAR.y - pos.y))) / gravity; launch.flight = { t: 0, T: t, x: (FAR.x - pos.x) / t, z: (FAR.z - pos.z) / t }; return { x: launch.flight.x, y: FAR.up, z: launch.flight.z }; };
  const node = (g, list) => { for (const [x, y, z] of list) { const i = g.nodeAt(x, y + .1, z), n = i >= 0 ? g.NAV.nodes[i] : null; if (n && Math.abs(n.y - y) < .4 && Math.hypot(n.x - x, n.z - z) < 1.2) return n; } return null; };
  // lists：落とす所の候補の組（1 組に 1 体）。同じ区切り（kind）は 8 秒に 1 回
  const send = (kind, lists) => { const g = root.__game, t = g?.GAME?.t ?? 0; if (!g || t - launch.sent[kind] < 8 && launch.sent[kind]) return; const spots = lists.map(l => node(g, l)).filter(Boolean).map(n => ({ n })); if (!spots.length) return; launch.sent[kind] = t || .01; launch.stats[kind] += root.skyCampRush?.send?.(g, spots) || 0; };
  // 1 回めは後ろから＝うまく逃げた人は報われる。ハードからと、そのランの 2 回めからは、棟の行く手に
  const hard = launch.hard = () => /hard|extreme/.test(root.skyChallenge?.id || ''), ahead = () => hard() || launch.count > 1;
  // 同じ道のくり返し（どの難易度でも）：荷揚げの棒で屋上へ飛んでから 60 秒の間に棟へ戻ると、ハードと同じ＝番が縁から登ってきて、棟の連続は守られない。
  //   測った理由：棟 → 滑り板 → 屋上 → 歩いて棟、を回るだけの走者（1 周 約 17 秒）が、ノーマルで 16 回中 15 回、2 分持った（tools/loop-bot/town-west.js）
  const again = launch.again = () => launch.crane != null && (root.__game?.GAME?.t ?? 0) - launch.crane < AGAIN; launch.crane = null;
  const tight = launch.tight = () => hard() || again();
  // 棟の番（ハードから）：遠い追手を 1 体、縁にぶら下げて待たせる。人が棒を離したら登り始め、着くころに行く手に立つ。離さないまま 6 秒たったら登る
  launch.guardian = null;
  launch.post = t => { const g = root.__game, had = new Set(g.zombies), [x, y, z] = PURSUE.guard; if (t - (launch.guardT ?? -99) < 8) return; const n = launch.stats.ridge; launch.sent.ridge = 0; send('ridge', [[PURSUE.guard]]); const e = launch.stats.ridge > n && g.zombies.find(q => !had.has(q) && !q.dead); if (!e) return;
    launch.guardT = t; e.spawnT = 0; e.fall = null; e.rise = null; e.pos.set(...PURSUE.guardFrom); e.startAct(x, y + .01, z, .8); e.act.wait = 99; e.act.emerge = true; e.yaw = PI_N; launch.guardian = { e, act: e.act, t }; };
  // 登る道は 90 秒に 1 回。塔まで通し切ったら 90 秒、途中で降りた人は 20 秒で、また輪が出る。出ない間は、石も鉄棒も今までどおりの遊び方。
  //   測った理由：屋上 → 鉄棒 3 本 → 塔 → 橋 → 屋上（1 周 約 12 秒）を回るだけの走者が、ノーマルで 8 回中 2 回、2 分持った。塔の上で追手を 1 体待たせて 24 回中 1 回・2 体待たせて 24 回中 4 回、綱だけを 60 秒に 1 回にしても（24 回中 1 回）減らなかった。60 秒に 1 回だと、つながる道まで通す一周（21.6 秒ずっと噛まれない）を 2 回できて、12 回中 3 回が 2 分持った（tools/loop-bot/town-east-line.js）
  launch.climb = { go: -1e9, top: -1e9 }; launch.canClimb = () => { const t = root.__game?.GAME?.t ?? 0, C = launch.climb; return t - C.top >= CLIMB && t - C.go >= RETRY; }; launch.canReel = () => (root.__game?.GAME?.t ?? 0) - launch.climb.top >= CLIMB;
  const PI_N = Math.atan2(0, 1);
  // 番の追手が、まだ縁か、棟の行く手にいるか（line-moves.js：いる間は、棟の連続の輪を出さない）
  launch.barred = c => { if (!tight()) return false; for (const e of root.__game.zombies) { if (e.dead || e.remove || e.stun > .25) continue; if (e === launch.guardian?.e && e.act === launch.guardian.act) return true; const dx = e.pos.x - c.pos.x; if (dx > -.4 && dx < 6 && Math.abs(e.pos.z - 3.7) < 1.7 && e.pos.y > 13.9 && e.pos.y < 16.6) return true; } return false; };
  let prevT = 0, gate = null;   // gate：入口の矢印
  // 毎歩（tower-tunnel.js の step の口から）。筒の中の押し・飛んでいる間の横の速さ（決めた線のまま。操作で縮めない）・追手
  launch.step = dt => { const I = game(), g = root.__game; if (!I || !g) return; const { c } = I, t = g.GAME?.t ?? 0;
    if (t < prevT || I.modeRef() !== 'play') { launch.want = false; launch.ready = false; launch.dive = null; launch.ride = false; launch.guard = 0; launch.flight = null; launch.sent = { deck: 0, ridge: 0 }; launch.bar = 0; launch.guardian = null; launch.guardT = -99; if (t < prevT) { launch.count = 0; launch.last = -1e9; launch.crane = null; launch.climb = { go: -1e9, top: -1e9 }; } } prevT = t; if (I.modeRef() !== 'play') { root.skyLineMoves?.step(dt); return; }
    // 飛び込んで滑っている間（ride）：ジャンプで滑りを切らない（連打の人が坂の途中で跳び出して落ちた）。その押しは「大飛び」として覚える
    if (launch.guard > 0) launch.guard -= dt; else if (launch.ride && c.state !== 'slide') launch.ride = false;
    if (launch.holds()) { c.hookPressed = false; c.hookPick = null; }
    if (launch.dive) diving(c, dt); else if (c.jumpBuf > 0 && launch.canDive()) plunge(c);
    const zone = launch.zone() || launch.ride; if (!zone) launch.want = false; else if (c.jumpBuf > 0) { launch.want = true; c.jumpBuf = 0; }
    if (gate && gate.visible !== (!info.auto || launch.charge() >= 1)) gate.visible = !gate.visible;   // 矢印は、大飛びできる間だけ
    const ready = launch.ready = !info.auto && zone && !launch.want && launch.charge() >= 1 || launch.canDive() || !!root.skyLineMoves?.ready, button = root.document.getElementById('tJump'); if (button && button.classList.contains('line-ready') !== ready) button.classList.toggle('line-ready', ready);   // 足元の輪は gap-show.js（PC でも見える）
    const F = launch.flight; if (F) { F.t += dt; if (c.onGround || c.state !== 'normal' || F.t > F.T + .3) launch.flight = null; else { c.vel.x = F.x; c.vel.z = F.z; if (F.t > .35 && !F.sent) { F.sent = true; send('deck', [PURSUE.deck]); } } }
    { const G = launch.guardian; if (G) { if (G.e.dead || G.e.remove || t - G.t > 12) launch.guardian = null; else if (G.act.wait > 1 && G.e.act === G.act && (root.skySwing?.active?.bar.id !== 'oldtown-high-bar-1' || t - G.t > 6)) G.act.wait = 0; } }
    // 棟の 1 体：ノーマルまでは、棟に着いた瞬間に後ろへ（先に落とすと、宙返りの途中で噛まれて避けようがなかった）。ハードから（と、そのランの 2 回めの大飛びから）は、棒をつかんだ時に行く手の棟の東へ＝かわすか跳び越える
    const a = root.skySwing?.active; if (a?.bar.id === 'oldtown-high-bar-1') { if (tight()) { if (!a.lineSent) { a.lineSent = true; launch.post(t); } } else if (ahead() && !a.lineSent) { a.lineSent = true; send('ridge', [PURSUE.ridgeAhead]); } launch.bar = t; }
    if (a?.bar.id === 'line-crane') launch.crane = t; else if (!a && again() && c.onGround && t - launch.crane > 3 && c.pos.y > 14.5 && c.pos.x < -40 && c.pos.z > 2 && c.pos.z < 10) launch.post(t);   // 歩いて棟へ戻ってきた
    if (launch.bar && c.onGround) { if (t - launch.bar < 2 && c.pos.y > 14.5 && c.pos.z > 2) { if (!ahead()) send('ridge', [PURSUE.ridgeBack]); } launch.bar = 0; }
    return !!root.skyLineMoves?.step(dt); };
  addEventListener('load', () => { const s = root.document.createElement('style'); s.textContent = '#tJump.line-ready{border-color:#7ef0ff!important;box-shadow:0 0 0 3px #7ef0ff88,0 0 22px #7ef0ffcc!important}'; root.document.head.appendChild(s);
    // 塔の床と斜面の矢印：塔の上からは斜面が縁の下に隠れて見えない（12/27 に撮って分かった）。塔の筒の中の帯と同じ色・同じ材料（当たりなし・1 つにまとめて描く）
    const G = game()?.Geom, ue = game()?.ue; if (!G || !ue) return; const paint = new G.Basic({ color: 0xffa21f }), marks = new G.Group(); marks.name = 'Line mouth marks'; const slope = Math.atan(MOUTH.grade);
    const bar = (parent, w, d, x, z, ry) => { const m = new G.Mesh(new G.Box(w, .03, d), paint); m.position.set(x, 0, z); m.rotation.y = ry; m.userData.skyStaticBatch = !info.auto || !into; parent.add(m); };
    let into = gate = new G.Group(); gate.name = 'Line mouth arrows';   // 消えることがあるので、まとめ描き（skyStaticBatch）には入れない＝draw-batch.js が、消えたら自分で外す
    for (const x of MOUTH.arrows) { const a = new G.Group(), on = x < MOUTH.x, k = on ? .62 : 1; a.position.set(x, MOUTH.y + .035 - (on ? MOUTH.grade * (MOUTH.x - x) - .03 : 0), MOUTH.z); if (on) a.rotation.z = slope; for (const q of [-1, 1]) bar(a, .22, 1.15 * k, .33 * k, q * .36 * k, q * .8); gate.add(a); }
    const lip = new G.Group(); lip.position.set(MOUTH.x + .12, MOUTH.y + .035, MOUTH.z); bar(lip, .16, 1.4, 0, 0, 0); gate.add(lip); marks.add(gate); into = null; const L = root.skyLineMoves?.POLE; if (L) for (const [y, h] of [[16.35, .75]]) { const m = new G.Mesh(new G.Box(.27, h, .27), paint); m.position.set(L.x, y, L.z); m.userData.skyStaticBatch = true; marks.add(m); }   // 掴んで回る柱の握り（鉄棒の握りと同じ橙）
    // 登る道（?east=1）の入口：屋上の東の縁の床と、東の橋の南の縁の床。鉄棒は屋上から見ると暗い線にしか見えない（12/28 に撮って分かった）
    if (info.east) for (const [x, y, z, ry] of ENTRY) { const a = new G.Group(); a.position.set(x, y + .035, z); a.rotation.y = ry; for (const q of [-1, 1]) bar(a, .22, 1.05, .3, q * .33, -q * .8); marks.add(a); }
    ue.add(marks); });
})(typeof window !== 'undefined' ? window : globalThis);
