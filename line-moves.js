// つながる道の「決まった技」（旧市街、2026-12-27、docs/TOWN_LINE_2026-12-27.md の 8 章）。**12/27 から既定、?line=0 で前**。
// 本人「これだけ？モーションも物足りないし、一通り繋がってないよね」。測ると、通し 16.6 秒のうち約 5 秒が、ただ走る・ふつうに跳ぶ・よじ登るで、途中で 2 回止まっていた（塔の頭 3 つ・棟の上）。
//   そこを 3 つの技に替えた：塔の壁を蹴り、縁に手をついて前転とびで塔 B の頭へ（aerial）／柱に手を掛けて、曲がる分だけ振れて鉄棒②へ（whirl）／棟の上を側転 → 後ろ手つき → 伸身宙返りで滑り板へ（tumble）。
//   * 同日その 4：本人「意味不明な回転ない？バク転とかはよかった、ただのポーズとかってどうなの？」→ 3 案の動画から「バク転多め」を選んだ。**回るのは、蹴る・手をつく・棒の勢い、のどれかから。横のひねり・大の字・止まった決めポーズは入れない**（設計書 9 章）。
//   * どれも通る線を先に決めてある（始めの位置だけ、今いる所から）。体の当たりは動かすが、途中で壁に引っかからない線を tools/town-line/moves.cjs で確かめてある。
//   * 押しは 1 回ずつ。前の技の間に押しておけば、着いた瞬間に次が出る（queue）。押さなければ、ふつうの操作に戻る。
//   * 技の間は噛まれない（乗り越えの技・決め技と同じ）。速さは 9 m/s までで、終わりに残す勢いは次の技か走りへ。
(root => {
  const POLE = Object.freeze({ x: -42.95, z: -6.1, y0: 14.4, y1: 18.3, r: .72, grip: 15.35 });
  const MOVES = Object.freeze({
    aerial: { to: [-38.7, 14.6, -6.8], zone: [-34, -12, -29.6, -8.95, 11.9], dir: [-1, 0] },
    whirl: { zone: [-39.9, -8, -37.5, -5.6, 14.3], dir: [-1, 0], speed: 8, spin: .30, out: [0, 3.1, 8] },
    // 登る道（?east=1）：屋上の東の縁 → 石 → 鉄棒④の 1 本め／東の橋の南の縁 → 2 本め／3 本めを離した宙 → 崩れた東門の壁を駆け上がり、1 回蹴って塔の上（滑り台の口）へ
    leap: { still: true, zone: [9.4, -1.8, 14.5, 5.6, 8], dir: [1, 0], edge: 13.75, stone: [20.65, 5.5, 1.75], bar: [22.85, 6.75, 1.5], speed: 8.2, plant: .09, spring: .33 },
    drop: { still: true, zone: [17.6, -2.95, 26.2, -1.5, 12] /* 床の矢印のある南の縁ぎわだけ。広いと、橋を東へ走りながら跳んだ人の押しを取った */, dir: [1, 0], edge: [24.7, -1.62], bar: [30.8, 6.8, 1.5], speed: 7.6 },
    wall: { on: [47.44, 8.7, -2.9], off: [47.44, 12.2, -6], speed: 10.6, run: .58, hang: /[?&]kickNow=0(&|$)/.test(root.location?.search || '') ? .2 : .35 /* 走り切ってから蹴れる秒。ほかの壁（wall-kicks.js の LATE）と同じ。途中からは蹴れない：塔の壁に当たる */, see: 2.2 /* 駆け上がる間は、壁の外の斜め左から見る。北を向くとカメラが壁に入って一人称になった */, miss: [-2.7, -1, 3.6] },
    kick: { to: [43.7, 14.4, -8.05], T: .82 },
    tumble: { zone: [-45, 2.8, -40.6, 9, 15], dir: [1, 0], z: 3.7, end: -34.3, y: 15, speed: 7.3, take: -39.4, high: [.34, .42, 1.3], clip: [0, .27, .52, 1] },
  });
  const HOIST = Object.freeze({ x: -10.4, y: 8, z: 7.2 });   // 荷揚げの棒から着く所（鐘楼の壁 z 4〜6 の南。この先 x −2.5 まで平ら）
  const ORDER = ['aerial', 'whirl', 'bar', 'tumble', 'crane'];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, PI = Math.PI, TURN = PI * 2;
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  // 技の線：at(t) → [x, y, z]。T：長さ。ends：着いた後（床なら land、宙なら速さ）
  function plan(id, from, gravity = 20, roll = false) {
    const p = [from.x, from.y, from.z];
    if (id === 'aerial') return wallPlan(p, gravity, roll);
    if (id === 'whirl') return hookPlan(p, gravity);
    if (id === 'leap') return leapPlan(p, gravity);
    if (id === 'drop') return dropPlan(p, gravity);
    if (id === 'wall') return wallRunPlan(p, gravity);
    if (id === 'kick') return kickPlan(p, gravity);
    if (id === 'tumble') { const M = MOVES.tumble, len = M.end - p[0], T = len / M.speed, lead = (M.take - p[0]) / len, half = (M.take - p[0]) < 3.2 ? 0 : lead * .52;   // 最後の宙返りは、いつも石積みの手前（take）から。棟の途中から始めたら側転は無し
      const hops = [[0, half, M.high[0]], [half, lead, M.high[1]], [lead, 1, M.high[2]]], at3 = u => { for (let k = 0; k < 3; k++) if (u <= hops[k][1] || k === 2) return [k, clamp((u - hops[k][0]) / Math.max(.001, hops[k][1] - hops[k][0]))]; };
      return { id, T, at3, at: t => { const u = clamp(t / T), [k, q] = at3(u), y = 4 * hops[k][2] * q * (1 - q); return [p[0] + len * u, M.y + y - .1 * smooth(.9, 1, u), mix(p[2], M.z, smooth(0, .32, u))]; }, yaw: () => PI / 2, look: t => mix(0, PI / 2, smooth(0, .4, t)), slide: true }; }
    return null;
  }
  // 塔 B の頭へ：（大飛びから来たら前転で受けて）縁で踏み切る → 塔の壁に足 → 伸び上がって縁に手 → 前転とび。柱：曲がる分の 1/4 だけ
  const WALL = Object.freeze({ edge: -33.6, face: -37.16, foot: 12.75, plant: .10, rise: .27, over: .40, top: 14.45, fly: .40 });
  function wallPlan(p, gravity, roll) {
    const to = MOVES.aerial.to, W = WALL, q = [Math.min(p[0], W.edge), p[1], Math.min(-8.4, p[2] + (to[2] - p[2]) * .3)], d = Math.hypot(q[0] - p[0], q[2] - p[2]), T0 = roll ? .44 : Math.max(.05, d / 7.5), w = [W.face, W.foot, q[2] + (to[2] - q[2]) * .72], f = arc(q, w, W.fly, gravity), { top, over } = W,
      t1 = T0 + W.fly, t2 = t1 + W.plant, t3 = t2 + W.rise, T = t3 + over, last = arc([W.face, top, w[2]], to, over, 16);
    const seg = t => t < T0 ? [0, roll ? t / T0 : 1] : t < t1 ? [1, (t - T0) / W.fly] : t < t2 ? [2, (t - t1) / W.plant] : t < t3 ? [3, (t - t2) / W.rise] : [4, clamp((t - t3) / over)];
    return { id: 'aerial', roll, T, T0, seg, clipAt: t => { const [k, u] = seg(t), C = [0, .2, .42, .52, .74, 1]; return mix(C[k], C[k + 1], u); },
      at: t => { const [k, u] = seg(t); return k === 0 ? [mix(p[0], q[0], T0 ? Math.min(1, t / T0) : 1), p[1], mix(p[2], q[2], Math.min(1, t / T0))] : k === 1 ? f(t - T0) : k === 2 ? [w[0], w[1] + .12 * u, w[2]] : k === 3 ? [w[0], mix(w[1] + .12, top, 1 - (1 - u) ** 1.5), w[2]] : last(t - t3); },
      yaw: () => Math.atan2(to[0] - q[0], (to[2] - q[2]) * .7), land: true, speed: 5 }; }
  function hookPlan(p, gravity) { const M = MOVES.whirl, g = [POLE.x, POLE.grip, POLE.z - POLE.r], T1 = Math.max(.34, Math.hypot(g[0] - p[0], g[2] - p[2]) / M.speed), T2 = M.spin, fly = arc(p, g, T1, gravity), spin = t => PI / 2 * clamp((t - T1) / T2);
    return { id: 'whirl', T: T1 + T2, T1, spin, at: t => { if (t < T1) return fly(t); const a = spin(t); return [POLE.x - POLE.r * Math.sin(a), POLE.grip + .35 * smooth(.2, 1, (t - T1) / T2), POLE.z - POLE.r * Math.cos(a)]; }, yaw: t => t < T1 ? Math.atan2(g[0] - p[0], g[2] - p[2]) : -PI / 2 + spin(t), look: t => mix(-PI / 2, 0, smooth(T1 * .5, T1 + T2, t)), out: M.out }; }
  // 屋上の縁へ走る → 大股で石へ → 石を両足で蹴って 1 本めへ
  function leapPlan(p, g) { const M = MOVES.leap, q = [Math.max(p[0], M.edge), p[1], p[0] > M.edge ? p[2] : mix(p[2], M.stone[2], .35)], T0 = Math.max(.04, (q[0] - p[0]) / 7.5), T1 = (M.stone[0] - q[0]) / M.speed, a = arc(q, M.stone, T1, g), b = arc(M.stone, M.bar, M.spring, g), t1 = T0 + T1, t2 = t1 + M.plant, T = t2 + M.spring;
    const seg = t => t < T0 ? [0, t / T0] : t < t1 ? [1, (t - T0) / T1] : t < t2 ? [2, (t - t1) / M.plant] : [3, clamp((t - t2) / M.spring)];
    return { id: 'leap', T, seg, at: t => { const [k, u] = seg(t); return k === 0 ? [mix(p[0], q[0], u), p[1], mix(p[2], q[2], u)] : k === 1 ? a(t - T0) : k === 2 ? [...M.stone] : b(t - t2); }, clipAt: t => { const [k, u] = seg(t), C = [0, .08, .62, .72, 1]; return mix(C[k], C[k + 1], u); }, yaw: () => PI / 2, look: () => PI / 2, out: [6.2, 1.2, 0] }; }
  // 橋の南の縁から跳び降りて 2 本めへ
  function dropPlan(p, g) { const M = MOVES.drop, q = [Math.max(p[0], M.edge[0]), p[1], M.edge[1]], T0 = Math.max(.05, Math.hypot(q[0] - p[0], q[2] - p[2]) / 7.5), T1 = Math.max(.72, (M.bar[0] - q[0]) / M.speed), a = arc(q, M.bar, T1, g), T = T0 + T1;
    return { id: 'drop', T, T0, at: t => t < T0 ? [mix(p[0], q[0], t / T0), p[1], mix(p[2], q[2], t / T0)] : a(t - T0), clipAt: t => t < T0 ? .06 * t / T0 : .06 + .94 * (t - T0) / T1, yaw: () => Math.atan2(M.bar[0] - q[0], M.bar[2] - q[2]), look: () => PI / 2, out: [6.2, -4, 0] }; }
  // 3 本めの振れの勢いのまま、崩れた東門の壁へ飛び、壁を斜めに駆け上がる（12/28 その 2。本人「宙に舞った勢いで壁ジャンプとかを上手く使って」「一回あれば十分」。前は大車輪 → 綱）。東 → 北 → 西と、向きが少しずつ変わる
  function wallRunPlan(p, g) { const M = MOVES.wall, T0 = Math.max(.5, Math.hypot(M.on[0] - p[0], M.on[2] - p[2]) / M.speed), a = arc(p, M.on, T0, g), run = u => [M.on[0], mix(M.on[1], M.off[1], 1 - (1 - u) ** 1.35), mix(M.on[2], M.off[2], u)], T1 = T0 + M.run, T = T1 + M.hang;
    return { id: 'wall', T, T0, T1, at: t => t < T0 ? a(t) : t < T1 ? run((t - T0) / M.run) : [M.off[0], M.off[1] - .5 * ((t - T1) / M.hang) ** 2 * .5, M.off[2] - .25 * (t - T1) / M.hang], yaw: () => Math.atan2(M.on[0] - p[0], M.on[2] - p[2]), look: t => mix(PI / 2, M.see, smooth(T0 * .6, T1, t)), out: M.miss }; }
  // 壁を 1 回蹴って、反動の宙返りで塔の上へ
  function kickPlan(p, g) { const M = MOVES.kick, T = M.T, a = arc(p, M.to, T, g);
    return { id: 'kick', T, at: t => a(Math.min(t, T)), yaw: t => mix(PI * 1.12, 3 * PI / 2, smooth(0, .3, t)), look: t => mix(MOVES.wall.see, 3 * PI / 2, smooth(T * .1, T * 1.05, t)), land: true, speed: 6.4 }; }
  // 押しどき（12/29、設計書の 15 章。本人「一連の技のところ、決め技ポイントがわかりづらい」。?lineCue=0 で前）：着いた後 hold 秒は、足場のどこにいても・どの向きへ倒していても次の技を受け付ける。その間は走るだけの跳び（gap-auto.js）を出さない
  //   前は着いてから 0.15〜0.25 秒。本人の実機の記録：大飛びの 0.3 秒後に押して、もう出なかった（足場の端 z −8.3 が範囲の外・自動の跳びが 0.25 秒で足場から連れ出す）
  const CUE = Object.freeze({ hold: .9, zone: { whirl: [-40.6, -9.4, -37.5, -4.4, 14.4], aerial: [-37.3, -13, -29.6, -7.85, 11.9], tumble: [-45, 2.8, -39.6, 9.4, 15] }, air: [-42.1, -9.4, -37.4, -4.4, 14.1], spot: { aerial: [-31.6, 11.9, -9.6], whirl: [-38.7, 14.6, -6.8], tumble: [-43.7, 15, 3.8] }, pre: .3, miss: .35, turn: { aerial: .25, whirl: .25, tumble: -.35 }, bar: [-43.7, 17.6, -3.9], crane: [-20.2, 12.2, 4.02], show: 1.1 });
  const EAST_BARS = Object.freeze({ 'oldtown-east-bar-1': 'e1', 'oldtown-east-bar-2': 'e2', 'oldtown-east-bar-3': 'e3' });
  const api = { CUE, HOIST, WALL, POLE, MOVES, ORDER, EAST_BARS, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root.SKY_TOWN_LINE?.on) return;

  const S = root.skyLineMoves = { ...api, active: null, queued: null, ready: false, stats: { aerial: 0, whirl: 0, tumble: 0, bar: 0, crane: 0 }, trail: null };
  const I = () => root.__skyInternals, line = () => root.skyTownLine;
  const EAST = !!root.SKY_TOWN_LINE.east; Object.assign(S.stats, { leap: 0, drop: 0, wall: 0, kick: 0, e1: 0, e2: 0, e3: 0 }); S.east = EAST;
  const eastBar = bar => EAST && bar && bar.direction[0] > .9 ? EAST_BARS[bar.bar.id] || null : null;
  const WALL_N = { x: -1, z: 0 }, WIDE = new URLSearchParams(root.location?.search || '').get('lineCue') !== '0', HOLDS = { far: 'aerial', aerial: 'whirl', bar: 'tumble' }; S.wide = WIDE;
  // 自分で押して決める（12/29 その 3、設計書 16 章。本人「全部が自動になってるよね？それは違う」「普段の決め技と同じ要領で効果音とか」。?lineHand=0 で前＝早い押しも連打も覚えて、どの向きでも出た）：
  //   ・受けるのは着く（つかむ）pre 秒前から。それより早い押しは空振り＝低い音がして miss 秒は出ない（押し直すたびに延びる＝連打では出ない）。床に着いてからの空振りは、ふつうのジャンプ
  //   ・次へ飛ぶ向きへ倒していること（turn：倒した向きと飛ぶ向きの内積の下限。棟だけは直角に曲がるのでゆるい）。違えば、ふつうのジャンプ
  //   ・初めての練習の通し（skyFirstLap.riding）は、今までどおり止めて待つので掛けない
  const HAND = WIDE && new URLSearchParams(root.location?.search || '').get('lineHand') !== '0', FIVE = ['aerial', 'whirl', 'bar', 'tumble', 'crane'], strict = id => HAND && FIVE.includes(id) && !root.skyFirstLap?.riding; let lock = 0; S.hand = HAND; S.stats.early = S.stats.away = 0;
  //   ・指を離しているのは「別の方」ではない（12/30、設計書 17 章。本人の記録：大飛びは 2.8 秒の自動なので指が離れ、着いて 0.1 秒後に押してもふつうのジャンプになって落ちた。?lineFree=0 で前）。前の技から続けて来た時だけ
  const FREE = new URLSearchParams(root.location?.search || '').get('lineFree') !== '0'; S.free = FREE;
  let prevT = 0, chain = null, finish = null, craneFlight = false, hoist = null;   // hoist：荷揚げの棒から屋上への線
  // 石へ跳べる所：屋上の東の縁・東へ下る坂の途中（12 月の記録で、鉄棒の手前まで来た 49 人は坂から来ていた）・縁を出た直後の宙
  const leapFrom = c => { const { x, y, z } = c.pos; if (c.onGround) return inZone(c, 'leap') || x >= 14 && x < 18.4 && z > 2 && z < 4 && Math.abs(y - (7.95 - .4 * (x - 14))) < .6; return x > 13.6 && x < 16.2 && z > -1.8 && z < 5.6 && y > 6.9 && y < 9.8 && c.vel.x > 3.5; };
  const inZone = (c, id) => { const Z = WIDE && HOLDS[chain] === id && CUE.zone[id] || MOVES[id].zone;   // 広い範囲は、前の技から続けて来た時だけ（歩いて来て始める所は今までと同じ＝回り続ける道を楽にしない）
    return c.pos.x > Z[0] && c.pos.z > Z[1] && c.pos.x < Z[2] && c.pos.z < Z[3] && Math.abs(c.pos.y - Z[4]) < .55; };
  const heading = (c, id) => { const D = MOVES[id].dir, v = Math.hypot(c.vel.x, c.vel.z); if (v > 2.5) return c.vel.x * D[0] + c.vel.z * D[1] > .6 * v; const w = MOVES[id].still && root.skyGapAuto?.pressing?.(); return !!w && w.x * D[0] + w.z * D[1] > .8; };   // still：縁で止まっていても、倒し切っていれば出る
  // 次に出せる技：前の技の途中（先に押しておける）か、始まりの床の上で行く手を向いている時
  function next(c) {
    const a = S.active, bar = root.skySwing?.active, F = c.swingFlight;
    if (EAST) { const e = eastBar(bar); if (e) return !bar.want ? e : { e1: 'e2', e2: 'e3', e3: null }[e]; if (a?.id === 'leap') return a.t > .2 ? 'e1' : null; if (a?.id === 'drop') return a.t > .2 ? 'e2' : null; if (a?.id === 'wall') return a.t > a.p.T0 * .5 ? 'kick' : null; if (a?.id === 'kick') return a.t > a.p.T * .4 ? 'dive' : null;
      if (!a && !bar && !c.onGround && c.state === 'normal' && (chain === 'leap' || chain === 'e1' || chain === 'drop' || chain === 'e2')) return { leap: 'e1', drop: 'e2', e1: 'e2', e2: 'e3' }[chain];
      if (!a && chain === 'kick' && c.onGround && c.pos.x > 40) return 'dive';
      if (!a && !bar && c.state === 'normal' && !c.swingFlight && line().canClimb()) { if (leapFrom(c) && heading(c, 'leap')) return 'leap'; if (c.onGround && inZone(c, 'drop') && heading(c, 'drop')) return 'drop'; } }
    if (a) return a.id === 'aerial' && a.t > .2 ? 'whirl' : a.id === 'whirl' && a.t > (WIDE ? .1 : a.p.T1) ? 'bar' : a.id === 'tumble' && a.t > a.p.T * .55 ? 'crane' : null;
    if (line()?.flight) return line().flight.t > .5 ? 'aerial' : null;
    if (bar) return bar.bar.id === 'oldtown-high-bar-1' && bar.bar.giant ? (bar.want ? 'tumble' : 'bar') : bar.bar.id === 'line-crane' && !bar.want ? 'crane' : null;
    if (chain === 'bar' && !c.onGround && c.state === 'normal') return 'tumble';
    if (chain === 'whirl' && !c.onGround) return 'bar';
    if (WIDE && chain === 'aerial' && !c.onGround && c.state === 'normal' && c.pos.x > CUE.air[0] && c.pos.z > CUE.air[1] && c.pos.x < CUE.air[2] && c.pos.z < CUE.air[3] && c.pos.y > CUE.air[4]) return 'whirl';   // 塔の頭は 2.4 m しか無く、走っていると 0.25 秒で縁を越える。止めずに、柱の手前の宙でも受け付ける
    if (chain === 'crane') return 'crane';
    if (c.onGround && c.state === 'normal') { if (inZone(c, 'aerial') && (chain === 'far' || heading(c, 'aerial'))) return 'aerial'; if (inZone(c, 'whirl') && (chain === 'aerial' || heading(c, 'whirl'))) return 'whirl'; if (inZone(c, 'tumble') && (chain === 'bar' || heading(c, 'tumble'))) return 'tumble'; }
    return null;
  }
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked) return null; const moving = S.active || line()?.flight || root.skySwing?.active || !c.onGround; if (!moving && !S.queued && root.skyParry?.takes) return null; const id = next(c); return id === 'tumble' && line()?.barred?.(c) ? null : id; };   // かわしの合図は、床にいて何も押していない時だけ先（技の途中・先に押した分は消さない）
  // 着いて、次の技を待っている間（走るだけの跳びを止める）
  Object.defineProperty(S, 'holding', { get: () => { const c = I()?.c; return WIDE && !!c && c.onGround && !S.active && !!HOLDS[chain] && (S.idle || 0) < CUE.hold && S.next() === HOLDS[chain]; } });
  Object.defineProperty(S, 'takes', { get: () => WIDE && chain === 'aerial' && !S.active && S.next() === 'whirl' });   // 宙の押しを、跳び移りの決め技に取られない
  // 見せ方（gap-show.js が描く）：次の技を始める所 at・そこに着くまでの秒 wait（0＝今）・飛んで行く線 path・押しを受け付けたか got。登る道・塔の口は null（今までの輪）
  const paths = {}; function pathOf(id, from) {
    const key = id + from.map(v => v.toFixed(1)).join(); if (paths[id]?.key === key) return paths[id].path; const g = I().U.gravity; let out = [];
    const throwTo = (a, b, T) => { const f = arc(a, b, T, g); for (let k = 0; k <= 18; k++) out.push(f(T * k / 18)); };
    if (id === 'bar') throwTo(CUE.bar, CUE.spot.tumble, 1); else if (id === 'crane') throwTo(CUE.crane, [HOIST.x, HOIST.y, HOIST.z], 1.05);
    else { const p = plan(id, { x: from[0], y: from[1], z: from[2] }, g, false), n = 22; for (let k = 0; k <= n; k++) out.push(p.at(p.T * k / n)); }
    paths[id] = { key, path: out }; return out; }
  // 始められるまでの秒（0＝今）
  function due(id) { const c = I().c, a = S.active, F = line()?.flight, bar = root.skySwing?.active;
    if (id === 'bar') return bar ? 0 : a ? a.p.T - a.t + .05 : .05;
    if (id === 'crane') return bar ? 0 : Math.max(.02, (CUE.crane[0] - c.pos.x) / Math.max(9, Math.hypot(c.vel.x, c.vel.z)) - .1);
    if (!a && !F && !bar && (c.onGround || id === 'whirl')) return 0;
    return F ? F.T - F.t : a ? a.p.T - a.t : bar ? 9 : Math.max(.02, (c.vel.y + Math.sqrt(Math.max(0, c.vel.y ** 2 + 2 * I().U.gravity * (c.pos.y - CUE.spot[id][1])))) / I().U.gravity); }
  const aims = id => { const lim = CUE.turn[id]; if (lim == null) return true; const w = line()?.stick, c = I().c; if (!w) return FREE && HOLDS[chain] === id; const to = id === 'aerial' ? MOVES.aerial.to : id === 'whirl' ? [POLE.x, 0, POLE.z] : [c.pos.x + 1, 0, c.pos.z], x = to[0] - c.pos.x, z = to[2] - c.pos.z; return (w[0] * x + w[1] * z) / (Math.hypot(x, z) || 1) > lim; };
  S.cue = () => { const g = I(), c = g?.c; if (!WIDE || !c || g.modeRef() !== 'play' || g.z.over) return null; const id = S.next(), got = S.queued; if (!id || !['aerial', 'whirl', 'bar', 'tumble', 'crane'].includes(id)) return null;
    const bar = root.skySwing?.active, a = S.active, F = line()?.flight, hand = id === 'bar' || id === 'crane'; let at, wait = due(id);
    if (id === 'crane' && craneFlight && !bar) return null;   // もう離した後
    if (hand) at = bar?.pivot || CUE[id];
    else if (!a && !F && !bar && (c.onGround || id === 'whirl')) at = [c.pos.x, c.pos.y, c.pos.z];
    else at = CUE.spot[id];
    return wait > 3 ? null : { id, at, hand, wait: Math.max(0, wait), got: got === id, off: strict(id) && lock > g.ceRef(), path: pathOf(id, hand || wait > 0 ? CUE.spot[id] || at : at) }; };
  const LEAN = new URLSearchParams(root.location?.search || '').get('barLean') !== '0', ahead = () => !LEAN || !!root.skyFirstLap?.riding || (line()?.stick ? line().stick[0] > .5 : FREE && climbing);
  // 登る道（石へ・橋から）で来た人は、指を離していても 3 本めの先の壁へ・着いた塔の口で止まっていても滑り台へ（12/30 夜、docs/EAST_LINE_2026-12-28.md 8 章、?lineFree=0 で前）。登る道から来ていない人・別の方へ倒している人は、今までどおり下の床へ
  let climbing = false; const mouth = c => FREE && chain === 'kick' && c.onGround && c.state === 'normal' && c.pos.x > 40 && c.pos.x < 45 && Math.abs(c.pos.z + 8) < 1.6 && (!line()?.stick || line().stick[0] < -.5);
  const exposed = id => id === 'tumble' && !!line()?.tight?.();
  const puff = (c, n, v) => I().ur?.(c.pos.x, c.pos.y + .06, c.pos.z, n, 'dust', v, .6);
  // 決まった音：続けて決めるほど上がる（flow-feel.js の連続の音。普段の決め技と同じ数え方）
  const hit = () => root.skyFlow?.addLink?.('line');
  function begin(id, c) {
    const p = plan(id, c.pos, I().U.gravity, chain === 'far'); S.active = { id, p, t: 0, yaw0: c.yaw, side: 1, life: c.life }; S.queued = null; S.idle = 0; S.stats[id]++; chain = id; root.skyLandingRoll?.cancel?.();
    if (id === 'leap' || id === 'drop') { line().climb.go = I().z.t; climbing = true; }
    if (id === 'kick') { line().climb.top = I().z.t; puff(c, 16, 3.2); c.shake = Math.max(c.shake || 0, .3); I().Tt?.land?.(9); }
    c.jumpBuf = 0; c.coyote = 0; c.onGround = false; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; }
    I().Tt?.jump?.(); if (HAND) { hit(); I().Mn?.(.3, 2100, .8, .32, 'bandpass'); } root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'line_' + id);   // 風を切る音：普段の決め技（flow-vault.js）と同じ
  }
  function end(c, a) {
    const p = a.p, v = S.speedAt; S.active = null; if (a.id === 'kick') { c.state = 'normal'; c.pos.y = MOVES.kick.to[1]; c.vel.set(-p.speed, 0, 0); c.onGround = true; I().Tt?.land?.(8); puff(c, 18, 2.6); c.shake = Math.max(c.shake || 0, .22); return; }
    if (p.land) { c.onGround = true; const s = p.speed; c.vel.set(v[0] / v[3] * s, 0, v[2] / v[3] * s); I().Tt?.land?.(6); }
    else if (p.slide) { c.onGround = true; c.vel.set(8, 0, 0); c.slideCD = 0; c.crouchPressed = true; chain = 'crane'; I().Tt?.land?.(7); }
    else { c.onGround = false; c.airT = 0; c.catchCD = 0; c.vel.set(...p.out); c.jumpBuf = 0; }
  }
  // 荷揚げの棒から屋上の着く所へ。弱く離したときは今までどおり（届かない線へは引っ張らない）
  function aim(c, g) { const y = c.pos.y - HOIST.y, d = c.vel.y ** 2 + 2 * g * y; if (d <= 0 || c.vel.x < 3) return false; const T = (c.vel.y + Math.sqrt(d)) / g, x = (HOIST.x - c.pos.x) / T, z = (HOIST.z - c.pos.z) / T, k = Math.hypot(x, z) / Math.hypot(c.vel.x, c.vel.z); return k > .8 && k < 1.12 ? { t: 0, T, x, z } : false; }
  // 毎歩（town-line.js の step の口から）。真を返したら、その歩の人の動きはここで済んでいる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !S.active) { S.active = null; S.queued = null; chain = null; finish = null; climbing = false; S.ready = false; prevT = t; return false; } prevT = t; if (climbing && !S.active && c.onGround && chain !== 'leap' && chain !== 'drop') climbing = false;
    const bar = root.skySwing?.active;
    if (!S.active) {   // どこから来たか
      { const F = line()?.flight; if (F && !S.flew) { S.flew = true; puff(c, 26, 4); c.shake = Math.max(c.shake || 0, .26); g.Tt?.land?.(8); } else if (S.flew && !F) { S.flew = false; if (c.onGround) { puff(c, 34, 3.4); c.shake = Math.max(c.shake || 0, .42); g.Tt?.land?.(11); } } }   // 蹴って出る・重く着く
      const eb = eastBar(bar); if (eb) { chain = eb; if (!bar.lineEast) { bar.lineEast = true; bar.bar = { ...bar.bar, late: .78, fly: 'glide' }; } }   // 早い押しは覚えて、振れ切る所で離す
      if (line()?.flight) chain = 'far'; else if (bar?.bar.id === 'oldtown-high-bar-1') chain = 'bar'; else if (bar?.bar.id === 'line-crane') { chain = 'crane'; craneFlight = true; }
      else if (craneFlight && c.onGround) { craneFlight = false; chain = null; if (HAND && root.skyFlowVault?.RUSH) root.skyFlowVault.rush = root.skyFlowVault.RUSH;   // 最後まで行ったら、普段の決め技と同じ勢い（7.5 m/s が 1.2 秒・足元の水色の帯）
        const v = Math.hypot(c.vel.x, c.vel.z); finish = v > 4 && root.skyLandingRoll?.active ? null : { t: 0, yaw: Math.atan2(c.vel.x, c.vel.z) }; hoist = null; g.Tt?.land?.(9); puff(c, 16, 2.4); c.shake = Math.max(c.shake || 0, .24); }
      else if (chain && c.onGround && c.state === 'normal') { S.idle = (S.idle || 0) + dt; if (S.idle > (chain === 'bar' && line()?.tight?.() ? 3 : mouth(c) ? 2.5 : WIDE && HOLDS[chain] ? CUE.hold : .5)) { chain = null; S.queued = null; } } else S.idle = 0;
      if (chain === 'crane' && !bar && c.pos.y < 9) { chain = null; if (!c.onGround) craneFlight = craneFlight && c.pos.y > 7; }
    }
    // 荷揚げの棒を離したら、鐘楼の南の空いた屋上へまっすぐ（前は鐘楼の壁の 3.5 m 手前に着いて、勢いを落とすしかなかった）。着いたら前転で受けて、速さを残して走り出す
    if (craneFlight && !bar && hoist === null) hoist = aim(c, g.U.gravity);
    if (hoist) { hoist.t += dt; if (c.onGround || c.state !== 'normal' || !c.swingFlight || hoist.t > hoist.T + .3) hoist = false; else { c.vel.x = hoist.x; c.vel.z = hoist.z; } }
    if (bar?.bar.id === 'line-crane') hoist = null;
    if (craneFlight && !bar && c.vel.y < 0) root.skyLandingRoll?.arm?.(.2);
    if (finish) { finish.t += dt; if (finish.t > .5 || !c.onGround || c.state !== 'normal') finish = null; }   // 勢いのほとんど無い着地だけ、沈んで受ける
    const id = S.next();
    if (c.jumpBuf > 0 && id && !line()?.ride) {
      if (strict(id) && S.queued !== id && (due(id) > CUE.pre || lock > g.ceRef())) { lock = g.ceRef() + CUE.miss; S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); if (!c.onGround || S.active) c.jumpBuf = 0; }   // 早すぎ・連打
      else { S.queued = id; c.jumpBuf = 0; } }
    if (S.queued && id !== S.queued) S.queued = null;
    if (S.queued && strict(id) && MOVES[id] && !S.active && due(id) === 0 && !aims(id)) { S.queued = null; S.stats.away++; if (c.onGround) c.jumpBuf = g.U.jumpBuffer || .15; }   // 別の方へ倒している：ふつうのジャンプ
    S.ready = !!id && S.queued !== id && !(strict(id) && (due(id) > CUE.pre || lock > g.ceRef()));
    if (S.queued && !S.active) {
      if (id === 'dive') { if (c.onGround && (line()?.canDive?.() || mouth(c))) { S.queued = null; S.ready = false; chain = null; line().plunge(c); return false; } }
      else if (id[0] === 'e' && bar && !bar.want) { root.skySwing.press(); S.queued = null; S.stats[id]++; }
      else if (MOVES[id] && (c.onGround || id === 'leap' || id === 'whirl') && c.state === 'normal') { begin(id, c); S.ready = false; }
      else if (id === 'bar' && bar?.bar.giant && !bar.want) { root.skySwing.press(); S.queued = null; S.stats.bar++; if (HAND) hit(); }
      else if (id === 'crane' && bar?.bar.id === 'line-crane' && !bar.want) { root.skySwing.press(); S.queued = null; S.stats.crane++; if (HAND) hit(); }
    }
    // 壁（まっすぐ前）へ倒して離した時だけ（12/29、docs/WALL_KICKS_2026-12-28.md 11 章。?barLean=0 で前）
    // 3 本めを離したら、そのまま壁へ（押すのは離すときと蹴るときの 2 回）。たまっていない間は、今までどおり東の床へ
    if (EAST && !S.active && !bar && chain === 'e3' && c.swingFlight && c.swingFlight.age < .1 && c.vel.x > 3 && c.pos.y > 6 && line().canReel() && ahead()) begin('wall', c);
    if (S.active?.id === 'wall' && S.queued === 'kick' && S.active.t >= S.active.p.T1) { S.active = null; begin('kick', c); }
    const a = S.active; if (!a) return false;
    // ハードからと、同じ道を続けて回っている間：棟の連続だけは守らない。行く手に追手が待っているので、先に押さずに降りて、かわすか間合いを見る（本人の判断）。噛まれたら技はそこで切れて、棟の上に残る
    const open = exposed(a.id); if (open && (c.life < a.life - 1e-6 || root.skyBite?.locked)) { S.active = null; S.queued = null; chain = null; S.guarding = false; S.stats.caught = (S.stats.caught || 0) + 1; c.vel.set(0, 0, 0); return false; }
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = a.p.at(Math.min(a.t, a.p.T)), v = [(now[0] - was[0]) / dt, (now[1] - was[1]) / dt, (now[2] - was[2]) / dt]; v.push(Math.max(.01, Math.hypot(v[0], v[2]))); if (!over || !S.speedAt) S.speedAt = v;
    c.pos.set(now[0], now[1], now[2]); c.vel.set(v[0], v[1], v[2]); c.onGround = false; c.state = 'normal'; if (a.id === 'wall' && !over && a.t > a.p.T0) { c.state = 'wallrun'; c.wallN = WALL_N; if (!a.hit) { a.hit = true; puff(c, 14, 2.4); g.Tt?.wall?.(); c.shake = Math.max(c.shake || 0, .18); } } c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false;
    S.guarding = !open; if (!open) c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12);
    if (a.p.look) { const to = a.p.look(a.t) + PI, d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)); c.yaw += Math.max(-7 * dt, Math.min(7 * dt, d));
      // 登る道の終わり（壁 → 蹴る）：スマホの追いかけるカメラは遅れて回るので、塔に着いた時に横を向いていて、前へ倒したままの人が滑り台と逆へ走った。カメラも同じ向きへ
      if (a.id === 'wall' || a.id === 'kick') { const view = root.skyFollowCamera?.touchDevice && root.skyFollowCamera.view; if (view && view !== c) view.yaw += Math.max(-7 * dt, Math.min(7 * dt, Math.atan2(Math.sin(to - view.yaw), Math.cos(to - view.yaw)))); } }   // 直角に曲がる技は、カメラも行く手へ
    // 棟の上の追手に正面からぶつかったら、つかまる（ゲームの噛みつきをその場で終わらせるだけ。頭の上を越えれば当たらない）。速く通り抜けるので、構え 0.3 秒の間に手が届かなかった
    if (open && !over) for (const e of g.Jt) { if (e.dead || e.remove || e.act || e.fall || e.rise || e.stun > 0 || e.spawnT > 0 || !e.onGround || c.pos.y - e.pos.y > 1 || c.pos.y < e.pos.y - .6) continue; const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z; if (Math.hypot(dx, dz) < 1 && dx * v[0] + dz * v[2] > 0) { e.atkT = Math.min(e.atkT > 0 ? e.atkT : 1, .02); break; } }
    if (over) { end(c, a); S.guarding = false; }
    return true;
  };
  // ── 絵 ──
  S.pose = () => {
    const c = I()?.c; if (!c) return null; const base = { leap: true, kind: 'line', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 30, needs: true }, a = S.active;
    if (!a) { if (!finish) return null; const p = clamp(finish.t / .5); return { ...base, just: 'finish', phase: p, moveClip: 'dodgeMove_lineAbsorb', movePhase: p, yaw: finish.yaw, low: c.pos.y, air: false, up: false, hold: 1 - smooth(.7, 1, p) }; }
    const p = a.p, u = clamp(a.t / p.T), air = { ...base, just: a.id, phase: u, hip: c.pos.y + .92, floor: 0, low: c.pos.y, air: true, up: true };
    if (a.id === 'wall') { if (a.t >= p.T0) return null; const k = a.t / p.T0; return { ...air, phase: k, floor: 3, yaw: p.yaw(), pitch: -.35 * (1 - smooth(0, .3, k)) + .2 * smooth(.2, .5, k) * (1 - smooth(.6, .95, k)), moveClip: 'dodgeMove_eastWall', movePhase: k, quick: 30 }; }   // 駆け上がる間は、ゲームの壁走りの絵
    if (a.id === 'kick') return { ...air, floor: u > .72 ? 14.38 : 3, yaw: p.yaw(a.t), pitch: .5 * (1 - smooth(0, .3, u)) + TURN * smooth(.16, .86, u), moveClip: 'dodgeMove_eastKick', movePhase: u, quick: 34 };
    if (a.id === 'leap' || a.id === 'drop') { const k = a.id === 'leap' ? p.seg(a.t) : [a.t < p.T0 ? 0 : 1, 0]; air.floor = a.id === 'leap' ? (k[0] < 1 ? 8 : 5.5) : (k[0] ? 7 : 12); if (!k[0]) air.air = false;
      return { ...air, yaw: p.yaw(a.t), pitch: a.id === 'leap' ? (k[0] === 1 ? .16 * Math.sin(PI * k[1]) : 0) : .3 * smooth(.2, .8, u), moveClip: 'dodgeMove_' + (a.id === 'leap' ? 'eastLeap' : 'eastDrop'), movePhase: p.clipAt(a.t), quick: 34 }; }
    if (a.id === 'aerial') { const [k, q] = p.seg(a.t); air.floor = k < 2 ? p.at(0)[1] : k < 4 || q < .75 ? 11.9 : 14.6; if (k === 0) air.air = false;
      const pitch = k === 0 ? (p.roll ? TURN * smooth(.05, .92, q) : 0) : k === 1 ? .2 * Math.sin(PI * q) - .22 * smooth(.6, 1, q) : k === 2 ? -.22 : k === 3 ? mix(-.22, 1.5, smooth(.2, 1, q)) : mix(1.5, TURN, smooth(0, .95, q));
      return { ...air, yaw: p.yaw(), pitch, moveClip: 'dodgeMove_lineWall', movePhase: p.clipAt(a.t), quick: 34 }; }
    if (a.id === 'whirl') { const f = clamp(a.t / p.T1), k = clamp((a.t - p.T1) / (p.T - p.T1)); air.floor = POLE.y0; return { ...air, yaw: p.yaw(a.t), pitch: .22 * Math.sin(PI * f) * (1 - k) - .3 * smooth(.3, 1, k), roll: -.62 * smooth(.75, 1, f) * (1 - smooth(.8, 1, k)), moveClip: 'dodgeMove_linePoleSwing', movePhase: f < 1 ? .4 * f : .4 + .6 * k }; }
    // 棟：側転（体の横へ 1 回転）→ 振り向いて後ろ手つき → 伸身の後方宙返り、最後に半ひねりで前を向く
    const [k, q] = p.at3(u), C = MOVES.tumble.clip, a1 = k > 0 ? 1 : q, a2 = k > 1 ? 1 : k ? q : 0, a3 = k > 1 ? q : 0; air.floor = 14.98 - .1 * smooth(.9, 1, u);
    return { ...air, yaw: PI / 2 + PI * smooth(.55, 1, a1), roll: -TURN * smooth(.04, .9, a1), pitch: -TURN * smooth(.02, .96, a2) - TURN * smooth(.05, .82, a3), twist: PI * smooth(.62, .97, a3), moveClip: 'dodgeMove_lineTumble', movePhase: mix(C[k], C[k + 1], q) };
  };
  // カメラ：技の間だけ横へ回り込む（操作する向き＝c.yaw は、直角に曲がる技だけが動かす）
  const ORBIT = { aerial: .34, whirl: 0, tumble: -.62, far: -.95, leap: -.5, drop: -.35, wall: 0, kick: 0 };
  // 棒を離した直後、カメラが今の棒の枠の中を通り抜けて画面が真っ黒になる（12/28 に連続コマで見つけた）。その間だけ、カメラのすぐ前 1.5 m までを描かない
  let near0 = 0; const lens = () => { const cam = root.__game?.debug?.camera, F = I()?.c.swingFlight; if (!cam) return; const on = !!F && F.age < .7 && (chain === 'e1' || chain === 'e2' || !!root.skyWallKicks?.loose) || S.active?.id === 'wall' && S.active.t < .6; if (on === !!near0) return; if (on) { near0 = cam.userData.skyNear || cam.near; cam.near = 1.5; } else { cam.near = near0; near0 = 0; } cam.updateProjectionMatrix(); };
  let orbit = 0; S.orbit = dt => { if (EAST) lens(); const a = S.active, F = line()?.flight; let want = 0; if (a) want = ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .7; else if (F) want = ORBIT.far * smooth(.12, .4, F.t / F.T) * (1 - smooth(.66, .97, F.t / F.T)); orbit += (want - orbit) * (1 - Math.exp(-dt * 9)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  // 登る道の技の間は、上半身で追手を狙わない（狙うと体がねじれて、飛ぶ形が崩れて見えた）
  Object.defineProperty(S, 'steady', { get: () => EAST && (!!S.active || !!I()?.c.swingFlight && (chain === 'e1' || chain === 'e2')) });
  S.near = () => S.active ? (S.active.id === 'whirl' ? .25 : S.active.id === 'tumble' ? .2 : .1) : 0;
})(typeof window !== 'undefined' ? window : globalThis);
