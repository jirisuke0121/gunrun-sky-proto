// 乗り越えの技（2026-12-24、docs/FLOW_VAULT_2026-12-24.md）。本人「タイミング良い位置でジャンプ押すと、潜水するような姿勢で前宙して
//   勢い保ったまま乗り越えられる」「台がただ突起物だった場合は、そのまま跳び箱のように駆け抜ける」。スイッチは vault-switch.js（12/24 から既定、`?vault=0` で前。RULE）。旧市街・寺・入門・練習場。
// 走りながら、段の手前（着くまで lead 秒以内）でジャンプを押すと、ふつうのジャンプの代わりに出る：
//   over … 突起物（高さ 1.35 m・奥行き 1.7 m まで、向こうに床）：両手をついて脚を開いて越える。
//   dive … 台（0.6〜2.2 m）：頭から飛び込み、台の上で前転して走り抜ける。
//   flip … 高い台（2.2〜3.2 m）：壁を 1 歩蹴って縁に手をつき、前宙で上がる。
// 決まり：
//   ・出るときの速さは、入った速さ＋1.5 m/s（7.5 m/s まで。続けても重ならない）で、約 0.6 秒で走りの速さへ戻る。押さない・早すぎる押しは、今までどおり（自動の乗り越え・よじ登り・ジャンプ）。
//   ・新しく行ける所を作らない：上がる高さは今の上限（最後に立った床から 3.25 m）の内。着く所の先に床が無ければ出さない。
//   ・かわしの合図が出ている・追手が目の前なら出さない（同じボタンなので、かわしが先）。鉄棒・綱・ジップ・はしご・取っ手の前でも出さない。
//   ・踏み切りは縁の 2.6 m 手前まで（前宙は 2.1 m）・着く所は越えてから 2.6 m（台は 2.3 m）先まで。床が足りなければ縮める。宙の間は曲がれない。
//   ・噛まれないのは宙にいる間だけ（今の乗り越え・よじ登りと同じ）。台の上の前転はふつうの走り＝操作できる・噛まれる。
// 人の動きを持つのは宙の間だけ（エンジンの step の先頭から。fall-save.js と同じ口）。体の形は human-dodge.js、描くのは human-view.js。
import { GAP, GAP_PITCH, GAP_LOOK, GAP_FAR, planFar, planPlunge, planWindow, gapPlan, planGap, gapBody, gapHip, gapFloor, gapPhase } from './gap-trick.js?v=20261229-window-v1';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export const LEAP = Object.freeze({
  // 踏み切り：縁に触れるまで lead 秒より手前では出ない（12/24 その 4 に跳び箱と飛び込みを遠くから。前宙は足が壁に届く所だけ）
  minSpeed: 4.5, lead: Object.freeze({ over: .38, dive: .38, flip: .30 }), body: .32, reach: 2.75,          // 走っている速さ（m/s）・縁に触れるまでの秒数・人の半径・縁を探す距離（m）
  minRise: .6, overRise: 1.35, overDepth: 1.7, diveRise: 2.2, maxRise: 3.2, drop: 1.6,
  runout: 1.3, flipRunout: .9,                              // 着いた先に要る床（m）
  // 12/24 その 2（本人「もう少し速めてほしい」）：宙の速さと出る速さを、入った速さ＋boost にする（cap まで。重ならない＝続けても cap を超えない。もともと速ければそのまま）。
  //   出た後はエンジンの momentumDecay（2.5 m/s²）で、約 0.6 秒かけて走りの速さへ戻る。
  boost: 1.5, cap: 7.5,
  // 12/24 その 4（本人「一瞬飛ぶみたいな感じ。飛ぶ前と後でリーチを伸ばせば」）：当たりの体ごと、遠くから踏み切って遠くへ着く。after＝越えた後に飛ぶ距離（m）の上限で、床が足りなければ縮める（跳び箱は、宙にいるのが max 秒を越えないようにも）。
  //   hop＝段の上をさらに何 m 越えるか（頂点）。sweep で、飛ぶ線のどこでも体が当たらないことを確かめてから出す。
  // 12/24 その 3（本人「短すぎない？滑らかじゃない。余韻に浸りたい」）：着いた後、settle 秒で沈んで（dive は前転して）走りへ渡す。しゃがんだ形で長く止めない＝足が床を滑って見える。前傾とカメラは human-view.js と camera がゆっくり戻す。
  //   after が短い台だけ、見た目を lift m 浮かせて float 秒で降ろす。pE・pL：縁を越える時・見た目の着地での、技の進み。
  over: Object.freeze({ min: .34, max: .78, after: 2.6, hop: .5, pE: .24, pL: .80, lift: 0, float: .02, settle: .18 }),
  dive: Object.freeze({ min: .26, rise: .03, after: 2.3, hop: .55, pE: .13, pL: .47, lift: .42, float: .22, settle: .56 }),
  flip: Object.freeze({ min: .20, rise: .065, after: 2.1, hop: .55, pE: .27, pL: .82, lift: .5, float: .28, settle: .18 }),   // ふつうに跳んで登るより遅くしない（tools/vault/race.cjs）
  front: 1.9, landClear: .9,                                // 追手：前のこの距離・着く所のこの距離にいたら出さない
});
// 折れ線（なめらか）。keys：[[進み, 値], …]
export function along(keys, p) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (p <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return mix(va, vb, smooth(a, b, p)); }
  return keys[keys.length - 1][1];
}
// 折れ線を、つなぎ目で止まらない曲線で結ぶ（単調な 3 次）。along は点ごとに速さが 0 になるので、回りに使うとカクカクする。
export function flow(keys, p) {
  const n = keys.length; if (p <= keys[0][0]) return keys[0][1]; if (p >= keys[n - 1][0]) return keys[n - 1][1];
  const slope = i => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  const at = i => { if (i === 0) return slope(0); if (i === n - 1) return 0; const a = slope(i - 1), b = slope(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  let i = 0; while (p > keys[i + 1][0]) i++;
  const h = keys[i + 1][0] - keys[i][0], t = (p - keys[i][0]) / h, u = 1 - t;
  return keys[i][1] * (1 + 2 * t) * u * u + at(i) * h * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - at(i + 1) * h * t * t * u;
}
// 見た目の時間割。縁を越える時に手が台へ届く形になるように、縁の時刻で合わせる。着いた先の床が短いときは余韻を縮める（縁の外で回っている絵にしない）。
export function showing(plan, L = LEAP) {
  const P = L[plan.kind], ahead = plan.kind === 'over' ? 9 : plan.depth - (plan.land - plan.edge), room = clamp((ahead - .5) / 2.4);
  const near = 1 - clamp((plan.land - plan.edge - (plan.kind === 'over' ? plan.depth : 0) - .5) / 1.1), float = Math.max(.02, P.float * near * mix(.5, 1, room)), lift = P.lift * near * mix(.4, 1, room), settle = P.settle * mix(.6, 1, room);
  const e = clamp(crossing(plan), .12, .7), left = plan.T * (1 - e), pF = mix(P.pE, P.pL, left / (left + float));   // 縁を越えてから見た目が着くまで、同じ調子で回る
  return { float, settle, lift, total: float + settle, time: [[-plan.T, 0], [-plan.T * (1 - e), P.pE], [0, pF], [float, P.pL], [float + settle, 1]] };
}
// 体の前への回り（rad、腰が軸）。p：技ぜんたいの進み。
export const PITCH = Object.freeze({
  over: [[0, 0], [.2, .46], [.42, .4], [.66, .14], [.8, .22], [1, .26]],
  dive: [[0, .1], [.16, 1.25], [.30, 1.6], [.46, 2.2], [.86, Math.PI * 2 + .1], [1, Math.PI * 2 + .24]],
  flip: [[0, -.1], [.14, -.05], [.27, .8], [.48, 3.2], [.70, 5.5], [.85, Math.PI * 2 + .12], [1, Math.PI * 2 + .26]],
});
// 段を読む。world：{ top(x,z,lo,hi) その点のいちばん高い面（無ければ null）, step(x,z,lo,hi) 立てる面のうちいちばん低い物, free(x,y,z,r,h) }、
//   from：{x,y,z}、d：進む向き、v：速さ。
export function readStep(world, from, d, v, L = LEAP) {
  const at = (s, side = 0) => [from.x + d.x * s - d.z * side, from.z + d.z * s + d.x * side], y0 = from.y;
  const edgeOf = side => { for (let s = .08; s <= Math.min(L.reach, L.body + L.lead.dive * v) + .6; s += .04) { const [x, z] = at(s, side); if (!world.free(x, y0 + .46, z, .06, 1.2)) return s; } return null; };
  const edge = edgeOf(0); if (edge === null || edge > L.body + Math.max(L.lead.dive, L.lead.over) * v || edge > L.reach) return { why: 'far' };
  const topOf = (s, side) => { const [x, z] = at(s + .06, side); return (world.step || world.top)(x, z, y0 + .46, y0 + L.maxRise + .05); };   // 上に屋根がある台は、屋根ではなく台の面
  const top = topOf(edge, 0); if (top === null) return { why: 'high' };
  const rise = top - y0; if (rise < L.minRise) return { why: 'low' }; if (rise > L.maxRise) return { why: 'high' };
  const [bx, bz] = at(edge - .1), before = world.top(bx, bz, y0 - .6, top + .05); if (before !== null && before > top - .5) return { why: 'stairs' };
  for (const side of [-.26, .26]) { const e = edgeOf(side); if (e === null || Math.abs(e - edge) > .5) return { why: 'narrow' }; const t = topOf(e, side); if (t === null || Math.abs(t - top) > .12) return { why: 'uneven' }; }
  let depth = 0, end = 'open';
  for (let s = edge + .06; s <= edge + 5.4; s += .08) { const [x, z] = at(s), t = world.top(x, z, top - .4, top + .44); if (t === null) { end = 'drop'; break; } if (!world.free(x, t + .46, z, .08, 1.1)) { end = 'wall'; break; } depth = s - edge; }
  return { edge, top, rise, depth, end };
}
// 出す技と着く所を決める。出さないときは { why }。
export function planLeap(world, from, d, v, L = LEAP) {
  if (!(v >= L.minSpeed)) return { why: 'slow' };
  const s = readStep(world, from, d, v, L); if (s.why) return s;
  const y0 = from.y, at = k => [from.x + d.x * k, from.z + d.z * k], out = Math.max(v, Math.min(v + L.boost, L.cap));   // out：宙の速さ・出る速さ
  // 飛ぶ線の上で、体がどこにも当たらないか。前宙は壁に足をついてから上がるので、壁を越える所から。
  const sweep = p => { p.show = showing(p, L); const n = Math.ceil(p.T * 36); for (let i = 1; i < n; i++) { const k = i / n, b = bodyLine(p, k, L); if (p.kind === 'flip' && b.s < p.edge + .02) continue; const [x, z] = at(b.s); if (!world.free(x, b.y + .04, z, .26, p.kind === 'flip' ? 1.45 : 1.2)) return false; } return true; };
  const stand = (k, y) => { const [x, z] = at(k); return world.free(x, y + .02, z, L.body, 1.75); };
  const rising = () => { const [x, z] = at(Math.max(0, s.edge - .3)); return world.free(x, y0 + .5, z, .12, s.rise + .9); };
  const done = (kind, land, y1, T) => { const [x, z] = at(land); return { kind, ...s, land, x, y: y1, z, y0, T, v, out, d, from: { ...from } }; };
  // 遠い所から順に試し、頂点は低い天井なら下げる
  const fly = (kind, land, y1, T) => { for (const hop of [L[kind].hop, .2]) { const p = done(kind, land, y1, T); p.hop = hop; if (sweep(p)) return p; } return null; };
  if (!rising()) return { why: 'ceiling' };
  if (s.rise <= L.overRise && s.depth <= L.overDepth && s.end === 'drop') {
    const far = s.edge + s.depth, spots = [];
    for (let k = far + .5; k <= far + L.over.after + .01; k += .15) {   // 越えた所から床が続いている間だけ（途中に切れ目があれば、その手前まで）
      const [x, z] = at(k), y1 = world.top(x, z, y0 - L.drop, y0 + .42); if (y1 === null || !stand(k, y1)) { if (spots.length) break; continue; }
      const [rx, rz] = at(k + .8), ry = world.top(rx, rz, y1 - .5, y1 + .45); if (ry === null || !stand(k + .5, y1)) { if (spots.length) break; continue; }
      spots.push([k, y1]);
    }
    for (let i = spots.length - 1; i >= 0; i -= 2) { const [k, y1] = spots[i]; if (k > out * L.over.max && i > 1) continue; const p = fly('over', k, y1, Math.max(L.over.min, k / out)); if (p) return p; }
  }
  for (const kind of s.rise <= L.diveRise ? ['dive', 'flip'] : ['flip']) {
    if (kind === 'flip' && s.rise < 1.5) break;
    if (s.edge > L.body + L.lead[kind] * v) continue;
    if (s.end === 'drop' && s.depth < 2) return { why: 'short' };   // 向こうがすぐ縁の細い台：着いた後に縁のブレーキがかかり、ふつうに登るより遅い（tools/vault/race.cjs）
    const room = s.depth - (kind === 'dive' ? L.runout : L.flipRunout); if (room < .45) continue;
    const P = L[kind], T0 = P.min + P.rise * s.rise;
    for (let after = Math.min(P.after, room, Math.max(.6, s.depth * .5)); after >= .45; after -= .4) {   // 台の半分まで（残りは前転と走りに要る）
      const k = s.edge + after, [x, z] = at(k), y1 = world.top(x, z, s.top - .4, s.top + .44); if (y1 === null || !stand(k, y1) || !stand(k + .5, y1)) continue;
      const p = fly(kind, k, y1, kind === 'flip' ? T0 + Math.max(0, after - .9) / out : Math.max(T0, k / out)); if (p) return p;
    }
  }
  return { why: s.end === 'wall' ? 'wall' : 'short' };
}
// 縁を越える時の、宙の進み 0..1
export function crossing(plan) { if (plan.kind !== 'flip') return plan.edge / plan.land; const w = wallBeat(plan); return w.off + (1 - w.off) * .2; }
// 前宙：壁に着く（in）・壁を離れる（off）時の、宙の進み。飛ぶ時間が延びても、壁を蹴る速さは同じ。
function wallBeat(plan) { const T0 = LEAP.flip.min + LEAP.flip.rise * plan.rise; return { in: .28 * T0 / plan.T, off: .52 * T0 / plan.T, foot: .2 * T0 / plan.T }; }
// 宙の間の足元の高さ（当たりの体も、見た目の体のいちばん低い所も、この線）：上がる放物線 → 頂点 → 落ちる放物線。縁に入る時・出る時に台の上にいるように、頂点の位置を決める。
export function arc(plan, k) {
  const y = parabola(plan, k); if (plan.kind !== 'over') return y;
  const c = (plan.edge + plan.depth / 2) / plan.land, a = plan.arc, w = Math.abs(k - c) < .26 ? Math.cos((k - c) / .26 * Math.PI / 2) ** 2 : 0;   // 跳び箱：壁の真上では手がつく高さまで近づき、押してもう一度伸びる
  const low = y - Math.max(0, parabola(plan, c) - plan.top - .06) * w * smooth(0, a.inn, k); return k >= a.inn && k <= a.out ? Math.max(plan.top + .04, low) : low;
}
function parabola(plan, k) {
  const { y0, top } = plan, end = plan.y + (plan.show?.lift || 0), over = plan.kind === 'over', flip = plan.kind === 'flip';
  let a = plan.arc; if (!a || a.end !== end || a.hop !== plan.hop) {
    const w = flip ? wallBeat(plan) : null, k0 = flip ? w.foot : 0, s0 = flip ? y0 + .55 : y0, inn = flip ? mix(w.in, w.off, .8) : clamp((plan.edge - .3) / plan.land, .04, .8), out = over ? clamp((plan.edge + plan.depth + .3) / plan.land, inn + .02, .95) : inn;
    let peak = Math.max(top, end) + (plan.hop ?? .4), m = .5;
    for (let i = 0; i < 12; i++, peak += .06) {
      const hi = k0 + (inn - k0) / Math.max(.05, 1 - Math.sqrt(clamp(1 - (top + .06 - s0) / (peak - s0)))), r = Math.sqrt(clamp((peak - top - .06) / Math.max(.05, peak - end))), lo = over ? (out - r) / Math.max(.05, 1 - r) : 0;
      m = clamp(over ? Math.max(out + .03, .46) : inn + (1 - inn) * .34, Math.max(lo, k0 + .06), Math.min(.92, Math.max(hi, k0 + .06))); if (lo <= hi) break;
    }
    a = plan.arc = { end, hop: plan.hop, k0, s0, peak, m, inn, out };
  }
  if (k < a.k0) return mix(y0, a.s0, 1 - (1 - k / a.k0) ** 2);
  if (k <= a.m) return a.peak - (a.peak - a.s0) * (1 - (k - a.k0) / (a.m - a.k0)) ** 2;
  return a.peak - (a.peak - end) * ((Math.min(1, k) - a.m) / (1 - a.m)) ** 2;
}
export const lowLine = arc;
// 当たりの体（カメラはこれに付いていく）の、進んだ距離と高さ。
export function bodyLine(plan, k) {
  if (plan.kind !== 'flip') return { s: k * plan.land, y: arc(plan, k) };
  const w = wallBeat(plan), wall = Math.max(.02, plan.edge - LEAP.body - .02), rest = plan.land - wall;   // 壁まで走る → 蹴って上がる（ほぼ真上）→ 縁を越えて、着く時は出る速さ
  const kick = .1 * rest, p = clamp(plan.out * plan.T * (1 - w.off) / (rest - kick), 1, 2);
  return { s: k < w.in ? wall * k / w.in : k < w.off ? wall + kick * ((k - w.in) / (w.off - w.in)) ** 2 : wall + kick + (rest - kick) * ((k - w.off) / (1 - w.off)) ** p, y: arc(plan, k) };
}
if (typeof window !== 'undefined') (() => {
  if (!window.SKY_VAULT?.on || window.skyFlowVault) return;
  let enabled = true, lastWhy = null, I = window.__skyInternals || null, fly = null, tail = null, lastT = 0, last = null;
  const counts = { over: 0, dive: 0, flip: 0, pressed: 0, why: {}, gap: {}, gapWhy: {}, late: 0, early: 0, turned: 0 }; let gaps = 0, gapWhy = null;   // gaps：跳び移りの決め技（gap-trick.js）の出た回数
  const world = {
    top(x, z, lo, hi) { let y = null; for (const b of I.near(x, z, x, z)) if (b.solid && !b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > lo && b.maxY <= hi && (y === null || b.maxY > y)) y = b.maxY; return y; },
    step(x, z, lo, hi) { let y = null; for (const b of I.near(x, z, x, z)) if (b.solid && !b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > lo && b.maxY <= hi && (y === null || b.maxY < y) && I.oe(x, b.maxY + .02, z, .06, .95)) y = b.maxY; return y; },
    free: (x, y, z, r, h) => I.oe(x, y, z, r, h),
  };
  // 縁で止まって押し付けている人の、広い隙間の技だけ：わきの取っ手は、ふつうに跳んだ弧（止まった所から、宙で速くなる）で本当に手が掛かる時だけ数える
  //   （12/29。床の角の先端で止まると、1 m 以上わきの窓台のせいで、そこだけ技が出なかった。つかむ決まりは本編と同じ findGrab）
  function wouldHang(p, h) {
    const H = window.skyLedgeHang, { c, U } = I, d = p.d, dt = .03; if (!H?.findGrab) return true; let v = 1.3, s = 0;
    for (let t = 0; t < 1.3; t += dt) { v = Math.min(U.sprintSpeed || 6, v + (U.airAccel || 14) * dt); s += v * dt;
      if (H.findGrab([h], { x: c.pos.x + d.x * s, y: p.y0 + (U.jumpVel || 7.2) * t - (U.gravity || 20) * t * t / 2, z: c.pos.z + d.z * s }, { x: d.x * v, z: d.z * v }, d)) return true; }
    return false;
  }
  // 近くの仕掛け（同じボタンで先につかむ物）が、道の上にあるか
  function gimmick(p) {
    const { c } = I, d = p.d;
    if (p.kind !== 'over' && !(p.gap && p.rise <= .05) && window.skyNoGrab?.(p.x, p.y, p.z, p.y0, p.y0)) return 'nograb';   // 寺：人だけつかめない縁（temple-world.js の NO_GRAB・MAX_UP）
    // 跳び移りの決め技は、ふつうのジャンプ（4.3 m 飛ぶ・頂点 1.3 m）が宙でつかむ物まで見る：先へ 2.2 m・横へ 1 m 広く
    const more = p.gap ? 1 : 0, ahead = p.gap ? (p.lag || 0) + Math.max(p.land, 4.4) + 2.2 : p.land + 1.4;
    const hit = (x, y, z, r) => { const s = (x - c.pos.x) * d.x + (z - c.pos.z) * d.z, side = Math.abs((x - c.pos.x) * -d.z + (z - c.pos.z) * d.x); return s > -.6 && s < ahead && side < r + more && y > Math.min(p.y0, p.y) + .3 && y < p.top + (p.gap ? 4.4 : 3); };   // 鉄棒は高い所に掛かっている（跳びの頂点 1.3 m ＋手の届く高さ）
    if (p.gap) {
      const w = wallRun(p); if (w) return w; if (!navNear(p)) return 'nonav';
      // 道の線（先へ ahead m）から横へ r 以内・跳びの高さの幅に掛かるか
      const near = (x, z, r, lo, hi) => { const s = clamp((x - c.pos.x) * d.x + (z - c.pos.z) * d.z, 0, ahead); return Math.hypot(c.pos.x + d.x * s - x, c.pos.z + d.z * s - z) <= r && Math.min(p.y0, p.y) <= hi && p.y0 + 1.35 >= lo; };
      // 窓破りダイブ（window-dive.js）：線がガラスの面を横切るなら、ここの技は出さない。窓へは toWindow の専用の技で入る（12/29。12/24 夜：既定にしたら、窓が割れずに技で通り抜けていた）
      const G = window.SKY_WINDOW_DIVE?.PANE; if (G && Math.abs(d.x) > .1) { const s = (G.x - c.pos.x) / d.x, z = c.pos.z + d.z * s; if (s > 0 && s < ahead && z > G.minZ - .4 && z < G.maxZ + .4 && Math.max(p.y0, p.y) < G.maxY && p.y0 + 1.35 > G.minY) return 'window'; }
      for (const n of I.$a) if (near(n.a[0], n.a[2], 2.4, n.a[1] - 3.4, n.a[1] - .8)) return 'zip';
      const R = window.SKY_ROPE_STATIONS; for (const r of R?.STATIONS || []) if (near(r.px, r.pz, (R.GRAB?.r ?? 3.4) + .2, r.parkY - (R.GRAB?.dyLow ?? 1.2), r.parkY + (R.GRAB?.dyHigh ?? 2))) return 'rope';
    }
    for (const b of window.skySwing?.course?.bars || []) if (hit(b.at[0], b.at[1], b.at[2], 1.4)) return 'bar';
    for (const n of I.$a) if (Math.hypot(c.pos.x - n.a[0], c.pos.z - n.a[2]) <= 2.4 && c.pos.y <= n.a[1] - .8 && c.pos.y >= n.a[1] - 3.4) return 'zip';
    for (const l of I.mo) if (hit(l.x, Math.min(l.y1, Math.max(l.y0, p.y0 + 1)), l.z, .9) && d.x * -l.nx + d.z * -l.nz > .3) return 'ladder';
    for (const h of window.skyLedgeHang?.holds || []) { const a = h.a || h.p0, b = h.b || h.p1; const x = a && b ? (a.x ?? a[0]) / 2 + (b.x ?? b[0]) / 2 : h.x, z = a && b ? (a.z ?? a[2] ?? a[1]) / 2 + (b.z ?? b[2] ?? b[1]) / 2 : h.z; if (Number.isFinite(x) && hit(x, h.y, z, 1.6) && !(p.wide && Math.hypot(c.vel.x, c.vel.z) < .6 && !wouldHang(p, h))) return 'hold'; }
    for (const b of window.skyBlastBarrels?.barrels || []) { const q = b.at || b.pos || b; const x = q.x ?? q[0], y = q.y ?? q[1], z = q.z ?? q[2]; if (Number.isFinite(x) && hit(x, y + .5, z, 1)) return 'barrel'; }
    return null;
  }
  // 跳び移りの決め技：ふつうに跳ぶと壁走りに入る所では出さない（エンジンの壁走りの入口と同じ見方：横 1.47 m 以内の、走ってよい壁）
  function wallRun(p) {
    const { c } = I, d = p.d, mono = (x, y, z) => { for (const b of I.near(x, z, x, z)) if (b.type === 'mono' && b.wr !== false && x > b.minX && x < b.maxX && y > b.minY && y < b.maxY && z > b.minZ && z < b.maxZ) return b; return null; };
    for (let s = 0; s <= p.land; s += .4) {
      const x = p.from.x + d.x * s, z = p.from.z + d.z * s, y = gapBody(p, s / p.land).y;
      for (const a of [1, -1]) for (const o of [LEAP.body + .45, LEAP.body + 1.15, LEAP.body + 1.3]) {
        const b = mono(x - d.z * a * o, y + 1, z + d.x * a * o) || mono(x + (-d.z * a * .7 + d.x * .7) * o, y + 1, z + (d.x * a * .7 + d.z * .7) * o); if (!b || b.maxY - y <= 1.6) continue;
        const n = x <= b.minX ? { x: -1, z: 0 } : x >= b.maxX ? { x: 1, z: 0 } : z <= b.minZ ? { x: 0, z: -1 } : { x: 0, z: 1 };
        if (window.__skyCanWallRunOnFace && !window.__skyCanWallRunOnFace(b, n) || b.wf && !b.wf[n.x + ',' + n.z]) continue;
        if (!(Math.abs(d.x * n.x + d.z * n.z) > .8 || -d.z * a * n.x + d.x * a * n.z > -.3)) return 'wallrun';
      }
    }
    return null;
  }
  // leaving：走るだけの跳びが踏み切る瞬間の控え（hold）では、合図を見ない。宙の 0.3 秒はかわしが必ず断る（parry.js の takes）ので、譲る相手がいない。押した時に late() がもう一度見る
  //   （12/30。前は、合図が出て 0.12 秒より後に踏み切ると控えが無くなり、直後の押しが決め技にもかわしにもならずに消えた。`?cueYield=0` で前）
  let leaving = false; const LEAVE = !/[?&]cueYield=0(&|$)/.test(location.search);
  function reserve(dir) { leaving = LEAVE; try { const q = lookGap(true, dir); pending = q.why ? null : { p: q, t: I.z.t }; } finally { leaving = false; } }
  // 着く所に追手の経路の点があるか（追手の来られない足場へは、技で楽に乗せない）
  function navNear(p) { const N = window.__game?.NAV?.nodes; if (!N) return true; for (const n of N) if (Math.abs(n.y - p.y) < .6 && Math.abs(n.x - p.x) < 1.5 && Math.abs(n.z - p.z) < 1.5) return true; return false; }
  function chaser(p) {
    const { c } = I, P = window.skyParry;
    if (!leaving && P?.on && P.takes && P.shown !== 'gray') return 'cue';
    for (const q of I.Jt) {
      if (q.dead || q.remove) continue; const x = q.pos.x - c.pos.x, z = q.pos.z - c.pos.z, r = Math.hypot(x, z);
      if (Math.abs(q.pos.y - c.pos.y) < 1.2 && r < LEAP.front && (x * p.d.x + z * p.d.z) > r * .7) return 'front';
      if (Math.abs(q.pos.y - p.y) < 1.5 && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < LEAP.landClear) return 'landing';
    }
    return null;
  }
  // 今ここで押したら出る技（出さないときは { why }）
  function look() {
    if (!(I ||= window.__skyInternals)) return { why: 'boot' };
    const c = I.c, slide = c.state === 'slide';
    if (!c.onGround || !(slide || c.state === 'normal' && c.h >= 1.5)) return { why: 'state' };
    if (slide && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, LEAP.body, 1.7)) return { why: 'state' };   // スライディングからも出る（頭上がふさがっている間は出ない）
    if (window.skyBite?.locked || window.skyAutoDodge?.active || window.skySwing?.active || window.skyRopeSwing?.active?.() || window.skyLedgeHang?.active?.()) return { why: 'busy' };
    const v = Math.hypot(c.vel.x, c.vel.z); if (!(v >= LEAP.minSpeed)) return { why: 'slow' };
    const p = planLeap(world, { x: c.pos.x, y: c.pos.y, z: c.pos.z }, { x: c.vel.x / v, z: c.vel.z / v }, v);
    if (p.why) return p;
    const why = gimmick(p) || chaser(p); return why ? { why } : p;
  }
  // 跳び移りの決め技（gap-trick.js、`?gapTrick=0` で前）：今ここで押したら出る技。縁のブレーキ（edge-assist.js。縁の 1.1 m 手前から減速）で落ちる前の速さと向きで決める
  //   ＝直近 keep 秒のいちばん速かった時。縁で止まってから押しても出ない。
  const hist = [], KEEP = .25;
  const standing = () => { const w = window.skyGapAuto?.pressing?.(); return w ? { v: I.U.sprintSpeed || 6, x: w.x, z: w.z } : null; };   // 縁で止まったまま、倒し切っている
  function track(dt) {
    const c = I.c, v = Math.hypot(c.vel.x, c.vel.z), t = I.z.t; while (hist.length && (t - hist[0].t > KEEP || hist[0].t > t)) hist.shift();
    if (c.onGround && c.state === 'normal' && v > .5) hist.push({ t, v, x: c.vel.x / v, z: c.vel.z / v }); else if (!c.onGround || c.state !== 'normal') hist.length = 0;
  }
  // peek：見るだけ（ジャンプボタンの光）。自動ジャンプの押しのときは出さないが、計画は控える（late）。
  let pending = null; const LATE = .2;   // 自動ジャンプが跳んでから LATE 秒以内に自分で押せば、その跳びを決め技に切り替える
  function lookGap(peek = false, dir = null) {   // dir：この向きの隙間を見る（走るだけの跳びは、走る向きから 30° まで寄せて跳ぶ）
    if (!window.SKY_VAULT?.gap) return { why: 'off' };
    if (!(I ||= window.__skyInternals)) return { why: 'boot' };
    const c = I.c; if (!c.onGround || c.state !== 'normal' || c.h < 1.5) return { why: 'state' };
    if (!peek && window.skyFlow?.autoPress) { reserve(); return { why: 'auto' }; }   // 自動ジャンプの押しは、ふつうのジャンプ（本人「自動ジャンプだとただのジャンプ」）
    if (window.skyBite?.locked || window.skyAutoDodge?.active || window.skySwing?.active || window.skyRopeSwing?.active?.() || window.skyLedgeHang?.active?.()) return { why: 'busy' };
    const b = heading(), n = WINDOW && !dir ? toWindow(b) : null; if (n) return n;
    const q = b ? aim({ x: c.pos.x, y: c.pos.y, z: c.pos.z }, dir ? { v: b.v, x: dir.x, z: dir.z } : b, 0, !!dir) : { why: bent ? 'turn' : 'slow' };
    return FAR_ON && !dir && q.why && FAR_WHY.has(q.why) ? bigLeap(b, q) : q;
  }
  // 窓への飛び込み（12/29、gap-trick.js の planWindow、`?windowTrick=0` で前）：北西の踏み切り台から。台の上で窓の方へ倒していれば、どこで押しても、端まで走ってから飛び込む。縁で止まって押し付けていても出る。
  //   道の上は窓だけなので、仕掛けは見ない（ふつうの跳びで突き破らせる gimmick の 'window' を通さない）。追手が目の前・着く所にいる・かわしの合図の間は出さない。
  const WINDOW = !!window.SKY_WINDOW_DIVE && !/[?&]windowTrick=0(&|$)/.test(location.search);
  function toWindow(b) {
    const c = I.c, P = window.SKY_WINDOW_DIVE.PAD; if (Math.abs(c.pos.y - P.y) > .3 || c.pos.x > P.maxX + .4 || c.pos.x < P.minX - 1) return null;
    const w = b ? wish() || b : window.skyGapAuto?.pressing?.(), n = w && Math.hypot(w.x, w.z); if (!w || !(n > .5)) return null;
    // 試作の通り（?street=1、street-line.js）だけ：窓のすぐ南に張り出しの棚があり、そこへ倒している人まで窓へ引き込んでいた（12/30）。普段の町には棚が無い
    const line = window.SKY_STREET_LINE, shelf = line?.built && line.SHELVES?.[0]; if (shelf && w.x > 0) { const z = c.pos.z + w.z / w.x * (shelf.minX - c.pos.x); if (z > shelf.minZ && z < shelf.maxZ) return null; }
    const p = planWindow(world, { x: c.pos.x, y: c.pos.y, z: c.pos.z }, { x: w.x / n, z: w.z / n }, b ? b.v : I.U.sprintSpeed || 6, { body: LEAP.body, boost: LEAP.boost, cap: LEAP.cap, jumpVel: I.U.jumpVel || 7.2 }, window.SKY_WINDOW_DIVE);
    if (p.why) return null; p.lag = p.go; const why = chaser(p); return why ? { why } : p.go > 0 ? { why: 'wait', plan: p } : p;
  }
  function runUp(p, dt) {
    const c = I.c, v = Math.min(Math.max(I.U.sprintSpeed || 6, p.v), Math.hypot(c.vel.x, c.vel.z) + 40 * dt), s = Math.min(v * dt, p.go + .01);
    c.pos.x += p.d.x * s; c.pos.z += p.d.z * s; c.vel.set(p.d.x * v, 0, p.d.z * v); c.onGround = true; c.airT = 0; c.lastGround.copy(c.pos); c.jumpBuf = 0; c.crouchPressed = false; c.hookCD > 0 && (c.hookCD = Math.max(0, c.hookCD - dt));
  }
  // 広い隙間・高台からの飛び込み（12/26 から既定、`?gapFar=0` で前、docs/GAP_FAR_2026-12-26.md）：いつもの決め技が出ない所だけで探す。向きは、走っている向きから 20° まで。縁で止まっている・縁に沿って滑っている（斜めに押し付けた角。'turn'）なら、倒し切っている向きから。
  //   go：縁の手前まであと何 m 走ってから踏み切るか。0 より大きければ { why: 'wait' }＝押しを覚えて、そこへ来たコマで出す（その間は縁のブレーキを掛けない）。
  const FAR_ON = !!window.SKY_VAULT?.far && !!window.skyGapFar, FAR_WHY = new Set(['void', 'skew', 'ledge', 'blocked', 'offline', 'slow', 'turn']); let farNext = null;
  function bigLeap(b, q) {
    const c = I.c, w = b ? wish() || b : window.skyGapAuto?.pressing?.(), n = w && Math.hypot(w.x, w.z); if (!w || !(n > .5)) return q;
    const v = b ? b.v : I.U.sprintSpeed || 6, from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, R = Math.PI / 180, x = w.x / n, z = w.z / n;
    const L = { minSpeed: LEAP.minSpeed, lead: LEAP.lead.dive, body: LEAP.body, boost: LEAP.boost, cap: LEAP.cap, run: I.U.sprintSpeed || 6, jumpVel: I.U.jumpVel || 7.2 }, linked = window.skyGapFar?.linked;
    for (const plan of [d => planFar(world, from, d, v, L, linked), d => planPlunge(world, from, d, v, L, SPAN.drop)]) for (const a of BENDS) {
      const co = Math.cos(a * R), si = Math.sin(a * R), d = { x: x * co - z * si, z: z * co + x * si }, p = plan(d); if (p.why) { if (p.why === 'far' || p.why === 'catch') break; continue; }
      p.lag = p.go; const why = gimmick(p) || chaser(p); if (why) return { why }; if (a) p.turn = a;
      return p.go > 0 ? { why: 'wait', plan: p } : p;
    }
    return q;
  }
  // 決め技の向きと速さ：直近 keep 秒のいちばん速かった時。ただし、今倒している向き（キー・スティック）から 35° より外れた時は使わない（12/25、設計書 23 章）
  //   ＝曲がりながら押したとき、曲がる前の向きへ飛ばさない。曲がった後の向きでまだ速さが足りなければ出さない（ふつうのジャンプ。宙で曲がれる）。
  let bent = false;   // 直前の heading() で、向きが合わずに捨てた「速かった時」があったか
  function heading() {
    const c = I.c, now = Math.hypot(c.vel.x, c.vel.z), w = wish(), toward = q => !w || q.x * w.x + q.z * w.z >= OFF, cur = now > .5 ? { v: now, x: c.vel.x / now, z: c.vel.z / now } : null; let best = cur && toward(cur) ? cur : null; bent = !!cur && !best;
    for (const h of hist) if (!best || h.v > best.v + .05) { if (toward(h)) best = h; else bent = true; }
    return best && best.v >= LEAP.minSpeed && now >= 1 ? best : null;
  }
  // from から b の向きで出る技。まっすぐ先に着く床が無いときは、いちばん小さい曲げ（10° → 20°）で着く床を探す（12/24 夜 2、設計書 21 章。実プレイの押し 168 回で、出る押しは 34 → 50 回）。
  //   曲げても、まっすぐの先に仕掛け（鉄棒・綱・壁走り・窓…）があれば出さない＝狙った物を横取りしない。lag：from が今の体より何 m 先か（early）
  //   倒している向きが走っている向きと違うとき（曲がっている途中）は、倒している方へ 20° まで寄せた向きを「まっすぐ」として先に見る（12/25、設計書 23 章）。fixed：b の向きのまま（走るだけの跳び）
  const BENDS = [0, 10, -10, 20, -20], BEND = 20, TURN_WHY = new Set(['void', 'skew', 'ledge', 'blocked', 'offline']);
  const SPAN = window.skyGapDrop ? Object.freeze({ ...GAP_LOOK, drop: window.skyGapDrop }) : GAP_LOOK;   // 12/25：寺は、降りる段差の上限が違う（temple-world.js の skyGapDrop）
  function aim(from, b, lag = 0, fixed = false) {
    const L = { minSpeed: LEAP.minSpeed, lead: LEAP.lead.dive, body: LEAP.body, boost: LEAP.boost, cap: LEAP.cap, run: I.U.sprintSpeed || 6, jumpVel: I.U.jumpVel || 7.2 }, R = Math.PI / 180;
    const turn = a => { const co = Math.cos(a * R), si = Math.sin(a * R); return { x: b.x * co - b.z * si, z: b.z * co + b.x * si }; };
    const w = fixed ? null : wish(), off = w ? Math.atan2(b.x * w.z - b.z * w.x, b.x * w.x + b.z * w.z) / R : 0;   // off：走っている向きから、倒している向きまで（度）
    const first = !TURN || Math.abs(off) < 3 ? 0 : clamp(off, -BEND, BEND), d = first ? turn(first) : { x: b.x, z: b.z };
    const p = planGap(world, from, d, b.v, L, SPAN); if (!p.why) { p.lag = lag; if (first) p.turn = first; const why = gimmick(p) || chaser(p); return why ? { why } : p; }
    if (!TURN || !TURN_WHY.has(p.why)) return p;
    for (const a of first ? BENDS.filter(a => Math.abs(a - off) <= 35 && Math.abs(a - first) > 2).sort((m, n) => Math.abs(m - off) - Math.abs(n - off)) : BENDS.slice(1)) {
      const q = planGap(world, from, turn(a), b.v, L, SPAN); if (q.why) continue; q.lag = lag;
      const why = gimmick({ ...q, d }) || gimmick(q) || chaser(q); if (why) return { why }; q.turn = a || 1; return q;
    }
    return p;
  }
  // 少し早い押し（12/24 夜 2、設計書 21 章）：縁まで EARLY 秒以内で、もう少し先まで走れば技が出るなら、押しを覚えておき、出る所へ来たコマで出す。それまでは走り続ける（待つのは最長 HOLD 秒）。
  const Q = new URLSearchParams(location.search), TURN = Q.get('gapTurn') !== '0', EARLY = Q.get('gapEarly') === '0' ? 0 : .62, HOLD = .3; let held = null, noHold = 0;
  // 今倒している向き（長さ 1。放していれば null）：スマホは親指の向き、キーは体の向きから。`?gapWish=0` で前（向きを見ない）
  const WISH = Q.get('gapWish') !== '0', OFF = Math.cos(35 * Math.PI / 180), wish = () => WISH && (window.skyFollowCamera?.wish || window.skyAutoDodge?.wishNow) || null;
  function early() {
    if (!EARLY || !window.SKY_VAULT?.gap) return null; const c = I.c, b = heading(); if (!b || !c.onGround || c.state !== 'normal' || c.h < 1.5) return null;
    let edge = null; const y0 = c.pos.y, reach = EARLY * b.v;
    for (let s = .1; s <= reach; s += .1) { const x = c.pos.x + b.x * s, z = c.pos.z + b.z * s; if (world.top(x, z, y0 - .35, y0 + .3) === null) { edge = s; break; } if (!world.free(x, y0 + .46, z, .2, 1.2)) return null; }
    if (edge === null) return null;
    for (const rest of [LEAP.lead.dive * b.v - .15, 1.3, .6]) {
      const s = edge - rest; if (!(s > .05) || s > HOLD * b.v) continue;
      const x = c.pos.x + b.x * s, z = c.pos.z + b.z * s, y = world.top(x, z, y0 - .35, y0 + .3); if (y === null) continue;
      const p = aim({ x, y, z }, b, s); if (!p.why) return p;
    }
    return null;
  }
  // 少し遅い押し（12/24、本人「タイミング合わせるの難しい」。記録では 22 回の押しのうち 7 回、自動ジャンプが縁の 0.25 m 手前で先に跳んでいた）：
  //   自動ジャンプが跳んだ直後に自分で押したら、今の跳びの線のまま決め技に切り替える（着く所・着くまでの時間は同じ。着いた後の速さと噛まれない時間が付く）。flow-feel.js が呼ぶ。
  //   走るだけの跳び（gap-auto.js）は踏み切る瞬間に hold で計画を控える。弧が低くて宙が短いので、控えた着地点が遠すぎれば、届く所（向こうの縁から 0.4 m より先）まで手前にする。
  const hold = dir => reserve(dir);
  function late() {
    if (!pending || fly || window.skyLineMoves?.takes /* 12/29 つながる道：柱の手前の宙の押しは、柱回り */ || window.skySouthLine?.active || window.skyAscent?.active /* 寺の道の技の間は割り込まない（縁を離れた直後の先押しを横取りしていた） */ || !(I ||= window.__skyInternals)) return false;
    const c = I.c, t = I.z.t, P = pending.p; if (t < pending.t || t - pending.t > LATE || c.onGround || c.state !== 'normal') return false;
    pending = null;
    const g = GAP.gravity, vy = c.vel.y, T = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (c.pos.y - P.y)))) / g; if (!(T > .15)) return false;   // 今の放物線が、着く床の高さへ届くまでの秒数
    const dx = P.x - c.pos.x, dz = P.z - c.pos.z, full = Math.hypot(dx, dz), d = { x: dx / full, z: dz / full }, near = full - (P.land - P.far) + .4; let dist = full, y1 = P.y;
    if (full / T > LEAP.cap + .01) {
      if (!window.SKY_VAULT.auto) return false;   // 手前に着く形に縮めるのは、走るだけの跳び（低い弧）のときだけ
      dist = LEAP.cap * T - .01; if (GAP[P.kind].stop || dist < near) return false;
      const x = c.pos.x + d.x * dist, z = c.pos.z + d.z * dist, ty = world.top(x, z, P.y - .3, P.y + .3); if (ty === null || !world.free(x, ty + .02, z, LEAP.body, 1.75)) return false; y1 = ty;
    }
    const sp = dist / T; if (dist < .6 || sp < 2.5) return false;
    if (d.x * P.d.x + d.z * P.d.z < .92) return false;
    { const w = wish(); if (w && P.d.x * w.x + P.d.z * w.z < OFF) return false; }   // 跳んでから別の向きへ倒した：その向きへは決め技にしない
    const kind = P.kind === 'tuck' || P.kind === 'stride' ? (T >= GAP.tuck.minT && P.depthL - (dist - near + .4) >= GAP_LOOK.tuckRoom ? 'tuck' : 'stride') : P.kind;
    const p = gapPlan({ kind, from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, d, land: dist, y1, out: sp, v: P.v, edge: 0, far: Math.max(0, near - .4) });
    for (let i = 1, n = Math.ceil(p.T * 36); i < n; i++) { const b = gapBody(p, i / n); if (!world.free(c.pos.x + d.x * b.s, b.y + .04, c.pos.z + d.z * b.s, .26, 1.5)) return false; }
    if (!GAP[kind].stop) p.out = P.out;   // 着いた後の速さは、ふつうに出した決め技と同じ（入った速さ＋1.5 m/s・7.5 m/s まで）
    Object.assign(p, { gapW: P.gapW, depthL: P.depthL, width: P.width, drop: P.drop, late: true });
    if (chaser(p)) return false;
    counts.gap[kind] = (counts.gap[kind] || 0) + 1; counts.late = (counts.late || 0) + 1; held = null; begin(p); return true;
  }
  // ジャンプボタンの光（スマホ）：今押せば跳び移りの決め技が出る間だけ。0.07 秒おきに見る。先に 0.4 m おきの床の有無だけ見て、縁が近くに無ければ計画は立てない（毎コマの仕事を増やさない）。
  let hintT = 0, ready = false, button, kindNow = null;
  let at = null;   // 踏み切る縁の点と向き（縁の光が読む。gap-show.js）
  function hint(dt) {
    hintT -= dt; if (hintT > 0) return; hintT = .07;
    const c = I.c; let on = false;
    if (fly) on = false;
    else if (pending && !c.onGround) { on = I.z.t - pending.t <= LATE && c.state === 'normal'; if (on) kindNow = pending.p.kind; }
    else if (c.onGround && c.state === 'normal' && I.modeRef() === 'play' && !I.z.over) {
      const best = heading() || (FAR_ON && standing());
      if (held) on = true;
      else if (best) {
        let gap = false; for (let k = .2, far = Math.max(EARLY, LEAP.lead.dive) * best.v + .3; k <= far && !gap; k += .38) gap = world.top(c.pos.x + best.x * k, c.pos.z + best.z * k, c.pos.y - .35, c.pos.y + .3) === null;
        if (gap) { let q = lookGap(true); farNext = null; if (q.why === 'wait') q = q.plan; else if (q.why) q = early(); if (q) { if (q.wide) farNext = q; on = true; kindNow = q.kind; const f = q.from; at = { x: f.x + q.d.x * q.edge, y: q.y0, z: f.z + q.d.z * q.edge, d: q.d }; } }
      }
    }
    if (!on) farNext = null; if (on !== ready) { ready = on; button ??= document.getElementById('tJump'); button?.classList.toggle('gap-ready', on); }
  }
  // 決め技の勢い（12/25、本人「2 番見直し進めて」＝自動の跳びより 0.1 秒速いだけで、押す得が体感できない）：着いた後、上限の速さ（LEAP.cap＝7.5 m/s）が RUSH 秒続く。前は着いた瞬間から戻り始めていた。
  //   速さの上限は同じ・続けても重ならない（秒数が最初に戻るだけ）。止まる・噛まれると終わる。乗り越えの技には付けない（よじ登りより 0.27〜0.35 秒速く、差はもう付いている）。`?gapRush=0` で前・`?gapRush=秒` で試す。
  const RUSH = Q.has('gapRush') ? Math.max(0, +Q.get('gapRush') || 0) : 1.2; let rush = 0, stall = 0;
  function rushStep(dt) {
    if (!(rush > 0)) return; const c = I.c; rush -= dt;
    stall = c.onGround && c.state === 'normal' && Math.hypot(c.vel.x, c.vel.z) < 2 ? stall + dt : 0;
    if (stall > .12 || window.skyBite?.locked || I.z.over || I.modeRef() !== 'play') rush = 0;
  }
  // 走りの速さを決める口（dash-boost.js の speed）が毎歩聞く。DASH の輪（上乗せ 30%）とは重ねず、速い方
  const pace = base => rush > 0 && I && base >= I.U.sprintSpeed * .9 ? LEAP.cap : base;
  let guardUntil = 0;   // 着いた後の噛まれない時間の終わり（体を点滅させない。bite-shove.js）
  function begin(p) {
    const c = I.c, G = window.__game; if (!p.gap) p.show ||= showing(p);
    if (p.gap) gaps++; else counts[p.kind]++;
    fly = { p, t: 0, mirror: (p.gap ? gaps : counts.over + counts.dive + counts.flip) & 1 ? 1 : -1, landed: false }; tail = null;
    window.skyHookLanding?.cancel?.(); window.skyLandingRoll?.cancel?.();
    try { window.skyTelemetryProbe?.jumpAccepted(I.z.t, (p.gap ? 'gap_' : 'leap_') + p.kind); } catch {}
    c.jumpBuf = 0; c.coyote = 0; c.edgeJump = false; c.edgeOff = null; c.wallKey = null; c.slideBuf = 0; c.airT = 0;
    if (c.state === 'slide') c.slideCD = .35; c.h = 1.75;
    c.state = 'ledge'; c.ledge = { sx: p.from.x, sy: p.y0, sz: p.from.z, tx: p.x, ty: p.y, tz: p.z, t: 0, dur: p.T, kind: p.kind === 'over' ? 'vault' : 'mantle', low: false, dx: p.d.x, dz: p.d.z, speed: p.out, leap: p.gap ? 'gap' : p.kind };
    if (p.gap) { if (G?.stats) { G.stats.gapTricks = (G.stats.gapTricks || 0) + 1; if (!p.late) G.stats.jumps = (G.stats.jumps || 0) + 1; } }   // 決め技もジャンプ 1 回（入門の「ジャンプで渡ろう」・本番の最初の案内が見ている数）。late は、もう跳んだ分が数えてある
    else if (G?.stats) { G.stats[p.kind === 'over' ? 'vaults' : 'mantles']++; G.stats.leaps = (G.stats.leaps || 0) + 1; }
    I.Tt?.jump?.(); I.Mn?.(.3, 2100, .8, p.T * .7, 'bandpass');   // 踏み切り＋風を切る音（合成）
    last = { t: I.z.t, gap: !!p.gap, kind: p.kind, rise: +p.rise.toFixed(2), depth: +p.depth.toFixed(2), edge: +p.edge.toFixed(2), T: +p.T.toFixed(3), v: +p.v.toFixed(2), from: p.from, to: { x: p.x, y: p.y, z: p.z } };
  }
  function land() {
    const c = I.c, p = fly.p; c.pos.set(p.x, p.y + 1e-3, p.z); c.vel.set(p.d.x * p.out, 0, p.d.z * p.out); c.state = 'normal'; c.ledge = null; c.onGround = true; c.airT = 0; c.lastGround.copy(c.pos);
    tail = { p, t: 0, mirror: fly.mirror, yaw: Math.atan2(p.d.x, p.d.z), down: false }; fly = null;
    if (p.gap) {   // 着いた瞬間に待ち構えた追手に噛まれると、決めた意味が無い：技の動きが終わるまで噛まれない（今の値より長いときだけ）
      const now = I.ceRef(), until = now + (GAP_LOOK.tail[p.kind] || 0); if (until > c.invuln) { c.invuln = until; guardUntil = until; }
      rush = RUSH + (GAP[p.kind].stop ? GAP_LOOK.hold : 0); stall = -.3;
      if (GAP[p.kind].stop) tail.hold = GAP_LOOK.hold;   // ③：着いた所で止まる
    }
    window.skyPressKeep?.climbed();   // 技の間に覚えた押し（press-keep.js、12/29）
  }
  // エンジンの人の動きの先頭から毎歩。true を返した歩は、エンジンの動きをしない。
  function step(dt) {
    if (!(I ||= window.__skyInternals)) return false;
    const c = I.c, t = I.z.t; if (t < lastT - .5) { fly = null; tail = null; rush = 0; Object.assign(counts, { over: 0, dive: 0, flip: 0, pressed: 0, why: {}, gap: {}, gapWhy: {}, late: 0, early: 0, turned: 0 }); hist.length = 0; pending = null; held = null; noHold = 0; } lastT = t;   // ランのやり直しで 0 から
    track(dt); rushStep(dt); if (window.SKY_VAULT?.gap) hint(dt);
    if (tail?.hold > 0) {   // ③ プレシジョン：細い足場の上で hold 秒止まる（倒したままでも滑り出さない）。押しは持ち越して、止まり終わってから受ける
      tail.t += dt; tail.hold -= dt; c.vel.set(0, 0, 0); c.onGround = true; c.airT = 0; c.crouchPressed = false;
      if (!tail.down) { tail.down = true; I.Tt?.land?.(.14); I.Mn?.(.08, 620, .6, .35); }
      if (I.z.over || I.modeRef() !== 'play' || c.state !== 'normal' || window.skyBite?.locked) { tail = null; return false; }
      return true;
    }
    if (tail) {
      tail.t += dt; const S = tail.p.gap ? { float: 0, total: GAP[tail.p.kind].tail } : tail.p.show, v = Math.hypot(c.vel.x, c.vel.z);
      if (!tail.down && tail.t >= S.float) { tail.down = true; if (tail.p.kind === 'dive') I.Mn?.(.17, 850, .6, .42); else { I.Tt?.land?.(.14); I.Mn?.(.08, 620, .6, .35); } }   // 着く音は、見た目が着く時に
      if (v > 1) { const to = Math.atan2(c.vel.x, c.vel.z), turn = Math.atan2(Math.sin(to - tail.yaw), Math.cos(to - tail.yaw)); tail.yaw += turn * (1 - Math.exp(-dt * 9)); }   // 余韻の間に曲がったら、体も進む方へ
      // 次の動き（跳ぶ・滑る・かわす・つかまれる・止まる・縁から出る）が始まったら、そこで終わる。残りの回りは human-view.js がなめらかに戻す
      if (tail.t >= S.total || !c.onGround || c.state !== 'normal' || c.jumpBuf > 0 || window.skyAutoDodge?.active || window.skyBite?.locked || v < 2.5 && tail.down && !(tail.p.gap && GAP[tail.p.kind].stop)) tail = null;
    }
    if (fly) {
      if (I.z.over || I.modeRef() !== 'play' || c.state !== 'ledge') { fly = null; return false; }
      const p = fly.p, was = fly.hand; fly.t += dt; c.jumpBuf = Math.max(0, c.jumpBuf - dt); c.slideBuf = c.crouchPressed ? .35 : Math.max(0, c.slideBuf - dt); c.crouchPressed = false; c.hookCD > 0 && (c.hookCD = Math.max(0, c.hookCD - dt));
      const k = Math.min(1, fly.t / p.T), b = p.gap ? gapBody(p, k) : bodyLine(p, k); c.ledge.t = k; c.vel.set(0, 0, 0); c.onGround = false;
      c.pos.set(p.from.x + p.d.x * b.s, b.y, p.from.z + p.d.z * b.s);
      if (!p.gap) { fly.hand = k > (p.kind === 'dive' ? 2 : crossing(p)); if (fly.hand && !was) I.Tt?.vault?.();
      if (p.kind === 'flip' && !fly.foot && k > wallBeat(p).foot) { fly.foot = true; I.Tt?.step?.(1); } }
      if (p.window) window.skyWindowDive?.step?.(dt);   // 技の間はエンジンの続き（窓の処理）まで届かないので、ここから呼ぶ（呼ばないとガラスが割れずに通り抜ける）
      if (k >= 1) land();
      return true;
    }
    if (held) {   // 早めに押した分：出る所へ来たら出す。出せないまま時間が来た・縁を離れた・止まったら、ふつうのジャンプに返す
      if (!enabled || I.z.over || I.modeRef() !== 'play' || c.state !== 'normal') held = null;
      else {
        const q = c.onGround ? lookGap(true) : { why: 'air' };
        if (!q.why) { held = null; counts.gap[q.kind] = (counts.gap[q.kind] || 0) + 1; counts.early++; if (q.turn) counts.turned++; begin(q); return step(dt); }
        if (!c.onGround && late()) return step(dt);   // 走るだけの跳び・自動ジャンプが先に跳んでいたら、その跳びを決め技にする
        if (q.why === 'wait' && q.plan.window && t - held.t < .7) { runUp(q.plan, dt); window.skyWindowDive?.step?.(dt); return true; }   // 窓：台は幅 1.8 m。斜めに走っていると端へ着く前に横から落ちるので、踏み切る所まで窓の方へ走らせる（別の方へ倒せばやめる）
        if (q.why === 'wait' && t - held.t < .5) c.jumpBuf = 0;   // 広い隙間・高台：縁の手前まで走ってから出す
        else if (window.skyFlow?.autoPress) { held = null; noHold = t + .25; }   // 自動ジャンプが先に跳ぶ
        else if (!c.onGround || q.why === 'cue' || q.why === 'front' || q.why === 'turn' || t - held.t >= HOLD + .02 || Math.hypot(c.vel.x, c.vel.z) < 3) { held = null; noHold = t + .25; c.jumpBuf = I.U.jumpBuffer || .15; }
        else c.jumpBuf = 0;
      }
    }
    if (!enabled || !(c.jumpBuf > 0) || !c.onGround || c.state !== 'normal' && c.state !== 'slide') return false;
    if (window.skyTownLine?.canDive?.() || window.skyLineMoves?.next() || window.skyAscent?.next() || window.skyWallKicks?.next()) return false;   // 12/27 つながる道：滑り台の口で輪が出ている間は、飛び込みが先（town-line.js）
    let p = look(); counts.pressed++; lastWhy = p.why || null;
    if (p.why && window.SKY_VAULT?.gap && c.state === 'normal') { const q = lookGap(); gapWhy = q.why || null; if (!q.why) p = q; else if (q.why !== 'auto' && t >= noHold && (q.why === 'wait' || early())) { held = { t, far: q.why === 'wait' }; c.jumpBuf = 0; return false; } else if (q.why !== 'far' && q.why !== 'slow' && q.why !== 'state') counts.gapWhy[q.why] = (counts.gapWhy[q.why] || 0) + 1; }
    if (p.why) { counts.why[p.why] = (counts.why[p.why] || 0) + 1; return false; }
    if (p.gap) { counts.gap[p.kind] = (counts.gap[p.kind] || 0) + 1; if (p.turn) counts.turned++; }
    begin(p); return step(dt);
  }
  // human-view.js が毎コマ読む：回り・姿勢の並び・いちばん低い所の高さ・体の向き。
  function pose() {
    const f = fly || tail; if (!f) return null;
    if (f.p.gap) {   // 跳び移りの決め技：宙では腰が放物線を通る（hip）・体のいちばん低い所は床より下げない（floor）。着いた後は床に置く（low）
      const p = f.p, D = GAP[p.kind], k = fly ? Math.min(1, f.t / p.T) : 1, phase = gapPhase(p, fly ? f.t - p.T : f.t);
      return { leap: true, just: D.clip, kind: D.clip, phase, pitch: flow(GAP_PITCH[p.kind], phase), twist: 0, roll: 0, clip: smooth(0, .3, phase), hold: fly ? 1 : 1 - smooth(D.tail - Math.min(.16, D.tail * .7), D.tail, f.t), moveClip: 'dodgeMove_' + D.clip, movePhase: phase, style: null,
        mirror: f.mirror, yaw: fly ? Math.atan2(p.d.x, p.d.z) : f.yaw, low: I.c.pos.y, hip: fly ? gapHip(p, k) : null, floor: fly ? gapFloor(p, k) : null, air: !!fly, up: !!fly };
    }
    const p = f.p, S = p.show, k = fly ? Math.min(1, f.t / p.T) : 1, phase = flow(S.time, fly ? f.t - p.T : f.t), up = fly ? 0 : S.lift * (1 - clamp(f.t / S.float) ** 2);
    const name = { over: 'leapOver', dive: 'leapDive', flip: 'leapFlip' }[p.kind];
    return { leap: true, just: name, kind: name, phase, pitch: flow(PITCH[p.kind], phase), twist: 0, roll: 0, clip: smooth(0, .3, phase), hold: fly ? 1 : 1 - smooth(S.total - Math.min(.2, S.settle * .7), S.total, f.t), moveClip: 'dodgeMove_' + name, movePhase: phase, style: null,
      mirror: f.mirror, yaw: fly ? Math.atan2(p.d.x, p.d.z) : f.yaw, low: fly ? arc(p, k) : I.c.pos.y + up, air: !!fly, up: fly || up > .02 };
  }
  // カメラの余韻（human-view.js が毎コマ読む）：技の間は人に置いていかれず（on：疾走感の遅れを止める）、少し寄って横へずれ、体の回りが見えるようにする。見た目が着いた時に少し沈み、ゆっくり元へ。向きは変えない。
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1, cam = { distance: 0, y: 0, side: 0, on: false, dv: 0, yv: 0, sv: 0 };
  function camera(dt) {
    if (!(dt > 0)) return cam; const f = fly || tail, h = Math.min(dt, .066) / 4;
    const spring = (k, v, to, w) => { for (let i = 0; i < 4; i++) { cam[v] += ((to - cam[k]) * w * w - 2 * w * cam[v]) * h; cam[k] += cam[v] * h; } };
    if (tail?.down && !tail.dip) { tail.dip = true; cam.yv -= 1.5 * calm; }
    cam.on = !!f; spring('distance', 'dv', (f ? -1.1 : 0) * calm, f ? 8 : 3.2); spring('side', 'sv', (f ? .8 : 0) * calm, f ? 8 : 3.2); spring('y', 'yv', 0, 9);
    return cam;
  }
  window.skyFlowVault = { get readyAt() { return ready ? at : null; },   // 今押せば跳び移りの決め技が出る（ジャンプボタンと縁の光）
    LEAP, GAP, gapPlan, launch: p => { if (window.SKY_VAULT?.gap && !fly) { if (p.gap) counts.gap[p.kind] = (counts.gap[p.kind] || 0) + 1; begin(p); } return !!fly; },   // launch：決めた線で跳び移りの決め技を出す（撮影・検査。STEP 2 で押しからも出す）
    step, pose, camera, look, lookGap, early, pace, RUSH, get rush() { return Math.max(0, rush); }, set rush(v) { rush = v; stall = -.3; }, get held() { return !!held; }, get braceless() { return !!held?.far; }, get farNext() { return farNext; }, GAP_FAR, late, hold, wallRun: p => (I ||= window.__skyInternals) ? wallRun(p) : null, get ready() { return ready; }, get readyKind() { return ready ? kindNow : null; } /* 今押すと出る決め技の種類（move-guide.js） */, planGap, GAP_LOOK: SPAN, plan: planLeap, world, counts, get gapWhy() { return gapWhy; }, get guarding() { return !!I && I.ceRef() < guardUntil && I.c.invuln <= guardUntil + 1e-6; }, get active() { return !!fly; }, get up() { return !!fly || !!tail && !tail.p.gap && tail.t < tail.p.show.float; },   // up：見た目の体が浮いている（足音・土ぼこり・着地の輪を待たせる）
    get last() { return last; }, get lastWhy() { return lastWhy; },
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!v) { fly = null; tail = null; } },   // 検査用（同じページで技あり・なしを比べる）
    cut(go) { if (fly || tail?.hold > 0) return false; if (go) tail = null; return true; },   // 12/25 着いた後の余韻を切る（strike.js。宙・ピタッと止まっている間は切らない）
    reset() { fly = null; tail = null; held = null; } };
  document.body.dataset.skyFlowVault = 'on';
  for (const a of document.querySelectorAll('a[href*="canyon.html?"]')) for (const key of ['vault', 'gapTrick', 'gapFar']) { const v = new URLSearchParams(location.search).get(key); if (v !== null) a.href += '&' + key + '=' + encodeURIComponent(v); }   // 練習場へもスイッチを持っていく
  // プレイ記録へ：diagnostics.perf.leap（出た回数と、押したのに出なかった理由。camp-rush.js と同じ道）
  let tries = 0; const attach = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.leapAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf); perf.leapAttached = true;
      perf.snapshot = () => { const v = original(); return v && typeof v === 'object' && counts.pressed ? { ...v, leap: { over: counts.over, dive: counts.dive, flip: counts.flip, pressed: counts.pressed, why: { ...counts.why }, ...(window.SKY_VAULT?.gap ? { gap: { ...counts.gap }, gapWhy: { ...counts.gapWhy }, late: counts.late, early: counts.early, turned: counts.turned } : {}) } } : v; };
    }
    if (perf?.leapAttached || ++tries > 120) clearInterval(attach);
  }, 500);
})();
