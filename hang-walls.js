// 町の壁の取っ手を、北の倉（facade-line.js）のほかの地区にも置く（旧市街、12/08）。docs/HANG_SITES_2026-12-08.md
// 本人：「全体マップのほんの一部分しか手加えてないんだね」→ 候補の壁を機械で洗い出し（tools/hang-sites.cjs）、決まり
// （AGENTS.md 2 章：地面から届かない・同じ屋根へ上がる 2 本めにしない・壁走りの壁／はしご／鉄棒・フック・綱・樽の近くを避ける）を満たす所に置く。
//   ② 取っ手＝当たりの無い見た目の物（窓台・軒・石の持ち送り）＋取っ手の線（ledge-hang.js）。追手も同じ取っ手を伝う（zombie-hang.js）。
// ?hangWalls=0 で全部外す（前の地図）。?hangWalls=tower,bridge のように名前で選べる。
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
  ].filter(s => !pick || pick.includes(s.id));
  if (!SITES.length) return;
  const at = (s, t) => s.n[0] ? [s.face, t] : [t, s.face];
  const holds = [], routes = [];
  for (const s of SITES) {
    for (const h of s.holds) holds.push({ id: h.id, a: at(s, s.t0), b: at(s, s.t1), y: h.y, n: s.n, kind: h.kind === 'eave' ? 'eave' : 'sill', group: s.id });
    routes.push({ id: s.id + '-climb', from: s.route.from, to: s.route.to, path: s.holds.map(h => ({ hold: h.id, a: s.route.a })) });
    info.sites.push({ id: s.id, name: s.name, holds: s.holds.map(h => h.id) });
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
      const [nx, nz] = s.n, tm = (s.t0 + s.t1) / 2, L = s.t1 - s.t0;
      // 面から外へ o・面に沿って t・高さ y に、外へ d・沿って w・高さ h の箱
      const add = (o, t, y, d, w, h, m) => {
        const o3 = new Mesh(new Box(nx ? d : w, h, nx ? w : d), m), [x, z] = at(s, t);
        o3.position.set(x + nx * o, y, z + nz * o); o3.userData.skyStaticBatch = true; group.add(o3); return o3;
      };
      for (const h of s.holds) {
        if (s.wall === 'stone') {
          // 石の持ち送りの帯：壁から 0.2 m 出た石。下に小さな持ち送りを 0.65 m おきに
          if (h.kind === 'eave') { add(.12, tm, h.y - .1, .24, L + .3, .2, stone); continue; }
          add(.1, tm, h.y - .09, .2, L, .18, stone);
          for (let t = s.t0 + .25; t <= s.t1 - .2; t += .65) add(.07, t, h.y - .3, .14, .2, .24, stoneDark);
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
