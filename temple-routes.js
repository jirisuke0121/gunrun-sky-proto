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
  // 12/09 試作（本人の選択待ち。既定は今のまま）：?pagodaChain=eave（Node は PAGODA_CHAIN=eave）＝切り欠きを「本物の断面」にして、層ごとに違う手がかりの連なりで登る。
  //   temple-world.js が切り欠きの上に軒の斜面（立てる瓦の段）を置く。下の縁から軒先（茅負）へは直に届かないので、軒の下の木（腕木・丸桁）をつかんで外へ回り込む。
  const qc = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pagodaChain') : (typeof process !== 'undefined' && process.env && process.env.PAGODA_CHAIN) || null;
  const CHAIN = ON && qc === 'eave';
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
  // ── ?pagodaChain=eave：切り欠きごとの部材と取っ手 ─────────────────────────────
  // 切り欠きの座標：c ＝ 胴の面の真ん中、O ＝ 外向き、T ＝ 螺旋の進む向き（人は −T の側から入る。外はいつも右手）。o ＝ 胴の面から外へ、t ＝ T に沿って −3〜+3（柱は −3・−1・+1・+3）。
  //   高さ（下の縁 H から）：腕木・丸桁の上面 +2.07（ぶら下がると足が縁の 7 cm 上）／軒先（茅負）+2.55（斜面の下の面は +2.35＝ぶら下がる体の頭の上）。
  //   A 腕木（初層 → 二層・北）：柱から軒先まで外へ出る腕木をつかむ → 外へ伝う（足が縁の外へ出る）→ 先で軒先へ回り込む → 登り切る → 斜面を上がる。
  //   B 丸桁（二層 → 三層・西）：縁の外の線の上の丸桁を、外へ向かって跳んでつかむ → 壁に沿って伝う → 木鼻（端）で軒先へ回り込む → 登り切る。
  //   C 丸桁 2 本（三層 → 四層・南）：丸桁が組物で切れている。つかむ → 伝う → 組物を跳び越えて次の丸桁へ → 木鼻で軒先へ回り込む → 登り切る。
  //   腕木・丸桁は登り切れない（上は屋根の裏）。軒先へ移れるのは木の端だけ（corner）。軒先からしゃがむと、軒の下の縁へ振り戻る（swingIn。塔の外へ落とさない）。
  const BAYS = [
    { tier: 1, id: 'pagoda-1', H: 4.6, c: [30, -3], O: [0, -1], T: [-1, 0], edge: 3.0, kit: 'arm', name: '五重塔 初層 → 二層（北：腕木を外へ伝う → 軒先へ回り込む → 瓦の斜面）' },
    { tier: 2, id: 'pagoda-2', H: 7.6, c: [27, 0], O: [-1, 0], T: [0, 1], edge: 3.3, kit: 'purlin', name: '五重塔 二層 → 三層（西：丸桁を壁沿いに伝う → 木鼻で軒先へ回り込む → 瓦の斜面）' },
    { tier: 3, id: 'pagoda-3', H: 10.6, c: [30, 3], O: [0, 1], T: [1, 0], edge: 3.0, kit: 'purlin2', name: '五重塔 三層 → 四層（南：丸桁 → 組物を跳び越えて次の丸桁 → 木鼻で軒先へ → 瓦の斜面）' },
  ];
  const ARM_Y = 2.07, LIP_Y = 2.55, LIP_O = 3.8;
  function chainSite(b) {
    const P = (o, t) => [b.c[0] + b.O[0] * o + b.T[0] * t, b.c[1] + b.O[1] * o + b.T[1] * t], P3 = (o, t, y) => { const [x, z] = P(o, t); return [x, y, z]; };
    const k = 'pg' + b.tier, lip = k + '-lip', inN = [-b.O[0], -b.O[1]], backN = [-b.T[0], -b.T[1]];
    const holds = [], dress = [], common = { group: b.id, back: BACK, side: false, cam: 'low', soft: true }, FAST = 1.5;   // 腕木・丸桁は体が宙に浮く（壁に足を付けない）ので、手を送るのが速い（1.4 → 2.1 m/s。走り 6 m/s よりずっと遅い）
    const box = (o0, o1, t0, t1, y0, y1, mat) => dress.push({ a: P3(o0, t0, y0), b: P3(o1, t1, y1), mat });
    // 軒先（茅負）：切り欠きの幅ぜんぶ。登り切れる。下の縁からは届かない（外を向いた面）
    holds.push({ ...common, id: lip, a: P(LIP_O, -2.8), b: P(LIP_O, 2.8),   // 両端 0.2 m は隣の隅の縁が登り切りを塞ぐので、取っ手にしない
      y: b.H + LIP_Y, n: b.O, kind: 'eave', swingIn: { in: LIP_O - (b.edge - .6), y: b.H } });
    box(LIP_O, LIP_O + .09, -3, 3, b.H + LIP_Y - .24, b.H + LIP_Y + .015, 'vermilion');
    let route;
    if (b.kit === 'arm') {
      for (const t of [-1, 1]) {
        for (const [face, n, tag] of [[t - .1, backN, 'a'], [t + .1, b.T, 'b']]) holds.push({ ...common, id: `${k}-arm${t < 0 ? 1 : 2}${tag}`, a: P(1.85, face), b: P(LIP_O, face), y: b.H + ARM_Y, n, kind: 'beam', mantle: false, speed: FAST, corner: { b: lip }, swingIn: { s: b.edge - .35 - 1.85, y: b.H } });
        box(1.5, LIP_O, t - .1, t + .1, b.H + ARM_Y - .26, b.H + ARM_Y, 'vermilion');             // 腕木（腰壁の柱から軒先まで）
        box(LIP_O, LIP_O + .22, t - .08, t + .08, b.H + ARM_Y - .2, b.H + ARM_Y - .04, 'bracket');   // 木鼻
        box(1.5, 1.9, t - .16, t + .16, b.H + ARM_Y - .5, b.H + ARM_Y - .26, 'bracket');             // 柱の頭の肘木
        box(1.5, 1.62, t - .1, t + .1, b.H, b.H + ARM_Y - .5, 'vermilion');                           // 腰壁の柱
        for (const o of [2.5, 3.5]) box(o - .12, o + .12, t - .12, t + .12, b.H + ARM_Y, b.H + 2.35, 'bracket');   // 腕木の上の斗（屋根の裏を受ける）
      }
      const s0 = .35, s1 = LIP_O - 1.85 - .22;
      route = { from: P3(2, -2, b.H), to: P3(3, -1, b.H + LIP_Y), path: [{ hold: `${k}-arm1a`, a: s0, b: s1 }, { hold: lip, a: 2.8 - 1.44, arc: 'under' }] };
    } else {
      const face = b.edge - .1, segs = b.kit === 'purlin' ? [[-2.7, .3]] : [[-2.7, -1.3], [-.7, .3]], SHIFT = .55;   // 丸桁は隅の柱の組物から始まる（上の縁へ着いて角を回ると、すぐ頭の上に見える）。SHIFT＝木鼻の先を回り込む分（丸桁の木を体が突き抜けない）
      segs.forEach(([t0, t1], i) => {
        const last = i === segs.length - 1, first = i === 0;
        holds.push({ ...common, id: `${k}-purlin${segs.length > 1 ? i + 1 : ''}`, a: P(face, t0), b: P(face, t1), y: b.H + ARM_Y, n: inN, kind: 'beam', mantle: false, any: true, out: 1.25, speed: FAST,
          corner: b.kit === 'purlin' ? { a: lip, b: lip, shift: SHIFT } : last ? { b: lip, shift: SHIFT } : null });
        box(face, face + .2, t0 - (first && b.kit === 'purlin' ? .18 : 0), t1 + (last ? .18 : 0), b.H + ARM_Y - .24, b.H + ARM_Y, 'vermilion');   // 丸桁（端は木鼻）
        for (const t of [t0 + .15, t1 - .15]) box(face + .02, face + .18, t - .09, t + .09, b.H + ARM_Y, b.H + 2.35, 'bracket');   // 釣束（軒の裏から丸桁を吊る）
      });
      if (b.kit === 'purlin2') for (const [t0, t1] of [[-3, -2.7], [-1.3, -.7]]) {   // 組物（柱の上。丸桁を切る）
        const tc = (t0 + t1) / 2;
        box(face - .12, face + .22, tc - .17, tc + .17, b.H + ARM_Y - .3, b.H + ARM_Y - .06, 'bracket');      // 大斗
        box(face - .2, face + .3, tc - .29, tc + .29, b.H + ARM_Y - .06, b.H + ARM_Y + .08, 'vermilion');   // 肘木
        for (const d of [-.2, .2]) box(face - .05, face + .17, tc + d - .08, tc + d + .08, b.H + ARM_Y + .08, b.H + 2.35, 'bracket');   // 巻斗
        box(1.5, face - .12, tc - .09, tc + .09, b.H + ARM_Y - .28, b.H + ARM_Y - .08, 'vermilion'); }   // 柱からの通肘木
      const end = segs.at(-1), tEnd = end[1] - .22;
      route = b.kit === 'purlin'
        ? { from: P3(2, -2, b.H), to: P3(3, 1, b.H + LIP_Y), path: [{ hold: `${k}-purlin`, a: .7, b: 3 - .22 }, { hold: lip, a: 2.8 + tEnd + SHIFT, arc: 'under' }] }
        : { from: P3(2, -2, b.H), to: P3(3, 1, b.H + LIP_Y), path: [{ hold: `${k}-purlin1`, a: .7, b: 1.4 - .22 }, { hold: `${k}-purlin2`, a: .22, b: 1 - .22 }, { hold: lip, a: 2.8 + tEnd + SHIFT, arc: 'under' }] };
    }
    return { id: b.id, line: 'R1', status: 'build', name: b.name, chain: b.kit, bay: b, holds, dress, route };
  }
  const CHAIN_SITES = BAYS.map(chainSite);
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  const span = (s, h) => h.t || [s.t0, s.t1];
  const toHolds = list => list.flatMap(s => s.holds.map(h => { const [t0, t1] = span(s, h); return { id: h.id, a: at(s, t0), b: at(s, t1), y: h.y, n: s.n, kind: h.kind === 'eave' ? 'eave' : 'sill', group: s.id, back: s.back, side: s.side, cam: s.cam }; }));
  const toRoutes = list => list.map(s => ({ id: s.id + '-climb', from: s.route.from, to: s.route.to,
    path: s.holds.map(h => { const [t0, t1] = span(s, h); return { hold: h.id, a: h.a ?? s.route.a ?? (t1 - t0) / 2 }; }) }));
  const plain = ON ? SITES.filter(s => s.status === 'build' && !(CHAIN && /^pagoda-[123]$/.test(s.id))) : [], chained = CHAIN ? CHAIN_SITES : [];
  const built = chained.concat(plain);
  const api = { on: ON, chain: CHAIN ? 'eave' : null, SITES, CHAIN_SITES, BAYS, built: built.map(s => s.id), toHolds, toRoutes, at, span, dress: 0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.SKY_TEMPLE_ROUTES = api;
  if (!built.length) return;
  root.SKY_HANG_HOLDS = (root.SKY_HANG_HOLDS || []).concat(chained.flatMap(s => s.holds), toHolds(plain));
  root.SKY_HANG_ROUTES = (root.SKY_HANG_ROUTES || []).concat(chained.map(s => ({ id: s.id + '-climb', ...s.route })), toRoutes(plain));
  // 見た目（当たりなし）。軒の桁：上の層の縁の外の面に朱の桁、その下に組物（斗）を 0.7 m おき。寺の材料（朱の木）だけで、よその材料は足さない。
  addEventListener('load', () => {
    const game = root.__skyInternals; if (!game || !game.Geom) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom; if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .85, metalness: 0 } : { color: hex });
    const vermilion = mat(0x8a2a22), bracket = mat(0x6e2a22), group = new Group(); group.name = 'Temple routes dress';
    // ?pagodaChain=eave の部材（当たりなし。朱の木と組物の色だけ）
    for (const s of chained) for (const d of s.dress) { const [ax, ay, az] = d.a, [bx, by, bz] = d.b;
      const m = new Mesh(new Box(Math.abs(bx - ax), Math.abs(by - ay), Math.abs(bz - az)), d.mat === 'bracket' ? bracket : vermilion);
      m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.userData.skyStaticBatch = true; group.add(m); }
    for (const s of plain) {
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
