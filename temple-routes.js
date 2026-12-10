// 寺の経路（2026-12-08、docs/TEMPLE_ROUTES_2026-12-08.md）。旧市街の「② ぶら下がる取っ手」（ledge-hang.js・zombie-hang.js、
// docs/FACADE_LINE_2026-12-08.md・docs/HANG_SITES_2026-12-08.md）を寺に持ち込む。
// 本人：「アサシンクリードの感じを出したい」「立体図で経路をデザインするところから。他の点も合わせてそれぞれデザインできたら、実装として落とし込む」。
//
// ここは設計図とゲームのデータを兼ねる：
//   ・ゲーム（temple.html）：status 'build' の場所の取っ手を window.SKY_HANG_HOLDS・SKY_HANG_ROUTES に置き（人がつかむ・追手が伝う）、見た目（組物・長押）を足す。
//   ・設計（Node）：tools/temple/route-design.cjs が全部の場所（'design' も）を読み、届く高さ・跳び移りの幅を確かめて、立体図（tools/route-map）の候補に描く。
// 座標はエンジンの座標（x 東・y 高さ・z 南。temple-world.js の設計の座標 (E, N, H) とは x = E − 36、z = 32 − N）。
// 壁の向き n は外向き [x, z]。face は壁の面の座標（n が x 向きなら x、z 向きなら z）。t は面に沿う座標の範囲。
// ?templeRoutes=0 で前（五重塔の外の木の階段 3 本を戻し、取っ手を置かない）。temple-world.js も同じクエリを読む。
(function (root) {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('templeRoutes') : (typeof process !== 'undefined' && process.env && process.env.TEMPLE_ROUTES) || null;
  const ON = q !== '0';
  // 12/09 試作 ?pagodaLook=1：見た目の桁と斗（下の「見た目」）を出さない。temple-world.js が、縁の框（建物の朱）と柱の頭の組物として描く。取っ手・道のデータは同じ。
  // 12/09 塔の登り（?pagodaClimb=1。Node は TEMPLE_PAGODA_CLIMB=1。既定は前のまま）：切り欠きごとに「縁の框 → 高欄の架木 → 伝う／角を回る → 高欄の切れ目で登り切る」。
  //   下の CLIMB と temple-world.js（高欄の当たり・見た目）が同じ旗を読む。docs/PAGODA_CLIMB_2026-12-09.md
  const CLIMB = ON && ((typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pagodaClimb') : (typeof process !== 'undefined' && process.env && process.env.TEMPLE_PAGODA_CLIMB)) || '') === '1';
  const LOOK = CLIMB ? 1 : ON && typeof location !== 'undefined' ? +new URLSearchParams(location.search).get('pagodaLook') || 0 : 0;   // 塔の登りは見た目（?pagodaLook=1）と一組
  // 塔の取っ手で「後ろ＋ジャンプ」（12/09）：ふつうの後ろ跳び（外へ 6.2・上へ 5.6 m/s＝向かいの壁へ跳ぶ技）だと、奥行き 1.5 m の縁を越えて塔から落ち、
  // 登った分を全部失った。塔には向かいの壁が無いので、跳ばずに真下の縁へ降りる（しゃがみで離すのと同じ）。
  const BACK = 'drop';
  // cam: 'low'＝ぶら下がる間、カメラを腰の高さへ下げて少し引く（dash-boost.js）。ふつうの高さは、つかんだ桁のすぐ下＝上の階の軒の瓦の帯の中で、
  // 壁に斜めの向きだと、カメラが隅の軒の瓦の裏へ入って人が全部隠れた（軒は当たりの無い飾りで、カメラの当たりは避けない）。旧市街の取っ手には付けていない。
  const SITES = [
    // ── R1 五重塔：階段の塔 → 軒を伝って螺旋に登る塔 ─────────────────────────────
    // 前：各層の縁のあいだを、外の木の階段 3 本（北・西・南の切り欠き）で上がった（追手もそこを歩いて上がる）。
    // 後：階段を外し、切り欠きの上の層の軒の桁（組物の上の桁）にぶら下がって登る。切り欠きは層ごとに北 → 西 → 南へ回るので、
    //     登る → 縁を回り込む → 登る、の螺旋になる（縦 1 列に積まない）。三層・四層からはジップ（金堂・鐘楼）で抜ける。
    //     追手も同じ桁を伝って上がる（zombie-hang.js）。塔の中の道（須弥壇 → 踊り場 → はしご → 三層）と登廊（東僧房 → 三層）は残す。
    { id: 'pagoda-1', line: 'R1', status: 'build', name: '五重塔 初層 → 二層（北の切り欠き・二層の軒の桁）',
      wall: 'eaveBeam', n: [0, -1], face: -4.5, t0: 27.3, t1: 32.7, back: BACK, cam: 'low',   // 下は腰壁（temple-world.js の pagoda-wall-1）
      holds: [{ id: 'pg1-eave', y: 7.6, kind: 'eave' }],
      route: { from: [30, 4.6, -5.4], to: [30, 7.6, -3.8] } },
    { id: 'pagoda-2', line: 'R1', status: 'build', name: '五重塔 二層 → 三層（西の切り欠き・三層の軒の桁）',
      wall: 'eaveBeam', n: [-1, 0], face: 25.5, t0: -2.7, t1: 2.7, back: BACK, cam: 'low',
      holds: [{ id: 'pg2-eave', y: 10.6, kind: 'eave' }],
      route: { from: [24.4, 7.6, 0], to: [26.2, 10.6, 0] } },
    { id: 'pagoda-3', line: 'R1', status: 'build', name: '五重塔 三層 → 四層（南の切り欠き・四層の軒の桁）',
      wall: 'eaveBeam', n: [0, 1], face: 4.5, t0: 27.3, t1: 32.7, back: BACK, cam: 'low',
      holds: [{ id: 'pg3-eave', y: 13.6, kind: 'eave' }],
      route: { from: [30, 10.6, 5.4], to: [30, 13.6, 3.8] } },
    // 頂（屋根の上 17.0〜19.6 m）：四層の西の張り出し（屋根の外へ 1.2 m 出た縁）から、真上の最上の軒（3.4 m 上）へ跳びつく。
    //   前は人は上がれなかった（3.25 m の上限。追手だけ柱から）。縁の内側からは頭が屋根の裏に当たるので、張り出しの上だけ。
    { id: 'pagoda-top', line: 'R1', status: 'build', name: '五重塔 四層 → 頂（西の張り出しから最上の軒へ跳びつく）',
      // 12/09：桁は柱（pagoda-corner、z 3.5〜5.5）の幅だけ。前は z 2.7〜5.8 で、柱の無い所（見えている桁の 1/3）は跳ぶと屋根の裏へ入ってつかめなかった。
      //   張り出しは奥行き 1.2 m・幅 3.5 m しかないので、横へは跳び出さない。
      wall: 'eaveBeam', n: [-1, 0], face: 23.5, t0: 3.5, t1: 5.5, back: BACK, cam: 'low', side: false,
      holds: [{ id: 'pg-top-eave', y: 17.0, kind: 'eave' }],
      route: { from: [22.9, 13.6, 4.2], to: [24.4, 17.0, 4.2] } },
    // ── 設計だけ（実装は本人の判断・参考の絵を決めてから）。理由は docs/TEMPLE_ROUTES_2026-12-08.md ──────────────
    // R2 山門の楼：楼は山門の屋根（4.6）から 3.4 m。今はフック（山門の楼）だけで上がる。フックを外して、楼の北面の窓台 → 軒で上がる案。
    { id: 'gate-tower', line: 'R2', status: 'design', name: '山門の楼（北面：窓台 → 軒。フックの代わり）',
      wall: 'plaster', n: [0, -1], face: 23.8, t0: -3.6, t1: 3.6,
      holds: [{ id: 'gt-sill', y: 6.3, kind: 'sill', t: [1.4, 3.0] }, { id: 'gt-eave', y: 8.0, kind: 'eave', t: [-3.4, -1.2] }],
      route: { from: [2.2, 4.6, 23.0], to: [-2.3, 8.0, 24.4] } },
    // R3 鐘楼：基壇（4.6）→ 柱の貫 → 屋根の軒（8.4）。屋根の先は回廊の屋根へ跳び降りるだけ（先が広がらない）。
    { id: 'bell-tower', line: 'R3', status: 'design', name: '鐘楼（柱の貫 → 屋根の軒）',
      wall: 'post', n: [1, 0], face: -19.4, t0: 3.8, t1: 7.4,
      holds: [{ id: 'bt-nuki', y: 6.6, kind: 'ledge', t: [3.8, 5.0] }, { id: 'bt-eave', y: 8.4, kind: 'eave', t: [6.0, 7.4] }],
      route: { from: [-18.8, 4.9, 4.4], to: [-20.2, 8.4, 6.7] } },
    // R4 西僧房の路地：僧房（二）の東の妻壁の長押を伝って、路地をまたいで僧房（三）の小堂の屋根へ。
    { id: 'west-alley', line: 'R4', status: 'design', name: '西僧房の路地（妻壁の長押を伝う → 小堂の屋根へ跳ぶ）',
      wall: 'plaster', n: [1, 0], face: -34, t0: -16.2, t1: -11.6,
      holds: [{ id: 'wa-nageshi', y: 4.0, kind: 'ledge' }],
      route: { from: [-33.2, 0, -12], to: [-34.6, 4.4, -16] } },
  ];
  // ── 12/09 塔の登り（?pagodaClimb=1）：pagoda-1〜3 の代わり。取っ手はエンジンの座標でそのまま（角を回るので 1 つの場所に面が 2 つある）。
  //   各層：①縁の框（建物の朱。下の層から跳んでつかむ・1 間だけ）→ ②高欄の架木（上の層の床 +1.1 m・朱）へ跳び上がる（足が下の床の追手の手から外れる）
  //         → ③層ごとに違う動き（斜めの手伸ばし／入隅を伝って回る／親柱で切れた角を跳び移る）→ ④高欄の切れ目（柱が終わる所）で越えて登り切る。
  //   框から架木へは、出口の側へ斜めに跳び上がる（rise.s）：下から跳んでくる追手の手（框の前の床から 1.5 m）から、すぐ離れる。
  //   前（壁へ倒す）だけで道なりに進む（lead）。横に倒せば逆へも伝える。下りは切れ目の縁でしゃがむ → 縁の框へ降りる → もう一度しゃがむ。
  //   y：下の層の床 F、上の層の床 U = F + 3、架木 U + 1.1。高欄の当たり（type 'rail'）は temple-world.js が同じ数字で置く。
  const T = { back: BACK, cam: 'low', noKnife: true, view: 'keep' };
  const rim = (id, g, a, b, y, n, rise) => ({ id, group: g, a, b, y, n, kind: 'eave', mantle: false, rise, soft: true, ...T });
  const rail = (id, g, a, b, y, n, o) => ({ id, group: g, a, b, y, n, kind: 'eave', speed: 1.8, drop: 1.25, over: .6, quick: true, ...T, ...o });
  const gap = (id, g, a, b, y, n) => ({ id, group: g, a, b, y, n, kind: 'eave', from: 'hold', lower: true, ...T });
  const CLIMB_SITES = [
    { id: 'pagoda-1', name: '初層 → 二層（北）：縁の框（東の間）→ 斜めに手を伸ばして架木へ → 西へ伝う → 西の切れ目で越える', kind: 'reach',
      holds: [rim('pg1-rim', 'pagoda-1', [30.6, -4.5], [32.4, -4.5], 7.6, [0, -1], { s: -1.0 }),
        rail('pg1-rail', 'pagoda-1', [27.95, -4.5], [32.9, -4.5], 8.7, [0, -1], { lead: -1, mantle: [[0, .75]] }),
        gap('pg1-gap', 'pagoda-1', [27.1, -4.5], [27.85, -4.5], 7.6, [0, -1])],
      route: { from: [31.6, 4.6, -5.4], to: [28.45, 7.6, -3.8], path: [{ hold: 'pg1-rim', a: 1.0 }, { hold: 'pg1-rail', a: 2.65, b: .5 }] } },
    { id: 'pagoda-2', name: '二層 → 三層（西）：縁の框（中の間）→ 南へ斜めに架木へ → 南へ伝い、入隅を回って南の高欄へ → 西の切れ目で越える', kind: 'corner-walk',
      holds: [rim('pg2-rim', 'pagoda-2', [25.5, -0.8], [25.5, 0.6], 10.6, [-1, 0], { s: 1.2 }),
        rail('pg2-rail', 'pagoda-2', [25.5, -2.88], [25.5, 2.88], 11.7, [-1, 0], { lead: 1, mantle: false, corner: 'pg2' }),
        rail('pg2-end', 'pagoda-2', [25.38, 3], [24.5, 3], 11.7, [0, -1], { lead: 1, mantle: [[.35, .88]], corner: 'pg2' }),
        gap('pg2-gap', 'pagoda-2', [24.45, 3], [23.75, 3], 10.6, [0, -1])],
      route: { from: [24.4, 7.6, -0.1], to: [24.8, 10.6, 3.7], path: [{ hold: 'pg2-rim', a: .7 }, { hold: 'pg2-rail', a: 3.98, b: 5.54 }, { hold: 'pg2-end', a: .22, b: .62 }] } },
    { id: 'pagoda-3', name: '三層 → 四層（南）：縁の框（中の間）→ 西へ斜めに架木へ → 西へ伝い、親柱で切れた入隅を跳び移る → 南の切れ目で越える', kind: 'corner-hop',
      holds: [rim('pg3-rim', 'pagoda-3', [29.6, 4.5], [31.0, 4.5], 13.6, [0, 1], { s: -1.2 }),
        rail('pg3-rail', 'pagoda-3', [27.8, 4.5], [32.9, 4.5], 14.7, [0, 1], { lead: -1, mantle: false, corner: 'pg3' }),
        rail('pg3-end', 'pagoda-3', [27, 4.9], [27, 5.4], 14.7, [1, 0], { lead: 1, mantle: [[0, .5]], corner: 'pg3' }),
        gap('pg3-gap', 'pagoda-3', [27, 5.47], [27, 5.97], 13.6, [1, 0])],
      route: { from: [30.3, 10.6, 5.4], to: [26.4, 13.6, 5.2], path: [{ hold: 'pg3-rim', a: .7 }, { hold: 'pg3-rail', a: 1.3, b: .22 }, { hold: 'pg3-end', a: .22, b: .25 }] } },
  ];
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  const span = (s, h) => h.t || [s.t0, s.t1];
  const toHolds = list => list.flatMap(s => s.holds.map(h => { const [t0, t1] = span(s, h); return { id: h.id, a: at(s, t0), b: at(s, t1), y: h.y, n: s.n, kind: h.kind === 'eave' ? 'eave' : 'sill', group: s.id, back: s.back, side: s.side, cam: s.cam }; }));
  const toRoutes = list => list.map(s => ({ id: s.id + '-climb', from: s.route.from, to: s.route.to,
    path: s.holds.map(h => { const [t0, t1] = span(s, h); return { hold: h.id, a: h.a ?? s.route.a ?? (t1 - t0) / 2 }; }) }));
  const built = ON ? SITES.filter(s => s.status === 'build' && !(CLIMB && /^pagoda-[123]$/.test(s.id))) : [];
  // 12/10 夜（審査）：追手の 2 本めの道（人の連なりの道は変えない）。高欄で切り欠きの縁の上り下りが無くなり、追手が上の層から下の切り欠きへ
  //   降りて来るのに今の 2〜10 倍かかり（1 層上を回ることも）、登り切った先の床で止まって撃つと、追手が連なりから 1 体ずつしか来ないので長く持った。
  //   ・切れ目（gap）：下の床から切れ目の縁（pg*-gap）へ跳びついて登る／上の床から切れ目の縁へ降りて下へ降りる。人は下からはつかめない
  //     （from: 'hold' と NO_GRAB。人と違う所は、寺のほかの屋根の NO_GRAB と同じ「人だけつかめない縁」）。
  //     上りは、人がその層の取っ手にぶら下がっている間は使わない（yieldTo。連なりを登る人を、先回りして切れ目の上で待たない＝追ってくる追手は人と同じ連なりを来る）。
  //   ・高欄を越えて降りる（drop）：切れ目と反対の端で、高欄を外へ越えて架木にぶら下がり、手を離して下の切り欠きへ（下りだけ。downOnly）。人も助走して跳べば高欄を越えて降りられる。
  //   aside：人がぶら下がる取っ手の「道」（追手の行き先・上から下りて来る道）には使わない（連なりの道のまま）。
  const LANES = [
    { id: 'pagoda-1-gap', yieldTo: 'pagoda-1', aside: true, from: [27.475, 4.6, -5.4], to: [27.475, 7.6, -3.85], path: [{ hold: 'pg1-gap', a: .375 }] },
    { id: 'pagoda-1-drop', downOnly: true, aside: true, from: [32.55, 4.6, -5.4], to: [32.55, 7.6, -3.85], path: [{ hold: 'pg1-rail', a: 4.6 }] },
    { id: 'pagoda-2-gap', yieldTo: 'pagoda-2', aside: true, from: [24.1, 7.6, 2.2], to: [24.1, 10.6, 3.7], path: [{ hold: 'pg2-gap', a: .35 }] },
    { id: 'pagoda-2-drop', downOnly: true, aside: true, from: [24.6, 7.6, -2.48], to: [26.2, 10.6, -2.48], path: [{ hold: 'pg2-rail', a: .4 }] },
    { id: 'pagoda-3-gap', yieldTo: 'pagoda-3', aside: true, from: [27.8, 10.6, 5.77], to: [26.3, 13.6, 5.77], path: [{ hold: 'pg3-gap', a: .3 }] },
    { id: 'pagoda-3-drop', downOnly: true, aside: true, from: [32.4, 10.6, 5.4], to: [32.4, 13.6, 3.85], path: [{ hold: 'pg3-rail', a: 4.6 }] },
  ];
  const climbHolds = CLIMB ? CLIMB_SITES.flatMap(s => s.holds) : [], climbRoutes = CLIMB ? [...CLIMB_SITES.map(s => ({ id: s.id + '-climb', ...s.route })), ...LANES] : [];
  const api = { on: ON, look: LOOK, climb: CLIMB, SITES, CLIMB_SITES, LANES, built: built.map(s => s.id), toHolds, toRoutes, at, span, dress: 0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.SKY_TEMPLE_ROUTES = api;
  if (!built.length) return;
  // 頂の取っ手（pg-top-eave）：塔の登りでは、屋根の西の縁でしゃがむと降りてつかめる（下りの道。lower）
  const topHolds = toHolds(built).map(h => CLIMB && h.id === 'pg-top-eave' ? { ...h, lower: true } : h);
  root.SKY_HANG_HOLDS = (root.SKY_HANG_HOLDS || []).concat(climbHolds, topHolds);
  root.SKY_HANG_ROUTES = (root.SKY_HANG_ROUTES || []).concat(climbRoutes, toRoutes(built));
  // 見た目（当たりなし）。軒の桁：上の層の縁の外の面に朱の桁、その下に組物（斗）を 0.7 m おき。寺の材料（朱の木）だけで、よその材料は足さない。
  addEventListener('load', () => {
    const game = root.__skyInternals; if (!game || !game.Geom) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom; if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .85, metalness: 0 } : { color: hex });
    const vermilion = mat(0x8a2a22), bracket = mat(0x6e2a22), group = new Group(); group.name = 'Temple routes dress';
    for (const s of LOOK ? [] : built) {
      const [nx, nz] = s.n;
      const add = (o, t, y, d, w, h, m) => { const b = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t);
        b.position.set(x + nx * o, y, z + nz * o); b.userData.skyStaticBatch = true; group.add(b); };
      for (const h of s.holds) {
        const [t0, t1] = span(s, h), tm = (t0 + t1) / 2, L = t1 - t0;
        add(.1, tm, h.y - .1, .2, L + .2, .2, vermilion);                                   // 桁（上面が取っ手の高さ）
        for (let t = t0 + .2; t <= t1 - .15; t += .7) add(.08, t, h.y - .34, .16, .26, .22, bracket);   // 組物の斗
      }
    }
    game.ue.add(group); api.dress = group.children.length;
    // 12/08：外の階段を外したので、三層の西の切り欠きの上で、ジップ（三層 → 金堂）の始点の柱が宙に浮いた（下に床が無い。軒の桁の前）。
    // 綱の始点は動かさず（遊びを変えない）、柱を上の層の縁の下から吊る短い金具にする。下に床がある始点はそのまま。
    const M = root.SKY_TEMPLE_MAP; api.hangers = 0;
    if (M && M.zips && M.solids) for (const Z of M.zips) {
      const [e, n, h] = Z.a, over = r => e > r.e0 && e < r.e1 && n > r.n0 && n < r.n1;
      if (M.solids.some(r => over(r) && Math.abs(r.h1 - h) < 0.35)) continue;
      const top = Math.min(...M.solids.filter(r => over(r) && r.h0 > h + 2.3 && r.h0 < h + 3.2).map(r => r.h0)); if (!isFinite(top)) continue;
      const x = e - M.origin.e, z = M.origin.n - n, y = h + 2.3 - 1.2, lo = h + 2.0;   // エンジンの柱：綱の高さ（始点＋2.3 m）の 1.2 m 下を中心に 2.6 m
      game.ue.traverse(o => { const p = o.isMesh && o.geometry && o.geometry.parameters;
        if (!p || o.geometry.type !== 'BoxGeometry' || !(Math.abs(p.height - 2.6) < 1e-6 && Math.abs(p.width - 0.14) < 1e-6 && Math.abs(o.position.x - x) < 0.01 && Math.abs(o.position.z - z) < 0.01 && Math.abs(o.position.y - y) < 0.01)) return;
        o.scale.y = (top - lo) / 2.6; o.position.y = (top + lo) / 2; api.hangers++; });
    }
  });
})(typeof window === 'object' ? window : globalThis);
