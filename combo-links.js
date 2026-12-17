// 連続技の試作（旧市街、2026-12-18）。docs/COMBO_PLAN_2026-12-17.md の 8 章。
// 本人「ゾンビがいるからこそ、ゾンビがいないときにはできないパルクールができる」。
//   * ?combo=1 のときだけ（試作。既定の地図は同じ）。遊びの決まりを変えるので rule-flags.js の RULE。
//   * 北の通りの下屋（西の建物 B の北の壁、x −26.4〜−24・z −3.2〜−1・上面 3.5 m）：
//     実プレイで赤回避が「高すぎて乗れない」と断られた 12 回のうち 5 回がこの通り（壁 6.4 m・北の台 4.2 m。赤の蹴りは 4.0 m まで）。
//     3.5 m は、人はよじ登れない（3.25 m まで）・追手は登れる（3.6 m まで）・赤の蹴りなら乗れる高さ。
//     通りで挟まれる → 赤回避で下屋へ → よじ登って建物の屋根（6.4 m）→ 東の板の坂 → 中央の屋上、がつながる。
//     頭上の板の坂（x −27.3〜−26.7）と爆風樽（x −18.5）は避けた。作りは street-line.js の下屋と同じ（家と同じ漆喰の体＋板屋根）。
//   * 大屋根の家（12/18 その 3。本人「インパクト大きく」）：中央の屋上と東の町の間の空き（x 17〜34・z 3.8〜13.5。前は奈落）に家を 1 軒。
//     屋根は西 8.0 m → 東 4.6 m の片流れ（幅 9.7 m・長さ 17 m。自分でスライディングすると滑る。今ある滑り台は幅 1.4 m）。
//     - 東の橋の南の縁（12 m）から跳ぶと、鉄棒④の列の上を越えて約 7 m 先のこの屋根に着く（前は奈落）。届かなければ北の滑り台に落ちる。
//     - 西は中央の屋上から渡り板（追手も走って来る）、東は軒から「崩れる渡り板」で南東の屋根（4.4 m）へ。
//     - 崩れる渡り板（3 枚）：人が踏んで離れた 0.35 秒後（乗ったままなら 1 秒後）に落ち、9 秒で戻る。追手が踏んでも落ちない。
//       落ちた先は地面・小屋の屋根（落差 4.4 m 以下＝奈落ではない）。追手ははしご・小屋から登り直す。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('combo') === '1';
  const LEANTO = { id: 'combo-leanto-north', minX: -26.4, maxX: -24, minZ: -3.2, maxZ: -1, top: 3.5, thick: .15, house: [-26.5, 2] };
  const HOUSE = { id: 'combo-great-roof', x0: 17, x1: 34, z0: 3.9, z1: 13.4, y0: 8, y1: 4.6, eave: .1, link: { minX: 14, maxX: 17, minZ: 9, maxZ: 11.5 } };
  const PLANK = { id: 'combo-fall-plank', minX: 34, maxX: 40.5, minZ: 9.4, maxZ: 11.4, top: 4.4, thick: .25, parts: 3, leave: .35, stand: 1, back: 9, fall: .7 };
  const roofY = x => HOUSE.y0 + (HOUSE.y1 - HOUSE.y0) * (x - HOUSE.x0) / (HOUSE.x1 - HOUSE.x0);
  const info = { on: ON, LEANTO, HOUSE, PLANK, roofY, built: false, parts: [], stats: { drops: 0, backs: 0 } };
  function build({ ne, jn, hd, Ja }) {
    if (!ON) return info;
    const o = LEANTO;
    const house = jn.find(h => !h.off && !h.hidden && h.minY <= .1 && h.maxY >= o.top && o.house[0] > h.minX && o.house[0] < h.maxX && o.house[1] > h.minZ && o.house[1] < h.maxZ && (h.maxX - h.minX) * (h.maxZ - h.minZ) < 700);
    // 体は屋根の高さまで 1 つの箱（street-line.js の屋台と同じ。薄い板を重ねると、板の下に経路の点が二重にできる）
    const body = ne(o.minX, 0, o.minZ, o.maxX, o.top, o.maxZ, 'slab'); body.streetLine = o.id; body.comboLink = o.id; body.lookPart = house;
    if (hd) {
      const H = HOUSE, n = 8, w = (H.x1 - H.x0) / n;
      // 体：石の土台（雲の下まで）＋漆喰の壁を 8 つ（屋根の下に合わせて段々に低く。1 つめの箱の色で塗る）
      const base = ne(H.x0, -150, H.z0, H.x1, 0, H.z1, 'mono'); base.comboLink = H.id;
      let first = null;
      for (let k = 0; k < n; k++) { const b = ne(H.x0 + k * w, 0, H.z0, H.x0 + (k + 1) * w, roofY(H.x0 + (k + 1) * w) - .3, H.z1, 'mono'); b.comboLink = H.id; if (first) b.lookPart = first; else first = b; }
      // 屋根：滑れる段（当たり）と 1 枚の屋根板（見た目）。軒は壁から 0.1 m 出す
      const before = jn.length; hd('x', H.x0, H.x1, H.z0 - H.eave, H.z1 + H.eave, H.y0, H.y1, .3);
      for (let i = before; i < jn.length; i++) jn[i].comboLink = H.id;
      info.roofLook = Ja && Ja[Ja.length - 1];
      // 中央の屋上からの渡り板（木）
      const L = H.link, link = ne(L.minX, H.y0 - .25, L.minZ, L.maxX, H.y0, L.maxZ, 'beam'); link.tint = 0x8ea4bd; link.comboLink = H.id;
      // 崩れる渡り板：当たりだけの箱（絵は下で作る）
      const P = PLANK, pw = (P.maxX - P.minX) / P.parts;
      for (let k = 0; k < P.parts; k++) { const b = ne(P.minX + k * pw, P.top - P.thick, P.minZ, P.minX + (k + 1) * pw, P.top, P.maxZ, 'beam'); b.hidden = true; b.comboLink = P.id; b.comboPart = k;
        info.parts.push({ b, k, state: 'up', t: 0, stand: 0, touched: false, mesh: null }); }
    }
    info.built = true; return info;
  }
  if (typeof window === 'undefined') return;
  let lastT = 0;
  const inside = (b, p, r = .3) => p.x > b.minX - r && p.x < b.maxX + r && p.z > b.minZ - r && p.z < b.maxZ + r;
  function restore(part) { part.b.off = false; part.state = 'up'; part.t = part.stand = 0; part.touched = false; if (part.mesh) { part.mesh.visible = true; part.mesh.position.y = part.y0; part.mesh.rotation.set(0, 0, 0); } }
  function step(dt) {
    const game = window.__skyInternals; if (!ON || !info.parts.length || !game) return;
    const c = game.c, P = PLANK, now = game.z?.t ?? 0;
    if (now < lastT - .5 || game.modeRef?.() !== 'play') { for (const part of info.parts) if (part.state !== 'up') restore(part); }   // ランが変わったら戻す
    lastT = now; if (game.modeRef?.() !== 'play' || !(dt > 0)) return;
    for (const part of info.parts) { const b = part.b;
      if (part.state === 'up') {
        const on = c.onGround && inside(b, c.pos, 0) && Math.abs(c.pos.y - b.maxY) < .2;
        if (on) { part.touched = true; part.stand += dt; part.t = 0; } else if (part.touched) part.t += dt;
        if (part.mesh) part.mesh.position.y = part.y0 - (part.touched ? .03 + Math.sin(now * 46 + part.k) * .012 : 0);   // 踏んだ板は沈んで震える
        if (part.touched && (part.t >= P.leave || part.stand >= P.stand)) { part.state = 'down'; part.t = 0; b.off = true; info.stats.drops++;
          // 上にいる追手は足場を失う（位置はそのまま。落ちるのはエンジンの物理）
          for (const z of window.__game?.zombies || []) if (!z.dead && z.pos && inside(b, z.pos, 0) && Math.abs(z.pos.y - b.maxY) < .3) { z.onGround = false; z.edge = -1; z.node = -1; } }
      } else { part.t += dt;
        if (part.mesh) { const f = Math.min(1, part.t / P.fall); part.mesh.visible = f < 1; part.mesh.position.y = part.y0 - f * f * 4.2; part.mesh.rotation.x = f * (.5 + part.k * .2); part.mesh.rotation.z = f * (.35 - part.k * .3); }
        if (part.t >= P.back) {   // 体が板の所に重なっている間は戻さない
          const clear = p => !(inside(b, p, .35) && p.y < b.maxY + .05 && p.y + 1.8 > b.minY);
          if (clear(c.pos) && (window.__game?.zombies || []).every(z => z.dead || !z.pos || clear(z.pos))) { restore(part); info.stats.backs++; } } }
    }
  }
  window.skyComboLinks = { step, info, restoreAll: () => info.parts.forEach(restore) };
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
    // 大屋根：屋根板をスレートの色に（当たりはそのまま）。両側の破風板と棟木は木（見た目だけ）
    const R = info.roofLook;
    if (R) { const slate = mat(0x5a6975);
      { const k = new Mesh(new Box(R.w + .06, R.h + .06, R.d + .06), slate); k.position.set(R.x, R.y + .02, R.z); k.rotation.set(0, 0, R.rz, 'YXZ'); k.name = 'Combo great roof'; k.userData.skyStaticBatch = true; group.add(k); }   // 元の屋根板（木の色）をスレートの板で包む
      const side = (z) => { const k = new Mesh(new Box(R.w + .1, .2, .14), timber); k.position.set(R.x, R.y + .06, z); k.rotation.set(0, 0, R.rz, 'YXZ'); k.userData.skyStaticBatch = true; group.add(k); };
      side(R.z - R.d / 2 - .02); side(R.z + R.d / 2 + .02);
      add(.2, .22, R.d + .3, HOUSE.x0 - .02, HOUSE.y0 - .08, R.z, timber); add(.16, .18, R.d + .3, HOUSE.x1 + .04, HOUSE.y1 - .1, R.z, timber); }
    // 崩れる渡り板の絵（1 枚ずつ動かすので、まとめ描きには入れない）
    for (const part of info.parts) { const b = part.b, g2 = new Group(), W = b.maxX - b.minX, D = b.maxZ - b.minZ;
      const put = (w, h, d, x, y, z, m) => { const k = new Mesh(new Box(w, h, d), m); k.position.set(x, y, z); g2.add(k); };
      for (let i = 0; i < 4; i++) put(W - .04, .06, D / 4 - .03, 0, -.03, -D / 2 + D / 8 + i * D / 4, board);
      for (const x of [-W / 2 + .12, W / 2 - .12]) put(.1, .16, D + .1, x, -.14, 0, timber);
      g2.position.set((b.minX + b.maxX) / 2, b.maxY, (b.minZ + b.maxZ) / 2); g2.name = 'Combo fall plank'; part.mesh = g2; part.y0 = b.maxY; game.ue.add(g2); }
    game.ue.add(group);
  });
})();
