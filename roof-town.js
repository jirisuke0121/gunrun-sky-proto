// 屋根の町（試作、旧市街、2026-12-22、docs/ROOF_TOWN_2026-12-22.md）。?roofs=1 のときだけ（RULE。既定の地図は同じ）。
// 本人「2 と 7 をまとめて」＝中央屋上は広い板で技が続かない（ノーマルで捕まった人は時間の 43% をここで過ごす）／平らな箱の屋根が多く、町が積み木に見える。
//   * 中央屋上の空いた 3 区画に、低い切妻の屋根裏（棟まで 1.9 m）を 1 つずつ。走って上がれて、自分でスライディングすると滑り降りる（slope-slide.js の斜面）。
//     立つだけで勝手に滑る屋根ではない。降りた先に溝（3 m・4 m）があり、滑る → 溝を跳ぶ → 次の屋根、と続く。
//     北西の屋根の軒は溝の縁まで伸ばす（軒と縁の間に平らな助走が残ると、早く踏み切った跳びが溝に落ちた）。
//     北東の高い家（取っ手で登る 11.4 m）は、切妻にすると人だけが跳べる隙間が 10 か所増えたので外した。
//   * 町の家 4 軒の平らな屋根も同じ切妻に。
// 決まり：東の隙間・溝・筒の穴・石段・ジップの綱・柵・樽には触らない。どの屋根も追手が走って上がれる（段 0.2 m）＝関所も安全地帯も作らない。
(() => {
  const ON = typeof location !== 'undefined' && new URLSearchParams(location.search).get('roofs') === '1';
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
  const info = { on: ON, ROOFS, built: 0 };
  // 当たりだけを置く（段 0.2 m の見えない箱。斜面として登録されるので、しゃがむと滑る。0.6 の急さでは、stair-walk.js に屋根として登録しないと走りがよじ登りに化けて止まる）。絵は enhancements.js の「Sloped roofs」と同じ材料で dress() が描く。
  const frame = r => { const x = r.ridge === 'x'; return { x, axis: x ? 'z' : 'x', a0: x ? r.z0 : r.x0, a1: x ? r.z1 : r.x1, b0: x ? r.x0 : r.z0, b1: x ? r.x1 : r.z1, mid: x ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2 }; };
  const STEP = .2;
  function build({ ne }) {
    if (!ON) return info;
    for (const r of ROOFS) {
      const f = frame(r), half = f.mid - f.a0, n = Math.round(r.h / STEP), grade = r.h / half;
      for (const s of [-1, 1]) { const steps = []; for (let k = 0; k < n; k++) {
        const outer = f.mid + s * half * (1 - k / n), inner = f.mid + s * half * (1 - (k + 1) / n), top = r.y + (k + .5) * r.h / n, lo = Math.min(outer, inner), hi = Math.max(outer, inner);
        const box = f.x ? ne(f.b0, top - .6, lo, f.b1, top, hi, 'beam') : ne(lo, top - .6, f.b0, hi, top, f.b1, 'beam');
        box.hidden = true; box.roofTown = r.id; box.slideSlope = { axis: f.axis, grade, dx: f.x ? 0 : s, dz: f.x ? s : 0 }; steps.push(box);
      } const flight = window.skyStairWalk?.tag(steps, 'roof-' + r.id + (s < 0 ? '-a' : '-b')); if (flight) flight.roof = r.id; } // 屋根の扱い（stair-walk.js の roof）＝どの向きにも走れる・よじ登りに化けない
      info.built++;
    }
    return info;
  }
  // 絵：漆喰の妻壁・スレートの斜面・棟と軒と破風の木。addTris／addBox は enhancements.js の物（同じ材料の 1 メッシュにまとまる＝描画命令は増えない）。
  function dress({ addTris, addBox, plaster, tile, wood }) {
    if (!info.built) return;
    for (const r of ROOFS) {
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
  }
  if (typeof window === 'undefined') { module.exports = { ROOFS }; return; }
  window.SKY_ROOF_TOWN = info; window.buildRoofTown = build; info.dress = dress;
})();
