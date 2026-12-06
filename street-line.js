// 通りの上の道（旧市街・西の広場、2026-12-06）。docs/STREET_LINE_2026-12-06.md
// 本人：「参考にして欲しかったのは、街並み的な足場を使ってパルクールしてる感。例えば電柱とか」（アサシン クリード ユニティの動画
// 4:58〜5:45＝通りの上を、壁から出た物だけで渡る）。足場用に浮かべた箱ではなく、町に普通にある物が足場になる。
//
// 1) 着せ替え（既定で有効・見た目だけ。当たり判定・高さ・経路は同じ）
//    西の広場の中段（4.2〜4.4 m）は、黄色い梁・黄色い木箱・緑／赤／青の積み荷でできている。この道の範囲だけ、黄色を木に替える。
//    * 黄色い梁（0xf0c53c）→ 木の梁（マップデータの木の色 0x8ea4bd。look-pass.js が板張りに塗る）
//    * 黄色い木箱（0xe3b84a）→ 積み荷の木の色（look-pass.js の CRATE_WOOD の 1 色め）
//    緑／赤／青の積み荷は、look-pass.js が木の 3 色に塗る（まとめられていない箱が塗られていなかったのを 12/06 に直した）。
// 2) 足す足場（?street=1 のときだけ。順位対象の地図なので、既定で有効にするときはランキングの版を上げる）
//    赤い積み荷の上（4.2 m）から東へ：
//      3 m 跳ぶ → 物置の板屋根（家 #25 の南の壁に付いた小屋・看板つき。西に木箱 1.2 m）→ 通りをまたぐ梁（幅 0.6 m・長さ 4 m）→ 家 #67 の西の壁を 2.8 m よじ登る
//      → 屋根（7 m）→ 2 m 跳んで中央の屋上（8 m）。
//    * 動きは通常の物理だけ（加速も自動操作もない）。目印（黄・橙）は付けない。
//    * 屋根と梁は、経路の点が乗る位置と幅にしてある（梁の中心は z = 6）。追手も跳んで渡る（西の町は追手が跳ぶ）。
//    * 物置は地面まで当たりがある（追手は木箱から上がる）。梁の下は 4 m 空いている（地面を走る人の頭に当たらない）。
// ?street=0 で全部外す（前の色・前の地図）。
(() => {
  const params = new URLSearchParams(location.search), mode = params.get('street');
  const OFF = mode === '0' || params.get('walls') === 'plain' && mode !== '1', LINE = mode === '1'; // ?walls=plain は前の色のまま
  const WOOD = 0x8ea4bd, CRATE = 0x5f9c6c, YELLOW_BEAM = 0xf0c53c, YELLOW_CRATE = 0xe3b84a;
  // 着せ替える範囲：広場の中段の道（黄色い梁 2 本・梁の継ぎ目の台・黄色い木箱 5 つ）
  const DRESS = { minX: -45, maxX: -29, minZ: 4.9, maxZ: 11.3, maxY: 4.5 };
  const START = { minX: -30.8, maxX: -29.2, minZ: 5, maxZ: 6.6, top: 4.2 };   // 赤い積み荷（既存）
  const CANOPY = { minX: -26.2, maxX: -24, minZ: 5, maxZ: 6.4, top: 4.2, thick: .2 };
  const STEP = { minX: -27.1, maxX: -26.3, minZ: 5.5, maxZ: 6.4, top: 1.2 };       // 物置の西の木箱（経路の点 (-27, 6) が乗る）
  const BEAM = { minX: -24, maxX: -20, minZ: 5.7, maxZ: 6.3, top: 4.2, thick: .2 };
  const HOUSE = { minX: -20, maxX: -16, minZ: 3, maxZ: 8, top: 7 };            // 家 #67（既存）
  // 試作の 2 回め（12/06、本人「Aで進めて」＝先に全部置いて実機で感じを見る。安全地帯の検査は残す道だけ後で）。?street=1 のときだけ。
  //   北の通り（家 #12 と家 #24 の間、幅 5.5 m）：通りをまたぐ梁（#12 の屋根 4.2 m → #24 の壁、+1.3 m）。3 m 東に既存の板の坂（#12 → #25）がある。
  //   東の通り（家 #25 と中央の建物の間。地上で一番詰む所）：柱の頭 2 つ（#12 の東の端 4.2 m → 柱 → 柱 → 頭上の渡し板 6.2〜6.7 m か #25 の屋根 6.4 m）、
  //     北の柱の西に荷車（地面 → 荷車 1.2 m → 柱の頭 +3.0 m）。3 本めは置かない：z 1〜1.8 に既存の渡し板（#25 → #67、下面 6.2 m）があり、その下を跳ぶと頭が当たる。
  //   広場の西：高い石柱の北の面の張り出し（西の倉庫の屋根 4.6 m ↔ 広場の梁の列 4.4 m。今は 4.2 m のすき間）
  //   広場の南：柱の頭（青い積み荷 4.4 m ↔ 南のデッキ 4.6 m・家 #81 の屋根 4.0 m。ジップの綱から南へ 1.3 m 以上離してある）
  const NORTH_BEAM = { minX: -30.3, maxX: -29.7, minZ: -6.5, maxZ: -1, top: 4.2, thick: .2 };
  const POLES = [
    { id: 'pole-east-1', x: -22, z: -3.7, top: 4.2, cap: 1 },   // 東の通り
    { id: 'pole-east-2', x: -22, z: -.9, top: 4.2, cap: 1 },
    { id: 'pole-plaza', x: -31, z: 10.8, top: 4.4, cap: 1.2 },  // 広場の南
  ];
  const CART = { minX: -23.9, maxX: -22.7, minZ: -4.3, maxZ: -3.1, top: 1.2 };
  const LEDGE = { minX: -48.5, maxX: -46.1, minZ: 7.9, maxZ: 8.4, top: 4.5, thick: .2 };
  // 試作の 3 回め（12/06 夜、本人「まだまだ」→ 通り沿いに進む道）。動画の中心は、壁に付いた物を伝って通り沿いに進む動き。
  //   西の町で、高くて長く、前が空いている壁は中央の建物の西の壁（長さ 28 m・高さ 8 m）だけ。ところがこの壁は壁走りの壁で、
  //   壁から 1.47 m 以内（ke + 1.15）で跳ぶと壁走りに入って 9.3 m/s で流される。壁に付けた腕木・庇 5 つは渡れなかった（取りやめ）。
  //   → 壁から 2.3 m 以上離した柱の頭の列（看板柱と電柱）にした：北の窓破りの台（4.2 m）→ 柱 4 本 → 家 #67 の屋根（7 m）。両向きに走れる。
  //     地面からは、今ある卓（1.12 m、x −18.5 z −2.5）→ 3 本め。4 本めは西へ寄せ、東の通りの柱（x −22）から横に渡れる（列が 2 本 → 網になる）。
  //     荷車と入口の庇は置かない：卓があるので荷車は同じ役、南のデッキ → 家 #67 の屋根は庇なしでそのまま跳べた（足しても行動が増えない）。
  //     4 本めの北の頭上（z 1〜1.8）に既存の渡し板（下面 7.0〜7.2 m）がある。家 #67 の屋根から北へ跳ぶと、この板の上に着く（柱へは下りない）。
  POLES.push(
    { id: 'pole-wall-1', x: -17.2, z: -8.6, top: 4.2, cap: 1, sign: 1 },
    { id: 'pole-wall-2', x: -17, z: -5.8, top: 4.2, cap: 1 },
    { id: 'pole-mid', x: -19.6, z: -6.4, top: 4.2, cap: 1 },
    { id: 'pole-wall-3', x: -16.9, z: .7, top: 4.2, cap: 1, sign: 1 },
  );
  const info = { mode: OFF ? 'off' : LINE ? 'line' : 'dress', DRESS, START, CANOPY, STEP, BEAM, HOUSE, NORTH_BEAM, POLES, CART, LEDGE, dressed: 0, built: false };

  function build({ ne, jn }) {
    if (OFF) return info;
    for (const b of jn) {
      if (b.off || b.hidden || b.shape || b.minX < DRESS.minX || b.maxX > DRESS.maxX || b.minZ < DRESS.minZ || b.maxZ > DRESS.maxZ || b.maxY > DRESS.maxY) continue;
      if (b.tint === YELLOW_BEAM) { b.tint = WOOD; b.streetDress = 'beam'; info.dressed++; }
      else if (b.tint === YELLOW_CRATE) { b.tint = CRATE; b.streetDress = 'crate'; info.dressed++; }
    }
    if (!LINE) return info;
    // 試作：西の町ぜんぶの黄色い梁・木箱も木にする（窓枠の目印などの細い物・窓破りと戻り道の部品は除く）
    for (const b of jn) {
      if (b.off || b.hidden || b.shape || b.maxX > -14.2 || b.maxY > 7.5 || b.windowDive || b.returnLink || !['slab', 'beam'].includes(b.type)) continue;
      if (Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < .5) continue;
      if (b.tint === YELLOW_BEAM) { b.tint = WOOD; b.streetDress = 'beam'; info.dressed++; }
      else if (b.tint === YELLOW_CRATE) { b.tint = CRATE; b.streetDress = 'crate'; info.dressed++; }
    }
    // 物置（家の壁に付いた小屋）と、その板屋根。下が空いた庇だけだと追手が直接上がれず、屋根の西の角で止まって撃つだけで
    // 2 分持つ回があった（48 回中 1 回・89 秒が 1 回）。地面まで当たりのある小屋にして、木箱（1.2 m）→ 屋根（+3.0 m）で追手が上がれるようにする。
    const shed = ne(CANOPY.minX, 0, CANOPY.minZ, CANOPY.maxX, CANOPY.top - CANOPY.thick, CANOPY.maxZ, 'slab'); shed.streetLine = 'shed';
    const canopy = ne(CANOPY.minX, CANOPY.top - CANOPY.thick, CANOPY.minZ, CANOPY.maxX, CANOPY.top, CANOPY.maxZ, 'beam');
    canopy.tint = WOOD; canopy.streetLine = 'canopy';
    const crate = ne(STEP.minX, 0, STEP.minZ, STEP.maxX, STEP.top, STEP.maxZ, 'slab'); crate.tint = CRATE; crate.streetLine = 'crate';
    const beam = ne(BEAM.minX, BEAM.top - BEAM.thick, BEAM.minZ, BEAM.maxX, BEAM.top, BEAM.maxZ, 'beam');
    beam.tint = WOOD; beam.streetLine = 'beam';
    // 試作の 2 回め
    const thin = (o, tag) => { const b = ne(o.minX, o.top - o.thick, o.minZ, o.maxX, o.top, o.maxZ, 'beam'); b.tint = WOOD; b.streetLine = tag; return b; };
    thin(NORTH_BEAM, 'north-beam'); thin(LEDGE, 'ledge');
    for (const p of POLES) {
      const post = ne(p.x - .25, 0, p.z - .25, p.x + .25, p.top - .2, p.z + .25, 'slab'); post.tint = CRATE; post.streetLine = p.id + '-post';
      const cap = ne(p.x - p.cap / 2, p.top - .2, p.z - p.cap / 2, p.x + p.cap / 2, p.top, p.z + p.cap / 2, 'beam'); cap.tint = WOOD; cap.streetLine = p.id;
    }
    const cart = ne(CART.minX, 0, CART.minZ, CART.maxX, CART.top, CART.maxZ, 'slab'); cart.tint = CRATE; cart.streetLine = 'cart';
    info.built = true;
    return info;
  }
  window.SKY_STREET_LINE = info;
  window.buildStreetLine = build;

  // 見た目だけの小物（当たり判定なし・1 つのグループ）：物置の軒と看板、梁の受けと下がった布。
  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !info.built || window.skyPracticeMode) return;
    const { Box, Mesh, Group, Standard, Basic, Cylinder } = game.Geom;
    if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .9, metalness: 0 } : { color: hex });
    const timber = mat(0x6e4f36), board = mat(0x8f6a49), panel = mat(0xd9ccb0), iron = mat(0x3a3f45), clothA = mat(0x6c7a86), clothB = mat(0xcfc5ad);
    const group = new Group(); group.name = 'Street line dress';
    const add = (w, h, d, x, y, z, m, rx = 0, rz = 0) => { const o = new Mesh(new Box(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.rotation.z = rz; o.userData.skyStaticBatch = true; group.add(o); return o; };
    const C = CANOPY, B = BEAM, cx = (C.minX + C.maxX) / 2, depth = C.maxZ - C.minZ;
    // 物置：板屋根の軒（南と東西へ少し出る）、南の面の看板（板＋淡い面）、戸の枠（塗りではなく木の枠だけ。入口ではないので開口は描かない）
    add(C.maxX - C.minX + .24, .08, depth + .16, cx, C.top - .04, C.minZ + depth / 2 + .08, timber);
    const signY = 2.9, signZ = C.maxZ + .05;
    add(1.15, .5, .07, cx, signY, signZ, board); add(.95, .34, .09, cx, signY, signZ, panel);
    for (const x of [cx - .5, cx + .5]) add(.05, .16, .05, x, signY + .33, signZ, iron);
    // 梁：両端の受け（壁の持ち送り）と、下がった布 3 枚（青灰・生成り。赤・黄は使わない）
    const bz = (B.minZ + B.maxZ) / 2, by = B.top - B.thick;
    for (const x of [B.minX + .18, B.maxX - .18]) add(.3, .5, B.maxZ - B.minZ + .16, x, by - .25, bz, timber);
    [[-23.1, .62, clothA], [-22.1, .78, clothB], [-21.0, .56, clothA]].forEach(([x, h, m]) => add(.55, h, .03, x, by - h / 2 - .02, bz, m));
    add(B.maxX - B.minX - .5, .03, .03, (B.minX + B.maxX) / 2, by - .02, bz, iron);
    // --- 試作の 2 回め ---
    const cloths = (x0, x1, z0, z1, y, list) => list.forEach(([t, h, m]) => { const alongX = x1 - x0 > z1 - z0, x = alongX ? x0 + (x1 - x0) * t : (x0 + x1) / 2, z = alongX ? (z0 + z1) / 2 : z0 + (z1 - z0) * t; add(alongX ? .55 : .03, h, alongX ? .03 : .55, x, y - h / 2 - .02, z, m); });
    // 北の通りの梁：#12 側の受け、#24 の壁の受け、布 4 枚
    { const N = NORTH_BEAM, nx = (N.minX + N.maxX) / 2, ny = N.top - N.thick;
      for (const z of [N.minZ + .18, N.maxZ - .18]) add(N.maxX - N.minX + .16, .5, .3, nx, ny - .25, z, timber);
      cloths(N.minX, N.maxX, N.minZ, N.maxZ, ny, [[.22, .7, clothB], [.4, .55, clothA], [.6, .8, clothA], [.8, .6, clothB]]); }
    // 柱の頭：台の下の方杖 4 本（斜め）と、柱に巻いた鉄の帯
    for (const p of POLES) { const y = p.top - .2, r = p.cap / 2 - .08;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = add(dx ? .5 : .09, .09, dz ? .5 : .09, p.x + dx * (.25 + r) / 2, y - .22, p.z + dz * (.25 + r) / 2, timber); if (dx) o.rotation.z = dx * .7; else o.rotation.x = -dz * .7; }
      for (const h of [1.1, 2.6]) add(.56, .07, .56, p.x, h, p.z, iron);
      // 看板柱：台の西の縁から下がる看板（広場の側を向く）
      if (p.sign) { const sx = p.x - p.cap / 2 + .1; for (const z of [p.z - .3, p.z + .3]) add(.04, .26, .04, sx, y - .13, z, iron); add(.07, .5, .86, sx, y - .5, p.z, board); add(.09, .34, .7, sx, y - .5, p.z, panel); } }
    // 荷車：車輪 4 つ（円柱）、轅（ながえ）2 本、荷台の縁
    for (const K of [CART]) { const kx = (K.minX + K.maxX) / 2, kz = (K.minZ + K.maxZ) / 2;
      if (Cylinder) for (const x of [K.minX + .3, K.maxX - .3]) for (const z of [K.minZ - .05, K.maxZ + .05]) { const w = new Mesh(new Cylinder(.34, .34, .08, 12), iron); w.rotation.x = Math.PI / 2; w.position.set(x, .34, z); w.userData.skyStaticBatch = true; group.add(w); }
      for (const z of [K.minZ + .12, K.maxZ - .12]) add(1.1, .06, .06, K.minX - .5, .62, z, timber, 0, .18);
      add(K.maxX - K.minX + .1, .08, K.maxZ - K.minZ + .1, kx, K.top - .04, kz, timber); }
    // 石柱の張り出し：下の持ち送り 3 つ
    { const G = LEDGE; for (const t of [.12, .5, .88]) add(.16, .4, G.maxZ - G.minZ, G.minX + (G.maxX - G.minX) * t, G.top - G.thick - .2, (G.minZ + G.maxZ) / 2, timber); }
    // 既にある広場の梁 3 本（z = 8 の列と南へのびる 1 本）の下にも布：物干しの梁に見せる
    cloths(-43.6, -39.4, 7.7, 8.3, 4.0, [[.15, .6, clothA], [.5, .75, clothB], [.85, .55, clothA]]);
    cloths(-36.4, -32.4, 7.7, 8.3, 4.0, [[.2, .7, clothB], [.6, .55, clothA]]);
    cloths(-45.3, -44.7, 9.4, 13, 4.0, [[.2, .6, clothA], [.55, .8, clothB], [.9, .55, clothA]]);
    game.ue.add(group); info.dress = group.children.length;
  });
})();
