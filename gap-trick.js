// 跳び移りの決め技（2026-12-24、docs/GAP_TRICK_2026-12-24.md）。本人「自動ジャンプだとただのジャンプだけど、決め技だとその間無敵＋ちょっと早いとかがいい」。
// 縁の手前で押すと、隙間の形に合わせて出る 4 つの技。ここは決まり（動き・時間割・飛ぶ線）だけで、人を動かすのは flow-vault.js（乗り越えの技と同じ口）、体の形は human-dodge.js、描くのは human-view.js。
// スイッチは vault-switch.js の gap（`?gapTrick=1`。今は既定で切）。**STEP 1：動きと絵だけ。まだ押しても出ない**（出る条件は STEP 2）。
//   tuck … ① 低い前宙：抱え込んで 1 回転して、足から着いてそのまま走る（12/24 本人「C がいい」。前の①＝大股 stride は、宙の時間が minT より短くて回り切れない隙間にだけ残す）／dive … ② 飛び込み前転：頭から飛んで転がる／precision … ③ プレシジョン：両足でピタッと着く（細い足場）／flip … ④ 前宙で降りる（段差）
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2, HIP = .92;   // HIP：立っているときの腰の高さ（human-view.js の回りの軸と同じ）
export const GAP = Object.freeze({
  gravity: 20, hip: HIP,
  // pL：着地したときの、技ぜんたいの進み。tail：着いた後の秒数。hipEnd：着地の瞬間の、床から腰までの高さ。
  stride: Object.freeze({ clip: 'gapStride', pL: .80, tail: .12, hipEnd: .86 }),
  dive: Object.freeze({ clip: 'gapDive', pL: .52, tail: .50, hipEnd: .62 }),
  precision: Object.freeze({ clip: 'gapPrecision', pL: .66, tail: .30, hipEnd: .74, stop: true }),   // stop：着いたらその場で止まる（細い足場で滑らない）
  flip: Object.freeze({ clip: 'gapFlip', pL: .72, tail: .32, hipEnd: .82 }),
  tuck: Object.freeze({ clip: 'gapTuck', pL: .74, tail: .26, hipEnd: .80, minT: .5 }),   // minT：宙の時間（秒）がこれ以上の隙間で出す（0.5 秒＝7.5 m/s で 3.75 m。幅 約 1.7 m より狭い隙間は大股）
});
// ①の出し分け：宙の時間 T（秒）で、低い前宙か大股か。
export const gapFirst = T => T >= GAP.tuck.minT ? 'tuck' : 'stride';
// 体の前への回り（rad、腰が軸）。進みは技ぜんたい。
export const GAP_PITCH = Object.freeze({
  stride: [[0, 0], [.25, .12], [.6, .08], [1, .04]],
  dive: [[0, .1], [.15, 1.2], [.30, 1.5], [.46, 1.85], [.56, 2.5], [.84, TAU + .06], [1, TAU + .2]],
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
