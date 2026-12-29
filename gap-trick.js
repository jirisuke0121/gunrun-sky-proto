// 跳び移りの決め技（2026-12-24、docs/GAP_TRICK_2026-12-24.md）。本人「自動ジャンプだとただのジャンプだけど、決め技だとその間無敵＋ちょっと早いとかがいい」。
// 縁の手前で押すと、隙間の形に合わせて出る 4 つの技。ここは決まり（動き・時間割・飛ぶ線）だけで、人を動かすのは flow-vault.js（乗り越えの技と同じ口）、体の形は human-dodge.js、描くのは human-view.js。
// スイッチは vault-switch.js の gap（12/24 夜から既定。`?gapTrick=0` で前）。押すと出る所は flow-vault.js の lookGap。
//   tuck … ① 低い前宙：抱え込んで 1 回転して、足から着いてそのまま走る（12/24 本人「C がいい」。前の①＝大股 stride は、宙の時間が minT より短くて回り切れない隙間にだけ残す）／dive … ② 飛び込み前転：頭から飛んで転がる／precision … ③ プレシジョン：両足でピタッと着く（細い足場）／flip … ④ 前宙で降りる（段差）
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2, HIP = .92;   // HIP：立っているときの腰の高さ（human-view.js の回りの軸と同じ）
export const GAP = Object.freeze({
  gravity: 20, hip: HIP,
  // pL：着地したときの、技ぜんたいの進み。tail：着いた後の秒数。hipEnd：着地の瞬間の、床から腰までの高さ。
  stride: Object.freeze({ clip: 'gapStride', pL: .80, tail: .12, hipEnd: .86 }),
  dive: Object.freeze({ clip: 'gapDive', pL: .52, tail: .50, hipEnd: .62 }),
  window: Object.freeze({ clip: 'gapDive', pL: .52, tail: .50, hipEnd: .62 }),   // 窓への飛び込み（planWindow）：② と同じ姿勢の並び
  precision: Object.freeze({ clip: 'gapPrecision', pL: .66, tail: .30, hipEnd: .74, stop: true }),   // stop：着いたらその場で止まる（細い足場で滑らない）
  flip: Object.freeze({ clip: 'gapFlip', pL: .72, tail: .32, hipEnd: .82 }),
  // 12/26 高く飛ぶ飛び込み（planFar・planPlunge）：両腕を大きく開いて体を伸ばす → 頭から → 前転。swanFlip は宙が長いときだけ、途中で 1 回転を足す。
  swan: Object.freeze({ clip: 'gapSwan', pL: .60, tail: .50, hipEnd: .62 }),
  swanFlip: Object.freeze({ clip: 'gapSwanFlip', pL: .68, tail: .50, hipEnd: .62 }),
  tuck: Object.freeze({ clip: 'gapTuck', pL: .74, tail: .26, hipEnd: .80, minT: .5 }),   // minT：宙の時間（秒）がこれ以上の隙間で出す（0.5 秒＝7.5 m/s で 3.75 m。幅 約 1.7 m より狭い隙間は大股）
});
// ①の出し分け：宙の時間 T（秒）で、低い前宙か大股か。
export const gapFirst = T => T >= GAP.tuck.minT ? 'tuck' : 'stride';
// 体の前への回り（rad、腰が軸）。進みは技ぜんたい。
export const GAP_PITCH = Object.freeze({
  stride: [[0, 0], [.25, .12], [.6, .08], [1, .04]],
  dive: [[0, .1], [.15, 1.2], [.30, 1.5], [.46, 1.85], [.56, 2.5], [.84, TAU + .06], [1, TAU + .2]],
  window: [[0, .1], [.15, 1.2], [.30, 1.5], [.46, 1.85], [.56, 2.5], [.84, TAU + .06], [1, TAU + .2]],
  swan: [[0, .05], [.10, .85], [.20, 1.3], [.42, 1.48], [.54, 1.75], [.60, 1.9], [.66, 2.6], [.88, TAU + .06], [1, TAU + .2]],
  swanFlip: [[0, .05], [.08, .85], [.16, 1.3], [.34, 1.46], [.40, 2.1], [.55, TAU + 1.0], [.62, TAU + 1.6], [.68, TAU + 1.9], [.74, TAU + 2.6], [.91, TAU * 2 + .06], [1, TAU * 2 + .2]],
  precision: [[0, 0], [.26, -.16], [.56, .04], [.7, .1], [1, .06]],
  flip: [[0, .05], [.12, .7], [.34, 3.3], [.54, 5.7], [.66, TAU - .04], [.78, TAU + .1], [1, TAU + .2]],
  tuck: [[0, .05], [.10, .6], [.34, 3.2], [.56, 5.6], [.68, TAU - .06], [.80, TAU + .08], [1, TAU + .16]],
});
// 踏み切り from {x,y,z}・向き d {x,z}（長さ 1）・着く所までの距離 land・着く床 y1・宙の速さ out から、飛ぶ計画を作る。edge・far：手前の縁・向こうの縁までの距離（床に触れない高さを決める）。
export function gapPlan({ kind, from, d, land, y1, out, v = out, edge = 0, far = land, up = null }) {
  const T = land / out, g = GAP.gravity, vy = (y1 - from.y) / T + g * T / 2;
  return { gap: true, kind, from: { ...from }, d, land, x: from.x + d.x * land, y: y1, z: from.z + d.z * land, y0: from.y, top: Math.max(from.y, y1), rise: y1 - from.y, depth: far - edge, edge, far, T, vy: up ?? vy, v, out: GAP[kind].stop ? 0 : out, air: out };
}
// 当たりの体（足元）の、進んだ距離と高さ：本物の放物線。
export function gapBody(p, k) { const t = clamp(k) * p.T; return { s: p.land * clamp(k), y: k >= 1 ? p.y : p.y0 + p.vy * t - GAP.gravity * t * t / 2 }; }
// 宙の間の腰の高さ。腰は放物線の上を通る（手足をたたんでも体が上下に揺れない）。
export function gapHip(p, k) { return gapBody(p, k).y + mix(HIP, GAP[p.kind].hipEnd, clamp(k) ** 2); }
// 体のいちばん低い所が、これより下へ入ってはいけない高さ（隙間の上では無し）。
export function gapFloor(p, k) { const s = p.land * clamp(k); return s <= p.edge ? p.y0 : s >= p.far ? p.y : -Infinity; }
// 技ぜんたいの進み。t：着地からの秒数（宙では負）。
export function gapPhase(p, t) { const G = GAP[p.kind]; return t < 0 ? G.pL * clamp(1 + t / p.T) : clamp(mix(G.pL, 1, t / G.tail)); }

// ---- 出る条件と出し分け（STEP 2〜4、設計書 3・4・6 章）----
// minGap：これより狭い切れ目は隙間と数えない。level：同じ高さとして渡る床の下限（m 下）。up：上の限り。drop：降りる段差の下限・上限。
// narrow：着く床の奥行き・横幅がこれ未満なら ③（奥行き minDepth 未満の足場には出さない）。past：向こうの縁から着く所までの最短。margin：ふつうのジャンプの届く距離から引く余り。
// tuckRoom：① の低い前宙が、着いた先に要る床（足りなければ大股）。snap：③ で、足場の真ん中へ横に寄せる上限。tail：着いた後に噛まれない秒数。hold：③ が着いて止まっている秒数（この後から次のジャンプを受ける）。
export const GAP_LOOK = Object.freeze({ minGap: .4, level: 1.5, up: .5, dropMin: 1.5, drop: 3.3, narrow: 1.3, minDepth: .5, diveGap: 2.5, diveRoom: 2.5, diveStep: .6, flipRoom: 2.0, tuckRoom: 1.2, past: .5, margin: .2, snap: .35, hold: .12,
  tail: Object.freeze({ stride: .10, tuck: .20, dive: .40, precision: .12, flip: .20, swan: .40, swanFlip: .40, window: .40 }) });
// world：{ top(x,z,lo,hi) その点のいちばん高い面（無ければ null）, free(x,y,z,r,h) }。from {x,y,z}・d {x,z}（長さ 1）・v＝入った速さ。
// L：{ minSpeed, lead, body, boost, cap, run, jumpVel }（flow-vault.js の LEAP とエンジンの値。ここに別の数字を持たない）。出さないときは { why }。
export function planGap(world, from, d, v, L, R = GAP_LOOK) {
  if (!(v >= L.minSpeed)) return { why: 'slow' };
  const y0 = from.y, g = GAP.gravity;
  const at = (s, side = 0, dir = d) => [from.x + dir.x * s - dir.z * side, from.z + dir.z * s + dir.x * side];
  const floor = (s, side, lo, hi) => { const [x, z] = at(s, side); return world.top(x, z, lo, hi); };
  const here = (s, side = 0) => floor(s, side, y0 - .35, y0 + .3);
  const reach = L.lead * v + .05;
  const edgeOf = side => { for (let s = .04; s <= reach + .62; s += .04) if (here(s, side) === null) return s; return null; };
  const edge = edgeOf(0); if (edge === null || edge > reach) return { why: 'far' };
  for (let s = .1; s < edge; s += .12) { const [x, z] = at(s); if (!world.free(x, y0 + .46, z, .06, 1.2)) return { why: 'wall' }; }
  for (const side of [-.26, .26]) { if (here(.04, side) === null) continue; const e = edgeOf(side); if (e === null || Math.abs(e - edge) > .5) return { why: 'skew' }; }   // 縁に斜め・角：出さない（細い足場の上は、横に床が無くてよい）
  // ふつうのジャンプ（縁で押した）の宙の時間と、届く距離
  const tn = y => (L.jumpVel + Math.sqrt(Math.max(0, L.jumpVel ** 2 + 2 * g * (y0 - y)))) / g, far0 = y => L.run * tn(y) - R.margin;
  const standable = (s, t) => { const [x, z] = at(s); return world.free(x, t + .02, z, .2, 1.6); };
  // 縁の先：同じ高さ（0.35 m 下まで）の床が届く所にあれば、間が溝でも段でも渡る。無ければ、少し下の床（level まで）→ 降りる段差（dropMin〜drop）の順。
  let far = null, y1 = null, half = null, low = null;
  for (let s = edge + .04; s <= edge + L.run * 1.12; s += .05) {
    const t = floor(s, 0, y0 - R.drop - .05, y0 + R.up + .02); if (t === null || !standable(s, t)) continue;
    const gap = s - edge;
    if (t >= y0 - .35) { if (gap < R.minGap) return { why: 'step' }; if (gap <= far0(t)) { far = s; y1 = t; } break; }
    if (t >= y0 - R.level) half ||= { s, t }; else if (t <= y0 - R.dropMin) low ||= { s, t };
  }
  if (far === null) {
    if (half && half.s - edge < R.minGap) return { why: 'step' };
    const to = half && half.s - edge <= far0(half.t) ? half : low && low.s - edge <= far0(low.t) ? low : null; if (!to) return { why: 'void' };
    far = to.s; y1 = to.t;
  }
  // 着く床の奥行きと横幅
  let depth = 0; for (let s = far + .05; s <= far + 6; s += .1) { const t = floor(s, 0, y1 - .3, y1 + .3); if (t === null || !standable(s, t)) break; depth = s - far; }
  if (depth < R.minDepth) return { why: 'ledge' };
  const mid = far + Math.min(.6, Math.max(.2, depth / 2)), span = q => { let w = 0; for (let k = .05; k <= 1.5; k += .05) { if (floor(mid, q * k, y1 - .3, y1 + .3) === null) break; w = k; } return w; };
  const wl = span(-1), wr = span(1), width = wl + wr, drop = y0 - y1, gapW = far - edge, narrow = depth < R.narrow || width < R.narrow;
  const out = Math.max(v, Math.min(v + L.boost, L.cap)), normal = L.run * tn(y1);   // normal：今ここで押したふつうのジャンプが着く距離
  const make = (kind, land, dir, speed, vIn) => {
    const [x, z] = at(land, 0, dir), ty = world.top(x, z, y1 - .3, y1 + .3); if (ty === null || !world.free(x, ty + .02, z, L.body, 1.75)) return null;   // ty：着く点そのものの床の高さ（縁で読んだ高さと 0.3 m まで違う足場がある）
    if (kind !== 'precision') { const [ax, az] = at(land + .5, 0, dir); if (world.top(ax, az, ty - .3, ty + .3) === null || !world.free(ax, ty + .02, az, L.body, 1.75)) return null; }
    const p = gapPlan({ kind, from, d: dir, land, y1: ty, out: speed, v: vIn, edge, far });
    if (p.vy > L.jumpVel + .01) return null;                                 // 頂点は、ふつうのジャンプより高くしない
    for (let i = 1, n = Math.ceil(p.T * 36); i < n; i++) { const b = gapBody(p, i / n), [bx, bz] = at(b.s, 0, dir); if (!world.free(bx, b.y + .04, bz, .26, 1.5)) return null; }   // 飛ぶ線のどこでも体が当たらない
    return Object.assign(p, { gapW, depthL: depth, width, drop });
  };
  const from2 = (hi, lo, kind, min = 0) => { for (let land = Math.max(lo, hi); land >= lo - .001; land -= .3) { const k = kind !== 'first' ? kind : far + depth - land >= R.tuckRoom ? gapFirst(land / out) : 'stride', p = land / out >= min ? make(k, land, d, out, v) : null; if (p) return p; if (hi <= lo) break; } return null; };
  let p = null;
  if (drop >= R.dropMin && depth >= R.flipRoom) p = from2(Math.min(Math.max(normal, far + R.past), far + depth - .9), far + R.past, 'flip');
  else if (narrow) {
    const off = width < R.narrow ? (wr - wl) / 2 : 0; if (Math.abs(off) > R.snap) return { why: 'offline' };
    const land = far + Math.min(.6, Math.max(.25, depth / 2)), tx = from.x + d.x * land - d.z * off, tz = from.z + d.z * land + d.x * off, len = Math.hypot(tx - from.x, tz - from.z), speed = Math.min(L.cap, Math.max(Math.min(L.run, v), len / (tn(y1) - .01)));   // 宙は、ふつうのジャンプの頂点で届く速さ（上限まで）。着いたら止まるので、出る速さの上乗せは無い
    p = make('precision', len, { x: (tx - from.x) / len, z: (tz - from.z) / len }, speed, v);
  } else if (gapW >= R.diveGap && depth >= R.diveRoom && Math.abs(drop) <= R.diveStep) p = from2(Math.min(Math.max(normal, far + R.past), far + depth - 2), far + R.past, 'dive');
  if (!p && !narrow) p = from2(Math.min(Math.max(normal, far + R.past), far + depth - .6), far + .4, 'first');
  return p || { why: 'blocked' };
}

// ---- 広い隙間と、高台からの飛び込み（12/26 から既定、`?gapFar=0` で前、docs/GAP_FAR_2026-12-26.md）----
// 本人「決め技ジャンプでいける範囲広げてもいいのでは」「高台から飛び降りる時とかに決め技決められたらかっこいいのに」。planGap が出さない所だけで探す（今の技の出方は変えない）。
// take：縁の何 m 手前から踏み切るか（遠くで押したら、ここまで走ってから）。gap・up・down：渡る隙間の幅と、着く床の高さ（minGap より狭い所・wide より狭くて level より上でもない所は、いつもの決め技の受け持ち）。tuckT：宙がこれより短ければ、低い前宙。room：着いた先に要る床（前転の分）。maxT：宙の上限の秒数。
// drop：高台から降りる深さの上限。rise0：飛び込みの踏み切りの上向きの速さの下限（縁をかすめない）。flipT：これより長く宙にいるなら 1 回転を足す。clear：正面にこの距離までに乗れる・つかめる高さの物があれば、飛び込まない（ふつうに跳んで渡る・つかむ所）。
export const GAP_FAR = Object.freeze({ take: .7, minGap: 1.6, wide: 3.5, level: .35, tuckT: .62, gap: 5.5, up: 1.05, down: 1.5, room: 2.3, inset: .5, maxT: .95, drop: 9.5, rise0: 3.6, flipT: 1.0, clear: 4.8, reachUp: 3.25 });
// 縁までの距離（m）。look の内に無ければ null。
function lipOf(world, from, d, look) { for (let s = .04; s <= look; s += .04) if (world.top(from.x + d.x * s, from.z + d.z * s, from.y - .35, from.y + .3) === null) return s; return null; }
// 踏み切りの点：縁が take より遠ければ、そこまで走った点（go：あと何 m 走るか）。
function takeOff(world, from, d, v, L, F) {
  const reach = L.lead * Math.max(v, L.minSpeed) + .05, edge = lipOf(world, from, d, reach + .05); if (edge === null) return { why: 'far' };
  for (let s = .1; s < edge; s += .12) if (!world.free(from.x + d.x * s, from.y + .46, from.z + d.z * s, .06, 1.2)) return { why: 'wall' };
  const go = Math.max(0, edge - F.take + .05); return { go, edge: edge - go, at: { x: from.x + d.x * go, y: from.y, z: from.z + d.z * go } };
}
const flyClear = (world, p, h = 1.5) => { for (let i = 1, n = Math.ceil(p.T * 40); i < n; i++) { const b = gapBody(p, i / n); if (!world.free(p.from.x + p.d.x * b.s, b.y + .04, p.from.z + p.d.z * b.s, .26, h)) return false; } return true; };
// 着く点の床の高さと、その先 room m の床（前転する分）。だめなら null。
function landing(world, o, d, land, lo, hi, room, body) {
  const at = s => [o.x + d.x * s, o.z + d.z * s], [x, z] = at(land), y = world.top(x, z, lo, hi); if (y === null || !world.free(x, y + .02, z, body, 1.75)) return null;
  for (let s = .25; s <= room; s += .25) { const [ax, az] = at(land + s), t = world.top(ax, az, y - .3, y + .3); if (t === null || !world.free(ax, t + .06, az, .26, 1.4)) return null; }
  return y;
}
// 広い隙間：同じ高さ（1.5 m 下〜約 1 m 上）の床へ、7.5 m/s で飛び込む。linked(踏み切り, 着く点)：追手も同じ隙間を跳んで来られるか（gap-far-pairs.js の表）。来られない所では出さない＝人だけの逃げ場を作らない。
export function planFar(world, from, d, v, L, linked, F = GAP_FAR) {
  const k = takeOff(world, from, d, v, L, F); if (k.why) return k; const o = k.at, y0 = o.y;
  let far = null; for (let s = k.edge + .3; s <= k.edge + F.gap; s += .05) { const x = o.x + d.x * s, z = o.z + d.z * s, t = world.top(x, z, y0 - F.down, y0 + F.up); if (t !== null && world.free(x, t + .02, z, .2, 1.6)) { far = s; break; } if (!world.free(x, y0 + 1.2, z, .06, .4)) return { why: 'wall' }; }
  if (far === null) return { why: 'void' }; const gapW = far - k.edge; if (gapW < F.minGap) return { why: 'short' };
  for (const land of [far + F.inset, far + F.inset + .3, far + .35]) {
    const y1 = landing(world, o, d, land, y0 - F.down, y0 + F.up, F.room, L.body); if (y1 === null) continue; if (gapW < F.wide && y1 - y0 < F.level) return { why: 'short' };
    const p = gapPlan({ kind: 'swan', from: o, d, land, y1, out: L.cap, v, edge: k.edge, far }); if (p.T > F.maxT || !flyClear(world, p)) continue;
    if (linked && !linked(o, p)) return { why: 'lonely' }; if (p.T < F.tuckT) p.kind = 'tuck';
    return Object.assign(p, { gapW, depthL: F.room, width: 9, drop: y0 - y1, go: k.go, wide: true });
  }
  return { why: 'ledge' };
}
// 高台からの飛び込み：minDrop より深く、drop まで。着く所は、ふつうに走って跳んだときの着地点から手前へ探す（行ける所は増えない）。
export function planPlunge(world, from, d, v, L, minDrop, F = GAP_FAR) {
  const k = takeOff(world, from, d, v, L, F); if (k.why) return k; const o = k.at, y0 = o.y, g = GAP.gravity, at = s => [o.x + d.x * s, o.z + d.z * s];
  for (let s = k.edge + .3; s <= k.edge + F.clear; s += .15) { const [x, z] = at(s); if (world.top(x, z, y0 - minDrop, y0 + F.reachUp) !== null) return { why: 'catch' }; }
  const tn = drop => (L.jumpVel + Math.sqrt(L.jumpVel ** 2 + 2 * g * drop)) / g, near = k.edge + 1.2;
  for (let land = L.run * tn(F.drop); land >= near; land -= .3) {
    const y1 = landing(world, o, d, land, y0 - F.drop - .05, y0 - minDrop, F.room, L.body); if (y1 === null) continue;
    const drop = y0 - y1; if (land > L.run * tn(drop) + .05) continue;
    const slow = (F.rise0 + Math.sqrt(F.rise0 ** 2 + 2 * g * drop)) / g, air = land / Math.max(slow, land / L.cap), p = gapPlan({ kind: 'swan', from: o, d, land, y1, out: air, v, edge: k.edge, far: land - .8 });
    if (p.vy > L.jumpVel + .01 || !flyClear(world, p)) continue;
    if (p.T >= F.flipT) p.kind = 'swanFlip';
    p.out = Math.max(v, Math.min(Math.max(v, L.run) + L.boost, L.cap));   // 着いた後の速さは、ほかの決め技と同じ
    return Object.assign(p, { gapW: land - .8 - k.edge, depthL: F.room, width: 9, drop, go: k.go, plunge: true });
  }
  return { why: 'void' };
}

// ---- 窓への飛び込み（12/29、`?windowTrick=0` で前、docs/WINDOW_TRICK_2026-12-29.md）----
// 本人「ジャンプで渡るのは難しいので決め技でタイミングよくジャンプで飛び込んで入れるように」。踏み切り台（window-dive.js の PAD）の端から窓（WINDOW）の中の床へ。前は、この窓の前だけ決め技を出していなかった。
// w：倒している向き（長さ 1）。まっすぐ行くと窓の脇の壁に当たる人（north・south m まで・35° まで）は、窓の真ん中寄りへ向きを合わせる。それより外へ倒した人は、そのまま。
// land：窓の壁の奥の面から何 m 中へ着くか。side：着く所の、窓の真ん中からの横のずれの上限。look：縁の何 m 手前の押しから受けるか。
export const GAP_WINDOW = Object.freeze({ take: .7, look: 3.4, land: .25, side: .4, north: 2, south: 2, turn: Math.cos(35 * Math.PI / 180), room: 2.3, pad: .5 });
export function planWindow(world, from, w, v, L, W, F = GAP_WINDOW) {
  const P = W.PAD, G = W.WINDOW; if (Math.abs(from.y - P.y) > .3 || from.x > P.maxX + .4 || from.x < P.maxX - F.look || from.z < P.minZ - F.pad || from.z > P.maxZ + F.pad || !(w.x > .5)) return { why: 'off' };
  const mid = (G.minZ + G.maxZ) / 2, hit = from.z + w.z / w.x * Math.min(G.minX - from.x, G.minX - P.maxX); if (hit < G.minZ - F.north || hit > G.maxZ + F.south) return { why: 'aside' };
  const x1 = G.maxX + F.land, want = clamp(from.z + w.z / w.x * (x1 - from.x), mid - F.side, mid + F.side);
  for (const z1 of [want, (want + mid) / 2, mid]) {
    const len = Math.hypot(x1 - from.x, z1 - from.z), d = { x: (x1 - from.x) / len, z: (z1 - from.z) / len }; if (d.x * w.x + d.z * w.z < F.turn) return { why: 'aside' };
    const edge = Math.max(.04, (P.maxX - from.x) / d.x), go = Math.max(0, edge - F.take + .05), o = { x: from.x + d.x * go, y: from.y, z: from.z + d.z * go }, land = len - go;   // 台は平らな 1 枚なので、端までは計算で（横の縁ぎりぎりを走る人も、窓の方へ寄せて端へ）
    const y1 = landing(world, o, d, land, G.minY - .3, G.minY + .3, F.room, L.body); if (y1 === null) continue;
    const p = gapPlan({ kind: 'window', from: o, d, land, y1, out: L.cap, v, edge: edge - go, far: land - (x1 - G.minX) / d.x }); if (p.vy > L.jumpVel + .01 || !flyClear(world, p, 1.5)) continue;
    p.out = Math.max(v, Math.min(v + L.boost, L.cap)); return Object.assign(p, { gapW: G.minX - P.maxX, depthL: F.room, width: G.maxZ - G.minZ, drop: from.y - y1, go, wide: true, window: true });
  }
  return { why: 'blocked' };
}

// ---- 走るだけの跳び（`?gapAuto=1`、docs/GAP_LEAP_2026-12-24.md の 5 章）。押さなくても、走って縁に来たら着く所を先に決めて跳ぶ。人を動かすのは gap-auto.js ----
// 決め技（planGap）との違い（設計書 5.4）：向きは左右 30° まで探す・着く所は手前寄り（狭い屋根を跳び越えない）・幅は追手も跳ぶ所まで・速さは走りのまま低く跳ぶ。
// fan：探す向き（度）。look：縁を探す距離。level：同じ高さと数える幅（±m）。down：降りる限り。lowFan：下の床へ寄せる向きの限り。depth・lowDepth：着く床の奥行き。crack：これより狭い切れ目は歩いて越える。
// margin：人の届く距離から引く余り（追手に跳ばせている幅＝tools/zombie-gaps.cjs）。inset：着く点は床の縁から何 m 中か（奥行きの半分）。minRate：走りの何割の速さから。far：先を見る距離。vyMin：いちばん低い弧の上向きの速さ。tall：弧の上で空いていないといけない体の高さ（足の 0.15 m 上から。頭が天井に当たると、上向きの速さが消えて手前に落ちる）。
export const GAP_RUN = Object.freeze({ fan: Object.freeze([0, 10, -10, 20, -20, 30, -30]), look: 1.25, level: .6, down: 3.05, lowFan: 15, depth: .9, lowDepth: .6, crack: .6, margin: .5, inset: Object.freeze([.35, 1]), minRate: .8, far: 5.4, vyMin: 3, take: .2, tall: 1.62, reach: .1, wideTake: .07, wideFan: 10, slowFan: Object.freeze([0, 10, -10]), dropRun: /[?&]dropRun=0(&|$)/.test(globalThis.location?.search || '') ? 0 : .6 });
// dropRun：下の床へ降りる跳びは、走りの速さのまま、奥の縁・壁の何 m 手前まで伸ばしてよいか（12/29、docs/TRAP_SPOTS_2026-12-29.md の 9 章。?dropRun=0 で前）。
// reach：広い隙間（margin の内側）で残す余り（12/25 その 2。前は margin までで止めていて、町じゅうにある幅 4 m の溝・通りで跳ばなかった）。wideTake：広い隙間では縁の何 m 手前まで待って踏み切るか。
// 広い隙間（wide）と、走り出したばかりの跳び（gap-auto.js の wish。slowFan）は、同じ高さの床へ、ほぼ正面（±10°）だけ：斜め 30° や 3 m 下まで許すと、縁に沿って動いているだけで横・下へ跳んだ（12/25 に測って絞った）。
// 弧：着く点までの水平 D・高さの差 dy（着く床 − 踏み切り）を、水平の速さ v で飛ぶ。ふつうのジャンプ（jumpVel）より高くは跳ばない。届かない高さなら null。
export function runArc(D, dy, v, jumpVel = 7.2, vyMin = GAP_RUN.vyMin) {
  const g = GAP.gravity, disc = jumpVel * jumpVel - 2 * g * dy; if (disc < 0) return null;
  const Tn = (jumpVel + Math.sqrt(disc)) / g, lo = Math.max(vyMin, Math.sqrt(2 * g * (Math.max(0, dy) + .2)));
  if (lo >= jumpVel) return { T: Tn, vy: jumpVel, vh: D / Tn };
  const T = Math.min(Tn, Math.max(D / Math.max(.1, v), (lo + Math.sqrt(lo * lo - 2 * g * dy)) / g));
  return { T, vy: (dy + g * T * T / 2) / T, vh: D / T };
}
// 上向きの速さ vy を決めた弧（低い弧も、ふつうの高さの弧も梁に当たる所で、間の高さを試す）
export function arcAt(D, dy, vy) { const g = GAP.gravity, q = vy * vy - 2 * g * dy; if (q < 0) return null; const T = (vy + Math.sqrt(q)) / g; return { T, vy, vh: D / T }; }
const runTurn = (h, deg) => { const a = deg * Math.PI / 180, k = Math.cos(a), s = Math.sin(a); return { x: h.x * k - h.z * s, z: h.x * s + h.z * k }; };
// 縁までの距離（m）。look の内に床の切れ目が無ければ null。world.ground：体が乗れる面（建物の壁の上も）が lo〜hi にあるか。
// 床の高さをたどる（12/25）：前は足元の高さだけを見ていたので、階段・坂の 2〜3 段先を「縁」と読んで、走って下りる・上がる途中で跳んでいた。1 段（0.45 m）以内で続く床は、縁ではない。
export function runLip(world, from, d, R = GAP_RUN) {
  // 体は半径 0.32 m の中の一番高い段に乗るので、階段を下りる間の足元は、体の真下の段より 1〜2 段高い。真下の床（0.65 m 下まで）から始める。
  let y = from.y; const under = world.tops(from.x, from.z, y - .65, y + .05); if (under.length) { const n = Math.max(...under); if (Math.abs(n - y) > .01) y = n; }   // 足は床の 0.1 mm 上：同じ高さなら足元の値のまま（段差 0.6 m ちょうどの床が「高すぎる」に変わらないように）
  for (let i = 1; i * .1 <= R.look + 1e-9; i++) {
    const x = from.x + d.x * i * .1, z = from.z + d.z * i * .1, t = world.tops(x, z, y - .45, y + .42);
    if (t.length) { const n = Math.max(...t); if (Math.abs(n - y) > .01) y = n; continue; }
    // 体の幅（中心から横へ 0.25 m）に床が掛かっているなら、まだ縁ではない：細い通路の端を斜めに走ると、中心だけが外れて 0.7 m の切れ目に見えていた
    if (![0, .25, -.25].some(w => world.ground(x - d.z * w, z + d.x * w, y - .45, y + .42))) return { s: (i - 1) * .1, y };
  }
  return null;
}
// 縁 L から向き d へ、立てる床を近い順に並べる：{ r0 手前の縁までの距離, r1 向こうの縁, t 高さ }。体の高さの壁で止まる。
export function runFloors(world, L, d, R = GAP_RUN) {
  const list = [];
  for (let i = 1; i * .1 <= R.far + 1e-9; i++) {
    const r = i * .1, x = L.x + d.x * r, z = L.z + d.z * r; if (!world.free(x, L.y + 1.35, z, .3, 1) && !world.free(x, L.y + .4, z, .3, 1)) break;
    for (const t of world.tops(x, z, L.y - R.down, L.y + 1.3)) { if (!world.free(x, t + .05, z, .3, 1.7)) continue; const f = list.find(q => i - q.i1 <= 1 && Math.abs(q.t1 - t) <= .45); if (f) { f.r1 = r; f.i1 = i; f.t1 = t; } else list.push({ r0: r, r1: r, i1: i, t, t1: t }); }
  }
  // wall：床の奥が壁・段で終わる（走り抜けて落ちない）。床の高さはまだ続くのに体が入らない所で切れていれば、奥は壁
  for (const f of list) { const r = f.r1 + .1, x = L.x + d.x * r, z = L.z + d.z * r; f.wall = f.r1 < R.far - .05 && world.tops(x, z, f.t1 - .1, f.t1 + 1.3).length > 0 && !world.free(x, f.t1 + .05, z, .3, 1.7); }
  return list;
}
// 弧の上のどこでも、体（頭まで）が当たらないか。
//   頭のまわり（足の 1.2 m 上から）だけは体の幅いっぱいで見る：細く見ていて、始めから梁の端に 3 cm 掛かっている跳びで頭を打ち、手前へ落ちた（12/25 その 2、寺の (-4.7, 3.6, -21.5)）。
export function runClear(world, from, d, a, body, R = GAP_RUN) {
  const at = t => [from.x + d.x * a.vh * t, from.y + a.vy * t - GAP.gravity * t * t / 2, from.z + d.z * a.vh * t];
  for (let t = .06; t < a.T - .04; t += .05) { const [x, y, z] = at(t); if (!world.free(x, y + .15, z, body * .9, R.tall)) return false; }
  for (let t = .03; t < a.T - .04 && a.vy > 0; t += .02) { const [x, y, z] = at(t); if (!world.free(x, y + 1.2, z, body + .03, R.tall - 1)) return false; }
  return true;
}
// 走っている向き h・速さ v から、跳ぶ計画を決める。無ければ { why }。L：{ run, jumpVel, body }。block(plan)：道の上の仕掛け・途中の縁など、跳ばない理由（無ければ null）。
export function planRun(world, from, h, v, L, R = GAP_RUN, block = null) {
  if (!(v >= L.run * R.minRate)) return { why: 'slow' };
  const g = GAP.gravity, tn = dy => (L.jumpVel + Math.sqrt(Math.max(0, L.jumpVel ** 2 - 2 * g * dy))) / g, run = Math.max(v, L.run); let best = null, why = 'far';
  const ahead = runLip(world, from, h, R); if (!ahead) return { why };   // まっすぐ先に床が続いている間は跳ばない（縁に沿って走っていて、斜め横の縁へ跳び出さない。12/25）
  for (const deg of R.fan) {
    const d = runTurn(h, deg), q0 = deg ? runLip(world, from, d, R) : ahead; if (!q0) continue;
    const s = q0.s, lip = { x: from.x + d.x * s, y: q0.y, z: from.z + d.z * s }, no = w => { if (why === 'far' || why === 'void') why = w; };
    // 行き先の床：届く床のうち、同じ高さ（±level）を先に。無ければ一番高い床
    const can = runFloors(world, lip, d, R).filter(q => { const dy = q.t - lip.y; return q.r0 >= .15 && q.r1 - q.r0 >= .295 && dy <= 1.25 && L.jumpVel ** 2 - 2 * g * dy >= 0 && q.r0 + .15 <= L.run * tn(dy) && (dy <= .45 || q.r0 >= .45); }).sort((a, b) => b.t - a.t || a.r0 - b.r0);
    const same = can.filter(q => Math.abs(q.t - lip.y) <= R.level + .005); if (!can.length) { no('void'); continue; } if (!same.length && can[0].t - lip.y > R.level + .005) { no('up'); continue; }
    for (const f of same.length ? same : [can[0]]) {   // 同じ高さの床は、前は一番高い物だけを見ていた：それが浅ければ、次の床（12/25 その 2）。下の床は、一番高い物だけ（次々に下を探すと、斜面の先の壁走りの壁へ跳んだ）
      const dy = f.t - lip.y, depth = f.r1 - f.r0, level = dy >= -R.level - .005;
      if (!level && Math.abs(deg) > R.lowFan) { no('turn'); break; } if (depth < (!level ? R.lowDepth : f.wall ? .295 : R.depth) - .005) { no('ledge'); continue; } if (f.r0 < R.crack - .005 && dy > -.45) { no('crack'); break; }
      const most = L.run * tn(dy), wide = f.r0 > most - R.margin; if (f.r0 > most - R.reach || wide && (!level || Math.abs(deg) > R.wideFan)) { no('wide'); continue; }
      const D = Math.min(f.r0 + Math.max(R.inset[0], Math.min(R.inset[1], depth / 2)), run * tn(dy)); if (D < f.r0 + (wide ? 0 : .3)) { no('wide'); continue; }
      const fits = a => a && a.vh <= run + .01 && runClear(world, lip, d, a, L.body, R), near = Math.min(D, f.r0 + .4);
      const plan = (at, a, mid) => ({ auto: true, deg, d, s, s0: ahead.s, lip, D: at, gap: f.r0, depth, dy, level, wide, x: lip.x + d.x * at, y: f.t, z: lip.z + d.z * at, y0: lip.y, arc: a, low: !mid, mid, v: run });
      if (R.dropRun && !level) {   // 降りる跳び：床が奥まで続くなら、走りの速さのまま着く所まで伸ばす（12/29。前はいつも縁から 1 m までに着く弧で、宙で 6 → 約 2 m/s まで落ちていた）。奥の縁・壁の 0.6 m 手前まで・途中に仕掛けがあれば今までの点
        const T = (R.vyMin + Math.sqrt(R.vyMin ** 2 - 2 * g * dy)) / g; let far = null;
        for (let at = Math.min(f.r1 - R.dropRun, run * T); at > D + .15 && !far; at -= .25) { const a = runArc(at, dy, run, L.jumpVel, R.vyMin), q = fits(a) && plan(at, a, false); if (q && !block?.(q)) far = q; }
        if (far) { best ||= far; break; }
      }
      const high = D => ({ T: tn(dy), vy: L.jumpVel, vh: D / tn(dy) }), low = runArc(D, dy, run, L.jumpVel, R.vyMin);
      let arc = null, land = D, mid = false;
      if (fits(low)) arc = low; else if (fits(high(D))) arc = high(D);
      else for (const [at, k] of [[D, .5], [near, 0], [near, .5], [near, 1]]) {   // 間の高さ・手前に着く弧（梁の下をくぐる）
        const l = runArc(at, dy, run, L.jumpVel, R.vyMin), a = arcAt(at, dy, l.vy + (L.jumpVel - l.vy) * k); if (!fits(a)) continue; arc = a; land = at; mid = true; break;
      }
      if (!arc) { no('wall'); continue; }
      const p = { ...plan(land, arc, mid), low: arc === low };
      const b = block?.(p); if (b) { no(b); break; }
      if (level) return p;                               // 向きの近い順に見ているので、同じ高さの床が見つかればそれで決まり
      best ||= p; break;
    }
  }
  return best || { why };
}
