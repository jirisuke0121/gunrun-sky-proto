// 屋根の町（試作、旧市街、2026-12-22、docs/ROOF_TOWN_2026-12-22.md）。12/22 夜から既定（本人「全部入れて」）。?roofs=0 で前の地図（RULE）。
// 本人「2 と 7 をまとめて」＝中央屋上は広い板で技が続かない（ノーマルで捕まった人は時間の 43% をここで過ごす）／平らな箱の屋根が多く、町が積み木に見える。
//   * 中央屋上の空いた 3 区画に、低い切妻の屋根裏（棟まで 1.9 m）を 1 つずつ。走って上がれて、自分でスライディングすると滑り降りる（slope-slide.js の斜面）。
//     立つだけで勝手に滑る屋根ではない。降りた先に溝（3 m・4 m）があり、滑る → 溝を跳ぶ → 次の屋根、と続く。
//     北西の屋根の軒は溝の縁まで伸ばす（軒と縁の間に平らな助走が残ると、早く踏み切った跳びが溝に落ちた）。
//     北東の高い家（取っ手で登る 11.4 m）は、切妻にすると人だけが跳べる隙間が 10 か所増えたので外した。
//   * 町の家 4 軒の平らな屋根も同じ切妻に。
// 決まり：東の隙間・溝・筒の穴・石段・ジップの綱・柵・樽には触らない。どの屋根も追手が走って上がれる（段 0.2 m）＝関所も安全地帯も作らない。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('roofs') !== '0';
  // ridge: 棟の向き。x＝棟が東西（南北へ滑る）／z＝棟が南北（東西へ滑る）
  const ROOFS = Object.freeze([
    { id: 'attic-nw', x0: -10.4, x1: -4.8, z0: -5.8, z1: .7, y: 8, h: 1.9, ridge: 'x' },
    { id: 'attic-sw', x0: -10.4, x1: -2.6, z0: 4.8, z1: 11, y: 8, h: 1.9, ridge: 'x' },
    { id: 'attic-se', x0: 3.2, x1: 10.8, z0: 4.8, z1: 11, y: 8, h: 1.9, ridge: 'z' },
    { id: 'house-24', x0: -34, x1: -29, z0: -1, z1: 5, y: 5.5, h: 1.6, ridge: 'z' },
    { id: 'house-67', x0: -20, x1: -16, z0: 3, z1: 8, y: 7, h: 1.3, ridge: 'z' },
    { id: 'house-81', x0: -38, x1: -34.5, z0: 12, z1: 18, y: 4, h: 1.2, ridge: 'z' },
    { id: 'house-240', x0: 40.5, x1: 46, z0: 5, z1: 14, y: 4.4, h: 1.7, ridge: 'z' },
  ]);
  // 西の町の塔（12/22 その 2、docs/ROOF_SLIDE_2026-12-22.md の 2 章）。平らな頭の角柱が並んで積み木に見えていた。
  // どの塔の頭も「空の道」の踏み石（town-heights.js の Sky chain）なので、埋めない・高くしない：四方へ下る低い寄棟（てっぺんまで 0.8〜1.3 m）にして、今までどおり跳び乗れて歩ける。
  // 塔 A・D は、上に鉄棒（oldtown-high-bar-1）が振れるので平らなまま。
  const HIPS = Object.freeze([
    { id: 'tower-b', x0: -39.9, x1: -37.5, z0: -8, z1: -5.6, y: 13.9, h: .8 }, { id: 'tower-c', x0: -33.5, x1: -31.1, z0: -8, z1: -5.6, y: 13.3, h: .8 },
    { id: 'tower-b2', x0: -39.9, x1: -37.5, z0: -3.5, z1: -1.1, y: 13.4, h: .8 }, { id: 'tower-e', x0: -33.5, x1: -31.1, z0: -3.5, z1: -1.1, y: 12.8, h: .8 },
    { id: 'tower-l1', x0: -47, x1: -44.6, z0: 3, z1: 5.4, y: 13, h: .8 }, { id: 'tower-l2', x0: -48.5, x1: -46.1, z0: 8.4, z1: 10.8, y: 12.5, h: .8 },
    { id: 'tower-g', x0: -51.5, x1: -47.6, z0: 12.8, z1: 15.2, y: 12, h: .8 }, { id: 'tower-south', x0: -57.5, x1: -54, z0: 12, z1: 14, y: 11.6, h: .9 },
    { id: 'tower-west', x0: -58.5, x1: -55.5, z0: -12, z1: -7.5, y: 14.2, h: 1.3 }, { id: 'tower-bell', x0: -52, x1: -49.5, z0: -12, z1: -7.5, y: 14.2, h: 1.1 },
  ]);
  // 西の端の塔だけ、本物の尖塔にする（遠くからの目印）。頭（12.6 m）は 450 プレイで 0 回しか使われていない。まわりの床（11.7 m）から 3.25 m を越えて高くするので、上は足場にならない。
  const SPIRE = Object.freeze({ id: 'spire', x0: -66.5, x1: -64.5, z0: -8, z1: -6, y: 12.6, top: 16.6, tip: 23.4 });
  // 中央屋上の屋根裏 3 つは ?roofs=1 のときだけ（12/22 夜。既定にした直後の自動検査で、西へ戻るロープがつかめない・溝を跳べない所が出た）
  const ATTICS = ON && new URLSearchParams(location.search).get('roofs') === '1';
  const BUILT = ON ? ROOFS.filter(r => ATTICS || !(r.id.startsWith('attic-') || r.id === 'house-24' || r.id === 'house-240')) : []; // house-24 はロープの着地、house-240 ははしごの上がり口と 3 m の台からの跳び移りをふさいだ
  const info = { on: ON, ROOFS, HIPS, SPIRE, built: 0, hips: 0 };
  // 当たりだけを置く（段 0.2 m の見えない箱。斜面として登録されるので、しゃがむと滑る。0.6 の急さでは、stair-walk.js に屋根として登録しないと走りがよじ登りに化けて止まる）。絵は enhancements.js の「Sloped roofs」と同じ材料で dress() が描く。
  const frame = r => { const x = r.ridge === 'x'; return { x, axis: x ? 'z' : 'x', a0: x ? r.z0 : r.x0, a1: x ? r.z1 : r.x1, b0: x ? r.x0 : r.z0, b1: x ? r.x1 : r.z1, mid: x ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2 }; };
  const STEP = .2;
  function build({ ne }) {
    if (!ON) return info;
    for (const r of BUILT) {
      const f = frame(r), half = f.mid - f.a0, n = Math.round(r.h / STEP), grade = r.h / half;
      for (const s of [-1, 1]) { const steps = []; for (let k = 0; k < n; k++) {
        const outer = f.mid + s * half * (1 - k / n), inner = f.mid + s * half * (1 - (k + 1) / n), top = r.y + (k + .5) * r.h / n, lo = Math.min(outer, inner), hi = Math.max(outer, inner);
        const box = f.x ? ne(f.b0, top - .6, lo, f.b1, top, hi, 'beam') : ne(lo, top - .6, f.b0, hi, top, f.b1, 'beam');
        box.hidden = true; box.roofTown = r.id; box.slideSlope = { axis: f.axis, grade, dx: f.x ? 0 : s, dz: f.x ? s : 0 }; steps.push(box);
      } const flight = window.skyStairWalk?.tag(steps, 'roof-' + r.id + (s < 0 ? '-a' : '-b')); if (flight) flight.roof = r.id; } // 屋根の扱い（stair-walk.js の roof）＝どの向きにも走れる・よじ登りに化けない
      info.built++;
    }
    for (const r of HIPS) { const n = Math.round(r.h / STEP), half = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2, steps = [];
      for (let k = 0; k < n; k++) { const i = half * k / n, top = r.y + (k + .5) * r.h / n, box = ne(r.x0 + i, r.y - .3, r.z0 + i, r.x1 - i, top, r.z1 - i, 'beam'); box.hidden = true; box.roofTown = r.id; steps.push(box); }
      const flight = window.skyStairWalk?.tag(steps, 'roof-' + r.id); if (flight) flight.roof = r.id; info.hips++; }
    { const p = SPIRE, mx = (p.x0 + p.x1) / 2, mz = (p.z0 + p.z1) / 2; for (const [w, y0, y1] of [[1, p.y - .3, p.top], [.62, p.top, p.top + 2.6], [.3, p.top + 2.6, p.tip - 1]]) { const b = ne(mx - w, y0, mz - w, mx + w, y1, mz + w, 'slab'); b.hidden = true; b.roofTown = p.id; } }
    return info;
  }
  // 絵：漆喰の妻壁・スレートの斜面・棟と軒と破風の木。addTris／addBox は enhancements.js の物（同じ材料の 1 メッシュにまとまる＝描画命令は増えない）。
  function dress({ addTris, addBox, plaster, tile, wood }) {
    if (!info.built) return;
    for (const r of BUILT) {
      const f = frame(r), P = (a, y, b) => f.x ? [b, y, a] : [a, y, b], y = r.y, top = r.y + r.h, wall = .22, over = .16, run = Math.hypot(1, r.h / ((f.a1 - f.a0) / 2)),
        uvOf = q => f.x ? [q[0] * .35, (f.mid - Math.abs(q[2] - f.mid) * run) * .35] : [q[2] * .35, (f.mid - Math.abs(q[0] - f.mid) * run) * .35], // 瓦の目は、軒から棟へ同じ大きさで並べる
        quad = (m, p, q, u, v) => { addTris(m, [p, q, u, p, u, v], m === tile ? uvOf : null); };
      for (const [b, s] of [[f.b0 + wall, -1], [f.b1 - wall, 1]]) { // 妻の三角（外向き）
        const t = [P(f.a0 + .2, y, b), P(f.a1 - .2, y, b), P(f.mid, top - .06, b)]; addTris(plaster, (s > 0) !== f.x ? t : [t[0], t[2], t[1]]);
        const c = b + s * .03; // 木組み：束と横木
        const beam = (a, yy, w, h) => { const q = P(a, yy, c); addBox(wood, q[0], q[1], q[2], f.x ? .07 : w, h, f.x ? w : .07); };
        beam(f.mid, y + r.h * .45, .16, r.h * .84); beam(f.mid, y + r.h * .34, (f.a1 - f.a0) * .58, .13); beam(f.mid, y + .07, (f.a1 - f.a0) * .92, .14);
      }
      for (const a of [f.a0, f.a1]) { // 斜面（上）・小口（軒と破風の厚み）
        const s = a < f.mid ? -1 : 1, A0 = P(a, y + .05, f.b0 - over), A1 = P(a, y + .05, f.b1 + over), B1 = P(f.mid, top + .05, f.b1 + over), B0 = P(f.mid, top + .05, f.b0 - over), low = q => [q[0], q[1] - .16, q[2]];
        (s < 0) !== f.x ? quad(tile, A0, A1, B1, B0) : quad(tile, A1, A0, B0, B1);
        for (const [p, q] of [[A0, B0], [A1, B1]]) { quad(wood, p, q, low(q), low(p)); quad(wood, q, p, low(p), low(q)); }
        (s < 0) !== f.x ? quad(wood, low(A1), low(A0), low(B0), low(B1)) : quad(wood, low(A0), low(A1), low(B1), low(B0));
      }
      const m = P(f.mid, top + .07, (f.b0 + f.b1) / 2), L = f.b1 - f.b0 + over * 2 + .06; addBox(wood, m[0], m[1], m[2], f.x ? L : .2, .1, f.x ? .2 : L);
    }
    for (const r of HIPS) hip({ addTris, addBox, tile, wood }, r.x0, r.x1, r.z0, r.z1, r.y, r.h, .26);
    { const p = SPIRE, mx = (p.x0 + p.x1) / 2, mz = (p.z0 + p.z1) / 2, H = p.top - p.y;
      addBox(plaster, mx, p.y + H / 2, mz, 1.99, H, 1.99); for (const [y, w, h] of [[p.y + .1, 2.12, .2], [p.y + H * .52, 2.08, .13], [p.top - .1, 2.2, .22]]) addBox(wood, mx, y, mz, w, h, w);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(wood, mx + sx * .95, p.y + H / 2, mz + sz * .95, .18, H, .18);
      hip({ addTris, addBox, tile, wood }, p.x0, p.x1, p.z0, p.z1, p.top, 1.15, .5, .62); hip({ addTris, addBox, tile, wood }, mx - .62, mx + .62, mz - .62, mz + .62, p.top + 1.02, p.tip - p.top - 1.02, 0); addBox(wood, mx, p.tip + .35, mz, .08, .9, .08); }
  }
  // 寄棟：四方の斜面（スレート）・軒の厚みと隅の木。over＝軒の出、cut＝てっぺんを平らに残す半径（尖塔の裾）。
  function hip({ addTris, addBox, tile, wood }, x0, x1, z0, z1, y, h, over, cut = 0) {
    const half = Math.min(x1 - x0, z1 - z0) / 2, slope = h / (half - cut), lift = .05, a0 = x0 - over, a1 = x1 + over, b0 = z0 - over, b1 = z1 + over, yl = y + lift - (over ? .02 : 0), i = half - cut, top = y + h + lift,
      T = [[x0 + i, top, z0 + i], [x1 - i, top, z0 + i], [x1 - i, top, z1 - i], [x0 + i, top, z1 - i]], B = [[a0, yl, b0], [a1, yl, b0], [a1, yl, b1], [a0, yl, b1]], run = Math.hypot(1, slope);
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, p = B[k], q = B[n], u = T[n], v = T[k], alongX = k % 2 === 0, uvOf = w => alongX ? [w[0] * .35, Math.abs(w[2] - p[2]) * run * .35] : [w[2] * .35, Math.abs(w[0] - p[0]) * run * .35];
      addTris(tile, [q, p, u, p, v, u], uvOf);
      if (over) { const d = w => [w[0], w[1] - .15, w[2]]; addTris(wood, [p, q, d(p), q, d(q), d(p)]); } }
    if (over) addTris(wood, [[a0, yl - .15, b0], [a1, yl - .15, b0], [a1, yl - .15, b1], [a0, yl - .15, b0], [a1, yl - .15, b1], [a0, yl - .15, b1]]);
    if (cut) addTris(tile, [T[0], T[2], T[1], T[0], T[3], T[2]]); else if (x1 - x0 !== z1 - z0) addBox(wood, (x0 + x1) / 2, top + .02, (z0 + z1) / 2, Math.max(.14, x1 - x0 - half * 2 + .1), .09, Math.max(.14, z1 - z0 - half * 2 + .1)); else if (over) addBox(wood, (x0 + x1) / 2, top + .02, (z0 + z1) / 2, .22, .14, .22);
  }
  if (typeof window === 'undefined') { module.exports = { ROOFS, HIPS, SPIRE }; return; }
  window.SKY_ROOF_TOWN = info; window.buildRoofTown = build; info.dress = dress;
})();
