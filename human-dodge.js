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
const STRIKE_ON = !!globalThis.SKY_STRIKE?.on;        // 素手の一撃（strike.js、?strike=1）
// 足す順（この順で層に積む）。STEP 3 で各技の再生に使う。
export const DODGE_POSES = Object.freeze(['dodgeWallStep', 'dodgeStomp', 'dodgeLayout', 'dodgeReach', 'dodgeHandstand',
  'dodgeKick', 'dodgeSplit', 'dodgeDive', 'dodgeLand3',
  // 12/06 STEP 3：1つの技に 3〜5 姿勢（予備動作 → 決め → 抜け）にするための間の姿勢。
  'dodgeWallPlant', 'dodgeKickOff', 'dodgeCrouch', 'dodgePike', 'dodgeChamber', 'dodgeRise',
  // 12/24 乗り越えの技（flow-vault.js）：跳び箱の開脚。技が有効なときだけ層を 1 つ足す（切の端末の層の数は変えない）。
  ...(LEAP_TRIAL ? ['leapStraddle'] : []),
  // 12/24 跳び移りの決め技（gap-trick.js、`?gapTrick=0` で前）。
  ...(GAP_ON ? ['leapStride', 'leapStep', 'leapKnees', 'leapPrecision', 'leapStick', 'leapSpot'] : []),
  // 12/25 素手の一撃（strike.js、試作）：構え・回し蹴りの伸び・振り抜き。
  ...(STRIKE_ON ? ['strikeWind', 'strikeRound', 'strikePass'] : []),
  ...(LEAP_KICK ? ['lkJump', 'lkPlant', 'lkPush', 'lkStep', 'lkTurn', 'lkChamber', 'lkKick', 'lkRecoil', 'lkFall'] : [])]);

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
    leapKick: [[0, 'lkJump'], [.15, 'lkPlant'], [.22, 'lkPlant'], [.30, 'lkPush'], [.41, 'lkTurn'], [.51, 'lkChamber'], [.59, 'lkKick'], [.66, 'lkKick'], [.76, 'lkRecoil'], [.90, 'lkFall'], [1, 'parkourLand_compress']],
    leapKickBox: [[0, 'lkJump'], [.17, 'lkStep'], [.24, 'lkStep'], [.31, 'lkPush'], [.41, 'lkTurn'], [.51, 'lkChamber'], [.59, 'lkKick'], [.66, 'lkKick'], [.76, 'lkRecoil'], [.90, 'lkFall'], [1, 'parkourLand_compress']],
    leapKickFloor: [[0, 'parkourLand_compress'], [.18, 'parkourLand_compress'], [.32, 'lkJump'], [.48, 'lkChamber'], [.59, 'lkKick'], [.66, 'lkKick'], [.76, 'lkRecoil'], [.90, 'lkFall'], [1, 'parkourLand_compress']] } : {}),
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
  // 大跳びへの返り討ち（12/26 その 2、big-leap.js）。壁を前（+Z）にして踏み切り → 壁に足 → 押して離れる → 宙で振り返る → 膝を引く → 横へ蹴る → 引く → 落ちる
  lkJump: { lean: .16, drop: 0, hand: L([-.46, 1.36, -.42], [.38, 2.02, .52]), foot: L([-.17, .74, .46], [.17, .14, -.40]), elbow: L([-1, -.3, .1], [1, -.3, -.1]) },
  lkPlant: { lean: .06, drop: .06, hand: L([-.55, 1.5, -.42], [.36, 2.2, .46]), foot: L([-.16, .72, .66], [.18, .16, -.34]), elbow: L([-1, -.3, .1], [1, -.3, -.1]) },
  lkPush: { lean: -.16, drop: 0, hand: L([-.62, 2.2, .18], [.60, 2.36, .10]), foot: L([-.16, .38, .80], [.19, .76, .36]), elbow: L([-1, .1, -.3], [1, .1, -.3]) },
  // 箱の上：右足で踏み、左膝を上げる
  lkStep: { lean: .2, drop: .1, hand: L([-.5, 1.5, -.45], [.4, 1.98, .5]), foot: L([-.15, .12, .08], [.19, .62, .22]), elbow: L([-1, -.3, .1], [1, -.3, -.1]) },
  // 振り返り：両腕を大きく開き、両膝を軽くたたむ
  lkTurn: { lean: .04, drop: 0, hand: L([-1.0, 1.84, .10], [.98, 1.98, -.06]), foot: L([-.24, .56, .06], [.19, .32, -.22]), elbow: L([-.3, -1, -.3], [.3, -1, -.3]) },
  // 溜め：右膝を横の上へ引き付ける。左脚はたたんで後ろ
  lkChamber: { lean: .02, drop: .02, hand: L([-.52, 1.72, .30], [.50, 1.86, .30]), foot: L([-.50, 1.06, .04], [.19, .40, -.26]), elbow: L([-1, -.5, .1], [1, -.5, .1]) },
  // 蹴り：右脚を真横へまっすぐ。左脚はたたんだまま、右腕は脚に沿わせ、左腕は後ろへ開く
  lkKick: { lean: -.02, drop: .02, hand: L([-.66, 1.52, .16], [.86, 1.96, -.16]), foot: L([-1.18, 1.20, .02], [.20, .40, -.30]), elbow: L([-.6, -.9, .2], [.4, -1, -.1]) },
  lkRecoil: { lean: .08, drop: .02, hand: L([-.70, 1.60, .28], [.80, 1.82, .02]), foot: L([-.58, .74, .12], [.19, .30, -.20]), elbow: L([-.8, -.7, .1], [.6, -.9, 0]) },
  lkFall: { lean: .14, drop: .02, hand: L([-.80, 1.70, .20], [.80, 1.74, .16]), foot: L([-.22, .18, .24], [.20, .22, -.12]), elbow: L([-.5, -1, -.1], [.5, -1, -.1]) },
  // 三点着地：腰を落とし、右膝を後ろで地面近くに、左足は前で踏む。右手は地面、左腕は後ろへ。
  dodgeLand3: { lean: .7, drop: .72, hand: L([-.36, .2, .5], [.58, .9, -.5]), foot: L([-.22, .12, -.5], [.26, .12, .36]), elbow: L([-1, .4, -.2], [1, 0, .4]) },
};

export function dodgePose(name) {
  const s = SPEC[name];
  if (!s) throw new Error('unknown dodge pose ' + name);
  const { lean, drop } = s;
  const torso = p => {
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
