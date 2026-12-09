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
  const LOOK = ON && typeof location !== 'undefined' ? +new URLSearchParams(location.search).get('pagodaLook') || 0 : 0;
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
  const built = ON ? SITES.filter(s => s.status === 'build') : [];
  const api = { on: ON, look: LOOK, SITES, built: built.map(s => s.id), toHolds, toRoutes, at, span, dress: 0 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  root.SKY_TEMPLE_ROUTES = api;
  if (!built.length) return;
  root.SKY_HANG_HOLDS = (root.SKY_HANG_HOLDS || []).concat(toHolds(built));
  root.SKY_HANG_ROUTES = (root.SKY_HANG_ROUTES || []).concat(toRoutes(built));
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
