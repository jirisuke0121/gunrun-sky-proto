// 自動のかわしの決めポーズ（2026-12-06、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md の 3 章・7 章）。
// 人のモデルの姿勢（モーフの層）を 9 つ足す。作り方は human-actions.js の actionPose と同じ：胴を倒して下げ、手先・足先の目標へ
// 腕と脚を2本骨で解く。宙返り・倒立などの体全体の回転は、今までどおり実行時の回転（zombie-vault.js）で付ける＝ここは手足の形だけ。
// 座標はモデルの空間：+Y 上、+Z 前、x<0 が右半身（右手＝銃の手）。値は既存の姿勢と同じ単位（肩 y 1.94、腰 1.23、足首 0.12）。
import { boneMap, solveLimb } from './human-actions.js?v=20261225-smooth-v5';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];   // 12/25 map を使わない同じ式（human-actions.js）
const length = a => Math.hypot(a[0], a[1], a[2]);
const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const LEAP_TRIAL = !!globalThis.SKY_VAULT?.poses;   // vault-switch.js
const GAP_ON = !!globalThis.SKY_VAULT?.gap;           // 跳び移りの決め技（gap-trick.js）
const LEAP_KICK = !!globalThis.SKY_BIG_LEAP?.on;      // 犬の大跳びへの返り討ち（big-leap.js、?bigLeap=1 のときだけ層を足す）
const FLING_ON = !!globalThis.SKY_FLING?.on;           // 滑って飛ぶ通し（fling-show.js、寺だけ）
const LINE_ON = FLING_ON && !!globalThis.SKY_TOWN_LINE?.on;   // つながる道（line-moves.js）
const ASCENT_ON = FLING_ON && !!globalThis.SKY_ASCENT?.on;   // 塔へ登る道（temple-ascent.js、寺だけ。?ascent=0 で層を足さない）
const CROSS_ON = ASCENT_ON && !!globalThis.SKY_CROSS?.on;   // 境内を横切る道（temple-cross.js、寺だけ。?cross=0 で層を足さない）
const TAKI_ON = ASCENT_ON && !!globalThis.SKY_TAKI?.on;   // 滝をさかのぼる道（temple-taki.js、寺の試作 ?taki=1 のときだけ）
const HALL_ON = ASCENT_ON && !!globalThis.SKY_HALL?.on;   // 堂の中を抜ける道（temple-hall.js、寺だけ、?hall=0 で前）
const KICKS_ON = FLING_ON && !!globalThis.SKY_WALL_KICKS?.on;   // 今ある壁を 1 回蹴る道（wall-kicks.js、試作 ?kicks=1 のときだけ）
const STRIKE_ON = !!globalThis.SKY_STRIKE?.on;        // 素手の一撃（strike.js、?strike=1）
// 12/26 その 3 大跳びへの返り討ち（big-leap.js）：決めの姿勢を並べるのではなく、動き全体を細かいコマに焼く（前は 9 姿勢の間を
// 頂点のまま混ぜていて、手足が縮んで硬く見えた）。キー → なめらかな曲線 → 24 コマ。体は犬の方を向き、膝を上げてから足を伸ばす。
//   進み：0 踏み切り・.18〜.25 壁に足・.31 押し切る・.60 当たる・1 着地（big-leap.js の poseAt と合わせてある）
// 値：[進み, 胴の前傾, 沈み, 胸のひねり, 右手 xyz, 左手 xyz, 右足 xyz, 左足 xyz]。右足で壁を踏み、右足で蹴る。
const LK_AIR = [
  [.42, .04, 0, .40, -.52, 2.46, .22, .84, 2.06, .02, -.19, .52, -.10, .20, .52, -.10],
  [.50, -.02, 0, .24, -.50, 2.58, -.04, .82, 1.80, .30, -.16, .80, .26, .20, .36, -.42],
  [.555, -.14, 0, .04, -.58, 2.52, -.26, .78, 1.64, .40, -.15, 1.04, .58, .20, .32, -.56],
  [.60, -.32, .01, -.16, -.68, 2.36, -.46, .78, 1.58, .34, -.14, 1.30, 1.08, .20, .32, -.62],
  [.66, -.34, .02, -.18, -.76, 2.22, -.46, .84, 1.60, .24, -.14, 1.26, 1.08, .20, .30, -.58],
  [.76, -.10, .02, -.06, -.90, 1.86, -.20, .92, 1.76, .10, -.15, .74, .74, .19, .22, -.36],
  [.90, .18, .04, .04, -.82, 1.56, .16, .82, 1.56, .18, -.18, .18, .30, .20, .20, -.22],
  [1, .50, .42, 0, -.60, 1.14, .30, .60, 1.10, .34, -.20, .12, .28, .22, .12, -.20]];
const LK_KEYS = {
  wall: [[0, .24, .05, -.10, -.48, 1.34, -.46, .36, 1.80, .50, -.17, .56, .40, .18, .12, -.42], [.09, .16, 0, -.12, -.52, 1.42, -.44, .36, 2.04, .52, -.17, .86, .58, .18, .20, -.50], [.18, .02, .02, -.04, -.55, 1.56, -.32, .38, 2.14, .42, -.16, .68, .74, .18, .38, -.32],
    [.25, .20, .16, .16, -.52, 1.52, -.14, .44, 1.78, .44, -.16, .66, .56, .19, .74, .16], [.31, -.10, 0, .44, -.60, 2.10, .20, .60, 2.28, .10, -.17, .30, .72, .20, .92, .38], ...LK_AIR],
  box: [[0, .24, .05, -.10, -.48, 1.34, -.46, .36, 1.80, .50, -.17, .56, .40, .18, .12, -.42], [.12, .22, .04, -.10, -.52, 1.40, -.44, .36, 1.98, .50, -.16, .40, .34, .18, .24, -.44], [.20, .26, .14, 0, -.52, 1.42, -.36, .40, 1.80, .46, -.15, .12, .14, .19, .46, -.06],
    [.26, .16, .06, .20, -.54, 1.70, -.10, .48, 2.00, .36, -.15, .12, .00, .20, .82, .32], [.31, .02, 0, .42, -.60, 2.10, .16, .60, 2.24, .12, -.16, .14, -.18, .20, .94, .40], ...LK_AIR],
  floor: [[0, .30, .16, 0, -.44, 1.40, -.20, .42, 1.50, .30, -.20, .12, .26, .22, .12, -.24], [.14, .46, .40, 0, -.46, 1.10, -.36, .46, 1.10, -.10, -.20, .12, .20, .22, .12, -.22], [.24, .24, .16, .04, -.50, 1.60, .06, .50, 1.66, .20, -.18, .36, .14, .20, .12, -.22],
    [.32, .02, 0, .10, -.56, 2.10, .22, .54, 2.12, .26, -.17, .78, .34, .19, .12, -.34], [.42, -.02, 0, .10, -.54, 2.06, .14, .54, 2.04, .24, -.16, .84, .32, .19, .30, -.36], ...LK_AIR.slice(1)],
};
const LK_AT = { wall: [0, .05, .09, .13, .165, .20, .235, .27, .31, .35, .39, .43, .465, .50, .53, .555, .58, .60, .66, .71, .76, .83, .90, 1], box: [0, .06, .12, .17, .21, .25, .28, .31, .35, .39], floor: [0, .07, .14, .20, .25, .30, .36, .42, .47] };
function LK_NAMES() { return Object.entries(LK_AT).flatMap(([k, at]) => at.map((_, i) => 'lk_' + k + i)); }
// キーの間は、行き過ぎない 3 次の曲線（単調）でつなぐ
function lkAt(keys, p) {
  let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = Math.max(0, Math.min(1, (p - a[0]) / h)), t2 = t * t, t3 = t2 * t;
  const slope = (j, c) => { if (j <= 0 || j >= keys.length - 1) return 0; const l = (keys[j][c] - keys[j - 1][c]) / (keys[j][0] - keys[j - 1][0]), q = (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0]); return l * q <= 0 ? 0 : 2 * l * q / (l + q); };
  return a.map((v, c) => c ? v * (2 * t3 - 3 * t2 + 1) + slope(i, c) * h * (t3 - 2 * t2 + t) + b[c] * (3 * t2 - 2 * t3) + slope(i + 1, c) * h * (t3 - t2) : p);
}
function lkSpec(name) { const m = /^(lk|tk)_([a-z]+)(\d+)$/.exec(name); if (!m) return null; const [K, A] = m[1] === 'tk' ? [TK_KEYS, TK_AT] : [LK_KEYS, LK_AT], v = lkAt(K[m[2]], A[m[2]][+m[3]]); return bakeSpec(v); }
function bakeSpec(v) { const at = i => [v[i], v[i + 1], v[i + 2]]; return { lean: v[1], drop: v[2], twist: v[3], hand: q => at(q < 0 ? 4 : 7), foot: q => at(q < 0 ? 10 : 13), elbow: q => [q, -.45, q < 0 ? -.2 : -.1] }; }
const lkClip = (kind, from) => { const own = LK_AT[kind].map((t, i) => [t, 'lk_' + kind + i]); return kind === 'wall' ? own : [...own, ...LK_AT.wall.map((t, i) => [t, 'lk_wall' + i]).filter(q => q[0] > from)]; };
// 12/28 滝をさかのぼる道の作り直し（temple-taki.js、本人「動きが不自然。もっとかっこよく」）：大跳びの返り討ちと同じ作り。決めの姿勢を 2〜3 個並べるのではなく、
//   動き全体をキー → なめらかな曲線 → 細かいコマに焼く（姿勢の離れた 2 つを頂点のまま混ぜると、手足が縮んで硬く見える）。
//   値：[進み, 胴の前傾, 沈み, 胸のひねり, 右手 xyz, 左手 xyz, 右足 xyz, 左足 xyz]。進みは temple-taki.js の CLIP と合わせてある。
const TK_LAND = [1, .36, .16, .10, -.50, 1.36, -.36, .42, 1.62, .52, -.20, .12, .30, .22, .56, -.64];   // 片足で受けて、そのまま走り出す
const TK_KEYS = {
  // 柱回り：片足で踏み切る → 両手で柱 → 脚が遅れて流れる → 前へ振り出す → 膝を引き付けて速く回る → 開いて跳び出す
  hashira: [[0, .26, .02, .20, -.44, 1.50, -.42, .40, 2.00, .52, -.18, .88, .56, .20, .14, -.52], [.11, .08, 0, -.05, -.34, 2.42, .40, .14, 2.36, .46, -.18, .74, .40, .20, .40, -.80], [.24, 0, 0, -.10, -.10, 2.70, .10, .12, 2.48, .16, -.16, .42, -.52, .18, .52, -.76],
    [.38, -.14, 0, -.10, -.10, 2.70, .08, .12, 2.48, .14, -.14, .18, -.36, .16, .22, -.50], [.52, .02, 0, .04, -.10, 2.70, .08, .12, 2.48, .14, -.15, .36, .62, .17, .22, .30], [.64, .26, 0, .08, -.10, 2.66, .12, .12, 2.46, .18, -.18, .92, .60, .19, .80, .46], [.75, .28, 0, .04, -.12, 2.62, .16, .14, 2.44, .22, -.18, 1.00, .50, .19, .84, .34],
    [.82, -.02, 0, -.08, -.40, 2.44, .20, .46, 2.40, .24, -.18, .72, .78, .20, .40, -.30], [.91, .14, 0, .06, -.76, 1.94, -.24, .72, 2.10, .42, -.20, .40, .76, .22, .54, -.76], TK_LAND],
  // 跳ね木：沈んで跳びつく → 重みで沈む（脚は後ろへ残る）→ 石が落ちて一気に引き上げられる → 脚を振り上げて離す → 反る → 抱える → 開いて着く
  haneki: [[0, .42, .26, 0, -.44, 1.08, -.52, .44, 1.08, -.52, -.20, .12, .08, .20, .12, -.20], [.08, .04, 0, 0, -.28, 2.58, .34, .28, 2.58, .34, -.16, .16, -.38, .18, .26, -.54], [.16, 0, 0, 0, -.24, 2.73, .06, .24, 2.73, .06, -.14, .30, -.60, .15, .38, -.68],
    [.27, -.16, 0, 0, -.24, 2.73, .02, .24, 2.73, .02, -.15, .56, -.80, .16, .64, -.84], [.42, -.10, 0, 0, -.24, 2.73, .02, .24, 2.73, .02, -.13, .20, -.44, .14, .24, -.50], [.53, .04, 0, 0, -.25, 2.72, .06, .25, 2.72, .06, -.13, .30, .56, .14, .26, .48], [.62, .16, 0, 0, -.26, 2.70, .12, .26, 2.70, .12, -.13, .94, 1.00, .14, .86, .98],
    [.68, -.06, 0, 0, -.30, 2.68, .08, .30, 2.68, .08, -.13, .66, .90, .14, .56, .86], [.755, -.34, 0, 0, -.80, 2.36, -.22, .80, 2.36, -.22, -.12, .14, -.22, .12, .14, -.24], [.82, .30, 0, 0, -.52, 1.50, .50, .52, 1.50, .50, -.15, .70, .44, .15, .66, .40], [.87, .56, 0, 0, -.34, 1.04, .62, .34, 1.04, .62, -.16, .98, .46, .16, .94, .42],
    [.93, .06, 0, 0, -.76, 1.98, .16, .74, 2.04, .22, -.16, .34, .50, .18, .42, -.04], TK_LAND],
  // 三段跳び：左で蹴る → 右で受けて沈み、蹴る → 両足をそろえて沈む → 前宙 → 片足で着く
  tobi: [[0, .22, 0, .26, -.46, 1.34, -.52, .42, 1.96, .60, -.18, .92, .60, .20, .13, -.56], [.09, .14, 0, .30, -.72, 1.60, -.62, .60, 2.24, .62, -.20, .94, .90, .22, .66, -.98], [.19, .20, 0, .04, -.80, 1.66, -.16, .76, 1.78, .20, -.20, .36, .66, .22, .82, -.62], [.26, .26, .10, -.06, -.56, 1.30, .06, .56, 1.24, -.16, -.20, .12, .24, .20, .66, -.26],
    [.295, .40, .28, -.14, -.46, 1.40, .36, .50, 1.10, -.46, -.20, .12, -.04, .20, .70, .22], [.33, .16, 0, -.28, -.42, 2.02, .60, .46, 1.30, -.54, -.20, .13, -.54, .18, .94, .58], [.42, .14, 0, -.30, -.60, 2.26, .62, .74, 1.62, -.62, -.22, .66, -.98, .20, .94, .90], [.52, .06, 0, 0, -.62, 1.74, -.50, .62, 1.70, -.56, -.18, .42, .40, .18, .36, .66],
    [.60, .10, .14, 0, -.54, 1.14, -.60, .54, 1.14, -.60, -.16, .12, .24, .16, .12, .28], [.64, .42, .38, 0, -.44, 1.16, .20, .44, 1.16, .20, -.16, .12, .04, .16, .12, .08], [.68, -.08, 0, 0, -.32, 2.66, .28, .32, 2.66, .28, -.14, .13, -.20, .14, .13, -.16], [.745, .46, 0, 0, -.34, 1.50, .74, .34, 1.50, .74, -.15, .80, .36, .15, .78, .34],
    [.80, .62, 0, 0, -.32, 1.02, .60, .32, 1.02, .60, -.16, 1.00, .44, .16, .98, .42], [.885, .52, 0, 0, -.34, 1.08, .62, .34, 1.08, .62, -.16, .94, .48, .16, .90, .42], [.945, .06, 0, 0, -.82, 2.00, .10, .80, 2.06, .16, -.16, .34, .52, .18, .44, -.10], TK_LAND],
  // 倒立抜け：左で踏み切る → 右足で壁を踏む → 縁に両手 → 脚を前後に開いて倒立を通る → 突き放して反る → 左足から着く
  touritsu: [[0, .20, .04, .20, -.46, 1.40, -.46, .42, 1.94, .56, -.18, .88, .58, .20, .14, -.52], [.10, .02, 0, .06, -.40, 1.92, .20, .34, 2.34, .52, -.17, .84, .82, .20, .30, -.46], [.16, .10, .04, 0, -.36, 2.10, .40, .32, 2.40, .48, -.16, .64, .84, .20, .56, .02], [.24, -.04, 0, 0, -.28, 2.58, .36, .28, 2.62, .34, -.16, .20, .52, .19, .96, .46],
    [.31, .10, 0, 0, -.27, 2.66, .20, .27, 2.66, .20, -.16, .26, .24, .17, .30, -.70], [.40, .04, 0, 0, -.27, 2.72, .06, .27, 2.72, .06, -.16, .32, .52, .16, .62, -.92], [.50, 0, 0, 0, -.27, 2.73, .02, .27, 2.73, .02, -.16, .60, .90, .16, .62, -.92], [.60, -.18, 0, 0, -.27, 2.72, -.06, .27, 2.72, -.06, -.16, .40, .62, .16, .34, -.76],
    [.68, -.38, 0, 0, -.32, 2.62, -.30, .32, 2.62, -.30, -.15, .26, .06, .16, .22, -.52], [.79, -.32, 0, 0, -.62, 2.44, -.16, .62, 2.44, -.16, -.16, .40, -.44, .17, .14, -.18], [.90, .04, .02, 0, -.72, 1.98, .14, .70, 1.90, .02, -.18, .60, -.60, .19, .13, .16], [1, .34, .16, -.10, -.42, 1.62, .52, .50, 1.36, -.36, -.22, .56, -.64, .20, .12, .26]],
};
// コマの間で手か足が .85（約 64 cm）より大きく動く所だけ、間に 1 コマ足す（層を増やしすぎない）
const TK_AT = Object.fromEntries(Object.entries(TK_KEYS).map(([name, K]) => [name, K.flatMap((k, i) => { if (!i) return [k[0]]; const o = K[i - 1], far = Math.max(...[4, 7, 10, 13].map(c => Math.hypot(k[c] - o[c], k[c + 1] - o[c + 1], k[c + 2] - o[c + 2]))); return far > .85 ? [(o[0] + k[0]) / 2, k[0]] : [k[0]]; })]));
function TK_NAMES() { return Object.entries(TK_AT).flatMap(([k, at]) => at.map((_, i) => 'tk_' + k + i)); }
const tkClip = kind => TK_AT[kind].map((t, i) => [t, 'tk_' + kind + i]);
// 12/28 滑っている間の動き（fling-show.js の ride、本人「スライディングしてる時がなんか固まったままの姿勢不自然」）：
//   前は 1 つの形のまま下まで滑っていた（長い滑り台は 175 コマ中 122 コマ、手足が止まっていた）。くり返せる動きを 1 周ぶん細かいコマに焼く。
//   値は LK_KEYS と同じ：[進み, 胴の前傾, 沈み, 胸のひねり, 右手 xyz, 左手 xyz, 右足 xyz, 左足 xyz]。最後のコマの次は最初のコマ。
const RD_KEYS = {
  // 低く滑る：右手で面をこすって右へ傾く → 手で押し返して起きる → 両腕を開く → 左手をついて左へ傾く（右腕は上へ）→ 起きて戻る。脚は伸ばした右と立てた左が、体の傾きに合わせて伸び縮みする
  low: [[0, -1.02, .97, -.22, -.92, .18, -.66, .94, 1.72, .16, -.14, .28, 1.30, .30, .12, .34], [.125, -.90, .95, -.32, -.82, .16, -.86, .78, 2.00, .36, -.17, .44, 1.20, .34, .12, .44], [.25, -.66, .92, -.08, -.98, .66, -.50, .98, 1.66, .02, -.17, .32, 1.12, .32, .20, .60], [.375, -.56, .92, .16, -1.04, 1.36, -.08, 1.02, 1.00, -.26, -.15, .20, 1.10, .26, .16, .78],
    [.5, -.86, .96, .34, -.84, 1.90, .28, .92, .36, -.64, -.17, .38, 1.12, .24, .24, .92], [.625, -1.02, .97, .28, -.70, 1.98, .46, .86, .18, -.84, -.15, .28, 1.26, .26, .16, .74], [.75, -.74, .93, .04, -1.00, 1.46, .04, 1.00, .84, -.44, -.14, .22, 1.32, .32, .12, .50], [.875, -.80, .94, -.14, -1.02, .74, -.40, 1.00, 1.38, -.06, -.14, .34, 1.32, .32, .12, .36]],
  // 半身（お寺の滑滝）：手で水を切りながら深く沈む → 膝で押して伸び上がり、上の腕を前へ回す → また沈む
  carve: [[0, .46, .76, -.10, -1.02, .24, .26, .82, 2.06, .02, -.52, .12, .16, .86, .12, .02], [.2, .34, .62, .10, -1.12, .46, -.20, .98, 1.90, .34, -.54, .12, .18, .82, .12, .04], [.4, .16, .44, .26, -1.18, .96, -.30, 1.02, 1.56, .52, -.56, .12, .14, .78, .12, .02], [.6, .24, .50, .10, -1.10, .92, .14, 1.06, 1.80, .10, -.56, .12, .10, .82, .12, -.02], [.8, .40, .68, -.12, -.98, .46, .44, .90, 2.14, -.20, -.52, .12, .14, .86, .12, 0]],
  // 立ったまま（お寺の滑り板）：膝で段を吸いながら、両腕を互い違いに上げ下げして釣り合いを取る
  surf: [[0, .24, .44, -.12, -1.04, 1.36, .34, .92, 2.16, -.14, -.60, .12, .10, .62, .12, -.02], [.25, .34, .62, .08, -1.06, 1.86, .30, .98, 1.72, .08, -.64, .12, .14, .66, .12, .02], [.5, .16, .34, .20, -.94, 2.18, .02, 1.06, 1.34, .14, -.60, .12, .08, .62, .12, -.04], [.75, .30, .56, .02, -1.06, 1.66, .08, 1.04, 1.70, -.26, -.62, .12, .12, .66, .12, 0]],
};
const RIDE = Object.freeze(globalThis.SKY_FLING?.ride ? LINE_ON ? ['low'] : ['low', 'carve', 'surf'] : []);
const RD_NAMES = kind => RD_KEYS[kind].map((_, i) => 'rd_' + kind + i);
function rdSpec(name) { const m = /^rd_([a-z]+)(\d+)$/.exec(name); return m ? bakeSpec(RD_KEYS[m[1]][+m[2]]) : null; }
// 足す順（この順で層に積む）。STEP 3 で各技の再生に使う。
export const DODGE_POSES = Object.freeze(['dodgeWallStep', 'dodgeStomp', 'dodgeLayout', 'dodgeReach', 'dodgeHandstand',
  'dodgeKick', 'dodgeSplit', 'dodgeDive', 'dodgeLand3',
  // 12/06 STEP 3：1つの技に 3〜5 姿勢（予備動作 → 決め → 抜け）にするための間の姿勢。
  'dodgeWallPlant', 'dodgeKickOff', 'dodgeCrouch', 'dodgePike', 'dodgeChamber', 'dodgeRise',
  // 12/24 乗り越えの技（flow-vault.js）：跳び箱の開脚。技が有効なときだけ層を 1 つ足す（切の端末の層の数は変えない）。
  ...(LEAP_TRIAL ? ['leapStraddle'] : []),
  // 12/24 跳び移りの決め技（gap-trick.js、`?gapTrick=0` で前）。
  // 滑って飛ぶ通し（FLING_ON）の着地も同じ姿勢を使うので、決め技が切でも用意する（12/27：無いと人のモデルの用意が失敗して、始められなかった）
  ...(GAP_ON || FLING_ON ? ['leapStride', 'leapStep', 'leapKnees', 'leapPrecision', 'leapStick', 'leapSpot'] : []),
  // 12/25 素手の一撃（strike.js、試作）：構え・回し蹴りの伸び・振り抜き。
  ...(STRIKE_ON ? ['strikeWind', 'strikeRound', 'strikePass'] : []),
  // 12/27 滑って飛ぶ通し（fling-show.js）：滑り 3 種と、棒へ手を伸ばす形。寺と、旧市街のつながる道。
  ...(FLING_ON ? ['slideLow', 'slideCarve', 'slideSurf', 'flingSwan', 'flingReach'] : []),
  // 12/27 つながる道の決まった技（line-moves.js、旧市街だけ）：側転の大の字・柱に掴まる旗。
  ...(LINE_ON ? ['lineStar', 'lineStrideL', 'linePole'] : []),
  // 12/28 塔へ登る道（temple-ascent.js）：両手でぶら下がる・脚を前へ振り出す・脚を手まで振り上げる・腕で押し上がる・片手で脚を横へ流す・壁に張りつく・壁を横に蹴る。
  ...(ASCENT_ON ? ['ascHang', 'ascPike', 'ascKip', 'ascPress', 'ascFlank', 'ascCat', 'ascTic'] : []),
  // 12/28 境内を横切る道（temple-cross.js）：綱の上で横向きに立つ・両手で突いて膝を抱え込む・脚を腕の間から前へ抜く。
  ...(CROSS_ON ? ['crsStand', 'crsTuck', 'crsShoot'] : []),
  // 12/28 堂の中を抜ける道（temple-hall.js）：片膝で滑り込む・壁を駆け上がる（左右の足）。
  ...(HALL_ON ? ['hallKnee', 'hallRunL', 'hallRunR'] : []),
  // 12/28 滝をさかのぼる道（temple-taki.js、試作 ?taki=1）：4 つの技を細かいコマに焼く（上の TK_KEYS）
  ...(TAKI_ON ? TK_NAMES() : []),
  ...RIDE.flatMap(RD_NAMES),   // 12/28 滑っている間の動き（上の RD_KEYS）
  ...(LEAP_KICK ? LK_NAMES() : [])]);

// 技ごとの姿勢の並び（[進み 0..1, 姿勢]）。既存の丸まり（parkourRoll_tuck）と着地の沈み（parkourLand_compress）も使い回す。
// 進みは zombie-vault.js の vaultPose の回転と合わせてある（宙返りの逆さの所で逆さの姿勢になる）。
export const DODGE_MOVES = Object.freeze({
  wall: [[0, 'dodgeWallPlant'], [.18, 'dodgeWallStep'], [.3, 'dodgeKickOff'], [.48, 'parkourRoll_tuck'], [.68, 'dodgeLayout'], [.88, 'dodgeLand3'], [1, 'dodgeLand3']],
  // 12/06 夜：囲まれは足がかりの連続（床 → 頭 → 床）。crowd は頭へ跳ぶ区間、stomp は頭から床、relay は頭から次の頭。
  crowd: [[0, 'dodgeCrouch'], [.18, 'dodgeCrouch'], [.5, 'dodgeChamber'], [.8, 'dodgeStomp'], [1, 'dodgeStomp']],
  stomp: [[0, 'dodgeStomp'], [.1, 'dodgeStomp'], [.3, 'dodgeLayout'], [.6, 'dodgeLayout'], [.85, 'dodgeLand3'], [1, 'dodgeLand3']],
  relay: [[0, 'dodgeStomp'], [.1, 'dodgeStomp'], [.32, 'parkourRoll_tuck'], [.58, 'dodgeLayout'], [.84, 'dodgeStomp'], [1, 'dodgeStomp']],
  over: [[0, 'dodgeReach'], [.18, 'dodgeReach'], [.45, 'dodgeHandstand'], [.6, 'dodgePike'], [.74, 'parkourRoll_tuck'], [.88, 'dodgeLand3'], [1, 'dodgeLand3']],
  kick: [[0, 'dodgeChamber'], [.18, 'dodgeKick'], [.3, 'dodgeKick'], [.5, 'dodgeSplit'], [.72, 'parkourRoll_tuck'], [.9, 'parkourLand_compress'], [1, 'parkourLand_compress']],
  // 12/11 蹴り上げ（床から赤の蹴り。設計書 28 章、zombie-vault.js の kickUpPose）：しゃがむ（溜め）→ 膝を引く → 足先が顎に当たる（0.22）→
  // 反動で膝が縮む → 後ろへ宙返り。層は足さない。
  kickUp: [[0, 'parkourLand_compress'], [.05, 'dodgeChamber'], [.13, 'dodgeKick'], [.24, 'dodgeKick'], [.34, 'dodgeChamber'], [.52, 'dodgeSplit'], [.72, 'parkourRoll_tuck'], [.9, 'parkourLand_compress'], [1, 'parkourLand_compress']],
  kickUpTuck: [[0, 'parkourLand_compress'], [.05, 'dodgeChamber'], [.13, 'dodgeKick'], [.24, 'dodgeKick'], [.34, 'dodgeChamber'], [.46, 'parkourRoll_tuck'], [.74, 'parkourRoll_tuck'], [.9, 'parkourLand_compress'], [1, 'parkourLand_compress']],
  // 12/25 大物に殴り飛ばされる（big-attack.js）。層は足さない。
  blown: [[0, 'dodgePike'], [.34, 'dodgePike'], [.52, 'parkourRoll_tuck'], [.72, 'parkourRoll_tuck'], [.9, 'dodgeLand3'], [1, 'dodgeLand3']],
  roll: [[0, 'dodgeDive'], [.2, 'dodgeDive'], [.48, 'parkourRoll_tuck'], [.78, 'dodgeRise'], [1, 'dodgeRise']],
  // 12/15 横でんぐり返し（犬にオレンジ。docs/DOG_POUNCE_2026-12-15.md 2 章）：しゃがむ → 丸まって横へ 1 回転 → 立ち上がる（走り出せる姿勢）。層は足さない。
  sideRoll: [[0, 'dodgeCrouch'], [.18, 'parkourRoll_tuck'], [.72, 'parkourRoll_tuck'], [.88, 'dodgeRise'], [1, 'dodgeRise']],
  // 12/08 技の型（zombie-vault.js の MOVE_STYLES・STYLE_CLIPS）。層は足さず、今ある姿勢の並びを変えるだけ。
  rollShoulder: [[0, 'dodgeDive'], [.14, 'dodgeCrouch'], [.42, 'parkourRoll_tuck'], [.76, 'dodgeRise'], [1, 'dodgeRise']],
  overTuck: [[0, 'dodgeCrouch'], [.14, 'dodgeChamber'], [.34, 'parkourRoll_tuck'], [.7, 'parkourRoll_tuck'], [.86, 'dodgeLand3'], [1, 'dodgeLand3']],
  kickTuck: [[0, 'dodgeChamber'], [.18, 'dodgeKick'], [.3, 'dodgeKick'], [.44, 'parkourRoll_tuck'], [.74, 'parkourRoll_tuck'], [.9, 'parkourLand_compress'], [1, 'parkourLand_compress']],
  wallTuck: [[0, 'dodgeWallPlant'], [.18, 'dodgeWallStep'], [.3, 'dodgeKickOff'], [.44, 'parkourRoll_tuck'], [.76, 'parkourRoll_tuck'], [.9, 'dodgeLand3'], [1, 'dodgeLand3']],
  stompTuck: [[0, 'dodgeStomp'], [.1, 'dodgeStomp'], [.26, 'parkourRoll_tuck'], [.66, 'parkourRoll_tuck'], [.84, 'dodgeLand3'], [1, 'dodgeLand3']],
  relayPop: [[0, 'dodgeStomp'], [.12, 'dodgeStomp'], [.38, 'dodgeChamber'], [.72, 'dodgeChamber'], [.88, 'dodgeStomp'], [1, 'dodgeStomp']],
  // 12/24 乗り越えの技（flow-vault.js）。進みは PITCH と合わせてある（見た目が着くのは over 0.76・dive 0.46・flip 0.80）。
  ...(LEAP_TRIAL ? {
    leapOver: [[0, 'dodgeReach'], [.18, 'leapStraddle'], [.52, 'leapStraddle'], [.72, 'dodgeRise'], [.82, 'parkourLand_compress'], [1, 'dodgeRise']],
    leapDive: [[0, 'dodgeReach'], [.10, 'dodgeDive'], [.42, 'dodgeDive'], [.54, 'parkourRoll_tuck'], [.74, 'parkourRoll_tuck'], [.88, 'parkourLand_compress'], [1, 'dodgeRise']],
    leapFlip: [[0, 'dodgeWallPlant'], [.11, 'dodgeWallStep'], [.23, 'dodgeReach'], [.36, 'parkourRoll_tuck'], [.60, 'parkourRoll_tuck'], [.76, 'dodgeRise'], [.86, 'parkourLand_compress'], [1, 'dodgeRise']],
  } : {}),
  // 12/24 跳び移りの決め技。進みは gap-trick.js の pL・GAP_PITCH と合わせてある（着くのは stride 0.80・tuck 0.74・dive 0.52・precision 0.66・flip 0.72）。
  ...(GAP_ON ? {
    gapStride: [[0, 'leapStride'], [.5, 'leapStride'], [.78, 'leapStep'], [1, 'leapStep']],
    gapDive: [[0, 'dodgeReach'], [.12, 'dodgeDive'], [.44, 'dodgeDive'], [.58, 'parkourRoll_tuck'], [.78, 'parkourRoll_tuck'], [.90, 'dodgeRise'], [1, 'dodgeRise']],
    // 12/26 高く飛ぶ飛び込み（`?gapFar=1`）：両腕を大きく開いて体を伸ばし（dodgeLayout を前へ倒す）、最後に頭の先へ伸ばして前転。層は足さない。
    gapSwan: [[0, 'dodgeReach'], [.12, 'dodgeLayout'], [.42, 'dodgeLayout'], [.52, 'dodgeDive'], [.59, 'dodgeDive'], [.68, 'parkourRoll_tuck'], [.82, 'parkourRoll_tuck'], [.92, 'dodgeRise'], [1, 'dodgeRise']],
    gapSwanFlip: [[0, 'dodgeReach'], [.10, 'dodgeLayout'], [.33, 'dodgeLayout'], [.41, 'parkourRoll_tuck'], [.52, 'parkourRoll_tuck'], [.61, 'dodgeDive'], [.67, 'dodgeDive'], [.76, 'parkourRoll_tuck'], [.86, 'parkourRoll_tuck'], [.94, 'dodgeRise'], [1, 'dodgeRise']],
    gapPrecision: [[0, 'leapKnees'], [.34, 'leapKnees'], [.56, 'leapPrecision'], [.66, 'leapPrecision'], [.78, 'leapStick'], [1, 'leapStick']],
    gapTuck: [[0, 'dodgeReach'], [.10, 'parkourRoll_tuck'], [.48, 'parkourRoll_tuck'], [.62, 'leapSpot'], [.72, 'leapSpot'], [.82, 'parkourLand_compress'], [1, 'dodgeRise']],   // ① 低い前宙（層は足さない）
    gapFlip: [[0, 'dodgeReach'], [.14, 'parkourRoll_tuck'], [.46, 'parkourRoll_tuck'], [.62, 'leapSpot'], [.70, 'leapSpot'], [.80, 'parkourLand_compress'], [1, 'dodgeRise']],
  } : {}),
  // 12/25 素手の一撃：走りながらの回し蹴り。進みは strike.js の pose と合わせてある（構え 0〜0.16・当たる 0.32・振り抜き 0.62〜・走りへ 1）。
  // 12/26 大跳びの犬を、壁・箱・床から跳んで横蹴り（big-leap.js の poseAt と合わせてある：0 踏み切り・.20 足が着く・.30 離れる・.60 当たる・.70 引く・1 着地）。
  ...(LEAP_KICK ? {
    leapKick: lkClip('wall'), leapKickBox: lkClip('box', .39), leapKickFloor: lkClip('floor', .47) } : {}),
  // 12/27 滑って飛ぶ通し。進みは fling-show.js と合わせてある（滑り：入る 0〜.4・滑る .4〜.6・沈む .6〜1／飛ぶ：0 で滝口・1 で棒か床）。
  ...Object.fromEntries(RIDE.map(kind => ['ride_' + kind, RD_NAMES(kind).map((n, i) => [RD_KEYS[kind][i][0], n])])),
  ...(FLING_ON ? {
    flingLow: [[0, 'dodgeDive'], [.12, 'dodgeReach'], [.4, 'slideLow'], [.6, 'slideLow'], [1, 'dodgeCrouch']],
    flingCarve: [[0, 'dodgeCrouch'], [.4, 'slideCarve'], [.6, 'slideCarve'], [1, 'dodgeCrouch']],
    flingSurf: [[0, 'dodgeCrouch'], [.4, 'slideSurf'], [.6, 'slideSurf'], [1, 'dodgeCrouch']],
    flingFly: [[0, 'dodgeCrouch'], [.13, 'dodgeKickOff'], [.36, 'flingSwan'], [.62, 'flingSwan'], [.86, 'flingReach'], [1, 'flingReach']],
    flingDrop: [[0, 'dodgeCrouch'], [.13, 'dodgeKickOff'], [.34, 'flingSwan'], [.62, 'flingSwan'], [.84, 'leapSpot'], [1, 'leapSpot']],
    flingCork: [[0, 'dodgeLayout'], [.16, 'dodgeLayout'], [.32, 'dodgeDive'], [.66, 'dodgeDive'], [.86, 'leapSpot'], [1, 'leapSpot']],
    flingLayout: [[0, 'dodgeLayout'], [.14, 'flingSwan'], [.72, 'flingSwan'], [.88, 'leapSpot'], [1, 'leapSpot']],
    flingSky: [[0, 'dodgeCrouch'], [.05, 'dodgeKickOff'], [.17, 'flingSwan'], [.60, 'flingSwan'], [.70, 'parkourRoll_tuck'], [.84, 'parkourRoll_tuck'], [.94, 'leapSpot'], [1, 'leapSpot']],   // 旧市街の大飛び（?line=0 で前）
    flingGiant: [[0, 'dodgeLayout'], [.10, 'dodgeLayout'], [.24, 'parkourRoll_tuck'], [.70, 'parkourRoll_tuck'], [.86, 'leapSpot'], [1, 'leapSpot']],
  } : {}),
  ...(LINE_ON ? {
    // つながる道（12/27 その 4）：筒を蹴って後ろへ 1 回転し、脚を掻いて足から着く・足から滑り台へ・棒へ跳ぶ・棒を離して後ろへ 1 回転・塔の壁を蹴って前転とび・柱に手を掛けて振れる・受けて走り出す・棟の連続
    lineFar: [[0, 'dodgeCrouch'], [.04, 'dodgeKickOff'], [.12, 'dodgeLayout'], [.46, 'dodgeLayout'], [.56, 'leapStride'], [.66, 'lineStrideL'], [.76, 'leapStride'], [.86, 'leapKnees'], [.95, 'leapPrecision'], [1, 'leapPrecision']],
    lineHop: [[0, 'dodgeCrouch'], [.2, 'leapStride'], [.62, 'leapPrecision'], [1, 'slideLow']],
    lineToBar: [[0, 'dodgeCrouch'], [.16, 'leapStride'], [.42, 'lineStrideL'], [.72, 'flingReach'], [1, 'flingReach']],
    lineFlyaway: [[0, 'dodgeLayout'], [.22, 'dodgeDive'], [.62, 'dodgeLayout'], [.80, 'leapSpot'], [.92, 'leapPrecision'], [1, 'leapPrecision']],
    lineWall: [[0, 'dodgeCrouch'], [.05, 'parkourRoll_tuck'], [.14, 'parkourRoll_tuck'], [.20, 'dodgeCrouch'], [.30, 'leapStride'], [.42, 'dodgeWallPlant'], [.52, 'dodgeWallPlant'], [.58, 'dodgeWallStep'], [.68, 'dodgeHandstand'], [.84, 'dodgeHandstand'], [.93, 'dodgeLayout'], [1, 'leapStick']],
    linePoleSwing: [[0, 'dodgeCrouch'], [.10, 'dodgeKickOff'], [.24, 'leapStride'], [.40, 'linePole'], [.88, 'linePole'], [1, 'flingReach']],
    // 12/28 登る道（?east=1、層は足さない）
    eastLeap: [[0, 'dodgeCrouch'], [.08, 'dodgeKickOff'], [.2, 'leapStride'], [.33, 'lineStrideL'], [.47, 'leapStride'], [.6, 'leapPrecision'], [.68, 'leapStick'], [.76, 'dodgeKickOff'], [.9, 'flingReach'], [1, 'flingReach']],
    eastWall: [[0, 'flingReach'], [.25, 'flingSwan'], [.6, 'flingSwan'], [.86, 'lineStrideL'], [1, 'leapStride']],
    eastKick: [[0, 'dodgeKickOff'], [.14, 'dodgeKickOff'], [.3, 'parkourRoll_tuck'], [.62, 'parkourRoll_tuck'], [.82, 'leapPrecision'], [1, 'leapStick']],
    eastDrop: [[0, 'dodgeCrouch'], [.1, 'dodgeKickOff'], [.3, 'leapStride'], [.6, 'lineStrideL'], [.84, 'flingReach'], [1, 'flingReach']],
    lineAbsorb: [[0, 'leapPrecision'], [.16, 'leapStick'], [.36, 'dodgeCrouch'], [.72, 'dodgeRise'], [1, 'dodgeRise']],
    lineTumble: [[0, 'dodgeCrouch'], [.05, 'dodgeReach'], [.11, 'lineStar'], [.20, 'lineStar'], [.27, 'dodgeCrouch'], [.34, 'dodgeKickOff'], [.38, 'dodgeHandstand'], [.44, 'dodgeHandstand'], [.52, 'dodgeCrouch'], [.58, 'dodgeKickOff'], [.68, 'dodgeLayout'], [.84, 'dodgeLayout'], [.93, 'leapPrecision'], [1, 'slideLow']],
  } : {}),
  ...(KICKS_ON ? {   // 進みは wall-kicks.js の pose と合わせてある（層は足さない）
    kickOff: [[0, 'flingReach'], [.2, 'dodgeLayout'], [.5, 'leapStride'], [.8, 'leapPrecision'], [1, 'leapStick']],
    kickReach: [[0, 'dodgeCrouch'], [.12, 'dodgeKickOff'], [.36, 'leapStride'], [.72, 'leapStride'], [.9, 'leapStep'], [1, 'leapStride']],
    kickFront: [[0, 'dodgeKickOff'], [.14, 'dodgeKickOff'], [.3, 'parkourRoll_tuck'], [.62, 'parkourRoll_tuck'], [.82, 'leapPrecision'], [1, 'leapStick']],
    kickBack: [[0, 'dodgeCrouch'], [.1, 'dodgeKickOff'], [.26, 'dodgeLayout'], [.62, 'dodgeLayout'], [.82, 'leapPrecision'], [1, 'leapStick']],
    kickLeap: [[0, 'dodgeCrouch'], [.08, 'dodgeKickOff'], [.2, 'leapStride'], [.42, 'flingSwan'], [.54, 'flingReach'], [.64, 'parkourRoll_tuck'], [.86, 'parkourRoll_tuck'], [.95, 'dodgeCrouch'], [1, 'dodgeRise']],
    kickFall: [[0, 'dodgeKickOff'], [.4, 'leapStride'], [1, 'leapSpot']],
    kickLand: [[0, 'leapPrecision'], [.2, 'leapStick'], [.45, 'dodgeCrouch'], [1, 'dodgeRise']],
  } : {}),
  ...(ASCENT_ON ? {   // 進みは temple-ascent.js の CLIP と合わせてある
    ascUnder: [[0, 'dodgeCrouch'], [.12, 'dodgeKickOff'], [.20, 'flingReach'], [.32, 'ascPike'], [.62, 'ascPike'], [.72, 'ascHang'], [.86, 'leapSpot'], [.95, 'leapPrecision'], [1, 'leapStick']],
    ascSpeed: [[0, 'dodgeCrouch'], [.10, 'dodgeKickOff'], [.22, 'leapStride'], [.36, 'dodgeReach'], [.44, 'ascFlank'], [.68, 'ascFlank'], [.80, 'leapStep'], [.92, 'flingReach'], [1, 'flingReach']],
    ascCatch: [[0, 'dodgeCrouch'], [.06, 'dodgeCrouch'], [.13, 'leapStride'], [.24, 'flingReach'], [.29, 'ascHang'], [.44, 'ascPike'], [.54, 'ascHang'], [.63, 'ascHang'], [.72, 'ascKip'], [.84, 'ascPress'], [.93, 'leapStep'], [1, 'dodgeRise']],
    ascTic: [[0, 'dodgeCrouch'], [.10, 'dodgeKickOff'], [.22, 'ascTic'], [.35, 'ascTic'], [.44, 'flingReach'], [.52, 'ascCat'], [.65, 'ascCat'], [.74, 'ascPress'], [.80, 'ascFlank'], [.88, 'ascFlank'], [.96, 'leapStep'], [1, 'dodgeRise']],
  } : {}),
  ...(CROSS_ON ? {   // 進みは temple-cross.js の CLIP と合わせてある
    crsRail: [[0, 'dodgeCrouch'], [.1, 'dodgeKickOff'], [.3, 'leapStride'], [.45, 'leapStep'], [.55, 'dodgeKickOff'], [.8, 'flingReach'], [1, 'ascHang']],
    crsGrind: [[0, 'ascHang'], [.13, 'ascPike'], [.26, 'ascKip'], [.40, 'ascPress'], [.46, 'ascPress'], [.56, 'dodgeCrouch'], [.62, 'crsStand'], [.84, 'crsStand'], [.88, 'dodgeKickOff'], [.93, 'leapSpot'], [.98, 'leapPrecision'], [1, 'leapStick']],
    crsKong: [[0, 'dodgeCrouch'], [.08, 'dodgeKickOff'], [.16, 'leapStride'], [.27, 'leapStep'], [.31, 'dodgeCrouch'], [.36, 'dodgeKickOff'], [.46, 'flingReach'], [.58, 'flingReach'], [.66, 'dodgeReach'], [.72, 'crsTuck'], [.78, 'crsTuck'], [.84, 'crsShoot'], [.92, 'crsShoot'], [.97, 'leapPrecision'], [1, 'leapStick']],
    crsKane: [[0, 'dodgeCrouch'], [.05, 'dodgeKickOff'], [.13, 'flingReach'], [.3, 'ascHang'], [.5, 'ascPike'], [.8, 'ascPike'], [.9, 'leapSpot'], [1, 'flingReach']],
  } : {}),
  ...(TAKI_ON ? {   // 進みは temple-taki.js の CLIP と合わせてある
    takHashira: tkClip('hashira'), takHaneki: tkClip('haneki'), takTobi: tkClip('tobi'), takTouritsu: tkClip('touritsu'),
  } : {}),
  ...(HALL_ON ? {   // 進みは temple-hall.js の CLIP と合わせてある
    hallTourou: [[0, 'dodgeCrouch'], [.08, 'dodgeKickOff'], [.2, 'flingReach'], [.28, 'ascHang'], [.45, 'ascPike'], [.72, 'ascPike'], [.82, 'leapSpot'], [.95, 'leapPrecision'], [1, 'leapStick']],
    hallHiza: [[0, 'dodgeCrouch'], [.06, 'dodgeKickOff'], [.16, 'leapStride'], [.28, 'leapKnees'], [.34, 'hallKnee'], [.88, 'hallKnee'], [1, 'dodgeCrouch']],
    hallKake: [[0, 'leapStride'], [.18, 'hallRunL'], [.34, 'hallRunL'], [.42, 'hallRunR'], [.56, 'hallRunR'], [.66, 'dodgeKickOff'], [.85, 'flingReach'], [1, 'ascHang']],
  } : {}),
  ...(STRIKE_ON ? { strike: [[0, 'strikeWind'], [.16, 'strikeWind'], [.30, 'strikeRound'], [.60, 'strikeRound'], [.80, 'strikePass'], [1, 'dodgeRise']] } : {}),
});

// side: -1 = 右（右手・右足）、+1 = 左。[右, 左] の順に書く。
const L = (right, left) => side => (side < 0 ? right : left);
// lean：胴を前へ倒す角度（rad、負なら反る）。drop：腰から上を下げる量。knee/elbow：曲がる向きの手がかり。
const SPEC = {
  // A 壁キックの2歩め：右足を壁（前の高い所）に突き、左膝を胸へ。体は壁から反り、両腕は振り上げ。
  dodgeWallStep: { lean: -.42, drop: .02, hand: L([-.34, 2.62, .12], [.34, 2.55, .2]), foot: L([-.2, .78, .58], [.22, .86, .3]), elbow: L([-1, .2, -.4], [1, .2, -.4]) },
  // 頭を踏む：右足を真下へ伸ばし、左膝を高く。腕は上へ広げる。
  dodgeStomp: { lean: .12, drop: 0, hand: L([-.62, 2.42, .08], [.62, 2.42, .08]), foot: L([-.17, .06, .1], [.22, .98, .36]), elbow: L([-1, .3, -.3], [1, .3, -.3]) },
  // 伸身：体を一直線に少し反らせ、脚はそろえて伸ばし、腕は横へ大きく開く。
  dodgeLayout: { lean: -.08, drop: 0, hand: L([-1.0, 1.98, -.02], [1.0, 1.98, -.02]), foot: L([-.11, .1, -.3], [.11, .1, -.3]), elbow: L([-.2, 1, -.4], [.2, 1, -.4]) },
  // 倒立越えの踏み込み：前へ倒れ込み、両腕を前へ伸ばす。右足は後ろ、左足は前で曲げる。
  dodgeReach: { lean: .5, drop: .1, hand: L([-.3, 1.62, 1.02], [.3, 1.62, 1.02]), foot: L([-.22, .12, -.38], [.23, .22, .36]), elbow: L([-1, -.2, .2], [1, -.2, .2]) },
  // 倒立：両腕を頭の上へまっすぐ伸ばし、脚は前後に開く（逆さにするのは実行時の回転）。
  dodgeHandstand: { lean: 0, drop: 0, hand: L([-.3, 2.74, .06], [.3, 2.74, .06]), foot: L([-.17, .42, .72], [.17, .42, -.72]), elbow: L([-1, 0, -.3], [1, 0, -.3]) },
  // B 蹴り：右足を前へ水平に伸ばし、上体は反る。腕は後ろへ振って釣り合いを取る。
  dodgeKick: { lean: -.5, drop: .04, hand: L([-.5, 1.6, -.42], [.52, 1.66, -.32]), foot: L([-.14, 1.16, 1.04], [.2, .14, -.1]), elbow: L([-1, -.3, .3], [1, -.3, .3]) },
  // B 宙返りの開脚：脚を前後に大きく開き、腕は横へ。
  dodgeSplit: { lean: -.15, drop: 0, hand: L([-.92, 1.9, .02], [.92, 1.9, .02]), foot: L([-.15, .58, .92], [.15, .58, -.92]), elbow: L([-.2, 1, -.4], [.2, 1, -.4]) },
  // 飛び込み：両腕を頭の先へ伸ばし、脚はそろえて後ろへ伸ばす（前へ倒すのは実行時の回転）。
  dodgeDive: { lean: -.1, drop: 0, hand: L([-.24, 2.72, .28], [.24, 2.72, .28]), foot: L([-.11, .1, -.26], [.11, .1, -.26]), elbow: L([-1, 0, -.3], [1, 0, -.3]) },
  // A 壁の1歩め：右足を壁の低い所に突き、体はまだ立ち気味。腕は振り上げ始め。
  dodgeWallPlant: { lean: -.2, drop: .05, hand: L([-.42, 2.05, .3], [.42, 1.95, -.2]), foot: L([-.2, .42, .55], [.22, .12, -.2]), elbow: L([-1, -.1, -.3], [1, -.1, -.3]) },
  // A 蹴り離し：両足で壁を蹴り、体を反らせて腕は頭の後ろへ大きく振る。
  dodgeKickOff: { lean: -.75, drop: 0, hand: L([-.32, 2.6, -.45], [.32, 2.6, -.45]), foot: L([-.13, .2, .4], [.13, .3, .45]), elbow: L([-1, .2, .3], [1, .2, .3]) },
  // 囲まれの溜め：深くしゃがみ、腕を後ろへ引く。
  dodgeCrouch: { lean: .45, drop: .45, hand: L([-.45, 1.0, -.55], [.45, 1.0, -.55]), foot: L([-.22, .12, .1], [.22, .12, .1]), elbow: L([-1, .2, .3], [1, .2, .3]) },
  // 倒立越えの抜け：腕で突き放し、腰を折って脚を前へ振り下ろす。
  dodgePike: { lean: .9, drop: .15, hand: L([-.32, 2.05, 1.0], [.32, 2.05, 1.0]), foot: L([-.13, .75, .95], [.13, .75, .95]), elbow: L([-1, 0, -.2], [1, 0, -.2]) },
  // B 蹴りの溜め：右膝を胸へ引き付け、上体は少し反る。腕は構え。
  dodgeChamber: { lean: -.25, drop: .02, hand: L([-.4, 1.7, .35], [.42, 1.75, .25]), foot: L([-.18, .95, .35], [.2, .14, -.08]), elbow: L([-1, -.4, .2], [1, -.4, .2]) },
  // 前転からの立ち上がり：右足を前へ踏み出し、左膝を後ろでつき気味。腕は走りへ。
  dodgeRise: { lean: .55, drop: .38, hand: L([-.4, 1.35, .45], [.45, 1.3, -.35]), foot: L([-.22, .12, .4], [.22, .2, -.48]), elbow: L([-1, -.2, .2], [1, -.2, .2]) },
  // 跳び箱（12/24）：両手を前の下へつき、上体を前へ倒して、脚を左右へ大きく開く。
  leapStraddle: { lean: .85, drop: 0, hand: L([-.2, .72, .66], [.2, .72, .66]), foot: L([-.95, 1.0, .4], [.95, 1.0, .4]), elbow: L([-1, .1, -.2], [1, .1, -.2]) },
  // 跳び移りの決め技（12/24、gap-trick.js）
  // ① 大股（短い隙間だけ。ふだんの①は低い前宙 gapTuck）：右脚を前へ伸ばし、左脚は後ろ。腕は左を前の上・右を後ろへ、横に大きく広げる（プレイ中のカメラは真後ろなので、脚の開きだけだとふつうのジャンプに見える）。
  leapStride: { lean: .22, drop: 0, hand: L([-.95, 1.72, -.42], [.88, 2.2, .46]), foot: L([-.26, .84, .98], [.3, .8, -.94]), elbow: L([-.4, -1, -.3], [.3, -1, .2]) },
  // ① 着く一歩：右足を前の下へ下ろし、左脚は後ろでたたむ（そのまま走り出せる形）。
  leapStep: { lean: .3, drop: .06, hand: L([-.5, 1.4, -.3], [.4, 1.6, .5]), foot: L([-.2, .14, .42], [.22, .62, -.62]), elbow: L([-1, -.3, -.2], [1, -.3, .1]) },
  // ③ 抱え上げ：両膝を胸へ、両腕を前上へ振り上げる。
  leapKnees: { lean: .15, drop: 0, hand: L([-.3, 2.5, .4], [.3, 2.5, .4]), foot: L([-.16, .82, .3], [.16, .82, .3]), elbow: L([-1, 0, -.3], [1, 0, -.3]) },
  // ③ 着地へ伸ばす：両足をそろえて前下へ、腕は前へ。
  leapPrecision: { lean: .55, drop: .05, hand: L([-.3, 1.5, .95], [.3, 1.5, .95]), foot: L([-.12, .46, .74], [.12, .46, .74]), elbow: L([-1, -.3, 0], [1, -.3, 0]) },
  // ③ 着いた形：つま先で深く沈み、腕は前で釣り合い。
  leapStick: { lean: .6, drop: .5, hand: L([-.3, 1.1, .7], [.3, 1.1, .7]), foot: L([-.16, .12, .14], [.16, .12, .14]), elbow: L([-1, -.2, 0], [1, -.2, 0]) },
  // ④ 開き：足を下へ伸ばし、腕は上へ広げる（着く所を見る形）。
  leapSpot: { lean: -.12, drop: 0, hand: L([-.5, 2.42, .3], [.5, 2.42, .3]), foot: L([-.14, .2, .3], [.14, .3, .12]), elbow: L([-.3, 1, -.3], [.3, 1, -.3]) },
  // 素手の一撃（12/25、strike.js）。後ろからのカメラで脚が見えるように、前へ突くのではなく、体の横へ高く伸ばして体ごと回す。
  // 構え：腰を落とし、右脚を後ろ横へ引いて膝をたたむ。左腕は前の上、右腕は後ろ。
  strikeWind: { lean: .32, drop: .16, hand: L([-.62, 1.5, -.38], [.4, 1.98, .55]), foot: L([-.5, .62, -.42], [.18, .12, .16]), elbow: L([-1, .1, -.3], [1, -.3, .1]) },
  // 伸び：右脚を真横へ、腰より高く伸ばし切る。軸の左脚は下でたたむ（宙に浮いている）。左腕は上へ、右腕は下の後ろへ振る。
  strikeRound: { lean: -.12, drop: .02, hand: L([-.34, 1.36, .30], [.16, 1.98, .46]), foot: L([-1.22, 1.62, .16], [.14, .4, -.34]), elbow: L([-.7, -.8, -.3], [.5, -1, -.1]) },
  // 振り抜き：膝がたたまれて、足が前へ下りる。
  strikePass: { lean: .2, drop: .1, hand: L([-.36, 1.55, .44], [.34, 1.6, .30]), foot: L([-.62, .72, .46], [.18, .2, -.14]), elbow: L([-1, -.3, .1], [1, -.2, -.2]) },
  // 12/27 滑って飛ぶ通し（fling-show.js）
  // 低く滑る：背中を倒し、右足を前へ伸ばして左膝を立てる。右手は後ろの面をなで、左腕は前へ。
  slideLow: { lean: -1.0, drop: .96, hand: L([-.86, .22, -.78], [.86, 1.5, .1]), foot: L([-.14, .3, 1.28], [.26, .12, .3]), elbow: L([-1, .4, -.2], [1, -.2, .1]) },
  // 半身で滑る：足を大きく開いて深く沈み、右手を水につける。左腕は上へ伸ばす。体は fling-show.js が横へ向ける。
  slideCarve: { lean: .42, drop: .72, hand: L([-1.02, .32, .22], [.86, 1.98, .08]), foot: L([-.5, .12, .16], [.84, .12, .02]), elbow: L([-.6, .8, .1], [.5, .8, -.2]) },
  // 立ったまま滑る：横向きで膝をゆるめ、両腕を広げて釣り合いを取る。
  slideSurf: { lean: .22, drop: .4, hand: L([-1.02, 1.72, .22], [.98, 1.9, -.12]), foot: L([-.6, .12, .1], [.62, .12, -.02]), elbow: L([-.2, -1, -.1], [.2, -1, -.2]) },
  // 反って飛ぶ：胸を張り、両腕を後ろの上へ大きく開き、脚は後ろへそろえて流す。
  flingSwan: { lean: -.34, drop: 0, hand: L([-1.2, 2.2, -.46], [1.2, 2.2, -.46]), foot: L([-.17, .5, -.86], [.17, .42, -.8]), elbow: L([-.3, -.4, -1], [.3, -.4, -1]) },
  // 12/27 側転の大の字（line-moves.js）：両腕を斜め上へ、両脚を横へ大きく開く。後ろからのカメラで回りが見える形。
  lineStar: { lean: 0, drop: 0, hand: L([-.84, 2.5, .02], [.84, 2.5, .02]), foot: L([-.80, .40, .02], [.80, .40, .02]), elbow: L([-.4, .6, -.6], [.4, .6, -.6]) },
  // 12/27 柱に掴まって回る：両手で頭の先の柱を握り（上下に手をずらす）、体はまっすぐ、脚を開いて振る。
  // 空中で脚を前後に掻く（leapStride の左右反対）・左の柱に両手を掛けて脚を外へ振る
  lineStrideL: { lean: .22, drop: 0, hand: L([-.88, 2.2, .46], [.95, 1.72, -.42]), foot: L([-.3, .8, -.94], [.26, .84, .98]), elbow: L([-.3, -1, .2], [.4, -1, -.3]) },
  linePole: { lean: .06, drop: 0, hand: L([.62, 2.06, .30], [.86, 1.80, .10]), foot: L([-.95, .42, .30], [-.52, .26, .42]), elbow: L([-.4, -.6, 1], [.4, -1, .2]) },
  // 棒へ手を伸ばす：両腕を前の上へ、脚は後ろへ流す。
  flingReach: { lean: .18, drop: 0, hand: L([-.24, 2.6, .52], [.24, 2.6, .52]), foot: L([-.14, .34, -.62], [.16, .62, -.82]), elbow: L([-1, 0, -.2], [1, 0, -.2]) },
  // 12/28 塔へ登る道（temple-ascent.js）
  // ぶら下がる：両腕を頭の上へ伸ばし切り、脚はそろえてわずかに後ろへ。
  ascHang: { lean: .02, drop: 0, hand: L([-.24, 2.74, .06], [.24, 2.74, .06]), foot: L([-.12, .14, -.20], [.14, .20, -.34]), elbow: L([-1, 0, -.3], [1, 0, -.3]) },
  // 脚を前へ振り出す：腕は頭の上のまま、膝をゆるめて両脚を前の上へ。
  ascPike: { lean: -.06, drop: 0, hand: L([-.26, 2.72, .10], [.26, 2.72, .10]), foot: L([-.12, .72, .98], [.13, .60, 1.04]), elbow: L([-1, 0, -.3], [1, 0, -.3]) },
  // 蹴上がり：脚を手のそばまで振り上げ、腰を深く折る。
  ascKip: { lean: .34, drop: 0, hand: L([-.28, 2.50, .72], [.28, 2.50, .72]), foot: L([-.12, 1.50, 1.12], [.13, 1.40, 1.16]), elbow: L([-1, 0, -.2], [1, 0, -.2]) },
  // 押し上がる：両腕を体の前の下へ突っ張り、脚は後ろへ伸ばす（縁の上に腰が出た形）。
  ascPress: { lean: .52, drop: 0, hand: L([-.34, 1.10, .62], [.34, 1.10, .62]), foot: L([-.13, .22, -.34], [.15, .34, -.50]), elbow: L([-1, .1, -.5], [1, .1, -.5]) },
  // 片手越え：左手を前の下につき、両脚をそろえて右の横へ流す。右腕は上へ開いて釣り合いを取る。
  ascFlank: { lean: .30, drop: 0, hand: L([-.70, 2.26, .34], [.52, .98, .42]), foot: L([-1.02, .82, .30], [-.80, .62, .10]), elbow: L([-1, -.3, -.2], [1, .1, -.4]) },
  // 壁に張りつく：両手は頭の前の上の縁、両足は膝を曲げて前の壁に。
  ascCat: { lean: .10, drop: .06, hand: L([-.28, 2.50, .52], [.28, 2.50, .52]), foot: L([-.20, .66, .56], [.21, .48, .54]), elbow: L([-1, -.3, -.2], [1, -.3, -.2]) },
  // 壁を横に蹴る：右足を真横の壁へ突き、左膝を引き上げる。腕は左の上へ振る。
  ascTic: { lean: .14, drop: .02, hand: L([-.52, 1.96, .50], [.62, 2.46, .22]), foot: L([-.74, .52, .06], [.20, .90, .46]), elbow: L([-1, -.4, .1], [1, .1, -.3]) },
  // 12/28 境内を横切る道（temple-cross.js）
  // 綱の上に横向きで立つ：足は綱の線に前後（体の左右）にそろえ、膝を深く、両腕は綱の向きへ広げて釣り合いを取る。
  crsStand: { lean: .20, drop: .30, hand: L([-1.10, 1.96, .02], [1.06, 1.62, .06]), foot: L([-.42, .06, 0], [.46, .06, 0]), elbow: L([-.2, -1, -.2], [.2, -1, -.2]) },
  // 両手で突く：腕を胸の下へ突っ張り、膝を胸へ抱え込む（この後、脚が腕の間を抜ける）。
  crsTuck: { lean: .62, drop: 0, hand: L([-.40, .98, .92], [.40, .98, .92]), foot: L([-.13, .66, .02], [.14, .60, -.06]), elbow: L([-1, .2, -.2], [1, .2, -.2]) },
  // 脚を抜く：両脚をそろえて前へ放り、両手は腰の脇の後ろで突き放す。
  crsShoot: { lean: -.12, drop: 0, hand: L([-.56, .98, -.34], [.56, .98, -.34]), foot: L([-.12, .74, .96], [.13, .66, 1.02]), elbow: L([-.4, .1, -1], [.4, .1, -1]) },
  // 12/28 滝をさかのぼる道（temple-taki.js）
  // 12/28 堂の中を抜ける道（temple-hall.js）
  // 片膝で滑り込む：左膝を後ろに落とし、右足を前へ長く踏み出す。左手は体の後ろの床をなで、右腕は前へ。
  hallKnee: { lean: .34, drop: .66, hand: L([-.62, .30, -.34], [.50, 1.24, .62]), foot: L([-.20, .12, -.62], [.22, .12, .72]), elbow: L([-1, .3, -.4], [1, -.2, .2]) },
  // 壁を駆け上がる：片足を前の壁へ高く、もう片方は蹴り切って下へ。腕は走りの振り。
  hallRunL: { lean: .10, drop: 0, hand: L([-.34, 1.30, .46], [.36, 2.24, .44]), foot: L([-.13, .86, .52], [.15, .10, .20]), elbow: L([-1, -.5, -.3], [1, -.3, -.2]) },
  hallRunR: { lean: .10, drop: 0, hand: L([-.36, 2.24, .44], [.34, 1.30, .46]), foot: L([-.15, .10, .20], [.13, .86, .52]), elbow: L([-1, -.3, -.2], [1, -.5, -.3]) },
  // 三点着地：腰を落とし、右膝を後ろで地面近くに、左足は前で踏む。右手は地面、左腕は後ろへ。
  dodgeLand3: { lean: .7, drop: .72, hand: L([-.36, .2, .5], [.58, .9, -.5]), foot: L([-.22, .12, -.5], [.26, .12, .36]), elbow: L([-1, .4, -.2], [1, 0, .4]) },
};

export function dodgePose(name) {
  const s = SPEC[name] || lkSpec(name) || rdSpec(name);
  if (!s) throw new Error('unknown dodge pose ' + name);
  const { lean, drop, twist = 0 } = s;
  const torso = p0 => {
    let p = p0; if (twist) { const a = twist * smooth(1.08, 1.75, p[1]), c = Math.cos(a), q = Math.sin(a), x = p[0], z = p[2] + .045; p = [x * c + z * q, p[1], -x * q + z * c - .045]; }   // 胸のひねり（腰は残る）
    const weight = smooth(1.05, 1.7, p[1]);
    const y = p[1] - 1.26, z = p[2] + .045;
    return [p[0], mix(p[1], 1.26 + y * Math.cos(lean) - z * Math.sin(lean), weight) - drop,
      mix(p[2], -.045 + y * Math.sin(lean) + z * Math.cos(lean), weight)];
  };
  const arms = {}, legs = {}, hands = {};
  for (const side of [-1, 1]) {
    const shoulder = [side * .28, 1.94, -.075], elbow = [side * .43, 1.55, -.105], hand = [side * .52495, 1.19165, -.0644];
    const shoulderTarget = torso(shoulder);
    const ik = solveLimb(shoulderTarget, s.hand(side), length(sub(elbow, shoulder)), length(sub(hand, elbow)), s.elbow(side));
    hands[side < 0 ? 'right' : 'left'] = ik.end;
    arms[side] = { upper: boneMap(shoulder, elbow, shoulderTarget, ik.joint), lower: boneMap(elbow, hand, ik.joint, ik.end) };
    const hip = [side * .17, 1.23, -.025], knee = [side * .23, .65, -.09], ankle = [side * .24, .12, -.04];
    const hipTarget = torso(hip);
    const legIK = solveLimb(hipTarget, s.foot(side), length(sub(knee, hip)), length(sub(ankle, knee)), [0, .1, 1]);
    legs[side] = { upper: boneMap(hip, knee, hipTarget, legIK.joint), lower: boneMap(knee, ankle, legIK.joint, legIK.end), foot: legIK.end };
  }
  return { hands, feet: { right: legs[-1].foot, left: legs[1].foot },
    vertex(p, armWeight) {
      const side = p[0] < 0 ? -1 : 1, arm = arms[side], leg = legs[side];
      const a = lerp(arm.upper(p), arm.lower(p), 1 - smooth(1.48, 1.67, p[1]));
      let l = lerp(leg.upper(p), leg.lower(p), 1 - smooth(.55, .77, p[1]));
      if (Math.abs(p[0]) < .1) {
        const other = legs[-side], q = lerp(other.upper(p), other.lower(p), 1 - smooth(.55, .77, p[1]));
        l = side < 0 ? lerp(l, q, smooth(-.1, .1, p[0])) : lerp(q, l, smooth(-.1, .1, p[0]));
      }
      const body = lerp(torso(p), l, 1 - smooth(1.12, 1.42, p[1]));
      return lerp(body, a, armWeight);
    } };
}

// 足してよい端末か（7 章）。MAX_ARRAY_TEXTURE_LAYERS が 256 + 足す数 以上、頂点の uniform にも余裕があること。
// query：?dodgePoses=0|1、?layerCap=N（上限 N の端末を装う。検査用）。
// 12/08（仮値、設計書 23 章）：既定を有効にした（層の上限が足りる端末だけ）。前は iPhone 実機の測定が済むまで無効で、公開版では
// 技が体の回転だけ（手足の形・頭を踏む足・肩に着く手が出ない）だった。iPhone の測定（12 章の測り方）で 1.5 ms を超えて遅ければ、ここを無効に戻す。
export function dodgePosesAllowed(gl, search = '', base = 256) {
  const q = new URLSearchParams(search);
  const want = q.get('dodgePoses') ?? '1';
  if (want !== '1') return { on: false, reason: want === '0' ? 'off' : 'default-off' };
  if (!gl) return { on: false, reason: 'no-gl' };
  const need = base + DODGE_POSES.length;
  let layers = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) | 0;
  if (q.has('layerCap')) layers = Math.min(layers, +q.get('layerCap') | 0);
  const uniforms = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) | 0;
  if (layers < need) return { on: false, reason: 'layers', layers, need };
  if (uniforms < need + 128) return { on: false, reason: 'uniforms', uniforms, need };
  return { on: true, layers, need };
}
