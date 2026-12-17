// 連続技の試作（旧市街、2026-12-18）。docs/COMBO_PLAN_2026-12-17.md の 8 章。
// 本人「ゾンビがいるからこそ、ゾンビがいないときにはできないパルクールができる」。
//   * ?combo=1 のときだけ（試作。既定の地図は同じ）。遊びの決まりを変えるので rule-flags.js の RULE。
//   * 北の通りの下屋（西の建物 B の北の壁、x −26.4〜−24・z −3.2〜−1・上面 3.5 m）：
//     実プレイで赤回避が「高すぎて乗れない」と断られた 12 回のうち 5 回がこの通り（壁 6.4 m・北の台 4.2 m。赤の蹴りは 4.0 m まで）。
//     3.5 m は、人はよじ登れない（3.25 m まで）・追手は登れる（3.6 m まで）・赤の蹴りなら乗れる高さ。
//     通りで挟まれる → 赤回避で下屋へ → よじ登って建物の屋根（6.4 m）→ 東の板の坂 → 中央の屋上、がつながる。
//     頭上の板の坂（x −27.3〜−26.7）と爆風樽（x −18.5）は避けた。作りは street-line.js の下屋と同じ（家と同じ漆喰の体＋板屋根）。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('combo') === '1';
  const LEANTO = { id: 'combo-leanto-north', minX: -26.4, maxX: -24, minZ: -3.2, maxZ: -1, top: 3.5, thick: .15, house: [-26.5, 2] };
  const info = { on: ON, LEANTO, built: false };
  function build({ ne, jn }) {
    if (!ON) return info;
    const o = LEANTO;
    const house = jn.find(h => !h.off && !h.hidden && h.minY <= .1 && h.maxY >= o.top && o.house[0] > h.minX && o.house[0] < h.maxX && o.house[1] > h.minZ && o.house[1] < h.maxZ && (h.maxX - h.minX) * (h.maxZ - h.minZ) < 700);
    // 体は屋根の高さまで 1 つの箱（street-line.js の屋台と同じ。薄い板を重ねると、板の下に経路の点が二重にできる）
    const body = ne(o.minX, 0, o.minZ, o.maxX, o.top, o.maxZ, 'slab'); body.streetLine = o.id; body.comboLink = o.id; body.lookPart = house;
    info.built = true; return info;
  }
  if (typeof window === 'undefined') return;
  window.SKY_COMBO_LINKS = info;
  window.buildComboLinks = build;
  // 見た目だけ（当たりなし）：板屋根・軒桁・垂木の端。street-line.js の annex と同じ寸法
  addEventListener('load', () => {
    const game = window.__skyInternals;
    if (!game || !info.built || window.skyPracticeMode) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom || {};
    if (!Box || !Mesh || !Group) return;
    const Mat = Standard || Basic, mat = hex => new Mat(Standard ? { color: hex, roughness: .9, metalness: 0 } : { color: hex });
    const timber = mat(0x64513f), board = mat(0x7d5d42), group = new Group(); group.name = 'Combo links dress';
    const add = (w, h, d, x, y, z, m) => { const k = new Mesh(new Box(w, h, d), m); k.position.set(x, y, z); k.userData.skyStaticBatch = true; group.add(k); };
    const o = LEANTO, L = o.maxX - o.minX, Dp = o.maxZ - o.minZ, cx = (o.minX + o.maxX) / 2;
    add(L + .24, .05, Dp + .2, cx, o.top - .024, o.maxZ - Dp / 2 - .06, board);
    add(L + .1, .14, .1, cx, o.top - o.thick - .07, o.minZ - .02, timber);
    const n = Math.max(2, Math.round(L / .62)); for (let i = 0; i <= n; i++) add(.1, .12, .26, o.minX + .05 + i * (L - .1) / n, o.top - .11, o.minZ - .08, timber);
    game.ue.add(group);
  });
})();
