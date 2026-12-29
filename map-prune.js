// マップのノイズ撤去（旧市街、2026-11-22）。docs/MAP_NOISE_2026-11-22.md
// 「その物があることで次の行動が広がるか」で見直した。広がらない物＝ぶつかって避ける・乗り越えるだけ・乗っても先がない物を消す。
//   * 低い柵・低い梁（高さ約1 m）：乗り越えるだけで、越えた先は同じ床。
//   * 屋上の箱（高さ2〜2.2 m）：登れるが、上から届く先が屋上から届く先と同じ（より高い足場が近くにない）。
//   * 袋・土のう・ぽつんと置かれた木箱：走る流れを止めるだけ。
// 残したもの：上の段へ上がる足がかりになる箱（木箱の段・黄色い木箱）、階段、仕掛けの土台、マップの外へ落ちるのを防ぐ手すり。
// 判定は足場の高さの地図から機械的に出し（周りの床より高い物について、上から届く「床からは届かない高さの足場」があるか）、最後は場所ごとに目で確かめた。
// ?prune=0 で撤去前のマップ。
(() => {
  const params = new URLSearchParams(location.search), OFF = params.get('prune') === '0';
  // はしご（2026-12-07、docs/LADDER_REVIEW_2026-12-07.md）。「下から簡単に登れる箇所は最小限」：地面から高い屋根へ直行するはしごのうち、
  //   同じ屋根へ上がる道がほかにある物を外す。index.html がはしごの一覧（見た目・人の登り・追手の経路を作る前）を渡す。
  //   [名前, x, z, 上の高さ, 理由]。?ladderCut=0 で全部残す・?ladderCut=名前,名前 でその物だけ外す（測り比べ用）。
  const LADDERS = [
    ['c-west', -14, -5.5, 8, '中央屋上へ直行（西の壁）'], ['c-north', 0, -14, 8, '中央屋上へ直行（北の壁）'], ['c-south', -13, 14, 8, '中央屋上へ直行（南西の角）'],
    ['h67', -18, 3, 7, '家の屋根へ直行'], ['e-tower', 40, -11, 14.4, '東の塔へ直行'], ['e-deck', 40.5, 12.5, 4.4, '東の台'],
  ];
  // 12/07 から既定の地図でも外す（本人「ランキング更新は不要」＝版は上げていない）。e-deck は残す（外すと台が安全になる：止まって撃つ 2 分が 16 回中 0 → 3 回）。
  //   c-north も残す：外すと、すぐ隣の建物の中のはしご (2, −12) で追手 8 体中 4 体が登らなくなる（bench/zombie-ascent-browser.cjs の exit の場面で検出。原因は未調査）。
  const CUT_DEFAULT = ['c-west', 'c-south', 'h67', 'e-tower'];
  const cutParam = params.get('ladderCut');
  // 7 回め（12/07）：東の台（x 40.5〜46、z 5〜14、4.4 m）の上の箱。登っても先がなく（降りる先は同じ台だけ）、上で止まって撃つだけで
  //   ノーマルの 16 回中 8 回が 2 分持った（追手は 2.2 m をよじ登る間に撃ち落とされる）。12/07 から既定（版は上げていない）。?boxCut=0 で残す。
  const REMOVE_NEXT = !OFF && params.get('boxCut') !== '0' ? [['slab', 43, 4.4, 9, 46, 6.6, 12, '台の上の箱：登っても先がない・安全地帯']] : [];
  window.SKY_PRUNED_HOUSES = REMOVE_NEXT.map(r => [r[1], r[3], r[4], r[6]]);   // enhancements.js の家の皮（壁・屋根・カメラの当たり）も外す
  const CUT = OFF && cutParam == null ? [] : cutParam === '0' ? [] : cutParam === 'all' ? ['c-west', 'c-north', 'c-south'] : cutParam ? cutParam.split(',') : CUT_DEFAULT;
  window.SKY_LADDER_CUT = { cut: CUT.slice(), removed: [], boxes: 0 };
  // [種類, minX, minY, minZ, maxX, maxY, maxZ, 理由]
  const REMOVE = [
    // 中央屋上（高さ8 m）
    ['beam', -10, 8, 5.5, -3, 9.1, 6.5, '低い梁：乗り越えるだけ'],
    ['beam', 3.5, 8, 4, 4.5, 9.1, 11, '低い梁：乗り越えるだけ'],
    ['beam', -6.5, 8, -13, -5.5, 9.1, -11, '低い梁：乗り越えるだけ'],
    ['beam', -6, 8, -10, -5, 9, -2, '低い梁：乗り越えるだけ'],
    ['slab', 5, 8, -3, 9, 10.2, 1, '屋上の箱：登っても先がない'],
    ['slab', -12, 8, -12, -9, 10.2, -8.5, '屋上の箱：登っても先がない'],
    // 北の箱（x 2〜7、z -12〜-7、高さ2 m）は残す：開始位置 north-mid (5, 8, -13) の南をふさいでいて、外すと最初の追手が
    // 約2.5秒早く着く（ハード 6.5〜7.8秒 → 4.6〜5.2秒、中央値4.7秒で開始位置の基準「中央値5秒以上」を割る。実測）。
    ['prop', -8.5, 8, 4.1, -7.5, 9, 5.1, '木箱：避けるだけ'], ['prop', -8.4, 9, 4.1, -7.6, 9.8, 4.9, '木箱（上段）：避けるだけ'],
    ['prop', 7.5, 8, 5.5, 8.5, 9, 6.5, '木箱：避けるだけ'], ['prop', 8.525, 8, 6.6, 9.275, 8.4, 7.2, '袋：つまずくだけ'], ['prop', -4.375, 8, 5.7, -3.625, 8.4, 6.3, '袋：つまずくだけ'],
    // 通り・ほかの屋根
    ['prop', -45.975, 0, 10, -45.225, .4, 10.6, '袋：つまずくだけ'], ['prop', -23.375, 0, 13.1, -22.625, .4, 13.7, '袋：つまずくだけ'],
    ['prop', -23.975, 0, 12.3, -23.225, .4, 12.9, '袋：つまずくだけ'], ['prop', -24.575, 0, 13.6, -23.825, .4, 14.2, '袋：つまずくだけ'],
    ['prop', 39.625, 0, 12.7, 40.375, .4, 13.3, '袋：つまずくだけ'], ['prop', 44.325, 4.4, 7.3, 45.075, 4.8, 7.9, '袋：つまずくだけ'],
    ['prop', -31.3, 0, -5.1, -30.7, .8, -2.1, '土のう：乗り越えるだけ'], ['prop', 36, 0, 4.9, 39, .8, 5.5, '土のう：乗り越えるだけ'],
    ['prop', -26.5, 0, -3.5, -25.5, 1, -2.5, '木箱：避けるだけ'], ['prop', -23.5, 0, 6, -22.5, 1, 7, '木箱：避けるだけ'], ['prop', 43.5, 4.4, 6.5, 44.5, 5.4, 7.5, '木箱：避けるだけ'],
  ];
  // 物と物の間で詰まる所（12/28、docs/SNAG_PASS_2026-12-28.md。本人「オブジェクトとオブジェクトの間で詰まることが多い」）。?snagMap=0 で前。
  //   tools/stuck/probe.cjs（DENSE=1）で町ぜんたいを走らせ、2 つの物の間の角に吸い込まれる所を洗い出した。
  //   外す：上がっても床から届かない所へは行けず、壁との間に 0.2〜0.4 m のすき間を作っているだけの木箱。
  const SNAG = !OFF && params.get('snagMap') !== '0';
  const REMOVE_SNAG = !SNAG ? [] : [
    ['prop', -43.5, 0, 4.6, -42.5, 1, 5.6, '木箱：階段の横腹とのすき間 0.2 m・上がる先は階段と同じ'],
    ['prop', 39.1, 0, -.5, 40.1, 1, .5, '木箱：東の家とのすき間 0.4 m・家の屋根 3 m は床から上がれる'], ['prop', 39.2, 1, -.4, 40, 1.8, .4, '木箱（上段）：同じ'],
    ['prop', -30.5, 0, 10.8, -29.5, 1, 11.8, '木箱：南の建物とのすき間 0.2 m・上がる先がない'],
    ['prop', -45.1, 0, -9.3, -44.1, 1, -8.3, '木箱：となりの木箱とのすき間 0.2 m・上がる先は横の階段と同じ'],
    ['prop', -47.1, 0, 8.5, -46.1, 1, 9.5, '木箱：柱の中に埋まっている'], ['prop', -47.975, 0, 9.9, -47.225, .4, 10.5, '袋：柱の中に埋まっている'],
  ];
  //   形を直す：[今の箱, 変える所, 理由]
  const CHANGE = !SNAG ? [] : [
    [['slab', -47.6, 2.3, 5.1, -46.4, 5.8, 5.5], { minY: 0 }, '門に見えるが、すぐ裏の柱で体が通れない → 壁にする'],
    [['slab', -22, -.3, 7.4, -20.6, .3, 7.8], { maxX: -20 }, '階段と家の間の 0.6 m の溝（体が挟まる）を、下の 2 段を家まで広げて埋める'], [['slab', -22, -.3, 7.8, -20.6, .6, 8.2], { maxX: -20 }, '同じ'],
    [['slab', -34, 0, 9, -32.4, 1.3, 10.6], { minZ: 9.4, maxZ: 11 }, '斜め向かいの箱との間 0.6 m → 1.0 m（横へずらすと、かわしの着地の線にかすった）'],
    [['slab', -41.4, 0, 8, -40, 1.3, 9.6], { maxZ: 10 }, '木箱の裏と建物の間の 0.4 m の溝を埋める'],
    [['prop', -52, 0, -7.5, -50, 5.6, -5.5], { maxX: -49.5 }, '鐘楼の屋根：木箱と階段の間の 0.5 m の溝を埋める'], [['prop', -51.5, 0, -7, -50, 6.8, -5.5], { maxX: -49.5 }, '同じ（上段）'],
  ];
  // 建物の角で止まる所（12/29、docs/CORNER_PASS_2026-12-29.md。本人「これ進めて」＝建物の配置を変えて、残った角を減らす）。?cornerMap=0 で前。西の町の地面。
  //   上の道（屋根・塔の頭・鉄棒・綱）には触らない。足元だけ：塔の足にアーチを開ける・入口を角へ寄せる・階段と段を壁にそろえる・出られない穴を埋める。
  const CORNER = SNAG && params.get('cornerMap') !== '0', ARCH = 2.4;
  //   塔の足のアーチ：[塔の箱, 残す足の範囲, 理由]。塔は 2.4 m から上だけにして、足を細くする。走って抜けられる幅は 1.2 m 以上。
  const ARCHES = !CORNER ? [] : [
    [['slab', -33.5, 0, -3.5, -31.1, 12.8, -1.1], { maxZ: -2.4 }, '塔 E：南の家との間（東西へ抜ける）'],
    [['slab', -33.5, 0, -8, -31.1, 13.3, -5.6], { maxX: -32.8 }, '塔 C：東の家との間（南北へ抜ける）'],
    [['slab', -48.5, 0, 8.4, -46.1, 12.5, 10.8], { maxZ: 9.6, maxX: -46.8 }, '塔 L2：南の家・東の積み荷との間（東西にも南北にも抜ける）'],
    [['slab', -47, 0, 3, -44.6, 13, 5.4], { maxX: -45.2 }, '塔 L1：滑り台の坂との間（南北へ抜ける。前は 0.6 m で体が通れなかった）'],
    [['slab', -46.3, 0, -8, -43.9, 14.4, -5.6], { maxX: -44.5 }, '塔 A：東の階段との間（前は 0.5 m のすき間）'],
  ];
  const REMOVE_CORNER = !CORNER ? [] : [['slab', 36.4, 0, 7, 38.1, 2.2, 7.4, '東の小屋の北の壁：入口を角へ'], ['slab', 37.9, 0, 11.1, 38.1, 2.2, 11.5, '東の小屋の南の壁：入口を角へ']];
  const CHANGE_CORNER = !CORNER ? [] : [
    // 落ちると自力で出られなかった穴（tools/stuck/pits.cjs）
    [['slab', -60, 0, 16, -58, 4.95, 18], { minZ: 13 }, '家と倉庫に囲まれた 2×3 m の穴（まわりは 4.4 m 以上）→ 埋めて屋根をつなぐ'],
    [['beam', -48.6, 0, .9, -45.4, 3.6, 3.4], { maxZ: 5.1 }, '家の中の 1.6×1.7 m の穴（まわりは 3.6 m）→ 埋める'],
    // 小屋：入口を真ん中から角へ
    [['slab', -59.6, 0, -1, -56.8, 3, -.6], { minY: 2.3, maxX: -58.2 }, '小屋の北：西の角を入口に'], [['slab', -56.8, 2.3, -1, -55.2, 3, -.6], { minX: -58.2, maxX: -53.8, minY: 0 }, '小屋の北：真ん中を壁に'],
    [['slab', -55.2, 0, -1, -52.4, 3, -.6], { minX: -53.8, minY: 2.3 }, '小屋の北：東の角を入口に'],
    [['slab', -59.6, 0, 5.6, -58.6, 3, 6], { minY: 2.3, maxX: -57.6 }, '小屋の南：西の角を入口に'], [['slab', -58.6, 2.3, 5.6, -57, 3, 6], { minX: -57.6, maxX: -53.8, minY: 0 }, '小屋の南：真ん中を壁に'],
    [['slab', -57, 0, 5.6, -52.4, 3, 6], { minX: -53.8, minY: 2.3 }, '小屋の南：東の角を入口に'],
    [['prop', -51.9, 0, 1.5, -50.9, 1, 2.5], { minX: -52, maxX: -51, minZ: -1, maxZ: 0 }, '小屋の東の木箱：壁の真ん中 → 北の端へそろえる'], [['prop', -51.8, 1, 1.6, -51, 1.8, 2.4], { minX: -51.9, maxX: -51.1, minZ: -.9, maxZ: -.1 }, '同じ（上段）'],
    // 倉庫の北の段：低い段を小屋の側に（どちらから走って来ても越えられる）
    [['slab', -64.2, 0, 5, -62.4, 1.3, 7.5], { minX: -60.7, maxX: -59, minZ: 6 }, '倉庫の北の段：1.3 m を東の端へ'], [['slab', -60.7, 0, 6, -59, 4, 7.5], { minX: -64.2, maxX: -62.4 }, '倉庫の北の段：4 m を西の端へ'],
    // 南の家の段：高い端を低くする（家の屋根 5.5 m へは真ん中の 2.8 m から上がれる）
    ...(params.get('street') === '1' ? [] : [[['slab', -30.8, 0, 5, -29.2, 4.2, 6.6], { maxY: 1.3 }, '南の家の段：東の端の 4.2 m を 1.3 m に']]),   // 試作の通りの上の道（?street=1）は、この積み荷が踏み石
    // 鐘楼の家の段・真ん中の段：前の面をそろえる
    [['slab', -52, 0, -5.5, -50.4, 1.4, -3.9], { maxZ: -4 }, '面をそろえる'], [['slab', -48.8, 0, -5.5, -47.2, 4, -4.2], { maxZ: -4, maxX: -47 }, '面をそろえる'],
    [['slab', -38, 0, 9.6, -36.4, 1.3, 11.2], { minX: -40, maxX: -38.4 }, '岩の柱と段の間のくぼみを、低い段でふさぐ'],
    // 東の小屋：西の小屋と同じく、入口を角へ（真ん中に壁 1 枚。残りの壁は下の REMOVE_CORNER で外す）
    [['slab', 34.4, 0, 7, 35, 2.2, 7.4], { minX: 35.7, maxX: 36.8 }, '東の小屋の北'], [['slab', 34.4, 0, 11.1, 36.6, 2.2, 11.5], { minX: 35.7, maxX: 36.8 }, '東の小屋の南'],
    // 東の塔の脇の L 字の壁：塔との間・壁どうしの間を 1.3 m ずつ空ける（前は三方がふさがったくぼみ）
    [['slab', 36, 0, -8.7, 40, 3.8, -8.3], { maxX: 38.7 }, '塔との間を空ける'], [['slab', 36.3, 0, -8.3, 36.7, 3.8, -5], { minZ: -7 }, '壁どうしの間を空ける'],
    // 南の家なみ：面をそろえる・すき間を 1.2 m に
    [['slab', -51, 0, 11, -48, 5, 18], { minX: -51.5, maxX: -47.6 }, '塔 G の足と面をそろえる'],
    [['slab', -45, 0, 13.5, -41, 4.4, 18], { minZ: 14.2 }, '岩の柱との間 0.5 m → 1.2 m'], [['beam', -45.3, 4, 8.8, -44.7, 4.4, 13.5], { maxZ: 14.2 }, '同じ（渡り板を延ばす）'],
    [['slab', -64.5, 0, 11, -53.5, 4.6, 13], { minX: -63 }, '倉庫の南の壁を、家の面にそろえる'],
    [['slab', -34.5, 0, 15.6, -33.1, 2, 17], { maxX: -33.3 }, '家の横の段を細く（脇を抜けられる）'],
  ];
  //   家の絵（enhancements.js の houses）と、カメラの当たりも同じ形に：[今の x0, z0, x1, z1] → 新しい形
  const MOVED = !CORNER ? [] : [[[-51, 11, -48, 18], [-51.5, 11, -47.6, 18]], [[-45, 13.5, -41, 18], [-45, 14.2, -41, 18]],
    [[36, -8.7, 40, -8.3], [36, -8.7, 38.7, -8.3]], [[36.3, -8.3, 36.7, -5], [36.3, -7, 36.7, -5]]];
  window.SKY_MOVED_HOUSES = MOVED;
  //   西の端の階段：建物の角にだけ触れていた → 壁にそって 3 m 奥へ（上がり切ると、そのまま横の屋根へ出る）
  const STAIR = CORNER ? { x0: -64, x1: -62.8, z0: -2.9, z1: 1.5, dz: -3 } : null;
  window.SKY_MOVED_STAIR = STAIR;
  // 残す柵（2026-11-22 追記）。8本とも外すと、開始位置の基準（最初の追手が触れるまで4.5秒以上、docs/START_SPOTS_2026-11-05.md）を
  // ハードの north-roof が割る（乱数16通りで 4.2秒が1回。外す前は最短5.2秒）。効いているのはこの2本（実測、docs/MAP_LINKS_2026-11-22.md）:
  //   west-north（西の縁の帯、z -2.5）… north-roof (-13, 8, -13) へ西の縁を北上してくる追手を遅らせる。
  //   north-east（北の縁の帯、x 3.5）… north-mid (5, 8, -13) へ北の縁を東へ来る追手を遅らせる。
  const KEEP_RAILS = ['west-north', 'north-east'];
  const near = (a, b) => Math.abs(a - b) < .03;
  function build({ jn, ladders }) {
    if (ladders) for (const [id, x, z, y1] of LADDERS) {
      if (!CUT.includes(id)) continue;
      const i = ladders.findIndex(l => near(l.x, x) && near(l.z, z) && near(l.y1, y1));
      if (i >= 0) { ladders.splice(i, 1); window.SKY_LADDER_CUT.removed.push(id); } else console.warn('ladder cut: not found', id);
    }
    if (ladders) for (const [x, z, y1] of window.SKY_TRAP_FIX?.ladders || []) {   // 坂・階段に替えた所（trap-spots.js）
      const i = ladders.findIndex(l => near(l.x, x) && near(l.z, z) && near(l.y1, y1));
      if (i >= 0) { ladders.splice(i, 1); window.SKY_LADDER_CUT.removed.push('trap'); } else console.warn('ladder cut: not found', x, z);
    }
    if (OFF) return null;
    const removed = [], missing = [];
    for (const [type, x0, y0, z0, x1, y1, z1, why] of [...REMOVE, ...REMOVE_NEXT, ...REMOVE_SNAG, ...REMOVE_CORNER]) {
      if (REMOVE_NEXT.some(r => r[7] === why)) window.SKY_LADDER_CUT.boxes++;
      const i = jn.findIndex(b => b.type === type && near(b.minX, x0) && near(b.minY, y0) && near(b.minZ, z0) && near(b.maxX, x1) && near(b.maxY, y1) && near(b.maxZ, z1));
      if (i < 0) { missing.push([type, x0, y0, z0, x1, y1, z1]); continue; }
      jn.splice(i, 1); removed.push(why);
    }
    let changed = 0;
    for (const [[type, x0, y0, z0, x1, y1, z1], to] of [...CHANGE, ...CHANGE_CORNER]) {
      const b = jn.find(b => b.type === type && near(b.minX, x0) && near(b.minY, y0) && near(b.minZ, z0) && near(b.maxX, x1) && near(b.maxY, y1) && near(b.maxZ, z1));
      if (b) { Object.assign(b, to); changed++; } else missing.push(['change', type, x0, y0, z0, x1, y1, z1]);
    }
    let arches = 0; const under = [];
    for (const [[type, x0, y0, z0, x1, y1, z1], foot] of ARCHES) {
      const i = jn.findIndex(b => b.type === type && near(b.minX, x0) && near(b.minY, y0) && near(b.minZ, z0) && near(b.maxX, x1) && near(b.maxY, y1) && near(b.maxZ, z1));
      if (i < 0) { missing.push(['arch', type, x0, y0, z0, x1, y1, z1]); continue; }
      const top = jn[i], base = { ...top, maxY: ARCH, ...foot, lookPart: top, lookBand: [ARCH - .9, 60] };   // 足は上の石の帯と同じ石積み
      top.minY = ARCH; jn.push(base); arches++; under.push(top);
    }
    // 挟み撃ちの「後ろの追手」を、アーチの真下の隠れた所に出さない（index.html の td）：近いので先に選ばれ、走者が進むと前や横になった（予告どおりの割合 85 → 77%）
    window.skyUnderArch = n => n.y < ARCH && under.some(b => n.x > b.minX - .5 && n.x < b.maxX + .5 && n.z > b.minZ - .5 && n.z < b.maxZ + .5);
    if (STAIR) {
      const steps = jn.filter(b => b.type === 'beam' && near(b.minX, STAIR.x0) && near(b.maxX, STAIR.x1) && b.minZ > STAIR.z0 - .03 && b.maxZ < STAIR.z1 + .03 && b.maxY < 3.05);
      if (steps.length !== 10) missing.push(['stair', steps.length]);
      for (const b of steps) { b.minZ += STAIR.dz; b.maxZ += STAIR.dz; }
      const f = steps[0]?.walkStair; if (f) { f.from += STAIR.dz; f.to += STAIR.dz; }
    }
    // 中央屋上の柵（roof-trenches.js の RAILS、高さ1 m）：乗り越えるだけ。開始位置を守る2本（KEEP_RAILS）だけ残す。
    let rails = 0;
    for (let i = jn.length - 1; i >= 0; i--) if (jn[i].roofRail && !KEEP_RAILS.includes(jn[i].roofRail)) { jn.splice(i, 1); rails++; }
    const result = { removed: removed.length, changed, arches, rails, keptRails: KEEP_RAILS.slice(), missing };
    window.SKY_MAP_PRUNE = result;
    if (missing.length) console.warn('map prune: not found', JSON.stringify(missing));
    return result;
  }
  window.SKY_MAP_PRUNE = OFF ? { removed: 0, rails: 0, missing: [], off: true } : null;
  window.buildMapPrune = build;
})();
