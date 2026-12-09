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
  // 12/09 試作（既定は無効）：?pagodaChain=traverse（Node は TEMPLE_CHAIN=traverse）。「手が旅をする」登り＝横の移動と角の向き変えを壁の上で。
  //   評価（シャドウズの感じ）の指摘：どの層も「跳ぶ → 0.3 秒止まる → 登り切る」の同じ 1 手・横の移動 27 m は全部が縁を走る・次の登り口が見えない・降りる道が無い。
  //   初層 → 二層・二層 → 三層・三層 → 四層を次の連なりに替える（頂は今のまま。全部の桁に「縁でしゃがむと降りてつかむ」を足す）：
  //     切り欠きの帯を走ったまま、突き当たりの縁框（隅の縁の切り口の桁）へ跳んでつかむ → 手で出隅を回る（初層＝伝ったまま／二層＝隅の柱で桁が切れていて跳び移る）
  //     → 縁の外の面の桁（下に床が無い＝下の層からは届かない）→ 高欄の切れ目で登り切る。登り切ると、次の切り欠きの帯が正面にある。
  //     三層 → 四層は折り返し：南の切り欠きの正面の桁（今の桁。上は高欄）へ跳ぶ → 左へ伝って入隅を回る → 切り口の桁 → 出隅を回る → 縁の外の面 → 登り切ると、頂への張り出しのすぐ脇。
  //   縁の外の面の桁（down: 'corner'）では、しゃがみ・後ろ＋ジャンプで落ちずに角の内側へ回る＝縁でしゃがむ → 回る → 降りる、が降りる道。
  //   切り欠きの縁は高欄で閉じる（temple-world.js の NO_GRAB。高欄は見た目だけ）。追手も同じ連なりを通る（zombie-hang.js。下の route）。
  const cq = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pagodaChain') : (typeof process !== 'undefined' && process.env && process.env.TEMPLE_CHAIN) || null;
  const CHAIN_ON = ON && cq === 'traverse';
  const CH = { kind: 'eave', back: 'drop', cam: 'low' };
  const CHAINS = [
    { id: 'tr1w', line: 'R1', tier: 1, name: '五重塔 初層 → 二層（北の切り欠きの西の端 → 北西の出隅を回る）', floor: 4.6, top: 7.6,
      holds: [{ id: 'tr1w-end', a: [27, -4.7], b: [27, -6], n: [1, 0], mantle: false }, { id: 'tr1w-out', a: [27, -6], b: [25, -6], n: [0, -1], side: false, lower: true }],
      route: { from: [28, 4.6, -5.2], to: [26.4, 7.6, -5.5], path: [{ hold: 'tr1w-end', a: .6, b: 1.08 }, { hold: 'tr1w-out', a: .22, b: .6 }] } },
    { id: 'tr1e', line: 'R1', tier: 1, name: '五重塔 初層 → 二層（北の切り欠きの東の端 → 北東の出隅を回る）', floor: 4.6, top: 7.6,
      holds: [{ id: 'tr1e-end', a: [33, -4.7], b: [33, -6], n: [-1, 0], mantle: false }, { id: 'tr1e-out', a: [33, -6], b: [35, -6], n: [0, -1], side: false, lower: true }],
      route: { from: [32, 4.6, -5.2], to: [33.6, 7.6, -5.5], path: [{ hold: 'tr1e-end', a: .6, b: 1.08 }, { hold: 'tr1e-out', a: .22, b: .6 }] } },
    // 二層 → 三層：隅の柱（四層の張り出しを受ける柱の筋）で桁が切れている＝角は跳び移る
    { id: 'tr2s', line: 'R1', tier: 2, name: '五重塔 二層 → 三層（西の切り欠きの南の端 → 南西の出隅へ跳び移る）', floor: 7.6, top: 10.6,
      holds: [{ id: 'tr2s-end', a: [25.3, 3], b: [23.9, 3], n: [0, -1], mantle: false }, { id: 'tr2s-out', a: [23.7, 3.5], b: [23.7, 5.5], n: [-1, 0], side: false, lower: true }],
      route: { from: [24.9, 7.6, 2.1], to: [24.2, 10.6, 4.1], path: [{ hold: 'tr2s-end', a: .5, b: 1.18 }, { hold: 'tr2s-out', a: .22, b: .6 }] } },
    { id: 'tr2n', line: 'R1', tier: 2, name: '五重塔 二層 → 三層（西の切り欠きの北の端 → 北西の出隅を回る）', floor: 7.6, top: 10.6,
      holds: [{ id: 'tr2n-end', a: [25.3, -3], b: [23.7, -3], n: [0, 1], mantle: false }, { id: 'tr2n-out', a: [23.7, -3], b: [23.7, -5], n: [-1, 0], side: false, lower: true }],
      route: { from: [24.9, 7.6, -2.1], to: [24.2, 10.6, -3.6], path: [{ hold: 'tr2n-end', a: .5, b: 1.38 }, { hold: 'tr2n-out', a: .22, b: .6 }] } },
  ];
  // 三層 → 四層：正面の桁 1 本（今の pg3 と同じ場所・上は高欄）の両端から、入隅 → 切り口 → 出隅 → 縁の外の面。西は頂への張り出しの脇に、東は峰からのジップの着く側に登り切る
  CHAINS.push({ id: 'tr3', line: 'R1', tier: 3, name: '五重塔 三層 → 四層（南の切り欠きの正面の桁 → 入隅 → 切り口 → 出隅を回る。西・東）', floor: 10.6, top: 13.6,
    holds: [{ id: 'tr3-in', a: [27, 4.5], b: [33, 4.5], n: [0, 1], mantle: false },
      { id: 'tr3w-end', a: [27, 4.5], b: [27, 6], n: [1, 0], mantle: false }, { id: 'tr3w-out', a: [27, 6], b: [25, 6], n: [0, 1], side: false, lower: true },
      { id: 'tr3e-end', a: [33, 4.5], b: [33, 6], n: [-1, 0], mantle: false }, { id: 'tr3e-out', a: [33, 6], b: [35, 6], n: [0, 1], side: false, lower: true }],
    corners: [['tr3-in', 'b0', 'tr3w-end'], ['tr3w-end', 'b', 'tr3w-out'], ['tr3-in', 'b', 'tr3e-end'], ['tr3e-end', 'b', 'tr3e-out']],
    // 追手の体（半径 0.3）は、入隅では両方の壁から 0.36 m 離す（人は 0.22）
    routes: [{ id: 'tr3w-climb', from: [28.2, 10.6, 5.25], to: [26.4, 13.6, 5.5], path: [{ hold: 'tr3-in', a: .9, b: .36 }, { hold: 'tr3w-end', a: .36, b: 1.28 }, { hold: 'tr3w-out', a: .22, b: .6 }] },
      { id: 'tr3e-climb', from: [31.8, 10.6, 5.25], to: [33.6, 13.6, 5.5], path: [{ hold: 'tr3-in', a: 5.1, b: 5.64 }, { hold: 'tr3e-end', a: .36, b: 1.28 }, { hold: 'tr3e-out', a: .22, b: .6 }] }] });
  // 縁の外の面の桁（lower: true）は、下に床が無い：しゃがみ・後ろ＋ジャンプで落ちずに角の内側へ回る（down: 'corner'）
  const chainHolds = list => list.flatMap(c => c.holds.map(h => ({ ...CH, ...h, y: c.top, group: c.id, corner: c.id, down: h.lower ? 'corner' : null })));
  const chainRoutes = list => list.flatMap(c => c.routes || [{ id: c.id + '-climb', ...c.route }]);
  // 高欄（見た目だけ）：切り欠きの縁（正面と両端）と、登り切る口の両脇の外周。[層の高さ, x0, z0, x1, z1]
  const RAILS = [
    [7.6, 27, -4.5, 33, -4.5], [7.6, 27, -6, 27, -4.5], [7.6, 33, -6, 33, -4.5], [7.6, 23.7, -6, 25, -6], [7.6, 35, -6, 36, -6],
    [10.6, 25.5, -3, 25.5, 3], [10.6, 23.7, -3, 25.5, -3], [10.6, 23.7, 3, 25.5, 3], [10.6, 23.7, -6, 23.7, -5], [10.6, 23.7, 5.5, 23.7, 6],
    [13.6, 27, 4.5, 33, 4.5], [13.6, 27, 4.5, 27, 6], [13.6, 33, 4.5, 33, 6], [13.6, 23.7, 6, 25, 6], [13.6, 35, 6, 36, 6],
  ];
  // 軒の瓦の帯を切る所（設計の座標 [層の高さ, e0, e1, n0, n1]。temple-world.js の軒）：縁の外の面の桁にぶら下がる体が、帯に埋まらないように
  const EAVE_CUTS = [[7.6, 60.6, 63.4, 37.5, 38.5], [7.6, 68.6, 71.4, 37.5, 38.5], [10.6, 59.2, 60.2, 26.1, 28.9], [10.6, 59.2, 60.2, 34.6, 37.4], [13.6, 60.6, 63.4, 25.5, 26.5], [13.6, 68.6, 71.4, 25.5, 26.5]];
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
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  const span = (s, h) => h.t || [s.t0, s.t1];
  const toHolds = list => list.flatMap(s => s.holds.map(h => { const [t0, t1] = span(s, h); return { id: h.id, a: at(s, t0), b: at(s, t1), y: h.y, n: s.n, kind: h.kind === 'eave' ? 'eave' : 'sill', group: s.id, back: s.back, side: s.side, cam: s.cam }; }));
  const toRoutes = list => list.map(s => ({ id: s.id + '-climb', from: s.route.from, to: s.route.to,
    path: s.holds.map(h => { const [t0, t1] = span(s, h); return { hold: h.id, a: h.a ?? s.route.a ?? (t1 - t0) / 2 }; }) }));
  const built = ON ? SITES.filter(s => s.status === 'build' && !(CHAIN_ON && /^pagoda-[123]$/.test(s.id))) : [];
  const chains = CHAIN_ON ? CHAINS : [];
  const api = { on: ON, SITES, built: built.map(s => s.id).concat(chains.map(c => c.id)), toHolds, toRoutes, at, span, dress: 0,
    chain: CHAIN_ON ? 'traverse' : null, CHAINS, chainHolds, chainRoutes, eaveCuts: CHAIN_ON ? EAVE_CUTS : [], rails: CHAIN_ON ? RAILS : [] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.SKY_TEMPLE_ROUTES = api;
  if (!built.length) return;
  // 試作：残した桁（頂）にも「縁でしゃがむと降りてつかむ」
  root.SKY_HANG_HOLDS = (root.SKY_HANG_HOLDS || []).concat(toHolds(built).map(h => CHAIN_ON ? { ...h, lower: true } : h), chainHolds(chains));
  root.SKY_HANG_ROUTES = (root.SKY_HANG_ROUTES || []).concat(toRoutes(built), chainRoutes(chains));
  // 見た目（当たりなし）。軒の桁：上の層の縁の外の面に朱の桁、その下に組物（斗）を 0.7 m おき。寺の材料（朱の木）だけで、よその材料は足さない。
  addEventListener('load', () => {
    const game = root.__skyInternals; if (!game || !game.Geom) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom; if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .85, metalness: 0 } : { color: hex });
    const vermilion = mat(0x8a2a22), bracket = mat(0x6e2a22), group = new Group(); group.name = 'Temple routes dress';
    for (const s of built) {
      const [nx, nz] = s.n;
      const add = (o, t, y, d, w, h, m) => { const b = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t);
        b.position.set(x + nx * o, y, z + nz * o); b.userData.skyStaticBatch = true; group.add(b); };
      for (const h of s.holds) {
        const [t0, t1] = span(s, h), tm = (t0 + t1) / 2, L = t1 - t0;
        add(.1, tm, h.y - .1, .2, L + .2, .2, vermilion);                                   // 桁（上面が取っ手の高さ）
        for (let t = t0 + .2; t <= t1 - .15; t += .7) add(.08, t, h.y - .34, .16, .26, .22, bracket);   // 組物の斗
      }
    }
    // 試作の連なり：縁框（桁）と受けの斗、出隅の受け、高欄（地覆・平桁・架木と束。見た目だけ）
    const put = (x, y, z, w, h, d, m) => { const b = new Mesh(new Box(w, h, d), m); b.position.set(x, y, z); b.userData.skyStaticBatch = true; group.add(b); };
    for (const c of chains) {
      for (const h of c.holds) {
        const ax = h.a[0], az = h.a[1], bx = h.b[0], bz = h.b[1], L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2 + h.n[0] * .1, mz = (az + bz) / 2 + h.n[1] * .1, alongX = Math.abs(bx - ax) > Math.abs(bz - az);
        put(mx, c.top - .1, mz, alongX ? L + .1 : .2, .2, alongX ? .2 : L + .1, vermilion);
        for (const t of L > 1.6 ? [.12, .5, .88] : [.15, .85]) put(ax + (bx - ax) * t + h.n[0] * .08, c.top - .34, az + (bz - az) * t + h.n[1] * .08, alongX ? .26 : .16, .22, alongX ? .16 : .26, bracket);
      }
      // 出隅：2 本の桁の端を受ける隅の斗（端が離れている角＝隅の柱の筋は、桁より太い受け）
      const byId = id => c.holds.find(h => h.id === id);
      for (const [i0, end, i1] of c.corners || [[c.holds[0].id, 'b', c.holds[1].id]]) { const h0 = byId(i0), h1 = byId(i1);
        const e = end === 'b0' ? h0.a : h0.b, o = h1.a, gap = Math.hypot(e[0] - o[0], e[1] - o[1]), cx = (e[0] + o[0]) / 2 + (h0.n[0] + h1.n[0]) * .1, cz = (e[1] + o[1]) / 2 + (h0.n[1] + h1.n[1]) * .1;
        if (gap > .3) { put(cx, c.top - .16, cz, .46, .5, .62, bracket); put(cx, c.top + .14, cz, .3, .12, .46, vermilion); } else put(cx, c.top - .3, cz, .3, .3, .3, bracket); }
    }
    for (const [y, x0, z0, x1, z1] of api.rails) {
      const L = Math.hypot(x1 - x0, z1 - z0), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, n = Math.max(1, Math.round(L / 1.0));
      for (const [dy, t] of [[.06, .1], [.46, .06], [.84, .09]]) put(mx, y + dy, mz, alongX ? L : t, t, alongX ? t : L, vermilion);
      for (let i = 0; i <= n; i++) put(x0 + (x1 - x0) * i / n, y + .44, z0 + (z1 - z0) * i / n, .09, .88, .09, vermilion);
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
