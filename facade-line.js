// 北の線を東へ（旧市街、12/08。12/08 から既定。?facade=0 で前の地図）。docs/FACADE_LINE_2026-12-08.md
// 本人：「鉄棒移動とかフックはもう既にあるしそこに頼りすぎると面白みがない。アサシン クリードにあるような取っ手とかを上手くジャンプで
// 渡って、足場を攻略して移動するような地形がいい」「➀➁どちらも適材適所で入れたい」。
//   ① 立てる足場（荷揚げ台）：本物の箱・経路の点が乗る（追手も跳んで来る）
//   ② ぶら下がる取っ手（窓台・軒）：当たりのない見た目の物＋取っ手の線（ledge-hang.js）。追手も同じ取っ手を伝う（zombie-hang.js の道）
// 道：中央の北の張り出し #110（4.0 m）の東の手すりの切れ目 → 2 m 跳ぶ → ① 荷揚げ台（4.6 m）→ 斜めに跳んで ② 窓台（6.7 m）につかまる
//   → 跳び上がって ② 軒（8.6 m）→ よじ登る → 北の倉の屋根（8.6 m）→ 3 m の路地を跳ぶ → 隣の家（7.4 m）→ 既にある高い通路（7.4 m）
//   → 階段で東の倉の台 #156（3.4 m）。中央の屋上（8 m）を通らない、西の網 ↔ 東の網の道（tools/route-map の「北の線」の東の続き）。
// 北の倉の屋根は、取っ手か、中央の屋上の角からの広い隙間の決め技（12/26、gap-far-pairs.js。本人の希望）でないと上がれない（荷揚げ台から 4.0 m 上・地面から 8.6 m）。荷揚げ台から跳んで届く手の高さは 7.9 m まで
// （足 4.6 + 跳び 1.3 + 手 2.0）なので、軒（つかめるのは 8.15 m から）には届かず、窓台を通る。地面からは何もつかめない（窓台は 6.7 m）。
(() => {
  const params = new URLSearchParams(location.search), ON = params.get('facade') !== '0';
  const info = window.SKY_FACADE_LINE = { on: ON, built: false, boxes: 0 };
  if (!ON) return;
  const WOOD = 0x8ea4bd;
  const GATE = { x0: 13.85, x1: 14, z0: -16.6, z1: -14.4 };                         // #110 の東の手すりの切れ目
  const DECK = { minX: 15.6, maxX: 18.8, minZ: -16.3, maxZ: -14.7, top: 4.6, thick: .2 };  // ① 荷揚げ台（経路の点 x 16〜18・z −16, −15。#110 から 1.6 m 跳ぶ）
  const WAREHOUSE = { minX: 18.8, maxX: 23, minZ: -20.5, maxZ: -14.7, top: 8.6 };        // 北の倉（中央の屋上の角から 4.8 m・南の坂から 6 m＝跳んで届かない）
  const NEIGHBOUR = { minX: 26, maxX: 30.3, minZ: -20.5, maxZ: -13.5, top: 7.4 };      // 隣の家（東の端は高い通路 x 30.5 に付く）
  const SILL = { z0: -18.7, z1: -17.3, y: 6.7 };                                        // ② 窓台（北の倉の西の壁。壁の木組みの横木 6.7 m と同じ高さ）
  const EAVE = { z0: -20.4, z1: -16.9, y: 8.6 };                                        // ② 軒（荷揚げ台の上は外す）
  info.parts = { GATE, DECK, WAREHOUSE, NEIGHBOUR, SILL, EAVE };
  // 取っ手（ledge-hang.js が読み込みのあとで足す）と、追手の道（zombie-hang.js）
  window.SKY_HANG_HOLDS = (window.SKY_HANG_HOLDS || []).concat([
    { id: 'fw-sill', a: [WAREHOUSE.minX, SILL.z0], b: [WAREHOUSE.minX, SILL.z1], y: SILL.y, n: [-1, 0], kind: 'sill' },
    { id: 'fw-eave', a: [WAREHOUSE.minX, EAVE.z0], b: [WAREHOUSE.minX, EAVE.z1], y: EAVE.y, n: [-1, 0], kind: 'eave' },
  ]);
  window.SKY_HANG_ROUTES = (window.SKY_HANG_ROUTES || []).concat([
    // 荷揚げ台 → 窓台（真ん中）→ 軒 → 屋根。帰りは同じ道を逆に（軒から降りてぶら下がる → 窓台 → 台へ跳び降りる）
    { id: 'fw-climb', from: [WAREHOUSE.minX - .8, DECK.top, -16], to: [WAREHOUSE.minX + 1.2, WAREHOUSE.top, -18], path: [{ hold: 'fw-sill', a: .7 }, { hold: 'fw-eave', a: 2.4 }] },
  ]);
  const base = window.buildStreetLine;
  window.buildStreetLine = function buildWithFacade(ctx) {
    const result = base ? base.apply(this, arguments) : undefined;
    try { build(ctx); } catch (e) { console.error('facade-line', e); }
    return result;
  };
  function build({ ne, jn }) {
    if (info.built) return;
    // 1) #110 の東の手すりを 2 つに分けて、1.6 m の切れ目を作る
    const rail = jn.find(b => !b.off && b.type === 'beam' && Math.abs(b.minX - GATE.x0) < .01 && Math.abs(b.maxX - GATE.x1) < .01 && b.minZ < GATE.z0 && b.maxZ > GATE.z1 && b.minY >= 3.9);
    if (rail) {
      const [z0, z1, y0, y1] = [rail.minZ, rail.maxZ, rail.minY, rail.maxY];
      rail.off = true; if (rail.mesh) rail.mesh.visible = false;
      for (const [a, b] of [[z0, GATE.z0], [GATE.z1, z1]]) { const p = ne(GATE.x0, y0, a, GATE.x1, y1, b, 'beam'); p.facadeLine = 'rail'; if (rail.tint != null) p.tint = rail.tint; }
      info.gate = true;
    }
    // 2) 家 2 軒（漆喰の壁と屋根は look-pass.js が町の家と同じに塗る）
    for (const [H, tag] of [[WAREHOUSE, 'warehouse'], [NEIGHBOUR, 'neighbour']]) { const b = ne(H.minX, 0, H.minZ, H.maxX, H.top, H.maxZ, 'slab'); b.facadeLine = tag; }
    // 3) ① 荷揚げ台（木の板の色＝deck-frame.js が桁と方杖を付ける）
    const deck = ne(DECK.minX, DECK.top - DECK.thick, DECK.minZ, DECK.maxX, DECK.top, DECK.maxZ, 'beam'); deck.tint = WOOD; deck.facadeLine = 'deck';
    info.built = true; info.boxes = 3 + (rail ? 2 : 0);
  }
  // 見た目だけ（当たりなし）：窓台の窓（閉めた鎧戸・木の枠・突き出た窓台）。窓台＝取っ手の線と同じ高さ・同じ長さ。
  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !info.built) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom;
    if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .9, metalness: 0 } : { color: hex });
    const timber = mat(0x64513f), leaf = mat(0x2f5d6b), slat = mat(0x284f5b);
    const group = new Group(); group.name = 'Facade line dress';
    const add = (w, h, d, x, y, z, m) => { const o = new Mesh(new Box(w, h, d), m); o.position.set(x, y, z); o.userData.skyStaticBatch = true; group.add(o); return o; };
    const x = WAREHOUSE.minX, zc = (SILL.z0 + SILL.z1) / 2, L = SILL.z1 - SILL.z0;
    // 窓台（取っ手）：壁から 0.16 m 出た厚い木。上面が取っ手の高さ
    add(.16, .12, L, x - .08, SILL.y - .06, zc, timber);
    // 窓：木の枠と、閉めた鎧戸 2 枚（窓破りの開いた穴と紛らわしくしない）
    const y0 = SILL.y + .02, y1 = SILL.y + 1.15, my = (y0 + y1) / 2, w = L - .3;
    for (const s of [-1, 1]) add(.06, y1 - y0 + .1, .1, x - .03, my, zc + s * (w / 2 + .05), timber);
    add(.06, .1, w + .2, x - .03, y1 + .05, zc, timber);
    for (const s of [-1, 1]) { add(.03, y1 - y0, w / 2 - .02, x - .015, my, zc + s * w / 4, leaf); for (let y = y0 + .18; y < y1 - .08; y += .26) add(.045, .03, w / 2 - .1, x - .022, y, zc + s * w / 4, slat); }
    // 軒（取っ手）：屋根の縁に沿った軒桁。荷揚げ台の上には付けない
    add(.18, .16, EAVE.z1 - EAVE.z0, x - .09, EAVE.y - .08, (EAVE.z0 + EAVE.z1) / 2, timber);
    game.ue.add(group); info.dress = group.children.length;
  });
})();
