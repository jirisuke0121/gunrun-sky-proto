// 物の角をかすめたら、止まらずに横へ抜ける（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md 3 章）。本人「突っかかるとかそういうところの方が多そう」。
// 当たりの体は幅 0.64 m の四角。本編の D_ は、角への重なりが 0.16 m までなら横へずらして通していたが、それより深いと、その場で速さ 0 になっていた。
// 実プレイ 160 本で、重なり 0.16〜0.40 m で止まったのは 68 回・うち 18 回は 3 秒以内に噛まれていた（壁の角・柱・木箱の端・戸口の枠）。
// 床の上を走っているときだけ、角の外へ出るまで、走っている速さで横へ滑らせる（0.4 m で 0.07 秒）。進む速さは落とさない・行ける所は増えない（体が入る所だけ・床のある所だけ）。
//   倒している向きが横へ 19° より開いていて、抜ける側と逆のときは出さない（壁に沿って行きたい人を引き戻さない）。
// 追手には使わない。?cornerSlide=0 で前（RULE）。本編からの呼び出しは tools/corner-slide-patch.py。
(root => {
  const OFF = new URLSearchParams(root.location?.search || '').get('cornerSlide') === '0', MAX = .40, STEP = .04, AWAY = .35, LOOK = .08;
  // hit：この 1 コマの当たり（hitX・hitZ を消すと、その向きの速さが残る）・alongZ：z へ進んでいて当たった・dx,dz：この 1 コマで進むはずだった量・c：人・move：本編の Dn・free：体が入るか oe・floor：床があるか fq
  function slide(hit, alongZ, dx, dz, c, move, free, floor) {
    if (!c.onGround || c.state !== 'normal') return false;
    const ahead = alongZ ? dz : dx, side = alongZ ? dx : dz, v = Math.hypot(c.vel.x, c.vel.z), run = Math.hypot(dx, dz); if (v < 2 || run < 1e-6) return false;
    const y = c.pos.y + .03, h = c.h - .04, f = Math.sign(ahead) * LOOK, at = (s, a) => alongZ ? [c.pos.x + s, c.pos.z + a] : [c.pos.x + a, c.pos.z + s];
    const open = (s, a) => { const [x, z] = at(s, a); return free(x, y, z, c.r, h); };
    let best = null;
    for (const l of side < 0 ? [-1, 1] : [1, -1]) {
      if (side * l < 0 && Math.abs(side) > Math.abs(ahead) * AWAY) continue;
      for (let o = .2; o <= MAX + .001; o += STEP) { if (best && o >= best[0]) break; if (!open(l * o, 0)) break; if (open(l * o, f)) { const [x, z] = at(l * o, 0); if (floor(x, z, c.pos.y)) best = [o, l]; break; } }
    }
    if (!best) return false;
    const go = best[1] * Math.min(best[0], run); move(c, alongZ ? go : 0, 0, alongZ ? 0 : go, 0);
    if (alongZ) hit.hitZ = false; else hit.hitX = false; api.count++; return true;
  }
  const api = { on: !OFF, MAX, slide, count: 0 }; root.skyCorner = api;
})(typeof window === 'undefined' ? globalThis : window);
