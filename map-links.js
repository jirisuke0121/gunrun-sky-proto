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
  //   B3 の東の端：上の台（3.6 m、鉄棒の着地台の板）が真上をふさいでいるので、台の北の縁の外へ出て、北へ延びる台（3.6 m）の西の壁に沿って
  //     北へ上がる木の階段（13 段・段 0.35 m。最後の段 3.55 m から東の台へ）。B3 → 東の端 → 北へ延びる台、と西の端へ戻らずに抜けられる。
  //     初めは踊り場＋木箱 2 段（1.4 m ずつ）にしたが、2 段めの上で止まって撃つと長く持った（ノーマル 16 回：中央 71 秒・2 分 4 回。置く前の東の端は 48 秒・0 回）。
  const DEAD_OFF = new URLSearchParams(location.search).get('deadEnds') === '0';
  const C1_OFF = new URLSearchParams(location.search).get('c1Bridge') === '0';   // C1 の渡り板だけ外す（測り比べ用）
  const WOOD = 0x8ea4bd, STAIR = 0xe39a4a;   // 木の段（厚さ 0.5 m：deck-frame.js の薄い板にしない）・階段（真ん中の階段と同じ色）
  // 階段：floor から n 段（段 0.35 m・奥行き 0.65 m）。axis は上がる向きの軸（'x' か 'z'）、s0 は 1 段めの手前の端、dir は向き、[w0, w1] は幅。
  // thick を渡すと段は厚さ thick の板（下が空く）、渡さなければ bottom まで詰まった段。
  const stairs = ({ id, axis, s0, dir, w0, w1, n = 9, floor = -3.5, bottom = -3.8, thick = 0, kind = 'stair', depth = .65 }) => Array.from({ length: n }, (_, k) => {
    const a = +(s0 + dir * depth * k).toFixed(2), b = +(a + dir * depth).toFixed(2), top = +(floor + .35 * (k + 1)).toFixed(2), lo = thick ? +(top - thick).toFixed(2) : bottom;
    const [s1, s2] = [Math.min(a, b), Math.max(a, b)];
    return { id: `${id}-${k + 1}`, kind, box: axis === 'x' ? [s1, lo, w0, s2, top, w1] : [w0, lo, s1, w1, top, s2] };
  });
  const DEAD_ENDS = [
    ...stairs({ id: 'a2-east-stair', axis: 'x', s0: -7.1, dir: 1, w0: -18.35, w1: -16.75 }),    // x -7.1 → -1.25（橋の西の面 -1.2）
    ...stairs({ id: 'a2-west-stair', axis: 'x', s0: -26.9, dir: -1, w0: -13.6, w1: -12.05 }),   // x -26.9 → -32.75（西の橋の東の面 -32.8・建物の北の面 z -12）
    // B3：道の北の縁（z 1.2）から北へ。x 57.4〜59.45 は北へ延びる台（x 59.5〜）の西の壁ぎわ。z 1.2 → -7.25。
    ...stairs({ id: 'b3-stair', axis: 'z', s0: 1.2, dir: -1, w0: 57.4, w1: 59.45, n: 13, floor: -1, thick: .5, kind: 'wood' }),
    // A1（中央の東の下段、鉄棒⑧の受け床）：南の端に 2 本めの階段。北の端の階段（old-town-swing.js）と同じ色・南の橋の戻りの階段と同じ奥行き 0.4 m。
    //   z -9.2 → -5.6（南の床 0 m・鉄棒⑧の着地点の手前）。x 14.25〜16.05＝建物の東の壁ぎわ（x 17 から東は南の床の上に壁）。
    //   鉄棒⑧（z -10.2・高さ 2.8 m）の真下と、落ちたときの戻り位置（15.5, -3.5, -10.2）を外す＝階段は鉄棒より 1 m 南から。段はどれも 0 m より下なので、振りの弧に入らない。
    //   床を上げる・消すのはやめた：上げると鉄棒⑧が平らな床の上の飾りになり、消すと失敗が奈落になる（「失敗すると高さを失い、下の道で戻る」の作り）。
    ...stairs({ id: 'a1-south-stair', axis: 'z', s0: -9.2, dir: 1, w0: 14.25, w1: 16.05, depth: .4 }),
    // C1（北東の 7.4 m の屋根、x 26〜30.3）：西隣の家の屋根（8.6 m、x 18.8〜23。中央の屋上へ跳び移り・はしごでつながる）へ渡り板と木の段 3 つ。
    //   出口が東の通路だけだったのを、西へも歩いて抜けられる通り道にする（追手も通る＝追手だけの戸口にはならない）。
    //   北の外周の道へ降りる段は置かない：真下（x 26〜33）は北の道の切れ目で、そこを壁走り（z -25.2、高さ 1.9）で渡る技の上をふさぐ。
    //   z -20.5〜-18.6（家の北の端）に置く：ジップの綱（(26, 13.3, -8) → (24, 2.3, -24)）は、ここでは高さ 4.7〜5.6 m で板の 1.5 m 以上下を通る
    //   （もっと南だと、綱にぶら下がった人の体が板に当たる）。板は薄い木の板（deck-frame.js が桁と方杖を付ける）、段は真ん中の階段と同じ 0.35 m。
    //   ?c1Bridge=0 でこれだけ外す。
    { id: 'c1-west-bridge', kind: 'wood', box: [24.2, 7.1, -20.5, 26, 7.4, -18.6] },
    ...[7.75, 8.1, 8.45].map((top, k) => ({ id: `c1-west-step-${k + 1}`, kind: 'wood', box: [+(23.8 - .4 * k).toFixed(2), +(top - .5).toFixed(2), -20.5, +(24.2 - .4 * k).toFixed(2), top, -18.6] })),
  ];
  info.DEAD_ENDS = DEAD_ENDS; info.deadEndsOff = DEAD_OFF; info.deadEnds = 0;

  function build({ ne, jn }) {
    if (!BASE_OLD && jn) {
      const b = jn.find(s => s.type === 'slab' && s.minY === 0 && s.minX === BASE.minX && s.maxX === BASE.maxX && s.minZ === BASE.minZ && s.maxZ === BASE.maxZ && Math.abs(s.maxY - BASE.from) < .01);
      if (b) { b.maxY = BASE.to; info.baseRaised = true; } else console.warn('map links: gantry base not found');
    }
    const groups = {}, STAIRS_ON = new URLSearchParams(location.search).get('stairFoot') !== '0';
    if (!DEAD_OFF) for (const d of DEAD_ENDS) {
      if (C1_OFF && d.id.startsWith('c1-')) continue;
      const [x0, y0, z0, x1, y1, z1] = d.box, b = ne(x0, y0, z0, x1, y1, z1, 'slab');
      b.tint = { wood: WOOD, stair: STAIR }[d.kind]; b.deadEnd = d.id; info.deadEnds++;
      const m = STAIRS_ON && /^(.*-(?:stair|step))-\d+$/.exec(d.id); if (m) (groups[m[1]] ||= []).push(b);
    }
    for (const id in groups) window.skyStairWalk?.tag(groups[id], id);   // 階段として登録（stair-walk.js）：しないと、駆け上がりが「よじ登り」に化ける（a1-south-stair は 0.6 秒、押しもかわしも効かなかった。12/30）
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
