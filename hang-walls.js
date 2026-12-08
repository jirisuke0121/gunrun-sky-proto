// 町の壁の取っ手を、北の倉（facade-line.js）のほかの地区にも置く（旧市街、12/08）。docs/HANG_SITES_2026-12-08.md
// 本人：「全体マップのほんの一部分しか手加えてないんだね」→ 候補の壁を機械で洗い出し（tools/hang-sites.cjs）、決まり
// （AGENTS.md 2 章：地面から届かない・同じ屋根へ上がる 2 本めにしない・壁走りの壁／はしご／鉄棒・フック・綱・樽の近くを避ける）を満たす所に置く。
//   ② 取っ手＝当たりの無い見た目の物（窓台・軒・石の持ち送り）＋取っ手の線（ledge-hang.js）。追手も同じ取っ手を伝う（zombie-hang.js）。
// ?hangWalls=0 で全部外す（前の地図）。?hangWalls=tower,bridge のように名前で選べる（northeast は家ごと建てない）。
(() => {
  const params = new URLSearchParams(location.search), q = params.get('hangWalls');
  const pick = q == null ? null : q === '0' ? [] : q.split(',').map(s => s.trim());
  const info = window.SKY_HANG_WALLS = { on: pick == null || pick.length > 0, sites: [], dress: 0 };
  // 壁の向き n（外向き、[x, z]）と、壁の面上の始点 a・終点 b（[x, z]）。取っ手の高さ y。
  const SITES = [
    {
      id: 'tower', name: '西の塔（フックで上がる屋根 → 塔の窓 → 城の上の輪）',
      // 塔（x −47〜−44.6・z 3〜5.4・13 m）の西の面。前は家の屋根 #55（6.2 m、フックの的の着地）。屋根から手が届くのは 10.0 m まで。
      // 窓台 9.6 m（壁の木組みの横木と同じ高さ）→ 上の小窓の窓台 11.4 m → 軒 13 m → 塔の上 → 跳んで城の上の輪 #61（13.5 m）
      wall: 'plaster', n: [-1, 0], face: -47, t0: 3.3, t1: 5.1,
      holds: [{ id: 'tw-sill', y: 9.6, kind: 'sill' }, { id: 'tw-loft', y: 11.4, kind: 'sill', small: true }, { id: 'tw-eave', y: 13, kind: 'eave' }],
      route: { from: [-48.3, 6.2, 4.2], to: [-45.8, 13, 4.2], a: .9 },
    },
    {
      id: 'bridge', name: '東の橋の石壁（斜め梁の踊り場から跳んでつかむ → 橋の上）',
      // 東の橋（x 17〜35・z −6〜−1.5、石の塊 11.8 m ＋上の板 12 m）の南の面。前は斜め梁の踊り場（5.5 m、z 0.65〜3.7）で、壁まで 2.15 m の隙間。
      // 走って跳ぶと手は 8.6〜8.8 m を通る → 石の持ち送り 8.9 m → 10.75 m → 軒の石 12 m → 橋の上
      wall: 'stone', n: [0, 1], face: -1.5, t0: 19.6, t1: 22.2,
      holds: [{ id: 'br-ledge', y: 8.9, kind: 'ledge' }, { id: 'br-ledge2', y: 10.75, kind: 'ledge' }, { id: 'br-cap', y: 12, kind: 'eave' }],
      route: { from: [20.7, 5.5, 1.0], to: [20.9, 12, -2.6], a: 1.3 },
    },
    {
      id: 'northeast', name: '北東の家（東の倉の台から窓を斜めにつたって上がる、町でいちばん高い家の屋根）',
      // 12/08 に建てた家（x 31.5〜38.8・z −22.8〜−18.6・屋根 11.4 m）。北は地面の通り、南は東の倉の台 #159（3.4 m、壁まで 1.4 m）の上の空き地。
      // 屋根は隣の家・高い通路（7.4 m）から 4.0 m 上＝よじ登れない（北の倉と同じ差）。台から届く手の高さは 6.7 m まで。
      // 同日の作り直し（本人「ただ飛ぶだけで這い上がれるのって単調すぎる」）：窓を縦 1 列に積まず、壁の木組みの 3 つの間（柱 x 33.1・36.0）に
      // 散らして、右下から左上へ斜めに上がる。押すのはジャンプだけでなく、横へ倒して跳び移る 2 回（上へ跳ぶだけでは次に届かない）。
      //   台の東 → ① 東の窓台 6.0 m（x 36.4〜38.1）→ 左へ跳び移る → ② 中の窓台 6.9 m（x 33.3〜34.6）→ 上へ → ③ 中の小窓 8.7 m
      //   → 左へ跳び移る → ④ 西の窓台 9.6 m（x 31.8〜32.8）→ 上へ → ⑤ 西の軒 11.4 m → 屋根 → 隣の家・高い通路へ跳び降りる
      wall: 'plaster', n: [0, 1], face: -18.6, t0: 33.7, t1: 35.4,
      // 当たりの箱（look-pass.js が町の家と同じに塗る）。下端 −0.7 m＝木組みの横木が 0.2 + 2.9j（① の窓台 6.0 m と同じ高さ）
      house: { minX: 31.5, maxX: 38.8, minZ: -22.8, maxZ: -18.6, minY: -.7, top: 11.4 },
      holds: [
        { id: 'ne-sill', y: 6.0, kind: 'sill', t: [36.4, 38.1], a: .8 },
        { id: 'ne-sill2', y: 6.9, kind: 'sill', t: [33.3, 34.6] },
        { id: 'ne-loft', y: 8.7, kind: 'sill', small: true, t: [33.3, 34.6] },
        { id: 'ne-sill3', y: 9.6, kind: 'sill', t: [31.8, 32.8] },
        { id: 'ne-eave', y: 11.4, kind: 'eave', t: [31.6, 33.0] },
      ],
      route: { from: [37, 3.4, -17], to: [32.3, 11.4, -20.6] },
    },
  ].filter(s => !pick || pick.includes(s.id));
  if (!SITES.length) return;
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  // 取っ手ごとの幅（無ければ場所の幅）。追手がつかむ所は取っ手の a（無ければ場所の route.a、それも無ければ真ん中）
  const span = (s, h) => h.t || [s.t0, s.t1];
  const holds = [], routes = [];
  for (const s of SITES) {
    for (const h of s.holds) { const [t0, t1] = span(s, h); holds.push({ id: h.id, a: at(s, t0), b: at(s, t1), y: h.y, n: s.n, kind: h.kind === 'eave' ? 'eave' : 'sill', group: s.id }); }
    routes.push({ id: s.id + '-climb', from: s.route.from, to: s.route.to, path: s.holds.map(h => { const [t0, t1] = span(s, h); return { hold: h.id, a: h.a ?? s.route.a ?? (t1 - t0) / 2 }; }) });
    info.sites.push({ id: s.id, name: s.name, holds: s.holds.map(h => h.id) });
  }
  // 家を建てる所：当たりの箱を町の箱の一覧に足す（street-line.js の作りに乗せる＝facade-line.js と同じ）
  const houses = SITES.filter(s => s.house);
  if (houses.length) {
    const base = window.buildStreetLine;
    window.buildStreetLine = function buildWithHangWalls(ctx) {
      const result = base ? base.apply(this, arguments) : undefined;
      try { for (const s of houses) if (!s.built) { const H = s.house, b = ctx.ne(H.minX, H.minY, H.minZ, H.maxX, H.top, H.maxZ, 'slab'); b.hangWall = s.id; s.built = true; info.houses = (info.houses || 0) + 1; } }
      catch (e) { console.error('hang-walls', e); }
      return result;
    };
  }
  window.SKY_HANG_HOLDS = (window.SKY_HANG_HOLDS || []).concat(holds);
  window.SKY_HANG_ROUTES = (window.SKY_HANG_ROUTES || []).concat(routes);
  info.parts = SITES;
  // 見た目だけ（当たりなし）。漆喰の壁：窓（閉めた鎧戸・木の枠）と窓台・軒の桁（北の倉と同じ作り）。石の壁：石の持ち送りの帯と軒の石。
  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom;
    if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .9, metalness: 0 } : { color: hex });
    const timber = mat(0x64513f), leaf = mat(0x2f5d6b), slat = mat(0x284f5b), stone = mat(0x8e8f98), stoneDark = mat(0x777883);
    const group = new Group(); group.name = 'Hang walls dress';
    for (const s of SITES) {
      // 建てた家の下の石の土台（舗装より下・当たりなし。雲の上の町の家と同じに、崖の下へ下りていく）
      if (s.house && s.built) {
        const H = s.house, o = new Mesh(new Box(H.maxX - H.minX - .5, H.minY + 6, H.maxZ - H.minZ - .5), stone);
        o.position.set((H.minX + H.maxX) / 2, (H.minY - 6) / 2, (H.minZ + H.maxZ) / 2); o.userData.skyStaticBatch = true; group.add(o);
      }
      const [nx, nz] = s.n;
      // 面から外へ o・面に沿って t・高さ y に、外へ d・沿って w・高さ h の箱
      const add = (o, t, y, d, w, h, m) => {
        const o3 = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t);
        o3.position.set(x + nx * o, y, z + nz * o); o3.userData.skyStaticBatch = true; group.add(o3); return o3;
      };
      for (const h of s.holds) {
        const [t0, t1] = span(s, h), tm = (t0 + t1) / 2, L = t1 - t0;
        if (s.wall === 'stone') {
          // 石の持ち送りの帯：壁から 0.2 m 出た石。下に小さな持ち送りを 0.65 m おきに
          if (h.kind === 'eave') { add(.12, tm, h.y - .1, .24, L + .3, .2, stone); continue; }
          add(.1, tm, h.y - .09, .2, L, .18, stone);
          for (let t = t0 + .25; t <= t1 - .2; t += .65) add(.07, t, h.y - .3, .14, .2, .24, stoneDark);
          continue;
        }
        if (h.kind === 'eave') { add(.09, tm, h.y - .08, .18, L, .16, timber); continue; }
        // 窓台：壁から 0.16 m 出た厚い木。上面が取っ手の高さ。上に窓（木の枠と閉めた鎧戸 2 枚）
        add(.08, tm, h.y - .06, .16, L, .12, timber);
        const w = (h.small ? .75 : 1) * (L - .3), y0 = h.y + .02, y1 = h.y + (h.small ? .85 : 1.05), my = (y0 + y1) / 2;
        for (const k of [-1, 1]) add(.03, tm + k * (w / 2 + .05), my, .06, .1, y1 - y0 + .1, timber);
        add(.03, tm, y1 + .05, .06, w + .2, .1, timber);
        for (const k of [-1, 1]) { add(.015, tm + k * w / 4, my, .03, w / 2 - .02, y1 - y0, leaf); for (let y = y0 + .18; y < y1 - .08; y += .26) add(.022, tm + k * w / 4, y, .045, w / 2 - .1, .03, slat); }
      }
    }
    game.ue.add(group); info.dress = group.children.length;
  });
})();
