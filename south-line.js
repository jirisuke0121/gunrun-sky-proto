// 南回り（旧市街、2026-12-29、docs/SOUTH_LINE_2026-12-29.md）。12/30 から既定（?south=0 で前、RULE）。技は 1 つずつ独立：着いたら操作が戻り、次も自分で押す。
// 1 回め（跳び移り 13 か所）を見た本人「ただ飛び移ってるだけで面白みはないよね」→ 町と追手が動く大きな場面 3 つに作り直した（本人「そうして」）：
//   中央屋上の南の縁 → 南の角の鉄棒 → ① 洗濯ロープをつかむと柱が折れ、海の上を大きく弧を描いて振られる → ② 放り出された先の追手の肩を踏み、高い家の壁を登って棟へ
//   → 8 m 下の西の端の家へ飛び込む → ③ 荷揚げの綱の留め具を蹴ると、荷が落ちて、鐘楼の上まで打ち上がる → 町の上を長い綱で滑り降りて中央屋上。
//   床・壁は足さない。足した物（帆柱と洗濯ロープ・荷揚げの腕と荷・滑り降りる綱）は south-props.js（当たりなし）。線を先に決めた技（line-moves.js・wall-kicks.js・temple-ascent.js と同じ考え方）。
//   決まり（本人 12/29、つながる道の 16 章）：自分で押して決める。始められる pre 秒前から受ける・次の方へ倒している・早すぎる押しは空振り（低い音、miss 秒は出ない）。押さなければ、近くの床に残る。
//   決め技にする直し（12/29 深夜、本人「決め技としてちゃんと機能してるの？強制的になったりしない？」）：通し始めは縁の近く（solo）だけ・ロープを離す時と肩を踏む時は、縮む輪が重なる瞬間（JUST）で決まる。
//   早い・遅いは手前の屋根や床に転がり、そこでは噛まれる（open）。滑り降りる綱は、いつ押してもその場で飛び降りられる（tobiori）。
//   回るのは「蹴る・手をつく・棒と綱の勢い」と、高い所からの飛び降りだけ。横のひねりは無し。
(root => {
  const PI = Math.PI, TURN = PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [0, 1, 2].map(i => mix(a[i], b[i], t));
  const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), turn = (a, b, t) => a + near(a, b) * t, flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]), face = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const arc = (a, b, T, g) => { const up = (b[1] - a[1] + g * T * T / 2) / T; return t => [mix(a[0], b[0], t / T), a[1] + up * t - g * t * t / 2, mix(a[2], b[2], t / T)]; };
  const segs = list => { const at = [0]; for (const s of list) at.push(at.at(-1) + s); return { T: at.at(-1), at0: at, seg: t => { for (let k = 0; k < list.length; k++) if (t < at[k + 1] || k === list.length - 1) return [k, clamp((t - at[k]) / Math.max(1e-4, list[k]))]; } }; };
  const W = -PI / 2, E = PI / 2, N = PI, SOUTH = 0;   // 体の向き（西・東・北・南）
  const HIP = .92, REACH = 1.6;   // 足元から腰・腰から握った手（human-dodge.js の furi・age・sube の手の高さと同じ）
  const sub = (a, b) => a.map((v, i) => v - b[i]), len = v => Math.hypot(...v), bez = (a, b, c, u) => [0, 1, 2].map(i => (1 - u) ** 2 * a[i] + 2 * u * (1 - u) * b[i] + u * u * c[i]);
  // ① 洗濯ロープ：帆柱の先 top から、屋根の柱 pole まで斜めに張ってある。grab をつかむと柱が折れ、top を支点に振られる（握った手は、いつも支点から同じ長さ）
  const LINE = Object.freeze({ foot: [-36.25, 5, 17.3], top: [-36.25, 16.4, 17.3], pole: [-25.9, 4.6, 17.25], poleTop: 7.35, grab: [-26.6, 7.16, 17.4], end: [-44.6, 18.3], bulge: 4.2, v: 8.8 });
  const swing = (() => { const P = LINE.top, L = len(sub(LINE.grab, P)), hand = u => { const x = mix(LINE.grab[0], LINE.end[0], u), z = mix(LINE.grab[2], LINE.end[1], u) + LINE.bulge * Math.sin(PI * u) ** .9; return [x, P[1] - Math.sqrt(L * L - (x - P[0]) ** 2 - (z - P[2]) ** 2), z]; };
    const tab = [[0, 0]]; let t = 0, a = hand(0); for (let i = 1; i <= 160; i++) { const b = hand(i / 160), v = Math.sqrt(Math.max(30, LINE.v ** 2 + 40 * (LINE.grab[1] - (a[1] + b[1]) / 2))); t += len(sub(b, a)) / v; tab.push([t, i / 160]); a = b; }   // 速さは落ちた高さから
    const at = q => { let i = 1; while (i < 160 && tab[i][0] < q) i++; const [t0, u0] = tab[i - 1], [t1, u1] = tab[i]; return mix(u0, u1, clamp((q - t0) / (t1 - t0))); };
    const feet = u => { const h = hand(u), d = sub(h, P).map(v => v / L); return [h[0] + d[0] * REACH, h[1] + d[1] * REACH - HIP, h[2] + d[2] * REACH]; };
    const time = u => { let i = 1; while (i < 160 && tab[i][1] < u) i++; return tab[i][0]; };
    return { T: t, L, at, hand, feet, time }; })();
  // ② 踏み台の追手と、登る家（東西 −57.5〜−54・南の面 z 14・軒 11.7・棟 12.4）
  const FOE = Object.freeze({ at: [-54.95, 4.4, 15.55], shoulder: 1.46 }), TOWER = Object.freeze({ face: 14, eave: 11.68, ridge: 12.41, x0: -56.6, x1: -54.9, z: 13 });
  // ③ 荷揚げ：鐘楼（−66.5〜−64.5, −8〜−6）の先の腕から下がる綱。荷が落ちた分だけ上がる。滑り降りる綱は zip0 → zip1（どちらも足元の位置）
  const HOIST = Object.freeze({ x: -65.5, z: -4.75, arm: 20.95, low: 5.4, high: 15.6, load: [-63.75, 13.7, -4.75], zip0: [-63.8, 18, -5], zip1: [-7, 8.1, -4], cut: .895, hold: 1.25, deck: [-64.75, 16.6, -5.9] });
  const zipAt = u => mix3(HOIST.zip0, HOIST.zip1, u), ZIP = (() => { const L = len(sub(HOIST.zip1, HOIST.zip0)), u0 = .016, v0 = 10, v1 = 23, D = L * (.985 - u0), T = 2 * D / (v0 + v1), s = t => v0 * t + (v1 - v0) * t * t / (2 * T); let cut = 0; while (cut < T && u0 + s(cut) / L < HOIST.cut) cut += .005; return { L, T, cut, u: t => u0 + s(t) / L, start: zipAt(u0) }; })();
  const FREE = !/[?&]lineFree=0(&|$)/.test(root.location?.search || ''), FREE_LAND = FREE ? -14.4 : -17;   // 着いた所で、指を離したまま押しても次が出る（12/30、設計書 8 章。?lineFree=0 で前。つながる道と同じ切り替え）
  // zone [x0, z0, x1, z1, y]：始まりの床（also＝ほかの始められる床）。to：この点の方へ倒していれば出る（aim は内積の下限）
  const MOVES = Object.freeze({
    fuchi: { zone: [-7.6, 12.65, -.8, 14.65, 8], to: [-5.05, 17.4], aim: .7 },
    himo: { zone: [-26.5, 13.4, -22.5, 17.35, 4.6], also: [[-22.35, 13.1, -19.3, 17.8, 4.2], [-19.4, 16.6, FREE_LAND, 17.8, 4.2] /* 樽の南。鉄棒から着く所（x −15.3）まで：前は −17 からで、着く前に出た輪が着いた瞬間に消え、その間の押しがふつうのジャンプになった */], solo: [-26.5, 15.4, -23, 17.35, 4.6], to: [-30, 17.6], aim: .5 },
    kata: { zone: [-57.6, 14.1, -53.5, 17.95, 4.4], also: [[-52.2, 15.3, -47.7, 17.95, 5]], solo: [-57.4, 14.1, -53.9, 16.3, 4.4], to: [-56, 12.6], aim: .2 },
    tobikomi: { zone: [-57, 12.4, -54.4, 13.6, 12.3], also: [[-58.2, 12, -53.6, 14.3, 11.85]] /* 棟から斜面へずれた所 */, solo: [-57, 12.4, -54.4, 13.6, 12.3], to: [-66, 3.4], aim: .3 },
    tsuna: { zone: [-67, -8.4, -63.9, -5.4, 16.6], solo: [-67, -8.4, -63.9, -5.4, 16.6], to: [-58, -5], aim: .5 },
    tsuri: { zone: [-69.8, -.4, -64.3, 4.9, 4.4], also: [[-69, -6, -62.7, .2, 3]] /* 綱の真下の床。屋根から走り落ちた人も、跳べば届く */, solo: [-67.6, -.4, -64.3, 1.9, 4.4], to: [-65.5, -4.75], aim: .4 },
  });
  const ORDER = ['fuchi', 'bou1', 'himo', 'houri', 'kata', 'tobikomi', 'tsuri', 'ageru', 'tsuna', 'oriru'], AIR = { himo: 1, tsuri: 1, suberi: 1, houri: 1 };   // AIR：次の押しを、宙で受ける技
  // 押す瞬間で結果が変わる所。at＝ちょうどの時刻（技が始まってから）・from＝これより前の押しは空振り（まだ数えない）。前後 win 秒が決まり、それより早い・遅いは外れ
  const JUST = Object.freeze({ win: { easy: .2, normal: .16, hard: .13 }, sharp: .06, solo: .6, u: .92, from: .45, drop: .6, foot: .95, zip: .1, zipPre: .3 }), JUDGE = { himo: 'houri', houri: 'kata' };
  const BARS = Object.freeze({ 'oldtown-south-corner-bar': 'bou1' });
  function plan(id, from, g = 20, air = false) {
    const p = [from.x, from.y, from.z], M = MOVES[id], past = lip => air || !!M && (lip[0] - p[0]) * (M.to[0] - lip[0]) + (lip[2] - p[2]) * (M.to[1] - lip[2]) < 0, go = (lip, v) => past(lip) ? 0 : Math.max(.02, flat(p, lip) / v), off = lip => past(lip) ? p : lip;   // past：縁を出た直後・もう縁に立っている時の押し（走らずに、その場から）
    if (id === 'fuchi') {   // 縁を蹴って、下の鉄棒へ飛び降りる
      const lip = [clamp(mix(p[0], -4.4, .75), -6.2, -2), 8, 13.74], A = off(lip), G = [-5.02, 5.44, 17], T = Math.max(.56, flat(A, G) / 7.2), S = segs([go(lip, 8), T]), f = arc(A, G, T, g), y0 = face(p, lip), y1 = face(A, G);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : f(u * T); }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? y0 : turn(y1, W, smooth(.25, .9, u)); }, look: t => S.seg(t)[0] === 0 ? null : W, out: [-5.6, -2.2, .2] }; }
    if (id === 'bou1') { const to = [-15.3, 4.2, 17.1], T = Math.max(.7, flat(p, to) / 9.6), f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => W, look: () => W, land: true, speed: 8, dir: W }; }
    if (id === 'himo') {   // 洗濯ロープへ飛びつく → 柱が折れる → 海の上を振られる
      const low = p[1] < 4.4, z = clamp(p[2], 13.4, 17.2), e = [Math.min(p[0], -21.7), 4.2, z], h = [-23, 4.6, mix(z, 16.8, .6)], a = [Math.min(p[0], -24.9), 4.6, 16.95], G = swing.feet(0), S = segs([low ? go(e, 8) : 0, low ? .24 : 0, flat(low ? h : p, a) / 8, .24, swing.T]), f = arc(e, h, .24, g), k3 = arc(a, G, .24, g);
      const head = t => { const u = swing.at(clamp(t - S.at0[4], 0, swing.T)), a = swing.feet(Math.max(0, u - .02)), b = swing.feet(Math.min(1, u + .02)); return Math.atan2(b[0] - a[0], b[2] - a[2]); };
      return { id, ...S, ground: k => k === 0 || k === 2, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, e, u) : k === 1 ? f(u * .24) : k === 2 ? mix3(low ? h : p, a, u) : k === 3 ? k3(u * .24) : swing.feet(swing.at(u * swing.T)); },
        u: t => t < S.at0[4] ? -1 : swing.at(t - S.at0[4]), yaw: t => { const [k, u] = S.seg(t); return k < 3 ? W : k === 3 ? turn(W, head(S.at0[4]), u) : head(t); }, look: t => S.seg(t)[0] < 4 ? W : turn(W, head(t), .45), cut: S.at0[4] + swing.time(JUST.drop), just: S.at0[4] + swing.time(JUST.u), from: S.at0[4] + swing.time(JUST.from), then: 'ochi' }; }
    if (id === 'ochi') {   // 早い・遅い・離さなかった：届かず、手前の低い屋根へ転がり落ちる。起き上がるまで動けず、噛まれる
      const to = [clamp(p[0] - 3, -44.2, -42.4), 4.4, 16.9], T = Math.max(.6, flat(p, to) / 10), S = segs([T, .3, .42]), f = arc(p, to, T, g), end = [to[0] - .8, 4.4, 16.8];
      return { id, ...S, ground: k => k > 0, open: S.at0[1], at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * T) : k === 1 ? mix3(to, end, u) : end; }, yaw: () => W, look: () => W, land: true, speed: 0, dir: W }; }
    if (id === 'tobiori') { const v = 10.5; return { id, ...segs([.02]), ground: () => false, at: t => [p[0] + v * t, p[1] - .02 * t, p[2]], yaw: () => E, look: () => E, out: [v, 3.2, .4] }; }   // 滑り降りる途中で手を離す：後は、ふつうの跳びと同じ（向きを変えられる・当たりもある）
    if (id === 'houri') {   // 振れ切った所で離し、2 軒先まで放り出される。行き先は、待っている追手の肩。押さなければ、肩から滑り落ちて屋根に転がる
      const s = [FOE.at[0], FOE.at[1] + FOE.shoulder, FOE.at[2]], to = [-54.1, 4.4, 17.1], S = segs([JUST.foot, .2 + .32, .24, .4]), f = arc(p, s, .95, g), slip = arc(s, to, .32, g), h = t => t < .2 ? [s[0], s[1] - .1 * Math.sin(PI * t / .2), s[2]] : slip(t - .2) /* 肩の上でよろけてから滑る */, end = [-53.95, 4.4, 17.2];
      return { id, ...S, ground: k => k > 1, open: S.at0[2], just: JUST.foot, from: .3, at: t => { const [k, u] = S.seg(t); return k === 0 ? f(u * .95) : k === 1 ? h(u * .52) : k === 2 ? mix3(to, end, u) : end; }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? turn(face(p, s), N, smooth(.45, 1, u)) : N; }, look: t => { const [k, u] = S.seg(t); return k === 0 ? turn(W, N, smooth(.35, 1, u) * .85) : N; }, land: true, speed: 0, dir: N, cut: JUST.foot }; }
    if (id === 'kata') {   // 肩を踏んで跳び、壁を 1 歩（床からは 3 歩）、軒に両手を掛けて一息に棟へ
      const x = clamp(mix(p[0], -55.3, .7), -56.4, -54.7), z = TOWER.face + .42, step = p[1] > 5.3, w1 = [x, 7.95, z], w2 = [x, 8.4, z], H = [x, TOWER.eave - 2.16, TOWER.face + .46], R = [x, TOWER.ridge, TOWER.z], lip = [-51.2, 5, clamp(p[2], 16, 17.4)], hi = !step && p[0] > -52.6 && p[1] > 4.7, D = [x + .5, 4.4, 15.7], v0 = [x, 5.3, z], v1 = [x, 6.0, z], A = hi ? off(lip) : p;
      const pre = step ? [] : hi ? [go(lip, 8), Math.max(.46, flat(A, D) / 7.6), .15, .14, .24] : [Math.max(.02, flat(p, D) / 7.5), 0, .15, .14, .24], S = segs([...pre, .09, step ? .36 : .02, .12, .30, .08, .43, .16]), n = pre.length, f0 = hi ? arc(A, D, pre[1], g) : null, up1 = arc(v1, w1, .24, g), f1 = arc(step ? p : w1, w1, .36, g), f2 = arc(w2, H, .30, g);
      return { id, ...S, n, step, ground: k => !step && k === 0, at: t => { let [k, u] = S.seg(t); if (k < n) return k === 0 ? mix3(p, hi ? A : D, u) : k === 1 ? f0 ? f0(u * pre[1]) : D : k === 2 ? mix3(D, v0, u) : k === 3 ? mix3(v0, v1, u) : up1(u * .24); k -= n;
          return k === 0 ? step ? [p[0], p[1] - .16 * Math.sin(PI * u), p[2]] : w1 : k === 1 ? step ? f1(u * .36) : w1 : k === 2 ? mix3(w1, w2, u) : k === 3 ? f2(u * .30) : k === 4 ? H : k === 5 ? bez(H, [x, 12.3, TOWER.face + .62], R, u) : R; },
        yaw: t => { let [k, u] = S.seg(t); return !step && k < 2 ? face(p, D) : k - n < 6 ? N : turn(N, W - .55, smooth(0, 1, u)); }, look: t => { const [k, u] = S.seg(t); return k - n < 5 ? N : turn(N, W - .55, k - n === 5 ? .5 * u : .5 + .5 * u); }, land: true, speed: 0, dir: W }; }
    if (id === 'tobikomi') {   // 棟を 2 歩走り、8 m 下の家へ頭から飛び込んで前転
      const lip = [-56.75, 12.4, 13], A = off(lip), B = [-65.6, 4.4, 4.05], C = [-66.35, 4.4, 2.5], T = 1.24, S = segs([go(lip, 6), T, .32]), f = arc(A, B, T, g), y = face(A, B);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : mix3(B, C, u); }, yaw: t => { const [k, u] = S.seg(t); return k === 0 ? W : k === 1 ? y : turn(y, N, .8 * u); }, look: t => { const [k, u] = S.seg(t); return k === 0 ? null : k === 1 ? y : turn(y, N, u); }, land: true, speed: 5.5, dir: N }; }
    if (id === 'tsuri') {   // 縁から、荷揚げの綱へ飛びつく。留め具を蹴るまで hold 秒ぶら下がる（押さなければ、振れて屋根へ戻る）
      const lip = [clamp(mix(p[0], -65.6, .6), -67, -65.2), 4.4, .3], A = off(lip), G = [HOIST.x, HOIST.low, HOIST.z], T = Math.max(p[1] < 3.6 ? .62 : .5, flat(A, G) / 9.4), S = segs([go(lip, 8), T, HOIST.hold]), f = arc(A, G, T, g);
      return { id, ...S, ground: k => k === 0, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, lip, u) : k === 1 ? f(u * T) : [G[0], G[1] + .04 * Math.sin(u * 9), G[2] - .28 * Math.sin(u * PI * 1.6) * (1 - .5 * u)]; }, yaw: t => S.seg(t)[0] === 0 ? face(p, lip) : N, look: () => N, cut: S.at0[2], then: 'modoru' }; }
    if (id === 'modoru') { const to = [-65.8, 4.4, 1.3], T = .66, f = arc(p, to, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => N, look: () => N, land: true, speed: 0, dir: N }; }
    if (id === 'ageru') {   // 留め具を蹴る → 荷が落ちて真上へ → 綱を放して 1 回転し、鐘楼の足場に立つ。ここで操作が戻る（滑り降りる綱は、別の技。押した時だけ）
      const Q = [HOIST.x, p[1], HOIST.z], Z = [HOIST.x, HOIST.high, HOIST.z], D = HOIST.deck, S = segs([.16, .86, .66, .16]), f = arc(Z, D, .66, g), rise = u => mix(u, u * u, .4);
      return { id, ...S, ground: k => k === 3, at: t => { const [k, u] = S.seg(t); return k === 0 ? mix3(p, Q, u) : k === 1 ? mix3(Q, Z, rise(u)) : k === 2 ? f(u * .66) : D; }, drop: t => { const [k, u] = S.seg(t); return k === 0 ? 0 : k === 1 ? rise(u) : 1; }, yaw: t => { const [k, u] = S.seg(t); return k < 2 ? N : k === 2 ? turn(N, E, smooth(0, .8, u)) : E; }, look: t => { const [k, u] = S.seg(t); return k === 0 ? turn(N, E, .25 * u) : k === 1 ? turn(N, E, .25 + .75 * smooth(0, .42, u)) : E; } /* 上がりながら東を向く：カメラが鐘楼の足場の穴を通り、町が開けて見える */, land: true, speed: 0, dir: E }; }
    if (id === 'tsuna') { const Z = ZIP.start, T = Math.max(.42, flat(p, Z) / 5), f = arc(p, Z, T, g); return { id, ...segs([T]), ground: () => false, at: t => f(Math.min(t, T)), yaw: () => E, look: () => E, then: 'suberi' }; }   // 足場から、滑り降りる綱の取っ手へ
    if (id === 'suberi') { const S = segs([ZIP.T]); return { id, ...S, ground: () => false, at: t => zipAt(ZIP.u(clamp(t, 0, ZIP.T))), yaw: () => E, look: () => E, cut: ZIP.cut, land: true, speed: 7, dir: E }; }   // 町の上を滑り降りる。終わりまで乗れば、そのまま足が着く
    if (id === 'oriru') { const to = [-4.4, 8, -1.8], T = Math.max(.74, flat(p, to) / 12), f = arc(p, to, T, g); return { id, ...segs([T, .26]), ground: k => k === 1, at: t => t < T ? f(t) : mix3(to, [-2.6, 8, -1.5], clamp((t - T) / .26)), yaw: () => E, look: () => E, land: true, speed: 8, dir: E - .25 }; }
    return null;
  }
  const HAND = Object.freeze({ pre: .3, miss: .35, hold: .9, wide: {} }), pre = id => HAND.wide[id] ?? HAND.pre, AGAIN = 90;
  const api = { MOVES, ORDER, BARS, LINE, FOE, TOWER, HOIST, ZIP, HAND, AGAIN, JUST, JUDGE, HIP, REACH, swing, zipAt, plan };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const q = root.location?.search || '', on = new URLSearchParams(q).get('south') !== '0' && !!root.SKY_TOWN_LINE?.on && !!root.SKY_WALL_KICKS?.on && !root.SKY_CANYON_MAP && !/[?&](roofs|ropes)=/.test(q);
  root.SKY_SOUTH = Object.freeze({ on, ...api }); if (!on) return;

  const S = root.skySouthLine = root.skySouth = { ...api, on, active: null, queued: null, ready: false, guarding: false, foe: null, ringAt: null, stats: { early: 0, away: 0, sharp: 0, missed: 0, tobiori: 0 } };
  for (const id of ORDER) S.stats[id] = 0;
  const I = () => root.__skyInternals, kicks = root.skyWallKicks, stick = () => root.skyTownLine?.stick;
  // 続けて来た技の着地では、指を離していても次を受ける（つながる道と同じ切り替え ?lineFree=0。本人の実機：荷揚げで足場に立って 0.3 秒後の押しが、ふつうのジャンプになって 13 m 落ちた。離していると、着く前に出ていた輪も着いた瞬間に消えていた）
  S.free = FREE;
  let prevT = 0, chain = null, idle = 0, held = null, lock = 0;
  const BAR = () => { const a = root.skySwing?.active, id = a && a.direction[0] < -.9 && BARS[a.bar.id]; return id ? { a, id } : null; };   // 西へ振れている間だけ
  const aims = (c, id) => { if (id === 'tsuri' && c.pos.y < 3.6) return true; const M = MOVES[id], x = M.to[0] - c.pos.x, z = M.to[1] - c.pos.z, l = Math.hypot(x, z) || 1, w = stick(), v = Math.hypot(c.vel.x, c.vel.z), aim = chain ? M.aim : Math.max(M.aim, JUST.solo); return w ? (w[0] * x + w[1] * z) / l > aim : v > 2.5 ? (c.vel.x * x + c.vel.z * z) / l > aim * v : FREE && !!chain && after(chain) === id; };   // 止まって着いた人が、まだ指を離しているのは「別の方」ではない（12/30、設計書 8 章）
  const lip = c => !c.onGround && c.state === 'normal' && !c.swingFlight && c.vel.y > -4 && (c.airT ?? 1) < .22;   // 縁を出た直後（走るだけの跳びの出始めも）
  const zones = id => !chain && MOVES[id].solo ? [MOVES[id].solo] : [MOVES[id].zone, ...MOVES[id].also || []], ready = id => id === 'himo' ? S.props?.line?.mode !== 'ride' && S.props?.line?.mode !== 'loose' : id === 'tsuri' ? (S.props?.load?.mode ?? 'rest') === 'rest' : true;   // 通し始めは狭く（ふつうの跳びを取らない）。折れた柱・落ちた荷では始められない
  const inZone = (c, id, e = 0) => ready(id) && zones(id).some(Z => c.pos.x > Z[0] - e && c.pos.z > Z[1] - e && c.pos.x < Z[2] + e && c.pos.z < Z[3] + e && Math.abs(c.pos.y - Z[4]) < (e ? 1.2 : .35));
  const after = id => ORDER[ORDER.indexOf(id) + 1] || null;
  // 同じ道を続けて回れないように：荷揚げで上がったら AGAIN 秒は輪を出さない（ふつうの跳び・鉄棒・綱は今までどおり）。始めた回は最後まで出す
  let used = {}; S.barred = id => (I()?.z.t ?? 0) - (used[id] ?? -1e9) < AGAIN; Object.defineProperty(S, 'last', { get: () => Math.max(-1e9, ...Object.values(used)), set: () => { used = {}; } });
  S.canStart = id => ready(id) && !S.barred(id);   // 入口の印（trick-guide.js）
  function next(c) {
    const a = S.active; if (a) { if (a.missed || a.p.just != null && a.t > a.p.just + win()) return null; const n = after(a.id); return a.id === 'houri' ? S.foe ? n : null /* 踏む相手がいなければ、屋根に着いてから壁へ */ : AIR[a.id] ? a.id === 'suberi' ? 'oriru' : n : MOVES[n] && !S.barred(n) ? n : null; }
    const b = BAR(); if (b) { const L = kicks.list?.alley; if (L && kicks.leans?.(L, b.a.direction) && !kicks.barred('alley')) return null; const w = stick(); if (w && !b.a.want && w[0] * b.a.direction[0] + w[1] * b.a.direction[1] < .8) return null; /* 37° より横へ倒していれば、ふつうに離す */ return b.a.want ? after(b.id) : b.id; }   // 路地の壁の側へ倒していれば、今ある壁蹴り（wall-kicks.js）が先
    if (c.state !== 'normal') return null;
    const e = lip(c) ? 1 : 0; if (c.onGround || e) for (const id in MOVES) if (!S.barred(id) && inZone(c, id, e) && !(e && (id === 'himo' || id === 'kata')) && aims(c, id)) return id;
    return null;
  }
  const win = () => JUST.win[root.skyChallenge?.id] ?? JUST.win.hard;
  // 始められるまでの秒（0＝今）。cut：技の途中でも、ここからは次へ移れる
  const due = id => { const a = S.active, c = I().c; if (a) return Math.max(0, (a.p.cut ?? a.p.T + (a.id === 'bou1' ? .05 : 0)) - a.t); return BAR() || c.onGround || lip(c) ? 0 : .02; };
  S.next = () => { const c = I()?.c; if (!c || root.skyBite?.locked || root.skyLineMoves?.active || kicks.active || root.skyTownLine?.flight) return null; if (!S.active && !S.queued && c.onGround && !chain && root.skyParry?.takes) return null; return next(c); };   // かわしの合図は、床にいて何も押していない時だけ先
  // 縮む輪（gap-show.js）：重なった時がちょうど。外したら灰色になる
  let shot = null;
  S.cue = () => { const g = I(), a = S.active, c = g?.c; if (!a || !c || g.modeRef() !== 'play') return null; const j = a.p.just, id = JUDGE[a.id];
    if (a.id === 'suberi') { const wait = ZIP.cut + JUST.zip - a.t; if (wait > 1) return null; if (shot?.a !== a) shot = { a, path: trace('oriru', zipAt(HOIST.cut)) }; return { id: 'oriru', at: [c.pos.x, c.pos.y + HIP + REACH - .1, c.pos.z], hand: true, wait: Math.max(0, wait), got: !!S.queued, off: false, path: shot.path }; }
    if (j == null || !id || a.id === 'houri' && !S.foe) return null; if (a.t > j + win() + (a.missed ? .1 : 0)) return null; if (shot?.a !== a) shot = { a, path: id === 'houri' ? trace('houri', swing.feet(JUST.u), .95) : trace('kata', [FOE.at[0], FOE.at[1] + FOE.shoulder, FOE.at[2]]) };
    return { id, at: id === 'kata' ? [FOE.at[0], FOE.at[1] + 1.75, FOE.at[2]] : [c.pos.x, c.pos.y + HIP + REACH - .1, c.pos.z], hand: true, big: id === 'kata' ? 1.45 : 1 /* 肩の輪は遠く、追手の体に紛れて小さかった */, wait: Math.max(0, j - a.t), got: S.queued === id, off: !!a.missed, path: shot.path }; };
  const trace = (id, [x, y, z], T) => { const p = plan(id, { x, y, z }, I().U.gravity, true), n = 18; T ??= p.T; return Array.from({ length: n + 1 }, (_, i) => p.at(Math.min(p.T - 1e-6, T * i / n))); };
  // 判定：a＝今の技。ちょうど→次へ・早い→外れ（手前に落ちる）・まだ遠い→空振り
  function judge(a, id, g) { const d = a.t - a.p.just; if (a.missed) return; if (a.t < a.p.from) { S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); return; }
    if (Math.abs(d) <= win()) { S.queued = id; if (Math.abs(d) <= JUST.sharp) { S.stats.sharp++; a.sharp = true; root.skyFlow?.addLink?.('line'); g.Mn?.(.22, 3400, 1.1, .3, 'bandpass'); puff(g.c, 18, 3, 1); } }
    else { a.missed = true; S.stats.missed++; g.Mn?.(.2, 190, .9, .5, 'lowpass'); } }
  const puff = (c, n, v, y = .06) => I().ur?.(c.pos.x, c.pos.y + y, c.pos.z, n, 'dust', v, .6);
  const hit = () => { root.skyFlow?.addLink?.('line'); I().Mn?.(.3, 2100, .8, .32, 'bandpass'); };   // 決まった音（続けるほど上がる）と風を切る音：普段の決め技と同じ
  const count = id => { S.stats[id]++; const st = root.__game?.stats; if (st) { st.jumps = (st.jumps || 0) + 1; st.lineMoves = (st.lineMoves || 0) + 1; } root.skyTelemetryProbe?.jumpAccepted?.(I().z.t, 'south_' + id); };
  function begin(id, c) {
    const p = plan(id, c.pos, I().U.gravity, !c.onGround); S.active = { id, k: 'south', p, t: 0, seg: -1 }; S.queued = null; idle = 0; if (ORDER.includes(id)) chain = id; if (ORDER.includes(id) && id !== 'bou1') { count(id); hit(); I().Tt?.jump?.(); } root.skyLandingRoll?.cancel?.();
    { const t = I().z.t; if (id === 'modoru') used.tsuri = t - AGAIN + 8; else if (id === 'ageru') used.tsuri = used.ageru = t; else if (MOVES[id] && id !== 'tsuri') used[id] = t; }   // 使った技は AGAIN 秒休む。留め具を蹴らずに戻ったら 8 秒でやり直せる
    if (id === 'suberi') { I().Tt?.wall?.(); I().Mn?.(ZIP.cut, 900, .5, .22, 'bandpass'); } if (id === 'himo') callFoe(); if (id === 'kata' && p.step) tread(c); if (id === 'tobikomi' || id === 'ochi') dropFoe(); if (id === 'ochi' || id === 'tobiori') chain = null;   // 外したら、続きの輪は出ない：待っている追手をよけて、家の壁の前まで行けばやり直せる
    c.jumpBuf = 0; c.coyote = 0; c.state = 'normal'; c.h = 1.75; c.slideBuf = 0; c.crouchPressed = false; c.swingFlight = null; S.props?.begin?.(id);
  }
  // 踏み台：ロープをつかむ時に、行き先の屋根へ追手を 1 体（数は増やさない。chase-pack.js と同じ口）。人が来るまで、その場で待つ
  function callFoe() {
    const g = root.__game, [x, y, z] = FOE.at; S.foe = null; if (!g || root.skyZombieSearch?.suppressSpawns?.()) return; const had = new Set(g.zombies); let ok = root.skyCampRush?.dropAt?.(g, [{ n: { x, y, z } }]), e = ok ? g.zombies.find(k => !had.has(k) && !k.dead) : null;
    if (!e) { const c = g.P; let fd = 12; for (const k of g.zombies) { if (k.dead || k.remove || k.boss || k.stalker || k.act || k.fall || k.rise || k.dog) continue; const d = Math.hypot(k.pos.x - c.pos.x, k.pos.z - c.pos.z); if (d > fd) { fd = d; e = k; } } }   // 上限いっぱい：いちばん遠い 1 体を移す
    if (!e) return; e.noDog = true; e.spawnT = 0; e.fall = e.act = e.rise = null; e.pos.set(x, y + .01, z); e.vel.x = e.vel.z = 0; e.keep = I().z.t + 5; S.foe = { e, t: I().z.t, r: e.r, h: e.h }; e.r = .02; e.h = 1.2; }   // r：肩に乗る間、体どうしの押し合いで人がずれないように細くする
  function dropFoe() { const F = S.foe; if (F) { F.e.r = F.r; F.e.h = F.h; } S.foe = null; }
  function holdFoe(c) { const F = S.foe; if (!F) return; const e = F.e; if (e.dead || e.remove || I().z.t - F.t > 7 || F.done && I().z.t - F.done > .5) { dropFoe(); return; } if (F.done) return; e.act = null; e.atkT = 0; e.vel.x = e.vel.z = 0; e.pos.set(FOE.at[0], FOE.at[1] + .01, FOE.at[2]); e.yaw = Math.atan2(e.pos.x - c.pos.x, e.pos.z - c.pos.z); }
  function tread(c) { const F = S.foe; if (!F) return; F.done = I().z.t || .01; const e = F.e, dir = { x: .5, z: 1 }; e.stun = Math.max(e.stun || 0, 2.4); e.atkT = 0; root.skyDodgeShow?.react?.(e, 'sinkDown', 2.2, dir); root.skyDodgeShow?.impact?.('stomp', 1); I().Tt?.groan?.(.9, 0, false);
    for (const k of root.__game.zombies) if (k !== e && !k.dead && !k.act && !k.boss && !k.stalker && Math.hypot(k.pos.x - e.pos.x, k.pos.z - e.pos.z) < 3 && Math.abs(k.pos.y - e.pos.y) < 1) { k.stun = Math.max(k.stun || 0, 1.8); root.skyDodgeShow?.react?.(k, 'down', 1.7, dir, .25); } }   // 後ろの追手も巻き込んで倒れる
  // 触れる瞬間の手応え [音の強さ, 揺れ, 粉]
  const TOUCH = { fuchi: { 1: [4, 0, 8] }, himo: { 1: [3, 0, 6], 3: [4, 0, 8], 4: [9, .3, 16] }, ochi: { 1: [11, .4, 26] }, houri: { 1: [4, .1, 6], 2: [9, .24, 18] }, kata: { 0: [9, .3, 10], 2: [6, .1, 8], 3: [6, .1, 6], 5: [6, .12, 8], 6: [6, .1, 8] }, tobikomi: { 1: [5, 0, 10], 2: [11, .34, 28] }, tsuri: { 1: [4, 0, 8], 2: [6, .14, 0] }, ageru: { 1: [10, .3, 14], 2: [6, .2, 0], 3: [9, .24, 14] }, oriru: { 1: [9, .24, 22] } };
  function touch(a, k, c) { S.props?.touch?.(a.id, k); if (a.id === 'kata') { k -= a.p.n; if (k < 0) k = a.p.n + k > 1 ? 2 : -1; } const f = TOUCH[a.id]?.[k]; if (!f) return; I().Tt?.land?.(f[0]); if (f[1]) c.shake = Math.max(c.shake || 0, f[1]); if (f[2]) puff(c, f[2], 1.4 + f[0] * .15, a.id === 'kata' && k > 3 ? 1.2 : .06); if (a.id === 'kata' && (k === 2 || k === 3)) I().Tt?.wall?.(); if (a.id === 'himo' && k === 4 || a.id === 'ageru' && k > 0) g_whoosh(a.id === 'ageru' ? .8 : 1); }
  const g_whoosh = d => I().Mn?.(d, 1500, .7, .34, 'bandpass');
  function end(c, a) {
    const p = a.p; S.active = null; S.guarding = false; c.state = 'normal'; S.props?.end?.(a.id);
    if (!p.land && !p.then && a.id === 'tobiori') { c.onGround = false; c.airT = .3; c.catchCD = 0; c.vel.set(...p.out); c.jumpBuf = 0; c.coyote = 0; return; }
    if (a.id === 'houri') chain = null;
    if (p.then) { c.pos.set(...p.at(p.T)); c.onGround = false; begin(p.then, c); return; }
    if (!p.land) { c.onGround = false; c.airT = 0; c.catchCD = 0; c.vel.set(...p.out); c.jumpBuf = 0; return; }
    c.onGround = true; c.vel.set(Math.sin(p.dir) * p.speed, 0, Math.cos(p.dir) * p.speed); I().Tt?.land?.(6); puff(c, 14, 2.2); c.shake = Math.max(c.shake || 0, .14);
    if (a.id === 'oriru') { chain = null; const V = root.skyFlowVault; if (V?.RUSH) V.rush = V.RUSH; }   // 最後まで行ったら、普段の決め技と同じ勢い
    if (a.id === 'suberi') chain = null;
  }
  // 毎歩。真を返したら、その歩の人の動きはここで済んでいる
  const exposed = a => a.p.open != null && a.t >= a.p.open;   // 転がった後は、技の途中でも噛まれる
  S.step = dt => {
    const g = I(); if (!g) return false; const { c, z } = g, t = z.t;
    if (g.modeRef() !== 'play' || z.over || t < prevT || root.skyBite?.locked && !(S.active && !exposed(S.active))) { if (t < prevT) used = {}; S.active = S.queued = null; chain = null; S.ready = S.guarding = false; dropFoe(); S.ringAt = null; if (t < prevT || z.over || !/play|pause/.test(g.modeRef())) S.props?.reset?.(); held = null; prevT = t; return false; } prevT = t;
    if (!S.active && chain && c.onGround && c.state === 'normal') { idle += dt; if (idle > HAND.hold * 1.6) { chain = null; S.queued = null; } } else idle = 0;
    holdFoe(c); const b = BAR();
    const id = S.next();
    // 鉄棒：この道の輪が出ている間は、早い押しを覚えて振れ切る所で離す。離したら、決めた線で次の床へ
    if (b) { if (held?.a !== b.a) held = { a: b.a, id: b.id, plain: b.a.bar, late: { ...b.a.bar, late: .78, fly: 'glide' } }; if (!b.a.want) { held.mine = id === b.id; if (b.a.bar === held.plain || b.a.bar === held.late) b.a.bar = held.mine ? held.late : held.plain; } if (held.mine) chain = b.id; }
    if (c.jumpBuf > 0 && S.active?.p.just != null) { if (id || S.active.missed) { if (id) judge(S.active, id, g); c.jumpBuf = 0; } }
    else if (c.jumpBuf > 0 && S.active?.id === 'suberi' && S.active.t < ZIP.cut - JUST.zipPre) { if (S.active.t > .35) { const was = S.active; S.active = null; S.props?.end?.(was.id); S.stats.tobiori++; hit(); begin('tobiori', c); } c.jumpBuf = 0; }
    else if (c.jumpBuf > 0 && id) {
      if (S.queued !== id && (due(id) > pre(id) || lock > g.ceRef())) { lock = g.ceRef() + HAND.miss; S.stats.early++; g.Mn?.(.09, 260, .9, .3, 'lowpass'); if (!c.onGround || S.active) c.jumpBuf = 0; }   // 早すぎ・連打は空振り
      else { S.queued = id; c.jumpBuf = 0; } }
    { const a = S.active; if (a?.id === 'himo' && a.missed && a.t >= a.p.cut) { S.active = null; S.props?.end?.('himo'); begin('ochi', c); } }   // 早すぎた：手が滑って、そこで落ちる
    if (S.queued && id !== S.queued && !(S.active && JUDGE[S.active.id] === S.queued)) S.queued = null;
    { const a = S.active, j = a?.p.just; S.ready = !!id && S.queued !== id && (j != null ? Math.abs(a.t - j) <= win() : a?.id === 'suberi' ? a.t > .35 : !(due(id) > pre(id) || lock > g.ceRef())); }
    S.ringAt = !id ? null : id === 'kata' && S.active?.id === 'houri' && S.foe ? [FOE.at[0], FOE.at[1] + 1.75, FOE.at[2]] : S.active && AIR[S.active.id] && S.active.id !== 'houri' ? [c.pos.x, c.pos.y + HIP + REACH - .1, c.pos.z] : null;   // 輪の場所：ぶら下がる間は手のまわり・肩を踏む時は追手の頭
    if (S.queued && S.active && S.active.p.cut != null && S.active.t >= (S.active.id === 'himo' ? S.active.p.just - JUST.sharp : S.active.p.cut)) { const was = S.active; S.active = null; S.props?.end?.(was.id); begin(S.queued, c); S.ready = false; }
    if (S.queued && !S.active) {
      if (b && S.queued === b.id) { if (!b.a.want) { count(b.id); hit(); } root.skySwing.press(); S.queued = null; S.ready = false; }
      else if (MOVES[S.queued] && (c.onGround || lip(c)) && c.state === 'normal') { if (aims(c, S.queued)) begin(S.queued, c); else { S.queued = null; S.stats.away++; if (c.onGround) c.jumpBuf = g.U.jumpBuffer || .15; } S.ready = false; } }
    if (held && !b) { const F = c.swingFlight; if (held.mine && held.a.want !== false && !S.active && F && F.age < .1 && c.vel.x < -3) begin(held.id, c); held = null; }
    const a = S.active; if (!a) return false;
    const was = a.p.at(a.t); a.t += dt; const over = a.t >= a.p.T, now = Math.min(a.t, a.p.T - 1e-6), v = a.p.at(now), [k] = a.p.seg(now); if (k !== a.seg) { a.seg = k; touch(a, k, c); }
    if (a.p.ground(k)) { const y = root.__game?.st?.(v[0], v[2]).filter(q => q < c.pos.y + .6).sort((m, n) => n - m)[0]; if (y != null && y > c.pos.y - 1) v[1] = Math.max(y, c.pos.y - 7 * dt); }   // 走る間は、本当の床の上
    c.pos.set(...v); if (!over) c.vel.set((v[0] - was[0]) / dt, (v[1] - was[1]) / dt, (v[2] - was[2]) / dt); c.onGround = a.p.ground(k); c.state = 'normal'; c.jumpBuf = 0; c.coyote = 0; c.crouchPressed = false; c.hookPressed = false; if (c.onGround) c.lastGround?.copy?.(c.pos);
    S.guarding = !exposed(a); if (S.guarding) c.invuln = Math.max(c.invuln || 0, g.ceRef() + .12); else if (a.id === 'houri' && S.foe && !S.foe.done) { S.foe.e.stun = Math.max(S.foe.e.stun || 0, .35); dropFoe(); }   // 踏み損ねた追手は、すぐ横で立ち直る
    { const l = a.p.look(now); if (l != null) { const to = l + PI, w = 6.5 * dt; c.yaw += clamp(near(c.yaw, to), -w, w); const view = root.skyFollowCamera?.touchDevice && root.skyFollowCamera.view; if (view && view !== c) view.yaw += clamp(near(view.yaw, to), -w, w); } }   // 曲がる技は、スマホの追いかけるカメラも一緒に
    if (over) end(c, a);
    return true;
  };
  // ── 絵 ── 進みは human-dodge.js の south* と合わせてある
  const CLIP = { fuchi: ['eastDrop', [0, .1, 1]], bou1: ['kickOff', [0, 1]], himo: ['southFuri', [0, 0, 0, 0, 0, 1]], ochi: ['kickLeap', [.3, .62, .9, 1]], tobiori: ['southStep', [.1, .2]], houri: ['lineFlyaway', [0, .92, .98, 1, 1]], tobikomi: ['kickLeap', [0, .02, .62, 1]], tsuri: ['lineToBar', [0, .3, 1, 1]], modoru: ['southStep', [.1, 1]], ageru: ['southAge', [0, .14, .58, .9, .9]], tsuna: ['lineToBar', [.1, 1]], suberi: ['southSube', [0, 1]], oriru: ['gapFlip', [.04, .74, 1]] };
  const KATA = [0, .06, .30, .38, .56, .62, .88, 1], FLOOR = [[0, 0], [.1, .24], [.18, .30], [.30, .38], [.38, .30]];
  S.pose = () => {
    const c = I()?.c, a = S.active; if (!c || !a) return null; const p = a.p, t = Math.min(a.t, p.T - 1e-6), [k, u] = p.seg(t); if (p.ground(k) && k < p.at0.length - 2 && a.id !== 'houri' && a.id !== 'ochi') return null;   // 走る間は、ふつうの走りの絵
    const end = p.at(p.T)[1], base = { leap: true, kind: 'line', just: 'south', twist: 0, roll: 0, pitch: 0, clip: 0, hold: 1, style: null, mirror: 1, quick: 32, needs: true, phase: t / p.T, hip: c.pos.y + HIP, floor: c.pos.y - 9, low: c.pos.y, air: true, up: true, yaw: p.yaw(t) }, clip = (n, v, q) => { base.moveClip = 'dodgeMove_' + n; base.movePhase = v; if (q) base.quick = q; };
    if (a.id === 'kata') { const n = p.n, i = k - n; if (i < 0) { const F = FLOOR[k]; clip(k === 1 ? 'southStep' : 'southKata', k === 1 ? u : mix(F[0], F[1], u), k === 1 ? 0 : 60); if (k > 1) base.pitch = -.08; return base; } clip('southKata', mix(KATA[i], KATA[i + 1], u), 60); base.pitch = i === 1 ? .2 * Math.sin(PI * u) : i === 2 || i === 3 ? -.08 : i === 5 ? .7 * Math.sin(PI * Math.min(1, u * 1.1)) : 0; if (i > 4 && u > .7 || i > 5) base.floor = end; if (i === 6) base.air = false; return base; }
    const [name, C] = CLIP[a.id]; clip(name, mix(C[k], C[k + 1], u), /south(Furi|Age|Sube)/.test(name) ? 60 : 0);
    if (a.id === 'fuchi') base.pitch = .3 * smooth(.2, .8, u);
    if (a.id === 'bou1') { base.pitch = -.3 * (1 - smooth(0, .4, u)); if (u > .8) base.floor = end; }
    if (a.id === 'himo') { if (k === 1) clip('southStep', mix(.04, 1, u)); else if (k === 3) { clip('lineToBar', mix(.3, 1, u)); base.pitch = lean(p, p.at0[4]).f * u; } else if (k === 4) { const L = lean(p, t); base.pitch = L.f; base.roll = L.s; } }
    if (a.id === 'modoru') { if (u > .7) base.floor = end; }
    if (a.id === 'ochi') { base.pitch = k === 0 ? 1.1 * u : k === 1 ? 1.1 + (TURN - 1.1) * smooth(0, .95, u) : TURN; if (k || u > .7) base.floor = end; if (k) base.air = false; }
    if (a.id === 'houri') { const f0 = lean(null, 0).f; if (k === 0) base.pitch = f0 - (TURN + f0) * smooth(.02, .88, u); else { clip('kickLeap', k === 1 ? mix(.4, .62, u) : k === 2 ? mix(.62, .9, u) : mix(.9, 1, u)); base.pitch = k === 1 ? 1.1 * smooth(.38, 1, u) : k === 2 ? 1.1 + (TURN - 1.1) * smooth(0, .95, u) : TURN; if (k > 1 || u > .6) base.floor = end; if (k > 1) base.air = false; } }   // 振れの勢いのまま、後ろへ 1 回転
    if (a.id === 'tobikomi') { base.pitch = k === 1 ? 1.75 * smooth(.08, .9, u) : 1.75 + (TURN - 1.75) * smooth(0, .95, u); if (k === 1 ? u > .88 : true) { base.floor = end; base.air = k === 1; } }
    if (a.id === 'tsuri') { if (k === 2) { clip('southAge', 0, 60); base.pitch = .16 * Math.sin(u * PI * 1.6); } else base.pitch = .32 * Math.sin(PI * u); }
    if (a.id === 'ageru') { base.pitch = k === 0 ? -.12 * Math.sin(PI * u) : k === 1 ? 0 : k === 2 ? TURN * smooth(.08, .84, u) : TURN; if (k > 1) clip('gapFlip', k === 2 ? mix(.04, .74, u) : mix(.74, 1, u)); if (k === 3 || k === 2 && u > .8) base.floor = end; if (k === 3) base.air = false; }
    if (a.id === 'tsuna') base.pitch = .26 * Math.sin(PI * u);
    if (a.id === 'suberi') { base.pitch = mix(-.05, -.42, smooth(0, .25, u)) * (1 - .4 * smooth(.8, 1, u)); base.roll = .05 * Math.sin(t * 5.2); if (u > .96) base.floor = 8; }
    if (a.id === 'oriru') { base.pitch = k === 0 ? TURN * smooth(.06, .84, u) - .3 * (1 - smooth(0, .2, u)) : TURN; if (k === 1 || u > .8) base.floor = end; if (k === 1) base.air = false; }
    return base;
  };
  // 体の軸を、握った手から支点への向きに合わせる：f＝進む向きの傾き・s＝横の傾き
  function lean(p, t) { const u = p ? Math.max(0, p.u(t)) : 1, h = swing.hand(u), y = p ? p.yaw(Math.max(t, p.at0[4])) : W, d = sub(LINE.top, h).map(v => v / swing.L), fx = Math.sin(y), fz = Math.cos(y); return { f: Math.asin(clamp(d[0] * fx + d[2] * fz, -.95, .95)), s: Math.asin(clamp(d[0] * fz - d[2] * fx, -.9, .9)) }; }
  const ORBIT = { fuchi: -.45, himo: -.7, houri: -.35, kata: .55, tobikomi: -.4, tsuri: .3, ageru: 0, suberi: .34, oriru: 0 }; let orbit = 0;
  S.orbit = dt => { const a = S.active, c = I()?.c, deck = c && (chain === 'bou1' || a?.id === 'himo' && a.p.seg(a.t)[0] < 3) && c.pos.x < -14 && c.pos.x > -25 && c.pos.z > 13 && Math.abs(c.pos.y - 4.3) < .7, want = deck ? -.42 /* 樽の看板が人に重ならないよう、海の側から見る */ : a && ORBIT[a.id] ? ORBIT[a.id] * Math.sin(PI * clamp(a.t / a.p.T)) ** .7 : 0; orbit += (want - orbit) * (1 - Math.exp(-dt * 6)); if (Math.abs(orbit) < .003 && !want) orbit = 0; return orbit; };
  const NEAR = { himo: .1, houri: .7, kata: .3, tobikomi: .8, tsuri: .2, ageru: -.5, tsuna: .8, suberi: .5, oriru: .2 }; S.near = () => { const a = S.active; return a ? a.id === 'ageru' && a.p.seg(a.t)[0] > 1 ? 1.4 : NEAR[a.id] ?? .1 : 0; };
  // 手を使う技の間は、銃をしまう（human-view.js）
  let busy = -9; Object.defineProperty(S, 'hands', { get: () => { const t = I()?.z.t ?? 0, a = S.active; if (a && !a.p.ground(Math.max(0, a.seg))) busy = t; return t >= busy && t - busy < .2; } });

  // 「壁を 1 回蹴る道」と同じ口へ一緒に出す：輪・追手の群れ・カメラ・噛まれない間・取っ手などは root.skyWallKicks を見ている（この道のためだけに、あちこちへ書き足さない）
  root.skyWallKicks = Object.create(kicks, {
    active: { get: () => S.active || kicks.active, set: v => { kicks.active = v; } }, last: { get: () => kicks.last, set: v => { kicks.last = v; } } /* 検査が書き換える */, ready: { get: () => S.ready || kicks.ready }, guarding: { get: () => S.guarding || kicks.guarding },
    next: { value: () => S.next() || kicks.next() }, pose: { value: () => S.active ? S.pose() : kicks.pose() }, orbit: { value: dt => S.orbit(dt) + kicks.orbit(dt) }, near: { value: () => S.active ? S.near() : kicks.near() } });
  addEventListener('load', () => { const tunnel = root.skyTowerTunnel ||= {}, inner = tunnel.step; tunnel.step = (dt, input) => { const moved = S.step(dt); S.props?.frame?.(dt); return moved || (inner ? inner(dt, input) : false); }; });
})(typeof window !== 'undefined' ? window : globalThis);
