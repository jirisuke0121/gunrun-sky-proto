// 追手のよろけ・転びを、骨を曲げて作る（2026-12-07、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md の 19 章）。
// 本人「ゾンビの倒れ方、よろけ方が不自然」。前は体を丸ごと 1 本の棒として傾けていた（dodge-show.js の shape）：膝・腰・腕が曲がらず、
// 木が倒れるように倒れ、板が立つように起きた。モデルに「転ぶ」「起き上がる」の動きは無い（Unity ゾンビは のけぞり、町の人は 走り を
// 流している）ので、ここで姿勢を作る：
//   前へ（飛びかかって空振り）：つかみかかる → たたらを踏む → 手と膝をつく（四つんばい／片膝／腹ばいの 3 通り）→ 片膝を立てて起きる
//   後ろへ（蹴られる・肩を押される・壁にぶつかる）：のけぞってよろける → 尻もち（手を後ろにつく）→ 前へ体を起こして立つ
//   踏まれる：その場でしゃがみ込み → 両膝 → 手をつく → 起きる
// 作り方：腰の位置と上体の傾きを決め、体の根を動かす。足首・手首は世界の点へ 2 本の骨で届かせる（character-look.js のはしごと同じ）。
// 床に置いた手足は床から動かない。骨の名前は Unity の骨格（Base Human*）と町の人（mixamorig*）の両方。
// 犬は骨格が別なので、横倒しに転がって起きる（体ごとの回転。前は鼻で逆立ちしていた）。
// 12/08 から、噛みつきの溜め（WINDUP・windupAt。合図の 1 体だけ）も同じ作りで描く。
// 見た目だけ：追手の位置・向き・当たり判定・乱数・スコアには触らない（乱数は自前）。
// 数字の単位：長さは腰の高さ H（立ち姿、約 0.95 m）の倍、角度は rad。x は体の正面へ、y は床から。

const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// 姿勢。phi 上体の前傾（負は後ろ）／b 腰の高さ／a 腰の前後／roll 横への傾き／head 顔を上げる／
// fx,fy 足首（左・右。床の上の位置。x は追手の位置から）／k 膝の向き（0 前・1.57 上・-1.57 下）／step 足踏みの大きさ／
// hx,hy 手（肩から前・上）／plant 手を床につく割合／px,pl 床の手の位置（前・横）／eb 肘の向き（0 後ろ下・1 横）。
const P = (o = {}) => Object.freeze(Object.assign({ phi: 0, b: 1, a: 0, roll: 0, head: 0, fLx: 0, fLy: .09, fRx: 0, fRy: .09, kL: .5, kR: .5, step: 0,
  hLx: .12, hLy: -.5, hRx: .12, hRy: -.5, plant: 0, px: .5, pl: .2, eb: 0, twist: 0 }, o));
export const POSES = Object.freeze({
  // 前へ
  grab: P({ phi: .42, b: .95, a: .1, step: 1, hLx: .62, hLy: .02, hRx: .58, hRy: -.06, head: .3 }),                 // つかみかかる（腕を前へ）
  tip: P({ phi: .98, b: .74, a: .32, step: .8, hLx: .5, hLy: -.34, hRx: .46, hRy: -.42, head: .5, fLx: .06, fRx: -.1 }),     // つんのめる
  fours: P({ phi: 1.34, b: .48, a: .22, fLx: -.3, fLy: .1, fRx: -.24, fRy: .1, kL: -.9, kR: -.9, plant: 1, px: .86, pl: .19, head: .75, eb: .25 }),   // 四つんばい
  knee: P({ phi: 1.12, b: .55, a: .2, roll: .1, fLx: -.3, fLy: .1, fRx: .42, fRy: .09, kL: -.9, kR: .95, plant: 1, px: .84, pl: .2, head: .7, eb: .25 }),   // 片膝と両手
  sprawl: P({ phi: 1.47, b: .19, a: .3, fLx: -.62, fLy: .09, fRx: -.56, fRy: .09, kL: -1.2, kR: -1.2, plant: 1, px: .98, pl: .3, head: .55, eb: 1 }),   // 腹ばい（腕は前）
  push: P({ phi: 1.2, b: .46, a: .2, fLx: -.32, fLy: .1, fRx: -.26, fRy: .1, kL: -.9, kR: -.9, plant: 1, px: .84, pl: .22, head: .8, eb: .5 }),      // 腹ばいから腕で押し上げる
  crouch: P({ phi: .72, b: .6, a: .06, fLx: -.26, fLy: .12, fRx: .3, fRy: .09, kL: -.4, kR: 1, hLx: .2, hLy: -.46, hRx: .3, hRy: -.36, head: .5 }),    // 片足を立てる
  rise: P({ phi: .2, b: .96, a: 0, fLx: -.04, fRx: .08, hLx: .16, hLy: -.5, hRx: .18, hRy: -.5, head: .1 }),               // 立ち上がる
  // 後ろへ
  reel: P({ phi: -.3, b: .9, a: -.18, step: -1, hLx: .3, hLy: .2, hRx: .22, hRy: .3, head: -.25 }),                      // のけぞって後ずさる
  reel2: P({ phi: -.42, b: .68, a: -.36, step: -.6, hLx: .1, hLy: -.1, hRx: 0, hRy: -.2, head: -.1, fLx: .06, fRx: .2 }),
  sit: P({ phi: -.5, b: .15, a: -.5, fLx: .12, fLy: .09, fRx: .24, fRy: .09, kL: 1.45, kR: 1.3, plant: 1, px: -.86, pl: .3, head: -.7, eb: 0 }),   // 尻もち（手は後ろ）
  sitUp: P({ phi: .25, b: .22, a: -.4, fLx: .0, fLy: .09, fRx: .12, fRy: .09, kL: 1.5, kR: 1.4, hLx: .34, hLy: -.2, hRx: .3, hRy: -.26, head: -.1 }),   // 体を起こす
  squat: P({ phi: .7, b: .5, a: -.1, fLx: -.04, fLy: .09, fRx: .14, fRy: .09, kL: 1.1, kR: 1.1, hLx: .3, hLy: -.38, hRx: .28, hRy: -.42, head: .4 }),   // 足の上へ
  // 蹴り上げられる（12/11、設計書 28 章）：顎が跳ね上がる → 足が床を離れて浮く → 背中から落ちる。b が 1 より大きい＝腰が立ち姿より上。
  kicked: P({ phi: -.55, b: 1.06, a: -.08, head: -1.1, fLx: .08, fLy: .1, fRx: .2, fRy: .16, kL: .9, kR: 1.0, hLx: .3, hLy: .3, hRx: .24, hRy: .42 }),
  aloft: P({ phi: -1.15, b: 1.24, a: -.42, head: -.7, fLx: .3, fLy: .42, fRx: .46, fRy: .56, kL: 1.3, kR: 1.2, hLx: .1, hLy: .42, hRx: 0, hRy: .52, eb: .6 }),
  aloftF: P({ phi: 1.15, b: 1.22, a: .4, head: -.3, fLx: -.34, fLy: .44, fRx: -.5, fRy: .58, kL: -1.2, kR: -1.1, hLx: .6, hLy: .1, hRx: .56, hRy: 0 }),   // 後ろから蹴られて前へ浮く
  // 回し蹴りで飛ぶ形の違い（12/26、strike.js の vary）：1＝腹を蹴られて「く」の字に折れる・2＝横へ振られて手足が開く。
  folded: P({ phi: .62, b: 1.12, a: -.5, head: .5, fLx: .52, fLy: .34, fRx: .62, fRy: .22, kL: .7, kR: .6, hLx: .66, hLy: -.12, hRx: .72, hRy: -.02 }),
  whirl: P({ phi: -.5, b: 1.18, a: -.3, roll: .95, twist: .9, head: -.4, fLx: -.3, fLy: .5, fRx: .34, fRy: .3, kL: -.6, kR: .9, hLx: -.1, hLy: .34, hRx: .6, hRy: .1, eb: 1 }),
  flat: P({ phi: -1.42, b: .14, a: -.85, head: -.15, fLx: .12, fLy: .1, fRx: -.18, fRy: .1, kL: 1.2, kR: 1.45, plant: 1, px: -1.3, pl: .5, eb: 1 }),   // あお向け
  slam: P({ phi: .3, b: .97, a: .12, hLx: .34, hLy: .26, hRx: .3, hRy: .34, head: -.3, step: .3 }),                      // 壁に当たる
  // その場で
  duck: P({ phi: .16, b: .72, a: 0, fLx: .06, fRx: -.06, kL: .7, kR: .7, hLx: .2, hLy: -.3, hRx: .2, hRy: -.3, head: -.2 }),       // 肩を押されて沈む（腰 0.28 H）
  squash: P({ phi: .3, b: .52, a: 0, fLx: .1, fRx: -.08, kL: .8, kR: .8, hLx: .26, hLy: -.3, hRx: .24, hRy: -.34, head: -.5 }),    // 頭を踏まれて沈む
  kneel: P({ phi: .5, b: .5, a: .06, fLx: -.36, fLy: .1, fRx: -.3, fRy: .1, kL: -.7, kR: -.7, hLx: .3, hLy: -.4, hRx: .28, hRy: -.44, head: .1 }),   // 両膝をつく
});
const FIELDS = Object.keys(POSES.grab);

// 反応の種類と向きから、時間割（[秒, 姿勢の名前]）を作る。dur はよろけの長さ。variant は 0〜1 の乱数 3 つ（形・速さ・左右）。
// 噛みつきの溜め（12/08、設計書 21.7。parry.js の合図と同じ時間）：噛む前に、膝を曲げて沈み、両腕を前上へ上げる（溜め）→
// 前へ伸びて腕を突き出す（飛びかかり）→ 噛む瞬間に人の肩へ手が届く（噛みつき。設計書 24 章）。合図の 1 体だけ。
// 見た目だけで、噛む時刻（エンジンの構え 0.3 s）・届く距離（1.3 m）・位置・当たりは同じ＝噛みつきの当たりやすさは変わらない。
export const WINDUP = Object.freeze({
  coil: P({ phi: .42, b: .8, a: -.05, step: .45, kL: .9, kR: .9, hLx: .44, hLy: .12, hRx: .4, hRy: .2, head: .45 }),
  lunge: P({ phi: .66, b: .9, a: .16, step: .6, hLx: .72, hLy: .06, hRx: .68, hRy: -.02, head: .3 }),
  strike: P({ phi: .9, b: .86, a: .3, step: .3, fLx: .3, fRx: -.18, kL: .3, kR: .7, hLx: .86, hLy: .04, hRx: .84, hRy: -.04, head: .2 }),
});
// 時間割（噛む瞬間までの秒数）：溜め（0.25 s より前）→ 飛びかかり（0.25 → 0.06 s）→ 噛みつき（最後の 0.06 s）。
// 噛んだ後（after：噛んでからの秒数）は手を届かせたまま 0.35 s で戻す。
export const WINDUP_TIME = Object.freeze({ lunge: .25, strike: .06, hold: .12, after: .35 });
// 噛む手の行き先（12/08、設計書 24.1）：飛びかかりの終わりから、手を人の今の位置へ寄せる。高さは、人の体（足から body[0]〜body[1] m）の
// うち、立った人の肩の高さの行き先にいちばん近い所（立っていれば肩、跳んでいれば脚）。そこから上下は up m・左右は side rad まで
// （それより外の人には、その向きへ伸ばすだけ）。spread：左右の手の間（m）。from／to：寄せ始め・寄せ切る時刻（噛む瞬間までの秒数）。
export const WINDUP_AIM = Object.freeze({ up: .6, side: Math.PI / 6, spread: .13, body: [.35, 1.4], from: .15, to: .02 });
const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : a[k]; return o; };
// p：0＝合図の始まり、1＝噛みつきの瞬間。o.left：噛む瞬間までの秒数（無ければ p から。合図 0.5 s として）。
// o.dist：人までの横の距離（m。遠いほど腰を前へ出して手を届かせる）。o.after：噛んでからの秒数（手を届かせたまま戻す）。
// { pose, w, aimW }（w：姿勢を効かせる割合、aimW：手を人の位置へ寄せる割合。行き先は呼ぶ側が r.fixed.aim に入れる）。
export function windupAt(p, o = {}) {
  const T = WINDUP_TIME, left = Number.isFinite(o.left) ? o.left : (1 - p) * .5;
  const t1 = smooth(T.lunge, T.strike, left), t2 = smooth(T.strike, 0, left);
  let pose = t2 > 0 ? mix(WINDUP.lunge, WINDUP.strike, t2) : mix(WINDUP.coil, WINDUP.lunge, t1);
  if (Number.isFinite(o.dist)) pose.a += Math.max(0, Math.min(.22, (o.dist - 1) * .55)) * t2;
  const name = t2 > .5 ? 'strike' : t1 > .5 ? 'lunge' : 'coil';
  let w = smooth(0, .28, p), aimW = smooth(WINDUP_AIM.from, WINDUP_AIM.to, left);
  if (Number.isFinite(o.after)) { w = 1 - smooth(T.hold, T.after, o.after); aimW = 1; pose = mix(WINDUP.strike, POSES.rise, smooth(T.hold, T.after, o.after)); }
  return { pose: Object.assign(pose, { name: Number.isFinite(o.after) ? 'bite' : name }), w, aimW };
}

// 犬の噛みつきの溜め（12/09。本人「犬の噛みつきの溜めの姿勢は、あっても良い」）：人と同じ時間割（WINDUP_TIME）で、犬の部位の角度
// （dog-model.js の animate と同じ名前・同じ向き：bodyX＋＝鼻先が上、neckX−＝頭が下、jawX−＝口が開く、fu＋＝前脚が前へ、hu−＝後ろ脚が後ろへ、
// hl＋＝後ろの膝を曲げる、drop＋＝体が下がる）。溜め＝胸を低く・後ろ脚を体の下へ集めて沈む／飛びかかり＝前脚を前へ伸ばして体が伸び上がる・
// 口を開ける／噛みつき＝頭を前へ・口を大きく。shift：体の根を前へ出す分（m。人の a と同じく見た目だけ）。見た目だけで、時刻・距離・当たりは同じ。
export const DOG_WINDUP = Object.freeze({
  coil: Object.freeze({ bodyX: -.16, drop: .12, neckX: -.34, headX: .2, jawX: -.1, fuR: .28, fuL: .34, flR: -.8, flL: -.75, fpR: -.25, fpL: -.25,
    huR: .42, huL: .36, hlR: .9, hlL: .85, hpR: -.45, hpL: -.45, t1X: .3, shift: -.06 }),
  lunge: Object.freeze({ bodyX: .24, drop: -.1, neckX: -.06, headX: -.06, jawX: -.42, fuR: 1.0, fuL: .92, flR: -.18, flL: -.26, fpR: 0, fpL: 0,
    huR: -.9, huL: -.84, hlR: .28, hlL: .32, hpR: -.3, hpL: -.3, t1X: -.45, shift: .22 }),
  strike: Object.freeze({ bodyX: .08, drop: -.02, neckX: .06, headX: -.18, jawX: -.66, fuR: .7, fuL: .62, flR: -.36, flL: -.4, fpR: -.1, fpL: -.1,
    huR: -.62, huL: -.55, hlR: .4, hlL: .42, hpR: -.2, hpL: -.2, t1X: -.3, shift: .36 }),
  stand: Object.freeze({ bodyX: 0, drop: 0, neckX: 0, headX: 0, jawX: -.14, fuR: 0, fuL: 0, flR: 0, flL: 0, fpR: 0, fpL: 0,
    huR: 0, huL: 0, hlR: 0, hlL: 0, hpR: 0, hpL: 0, t1X: -.1, shift: 0 }),
});
// left：噛む瞬間までの秒数、after：噛んでからの秒数（無ければ溜めの間）、dist：人までの横の距離（遠いほど前へ伸びる。人と同じ式）。
// leap（12/15、dog-pounce.js の progress）：飛びつきの最中なら 0（踏み切り）→ 1（噛む）。そのときは体を前へ出さない（位置そのものが進む）・
// 沈まない（宙）・鼻先は踏み切りで上、落ちながら下。
export function dogWindupAt(left, after, dist, leap = null) {
  const T = WINDUP_TIME, D = DOG_WINDUP;
  if (Number.isFinite(after)) return { pose: mix(D.strike, D.stand, smooth(T.hold, T.after, after)), name: 'bite' };
  const l = Number.isFinite(left) ? left : .5, t1 = smooth(T.lunge, T.strike, l), t2 = smooth(T.strike, 0, l);
  const pose = t2 > 0 ? mix(D.lunge, D.strike, t2) : mix(D.coil, D.lunge, t1);
  if (leap === -1) { pose.shift = 0; return { pose, name: 'coil' }; }
  if (Number.isFinite(leap)) { pose.shift = 0; pose.drop = 0; pose.bodyX = .25 * (1 - 2 * leap); return { pose, name: leap < .5 ? 'leap' : 'strike' }; }
  if (Number.isFinite(dist)) pose.shift += Math.max(0, Math.min(.22, (dist - 1) * .55)) * t2;
  return { pose, name: t2 > .5 ? 'strike' : t1 > .5 ? 'lunge' : 'coil' };
}

export function stumbleTrack(type, back, dur, variant = [0, 0, 0], vary = 0) {
  const [v0, v1] = variant, pace = .88 + v1 * .34;   // 1 体ずつ、倒れる速さが違う
  const down = v0 < .4 ? 'fours' : v0 < .75 || dur < 2.1 ? 'knee' : 'sprawl';   // 腹ばいは起きるのに時間がかかる（2.1 s 以上のよろけだけ）
  let keys;
  // 短いよろけ（1.5 s 未満）は、倒れきらずに、よろけて片膝・しゃがみまで（倒れて起きるには時間が足りない）。
  const first = type === 'crash' ? 'slam' : type === 'pressDown' ? 'duck' : type === 'sinkDown' ? 'squash' : back ? 'reel' : 'grab';
  if (dur < 1.5) keys = back || type === 'crash' ? [[0, first], [.15, first], [.42, 'reel2'], [-.44, 'squat'], [-.16, 'rise']] : [[0, first], [.15, first], [.42, 'tip'], [-.44, 'crouch'], [-.16, 'rise']];
  else if (type === 'crash') keys = [[0, 'slam'], [.12, 'slam'], [.4, 'reel2'], [.74, 'sit'], [-1.0, 'sit'], [-.72, 'sitUp'], [-.46, 'squat'], [-.16, 'rise']];
  else if (type === 'sinkDown') keys = back ? [[0, 'squash'], [.16, 'squash'], [.46, 'kneel'], [-.84, 'kneel'], [-.44, 'crouch'], [-.16, 'rise']]
    : [[0, 'squash'], [.16, 'squash'], [.46, 'kneel'], [.78, 'fours'], [-.94, 'fours'], [-.68, 'knee'], [-.42, 'crouch'], [-.16, 'rise']];
  else if (type === 'pressDown' && back) keys = [[0, 'duck'], [.16, 'duck'], [.36, 'reel2'], [.66, 'sit'], [-1.0, 'sit'], [-.72, 'sitUp'], [-.46, 'squat'], [-.16, 'rise']];
  else if (type === 'pressDown') keys = down === 'knee' ? [[0, 'duck'], [.16, 'duck'], [.4, 'tip'], [.7, 'knee'], [-.84, 'knee'], [-.44, 'crouch'], [-.16, 'rise']]
    : [[0, 'duck'], [.16, 'duck'], [.4, 'tip'], [.7, 'fours'], [-.94, 'fours'], [-.68, 'knee'], [-.42, 'crouch'], [-.16, 'rise']];
  else if (type === 'kickUp' && back && vary) keys = vary === 1 ? [[0, 'folded'], [.10, 'folded'], [.30, 'folded'], [.60, 'flat'], [-1.1, 'flat'], [-.8, 'sit'], [-.6, 'sitUp'], [-.4, 'squat'], [-.16, 'rise']]
    : [[0, 'kicked'], [.05, 'kicked'], [.22, 'whirl'], [.34, 'whirl'], [.60, 'flat'], [-1.1, 'flat'], [-.8, 'sit'], [-.6, 'sitUp'], [-.4, 'squat'], [-.16, 'rise']];
  else if (type === 'kickUp' && back) keys = [[0, 'kicked'], [.06, 'kicked'], [.24, 'aloft'], [.52, 'flat'], [-1.1, 'flat'], [-.8, 'sit'], [-.6, 'sitUp'], [-.4, 'squat'], [-.16, 'rise']];
  else if (type === 'kickUp') keys = dur >= 2.1 ? [[0, 'grab'], [.06, 'grab'], [.24, 'aloftF'], [.52, 'sprawl'], [-1.24, 'sprawl'], [-.96, 'push'], [-.7, 'knee'], [-.42, 'crouch'], [-.16, 'rise']]
    : [[0, 'grab'], [.06, 'grab'], [.24, 'aloftF'], [.52, 'fours'], [-.94, 'fours'], [-.68, 'knee'], [-.42, 'crouch'], [-.16, 'rise']];
  else if (back) keys = [[0, 'reel'], [.14, 'reel'], [.36, 'reel2'], [.66, 'sit'], [-1.0, 'sit'], [-.72, 'sitUp'], [-.46, 'squat'], [-.16, 'rise']];
  else if (down === 'sprawl') keys = [[0, 'grab'], [.15, 'grab'], [.4, 'tip'], [.7, 'sprawl'], [-1.24, 'sprawl'], [-.96, 'push'], [-.7, 'knee'], [-.42, 'crouch'], [-.16, 'rise']];
  else if (down === 'fours') keys = [[0, 'grab'], [.15, 'grab'], [.42, 'tip'], [.72, 'fours'], [-.94, 'fours'], [-.68, 'knee'], [-.42, 'crouch'], [-.16, 'rise']];
  else keys = [[0, 'grab'], [.15, 'grab'], [.42, 'tip'], [.72, down], [-.84, down], [-.44, 'crouch'], [-.16, 'rise']];
  // 倒れるまで（正の秒）は速さの乱数で伸び縮み。起きる側（負の秒＝終わりから）はそのまま。短いよろけは全体を縮める。
  const need = dur < 1.5 ? 1.2 : 1.9, k = dur < need ? dur / need : 1;
  let last = -1;
  return keys.map(([t, name]) => {
    let at = t < 0 ? dur + t * k : t * pace * k;
    // 接触の沈み（始めの 0.16 s）は乱数で動かさない（人の手・足の高さを合わせる側が読む）。
    if (t >= 0 && t <= .16 && (type === 'pressDown' || type === 'sinkDown')) at = t * k;
    at = Math.max(at, last + .02); last = at;
    return [at, name];
  });
}
// その時刻の姿勢（数字の表）と、モデルの動きに上乗せする重み w。
// 12/08（本人「倒れたり起き上がったりのモーションが不自然」）：
//   落ちる段（腰が FALL 以上下がる）は、ゆっくり始まって速くなり（重さ）、床に着いたら SETTLE 秒だけ少し沈んで戻る。
//   床の足が前後へ STEP 以上動く段は、その足を持ち上げて踏み出す（前は床の上を滑っていた）。
//   動きへ戻すのは終わりの BLEND 秒（前は 0.14 s で急に戻った）。
export const STUMBLE_FEEL = Object.freeze({ fall: .12, settle: .2, sink: .045, step: .08, lift: .16, blend: .3 });
export function stumbleAt(track, age, dur) {
  const F = STUMBLE_FEEL;
  let i = 0; while (i < track.length - 1 && age >= track[i + 1][0]) i++;
  const [t0, n0] = track[i], next = track[Math.min(i + 1, track.length - 1)], A = POSES[n0], B = POSES[next[0] > t0 ? next[1] : n0];
  const x = next[0] > t0 ? clamp01((age - t0) / (next[0] - t0)) : 0, falling = B.b < A.b - F.fall;
  // 落ちる段：ゆっくり始まり、床に着くときに速さが残る（x² と滑らかの混ぜ。着く瞬間の速さは平均の 1.2 倍＝人が崩れ落ちる 3 m/s 前後）。ほかは滑らかに。
  const u = next[0] > t0 ? (falling ? .6 * x * x + .4 * x * x * (3 - 2 * x) : smooth(t0, next[0], age)) : 0, out = {};
  for (const f of FIELDS) out[f] = A[f] + (B[f] - A[f]) * u;
  // 床に着いた直後：前の段が落ちる段なら、少し沈んで戻る。
  if (i > 0) {
    const prev = POSES[track[i - 1][1]], land = age - t0;
    if (A.b < prev.b - F.fall && land >= 0 && land < F.settle) { const k = Math.sin(Math.PI * land / F.settle); out.b -= F.sink * k; out.phi += F.sink * k * (A.phi >= 0 ? 1 : -1); }
  }
  // 足を踏み出す：床にある足（高さが低い）が前後に動くときは、動く間だけ持ち上げる。
  out.liftL = out.liftR = 0;
  if (next[0] > t0) for (const [fx, fy, key] of [['fLx', 'fLy', 'liftL'], ['fRx', 'fRy', 'liftR']]) {
    const d = Math.abs(B[fx] - A[fx]);
    if (d > F.step && Math.max(A[fy], B[fy]) < .2) { out[key] = Math.min(F.lift, d * .45) * Math.sin(Math.PI * u); out[fy] += out[key]; }
  }
  out.w = smooth(0, .1, age) * (1 - smooth(dur - F.blend, dur - .01, age));
  out.name = u < .5 ? n0 : next[1];
  return out;
}
// 犬：横倒しに転がって起きる。roll 横への回転（rad）／lift 持ち上げ（m）。
export function dogTumble(age, dur) {
  const fall = smooth(.06, .34, age), up = smooth(dur - .5, dur - .08, age), lie = fall * (1 - up);
  return { roll: 1.3 * lie, lift: .1 * Math.sin(Math.PI * clamp01(lie)) * .5 + .1 * lie, bounce: .12 * Math.sin(Math.PI * smooth(.06, .5, age)) };
}

// ---- ブラウザ側：骨へ当てる ----
const BONES = { pelvis: /(HumanPelvis|mixamorig:?Hips)$/, spine: /(HumanSpine1|mixamorig:?Spine)$/, chest: /(HumanRibcage|mixamorig:?Spine2)$/, neck: /(HumanNeck|mixamorig:?Neck)$/, head: /(HumanHead|mixamorig:?Head)$/,
  lThigh: /(LLegThigh|mixamorig:?LeftUpLeg)$/, rThigh: /(RThigh|RLegThigh|mixamorig:?RightUpLeg)$/, lCalf: /(LLegCalf|mixamorig:?LeftLeg)$/, rCalf: /(RCalf|RLegCalf|mixamorig:?RightLeg)$/,
  lFoot: /(LLegFoot|mixamorig:?LeftFoot)$/, rFoot: /(RFoot|RLegFoot|mixamorig:?RightFoot)$/,
  lArm: /(LArmUpperarm|mixamorig:?LeftArm)$/, rArm: /(RArmUpperarm|mixamorig:?RightArm)$/, lFore: /(LArmForearm|mixamorig:?LeftForeArm)$/, rFore: /(RArmForearm|mixamorig:?RightForeArm)$/,
  lHand: /(LArmPalm|mixamorig:?LeftHand)$/, rHand: /(RArmPalm|mixamorig:?RightHand)$/ };
const NEED = ['pelvis', 'spine', 'neck', 'lThigh', 'rThigh', 'lCalf', 'rCalf', 'lFoot', 'rFoot', 'lArm', 'rArm', 'lFore', 'rFore', 'lHand', 'rHand'];
const TURNED = ['spine', 'chest', 'neck', 'head', 'lThigh', 'rThigh', 'lCalf', 'rCalf', 'lArm', 'rArm', 'lFore', 'rFore'];

export function createStumble(getSky) {
  let V = null, Q = null, T = null, seed = 20261207;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const stats = { posed: 0, dogs: 0, plain: 0 };
  function ready() {
    if (T) return true;
    const s = getSky(); if (!s?.Geom?.Vector3 || !s.ue) return false;
    V = s.Geom.Vector3; Q = s.ue.quaternion.constructor;
    T = { a: new V(), b: new V(), c: new V(), d: new V(), e: new V(), to: new V(), mid: new V(), bend: new V(), dir: new V(), f: new V(), r: new V(), up: new V(0, 1, 0), axis: new V(),
      pel: new V(), v: new V(), base: new V(), tgt: new V(), free: new V(), hint: new V(), sh: new V(), aim: new V(),
      q1: new Q(), q2: new Q(), q3: new Q(), q4: new Q(), yaw: new Q(), tilt: new Q(), rollQ: new Q(), keep: new Q() };
    return true;
  }
  function bonesOf(body) {
    if (body.skyStumbleBones !== undefined) return body.skyStumbleBones;
    const found = {}; body.root.traverse(node => { if (node.isBone) for (const key in BONES) if (!found[key] && BONES[key].test(node.name)) found[key] = node; });
    return body.skyStumbleBones = NEED.every(k => found[k]) ? found : null;
  }
  // モデルの動きは、ゲームが進んだコマにだけ骨へ書かれる。書かれなかったコマ（一時停止・同じコマの 2 回目の描画）は、
  // 前にここで書いた値が残っている：モデルの値へ戻してから始める（character-look.js の fresh と同じ決まり。あちらの控えも合わせる）。
  function fresh(bone) {
    const d = bone.userData;
    if (!d.skyStOut) { d.skyStOut = bone.quaternion.clone(); d.skyStBase = bone.quaternion.clone(); }
    else if (bone.quaternion.equals(d.skyStOut)) bone.quaternion.copy(d.skyStBase); else d.skyStBase.copy(bone.quaternion);
  }
  function sealBone(bone) { const d = bone.userData; d.skyStOut.copy(bone.quaternion); d.skyOut?.copy(bone.quaternion); }
  // 骨を、世界の軸のまわりに回す。
  function turn(bone, axis, angle) {
    if (!bone || Math.abs(angle) < .0005) return;
    bone.parent.getWorldQuaternion(T.q1); T.q2.setFromAxisAngle(axis, angle);
    T.q3.copy(T.q1).invert().multiply(T.q2).multiply(T.q1); bone.quaternion.premultiply(T.q3); bone.updateWorldMatrix(false, true);
  }
  // 骨を、子が target の向きに来るように向ける。w は効かせる割合。
  function point(bone, child, target, w = 1) {
    T.keep.copy(bone.quaternion);
    bone.getWorldPosition(T.a); child.getWorldPosition(T.b); T.b.sub(T.a).normalize(); T.to.copy(target).sub(T.a).normalize();
    T.q1.setFromUnitVectors(T.b, T.to); bone.getWorldQuaternion(T.q2); bone.parent.getWorldQuaternion(T.q3);
    bone.quaternion.copy(T.q3.invert().multiply(T.q2.premultiply(T.q1)));
    if (w < 1) bone.quaternion.copy(T.keep.slerp(bone.quaternion, w));
    bone.updateWorldMatrix(false, true);
  }
  // 2 本の骨で、先（end）を target へ届かせる。間の関節は bend の側へ曲げる。
  // 手の行き先 out（肩 T.sh から決めた正面の点）を、人（足の位置 aim）の体の方へ k だけ寄せる。上下・左右は WINDUP_AIM の範囲まで。
  function aimHand(out, aim, side, k) {
    const A = WINDUP_AIM;
    T.aim.copy(aim).addScaledVector(T.r, side * A.spread);   // aim：人の足の位置
    T.aim.y = Math.max(aim.y + A.body[0], Math.min(aim.y + A.body[1], out.y));
    T.aim.y = Math.max(out.y - A.up, Math.min(out.y + A.up, T.aim.y));
    const dx = T.aim.x - T.sh.x, dz = T.aim.z - T.sh.z, hd = Math.hypot(dx, dz);
    const ang = Math.atan2(dx * T.r.x + dz * T.r.z, dx * T.f.x + dz * T.f.z), cl = Math.max(-A.side, Math.min(A.side, ang));
    if (cl !== ang) { const c = Math.cos(cl), sn = Math.sin(cl); T.aim.x = T.sh.x + (T.f.x * c + T.r.x * sn) * hd; T.aim.z = T.sh.z + (T.f.z * c + T.r.z * sn) * hd; }
    out.lerp(T.aim, k);
  }
  function reach(upper, lower, end, target, bend, w = 1) {
    upper.getWorldPosition(T.c); lower.getWorldPosition(T.d); end.getWorldPosition(T.e);
    const l1 = T.c.distanceTo(T.d), l2 = T.d.distanceTo(T.e); T.dir.copy(target).sub(T.c);
    const d = Math.max(Math.abs(l1 - l2) + .001, Math.min(l1 + l2 - .001, T.dir.length())); T.dir.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    T.bend.copy(bend).addScaledVector(T.dir, -bend.dot(T.dir)); if (T.bend.lengthSq() < 1e-6) T.bend.copy(T.up).addScaledVector(T.dir, -T.dir.y); T.bend.normalize();
    T.mid.copy(T.c).addScaledVector(T.dir, along).addScaledVector(T.bend, off);
    T.tgt.copy(T.c).addScaledVector(T.dir, d);
    point(upper, lower, T.mid, w); point(lower, end, T.tgt, w);
  }
  // ゲームが体の根を書き直さなかったコマは、前に足した分を戻してから。
  function baseOf(root, r) {
    if (r.out && root.position.x === r.out.x && root.position.y === r.out.y && root.position.z === r.out.z) root.position.sub(r.add);
    T.base.copy(root.position);
  }
  function sealRoot(root, r) {
    if (!r.out) { r.out = new V(); r.add = new V(); }
    r.add.copy(root.position).sub(T.base); r.out.copy(root.position);
  }
  // 反応 1 つ分の決め事（形の乱数・時間割）。
  function plan(z, r) {
    // 長さが後から延びた反応（dodge-show.js の pre）：同じ形のまま時間割だけ作り直す（起き上がりは終わりから数える）。
    if (r.st) { if (r.st.track && r.st.dur !== r.dur) { r.st.track = stumbleTrack(r.type, r.st.back, r.dur, r.st.variant, r.vary); r.st.dur = r.dur; } return r.st; }
    const yaw = Number.isFinite(z.yaw) ? z.yaw : z.m.root.rotation.y || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const back = r.dx * fx + r.dz * fz < -.2, variant = api.force ? api.force.slice() : [rnd(), rnd(), rnd()];
    return r.st = { back, variant, dur: r.dur, mirror: variant[2] < .5, track: z.dog || r.fixed ? null : stumbleTrack(r.type, back, r.dur, variant, r.vary), phase: rnd() * 6.28, H: 0, side: rnd() < .5 ? -1 : 1 };
  }

  // 追手 z の反応 r（dodge-show.js の reacts）を、その時刻の姿勢にする。骨が無い体は false（呼ぶ側が体ごとの傾きで見せる）。
  // since：反応を出してからの秒数（壁へ飛びかかる追手は、ぶつかるまで age が 0 のまま＝その間はつかみかかる姿勢）。
  function apply(z, r, age, since = age) {
    if (!ready()) return false;
    const body = z.m, root = body?.root; if (!root) return false;
    const st = plan(z, r), yaw = Number.isFinite(z.yaw) ? z.yaw : root.rotation.y || 0;
    T.f.set(-Math.sin(yaw), 0, -Math.cos(yaw)); T.r.set(Math.cos(yaw), 0, -Math.sin(yaw)); T.axis.set(T.f.z, 0, -T.f.x);   // axis：上×正面（正の角度で頭が前へ）
    T.yaw.setFromAxisAngle(T.up, yaw);
    if (z.dog && r.fixed) return dogWindup(z, r, root, yaw);   // 犬の溜め（12/09）：犬の部位の角度で（骨格が別）
    if (z.dog) {
      baseOf(root, r);
      const d = dogTumble(age, r.dur);
      T.rollQ.setFromAxisAngle(T.f, st.side * d.roll); root.quaternion.copy(T.rollQ).multiply(T.yaw);
      root.position.y += d.lift + d.bounce + (r.type === 'kickUp' ? .4 * Math.sin(Math.PI * clamp01(age / .46)) : 0); root.position.addScaledVector(T.r, -st.side * .18 * Math.sin(Math.min(Math.PI / 2, d.roll)));
      sealRoot(root, r); root.updateMatrixWorld(true);
      r.last = { ang: d.roll, drop: 0 }; r.pose = { name: 'tumble', w: 1, hip: 0 }; stats.dogs++;
      return true;
    }
    const B = bonesOf(body); if (!B) { stats.plain++; return false; }
    baseOf(root, r);
    root.quaternion.copy(T.yaw); root.updateMatrixWorld(true);
    for (const k of TURNED) if (B[k]) fresh(B[k]);
    root.updateMatrixWorld(true);
    // 腰（モデルの動きのまま）の位置。H は立ち姿の腰の高さ（反応の始めに測る）。
    B.pelvis.getWorldPosition(T.pel); T.v.copy(T.pel).sub(T.base);
    // H：脚の長さ（腿＋すね）＋足首の高さ。モデルによって腰の骨の位置が違う（町の人は高い）ので、腰の骨の高さでは決めない。arm：腕の長さ。
    if (!st.H) {
      const leg = B.lThigh.getWorldPosition(T.a).distanceTo(B.lCalf.getWorldPosition(T.b)) + B.lCalf.getWorldPosition(T.a).distanceTo(B.lFoot.getWorldPosition(T.b));
      st.H = Math.max(.5, Math.min(1.3, leg + .1)); st.hip = T.v.y;
      st.arm = B.lArm.getWorldPosition(T.a).distanceTo(B.lFore.getWorldPosition(T.b)) + B.lFore.getWorldPosition(T.a).distanceTo(B.lHand.getWorldPosition(T.b));
    }
    // r.fixed：決めた姿勢と割合をそのまま（噛みつきの溜め）。
    const H = st.H, lead = since > age + .001 && age <= 0, m = st.mirror;
    const p = r.fixed ? r.fixed.pose : lead ? Object.assign({}, POSES.grab, { name: 'grab' }) : stumbleAt(st.track, age, r.dur);
    const w = r.fixed ? r.fixed.w : smooth(0, .1, since) * (1 - smooth(r.dur - .15, r.dur - .01, age));
    const gy = T.base.y;
    // 体の根：腰が決めた位置に来るように。上体の傾きは根ごと。
    const tiltAng = p.phi * w, rollAng = p.roll * w * (m ? -1 : 1);
    T.tilt.setFromAxisAngle(T.axis, tiltAng); T.rollQ.setFromAxisAngle(T.f, rollAng); T.tilt.premultiply(T.rollQ);
    root.quaternion.copy(T.tilt).multiply(T.yaw);
    // 腰の行き先：モデルの腰の位置と、決めた位置を w で混ぜる。
    T.tgt.set(T.base.x + T.f.x * p.a * H, gy + p.b * H, T.base.z + T.f.z * p.a * H);
    T.pel.lerp(T.tgt, w);
    T.v.applyQuaternion(T.tilt); root.position.copy(T.pel).sub(T.v);
    root.updateMatrixWorld(true);
    // 上体：首が腰の真上から phi だけ前へ来る向きに（モデルの動きの背の反りを消す）。
    B.pelvis.getWorldPosition(T.pel);
    T.tgt.copy(T.pel).addScaledVector(T.up, Math.cos(p.phi)).addScaledVector(T.f, Math.sin(p.phi)).addScaledVector(T.r, -Math.sin(rollAng) * .6);
    point(B.spine, B.neck, T.tgt, w);
    // 床に手をつく姿勢で肩が高すぎると手が届かない（腕の短い体）：届く高さまで体を下げる（腰は床より下げない）。
    if (p.plant > 0) {
      const sh = (B.lArm.getWorldPosition(T.a).y + B.rArm.getWorldPosition(T.b).y) / 2 - gy, over = sh - .05 - st.arm * .9, room = T.pel.y - gy - .13;
      const down = Math.max(0, Math.min(over, room)) * p.plant * w;
      if (down > 0) { root.position.y -= down; root.updateMatrixWorld(true); T.pel.y -= down; }
    }
    // 腰から上のひねり（12/25、大物の殴り big-attack.js。ほかの姿勢には無い）。顔は相手を向いたまま。
    if (p.twist) { const tw = p.twist * w * (m ? -1 : 1); T.hint.copy(T.up).multiplyScalar(Math.cos(p.phi * w)).addScaledVector(T.f, Math.sin(p.phi * w)).normalize(); turn(B.spine, T.hint, tw); turn(B.neck, T.hint, -tw * .45); turn(B.head, T.hint, -tw * .4); }
    turn(B.neck, T.axis, -p.head * w * .45); turn(B.head, T.axis, -p.head * w * .55);
    // 脚：足首を床の点へ。
    const hipW = Math.abs(B.lThigh.getWorldPosition(T.a).sub(B.rThigh.getWorldPosition(T.b)).dot(T.r)) / 2 || .1;
    const lSide = Math.sign(B.lThigh.getWorldPosition(T.a).sub(T.pel).dot(T.r)) || -1;
    const cyc = st.phase + age * (p.rate || 21);
    for (const [thigh, calf, foot, left] of [[B.lThigh, B.lCalf, B.lFoot, true], [B.rThigh, B.rCalf, B.rFoot, false]]) {
      const own = left !== m, x = own ? p.fLx : p.fRx, y = own ? p.fLy : p.fRy, k = own ? p.kL : p.kR, side = left ? lSide : -lSide;
      const ph = cyc + (left ? 0 : Math.PI), sx = .26 * p.step * Math.cos(ph), sy = .13 * Math.abs(p.step) * Math.max(0, -Math.sin(ph) * Math.sign(p.step || 1));
      T.free.set(T.base.x, gy, T.base.z).addScaledVector(T.f, (x + sx) * H).addScaledVector(T.r, side * (hipW + .02)).addScaledVector(T.up, (y + sy) * H);
      T.hint.copy(T.f).multiplyScalar(Math.cos(k)).addScaledVector(T.up, Math.sin(k)).addScaledVector(T.r, side * .12);
      reach(thigh, calf, foot, T.free, T.hint, w);
    }
    // 腕：肩からの位置と、床の点を plant で混ぜる。
    for (const [arm, fore, hand, left] of [[B.lArm, B.lFore, B.lHand, true], [B.rArm, B.rFore, B.rHand, false]]) {
      const own = left !== m, hx = own ? p.hLx : p.hRx, hy = own ? p.hLy : p.hRy, side = left ? lSide : -lSide;
      arm.getWorldPosition(T.sh);
      T.free.copy(T.sh).addScaledVector(T.f, hx * H).addScaledVector(T.up, hy * H).addScaledVector(T.r, side * (.04 + ((own ? p.hLs : p.hRs) || 0) * H));
      T.tgt.set(T.base.x, gy + .04, T.base.z).addScaledVector(T.f, p.px * H).addScaledVector(T.r, side * (p.pl * H + (own ? 0 : .05)));
      T.free.lerp(T.tgt, p.plant);
      if (r.fixed?.aim && r.fixed.aimW > 0) aimHand(T.free, r.fixed.aim, side, r.fixed.aimW);
      // 肘：ふだんは後ろ下、床に手をつくときは外へ。後ろに手をつく（尻もち）ときは後ろ上。
      T.hint.copy(T.f).multiplyScalar(p.px < 0 ? -.6 : -.8).addScaledVector(T.up, p.px < 0 && p.plant > .5 ? .5 : -.5).addScaledVector(T.r, side * (.25 + p.eb * 1.4));
      reach(arm, fore, hand, T.free, T.hint, w);
    }
    for (const k of TURNED) if (B[k]) sealBone(B[k]);
    sealRoot(root, r); root.updateMatrixWorld(true);
    r.pose = { name: p.name, w: +w.toFixed(2), hip: +(T.pel.y - gy).toFixed(2), back: st.back, H: +H.toFixed(2), hipStand: +st.hip.toFixed(2), arm: +st.arm.toFixed(2) };
    r.last = { ang: tiltAng, drop: Math.max(0, (1 - p.b) * H * w) };
    stats.posed++;
    return true;
  }
  // 犬の噛みつきの溜め：dog-model.js がそのコマに決めた部位の角度を、DOG_WINDUP の姿勢へ r.fixed.w だけ寄せる（次のコマは dog-model.js が
  // 自分の姿勢から描き直すので、戻す処理は要らない）。頭は人の今の位置へ向ける（r.fixed.aim、aimW の分）。体は前へ shift だけ（下の包み）。
  // 犬の体（dog-model.js）が読み込まれていなければ描かない（小さい茶色の代わりの体のまま）。
  function dogWindup(z, r, root, yaw) {
    const d = z.dogBody, b = d?.bones; if (!b?.body) return false;
    const f = r.fixed, w = f.w || 0;
    const leap = globalThis.skyDogPounce?.pose ? (globalThis.skyDogPounce.pose(z) ?? (z.skyPounce ? -1 : null)) : null;   // -1＝飛びつきの溜め（床。体は前へ出さない）
    const dist = f.aim ? Math.hypot(f.aim.x - z.pos.x, f.aim.z - z.pos.z) : NaN, { pose: P, name } = dogWindupAt(f.left, f.after, dist, leap);
    const to = (o, axis, v) => { o.rotation[axis] += (v - o.rotation[axis]) * w; };
    to(b.body, 'x', P.bodyX); b.body.position.y += ((.47 - P.drop) - b.body.position.y) * w;
    to(b.neck, 'x', P.neckX); to(b.head, 'x', P.headX); to(b.jaw, 'x', P.jawX); if (b.tail1) to(b.tail1, 'x', P.t1X);
    for (const k of ['fuR', 'flR', 'fpR', 'fuL', 'flL', 'fpL', 'huR', 'hlR', 'hpR', 'huL', 'hlL', 'hpL']) if (b[k]) to(b[k], 'x', P[k]);
    // 頭の向き：犬の体の向き（鼻先は体の -Z）から見た人の向きと高さ。首の左右 ±0.6 rad、上下 −0.3〜+0.7 rad まで。
    if (f.aim && f.aimW > 0) {
      const c = Math.cos(yaw), s = Math.sin(yaw), rx = f.aim.x - z.pos.x, rz = f.aim.z - z.pos.z;
      const ox = rx * c - rz * s, oz = rx * s + rz * c, side = Math.max(-.6, Math.min(.6, Math.atan2(-ox, -oz)));
      const up = Math.max(-.3, Math.min(.7, Math.atan2(f.aim.y + .9 - (z.pos.y + .7), Math.max(.3, Math.hypot(rx, rz)))));
      b.neck.rotation.y += (side - b.neck.rotation.y) * f.aimW * w; b.neck.rotation.x += up * f.aimW * w;
    }
    // 前へ出すのは犬の体の包み（dog-model.js の wrapper。体の根の子で、鼻先は -Z）だけ：体の根はゲームと character-look.js（重なりをずらす）が
    // 書くので、そこへ足すと書き直されなかったコマに積み重なる（12/09 に 0.5 m のはずが 0.9 m 出た）。包みは毎コマ dog-model.js が 0 に戻す。
    d.wrapper.position.z = ((d.back || 0) - P.shift * w) / (root.scale.z || 1); root.updateMatrixWorld(true);   // y は飛びつきの高さ・back は見た目の犬の遅れ（dog-model.js）
    r.pose = { name, w: +w.toFixed(2), hip: 0 }; r.last = { ang: P.bodyX * w, drop: Math.max(0, P.drop * w) }; stats.dogWindups = (stats.dogWindups || 0) + 1;
    return true;
  }
  // 反応が終わったとき：体の根と骨を元へ。
  function release(z, r) {
    const body = z.m, root = body?.root; if (!root || !T) return;
    if (r.out && root.position.x === r.out.x && root.position.y === r.out.y && root.position.z === r.out.z) root.position.sub(r.add);
    if (z.dogBody?.wrapper) z.dogBody.wrapper.position.z = (z.dogBody.back || 0) / (z.m?.root?.scale?.z || 1);   // 犬の溜めで前へ出した分（y は飛びつきの高さ。dog-model.js が毎コマ書く）
    const B = z.dog ? null : body.skyStumbleBones;
    if (B) for (const k of TURNED) { const bone = B[k], d = bone?.userData; if (d?.skyStOut && bone.quaternion.equals(d.skyStOut)) { bone.quaternion.copy(d.skyStBase); d.skyOut?.copy(bone.quaternion); } }
  }
  // force：形の乱数を決め打ちにする（撮影・検査用。[形, 速さ, 左右]）。
  // 頭の骨の今の位置（世界。前の描画の姿勢）。骨の無い体・犬は null。蹴りの足先を顎へ合わせる側（zombie-vault.js）が読む。
  const headV = ready() ? new V() : null;
  function head(z) {
    const body = z?.m; if (!ready() || !body?.root || z.dog) return null;
    const B = bonesOf(body); if (!B?.head) return null;
    const v = headV || new V(); B.head.getWorldPosition(v); return { x: v.x, y: v.y, z: v.z };
  }
  const api = { apply, release, stats, plan, head, force: null };
  return api;
}
