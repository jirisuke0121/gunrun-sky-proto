// 追手に追い詰められて詰みやすい所の直し（旧市街、2026-12-29）。docs/TRAP_SPOTS_2026-12-29.md
// 本人「細かなストレスになりそうなポイントがたくさんありそう」「突っかかるというのは、敵に追い詰められて詰みやすいポイントとかね」。
// 実プレイ 160 本で、走っていて止まった所・噛まれた所を集め、噛まれた場面を本物の追手でやり直して（どの向きへ走っても噛まれる＝詰み）、場所ごとに直す。
// 直し方の順番：① 走りを止めるだけの物を外す・削る　② 走ったまま先へ抜けられるようにする（追手も跳べる隙間は、走るだけで跳ぶ）　③ 行き止まりに、歩いて抜ける出口（段 0.35 m の階段・板）を足す。
//   登るだけの物・避けるだけの物は足さない。奈落は埋めない・歩いてつながない（AGENTS.md 2 章）。
// ?trap=0 で全部前・?trap=名前,名前 でその名前の直しだけ入れる（測り比べ用）。遊びの決まりが変わるので rule-flags.js の RULE。
(function (root) {
  const param = new URLSearchParams(location.search).get('trap'), OFF = param === '0', ONLY = param && !OFF ? param.split(',') : null;
  const WOOD = 0x8ea4bd, STAIR = 0xe39a4a;   // 木の板（薄い板は deck-frame.js が桁と方杖を付ける）・階段（真ん中の階段と同じ色）
  // 階段：floor から n 段（段 0.35 m）。axis は上がる向きの軸、s0 は 1 段めの手前の端、dir は向き、[w0, w1] は幅。thick を渡すと厚さ thick の板（下が空く）、渡さなければ bottom まで詰まった段。
  const stairs = ({ axis, s0, dir, w0, w1, n, floor, bottom = floor - .3, thick = 0, kind = 'stair', depth = .5 }) => Array.from({ length: n }, (_, k) => {
    const a = +(s0 + dir * depth * k).toFixed(2), b = +(a + dir * depth).toFixed(2), top = +(floor + .35 * (k + 1)).toFixed(2), lo = thick ? +(top - thick).toFixed(2) : bottom, [s1, s2] = [Math.min(a, b), Math.max(a, b)];
    return { kind, box: axis === 'x' ? [s1, lo, w0, s2, top, w1] : [w0, lo, s1, w1, top, s2] };
  });
  // 1 か所 1 項目：
  //   remove … 外す箱 [種類, minX, minY, minZ, maxX, maxY, maxZ]（家の皮があれば一緒に外れる）
  //   add    … 足す箱 { box: [x0,y0,z0,x1,y1,z1], kind: 'wood' | 'stair' }・stairs({…})
  //   edit   … 今ある箱の大きさを変える { from: [種類, 6 つの数], to: [6 つの数] }
  //   leaps  … 追手も跳べるようにする隙間 [踏み切り x,y,z, 着く x,y,z]（経路の点。zombie-gaps.js と同じ作り）
  //   free   … leaps を足したので、走るだけで跳んでよくなった隙間 [踏み切り x,y,z, 着く x,y,z]（gap-auto.js の FAR から外す。どちらも 2.2 m 以内）
  const FIXES = [
    // --- A 東の塔のまわり ---
    // 塔の西の足元の L 字の壁（高さ 3.8 m）：登っても先がなく、通りを横に塞ぐ。160 本で 9 人が 9 回ぶつかって止まり、5 人が 3 秒以内に噛まれ、2 人がそのまま終わった。内側は袋小路。
    { id: 'lwall', remove: [['slab', 36, 0, -8.7, 40, 3.8, -8.3], ['slab', 36.3, 0, -8.3, 36.7, 3.8, -5]] },
    // --- B 中央の建物の北東・北の外周 ---
    // --- C 中央の建物の中・北の通路 ---
    // --- D 中央屋上 ---
    // --- E 中央の西の通り ---
    // --- F 西の広場 ---
    // --- G 西の端 ---
    // --- H 東の橋・東の通路・南東 ---
  ];
  const on = FIXES.filter(f => !OFF && (!ONLY || ONLY.includes(f.id))), all = k => on.flatMap(f => f[k] || []);
  const info = root.SKY_TRAP_FIX = { on: on.map(f => f.id), ids: FIXES.map(f => f.id), off: OFF, removed: 0, added: 0, leaps: 0, missing: [], free: all('free') };
  // 家の皮（enhancements.js の壁・屋根の絵とカメラの当たり）：外した箱・大きさを変えた箱は描かない（すり抜ける箱を残さない）
  root.SKY_PRUNED_HOUSES = (root.SKY_PRUNED_HOUSES || []).concat([...all('remove'), ...all('edit').map(e => e.from)].map(r => [r[1], r[3], r[4], r[6]]));
  const near = (a, b) => Math.abs(a - b) < .03;
  const find = (jn, r) => jn.findIndex(b => b.type === r[0] && near(b.minX, r[1]) && near(b.minY, r[2]) && near(b.minZ, r[3]) && near(b.maxX, r[4]) && near(b.maxY, r[5]) && near(b.maxZ, r[6]));
  root.buildTrapSpots = ({ ne, jn }) => {
    for (const r of all('remove')) { const i = find(jn, r); if (i < 0) { info.missing.push(r); continue; } jn.splice(i, 1); info.removed++; }
    for (const e of all('edit')) { const i = find(jn, e.from); if (i < 0) { info.missing.push(e.from); continue; } const b = jn[i]; [b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ] = e.to; info.edited = (info.edited || 0) + 1; }
    for (const f of on) for (const a of f.add || []) { const b = ne(...a.box, 'slab'); b.tint = a.kind === 'stair' ? STAIR : WOOD; b.trapFix = f.id; if (a.lookPart) b.lookPart = a.lookPart; info.added++; }
    if (info.missing.length) console.warn('trap spots: not found', JSON.stringify(info.missing));
    return info;
  };
  // 追手の跳び：zombie-gaps.js と同じく、網を作る途中で辺を足す（跳ぶ弧の当たりの確かめは zombie-routing.js）
  if (all('leaps').length) {
    const hang = root.skyZombieHang || (root.skyZombieHang = {}), prev = hang.navHook;
    hang.navHook = (nav, add, nodeAt) => { prev?.(nav, add, nodeAt);
      const at = (x, y, z) => { const n = nav.nodes[nodeAt(x, y + .1, z)]; return n && Math.abs(n.y - y) < .3 && Math.hypot(n.x - x, n.z - z) < .75 ? n : null; };
      for (const p of all('leaps')) { const A = at(p[0], p[1], p[2]), B = at(p[3], p[4], p[5]);
        if (!A || !B || A === B) { info.missing.push(p); continue; } if (nav.out[A.id].some(e => nav.E[e].to === B.id)) continue;
        add(A, B, 6, Math.max(0, B.y - A.y), Math.hypot(B.x - A.x, B.z - A.z)); nav.E[nav.E.length - 1].gap = true; info.leaps++; }
      if (info.missing.length) console.warn('trap spots: leap not found', JSON.stringify(info.missing)); };
  }
})(window);
