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
//    4 回め（市場の通り）：北の通りの東の半分と家 #25 の東の面に、屋台・店の庇・物干し台・荷車。先に通りの絵を作り、その物を足場にする（下の KIOSKS・AWNINGS・BALCONY）。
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
  //   （↓ 東の通りの柱の頭 2 つと荷車は 4 回めで外した。荷車は #12 の南東の角へ）
  //   東の通り（家 #25 と中央の建物の間。地上で一番詰む所）：柱の頭 2 つ（#12 の東の端 4.2 m → 柱 → 柱 → 頭上の渡し板 6.2〜6.7 m か #25 の屋根 6.4 m）、
  //     北の柱の西に荷車（地面 → 荷車 1.2 m → 柱の頭 +3.0 m）。3 本めは置かない：z 1〜1.8 に既存の渡し板（#25 → #67、下面 6.2 m）があり、その下を跳ぶと頭が当たる。
  //   広場の西：高い石柱の北の面の張り出し（西の倉庫の屋根 4.6 m ↔ 広場の梁の列 4.4 m。今は 4.2 m のすき間）
  //   広場の南：柱の頭（青い積み荷 4.4 m ↔ 南のデッキ 4.6 m・家 #81 の屋根 4.0 m。ジップの綱から南へ 1.3 m 以上離してある）
  const NORTH_BEAM = { minX: -30.3, maxX: -29.7, minZ: -6.5, maxZ: -1, top: 4.2, thick: .2 };
  const POLES = [];   // 広場の南の柱の頭（2 回め）は 5 回めで外した（柱の頭・台だけの物は置かない）
  const LEDGE = { minX: -48.5, maxX: -46.1, minZ: 7.9, maxZ: 8.4, top: 4.5, thick: .2 };
  // 試作の 3 回め（12/06 夜）：交差点を囲む柱の頭の輪 → 本人「棒を置いただけ。街並み感がない」→ 取りやめ（東の通りの柱 2 本も外した）。
  // 試作の 4 回め（同）：**市場の通り**。先に「店の並ぶ通り」の絵を作り、その店の物を足場にする。足場を使わなくても通りに見えること。
  //   北の通り（家 #12 と家 #24・#25 の間、幅 5.5 m）の東の半分と、家 #25 の東の面（交差点の西）。どれも家の壁に付いた物（壁走りの壁は使わない）。
  //   上りは壁沿いに段を上がる。下りは壁沿いには進めない（縁で止まる。跳ぶと 4 m 以上飛ぶ）ので、通りを挟んだ向かいの物へ跳ぶ（向かいの壁が受け止める）。
  //   高さを段にする：屋台 2.4 m（地面まで当たりがある小屋。地面からよじ登れる・追手も登れる）→ 店の庇 3.4〜3.5 m（地面からは届かない）
  //   → 物干し台 4.4 m・庇 4.6 m → 屋根（#12 4.2 m・#25 6.4 m・#67 7 m）。通りを挟んだ向かいへは 2.8〜3 m 跳ぶ。
  //   置けない所：x −27.62〜−26.38 の #12 の壁ぎわ（頭上の渡し板が 4 m）、z 1〜1.8 の高い所（頭上の渡し板）、家 #67 の北の壁（はしご）、
  //   中央の建物の西の壁（壁走り）、爆風樽 (−18.5, −2.5) から 3.5 m 以内。out は壁から外へ出る向き。
  const KIOSKS = [
    // 北の通りの屋台 2（kiosk-north・kiosk-south）は 5 回めで外した（差し掛け LEANTOS に替えた）
    { id: 'kiosk-east', minX: -24, maxX: -22.8, minZ: .9, maxZ: 2.5, top: 2.4, out: [1, 0] },         // #25 の東の壁
  ];
  const AWNINGS = [
    // 北の通りの庇 2（awning-12・awning-25n）は 5 回めで外した（同じ場所に差し掛け）
    { id: 'awning-25e', minX: -24, maxX: -22.7, minZ: 2.8, maxZ: 5, top: 3.5, out: [1, 0] },         // #25 の東の壁
    { id: 'awning-67', minX: -21.3, maxX: -20, minZ: 3.2, maxZ: 5.4, top: 4.6, out: [-1, 0] },       // #67 の西の壁（向かい）
  ].map(o => ({ ...o, thick: .15 }));
  // 物干し台：#25 の北東の角を回る（北の面と東の面の 2 箱で L 字）
  const BALCONY = [
    { id: 'balcony-north', minX: -25.2, maxX: -22.7, minZ: -2.3, maxZ: -1, top: 4.4, out: [0, -1] },
    { id: 'balcony-east', minX: -24, maxX: -22.7, minZ: -1, maxZ: .6, top: 4.4, out: [1, 0] },
  ].map(o => ({ ...o, thick: .2 }));
  // 試作の 5 回め（12/06 深夜）：動画の 90 コマを見て、設計図を引いてから置いた（docs/STREET_LINE_2026-12-06.md 12 章・docs/street-blueprint-*.png）。
  //   壁A＝中央の建物の西の壁（長さ 28 m・高さ 8 m）。動画 5:16〜5:36 の「窓ごとにくり返す壁の小物を伝って、通りと平行に進む」を写す。
  //   壁A は壁走りの壁（wall-jump-spots.js）なので、?street=1 のときだけ壁の箱を高さ 4.0 m で上下に分け、上の箱の壁走りを切る（wr=false）。
  //   地面からの壁走り（足は最大 1.76 m・頭 約 3.6 m）は下の箱で今のまま。棚の下面は 4.0 m。
  //   棚は 3 つとも上面 4.2 m（北と南の窓破りの台と同じ高さ）・出 1.1 m（追手の経路の点 x = −15 が乗る）。切れ目は 2.6〜2.8 m（跳ぶ）。
  const WALL_A = { x: -14, split: 4.0, spans: [[-11.1, -1.5], [1.5, 7]], windows: [-9.6, -7.2, -4.1, -2.05, 0, 2.4, 4.8, 7.2, 9.6], ladder: -5.5 };
  const SHELVES = [
    //   壁A には地面から屋上へのはしご（z −5.5、幅 1.1 m）がある。棚ははしごの両側に分け、はしごは切れ目（1.35 m）の中に残す（登る人の頭に当てない）。
    //   爆風樽 (−18.5, −2.5) から 3.5 m 以内（この出だと z −3.33〜−1.67）には置かない。短い棚（1.45 m）に降りられるのは着地の補助（edge-assist.js）があるから。
    { id: 'shelf-rack', minZ: -10.4, maxZ: -6.2 },     // ① 窓の下の鉄の棚に板を渡した物（窓 2 つ分。動画 5:18〜5:29・5:41）
    { id: 'shelf-rack-b', minZ: -4.85, maxZ: -3.4 },   // ①' はしごの南の窓 1 つ分（動画 5:04〜5:06・1:52〜1:55 の「窓から窓へ跳ぶ」）
    { id: 'shelf-balcony', minZ: -1.2, maxZ: 1.4 },    // ② 扉の上の木のバルコニー（5:01）
    { id: 'shelf-sill', minZ: 4.0, maxZ: 8.4 },        // ③ 窓台の石の帯（5:31〜5:36）。西へ跳ぶと家 #67 の屋根（7 m）へよじ登れる
  ].map(o => ({ ...o, minX: -15.1, maxX: -14, top: 4.2, thick: .2, out: [-1, 0] }));
  //   北の通り：動画 1:44〜1:51 の「家の前の板葺きの差し掛け → 路地を跳んで向かいの差し掛け」。閉めた物置で、地面まで当たりがある（追手も登れる）。
  //   荷車（1.2 m）→ 南（3.0 m）→ 2.7 m 跳ぶ → 北（3.0 m）→ 物干し台（4.4 m）→ #25 の屋根。頭上の板の坂（x −27.3〜−26.7）の下の #12 側は空ける。
  const LEANTOS = [
    { id: 'leanto-north', minX: -29.4, maxX: -25.3, minZ: -2.5, maxZ: -1, top: 3.0, out: [0, -1], bays: 2 },   // #24・#25 の北の壁
    { id: 'leanto-south', minX: -26.2, maxX: -23.0, minZ: -6.5, maxZ: -5.2, top: 3.0, out: [0, 1], bays: 1 },  // #12 の南の壁（向かい）
  ].map(o => ({ ...o, thick: .15 }));
  const CART = { minX: -22.8, maxX: -21.6, minZ: -6.4, maxZ: -5.2, top: 1.2 };   // #12 の南東の角。荷車 → 庇（+2.2 m）
  const info = { mode: OFF ? 'off' : LINE ? 'line' : 'dress', DRESS, START, CANOPY, STEP, BEAM, HOUSE, NORTH_BEAM, POLES, CART, LEDGE, KIOSKS, AWNINGS, BALCONY, WALL_A, SHELVES, LEANTOS, dressed: 0, split: 0, built: false };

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
    // 試作の 4 回め：市場の通り
    for (const k of KIOSKS) { const b = ne(k.minX, 0, k.minZ, k.maxX, k.top, k.maxZ, 'slab'); b.tint = CRATE; b.streetLine = k.id; }
    for (const o of [...AWNINGS, ...BALCONY]) thin(o, o.id);
    // 試作の 5 回め：壁A を上下に分ける（上の箱は壁走りなし）・棚 3 つ・差し掛け 2 つ
    for (const w of [...jn]) {
      if (w.type !== 'mono' || w.off || w.minX !== WALL_A.x || w.maxX !== WALL_A.x + 1 || w.minY > 0 || w.maxY !== 8 || !WALL_A.spans.some(([a, b]) => Math.abs(w.minZ - a) < .01 && Math.abs(w.maxZ - b) < .01)) continue;
      const upper = ne(w.minX, WALL_A.split, w.minZ, w.maxX, w.maxY, w.maxZ, 'mono');
      for (const k in w) if (!(k in upper)) upper[k] = w[k];
      upper.wr = false; upper.streetSplit = 'upper'; upper.lookLike = w; w.lookTop = w.maxY; w.maxY = WALL_A.split; w.streetSplit = 'lower'; info.split++;   // lookLike・lookTop：壁の塗り（look-pass.js）は元の 1 枚の壁として塗る
    }
    for (const o of SHELVES) thin(o, o.id);
    for (const o of LEANTOS) { const b = ne(o.minX, 0, o.minZ, o.maxX, o.top - o.thick, o.maxZ, 'slab'); b.tint = CRATE; b.streetLine = o.id + '-body'; thin(o, o.id); }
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
      for (const h of [1.1, 2.6]) add(.56, .07, .56, p.x, h, p.z, iron); }
    // 荷車：車輪 4 つ（円柱）、轅（ながえ）2 本、荷台の縁
    for (const K of [CART]) { const kx = (K.minX + K.maxX) / 2, kz = (K.minZ + K.maxZ) / 2;
      if (Cylinder) for (const x of [K.minX + .3, K.maxX - .3]) for (const z of [K.minZ - .05, K.maxZ + .05]) { const w = new Mesh(new Cylinder(.34, .34, .08, 12), iron); w.rotation.x = Math.PI / 2; w.position.set(x, .34, z); w.userData.skyStaticBatch = true; group.add(w); }
      for (const z of [K.minZ + .12, K.maxZ - .12]) add(1.1, .06, .06, K.minX - .5, .62, z, timber, 0, .18);
      add(K.maxX - K.minX + .1, .08, K.maxZ - K.minZ + .1, kx, K.top - .04, kz, timber); }
    // --- 試作の 4 回め：市場の通り ---
    // 壁に沿う向き（along）と壁から出る向き（out）で置く。u = 沿う向きの位置（0〜1）、v = 壁からの距離。
    const frame = o => { const [ox, oz] = o.out, alongX = !ox, L = alongX ? o.maxX - o.minX : o.maxZ - o.minZ, D = alongX ? o.maxZ - o.minZ : o.maxX - o.minX;
      const wall = ox > 0 ? o.minX : ox < 0 ? o.maxX : oz > 0 ? o.minZ : o.maxZ, a0 = alongX ? o.minX : o.minZ;
      // 箱を「沿う長さ l・高さ h・出の厚み t」で、沿う位置 a（a0 から）・壁からの距離 v に置く
      const put = (l, h, t, a, y, v, m) => alongX ? add(l, h, t, a0 + a, y, wall + oz * v, m) : add(t, h, l, wall + ox * v, y, a0 + a, m);
      return { L, D, put, alongX, ox, oz, wall, a0 }; };
    const stripes = (F, n, fn) => { for (let i = 0; i < n; i++) if (i % 2) fn(F.L / n, (i + .5) * F.L / n); };
    for (const o of AWNINGS) { const F = frame(o), y = o.top, under = y - o.thick;
      // 布の屋根（生成りの上に青灰の縞）、先の縁から下がる縁布（同じ縞）、壁からの方杖 2 本、壁の看板
      F.put(F.L + .06, .03, F.D + .04, F.L / 2, y + .016, F.D / 2, clothB); stripes(F, 7, (w, a) => F.put(w, .04, F.D + .05, a, y + .016, F.D / 2, clothA));
      F.put(F.L + .06, .3, .03, F.L / 2, y - .15, F.D + .03, clothB); stripes(F, 7, (w, a) => F.put(w, .3, .04, a, y - .15, F.D + .03, clothA));
      for (const a of [.18, F.L - .18]) { const run = F.D - .15, st = F.put(.1, .1, Math.hypot(run, .8), a, under - .4, run / 2 + .02, timber), ang = Math.atan2(.8, run);
        if (F.alongX) st.rotation.x = F.oz > 0 ? -ang : ang; else st.rotation.z = F.ox > 0 ? ang : -ang; }
      if (o.top + 1.5 < (o.id === 'awning-12' ? 4.2 : 9)) { F.put(Math.min(1.5, F.L - .3), .44, .06, F.L / 2, y + 1.05, .03, board); F.put(Math.min(1.3, F.L - .5), .28, .08, F.L / 2, y + 1.05, .03, panel); } }
    for (const k of KIOSKS) { const F = frame(k), y = k.top;
      // 屋台（閉めた小屋）：板屋根の軒、正面の鎧戸（縦板。開口は描かない）、売り台の棚と袋、軒下の縞の縁布
      F.put(F.L + .22, .08, F.D + .2, F.L / 2, y - .04, F.D / 2 + .04, timber);
      const n = 6, bw = (F.L - .24) / n; for (let i = 0; i < n; i++) F.put(bw - .03, 1.05, .05, .12 + (i + .5) * bw, 1.62, F.D + .025, i % 2 ? board : timber);
      F.put(F.L - .06, .07, .3, F.L / 2, 1.02, F.D + .12, board);
      for (const a of [F.L * .28, F.L * .62]) F.put(.3, .2, .2, a, 1.15, F.D + .13, clothB);
      F.put(F.L + .22, .26, .03, F.L / 2, y - .21, F.D + .15, clothB); stripes(F, 7, (w, a) => F.put(w * (F.L + .22) / F.L, .26, .04, a * (F.L + .22) / F.L - .11, y - .21, F.D + .15, clothA)); }
    for (const o of BALCONY) { const F = frame(o), under = o.top - o.thick;
      // 物干し台：下の持ち送り、先の縁から下がる洗濯物
      for (const t of [.15, .5, .85]) F.put(.16, .42, F.D - .1, F.L * t, under - .21, F.D / 2, timber);
      [[.2, .7, clothB], [.45, .5, clothA], [.72, .8, clothB]].forEach(([t, h, m]) => F.put(.5, h, .03, F.L * t, under - h / 2 - .02, F.D - .06, m));
      F.put(F.L - .1, .03, .03, F.L / 2, under - .02, F.D - .06, iron); }
    // --- 試作の 5 回め：壁A（窓の列と、窓ごとにくり返す小物）と北の通りの差し掛け ---
    { const wood = mat(0x5a4130), leaf = mat(0x2f5d6b), slat = mat(0x274e5a), stone = mat(0xaeb0ad);
      const W = frame({ minX: -15.1, maxX: WALL_A.x, minZ: -14, maxZ: 14, out: [-1, 0] }), at = z => z + 14;
      // 2 階の窓：閉めた鎧戸（町の家の鎧戸と同じ色。開口・黒い面は描かない＝本物の窓破りは黄色い枠と開いた穴）
      for (const c of WALL_A.windows) { const y0 = c === 0 ? 4.25 : 4.9, y1 = 6.6, h = y1 - y0, my = (y0 + y1) / 2, a = at(c);
        W.put(1.34, .12, .1, a, y1 + .06, .05, wood); for (const s of [-1, 1]) W.put(.1, h, .08, a + s * .62, my, .04, wood);
        if (c !== 0) W.put(1.4, .1, .15, a, y0 - .05, .075, stone);
        for (const s of [-1, 1]) { W.put(.55, h, .05, a + s * .285, my, .025, leaf); for (let y = y0 + .16; y < y1 - .08; y += .24) W.put(.45, .035, .07, a + s * .285, y, .035, slat); }
        W.put(.05, .14, .09, a, my, .045, iron); }
      // 1 階の上の看板の板（動画 5:39）と雨どい（5:27）
      for (const [c, y, l] of [[-9.6, 3.52, 1.6], [-7.2, 3.52, 1.6], [-4.1, 3.52, 1.2], [8.3, 2.9, 2.0]]) { W.put(l, .5, .06, at(c), y, .03, board); W.put(l - .2, .34, .08, at(c), y, .04, panel); }
      for (const z of [-10.9, -3.1, 3.2, 9.9]) { W.put(.1, 7.5, .1, at(z), 3.95, .05, iron); for (const y of [1.2, 3.4, 5.6, 7.4]) W.put(.16, .06, .13, at(z), y, .065, iron); }
      for (const o of SHELVES) { const F = frame(o), under = o.top - o.thick, z0 = o.minZ;
        const brace = (z, m, t, drop) => { const run = F.D - .12, st = F.put(t, t, Math.hypot(run, drop), z - z0, under - drop / 2, run / 2 + .02, m), ang = Math.atan2(drop, run); st.rotation.z = F.ox > 0 ? ang : -ang; };
        if (o.id.startsWith('shelf-rack')) {   // 鉄の棚：窓ごとに腕金 2 本、先の縁の鉄の枠、縁から下がる洗濯物
          for (const c of WALL_A.windows) if (c > o.minZ && c < o.maxZ) for (const s of [-.6, .6]) brace(c + s, iron, .06, .5);
          F.put(F.L + .04, .07, .05, F.L / 2, o.top - .035, F.D + .025, iron); F.put(F.L + .04, .05, .05, F.L / 2, under - .02, F.D + .025, iron);
          (F.L > 3 ? [[.14, .5, clothB], [.33, .7, clothA], [.7, .45, clothB], [.88, .6, clothA]] : [[.3, .6, clothA], [.72, .45, clothB]]).forEach(([t, h, m]) => F.put(.5, h, .03, F.L * t, under - h / 2 - .06, F.D - .03, m));
        } else if (o.id === 'shelf-balcony') {   // 木のバルコニー：太い方杖 2 本、先の縁の桁、床下の根太
          for (const z of [o.minZ + .2, o.maxZ - .2]) brace(z, timber, .14, .62);
          F.put(F.L + .12, .26, .1, F.L / 2, o.top - .13, F.D + .04, timber); for (const t of [.25, .5, .75]) F.put(.1, .12, F.D - .1, F.L * t, under - .06, F.D / 2, timber);
        } else {   // 石の帯：石の覆い（当たりの箱を 1 cm 包む）と、下の持ち送りの石 4 つ
          F.put(F.L + .02, o.thick + .02, F.D + .02, F.L / 2, o.top - o.thick / 2, F.D / 2, stone);
          for (const t of [.07, .36, .64, .93]) F.put(.3, .24, .55, F.L * t, under - .12, .275, stone);
        } }
      // 差し掛け（閉めた物置）：板葺きの屋根（板の縞と軒）、間ごとの柱、正面の縦板の戸、軒下の縞の縁布
      for (const o of LEANTOS) { const F = frame(o), y = o.top, bay = F.L / o.bays;
        F.put(F.L + .3, .07, F.D + .22, F.L / 2, y - .03, F.D / 2 + .06, timber);
        const rows = Math.round(F.L / .42); for (let i = 0; i < rows; i++) F.put(F.L / rows - .03, .03, F.D + .16, (i + .5) * F.L / rows, y + .012, F.D / 2 + .05, i % 2 ? board : wood);
        for (let i = 0; i <= o.bays; i++) F.put(.16, y - .1, .16, Math.min(F.L - .08, Math.max(.08, i * bay)), (y - .1) / 2, F.D + .02, timber);
        for (let b = 0; b < o.bays; b++) { const n = 7, bw = (bay - .3) / n; for (let i = 0; i < n; i++) F.put(bw - .03, 1.9, .05, b * bay + .15 + (i + .5) * bw, .98, F.D + .025, i % 2 ? board : timber);
          F.put(bay - .3, .1, .07, b * bay + bay / 2, 1.3, F.D + .04, wood); F.put(bay - .5, .34, .06, b * bay + bay / 2, 2.35, F.D + .03, panel); F.put(bay - .34, .5, .04, b * bay + bay / 2, 2.35, F.D + .02, board); }
        F.put(F.L + .3, .22, .03, F.L / 2, y - .2, F.D + .17, clothB); stripes(F, 9, (w, a) => F.put(w * (F.L + .3) / F.L, .22, .04, a * (F.L + .3) / F.L - .15, y - .2, F.D + .17, clothA)); }
    }
    // 石柱の張り出し：下の持ち送り 3 つ
    { const G = LEDGE; for (const t of [.12, .5, .88]) add(.16, .4, G.maxZ - G.minZ, G.minX + (G.maxX - G.minX) * t, G.top - G.thick - .2, (G.minZ + G.maxZ) / 2, timber); }
    // 既にある広場の梁 3 本（z = 8 の列と南へのびる 1 本）の下にも布：物干しの梁に見せる
    cloths(-43.6, -39.4, 7.7, 8.3, 4.0, [[.15, .6, clothA], [.5, .75, clothB], [.85, .55, clothA]]);
    cloths(-36.4, -32.4, 7.7, 8.3, 4.0, [[.2, .7, clothB], [.6, .55, clothA]]);
    cloths(-45.3, -44.7, 9.4, 13, 4.0, [[.2, .6, clothA], [.55, .8, clothB], [.9, .55, clothA]]);
    game.ue.add(group); info.dress = group.children.length;
  });
})();
