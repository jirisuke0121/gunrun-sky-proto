// 木の足場の骨組み（旧市街、2026-12-07）。docs/MAP_WIDE_2026-12-07.md
// 町の木の足場（マップデータの色 0x8ea4bd の薄い板。空中回廊・渡り板・壁ぎわの台）は、柱の頭や壁に「板を置いただけ」に見えていた
// （本人「とってつけた感じ・レゴみたい」）。通りの上の道（street-line.js）と同じ作りを、町じゅうの板に揃える：
//   * 板の下に桁（長手に 2 本。幅の狭い板は 1 本）を通す。
//   * 板が壁・柱から張り出す所に、方杖（45°）を付ける。
// 見た目だけ：当たり判定・経路・乱数には触らない。色は木組みの色 1 つ。人の体が通る所（経路の点の上）には方杖を出さない。
// ?deckFrame=0 で外す。
(() => {
  const params = new URLSearchParams(location.search);
  const OFF = params.get('deckFrame') === '0' || params.get('walls') === 'plain';
  const info = { off: OFF, decks: 0, bearers: 0, braces: 0, skipped: 0 };
  window.skyDeckFrame = info;
  if (OFF) return;
  const WOOD = 0x8ea4bd, TIMBER = 0x64513f;
  const MIN_TOP = 2.5;          // これより低い板は地面・床の敷き板（下が見えない）。奈落の上に渡した低い板（trap-spots.js の overVoid）は付ける
  const MAX_THICK = .45;        // 薄い板だけ（太い梁・箱は対象外）
  const RUN = .8;               // 方杖の出（＝下がり）
  addEventListener('load', () => {
    const game = window.__skyInternals, g = window.__game;
    if (!game || !g || !g.solids || window.skyPracticeMode) return;
    const { Box, Mesh, Group, Standard, Basic } = game.Geom;
    if (!Box || !Mesh || !Group) return;
    const mat = Standard ? new Standard({ color: TIMBER, roughness: .9, metalness: 0 }) : new Basic({ color: TIMBER });
    const group = new Group(); group.name = 'Deck frame';
    const add = (w, h, d, x, y, z) => { const o = new Mesh(new Box(w, h, d), mat); o.position.set(x, y, z); o.userData.skyStaticBatch = true; group.add(o); return o; };
    const solids = g.solids.filter(b => !b.hidden && !b.off);
    const isDeck = b => b.tint === WOOD && b.maxY - b.minY <= MAX_THICK && (b.maxY >= MIN_TOP || b.overVoid) && Math.min(b.maxX - b.minX, b.maxZ - b.minZ) >= .55 && !b.streetLine && !b.streetDress;   // 通りの上の道の足場は street-line.js が自分で骨組みを付ける
    const decks = solids.filter(isDeck);
    const walls = solids.filter(b => !isDeck(b) && b.maxY - b.minY >= 1);
    const nodes = (g.NAV && g.NAV.nodes) || [];
    const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    // 体が通る所か：方杖の足もと（平面 x0..x1, z0..z1）に、板の下 0.2〜2.6 m の高さの経路の点がある
    const bodyAt = (x0, x1, z0, z1, under) => nodes.some(n => n.x > x0 - .35 && n.x < x1 + .35 && n.z > z0 - .35 && n.z < z1 + .35 && n.y > under - 2.6 && n.y < under - .2);
    const inside = (x, y, z, skip) => solids.some(b => b !== skip && x > b.minX + .02 && x < b.maxX - .02 && y > b.minY + .02 && y < b.maxY - .02 && z > b.minZ + .02 && z < b.maxZ - .02);
    for (const d of decks) {
      const under = d.minY, w = d.maxX - d.minX, l = d.maxZ - d.minZ, area = w * l;
      // 屋根・床の上に敷いた板は対象外（下が見えない）
      let rest = 0; for (const s of solids) if (s !== d && Math.abs(s.maxY - under) < .08) rest += Math.max(0, ov(d.minX, d.maxX, s.minX, s.maxX)) * Math.max(0, ov(d.minZ, d.maxZ, s.minZ, s.maxZ));
      if (rest > area * .6) { info.skipped++; continue; }
      info.decks++;
      // 桁：長手に通す
      const alongX = w >= l, L = alongX ? w : l, W = alongX ? l : w, cx = (d.minX + d.maxX) / 2, cz = (d.minZ + d.maxZ) / 2;
      for (const off of W >= 1 ? [-(W / 2 - .2), W / 2 - .2] : [0]) {
        if (alongX) add(L - .12, .18, .14, cx, under - .09, cz + off); else add(.14, .18, L - .12, cx + off, under - .09, cz);
        info.bearers++;
      }
      // 方杖：板を支える壁・柱の面から、板が 0.5 m 以上張り出している所
      for (const s of walls) {
        if (s.maxY < under - .15 || s.minY > under - 1 || ov(d.minX, d.maxX, s.minX, s.maxX) < -.15 || ov(d.minZ, d.maxZ, s.minZ, s.maxZ) < -.15) continue;
        for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const face = ox > 0 ? s.maxX : ox < 0 ? s.minX : oz > 0 ? s.maxZ : s.minZ;
          const reach = ox > 0 ? d.maxX - face : ox < 0 ? face - d.minX : oz > 0 ? d.maxZ - face : face - d.minZ;      // 面から板の先まで
          const back = ox > 0 ? face - d.minX : ox < 0 ? d.maxX - face : oz > 0 ? face - d.minZ : d.maxZ - face;       // 面が板の手前の端より内か
          if (reach < .5 || back < -.15) continue;
          const [a0, a1] = ox ? [Math.max(d.minZ, s.minZ), Math.min(d.maxZ, s.maxZ)] : [Math.max(d.minX, s.minX), Math.min(d.maxX, s.maxX)];
          if (a1 - a0 < .4) continue;
          const run = Math.min(RUN, reach - .1), len = Math.hypot(run, run);
          for (const a of a1 - a0 < .9 ? [(a0 + a1) / 2] : [a0 + .16, a1 - .16]) {
            const mx = ox ? face + ox * run / 2 : a, mz = oz ? face + oz * run / 2 : a, my = under - .18 - run / 2;
            if (inside(mx, my, mz, s) || inside(ox ? face + ox * run * .9 : a, under - .3, oz ? face + oz * run * .9 : a, s)) continue;
            if (bodyAt(Math.min(mx, ox ? face : a), Math.max(mx, ox ? face + ox * run : a), Math.min(mz, oz ? face : a), Math.max(mz, oz ? face + oz * run : a), under)) continue;
            const o = ox ? add(len, .11, .11, mx, my, mz) : add(.11, .11, len, mx, my, mz);
            if (ox) o.rotation.z = ox * Math.PI / 4; else o.rotation.x = -oz * Math.PI / 4;
            info.braces++;
          }
        }
      }
    }
    game.ue.add(group); info.meshes = group.children.length;
  });
})();
