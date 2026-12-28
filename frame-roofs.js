// 骨組み屋根（旧市街、試作、2026-12-28）。?frames=1 のときだけ。
// 本人「お寺や旧市街地で、こういう感じ（Dying Light の夕暮れ、止まらず走れる自由さ）に憧れてる」→ 梁だけの屋根を 2 つ、中央屋上の南東 → 東の町の間の奈落の上に「進めて」。
//   * 埋めない・歩いてつながない（docs/COMBO_PLAN_2026-12-17.md の 10 章の失敗をくり返さない）：前後はどれも跳ぶ。梁の抜けた所は落ちる。
//   * 当たりは「梁が並んでいる所」だけの薄い板。抜けた所には何も無い。
// 見た目（同日その 2。本人「このマップに馴染む形で」）：瓦が落ちて垂木が出た、古い塔の屋根。町に今ある物だけで組む：
//   塔の胴＝西の町の塔と同じ箱（色も石積みも look-pass.js が付ける）／垂木＝渡り板と同じ色の板（0x8ea4bd）／残った瓦と軒＝家の屋根と同じ材料（enhancements.js）／方杖＝deck-frame.js と同じ色と太さ。
//   1 回めの明るい木の台・物干しは「後付け」に見えたのでやめた。
(root => {
  // decks：梁の並ぶ所 [x0, z0, x1, z1]。y＝上面
  const ROOFS = Object.freeze([
    { id: 'frame-west', y: 7.49, box: [17.5, 8.4, 24.4, 12.8], decks: [[17.5, 8.4, 21, 12.8], [21, 11.2, 22.8, 12.8], [22.8, 8.4, 24.4, 12.8]],
      shaft: [20.6, 11.35, 23.2, 12.7], slate: [[17.5, 8.4, 19.3, 12.8], [19.3, 10.9, 20.3, 12.8]], posts: [] },
    { id: 'frame-east', y: 6.98, box: [28, 8, 36.6, 12.4], decks: [[28, 8, 31.2, 12.4], [31.2, 8, 33, 9.6], [33, 8, 36.6, 12.4]],
      shaft: [30.8, 8.1, 33.4, 9.45], slate: [[34.6, 8, 36.6, 12.4], [33.6, 8, 34.6, 9.9]], posts: [[34.5, 8.4, 2.6], [36.2, 8.4, 2.6], [34.5, 11.1, 2.6], [36.2, 11.1, 2.6]] },   // 柱は小屋の屋根（2.6 m）の上
    // 同日その 3：南東の家の先。東の町を回って北へ（本人「上記でいい」＝5 秒を 10 秒以上に）
    { id: 'frame-plaza', y: 3.9, box: [49.4, 6.9, 55.9, 11.7], decks: [[49.4, 6.9, 53, 11.7], [53, 6.9, 55.9, 9.5]],
      shaft: [51, 8.6, 52.8, 10.4], slate: [[49.4, 6.9, 50.9, 11.7], [50.9, 10.4, 52, 11.7]], posts: [] },
    { id: 'frame-north', y: 3.4, box: [51.6, -8, 57.4, -2.9], decks: [[51.6, -4.6, 56.2, -2.9], [51.6, -6, 53.2, -4.6], [51.6, -8, 57.4, -6]],
      shaft: [52.6, -7.7, 54.4, -6.1], slate: [[55.6, -8, 57.4, -6], [51.6, -8, 52.6, -7]], posts: [] },
  ]);
  const THICK = .24, WOOD = 0x8ea4bd, TIMBER = 0x64513f, GATE = [51.9, 57.6], api = { ROOFS, THICK };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  const ON = new URLSearchParams(root.location?.search || '').get('frames') === '1', info = root.SKY_FRAME_ROOFS = { ...api, on: ON, built: false };
  if (!ON) return;
  // 垂木：0.5 m おき・幅 0.24 m。瓦の残っている所には出さない。上面は当たりの板と同じ高さ
  const rafters = r => { const out = []; for (const [a, b, c, d] of r.decks) { const n = Math.round((c - a) / .5); for (let k = 0; k < n; k++) { const x = a + (k + .5) * (c - a) / n; let lo = b, hi = d;
      for (const [p, q, s, t] of r.slate) if (x > p && x < s) { if (q <= lo + .01) lo = Math.max(lo, t); else if (t >= hi - .01) hi = Math.min(hi, q); }
      if (hi - lo > .3) out.push([x - .12, r.y - .2, lo - (lo === b ? .14 : 0), x + .12, r.y, hi + (hi === d ? .14 : 0)]); } } return out; };
  const base = root.buildRoofTown;
  root.buildRoofTown = function (ctx) { const out = base?.apply(this, arguments);
    for (const r of ROOFS) for (const [x0, z0, x1, z1] of r.decks) { const b = ctx.ne(x0, r.y - THICK, z0, x1, r.y, z1, 'beam'); b.hidden = true; b.frameRoof = r.id; }
    for (const r of ROOFS) { const [x0, z0, x1, z1] = r.shaft; ctx.ne(x0, -3, z0, x1, r.y - THICK - .02, z1, 'mono').frameRoof = r.id;   // 塔の胴。屋根の裏まで届く＝途中に受け皿になる段は無い
      for (const q of rafters(r)) { const b = ctx.ne(...q, 'beam'); b.tint = WOOD; b.frameRoof = r.id; } }
    // 東の外周の渡り板の南の柵（高さ 0.9 m）に切れ目を 1 つ：広場の屋根から跳んで来る所
    const rail = ctx.jn?.find(b => !b.off && Math.abs(b.minZ - 4.05) < .02 && Math.abs(b.maxY - 4.5) < .02 && b.minX < GATE[0] && b.maxX > GATE[1]);
    if (rail) { const far = ctx.ne(GATE[1], rail.minY, rail.minZ, rail.maxX, rail.maxY, rail.maxZ, rail.type); if (rail.tint != null) far.tint = rail.tint; far.frameRoof = 'gate'; rail.maxX = GATE[0]; info.gate = true; }
    info.built = true; hook(); return out; };
  // 追手も、人と同じ隙間を同じ向きに跳ぶ。経路の網が自分で作る跳び（±1 m）は、ここの間隔だと通れない辺になるので、gap の印を付けて足す（zombie-gaps.js と同じ口）。
  //   zombie-hang.js が後から navHook を置き直すので、網を作る直前（建物を置く所）で包む。
  //   つなぐ相手：屋根どうしと、まわりの今ある床。1.2 m より高い所へは跳ばない（人も同じ高さで技が出ない）。
  const SPOTS = [...ROOFS, { y: 8, box: [11, 1.5, 14, 13.8] }, { y: 4.4, box: [40.5, 5, 46, 14] }, { y: 3.6, box: [51.5, .7, 59.4, 4] }, { y: 3.6, box: [59.5, -14, 61.8, 4] }, { y: 3, box: [40.5, -4, 46, 3] }, { y: 5.8, box: [35.3, 1.15, 36.7, 6.7] }];   // 5.8 m：木の通路
  const hook = () => { const hang = root.skyZombieHang || (root.skyZombieHang = {}), prev = hang.navHook; hang.navHook = (nav, add, nodeAt) => { prev?.(nav, add, nodeAt); const W = ROOFS[0]; info.leaps = 0;
    const on = r => nav.nodes.filter(n => Math.abs(n.y - r.y) < .1 && n.x > r.box[0] - .1 && n.x < r.box[2] + .1 && n.z > r.box[1] - .1 && n.z < r.box[3] + .1), nodes = SPOTS.map(on);
    SPOTS.forEach((A, i) => SPOTS.forEach((B, j) => { if (i === j || !A.id && !B.id || B.y - A.y > 1.2) return; const [p, q] = [A.box, B.box], gx = Math.max(q[0] - p[2], p[0] - q[2]), gz = Math.max(q[1] - p[3], p[1] - q[3]), gap = Math.max(gx, gz); if (gap < .8 || gap > 4.6 || Math.min(gx, gz) > -1) return;
      for (const a of nodes[i]) for (const b of nodes[j]) { const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z), [along, side] = gx > gz ? [dx, dz] : [dz, dx]; if (side > 1.1 || along > gap + 2.1) continue;
        const had = nav.out[a.id].map(e => nav.E[e]).find(e => e.to === b.id); if (had) { if (had.kind === 6) had.gap = true; } else { add(a, b, 6, Math.max(0, b.y - a.y), Math.hypot(b.x - a.x, b.z - a.z)); nav.E[nav.E.length - 1].gap = true; } info.leaps++; } }));
    // 北の屋根の西の縁 → 塔と家の間の地面（人は跳んで降りられる 5.7 m）
    { const pick = (x, y, z) => nav.nodes.find(n => Math.abs(n.x - x) < .6 && Math.abs(n.y - y) < .15 && Math.abs(n.z - z) < .6), a = pick(52, ROOFS[3].y, -5), b = pick(45, 0, -5); if (a && b) { add(a, b, 6, 0, Math.hypot(b.x - a.x, b.z - a.z)); nav.E[nav.E.length - 1].gap = true; info.leaps++; } }
    // 西の屋根の北の縁 → 長い滑り台（人は跳んで降りられる。足さないと、追手だけ 37〜40 m の大回りだった）
    const slide = nav.nodes.filter(n => n.x > 20 && n.x < 28 && n.z > 2.2 && n.z < 3.8 && n.y > 2.4 && n.y < 5.8);
    for (const a of nav.nodes) if (Math.abs(a.y - W.y) < .1 && a.x > W.box[0] && a.x < W.box[2] && a.z > W.box[1] - .1 && a.z < W.box[1] + 1.1) for (const b of slide) if (Math.abs(a.x - b.x) < 2.6 && !nav.out[a.id].some(e => nav.E[e].to === b.id)) { add(a, b, 6, 0, Math.hypot(b.x - a.x, b.z - a.z)); nav.E[nav.E.length - 1].gap = true; info.leaps++; } }; };

  // 同じ道に頼ると先回り（本人 12/13「1 回うまく逃げた人は報われ、同じ近道の輪に頼り続けると先回りされる」と同じ考え）：
  //   西の屋根・広場の屋根に、AGAIN 秒以内にもう一度乗ったら、遠い追手を 2 体、1 つ先と 2 つ先の屋根へ落とす（数は増えない）。人には滑り台・木の通路・引き返すの逃げ道が残る。
  //   測った理由：中央 → 東の外周 → 歩いて中央、を回り続けるだけの走者（1 周 約 17 秒）が、ノーマルで 7 回中 2 回、2 分持った。
  const REPEAT = Object.freeze({ again: 75, left: 6, ahead: { 0: [[34, 6.98, 10], [43, 4.4, 9]], 2: [[54, 3.6, 2], [53, 3.4, -7]] } }), last = info.last = {}; info.sent = 0; let clock = 0;
  info.repeat = () => { const g = root.__game, c = g?.P, t = g?.GAME?.t ?? 0; if (!c || !c.onGround) return; if (t < clock) for (const k in last) delete last[k]; clock = t;
    for (const k in REPEAT.ahead) { const r = ROOFS[k], p = c.pos; if (Math.abs(p.y - r.y) > .2 || p.x < r.box[0] || p.x > r.box[2] || p.z < r.box[1] || p.z > r.box[3]) continue;
      const was = last[k]; last[k] = t; if (was == null || t - was < REPEAT.left || t - was > REPEAT.again) continue;
      const spots = REPEAT.ahead[k].map(([x, y, z]) => ({ n: g.NAV.nodes[g.nodeAt(x, y + .1, z)] })).filter((o, i) => o.n && Math.abs(o.n.y - REPEAT.ahead[k][i][1]) < .2); info.sent += root.skyCampRush?.send?.(g, spots) || 0; } };
  addEventListener('load', () => { const R = root.skyCampRush, step = R?.step; if (step && !root.skyPracticeMode) R.step = function () { info.repeat(); return step.apply(this, arguments); }; });

  // ── 絵（当たりなし） ──
  // 残った瓦と軒：家の屋根（enhancements.js の houses）と同じ寸法・同じ材料。同じ 1 メッシュにまとまる
  const town = root.SKY_ROOF_TOWN, dress = town?.dress;
  if (town) town.dress = kit => { dress?.(kit); const { addBox, tile, wood } = kit;
    for (const r of ROOFS) for (const [x0, z0, x1, z1] of r.slate) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; addBox(tile, cx, r.y + .012, cz, w, .05, d, .35); addBox(wood, cx, r.y - .1, cz, w + .1, .15, d + .24); } };
  // 桁・柱・方杖：deck-frame.js と同じ色・太さ
  addEventListener('load', () => { const game = root.__skyInternals, { Box, Mesh, Group, Standard, Basic } = game?.Geom || {}; if (!info.built || !Box || root.skyPracticeMode) return;
    const m = Standard ? new Standard({ color: TIMBER, roughness: .9, metalness: 0 }) : new Basic({ color: TIMBER }), group = new Group(); group.name = 'Frame roofs';
    const add = (w, h, d, x, y, z, rx = 0, rz = 0) => { const k = new Mesh(new Box(w, h, d), m); k.position.set(x, y, z); k.rotation.x = rx; k.rotation.z = rz; k.userData.skyStaticBatch = true; group.add(k); };
    for (const r of ROOFS) { const [x0, z0, x1, z1] = r.box, [a, b, c, d] = r.shaft, u = r.y - .2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      for (const [z, at] of [[z0 + .25, z0 + .1], [z1 - .25, z1 - .1]]) { const on = r.decks.filter(k => k[1] <= at && k[3] >= at), a0 = Math.min(...on.map(k => k[0])), a1 = Math.max(...on.map(k => k[2])); add(a1 - a0, .2, .16, (a0 + a1) / 2, u - .1, z); }                                        // 桁
      for (const x of [x0 + .3, a - .1, c + .1, x1 - .3]) { const on = r.decks.filter(k => k[0] <= x && k[2] >= x), b0 = Math.min(...on.map(k => k[1])), b1 = Math.max(...on.map(k => k[3])); add(.16, .2, b1 - b0 - .3, x, u - .28, (b0 + b1) / 2); }                    // 大引
      const brace = (px, pz, dx, dz, run) => { const L = Math.hypot(run, run); add(dx ? L : .13, .13, dz ? L : .13, px + dx * run / 2, u - .36 - run / 2, pz + dz * run / 2, dz ? -dz * Math.PI / 4 : 0, dx ? dx * Math.PI / 4 : 0); };
      for (const z of [b + .18, d - .18]) { brace(a, z, -1, 0, Math.min(2, a - x0 - .2)); brace(c, z, 1, 0, Math.min(2, x1 - c - .2)); }
      const north = b - z0 > z1 - d, far = north ? b - z0 : z1 - d; for (const x of [a + .18, c - .18]) brace(x, north ? b : d, 0, north ? -1 : 1, Math.min(2.4, far - .3));   // 張り出した側
      for (const [x, z, y] of r.posts) add(.2, u - .36 - y, .2, x, (u - .36 + y) / 2, z); }                           // 今ある床に立てた柱
    game.ue.add(group); });
})(typeof window !== 'undefined' ? window : globalThis);
