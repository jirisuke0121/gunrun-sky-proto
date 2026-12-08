// 意味のある物を足す（旧市街、2026-11-22）。docs/MAP_LINKS_2026-11-22.md
// 基準は撤去（map-prune.js）と同じ：その物があることで、次の行動が広がるか。
// 足場の高さの地図で調べると、中央屋上（8 m）の床から届かないのに近くにある高い足場は、東の塔の上（12 m、隙間3 m・上り4 m）だけだった。
// そこへ上がる石段を、屋上の北東に3つ置く（床からの高さが 2.0 → 3.0 → 3.4 m と上がっていく）。
//   北の箱（10 m）→ 石段1（10.0）→ 石段2（11.0）→ 石段3（11.4）→ 東の塔の上（12 m）→ ジップ・東塔・東の屋根へ。逆向きも通れる。
//   * 石段の間は2 m空いている。屋上の床を南北に走る人は、間を通り抜けられる。
//   * 石段1は床からよじ登れる（2.0 m）。石段2（3.0 m）は縁の1 m以上手前で跳ぶとつかめる。石段3（3.4 m）は床からは登れない
//     （跳んでつかめる高さは約3.2 mまで。実測）。
//   * 石段1は北の箱と同じ高さ。2.6 mにすると、上で銃を構えて止まっているだけで2分生き残れた（ノーマル6回中3回。北を箱、西を溝に
//     守られる位置のため）。2.0 mなら最長98秒で、今ある塔の上の西端（最長118秒）より短い。
//   * 追手も壁を登ってくる（3.6 mまで登れる）。安全地帯にはならない（実測）。
//   * 北の箱は、これで「登るだけの箱」から「高い道の入口」になる。
// 動きは通常の物理だけ（加速も自動操作もない）。?links=0 で足す前のマップ。
// 試して入れなかった形: 柱で支えた木の足場（下が空いている）。当たり判定つきの柱は、柱の線の上を走った人をその場で止めた。
// 柱を見た目だけにすると追手が登れず、足場の上で銃を構えて止まっているだけで2分生き残れた（ノーマル3回中3回）。
(() => {
  const OFF = new URLSearchParams(location.search).get('links') === '0';
  const ROOF = 8;
  // 石段: 東へ向かって高くなる。z の幅は、塔の上の樽（z -5.7〜-4.3）を外した着地帯に合わせる。
  const STEPS = [
    { id: 'step-1', minX: 3.6, maxX: 5.8, minZ: -4.2, maxZ: -2, top: 10 },
    { id: 'step-2', minX: 7.8, maxX: 10, minZ: -4.2, maxZ: -2, top: 11 },
    { id: 'step-3', minX: 12, maxX: 14, minZ: -4.2, maxZ: -2, top: 11.4 },
  ];
  const BOX = { minX: 2, maxX: 7, maxZ: -7, top: 10 }, TOWER = { minX: 17, minZ: -6, maxZ: -1.5, top: 12 };
  // 踏み切りの目印（橙の線。見た目だけ）: [x0, z0, x1, z1, y]
  const [S1, S2, S3] = STEPS, Z0 = S1.minZ + .1, Z1 = S1.maxZ - .1;
  const MARKS = [
    [S1.minX, BOX.maxZ - .22, S1.maxX, BOX.maxZ - .08, BOX.top],                 // 北の箱の南の縁
    [S1.minX + .1, S1.minZ + .08, S1.maxX - .1, S1.minZ + .22, S1.top],          // 石段1の北の縁
    [S1.maxX - .22, Z0, S1.maxX - .08, Z1, S1.top], [S2.minX + .08, Z0, S2.minX + .22, Z1, S2.top],
    [S2.maxX - .22, Z0, S2.maxX - .08, Z1, S2.top], [S3.minX + .08, Z0, S3.minX + .22, Z1, S3.top],
    [S3.maxX - .22, Z0, S3.maxX - .08, Z1, S3.top], [TOWER.minX + .08, Z0, TOWER.minX + .22, Z1, TOWER.top],
  ];
  const info = { ROOF, STEPS, MARKS, BOX, TOWER, off: OFF, built: false };

  // 西の張り出し（鉄棒⑨ gantry-a の着地台、高さ 4.6 m）の下の建物（2.8 m）を 4.4 m に上げる（2026-12-07）。
  // 張り出しは「下から登らせず、鉄棒で渡る」設計（old-town-swing.js）なのに、2.8 m の建物が通りのどこからでも登れ、
  // その屋根から張り出しへ 1.8 m で上がれていた（木箱 1 m → 屋根 → 張り出しの 2 段も）。4.4 m なら地面・木箱から届かない。
  // ?gantryBase=old で前（2.8 m）。
  const BASE = { minX: -32, minZ: 12, maxX: -25, maxZ: 18, from: 2.8, to: 4.4 };
  const BASE_OLD = new URLSearchParams(location.search).get('gantryBase') === 'old';
  info.BASE = BASE;

  // 袋小路の出口（2026-12-08）。docs/DEAD_ENDS_2026-12-08.md の 7 章。?deadEnds=0 で前。
  // 下段の通路 A2（中央の北、-3.5 m）と東の外周の木の道 B3（-1 m）は、人には入口が 1 つの部屋で、追手は縁のどこからでも出入りする
  // （A2 の深さ 3.5 m は人がよじ登れる 3.25 m を超え、追手の 3.6 m 以内。B3 は上の台が真上をふさぐ）。A2 は鉄棒の線の真下（落ちても奈落ではない）。
  // 床は残し、奥の端に上がり口を足す。町にある物だけで作る。
  //   A2 の東西の端：真ん中の階段と同じ作りの階段（段 0.35 m・奥行き 0.65 m・同じ色。9 段で 3.15 m 上がり、最後の 0.35 m で上の床へ）。
  //     東：板の北の縁に沿って東へ上がり、橋（0 m、北の外周 ↔ 中央の北の板の道）へ。
  //     西：建物の北の壁に沿って西へ上がり、西の橋（0 m、北の外周 ↔ 西の地面）と西の地面へ。
  //     初めは木箱 1.6 m（木箱 → 上の床へ 1.9 m）にしたが、木箱の上で止まって撃つと長く持った（ノーマル 16 回：東 中央 98 秒・2 分 2 回、
  //     西 中央 120 秒・2 分 12 回。置く前の角の床は 48 秒・0 回）。追手がよじ登る間に撃たれ、狭い木箱の上へ 1 体ずつしか来ないため。
  //     階段なら追手も走ったまま上がって来る（真ん中の階段と同じ）。
  //   B3 の東の端：上の台（3.6 m、鉄棒の着地台）が真上をふさいでいるので、台の北の縁の外へ踊り場を出し、木箱を 2 段（1.4 m ずつ）。
  //     2 段めから上の台・北へ延びる台へ 1.8 m。B3 → 東の端 → 上の台 → 北、と西の端へ戻らずに抜けられる。
  const DEAD_OFF = new URLSearchParams(location.search).get('deadEnds') === '0';
  const WOOD = 0x8ea4bd, CRATE = 0x5f9c6c, STAIR = 0xe39a4a;   // 木の板（deck-frame.js が桁と方杖を付ける）・積み荷の木箱（look-pass.js が木の色に塗る）・階段（真ん中の階段と同じ色）
  // 階段：floor から 9 段。x0 は 1 段めの手前の端、dir は上がる向き（+1 東・-1 西）、z は幅。
  const stairs = (id, x0, dir, z0, z1, floor = -3.5, bottom = -3.8) => Array.from({ length: 9 }, (_, k) => {
    const a = +(x0 + dir * .65 * k).toFixed(2), b = +(a + dir * .65).toFixed(2);
    return { id: `${id}-${k + 1}`, kind: 'stair', box: [Math.min(a, b), bottom, z0, Math.max(a, b), +(floor + .35 * (k + 1)).toFixed(2), z1] };
  });
  const DEAD_ENDS = [
    ...stairs('a2-east-stair', -7.1, 1, -18.35, -16.75),     // x -7.1 → -1.25（橋の西の面 -1.2）
    ...stairs('a2-west-stair', -26.9, -1, -13.6, -12.05),    // x -26.9 → -32.75（西の橋の東の面 -32.8・建物の北の面 z -12）
    { id: 'b3-landing', kind: 'board', box: [56.4, -1.3, -1.6, 59.45, -1, 1.25] },
    { id: 'b3-crate-1', kind: 'crate', box: [56.6, -1, -1.5, 58.1, .4, .5] },
    { id: 'b3-crate-2a', kind: 'crate', box: [58.2, -1, -1.45, 59.45, .4, .5] },
    { id: 'b3-crate-2b', kind: 'crate', box: [58.3, .4, -1.35, 59.45, 1.8, .45] },
  ];
  info.DEAD_ENDS = DEAD_ENDS; info.deadEndsOff = DEAD_OFF; info.deadEnds = 0;

  function build({ ne, jn }) {
    if (!BASE_OLD && jn) {
      const b = jn.find(s => s.type === 'slab' && s.minY === 0 && s.minX === BASE.minX && s.maxX === BASE.maxX && s.minZ === BASE.minZ && s.maxZ === BASE.maxZ && Math.abs(s.maxY - BASE.from) < .01);
      if (b) { b.maxY = BASE.to; info.baseRaised = true; } else console.warn('map links: gantry base not found');
    }
    if (!DEAD_OFF) for (const d of DEAD_ENDS) {
      const [x0, y0, z0, x1, y1, z1] = d.box, b = ne(x0, y0, z0, x1, y1, z1, d.kind === 'board' ? 'beam' : 'slab');
      b.tint = { board: WOOD, crate: CRATE, stair: STAIR }[d.kind]; b.deadEnd = d.id; info.deadEnds++;
    }
    if (OFF) return null;
    for (const s of STEPS) {
      const step = ne(s.minX, ROOF, s.minZ, s.maxX, s.top, s.maxZ, 'slab');
      step.mapLink = s.id;
    }
    info.built = true;
    return info;
  }
  window.SKY_MAP_LINKS = info;
  window.buildMapLinks = build;

  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !info.built) return;
    const { Mesh, Basic, BufferGeometry, Float32Attribute } = game.Geom;
    if (!BufferGeometry || !Float32Attribute) return;
    // 目印は1枚のメッシュにまとめる（描画1回）。
    const pos = [];
    for (const [x0, z0, x1, z1, y0] of MARKS) {
      const y = y0 + .02;
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
    }
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3));
    const marks = new Mesh(geo, new Basic({ color: 0xffa21f })); marks.name = 'Map link marks';
    game.ue.add(marks); info.marks = MARKS.length;
  });
})();
