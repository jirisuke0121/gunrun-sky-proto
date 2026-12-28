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
    { id: 'frame-west', y: 7.2, box: [17.8, 8.4, 24.4, 12.8], decks: [[17.8, 8.4, 20.4, 12.8], [20.4, 11.2, 22.4, 12.8], [22.4, 8.4, 24.4, 12.8]],
      shaft: [20.1, 11.35, 22.7, 12.7], slate: [[17.8, 8.4, 19.3, 12.8], [19.3, 10.9, 20.3, 12.8]], posts: [] },
    { id: 'frame-east', y: 6.2, box: [28, 8, 36.6, 12.4], decks: [[28, 8, 30.4, 12.4], [30.4, 8, 32.4, 9.6], [32.4, 8, 36.6, 12.4]],
      shaft: [30.1, 8.1, 32.7, 9.45], slate: [[34.6, 8, 36.6, 12.4], [33.6, 8, 34.6, 9.9]], posts: [[34.5, 8.4], [36.2, 8.4], [34.5, 11.1], [36.2, 11.1]] },
  ]);
  const THICK = .24, WOOD = 0x8ea4bd, TIMBER = 0x64513f, SHED = 2.6, api = { ROOFS, THICK };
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
    info.built = true; hook(); return out; };
  // 追手も、人と同じ隙間を同じ向きに跳ぶ。経路の網が自分で作る跳び（±1 m）は、ここの間隔だと通れない辺になるので、gap の印を付けて足す（zombie-gaps.js と同じ口）。
  //   zombie-hang.js が後から navHook を置き直すので、網を作る直前（建物を置く所）で包む。
  const EDGE = { roof: { y: 8, box: [12.4, 8.4, 14, 12.8] }, house: { y: 4.4, box: [40.5, 8, 42.2, 12.4] } };
  const hook = () => { const hang = root.skyZombieHang || (root.skyZombieHang = {}), prev = hang.navHook; hang.navHook = (nav, add, nodeAt) => { prev?.(nav, add, nodeAt); const [W, E] = ROOFS; info.leaps = 0;
    const pick = (r, side) => nav.nodes.filter(n => Math.abs(n.y - r.y) < .1 && n.x > r.box[0] - .1 && n.x < r.box[2] + .1 && n.z > r.box[1] - .1 && n.z < r.box[3] + .1 && (side < 0 ? n.x < r.box[0] + 1.3 : n.x > r.box[2] - 1.3));
    const join = (A, B) => { for (const a of A) for (const b of B) { if (Math.abs(a.z - b.z) > 1.1) continue; const len = Math.hypot(b.x - a.x, b.z - a.z), had = nav.out[a.id].map(e => nav.E[e]).find(e => e.to === b.id); if (had) had.gap = true; else { add(a, b, 6, Math.max(0, b.y - a.y), len); nav.E[nav.E.length - 1].gap = true; } info.leaps++; } };
    join(pick(EDGE.roof, 1), pick(W, -1)); join(pick(W, -1), pick(EDGE.roof, 1)); join(pick(W, 1), pick(E, -1)); join(pick(E, -1), pick(W, 1)); join(pick(E, 1), pick(EDGE.house, -1));
    // 西の屋根の北の縁 → 長い滑り台（人は跳んで降りられる。足さないと、追手だけ 37〜40 m の大回りだった）
    const slide = nav.nodes.filter(n => n.x > 20 && n.x < 28 && n.z > 2.2 && n.z < 3.8 && n.y > 2.4 && n.y < 5.8);
    for (const a of nav.nodes) if (Math.abs(a.y - W.y) < .1 && a.x > W.box[0] && a.x < W.box[2] && a.z > W.box[1] - .1 && a.z < W.box[1] + 1.1) for (const b of slide) if (Math.abs(a.x - b.x) < 2.6 && !nav.out[a.id].some(e => nav.E[e].to === b.id)) { add(a, b, 6, 0, Math.hypot(b.x - a.x, b.z - a.z)); nav.E[nav.E.length - 1].gap = true; info.leaps++; } }; };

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
      for (const z of [z0 + .25, z1 - .25]) add(x1 - x0, .2, .16, cx, u - .1, z);                                        // 桁
      for (const x of [x0 + .3, a - .1, c + .1, x1 - .3]) add(.16, .2, z1 - z0 - .3, x, u - .28, cz);                    // 大引
      const brace = (px, pz, dx, dz, run) => { const L = Math.hypot(run, run); add(dx ? L : .13, .13, dz ? L : .13, px + dx * run / 2, u - .36 - run / 2, pz + dz * run / 2, dz ? -dz * Math.PI / 4 : 0, dx ? dx * Math.PI / 4 : 0); };
      for (const z of [b + .18, d - .18]) { brace(a, z, -1, 0, Math.min(2, a - x0 - .2)); brace(c, z, 1, 0, Math.min(2, x1 - c - .2)); }
      const north = b - z0 > z1 - d, far = north ? b - z0 : z1 - d; for (const x of [a + .18, c - .18]) brace(x, north ? b : d, 0, north ? -1 : 1, Math.min(2.4, far - .3));   // 張り出した側
      for (const [x, z] of r.posts) add(.2, u - .36 - SHED, .2, x, (u - .36 + SHED) / 2, z); }                           // 小屋の屋根（2.6 m）に立てた柱
    game.ue.add(group); });
})(typeof window !== 'undefined' ? window : globalThis);
