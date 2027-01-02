// 何をしたら「かわした」ことになるか（2026-12-07 夜 3、試作。docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）。
// 本人「かわしてる感覚が持てない。たまたま免れたらいいなの感覚でジャンプ連打してるだけの人が増えそう。
//       ゾンビと当たった時に反動ジャンプ可能にしていいのかも考えもの」。
// 今の作りは、かわしの入口が 4 つあって、どれも「相手の動きを見て押す」ことを求めていなかった（測った数字は設計書 21.1）：
//   1. 自動のかわし（押さなくても出る）  2. 地面からの踏み台（追手が前にいれば、いつ押しても跳ねて噛みつきが消える）
//   3. 空中キック（空中で押すと、1.8 m 以内の前の追手を蹴ってよろけさせ、自分は跳ね返る。続けて出せる）
//   4. ふつうのジャンプ（たまたま 1.25 m 以上浮いている瞬間に噛まれると外れる。低く浮いている間は自動のかわしも出ない）
// 判定を 1 つに揃える：**追手の噛みつきの構え（0.3 s）の間に、床の上でジャンプを押したか。**
//   合わせて押した  → かわしの技（auto-dodge.js が選ぶ。よろけと余裕は今の強さ・スロー）。ゲージ（下）が空になる
//   構えの外で押した → ふつうのジャンプ（地面から追手を踏み台にしない・床から跳んだ高さでは噛みつきは外れない）
//   連打            → 前の押しから lock 秒以内の押しは「合わせた」にならない（1 回のジャンプは約 0.72 s 空中にいる）
//   押さなかった    → 噛まれる（12/08 から。本人「そもそも、自動が不要。手動の交わしゲージのつもりだった」。`?dodgeAuto=1` で前の弱い自動のかわし）
//   空中で押した    → ゲージが満ちていて、前 2.5 m 以内の追手に合図が出ていれば空中キック（蹴ってどかし、近くの乗れる物へ着地・大きいスロー。ゲージを使う）。
//                     そうでなければ、ふつうの空中の技（12/08、本人の案。設計書 25 章）
// ゲージ（手動の 1 本。スキル欄の左「かわし」）：合わせたかわし・空中キックの後の待ち（cool 3 s、同じ所で続けると 6・9・12 s）。
// 空振りの待ちはゲージに出さず、床での「合わせた」だけを止める（跳んでから空中キックは出せる）。
// 構えの合図：短い音と、見せ方 3 通り（下の STYLES。既定は自分の頭のまわりが光る sense）。
// 12/08 から既定（本人「「合わせて押す」判定を既定にする」）。`?parry=0` で 12/07 までの作り。確認用の入口 `?dodgeDemo=1` の欄「判定」・キー 7。
// `?parryWindup=0.45` で構えの長さを試せる（試作の間だけ。記録は channel:dev）。
// エンジンの入口は 2 か所（3 ページ同じ）：床からのジャンプ Kf → groundJump()、空中キック ah → airKick()。
// 入れていない物：上から頭に降りたときの踏み台（今も無い。足すと 3.2 m より高い屋根へ届くので、地図の決まりと一緒に別に確かめる）。
// ランキングの版は上げていない（本人「ランキング版はあげない」）。
export const PARRY = Object.freeze({
  reach: 2.2,     // 構えている追手までの水平の距離の上限（m。噛みつきが届くのは 1.3 m、構えの間に追手は約 2.3 m 進む）
  height: 1.25,   // 高さの差の上限（m。エンジンの噛みつきと同じ）
  fresh: .06,     // 押してからこの秒数（ゲームの時計）以内に、床の上で受け付けた入力だけ（空中で押して着地を待った入力は数えない）
  airGap: .25,    // 空中キック：跳んだ押しからこの秒数以内の 2 回めの押しは数えない（跳んでから出た合図を見て押すには 0.2 s 以上かかる。連打の 2 回めよけ。
                  // 合図が出ている間に床で押せば、それが「合わせた」になる＝空中キックの出番は、跳んだ後に合図が出たときだけ。設計書 25.1）
  lock: .8,       // 前の押しからこの秒数以内の押しは「合わせた」にならない（連打よけ。ジャンプ 1 回の滞空 0.72 s より長く）
  hop: 1.6,       // 床から跳んだだけの高さ（m）。この高さまでは、跳ぶ前の床の高さで噛みつきが届くかを決める
  hopTime: 1,     // 床を離れてからこの秒数まで
  autoCut: .7,    // 押さずに出た自動のかわし：周りのよろけをこの秒数だけ短くする（今の「技の時間＋1.7 s」→「＋1.0 s」）
  cueRange: 3.2,  // 12/09 まで合図だけこの距離まで出していた（判定は reach）。12/10 から合図も reach（設計書 27.4）。読む所は無い
  windup: .3,     // エンジンの構えの長さ（s。読むだけ）
  windupMax: .6,  // ?parryWindup の上限
  start: 1.1,     // 追手がこの距離（m）まで来ると構えに入る（エンジンの touching(1.1)。読むだけ）
  dogReach: 3.4,  // 12/15 犬の飛びつき（dog-pounce.js）：跳んでいる犬の合図・判定の距離の上限（m。構えに入る距離は最大 2.2 m＋予告 0.2 s の間の近づき）
  pre: .2,        // 予告：構えに入るこの秒数前から、合図を出して受け付ける（見てから押す人の反応 0.2〜0.3 s に間に合わせる。設計書 21.7）
  preMax: .4,     // ?parryPre の上限
  whiff: 1.2,     // 空振り：追手が whiffRange 以内にいるのに、合図の外で押した → この秒数は「合わせた」にならない（当てずっぽうの押しよけ。設計書 21.7）
  whiffRange: 3.5,
  whiffMax: 2.4,   // 空振りが whiffStreak 秒以内に続いたら、待ちをこの秒数に延ばす（一定の間隔で押し続ける当てずっぽうよけ。合図に答える人はほとんど空振りしない）
  whiffStreak: 3,
  whiffGrace: .4,   // 合図が消えてからこの秒数以内の押しは空振りにしない（合図に答えた押し。合図の予告が外れて追手が構えなかったとき）
  cool: 3,         // 合わせたかわしの後、この秒数は次を合わせられない（12/08 仮値。止まったまま合わせ続けると、ノーマルで 16 回中 10 回が 2 分持った＝居座り。設計書 23 章）。
                   // 待ちの間の合図は暗く出す（合わせられないことを画面で見せる）。押しても、ふつうのジャンプ。
  coolMax: 12,     // ?parryCool と、同じ所で続けたときの待ちの上限
  // 同じ所で合わせ続ける（12/08 仮値、設計書 23 章。12/11 から既定では使わない＝`?parryCamp=1` のときだけ）：前の「合わせた」から campReset 秒以内に、続きの始めの所から campRadius m 以内でまた合わせたら、
  // 待ちを cool × (1＋続けた回数) に延ばす（3 → 6 → 9 → 12 s）。走って場所を変えながら合わせる人は 3 s のまま。待ち 3 s だけでは、止まったまま合わせ続けて
  // ノーマル 16 回中 7 回が 2 分持った（居座り。待ちなしは 10 回）。
  campRadius: 6,   // m（居座りの対策 camp-rush.js と同じ半径）
  campReset: 10,
  // 合図を見てから押した（12/08、設計書 25.1）：合図が出てからこの秒数より前の押しは「合わせた」にならない（構えの外と同じ＝空振りになりうる）。
  // 人が見てから押すのは早くても 0.15 s。押し方の模型で、追手が近くへ現れた瞬間に（見る前に）押す連打が、予告の間に当たって得をしていた。
  see: .12,
  // 2 段の合図（12/10、設計書 27 章。本人「オレンジ、赤の順にあった方がギリギリを狙いやすい」「赤のタイミングでジャンプすると、近くのパルクールで
  // 蹴った後に障害物に着地みたいな当初描いてたのができる」「赤の方がタッチ時間判定厳しくなる方がいい」「ゾンビのよろけも長い方がいい」）：
  // 合図はオレンジで出て、噛みつきの red 秒前から赤。赤で押すと（床でも空中でも）追手を蹴ってどかし、近くに乗れる物があればその上へ、無ければ床へ着地。
  // 周りのよろけは redStun 秒長く、いつも大きいスロー。オレンジで押すと今までの技（空中ではオレンジは床へだけ）。
  // 赤の受け付け（0.15 s）は、オレンジ（予告 0.2＋構え 0.3 − 赤 0.15 − 見てから 0.12 ≒ 0.23 s）より短い。仮値。`?parryRed=0` で 1 段（前）。
  red: .15,
  redMax: .3,     // ?parryRed の上限
  redStun: .8,    // 赤で押したとき、技で倒れる追手のよろけに足す秒数（技の時間＋1.7 s → ＋2.5 s）
});

// 構えの長さ（s）。大物の殴り（12/25、big-attack.js）は z.skyWindup、ほかはエンジンの構え。
export const windupOf = (z, windup = PARRY.windup) => z?.skyWindup > windup ? z.skyWindup : windup;
// 噛みつきまでの残り（s）から、合図の段。red が 0 なら 1 段（null）。
export const tierOf = (left, red = PARRY.red) => !(red > 0) ? null : left <= red + 1e-6 ? 'red' : 'orange';

// 赤になる残り（s）：大跳びだけ早い（壁を蹴って振り返る時間が要る。big-leap.js）
export const redOf = (z, red = PARRY.red) => red > 0 && z?.skyLeap ? z.skyLeap.red : red;

// 合わせたかわしの後の待ち（秒）。streak：{ x, z, n, t } 続きの始めの所・続けた回数・前の時刻（無ければ null）。返り値 { wait, streak }。
export function parryWait(base, streak, at, now, P = PARRY) {
  const same = streak && now - streak.t <= P.campReset && Math.hypot(at.x - streak.x, at.z - streak.z) <= P.campRadius;
  const next = same ? { x: streak.x, z: streak.z, n: streak.n + 1, t: now } : { x: at.x, z: at.z, n: 0, t: now };
  return { wait: Math.min(P.coolMax, base * (1 + next.n)), streak: next };
}

// 構えに入っている追手のうち、いちばん早く噛む 1 体。zombies: { pos, atkT, dead, stalker, act }。player: { x, y, z }。
// 大物（追跡者）の噛みつきにも合図を出す（12/11 夜、設計書 27.10。本人「折衷案：踏めるが倒れない」）：合わせられるのは赤だけ。
// 赤になるまでの合図は灰色（待ちの間と同じ＝押しても合わない）。`?redBig=0` で前（追跡者には合図を出さない・かわせない）。
export const BIG_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('redBig') !== '0';
export function windupNear(zombies, player, reach = PARRY.reach) {
  let best = null;
  for (const z of zombies || []) {
    if (z?.skyLeap) { if (z.skyLeap.cue && !z.dead && z.atkT > 0 && (!best || z.atkT < best.atkT)) best = z; continue; }   // 12/26 犬の大跳び（big-leap.js、?bigLeap=1）：宙で近づく間の合図。着く所が自分から外れたら cue は切れる
    // biteHold・長い atkT：噛んだ後に組み付いている間（bite-shove.js が噛む動きを流し続ける）は構えではない。
    if (!z || z.dead || (z.stalker && !BIG_ON) || z.act || z.biteHold || !z.pos || !(z.atkT > 0) || z.atkT > PARRY.windupMax + .05) continue;
    if (Math.abs(z.pos.y - player.y) >= PARRY.height || Math.hypot(z.pos.x - player.x, z.pos.z - player.z) >= (z.skyPounce ? Math.max(reach, PARRY.dogReach) : reach)) continue;
    if (!best || z.atkT < best.atkT) best = z;
  }
  return best;
}

// まだ構えていないが、このままだと pre 秒以内に構えに入る追手（いちばん早い 1 体）。{ z, tau }（tau：構えまでの秒数）か null。
// 近づく速さ＝追手と自分の速度の差を、追手から自分への向きに落とした分。0.5 m/s より遅い（離れている・止まっている）追手は数えない。
export function comingNear(zombies, player, pvel, pre = PARRY.pre) {
  if (!(pre > 0)) return null;
  let best = null, bestT = Infinity;
  for (const z of zombies || []) {
    if (!z || z.dead || (z.stalker && !BIG_ON) || z.act || z.biteHold || z.fall || z.rise || !z.pos || z.atkT > 0 || (z.stun || 0) > 0) continue;
    if (Math.abs(z.pos.y - player.y) >= PARRY.height) continue;
    const dx = player.x - z.pos.x, dz = player.z - z.pos.z, d = Math.hypot(dx, dz);
    // 構えに入る距離：犬は飛びつき（12/15、dog-pounce.js が毎コマ z.skyPounceD に置く。跳べない所では 1.1 m）
    // 大物は殴る距離（12/25、big-attack.js が z.skyPunchD に置く）
    const start = Math.max(PARRY.start, z.skyPounceD || 0, z.skyPunchD || 0);
    let tau;
    if (d <= start) tau = 0;
    else {
      const zv = z.vel || { x: 0, z: 0 }, pv = pvel || { x: 0, z: 0 }, close = ((zv.x - pv.x) * dx + (zv.z - pv.z) * dz) / d;
      if (close < .5) continue;
      tau = (d - start) / close;
    }
    tau = Math.max(tau, z.atkCD || 0);
    if (tau <= pre && tau < bestT) { bestT = tau; best = z; }
  }
  return best ? { z: best, tau: bestT } : null;
}

// 床からのジャンプが受け付けられる瞬間に呼ぶ。now：ゲームの時計。press・prev：直近とその前の押した時刻。
// 返り値 { ok, attacker } か { ok: false, why }。why：safe（無敵の間）／buffered（押してから間が空いた）／state／mash（連打）／whiff（空振りの後）／cool（合わせたかわしの待ち）／timing（構えの外）。
// pre・pvel（自分の速度）を渡すと、構えの pre 秒前からの押しも「合わせた」に数える（early: true）。
// cueAt(z)：その追手の合図が出た時刻（分からなければ null＝見ていたことにする）。
// red・windup を渡すと、合わせた押しに段（tier：orange／red。red が 0 なら null）と噛みつきまでの残り（left）を付ける。
// safeUntil（無敵の終わる時刻）を渡すと、無敵の間でも、噛みつきが無敵の後に届く追手には合わせられる（12/10、設計書 27.4）。
export function judge({ now, press, prev, onGround, state, zombies, player, safe, safeUntil, pvel, pre = 0, whiffUntil = -9, coolUntil = -9, cueAt = null, red = 0, windup = PARRY.windup }) {
  if (safe) return { ok: false, why: 'safe' };   // 無敵の間（噛まれた直後・技の直後）は噛まれないので、ふつうのジャンプ
  const v = judgeInner({ now, press, prev, onGround, state, zombies, player, pvel, pre, whiffUntil, coolUntil, cueAt, red, windup });
  // 噛みつきが無敵の間に来る追手は噛めない＝合わせる相手ではない（ふつうのジャンプ）。
  if (v.ok && Number.isFinite(safeUntil) && now + v.left <= safeUntil + 1e-6) return { ok: false, why: 'safe' };
  return v;
}
function judgeInner({ now, press, prev, onGround, state, zombies, player, pvel, pre, whiffUntil, coolUntil, cueAt, red, windup }) {
  if (!(now - press <= PARRY.fresh + 1e-6) || now < press - 1e-6) return { ok: false, why: 'buffered' };
  if (!onGround || (state !== 'normal' && state !== 'slide')) return { ok: false, why: 'state' };
  if (press - prev < PARRY.lock - 1e-6) return { ok: false, why: 'mash' };
  if (press < whiffUntil - 1e-6) return { ok: false, why: 'whiff' };
  if (press < coolUntil - 1e-6) return { ok: false, why: 'cool' };   // 合わせたかわしの待ち
  const seen = z => { const at = cueAt?.(z); return at === null || at === undefined || press - at >= PARRY.see - 1e-6; };
  const attacker = windupNear(zombies, player);
  // 大物は赤だけ（オレンジの間＝灰色の合図の間の押しは合わない。空振りには数えない）。
  if (attacker?.stalker && tierOf(attacker.atkT, red) !== 'red') return { ok: false, why: 'big' };
  if (attacker) return seen(attacker) ? { ok: true, attacker, left: attacker.atkT, tier: tierOf(attacker.atkT, redOf(attacker, red)) } : { ok: false, why: 'timing', blind: true };
  const soon = comingNear(zombies, player, pvel, pre);
  if (soon?.z.stalker && tierOf(soon.tau + windupOf(soon.z, windup), red) !== 'red') return { ok: false, why: 'big' };
  return soon ? (seen(soon.z) ? { ok: true, attacker: soon.z, early: true, left: soon.tau + windupOf(soon.z, windup), tier: tierOf(soon.tau + windupOf(soon.z, windup), red) } : { ok: false, why: 'timing', blind: true }) : { ok: false, why: 'timing' };
}

// 合図の輪の大きさ 0..1（1＝構えの始まり、0＝噛みつきの瞬間）。
export const cueLevel = (atkT, length) => Math.max(0, Math.min(1, atkT / Math.max(.05, length)));

if (typeof window !== 'undefined' && !window.skyParry) {
  const query = new URLSearchParams(location.search);
  // 12/08 から既定（本人「「合わせて押す」判定を既定にする」「ランキング版はあげない」）。`?parry=0` で 12/07 までの作り（自動のかわし・踏み台・跳ね返る空中キック）。
  const defaultOn = query.get('parry') !== '0';
  let on = defaultOn;
  const asked = parseFloat(query.get('parryWindup'));
  let windup = Number.isFinite(asked) ? Math.max(PARRY.windup, Math.min(PARRY.windupMax, asked)) : PARRY.windup;
  const askedPre = parseFloat(query.get('parryPre'));
  let pre = Number.isFinite(askedPre) ? Math.max(0, Math.min(PARRY.preMax, askedPre)) : PARRY.pre;
  const askedRed = parseFloat(query.get('parryRed'));
  let red = Number.isFinite(askedRed) ? Math.max(0, Math.min(PARRY.redMax, askedRed)) : PARRY.red;   // ?parryRed=0：1 段（前）
  let lastTier = null;
  let cueSeq = 0, whiffUntil = -9, airWhiffUntil = -9, lastAirWhiff = -99, cueSeen = -9, lastWhiff = -99, coolUntil = -9, streak = null;
  const askedCool = parseFloat(query.get('parryCool'));
  let cool = Number.isFinite(askedCool) ? Math.max(0, Math.min(PARRY.coolMax, askedCool)) : PARRY.cool;   // ?parryCool=0〜12（見比べ・測定用）
  // 12/11 から既定は延ばさない（本人「やればやるほど交わすのが難しくなる仕様はやめたい」）。`?parryCamp=1` で前（同じ所で続けると 3 → 6 → 9 → 12 s。見比べ・測定用）。
  const campOn = query.get('parryCamp') === '1';
  // 12/11 から既定：赤で技が決まったら待ちを付けない（本人「クールタイムは赤になって技が決まれば減らないでいいんじゃないかな」）。オレンジは今までの cool（3 s）。
  // 測定（模型 16 回ずつ）：ハードで走って赤を狙う人は噛まれる回数がほぼ半分（5.3 → 2.1）。ノーマルで止まったまま赤だけ合わせる人が 2 分持つ回は 5 → 10（完璧な人）。
  // 待ちの長さを変えても分けられなかった（1.5 秒・1 秒も同じ）。居座りは camp-rush.js 側で見る。
  // `?parryRedCool=秒` で赤の待ちをこの秒数に（3 で前＝赤もオレンジと同じ）、空中の赤だけ別なら `?parryRedCoolAir=秒`。付けたページの記録は channel:dev。
  const askedRedCool = parseFloat(query.get('parryRedCool')), askedRedCoolAir = parseFloat(query.get('parryRedCoolAir'));
  const clampCool = v => Math.max(0, Math.min(PARRY.coolMax, v));
  const redCool = Number.isFinite(askedRedCool) ? clampCool(askedRedCool) : 0;
  const redCoolAir = Number.isFinite(askedRedCoolAir) ? clampCool(askedRedCoolAir) : redCool;
  // 練習場の「かわし・空中キック」（practice.js）：練習中は噛まれても痛くない（c.invuln が無限）ので、その無敵では合図を止めない。
  // 同じ所で練習し続けるので、居座りの待ちの延びも掛けない（待ちは cool のまま）。
  const drill = () => window.skyPractice?.drill === true;
  const sky = () => window.__skyInternals, ce = () => sky()?.ceRef?.() ?? 0;
  const fresh = () => ({ big: 0, cool: 0, whiff: 0, whiffs: 0, early: 0, parries: 0, timing: 0, mash: 0, buffered: 0, state: 0, safe: 0, blocked: 0, cues: 0, windups: 0, red: 0, orange: 0, redAir: 0, redUp: 0,
    tierFix: 0, biteWhy: {}, biteLog: [], presses: 0, pressLog: [], lateTap: 0 });
  let stats = fresh(), press = -9, taught = -99, prev = -9, prev2 = -9, last = null, lastCe = 0, lastRunT = 0, coolWait = 1;
  let hop = null, groundY = 0, jumps = -1, wasGuard = false, guardEnd = -9;
  let seen = new WeakMap(), cued = new WeakMap(), cue = null, hud = null, w = 0, h = 0, sizeDirty = true, proj = null, dir = null;

  // 押した時刻（ゲームの時計）。エンジンのキー・ボタンの処理と同じ出来事を聞く（プログラムが入れたジャンプは数えない）。
  // 押した瞬間に画面に出ていた合図（12/10、設計書 27.4）：段は「見た色」で決める（判定の時に赤へ変わっていても、オレンジを見て押したらオレンジ）。
  //   tier：orange／red／gray（待ち）／null（合図なし）、z：合図の追手。result：その押しの判定の結果（groundJump・airKick が入れる。噛まれた理由の記録用）。
  let pressInfo = { t: -9, tier: null, z: null, result: null };
  // 大物の合図は、赤になるまで灰色（赤だけ合わせられる）。
  const bigWait = () => !!cue && !cue.hit && !!cue.z.stalker && tierOf(cue.biteAt - ce(), red) !== 'red';
  const shownTier = () => !cue || cue.hit ? null : ce() < coolUntil || bigWait() ? 'gray' : red > 0 ? tierOf(cue.biteAt - ce(), redOf(cue.z, red)) : 'one';
  const pressed = ev => {
    if (sky()?.modeRef?.() !== 'play') return;
    prev2 = prev; prev = press; press = ce(); pressInfo = { t: press, tier: shownTier(), z: cue && !cue.hit ? cue.z : null, result: null, log: null };
    notePress(ev);
  };
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) pressed(e); }, true);
  document.addEventListener('pointerdown', e => { if (e.target?.closest?.('#tJump')) pressed(e); }, true);
  // 押しの明細（12/11、設計書 27.5。本人「2 番実装して」）：噛まれた理由の「押していない」が、押していない・早すぎ・遅すぎ（噛まれた後）・空中・
  // 取りこぼしのどれかを、押した 1 回ずつで分けるための記録。動き・判定は変えない。
  // 残すのは、合図が出ている・追手が 4 m 以内・噛まれて 0.6 s 以内の押しだけ（パルクールの押しは数だけ＝presses）。直近 60 回。
  //   t：ランの時計（diagnostics.jumps と同じ）  g：床の上なら 1  st：姿勢（normal 以外のとき）  tier：押した瞬間の合図の色（orange／red／gray／null）
  //   toBite：噛みつきまでの残り（s。負＝その追手はもう噛んだ時刻を過ぎた）  cueAge：合図が出てからの秒数  d：いちばん近い追手（m）
  //   after：前に噛まれてからの秒数（0.6 s 以内のとき＝噛まれた後に押した）  lag：指が触れてからこの処理までの ms（端末の遅れ）
  //   res：その押しの判定（parry／air／timing・mash・blind・cool…／null＝ジャンプの判定まで届かなかった）
  function notePress(ev) {
    try {
      const g = sky(), c = g?.c;
      if (!c) return;
      stats.presses++;
      const now = press, r2 = v => Math.round(v * 100) / 100;
      const after = lastBite && now - lastBite.ce <= .6 ? now - lastBite.ce : null;
      let d = null;
      for (const z of g.Jt || []) {
        if (!z || z.dead || z.stalker || !z.pos || Math.abs(z.pos.y - c.pos.y) > 3) continue;
        const k = Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z);
        if (d === null || k < d) d = k;
      }
      const live = cue && !cue.hit;
      if (!live && after === null && !(d !== null && d <= 4)) return;
      if (after !== null && lastBite.pressAfter == null) { lastBite.pressAfter = r2(after); if (after <= .4) stats.lateTap++; }
      const lag = ev && Number.isFinite(ev.timeStamp) && ev.timeStamp > 0 ? Math.round(performance.now() - ev.timeStamp) : null;
      const e = { t: r2(g.z?.t ?? 0), g: c.onGround ? 1 : 0, tier: pressInfo.tier, toBite: live ? r2(cue.biteAt - now) : null, cueAge: live ? r2(now - cue.start) : null,
        d: d === null ? null : Math.round(d * 10) / 10, after: after === null ? null : r2(after), lag: lag !== null && lag >= 0 && lag < 2000 ? lag : null, res: null };
      if (c.state !== 'normal') e.st = c.state;
      pressInfo.log = e;
      stats.pressLog.push(e); if (stats.pressLog.length > 60) stats.pressLog.shift();
      if (after !== null && window.skyAutoDodge?.devNotes) window.skyAutoDodge.devNote?.(`押した：噛まれた ${after.toFixed(2)} s 後`, false);
    } catch (err) { console.warn('parry press', err); }
  }
  // その押しの判定を残す（pressInfo と押しの明細の両方）。
  const setRes = r => { if (pressInfo.t === press) { pressInfo.result = r; if (pressInfo.log) pressInfo.log.res = r; } };

  function tone(list) {
    const g = sky(), ctx = g?.Ut?.ctx;
    if (!ctx || !g.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f0, f1, a, d, type] of list) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
      gn.gain.setValueAtTime(1e-4, t); gn.gain.exponentialRampToValueAtTime(a, t + .008); gn.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(gn); gn.connect(g.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  // 合図の見せ方（12/07 夜 4。本人「相手の攻撃タイミングってなかなか難しくない？」→ 参考にしたい作り：バットマン アーカムの
  // 「殴りかかる敵の頭の上の印」とスパイダーマン（PS4）の「主人公の頭のまわりが光る」）。どれも噛みつきの構えの間だけ出し、時刻は同じ。
  //   ring  … 構えている追手の胸に白い輪。噛みつきの瞬間に縮み切る（最初の試作）
  //   head  … 構えている追手の頭の上に稲妻の印。噛みつきに向けて下から満ちる。画面の外の追手は、その向きの縁に出す
  //   sense … 自分の頭の上半分に短い波線が出て、噛みつきに向けて頭へ寄る。来る向きに矢じり（羅針盤：前＝上・後ろ＝下。後ろからでも同じ場所で分かる）
  // 見た目だけ（判定・時刻・追手の動きは同じ）。`?parryCue=ring|head|sense`、入口のキー 5・欄「合図」。
  const STYLES = ['ring', 'head', 'sense'];
  let cueStyle = STYLES.includes(query.get('parryCue')) ? query.get('parryCue') : 'sense';
  let els = null;
  const el = () => els?.[cueStyle] || null;
  const hideAll = () => { if (els) for (const k of STYLES) { els[k].hidden = true; els[k].classList.remove('hit', 'red'); els[k]._at = null; els[k]._red = false; } };
  const BOLT = 'M15 1 L3 23 H12 L8 41 L24 15 H15 L19 1 Z';
  function senseSvg() {
    let lines = '';
    for (let i = 0; i < 7; i++) {
      // 頭の上半分（左 → 上 → 右）。下半分は体に重なるので出さない。
      const a = Math.PI * (1 + i / 6), pt = (r, s) => `${(100 + Math.cos(a) * r + Math.cos(a + Math.PI / 2) * s).toFixed(1)} ${(100 + Math.sin(a) * r + Math.sin(a + Math.PI / 2) * s).toFixed(1)}`;
      lines += `M${pt(40, 0)} L${pt(45, 3.5)} L${pt(50, -3.5)} L${pt(55, 0)} `;
    }
    return `<svg viewBox="0 0 200 200" width="200" height="200"><path d="${lines}" class="ps-back"/><path d="${lines}" class="ps-line"/>`
      + `<g class="ps-dir"><path d="M60 -7 L72 0 L60 7" class="ps-back"/><path d="M60 -7 L72 0 L60 7" class="ps-line"/></g></svg>`;
  }
  function ensureCue() {
    if (els || !(hud = document.getElementById('hud'))) return el();
    const style = document.createElement('style');
    style.textContent = `#parryCue{position:absolute;left:0;top:0;width:150px;height:150px;margin:0;pointer-events:none;z-index:6;border-radius:50%;
      box-sizing:border-box;border:4px solid rgba(255,255,255,.95);box-shadow:0 0 0 2px rgba(10,16,28,.55),inset 0 0 0 2px rgba(10,16,28,.55);will-change:transform,opacity}
      #parryCue[hidden],#parryMark[hidden],#parrySense[hidden]{display:none}
      #parryCue.hit{border-color:#fff;border-width:7px;box-shadow:0 0 22px 6px rgba(255,255,255,.75);transition:transform .22s ease-out,opacity .22s ease-out}
      #parryMark{position:absolute;left:0;top:0;width:30px;height:46px;pointer-events:none;z-index:6;will-change:transform,opacity;filter:drop-shadow(0 0 5px rgba(150,215,255,.9))}
      #parryMark svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
      #parryMark .pm-out path{fill:rgba(10,16,28,.45);stroke:#fff;stroke-width:2.6;stroke-linejoin:round}
      #parryMark .pm-fill path{fill:#eaf7ff}
      #parryMark.hit{filter:drop-shadow(0 0 14px #fff);transition:transform .22s ease-out,opacity .22s ease-out}
      #parrySense{position:absolute;left:0;top:0;width:200px;height:200px;pointer-events:none;z-index:6;will-change:transform,opacity}
      #parrySense svg{display:block;overflow:visible}
      #parrySense .ps-back{fill:none;stroke:rgba(10,16,28,.55);stroke-width:7;stroke-linecap:round;stroke-linejoin:round}
      #parrySense .ps-line{fill:none;stroke:#fff;stroke-width:3.6;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgba(150,215,255,.95))}
      #parrySense.hit .ps-line{stroke-width:5}
      #parryCue.cool,#parryMark.cool,#parrySense.cool{filter:grayscale(1) brightness(.6)!important}
      #parryCue.cool{border-color:rgba(160,170,185,.55);box-shadow:none}
      #parrySense.cool .ps-line{stroke:rgba(170,180,195,.6);filter:none}
      #parryMark.cool .pm-fill path{fill:rgba(170,180,195,.5)}
      #parrySense.hit{transition:transform .22s ease-out,opacity .22s ease-out}
      #parrySense.two:not(.cool) .ps-line{stroke:#ffa53a;filter:drop-shadow(0 0 3px rgba(255,150,40,.95))}
      #parrySense.two.red:not(.cool) .ps-line{stroke:#ff3b2f;stroke-width:4.4;filter:drop-shadow(0 0 5px rgba(255,40,30,1))}
      #parryMark.two:not(.cool){filter:drop-shadow(0 0 5px rgba(255,150,40,.9))}
      #parryMark.two:not(.cool) .pm-fill path{fill:#ffa53a}
      #parryMark.two.red:not(.cool){filter:drop-shadow(0 0 8px rgba(255,40,30,1))}
      #parryMark.two.red:not(.cool) .pm-fill path{fill:#ff3b2f}
      #parryCue.two:not(.cool){border-color:#ffa53a}
      #parryCue.two.red:not(.cool){border-color:#ff3b2f;border-width:6px}`;
    document.head.append(style);
    const make = (id, html) => { const d = document.createElement('div'); d.id = id; d.hidden = true; d.setAttribute('aria-hidden', 'true'); d.innerHTML = html; hud.append(d); return d; };
    els = {
      ring: make('parryCue', ''),
      head: make('parryMark', `<svg class="pm-out" viewBox="0 0 27 42"><path d="${BOLT}"/></svg><svg class="pm-fill" viewBox="0 0 27 42"><path d="${BOLT}"/></svg>`),
      sense: make('parrySense', senseSvg()),
    };
    els.head.fill = els.head.querySelector('.pm-fill'); els.sense.arrow = els.sense.querySelector('.ps-dir');
    try { new ResizeObserver(() => { sizeDirty = true; }).observe(hud); } catch {}
    addEventListener('resize', () => { sizeDirty = true; });
    return el();
  }
  // 追手の体の点（足元から up m 上）を画面の点にする。画面の外なら、その向きの縁。
  function screenAt(g, z, up = z.dog ? .5 : 1.2) {
    up += z.dogBody?.air || 0;   // 12/15 犬の飛びつき：宙の犬の頭に付いていく（12/15 夜 2：見た目の犬がエンジンより後ろにいる分も）
    const Se = g.Se, c = g.c, V = z.dog ? window.skyDogPounce?.vis?.(z) : null;
    if (!proj) { proj = c.pos.clone(); dir = c.pos.clone(); }
    if (sizeDirty || !w) { w = hud.clientWidth; h = hud.clientHeight; sizeDirty = false; }
    proj.set(z.pos.x + (V?.dx || 0), z.pos.y + up, z.pos.z + (V?.dz || 0)).project(Se);
    if (proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < .9 && Math.abs(proj.y) < .82) return [(proj.x * .5 + .5) * w, (-proj.y * .5 + .5) * h];
    const f = Se.getWorldDirection(dir), fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl;
    const from = Se.near > .3 ? c.pos : Se.position, dx = z.pos.x - from.x, dz = z.pos.z - from.z;   // 壁の向こうに居るカメラ（camera-room.js）では、人から見た向き
    let vx = dx * -fz + dz * fx, vy = -(dx * fx + dz * fz); const len = Math.hypot(vx, vy);
    if (len < 1e-4) { vx = 0; vy = 1; } else { vx /= len; vy /= len; }
    const hx = w / 2 - 90, hy = h / 2 - (vy > 0 ? 150 : 96), t = Math.min(vx ? hx / Math.abs(vx) : Infinity, vy ? hy / Math.abs(vy) : Infinity);
    return [w / 2 + vx * t, h / 2 + vy * t];
  }
  // 自分の頭の画面の点。一人称（カメラが頭の中）や画面の外なら、画面の中ほどの少し上。
  function headAt(g) {
    const Se = g.Se, c = g.c, y = c.pos.y + 1.72;
    if (!proj) { proj = c.pos.clone(); dir = c.pos.clone(); }
    if (sizeDirty || !w) { w = hud.clientWidth; h = hud.clientHeight; sizeDirty = false; }
    if (Math.hypot(Se.position.x - c.pos.x, Se.position.y - y, Se.position.z - c.pos.z) > .8) {
      proj.set(c.pos.x, y, c.pos.z).project(Se);
      if (proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < .85 && Math.abs(proj.y) < .85) return [(proj.x * .5 + .5) * w, (-proj.y * .5 + .5) * h];
    }
    return [w / 2, h * .42];
  }
  const put = (node, text, extra) => { if (node._at !== text) { node._at = text; node.style.transform = text; } if (node.hidden) { node.classList.remove('hit'); node.style.opacity = '1'; node._op = null; node.hidden = false; } if (extra) extra(); };
  function paintCue(g) {
    // 待ちの間（合わせたかわしの後 cool 秒）は合図を暗く：合わせられないことを見せる。
    { const e = el(), dim = ce() < coolUntil || bigWait(); if (e && e._dim !== dim) { e._dim = dim; e.classList.toggle('cool', dim); } }
    if (!cue) { const e = el(); if (e && !e.hidden && !e.classList.contains('hit')) e.hidden = true; return; }
    if (!ensureCue()) return;
    const z = cue.z, gone = z.dead || z.biteHold, node = el();
    if (gone && !cue.hit) { cue = null; node.hidden = true; return; }
    if (cue.hit) { if (ce() - cue.hitAt > .25) { cue = null; hideAll(); } return; }
    const p = Math.max(0, Math.min(1, (ce() - cue.start) / Math.max(.05, cue.biteAt - cue.start))), k = 1 - p;   // p：0＝合図の始まり、1＝噛みつきの瞬間
    // 2 段の色（オレンジ → 赤）。赤に入った瞬間に短い高い音（1 回）。
    { const two = red > 0, hot = two && tierOf(cue.biteAt - ce(), redOf(cue.z, red)) === 'red';
      if (node._two !== two) { node._two = two; node.classList.toggle('two', two); }
      if (node._red !== hot) { node._red = hot; node.classList.toggle('red', hot); }
      if (hot && !cue.redAt) { cue.redAt = ce(); if (!node._dim) tone([[2300, 3000, .06, .06, 'square']]); } }
    if (cueStyle === 'ring') {
      const [x, y] = screenAt(g, z);
      put(node, `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%) scale(${(.3 + .7 * k).toFixed(2)})`);
    } else if (cueStyle === 'head') {
      const [x, y] = screenAt(g, z, z.dog ? 1.05 : 2.1), s = 1 + .25 * p;
      const clip = `inset(${((1 - p) * 100).toFixed(0)}% 0 0 0)`;
      put(node, `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%) scale(${s.toFixed(2)})`, () => { if (node.fill._clip !== clip) { node.fill._clip = clip; node.fill.style.clipPath = clip; } });
    } else {
      // 矢じりは羅針盤の向き：前＝上、後ろ＝下、左右＝左右（カメラの向きに対する、自分から追手への水平の向き）。
      const [x, y] = headAt(g), r = 1.1 - .35 * p, f = g.Se.getWorldDirection(dir), fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl;
      const dx = z.pos.x - g.c.pos.x, dz = z.pos.z - g.c.pos.z;
      const ang = Math.atan2(-(dx * fx + dz * fz), dx * -fz + dz * fx) * 180 / Math.PI, rot = `rotate(${ang.toFixed(0)}deg)`;
      put(node, `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%) scale(${r.toFixed(2)})`, () => {
        const op = ((.55 + .45 * p) * (node._dim ? .55 : 1)).toFixed(2); if (node._op !== op) { node._op = op; node.style.opacity = op; }
        if (node.arrow._rot !== rot) { node.arrow._rot = rot; node.arrow.setAttribute('transform', `translate(100 100) ${rot.replace('deg', '')}`); }
      });
    }
  }
  function hitCue() {
    const node = el();
    if (!cue || !node) return;
    cue.hit = true; cue.hitAt = ce();
    node.classList.add('hit'); node._at = null; node._op = null;
    node.style.transform = node.style.transform.replace(/scale\([^)]*\)/, `scale(${cueStyle === 'sense' ? 1.4 : 1.25})`); node.style.opacity = '0';
    if (node.fill) node.fill.style.clipPath = 'inset(0 0 0 0)';
  }

  // 床から跳んだだけでは噛みつきは外れない：追手の「届くか」（エンジンの touching：水平の距離と、高さの差 1.25 m 未満）を、
  // ふつうのジャンプの間だけ、跳ぶ前の床の高さで確かめ直す。ほかの条件（見失い・分身・無敵・縁をつかんでいる）はエンジンのまま。
  // 段の上へ跳び乗った・樽やジャンプ台で飛んだ・綱やフックのときは今までどおり（hop m より高い・ふつうのジャンプではない）。
  function installReach() {
    const Z = window.__game?.Zombie?.prototype;
    if (!Z || Z.__parryReach || typeof Z.touching !== 'function') return;
    const touching = Z.touching;
    Z.__parryReach = true;
    Z.touching = function (t) {
      if (touching.call(this, t)) return true;
      const c = sky()?.c;
      if (!on || !hop || !c || c.onGround || c.state !== 'normal' || window.skyAutoDodge?.flying) return false;
      const y = c.pos.y;
      if (y - hop.y < 0 || y - hop.y > PARRY.hop || ce() - hop.at > PARRY.hopTime) return false;
      c.pos.y = hop.y;
      const hit = touching.call(this, t);
      c.pos.y = y;
      if (hit) stats.hopHits = (stats.hopHits || 0) + 1;
      return hit;
    };
  }

  // 毎回のプレイヤーの更新の始めに auto-dodge.js が呼ぶ（床からのジャンプの判定より前）。
  function tick() {
    const g = sky(), c = g?.c;
    if (!on || !c || !g.Jt || g.modeRef?.() !== 'play') { if (cue) { cue = null; hideAll(); } hop = null; return; }
    const now = ce();
    // 新しいラン：ゲームの時計 ce が巻き戻った（検査のページ）か、ランの時計 z.t が戻った（12/11。ce はページを開いている間ずっと進むので、
    // ふつうのリトライでは巻き戻らず、記録の回数・噛まれた理由が前のランから足されたまま、待ちの時刻も前のランのまま残っていた）。
    const rt = g.z?.t ?? 0;
    if (now < lastCe - .5 || rt < lastRunT - .5) { cueSeen = -9; whiffUntil = -9; lastWhiff = -99; airWhiffUntil = -9; lastAirWhiff = -99; coolUntil = -9; streak = null; press = prev = prev2 = -9; pressInfo = { t: -9, tier: null, z: null, result: null }; guardEnd = -9; wasGuard = false; seen = new WeakMap(); stats = fresh(); hop = null; jumps = -1; lastBite = null; }
    lastCe = now; lastRunT = rt;
    installReach();
    // ふつうのジャンプ（エンジンの跳んだ回数が増えた）の間だけ、跳ぶ前の床の高さを覚える。
    const n = window.__game?.stats?.jumps || 0;
    if (c.onGround) { groundY = c.pos.y; hop = null; }
    else if (n !== jumps && jumps >= 0 && n > jumps) hop = { y: groundY, at: now };
    jumps = n;
    for (const z of g.Jt) {
      if (!z || z.dead || !z.pos || z.skyLeap) continue;
      if (!(z.atkT > 0)) { if (seen.has(z)) seen.delete(z); continue; }
      if (seen.has(z)) continue;
      seen.set(z, now);
      if ((z.stalker && !BIG_ON) || z.biteHold || z.atkT > PARRY.windupMax + .05) continue;
      stats.windups++;
      if (windup > PARRY.windup && z.atkT <= PARRY.windup + 1e-6) z.atkT += windup - PARRY.windup;   // 試作：構えを長くして比べる
      z.__parryLen = z.atkT;
    }
    // 合図：合わせられる構えのうち、いちばん早く噛む 1 体に輪を出す（技の間は出さない）。
    // 構えの pre 秒前から（予告）：このままだと構えに入る追手にも出す。噛みつきの時刻＝構えなら残りの秒数、予告なら構えまで＋構えの長さ。
    // 12/10（設計書 27.4。本人「すぐ食われたり、赤になってないのに早めに押したら障害物飛び乗れたり」）：
    //   ・合図を出す追手は、押したときに判定する追手と同じ範囲（reach 2.2 m。前は合図だけ 3.2 m まで出し、2.2〜3.2 m の追手の色で別の追手を判定していた）。
    //   ・無敵の間も、噛みつきが無敵の後に届く追手には合図を出す（前は無敵が明けた瞬間に、残りわずかの合図がいきなり出て、かわせなかった）。
    const guard = now < c.invuln && !drill();
    if (!guard && wasGuard) guardEnd = now;
    wasGuard = guard;
    let first = window.skyAutoDodge?.flying ? null : windupNear(g.Jt, c.pos), tau = 0;
    if (!first && !window.skyAutoDodge?.flying) { const k = comingNear(g.Jt, c.pos, c.vel, pre); if (k) { first = k.z; tau = k.tau; } }
    let biteAt = first ? (first.atkT > 0 ? now + first.atkT : now + tau + windupOf(first, windup)) : 0;
    if (first && guard && biteAt <= c.invuln + 1e-6) { first = null; biteAt = 0; }
    if (!first && cue && !cue.hit) { cue = null; const e = el(); if (e && e._red) { e._red = false; e.classList.remove('red'); } }   // 離れた・噛まれた後の組み付き（atkT が残る）・無敵の間に、合図を残さない
    if (first && (!cue || (!cue.hit && cue.z !== first))) {
      cue = { z: first, start: now, biteAt, hit: false }; cueSeq++;
      { const e = el(); if (e && e._red) { e._red = false; e.classList.remove('red'); } }
      if (!(now - (cued.get(first) ?? -9) < 1)) { stats.cues++; tone([[1250, 1900, .07, .09]]); }
      cued.set(first, now);
    } else if (first && cue && !cue.hit) cue.biteAt = biteAt;
    if (cue && !cue.hit) cueSeen = now;   // 合図が出ていた最後の時刻
    paintCue(g);
  }

  // 合図が出た時刻：今の合図の追手ならその始まり、前に合図を出した追手ならその時刻（出していなければ分からない＝見ていたことにする）。
  const cueAt = z => cue && cue.z === z ? cue.start : (cued.has(z) ? cued.get(z) : null);
  const weigh = (g, at, before) => judge({ now: ce(), press: at, prev: before, onGround: g.c.onGround, state: g.c.state, zombies: g.Jt, player: g.c.pos, safeUntil: drill() ? -9 : g.c.invuln, pvel: g.c.vel, pre, whiffUntil, coolUntil, cueAt: at === taught ? null : cueAt /* 止めた画面で押した：その瞬間に別の追手が噛みに来ても「見ていない」にしない */, red, windup });
  // 今ジャンプを押したら（もう押してあれば、その押しが）かわしになるか（12/30、docs/TRAP_SPOTS_2026-12-29.md の 13 章、`?cueYield=0` で前）。壁の技・つながる道・乗り越え・決め技は、これが真の間だけ譲る。
  //   前は合図が見えている間ずっと譲っていたので、かわしに数えない押し（合図が出て see 秒より前・連打・空振りの後）と、着く所が無くて出なかったかわしが、
  //   どちらにもならず、ただのジャンプになっていた。実プレイ（12/29）：谷の壁の根もとで輪を見て押し、合図が出て 0.08・0.10 秒だったので奈落へ＝2 回ともそこで負けた。
  const YIELD = query.get('cueYield') !== '0'; let noRoom = -99;   // noRoom：着く所が無くて、かわせなかった押し
  function takes() {
    const g = sky(), c = g?.c; if (!on || !cue || cue.hit || !c) return false;
    if (!c.onGround || c.state !== 'normal' && c.state !== 'slide') return !(YIELD && c.state === 'normal' && window.skyFlow?.autoFresh);   // 宙は今までどおり（空中キックが先）。走って自動で跳んだ直後 0.3 秒だけは譲らない：空中キックが必ず断る間なので、押しがどちらにもならず消えていた（決め技に切り替わる）
    const live = c.jumpBuf > 0; return !(live && press === noRoom) && weigh(g, live ? press : ce(), live ? prev : press).ok;
  }
  // そばに出せる技があるか（かわしの着く所が無かった押しを渡す先）
  const other = () => { const V = window.skyFlowVault, free = q => !!q && !q.why; return !!(window.skyTownLine?.canDive?.() || window.skyLineMoves?.next?.() || window.skyAscent?.next?.() || window.skyWallKicks?.next?.() || V?.enabled && (free(V.look()) || free(V.lookGap(true)))); };
  // エンジンの床からのジャンプ（踏み台 Kf の入口）が、判定「合わせて押す」のときに呼ぶ。true＝かわしの技が出た（ジャンプは出さない）。
  function groundJump() {
    const g = sky(), c = g?.c, A = window.skyAutoDodge;
    if (!on || !c || !A?.enabled || press === noRoom) return false;
    const v = weigh(g, press, prev);
    last = v.ok ? 'parry' : v.why;
    setRes(last);
    if (!v.ok) {
      stats[v.why]++; if (v.blind) stats.blind = (stats.blind || 0) + 1;
      // 空振り：追手がそばにいるのに合図の外で押した（当てずっぽう）→ しばらく「合わせた」にならない。
      if (v.why === 'timing' && press - cueSeen > PARRY.whiffGrace && g.Jt.some(z => z && !z.dead && !z.stalker && z.pos && Math.abs(z.pos.y - c.pos.y) < PARRY.height && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < PARRY.whiffRange)) { whiffUntil = press + (press - lastWhiff < PARRY.whiffStreak ? PARRY.whiffMax : PARRY.whiff); lastWhiff = press; stats.whiffs++; }
      return false;
    }
    const at = { x: c.pos.x, z: c.pos.z };   // 技で動く前の所
    // 段は押した瞬間に見えていた色（同じ追手の合図を見て押したとき）。判定の色と違ったら数える（tierFix）。
    const tier = v.tier && pressInfo.t === press && pressInfo.z === v.attacker && (pressInfo.tier === 'red' || pressInfo.tier === 'orange') ? pressInfo.tier : v.tier;
    if (tier !== v.tier) stats.tierFix++;
    // 赤：追手を蹴って、近くに乗れる物があればその上へ（auto-dodge.js が出せなければ今までの技。どちらも赤のよろけ・大きいスロー）。
    // オレンジ：今までの技で、着地は床へだけ（物の上へは乗らない。12/10、本人「オレンジでは物に乗れなくていい」）。
    // 画面を止めて押してもらった押し（taught。stop-guide.js・first-night.js）だけ：床に着く所が無くなっていたら、物の上・赤の技でもよい（2027-01-02。止めて押させたのに、ただのジャンプになって噛まれる、を無くす）。
    const dodge = (red, floorOnly) => A.tryDodge(v.attacker, { manual: true, red, floorOnly });
    if (!dodge(tier === 'red', tier === 'orange') && !(taught === press && (dodge(false, false) || dodge(true, false)))) { last = 'blocked'; stats.blocked++; setRes(last); if (!YIELD) return false; noRoom = press; return other(); }   // 着く所が無い：技が出せる所なら、跳ばずに次の歩で技へ渡す（押しは残っている）
    stats.parries++; if (v.early) stats.early++;
    // 12/19：ジャンプの押しの記録（telemetry-probe.js）に「かわしに使った」と残す。前は「不発」と同じ not_accepted のままで、
    // 記録の上では地上の不発が 423 回あるように見えた（docs/PERF_CONTROLS_2026-12-19.md）。記録だけで、動きは変えない。
    try { window.skyTelemetryProbe?.jumpAccepted(sky()?.z?.t ?? 0, 'parry'); } catch {}
    lastTier = tier; if (tier) stats[tier]++; if (tier === 'red' && A.flightInfo?.up) stats.redUp++;
    spend(at, tier);
    if (!cue || cue.z !== v.attacker) cue = { z: v.attacker, start: ce(), biteAt: ce() + (v.attacker.atkT || windup), hit: false };
    hitCue(); tone([[1500, 2400, .09, .12], [2250, 3300, .05, .18, 'sine']]);
    document.body.dataset.skyParry = JSON.stringify({ parries: stats.parries, last, tier: lastTier });
    return true;
  }

  // ゲージを空にする（合わせたかわし・空中キック）。at：技で動く前の所（同じ所で続けたら待ちが延びる）。
  function spend(at, tier = null, air = false) {
    const mine = tier === 'red' ? (air ? redCoolAir : redCool) : null;
    const w = parryWait(mine ?? Math.max(0, cool - (window.skySkills?.has?.('parry') ? 1 : 0)) /* 12/20 スキル「かわしの待ち −1秒」（skill-tree.js） */, campOn && !drill() ? streak : null, at, ce()); streak = w.streak; coolWait = Math.max(.05, w.wait); coolUntil = ce() + w.wait; stats.camp = Math.max(stats.camp || 0, streak.n);
  }
  // ゲージ（0..1、1＝使える）：合わせたかわし・空中キックの後の待ち。auto-dodge.js がスキル欄の左に描く。
  // 空振りの待ちは出さない（追手のそばで跳ぶたびにゲージが揺れる。パルクールでは追手のそばでいつも跳ぶ）。空振りは床での「合わせた」だけを止める。
  function gauge() {
    const now = ce();
    return Math.max(0, Math.min(1, coolUntil > now ? 1 - (coolUntil - now) / coolWait : 1));
  }

  // 空中キック（12/08、設計書 25 章。本人「空中キック使うと自ら交わしゲージを消費してゾンビキックで相手を退かせて、近くに障害物あればそこに着地とかどう？それもマトリックスで」）。
  // エンジンの空中キック（ah）が、判定「合わせて押す」のときに呼ぶ。空中で押した瞬間に：ゲージが満ちていて、前 2.5 m 以内の追手に合図が出ていれば
  // 蹴ってどかし、近くの乗れる物（無ければ床）へ着地する（auto-dodge.js の airKick。大きいスロー）。ゲージは空になる（合わせたかわしと同じ待ち）。
  // 出さないとき（ゲージが溜まっていない・前に追手がいない・着地できる所が無い・連打）は false＝ふつうの空中の技。
  // 連打よけ：この押しの前の前の押しが lock 秒以内（1 秒に 3 回以上押している）か、跳んだ押しから airGap 秒以内なら出さない。跳んでから合図を見て押すだけなら当たらない。
  function airKick() {
    const g = sky(), c = g?.c, A = window.skyAutoDodge;
    if (!on || !c || !A?.airKick || c.onGround || c.state !== 'normal' || A.flying) return false;
    const now = ce();
    if (now - press > PARRY.fresh + 1e-6) return false;   // プログラムが入れたジャンプ
    const note = r => { setRes(r); return false; };
    if (window.skyFlow?.autoFresh) { c.jumpBuf = 0; return note('autoJump'); }   // 12/22 かんたん操作の自動ジャンプの直後 0.3 s：同じ縁で人も押した分。空中の押しに数えない（flow-feel.js）
    if (press - prev2 < PARRY.lock || press - prev < PARRY.airGap - 1e-6) { stats.airMash = (stats.airMash || 0) + 1; return note('airMash'); }
    if (press < airWhiffUntil - 1e-6) { stats.airWhiff = (stats.airWhiff || 0) + 1; return note('airWhiff'); }
    if (gauge() < 1) { stats.airCool = (stats.airCool || 0) + 1; return note('airCool'); }
    const target = airTargetOf(g, c);
    // 合図に合わせて押した（床の「合わせて押す」と同じ決まり）：その追手に合図が出ていて（構え・予告）、合図から see 秒以上たってから押した。
    // 合図を求めないと、連打の 2 回めがいつも空中で当たり、3 秒ごとに蹴れた（押し方の模型、設計書 25.1）。
    const shown = target && cue && !cue.hit && cue.z === target ? cue.start : null;
    if (shown === null || press - shown < PARRY.see - 1e-6) {
      if (!target) { stats.airNoTarget = (stats.airNoTarget || 0) + 1; note('airNoTarget'); }
      else if (shown === null) { stats.airNoCue = (stats.airNoCue || 0) + 1; note('airNoCue'); }
      else { stats.airBlind = (stats.airBlind || 0) + 1; note('airBlind'); }
      // 空中の空振り：追手のそばで、合図の外で空中で押した → しばらく空中キックは出ない（床の空振りと同じ秒数。床の空振りとは別に数える＝
      // 跳んでから合図を見て蹴るのは止めない）。これが無いと、連打の空中の押しが合図にたまたま当たって蹴れ、連打が何もしないより得をした（設計書 25.1）。
      if (press - cueSeen > PARRY.whiffGrace && g.Jt.some(z => z && !z.dead && !z.stalker && z.pos && Math.abs(z.pos.y - c.pos.y) < PARRY.height + 1 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < PARRY.whiffRange)) {
        airWhiffUntil = press + (press - lastAirWhiff < PARRY.whiffStreak ? PARRY.whiffMax : PARRY.whiff); lastAirWhiff = press; stats.airWhiffs = (stats.airWhiffs || 0) + 1;
      }
      return false;
    }
    const at = { x: c.pos.x, z: c.pos.z };
    // 2 段の合図：赤なら乗れる物を広く探す（無ければ床）、オレンジなら床へだけ。1 段（?parryRed=0）は前のまま（乗れる物があればそこ）。
    // 段は押した瞬間に見えていた色（床と同じ）。
    const judged = tierOf(cue.biteAt - now, redOf(cue.z, red));
    const tier = judged && pressInfo.t === press && pressInfo.z === target && (pressInfo.tier === 'red' || pressInfo.tier === 'orange') ? pressInfo.tier : judged;
    if (tier !== judged) stats.tierFix++;
    if (!A.airKick(target, { red: tier === 'red', floorOnly: tier === 'orange' })) { stats.airBlocked = (stats.airBlocked || 0) + 1; return note('airBlocked'); }
    note('air');
    stats.airKicks = (stats.airKicks || 0) + 1; last = 'air'; lastTier = tier;
    try { window.skyTelemetryProbe?.jumpAccepted(sky()?.z?.t ?? 0, 'air_kick'); } catch {}
    if (tier) stats[tier]++; if (tier === 'red') { stats.redAir++; if (A.flightInfo?.up) stats.redUp++; }
    spend(at, tier, true);
    if (!cue || cue.z !== target) cue = { z: target, start: now, biteAt: now + .01, hit: false };
    hitCue(); tone([[1500, 2400, .09, .12], [2250, 3300, .05, .18, 'sine']]);
    document.body.dataset.skyParry = JSON.stringify({ parries: stats.parries, airKicks: stats.airKicks, last, tier: lastTier });
    return true;
  }
  const airTargetOf = (g, c) => window.skyAutoDodge?.airTarget?.(c.pos, c.vel, { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) }, g.Jt) || null;

  // 噛まれた理由（計測、12/10、設計書 27.4。本人「すぐ食われたり、赤になってないのに早めに押したら障害物飛び乗れたり」）。動きは変えない。
  // エンジンの噛みつき（Dd）は必ず auto-dodge.js の tryDodge を通るので、そこから呼ばれる（無敵の間の噛みつきは来ない）。
  //   cool：合図は出ていたが待ち（灰色）の間／noCue：その追手に合図が出ていなかった／late：合図が出てから see＋0.08 s より前に噛まれた（見てから押せない）
  //   rejected：合図の間に押したが「合わせた」にならなかった（理由は res）／whiffLock：空振りの待ちの間／noPress：合図は間に合っていたが押していない
  // 回数は stats.biteWhy、直近 40 回の明細は stats.biteLog（プレイ記録の diagnostics.perf.parry）。?redWhy=1 では画面にも出す。
  const BITE_TEXT = { cool: '待ちの間（灰色）', noCue: '合図なし', late: '合図が遅い', rejected: '押したが不成立', whiffLock: '空振りの待ちの間', noPress: '押していない' };
  const RES_TEXT = { mash: '連打（前の押しから 0.8 s 以内）', whiff: '空振りの待ち', blind: '合図を見る前（出て 0.12 s 以内）', timing: '合図の外', buffered: '押してから間が空いた',
    state: '床の上でない', safe: '無敵の間', cool: '待ちの間', big: '大物は赤だけ（灰色の間）', blocked: '技を出せる場所がない', airMash: '空中の連打', airWhiff: '空中の空振りの待ち', airCool: 'ゲージ待ち',
    airNoTarget: '前 2.5 m に追手なし', airNoCue: '前の追手に合図なし', airBlind: '合図を見る前', airBlocked: '着地できる所なし', parry: '合わせた', air: '空中キック' };
  function bitten(z) {
    try {
      const g = sky(), c = g?.c;
      if (!on || !c || !z?.pos) return null;
      const now = ce(), mine = !!cue && !cue.hit && cue.z === z, lead = mine ? now - cue.start : null;
      const pr = pressInfo.t > -9 && now - pressInfo.t < 1.5 ? pressInfo : null, len = z.__parryLen ?? null;
      let why;
      if (mine && now < coolUntil) why = 'cool';
      else if (!mine) why = 'noCue';
      else if (lead < PARRY.see + .08) why = 'late';
      else if (pr && pr.t >= cue.start - .02) why = 'rejected';
      else if (now < whiffUntil) why = 'whiffLock';
      else why = 'noPress';
      const r2 = v => Math.round(v * 100) / 100;
      const e = { t: Math.round(now * 10) / 10, rt: Math.round((g.z?.t ?? 0) * 100) / 100, map: window.SKY_TEMPLE_MAP ? 'temple' : 'town', why, res: why === 'rejected' ? pr.result || 'unhandled' : null,
        lead: lead === null ? null : r2(lead), len: len === null ? null : r2(len), bump: len !== null && len < .2, afterGuard: r2(now - guardEnd) < 1 ? r2(now - guardEnd) : null,
        press: pr ? r2(now - pr.t) : null, pressTier: pr?.tier ?? null, d: r2(Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z)), dy: r2(z.pos.y - c.pos.y),
        air: !c.onGround, state: c.state, kind: z.dog ? 'dog' : z.stalker ? 'stalker' : null, at: [Math.round(c.pos.x * 10) / 10, Math.round(c.pos.y * 10) / 10, Math.round(c.pos.z * 10) / 10] };
      stats.biteWhy[why] = (stats.biteWhy[why] || 0) + 1;
      stats.biteLog.push(e); if (stats.biteLog.length > 40) stats.biteLog.shift();
      lastBite = e; Object.defineProperty(e, 'ce', { value: now, enumerable: false });   // ce：押しの明細の after 用（記録には出さない）
      const A = window.skyAutoDodge;
      if (A?.devNotes) {
        let s = `噛まれた：${BITE_TEXT[why]}`;
        if (why === 'late') s += `（出てから ${e.lead.toFixed(2)} s${e.bump ? '・体当たり' : ''}${e.afterGuard !== null ? '・無敵明け' : ''}）`;
        else if (why === 'rejected') s += `（${RES_TEXT[e.res] || e.res}）`;
        else if (why === 'noCue') s += `（${e.d.toFixed(1)} m・高さ ${e.dy.toFixed(1)} m${e.air ? '・空中' : ''}${e.bump ? '・体当たり' : ''}）`;
        else if (why === 'noPress') s += `（合図から ${e.lead.toFixed(2)} s${e.air ? '・空中' : ''}）`;
        A.devNote?.(s, false);
      }
      return e;
    } catch (err) { console.warn('parry bitten', err); return null; }
  }
  let lastBite = null;
  // プレイ記録へ：diagnostics.perf.parry（auto-dodge.js の autoDodge と同じ道。記録を送る人だけ・?perf=0 で止まる）。
  { let tries = 0; const timer = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.parryAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf);
      perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, parry: { ...stats, biteWhy: { ...stats.biteWhy }, biteLog: stats.biteLog.map(e => ({ ...e })), pressLog: stats.pressLog.map(e => ({ ...e })) } } : v; };
      perf.parryAttached = true;
    }
    if (perf?.parryAttached || ++tries > 120) clearInterval(timer);
  }, 500); }

  // 既定と違う決まりで遊んだページの記録は channel:dev（本番のランキングに混ぜない。AGENTS.md 1 章）：
  // 判定を切った（`?parry=0`・入口で切り替えた）、押さなければ自動のかわし（`?dodgeAuto=1`）、構え・予告・待ちの長さを変えた（`?parryWindup=` など）。
  // 既定の判定（12/08 から）で遊んだ記録は、ふつうにランキングへ（版は上げていない＝本人の判断）。
  const tuned = ['parryWindup', 'parryPre', 'parryCool', 'parryRedCool', 'parryRedCoolAir', 'parryCamp', 'parryRed', 'dodgeAuto', 'redOver', 'redOrder', 'redFar', 'redClimb', 'redFine', 'dodgeSkim', 'redBig', 'bigTop'].some(k => query.has(k));
  let guarded = false;
  function guardRecords() {
    if (guarded) return;
    const rec = window.skyRunRecording;
    if (!rec?.submit) { setTimeout(guardRecords, 200); return; }
    guarded = true;
    const submit = rec.submit;
    rec.submit = (record, ...rest) => submit({ ...record, channel: 'dev' }, ...rest);
    document.documentElement.dataset.skyParryRecords = 'dev';
  }

  window.skyParry = {
    config: PARRY, judge, windupNear, tick, groundJump, airKick, bitten, get lastBite() { return lastBite; }, get gauge() { return gauge(); },
    get on() { return on; }, set on(v) { on = !!v; if (on !== defaultOn) guardRecords(); if (!on) { cue = null; hideAll(); } document.documentElement.classList.toggle('sky-parry', on); },
    get windup() { return windup; }, set windup(v) { windup = Math.max(PARRY.windup, Math.min(PARRY.windupMax, +v || PARRY.windup)); },
    get stats() { return stats; }, get last() { return last; }, get cue() { return cue && { atkT: cue.z.atkT, start: cue.start, biteAt: cue.biteAt, hit: cue.hit }; }, get cueSeq() { return cueSeq; }, get whiffLeft() { return Math.max(0, whiffUntil - ce()); }, get airWhiffLeft() { return Math.max(0, airWhiffUntil - ce()); }, get coolLeft() { return Math.max(0, coolUntil - ce()); }, get campStreak() { return streak?.n || 0; }, get cool() { return cool; }, set cool(v) { cool = Math.max(0, Math.min(PARRY.coolMax, +v || 0)); },
    // 噛みつきの溜めを描く 1 体（合図と同じ追手・同じ時間。dodge-show.js が骨を曲げる）。p：0＝合図の始まり、1＝噛みつき。`?parryPose=0` で描かない。
    get wind() { if (!on || !cue || cue.hit || cue.z.dead || cue.z.skyLeap || query.get('parryPose') === '0') return null; return { z: cue.z, p: Math.max(0, Math.min(1, (ce() - cue.start) / Math.max(.05, cue.biteAt - cue.start))), left: Math.max(0, cue.biteAt - ce()) }; },
    get pre() { return pre; }, set pre(v) { pre = Math.max(0, Math.min(PARRY.preMax, +v || 0)); },
    // 2 段の合図の赤の長さ（s。0＝1 段）と、直近の合わせた押しの段。確認用の入口で変えたら記録は channel:dev。
    get red() { return red; }, set red(v) { red = Math.max(0, Math.min(PARRY.redMax, +v || 0)); if (Math.abs(red - PARRY.red) > 1e-6) guardRecords(); },
    get lastTier() { return lastTier; },
    // 今の合図の段（orange／red／null）。
    get tier() { return cue && !cue.hit ? tierOf(cue.biteAt - ce(), redOf(cue.z, red)) : null; },
    get takes() { return YIELD ? takes() : !!this.tier; },   // 今の押しは、かわしになるか（技の側は、この間だけ譲る）
    get shown() { return shownTier(); },   // 画面に出ている合図の色（orange／red／gray／one／null。大物は赤まで gray）
    // 検査用：押した時刻を直接入れる。
    press: pressed, teach() { this.press({}); taught = press; },   // teach：画面を止めて押してもらった押し
    reset() { lastTier = null; cueSeen = -9; whiffUntil = -9; lastWhiff = -99; airWhiffUntil = -9; lastAirWhiff = -99; coolUntil = -9; streak = null; press = prev = prev2 = -9; pressInfo = { t: -9, tier: null, z: null, result: null }; guardEnd = -9; wasGuard = false; seen = new WeakMap(); stats = fresh(); cue = null; last = null; hop = null; lastBite = null; hideAll(); },
    get hop() { return hop; },
    // 12/28 教える場面（first-night.js）：合図は残したまま、前の押し・空振り・技の後の待ちだけ忘れる。
    fresh() { press = prev = prev2 = whiffUntil = airWhiffUntil = coolUntil = -9; },
    // 場面を作り直した（確認用の入口）：押した時刻と合図だけ忘れる。数は残す。
    forget() { cueSeen = -9; whiffUntil = -9; lastWhiff = -99; airWhiffUntil = -9; lastAirWhiff = -99; coolUntil = -9; streak = null; press = prev = prev2 = -9; pressInfo = { t: -9, tier: null, z: null, result: null }; guardEnd = -9; wasGuard = false; seen = new WeakMap(); cued = new WeakMap(); cue = null; hop = null; hideAll(); },
    // 合図の見せ方（ring／head／sense）。
    get cueStyle() { return cueStyle; }, set cueStyle(v) { if (STYLES.includes(v)) { hideAll(); cueStyle = v; } }, cueStyles: STYLES,
    // 今の見せ方の合図が画面に出ているか（検査用）。
    get cueShown() { const e = el(); return !!e && !e.hidden; },
  };
  if (on) document.documentElement.classList.add('sky-parry');
  if (!defaultOn || tuned) guardRecords();
}
