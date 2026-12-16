// 連続性の直し（旧市街、2026-12-17）。docs/FLOW_BREAKS_2026-12-16.md の 5-2・docs/FLOW_BRIDGE_2026-12-17.md
// 本人「10〜15 秒、次々とつなげられる区間が欲しい」。西の塔 → 東の通路の 20 秒の道で、東の橋（x 17〜35・z −6〜−1.5・上面 12 m）だけが
// 4.3 秒の技なしの直線だった。物は足さず、中央屋上の溝（roof-trenches.js）と同じ作りの溝を 1 本掘る。
//   * ?flow=1 のときだけ（試作。既定の地図は同じ）。遊びの決まりを変えるので rule-flags.js の RULE。
//   * 溝は橋の幅いっぱい（両端は開いている。壁を残すと、その上を歩いて溝を避けられる）。幅 3 m・深さ 1.8 m。
//   * 場所は x 22.5〜25.5：西は南の面の取っ手（hang-walls.js の bridge、x 19.6〜22.2 → 橋の上 x 20.9）と爆風樽の着地（18, 12, −5）、
//     東はジップの台へ上がる段（x 26.5〜28.5、橋の北の縁）を避けた。
//   * 落ちても、その場でよじ登って出られる。追手は降りて登り直す（人は跳び越える）。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('flow') === '1';
  const TOP = 12, FLOOR = 10.2, BRIDGE = { minX: 17, maxX: 35, minZ: -6, maxZ: -1.5 };
  const TRENCH = { id: 'bridge', minX: 22.5, maxX: 25.5, minZ: BRIDGE.minZ, maxZ: BRIDGE.maxZ };
  function build({ ne, jn }) {
    const cutter = typeof window !== 'undefined' && window.skyTowerTunnel;
    if (!ON || !cutter) return null;
    const isBridge = b => !b.hidden && (b.type === 'mono' || b.type === 'slab') && Math.abs(b.minX - BRIDGE.minX) < .05 && Math.abs(b.maxX - BRIDGE.maxX) < .05
      && Math.abs(b.minZ - BRIDGE.minZ) < .05 && Math.abs(b.maxZ - BRIDGE.maxZ) < .05 && b.maxY > 11 && b.maxY < TOP + .05;
    const cut = cutter.cut(jn, { minX: TRENCH.minX, maxX: TRENCH.maxX, minY: FLOOR - .2, maxY: TOP + .5, minZ: BRIDGE.minZ - .1, maxZ: BRIDGE.maxZ + .1 }, isBridge);
    if (!cut) return null;
    // 溝の底。塊（mono）の天面は経路の対象外なので、橋の上と同じ種類の床を張る
    const f = ne(TRENCH.minX, FLOOR - .2, TRENCH.minZ, TRENCH.maxX, FLOOR, TRENCH.maxZ, 'slab'); f.tint = 0x6f8296; f.flowTrench = TRENCH.id;
    let removed = 0;
    for (let i = jn.length - 1; i >= 0; i--) { const b = jn[i];   // 溝に掛かる橋の上の小物は外す（落ちた追手が角に引っかかる。roof-trenches.js と同じ）
      if (b.type === 'prop' && b.minY >= TOP - .05 && b.minY < TOP + 2 && b.maxX > TRENCH.minX && b.minX < TRENCH.maxX && b.maxZ > TRENCH.minZ && b.minZ < TRENCH.maxZ) { jn.splice(i, 1); removed++; } }
    return { cut, removed };
  }
  if (typeof window === 'undefined') return;
  // 溝は屋外。建物の中として扱わせない（indoor-access.js）
  if (ON) (window.SKY_OPEN_PITS = window.SKY_OPEN_PITS || []).push({ minX: TRENCH.minX, maxX: TRENCH.maxX, minZ: TRENCH.minZ, maxZ: TRENCH.maxZ, minY: FLOOR - .2 });
  window.SKY_FLOW_LINKS = { on: ON, TOP, FLOOR, TRENCH, BRIDGE };
  window.buildFlowLinks = build;
})();
