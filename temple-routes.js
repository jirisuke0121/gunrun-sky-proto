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
  // 12/09 試作（既定は前のまま）：?pagodaChain=nageshi（Node は PAGODA_CHAIN=nageshi）。本人の評価「ただ飛ぶだけで這い上がれるのって単調」への案の 1 つ＝「いちばん小さい本物の変更」。
  //   一〜三層の登りを、層ごとに違う 2〜3 手の連なりにする：内法長押（床 +2.2 m）に跳びつく → 縁框（縁の外の桁、+3.0 m）へ跳び移る → 高欄の開いた 1 間で登り切る。
  //   縁框は床からの跳びではつかめず（from: 'hold'）、縁を直によじ登る道は高欄と NO_GRAB（temple-world.js）で閉じるので、長押を飛ばせない。
  //   ?chainStrict=0 で縁框を床からもつかめる（飛ばせる割合を比べる用）。?chainRail=nograb で高欄を見た目だけに（当たりなし。比べる用）。
  const qs = k => typeof location !== 'undefined' ? new URLSearchParams(location.search).get(k) : (typeof process !== 'undefined' && process.env && process.env[{ pagodaChain: 'PAGODA_CHAIN', chainStrict: 'CHAIN_STRICT' }[k]]) || null;
  const CHAIN = ON && qs('pagodaChain') === 'nageshi' ? 'nageshi' : null, STRICT = qs('chainStrict') !== '0' ? 'hold' : null;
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
  // ── 試作 ?pagodaChain=nageshi：一〜三層の連なり（頂の pagoda-top は前のまま）。柱は胴と同じ 2 m おき（3 間）。取っ手の端は柱に合わせる。
  //   pa・pb＝追手が通る位置（面に沿う座標）。mantle＝登り切れる範囲（面に沿う座標。上が高欄の所は登り切れない）。lead＝前＋ジャンプで進む向き。
  //   bays＝見た目：w＝閉めた連子窓・d＝閉めた板扉・p＝白壁。rim＝縁框の見た目の範囲、nose＝長押の木鼻（来る側の角から見える）。
  const CHAIN_SITES = [
    // 初層 → 二層（北）：東から来る → 長押（東・中の間）に跳びつく → 右上（西）の縁框へ斜めに跳び移る → 西の間の口で登り切る。次の登り口（西の切り欠き）はその先。
    { id: 'pagoda-1', line: 'R1', status: 'build', name: '五重塔 初層 → 二層（北：長押 → 右上の縁框へ跳び移る → 登る）', chain: 'hop',
      wall: 'bay', n: [0, -1], face: -4.5, t0: 27, t1: 33, floor: 4.6, back: BACK, cam: 'low', side: false, bays: ['p', 'w', 'w'], nose: 1,
      holds: [{ id: 'pg1-tie', y: 6.8, kind: 'tie', t: [29.15, 33.0], mantle: false, lead: 'left', pa: 30.0, pb: 29.6 },
        { id: 'pg1-rim', y: 7.6, kind: 'rim', t: [27.15, 28.85], from: STRICT, pa: 28.58 }],
      route: { from: [30, 4.6, -5.4], to: [28.4, 7.6, -3.8] } },
    // 二層 → 三層（西）：北から来る → 長押（北の間）→ 右上の縁框へ → 高欄の下を、閉めた連子窓の上を南へ伝う → 南の間の口で登り切る。
    { id: 'pagoda-2', line: 'R1', status: 'build', name: '五重塔 二層 → 三層（西：長押 → 縁框へ → 高欄の下を伝う → 登る）', chain: 'shimmy',
      wall: 'bay', n: [-1, 0], face: 25.5, t0: -3, t1: 3, floor: 7.6, back: BACK, cam: 'low', side: false, bays: ['w', 'w', 'p'], nose: -1,
      holds: [{ id: 'pg2-tie', y: 9.8, kind: 'tie', t: [-3.0, -1.15], mantle: false, lead: 'right', pa: -2.0 },
        { id: 'pg2-rim', y: 10.6, kind: 'rim', t: [0.0, 2.85], from: STRICT, mantle: [1.3, 2.85], pa: 0.27, pb: 1.9 }],
      route: { from: [24.4, 7.6, -2], to: [26.2, 10.6, 2] } },
    // 三層 → 四層（南）：西から来る → 長押（西の間）→ 右上の縁框（中の間。上は高欄）→ 尾垂木をまたいで右の縁框へ跳び移る → 東の間の口で登り切る。
    { id: 'pagoda-3', line: 'R1', status: 'build', name: '五重塔 三層 → 四層（南：長押 → 縁框 → 尾垂木をまたいで跳び移る → 登る）', chain: 'hop2',
      wall: 'bay', n: [0, 1], face: 4.5, t0: 27, t1: 33, floor: 10.6, back: BACK, cam: 'low', side: false, bays: ['w', 'd', 'p'], nose: -1, tail: [31],
      holds: [{ id: 'pg3-tie', y: 12.8, kind: 'tie', t: [27.0, 28.85], mantle: false, lead: 'right', pa: 28.0 },
        { id: 'pg3-rim-a', y: 13.6, kind: 'rim', t: [29.3, 30.7], from: STRICT, mantle: false, lead: 'right', pa: 29.57 },
        { id: 'pg3-rim-b', y: 13.6, kind: 'rim', t: [31.3, 32.85], from: STRICT, pa: 31.57 }],
      route: { from: [28, 10.6, 5.4], to: [32, 13.6, 3.8] } },
  ];
  if (CHAIN) for (const c of CHAIN_SITES) SITES[SITES.findIndex(s => s.id === c.id)] = c;
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  const span = (s, h) => h.t || [s.t0, s.t1];
  const toHolds = list => list.flatMap(s => s.holds.map(h => { const [t0, t1] = span(s, h); return { id: h.id, a: at(s, t0), b: at(s, t1), y: h.y, n: s.n, kind: h.kind === 'eave' || h.kind === 'rim' ? 'eave' : 'sill', group: s.id, back: s.back, side: s.side, cam: s.cam,
    ...(h.from ? { from: h.from } : {}), ...(h.mantle !== undefined ? { mantle: h.mantle && [h.mantle[0] - t0, h.mantle[1] - t0] } : {}), ...(h.lead ? { lead: h.lead } : {}) }; }));
  const toRoutes = list => list.map(s => ({ id: s.id + '-climb', from: s.route.from, to: s.route.to,
    path: s.holds.map(h => { const [t0, t1] = span(s, h); return { hold: h.id, a: h.pa != null ? h.pa - t0 : h.a ?? s.route.a ?? (t1 - t0) / 2, ...(h.pb != null ? { b: h.pb - t0 } : {}) }; }) }));
  const built = ON ? SITES.filter(s => s.status === 'build') : [];
  const api = { on: ON, chain: CHAIN, strict: !!STRICT, SITES, built: built.map(s => s.id), toHolds, toRoutes, at, span, dress: 0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.SKY_TEMPLE_ROUTES = api;
  if (!built.length) return;
  if (CHAIN) root.SKY_HANG_STAND_FACE = true;   // 長押は立ったまま跳んで届く高さ：壁に体を付けて立って跳んでもつかめるように（ledge-hang.js）
  root.SKY_HANG_HOLDS = (root.SKY_HANG_HOLDS || []).concat(toHolds(built));
  root.SKY_HANG_ROUTES = (root.SKY_HANG_ROUTES || []).concat(toRoutes(built));
  // 見た目（当たりなし）。軒の桁：上の層の縁の外の面に朱の桁、その下に組物（斗）を 0.7 m おき。寺の材料（朱の木）だけで、よその材料は足さない。
  addEventListener('load', () => {
    const game = root.__skyInternals; if (!game || !game.Geom) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom; if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .85, metalness: 0 } : { color: hex });
    const vermilion = mat(0x8a2a22), bracket = mat(0x6e2a22), group = new Group(); group.name = 'Temple routes dress';
    const POST = mat(0x8a3b2a), WOOD = mat(0xb08a5e), DARK = mat(0x5b4331), BOARD = mat(0x7a5a3e);   // 胴の柱と同じ朱（temple-world.js の COLORS.post）・素木・連子窓の奥の板
    for (const s of built) {
      const [nx, nz] = s.n;
      if (s.wall === 'bay') {   // 試作 ?pagodaChain=nageshi：腰壁を胴と同じ 3 間の壁にし、取っ手は建物の部材（内法長押・縁框）にする
        // o＝面から外へ出る中心・d＝奥行き、t＝面に沿う中心・w＝幅、y＝中心の高さ・h＝高さ
        const put = (o, t, y, d, w, h, m) => { const b = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t); b.position.set(x + nx * o, y, z + nz * o); b.userData.skyStaticBatch = true; group.add(b); return b; };
        const F = s.floor, top = F + 3.0, posts = [s.t0 + .13, s.t0 + 2, s.t0 + 4, s.t1 - .13];
        for (const t of posts) put(.03, t, F + 1.3, .06, .26, 2.6, POST);                       // 柱（面から 0.06 m。ぶら下がる体は 0.34 m 外）
        put(.03, (s.t0 + s.t1) / 2, F + .09, .06, 6, .18, POST);                                  // 地長押
        put(.025, (s.t0 + s.t1) / 2, F + 1.0, .05, 6, .12, POST);                                 // 腰長押（低いので取っ手に見えない）
        s.bays.forEach((kind, i) => { const c = s.t0 + 1 + i * 2;
          if (kind === 'w') { put(.01, c, F + 1.52, .02, 1.74, .92, BOARD); for (let k = 0; k < 9; k++) put(.03, c - .72 + k * .18, F + 1.52, .04, .07, .92, DARK); }   // 閉めた連子窓：奥は板、手前に連子
          if (kind === 'd') { for (const e of [-.43, .43]) put(.015, c + e, F + 1.13, .03, .82, 1.9, BOARD); put(.035, c, F + 1.13, .04, .06, 1.9, DARK); put(.03, c, F + 2.14, .06, 1.74, .12, POST); } });   // 閉めた板扉（両開き・召し合わせ）と楣
        for (const h of s.holds) { const [t0, t1] = span(s, h), tm = (t0 + t1) / 2, L = t1 - t0;
          if (h.kind === 'tie') { const n0 = s.nose < 0 ? .3 : 0, n1 = s.nose > 0 ? .3 : 0;             // 内法長押：面から 0.2 m 出る（上面が取っ手）。来る側の端は木鼻で 0.3 m 出す
            put(.1, tm + (n1 - n0) / 2, h.y - .11, .2, L + n0 + n1 + (n0 ? 0 : .15) + (n1 ? 0 : .15), .22, POST); }
          if (h.kind === 'rim') { put(.1, tm, h.y - .1, .2, L + .3, .2, POST);                           // 縁框：縁の外の桁（上面が取っ手）
            const ks = []; for (let t = Math.ceil(t0 - .2); t <= t1 + .2; t++) ks.push(Math.min(s.t1 - .13, Math.max(s.t0 + .13, t)));   // 柱の頭と間の中央（間斗束）に、素木の 2 段の組物
            for (const t of ks) { put(.1, t, h.y - .285, .2, .24, .17, WOOD); put(.12, t, h.y - .455, .24, .5, .17, WOOD); } } }
        for (const t of s.tail || []) put(.32, t, top - .2, .64, .2, .26, WOOD);                 // 尾垂木の鼻（縁框の切れ目。手はここを越えられない）
        continue;
      }
      const add = (o, t, y, d, w, h, m) => { const b = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t);
        b.position.set(x + nx * o, y, z + nz * o); b.userData.skyStaticBatch = true; group.add(b); };
      for (const h of s.holds) {
        const [t0, t1] = span(s, h), tm = (t0 + t1) / 2, L = t1 - t0;
        add(.1, tm, h.y - .1, .2, L + .2, .2, vermilion);                                   // 桁（上面が取っ手の高さ）
        for (let t = t0 + .2; t <= t1 - .15; t += .7) add(.08, t, h.y - .34, .16, .26, .22, bracket);   // 組物の斗
      }
    }
    // 試作：高欄（地覆・平桁・架木と束）。当たりは temple-world.js（MAP.chain.rails。?chainRail=nograb では見た目だけ）
    const C = root.SKY_TEMPLE_MAP && root.SKY_TEMPLE_MAP.chain;
    if (CHAIN && C) for (const r of C.rails) { const O = root.SKY_TEMPLE_MAP.origin, x0 = r.e0 - O.e, x1 = r.e1 - O.e, z0 = O.n - r.n1, z1 = O.n - r.n0, alongX = x1 - x0 > z1 - z0;
      const L = alongX ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = r.h0;
      const bar = (yy, h, d) => { const b = new Mesh(new Box(alongX ? L : d, h, alongX ? d : L), POST); b.position.set(cx, y + yy, cz); b.userData.skyStaticBatch = true; group.add(b); };
      bar(.05, .1, .14); bar(.44, .05, .06); bar(.81, .08, .09);
      const n = Math.max(1, Math.round(L)); for (let i = 0; i <= n; i++) { const t = -L / 2 + .05 + (L - .1) * i / n, b = new Mesh(new Box(.09, .85, .09), POST); b.position.set(cx + (alongX ? t : 0), y + .425, cz + (alongX ? 0 : t)); b.userData.skyStaticBatch = true; group.add(b); } }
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
