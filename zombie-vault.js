// ゾンビ越え（2026-12-06）。近くのゾンビへ向かってジャンプすると、肩に手をついて頭上を越える。
// 跳ぶ・越える動き自体は従来の「踏み台」（各ページの Kf：上へ 9.5 m/s、前へ 7 m/s 以上、相手は 0.8 s よろける）。
// ここで足したもの：
//   1. 立ち止まっていても出る（Kf 側）。歩きより遅いときは体の向き、1.5 m 以内のゾンビだけ（走っているときは従来どおり 1.9 m）。
//   2. 体の動き（human-view.js が pose() を読む）：乗り越えの姿勢で前へ体を倒して越える。
//   3. ジャスト：ゾンビが攻撃の構えに入っている間（atkT > 0、0.3 s）か、構えに入る直前（1.2 m 以内・次の攻撃を待っていない）に跳ぶと、
//      周り 2.5 m のゾンビもまとめてよろける（1.0 s、外へ 3 m/s 押す。噛まれたときの押し返し bite-shove.js と同じ距離感）。
//      体は側転で越え、短い効果音と画面の光。失敗して噛まれたら従来どおり（噛まれ→押し返し）。
// 見た目と、ゾンビの「よろけ」だけ。人の速さ・スコア・ランキングの版は変えない。`?zombieVault=0` で 2・3 を外す（1 は Kf の変更なので残る）。
// 12/06（続き）自動のかわし（auto-dodge.js）の体の動きもここで出す（play(kind, duration)。kind は over / spin / roll / crowd）。
// 12/06 STEP 3：playMove(kind, duration, facing, delay)。体を「技の向き」へ向け（facing＝体の向きからのずれ、カメラは動かさない）、
//   宙返りの回転は下の vaultPose、手足の形は human-dodge.js の決めポーズ（層が足りる端末だけ。足りない端末は回転と乗り越えの姿勢）。
//   wall（壁キック）は壁へ寄って登る delay の間は姿勢を出さず、向きだけ壁へ。終わったら向きを 0.2 s で戻す。
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 12/15 夜 2 横でんぐり返し（犬の下をくぐる、docs/DOG_POUNCE_2026-12-15.md 6.8）：体は腰（0.92 m）を軸に回るので、丸まった体が床から浮く。
// その浮き（m、技の割合ごと。旧市街で測った値）だけ下げて、体を床に付けたまま転がす。見た目だけ。?sideRollLow=0 で前。
export const SIDE_ROLL_LIFT = Object.freeze([[0, 0], [0.033, 0], [0.1, 0], [0.167, 0.02], [0.233, 0.05], [0.3, 0.17], [0.367, 0.25], [0.433, 0.24], [0.5, 0.21], [0.567, 0.38], [0.633, 0.47], [0.7, 0.45], [0.767, 0.28], [0.833, 0.13], [0.9, 0], [0.967, 0], [1, 0]].map(Object.freeze));
export function sideRollLift(p, T = SIDE_ROLL_LIFT) {
  if (!(p > T[0][0])) return T[0][1];
  for (let i = 1; i < T.length; i++) if (p <= T[i][0]) { const [a, va] = T[i - 1], [b, vb] = T[i]; return va + (vb - va) * (p - a) / (b - a); }
  return T[T.length - 1][1];
}
const sideRollLow = typeof location === 'undefined' || new URLSearchParams(location.search).get('sideRollLow') !== '0';
const TAU = Math.PI * 2;

export const ZOMBIE_VAULT = Object.freeze({
  duration: .5,          // s 普通の越え
  justDuration: .6,      // s 側転
  justReady: 1.2,        // m 構えに入る直前とみなす距離
  crowdRadius: 2.5,      // m ジャストでよろける範囲
  crowdStun: 1.0,        // s
  crowdPush: 3,          // m/s 外へ（よろけ中は exp(-3.5 t) で止まるので約 0.9 m）
  targetStun: 1.2        // s ジャストのときの踏み台の相手
});

// 技の型（12/08、設計書 23 章）：同じ技でも毎回同じ動きにしない。型ごとに回転（vaultPose）と姿勢の並び（human-dodge.js の DODGE_MOVES の clip）が違う。
// 左右（mirror）は体を左右反転して出す（踏む足・蹴る足・壁に突く足が逆）。足がかりの連続は最後まで同じ側。
// 選ぶ乱数は自前（ゲームの乱数に触らない）。同じ技で前と同じ型は続けない。?dodgeStyle=0 で前（いつも 1 つめ・右）、?dodgeStyle=<型の名前> でその型だけ、
// ?dodgeMirror=0|1 で左右を固定（1＝反転）。見た目だけ（位置・時間・当たりは同じ）。
export const MOVE_STYLES = Object.freeze({
  roll: ['dive', 'shoulder'],       // 飛び込み前転／肩から斜めに転がる
  over: ['handstand', 'tuck'],      // 倒立越え／手を着かずに抱え込みの前宙で越える
  kick: ['split', 'tuck'],          // 蹴って開脚の後方宙返り／抱え込みの後方宙返り
  wall: ['layout', 'tuck'],         // 壁を蹴って伸身／抱え込み
  stomp: ['layout', 'tuck'],        // 頭を蹴って伸身の前宙／抱え込みの前宙
  relay: ['flip', 'pop'],           // 頭から頭へ前宙／回らずに跳び移る（飛び石）
  sideRoll: ['tuck', 'shoulder'],   // 12/15 横でんぐり返し：抱え込んで横へ 1 回転／肩から斜めに入って横へ 1 回転
});
// 型 → 姿勢の並びの名前（DODGE_MOVES のキー。無ければ技の名前のまま）。
export const STYLE_CLIPS = Object.freeze({ 'roll:shoulder': 'rollShoulder', 'over:tuck': 'overTuck', 'kick:tuck': 'kickTuck', 'wall:tuck': 'wallTuck', 'stomp:tuck': 'stompTuck', 'relay:pop': 'relayPop' });
// 型を選ぶ。last：技ごとの前の型。rnd：0..1 を返す関数。force：?dodgeStyle の値（'0'＝いつも 1 つめ、型の名前＝その型だけ）。
export function pickStyle(kind, last, rnd, force = null) {
  const list = MOVE_STYLES[kind];
  if (!list) return null;
  if (force === '0') return list[0];
  if (force && list.includes(force)) return force;
  const rest = list.length > 1 ? list.filter(x => x !== last) : list;
  return rest[Math.min(rest.length - 1, Math.floor(rnd() * rest.length))];
}

// zombies: { pos:{x,y,z}, atkT, atkCD, stun, dead, stalker }。player: { x, y, z }。
export function isJust(target, zombies, player) {
  const ready = z => !z.dead && !z.stalker && !(z.stun > 0) &&
    (z.atkT > 0 || (z.atkCD <= 0 && Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < ZOMBIE_VAULT.justReady && Math.abs(z.pos.y - player.y) < 1.2));
  return ready(target) || zombies.some(z => z !== target && z.atkT > 0 && !z.dead && !z.stalker &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < 1.6 && Math.abs(z.pos.y - player.y) < 1.2);
}

export function crowdAround(zombies, player, target) {
  return zombies.filter(z => z !== target && !z.dead && !z.stalker &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < ZOMBIE_VAULT.crowdRadius && Math.abs(z.pos.y - player.y) < 1.2);
}

// phase 0..1。pitch：前へ倒す（腰中心）。roll：側転（進む向きを軸に1回転）。clip：乗り越えの姿勢の進み。
export function vaultPose(just, phase, style = null, mirror = 1) {
  const p = clamp(phase);
  // 型（12/08）。m：左右（反転した体では、斜め・横の回りも逆）。
  const m = mirror < 0 ? -1 : 1;
  if (style === 'shoulder' && just === 'roll') return { pitch: Math.PI / 2 * smooth(0, .18, p) + 1.5 * Math.PI * smooth(.18, .82, p), twist: 0, roll: m * .55 * Math.sin(Math.PI * smooth(.12, .84, p)), clip: smooth(0, .3, p) * (1 - smooth(.8, 1, p)) };
  if (style === 'tuck' && just === 'over') return { pitch: TAU * smooth(.14, .76, p), twist: 0, roll: 0, clip: smooth(.05, .45, p) * (1 - smooth(.8, 1, p)) };
  if (style === 'tuck' && just === 'kick') return { pitch: -.3 * smooth(0, .18, p) * (1 - smooth(.18, .32, p)) - TAU * smooth(.28, .78, p), twist: 0, roll: 0, clip: smooth(.35, .55, p) * (1 - smooth(.8, 1, p)) };
  if (style === 'tuck' && just === 'wall') return { pitch: -TAU * smooth(.28, .78, p), twist: 0, roll: 0, clip: smooth(.3, .5, p) * (1 - smooth(.8, 1, p)) };
  if (style === 'tuck' && just === 'stomp') return { pitch: TAU * smooth(.12, .7, p), twist: 0, roll: 0, clip: smooth(.1, .4, p) * (1 - smooth(.76, 1, p)) };
  if (style === 'pop' && just === 'relay') return { pitch: .22 * Math.sin(Math.PI * p), twist: 0, roll: m * .1 * Math.sin(Math.PI * p), clip: 0 };
  // 自動のかわし（auto-dodge.js）。spin：縦の軸で1回転ひねる。roll：前へ飛び込んで丸まって1回転。
  // over：相手の頭上を前宙で越える。crowd：壁を蹴るように一度体を後ろへ倒し、群れの頭上を前宙で越える。
  // hop：動きを減らす設定のときの横っ跳び（回転なし）。
  // 12/15 横でんぐり返し（犬にオレンジ。auto-dodge.js の sideRoll）：体は犬を向いたまま、進む向き（体の横）へ床を 1 回転転がる。
  // mirror：転がる側（+1＝体の右へ、−1＝左へ。playMove の opts.side）。shoulder は肩から入るので、少し前へ倒れる。
  if (just === 'sideRoll') { const lean = style === 'shoulder' ? .55 : .2;
    // 12/16：沈む（0.1 s）→ 床を 1 回転がる → 立つ（丸まったまま滑らせない）。
    return { pitch: lean * Math.sin(Math.PI * smooth(0, .9, p)), twist: 0, roll: -m * TAU * smooth(.12, .84, p), clip: smooth(0, .16, p) * (1 - smooth(.8, 1, p)) }; }
  // 12/25 殴り飛ばされる（big-attack.js）：腹を折って後ろへ飛び → 後ろへ 1 回転 → 足から着いて滑る。
  if (just === 'blown') return { pitch: -.42 * smooth(0, .12, p) * (1 - smooth(.4, .6, p)) - TAU * smooth(.34, .9, p), twist: 0, roll: 0, clip: smooth(.3, .6, p) * (1 - smooth(.82, 1, p)) };
  if (just === 'hop') return { pitch: .12 * Math.sin(Math.PI * p), twist: 0, roll: 0, clip: 0 };
  if (just === 'spin') return { pitch: .18 * Math.sin(Math.PI * p), twist: TAU * smooth(.04, .8, p), roll: 0, clip: 0 };
  // roll：体を伸ばして飛び込み（0.2 で水平）、丸まって前転、立ち上がる。
  if (just === 'roll') return { pitch: Math.PI / 2 * smooth(0, .2, p) + 1.5 * Math.PI * smooth(.2, .84, p), twist: 0, roll: 0, clip: smooth(0, .3, p) * (1 - smooth(.8, 1, p)) };
  // over：踏み込み → 倒立（0.45 で逆さ。auto-dodge.js の over はこのとき相手の真上）→ 腰を折って抜け → 丸まり → 三点着地。
  if (just === 'over') return { pitch: TAU * smooth(.08, .82, p), twist: 0, roll: 0, clip: smooth(.05, .6, p) * (1 - smooth(.85, 1, p)) };
  // wall：壁の2歩（0〜0.24）は回転なし（反りは姿勢）、蹴り離して後ろへ宙返り。
  if (just === 'wall') return { pitch: -TAU * smooth(.26, .86, p), twist: 0, roll: 0, clip: smooth(.3, .6, p) * (1 - smooth(.82, 1, p)) };
  // kick：膝を引いて蹴る（少し反る）→ 反動で後ろへ宙返り（0.5 付近で逆さ・開脚）→ 着地。
  if (just === 'kick') return { pitch: -.3 * smooth(0, .18, p) * (1 - smooth(.18, .32, p)) - TAU * smooth(.26, .88, p), twist: 0, roll: 0, clip: smooth(.35, .6, p) * (1 - smooth(.85, 1, p)) };
  // 足がかりの連続（12/06 夜、auto-dodge.js の chain）。crowd：沈んで跳び、膝を引いて頭へ（回らない。最後は片足を下へ）。
  // stomp：頭を蹴って伸身の前宙 → 三点着地。relay：頭を蹴って前宙 → 次の頭へ片足を下ろす。
  if (just === 'crowd') return { pitch: -.3 * smooth(0, .18, p) * (1 - smooth(.3, .62, p)) + .12 * smooth(.6, 1, p), twist: 0, roll: 0, clip: 0 };
  if (just === 'stomp') return { pitch: TAU * smooth(.1, .84, p), twist: 0, roll: 0, clip: smooth(.1, .5, p) * (1 - smooth(.84, 1, p)) };
  if (just === 'relay') return { pitch: TAU * smooth(.08, .8, p), twist: 0, roll: 0, clip: smooth(.1, .5, p) * (1 - smooth(.8, 1, p)) };
  if (just) return { pitch: .25 * Math.sin(Math.PI * p), twist: 0, roll: TAU * smooth(.04, .82, p), clip: smooth(0, .7, p) };
  return { pitch: .55 * Math.sin(Math.PI * smooth(0, .9, p)), twist: 0, roll: 0, clip: smooth(0, .85, p) };
}

// 蹴り上げ（12/11、設計書 28 章）：床から赤で押した蹴り。見た目だけ（位置・速さ・判定は auto-dodge.js のまま）。
//   溜め → 当たる → 飛ぶ の順に見せる：跳び上がる段（0.2 s）の間、見た目の体は床で沈んでから蹴り足を振り上げ、足先が追手の顎に届いた所で
//   一瞬止まり（速さ 0 で着く）、そこから実際の位置へ追いつく（蹴った反動で飛ぶように見える）。
// hitP：当たる時刻（技の長さに対する割合）。進みを、当たる瞬間が at（姿勢の並びの「蹴り」）に来るように伸び縮みさせる。
export const KICK_UP = Object.freeze({ at: .22, lean: .6, foot: Object.freeze({ fwd: .75, up: 1.1 }), chin: Object.freeze({ fwd: .1, down: .06 }),
  crouch: .3, hold: .14, catchUp: .22, reach: .9, lag: .45 });
export const kickWarp = (phase, hitP, K = KICK_UP) => phase < hitP ? K.at * phase / hitP : K.at + (1 - K.at) * (phase - hitP) / (1 - hitP);
// p：伸び縮みさせた後の進み。当たる瞬間に上体が lean rad 反って蹴り足が斜め上を向き、そのまま後ろ宙返りへ続く。
export function kickUpPose(p, style = null, K = KICK_UP) {
  const tuck = style === 'tuck';
  return { pitch: -K.lean * smooth(.05, K.at - .02, p) - (TAU - K.lean) * smooth(.27, tuck ? .78 : .88, p), twist: 0, roll: 0,
    clip: smooth(.35, tuck ? .55 : .6, p) * (1 - smooth(tuck ? .8 : .85, 1, p)) };
}
// 見た目の体の位置。S：技の始めの位置、H：当たる瞬間の見た目の位置、lift：当たる瞬間の実際の高さ（S から）、c：今の実際の位置。age：技の秒数、at：当たる秒。
export function kickUpShift(S, H, lift, c, age, at, K = KICK_UP) {
  if (age < at) { const u = smooth(K.crouch, 1, age / at); return { x: S.x + (H.x - S.x) * u - c.x, y: S.y + (H.y - S.y) * u - c.y, z: S.z + (H.z - S.z) * u - c.z }; }
  const t = age - at, g = Math.min(1, (t / K.hold) ** 2), e = Math.min(1, (t / K.catchUp) ** 2);
  if (e >= 1) return null;
  const R = { x: S.x, y: S.y + lift, z: S.z };
  return { x: H.x + (c.x - R.x) * g + (R.x - H.x) * e - c.x, y: H.y + (c.y - R.y) * g + (R.y - H.y) * e - c.y, z: H.z + (c.z - R.z) * g + (R.z - H.z) * e - c.z };
}
// 当たる瞬間の見た目の体の位置：足先が顎（chin）に来る所。床より下・実際の高さより上にはしない。横は S から reach m まで。顎が無ければ lag m 低いだけ。
export function kickUpSpot(S, lift, chin, K = KICK_UP) {
  if (!chin) return { x: S.x, y: S.y + Math.max(0, lift - K.lag), z: S.z };
  const dx = chin.x - S.x, dz = chin.z - S.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  let along = d - K.chin.fwd - K.foot.fwd; along = Math.max(-K.reach, Math.min(K.reach, along));
  return { x: S.x + ux * along, y: Math.max(S.y, Math.min(S.y + lift, chin.y - K.chin.down - K.foot.up)), z: S.z + uz * along };
}

// 前宙の回転を、動く向きに合わせて後ろ宙・側宙に置き換える（spin のひねりと、踏み台の越えはそのまま）。
export function orient(pose, a) {
  if (!a || a.fwd === undefined || a.just === 'spin' || a.just === 'hop' || typeof a.just !== 'string') return pose;
  const f = a.fwd, s = a.side;
  if (Math.abs(f) >= Math.abs(s)) return f >= 0 ? pose : { ...pose, pitch: -pose.pitch };
  return { ...pose, roll: (s > 0 ? -1 : 1) * pose.pitch, pitch: 0 };
}

if (typeof window !== 'undefined') {
  const enabled = new URLSearchParams(location.search).get('zombieVault') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let active = null, flashEl = null, tail = null;
  // 型を選ぶ自前の乱数（ゲームの Math.random は使わない）と、技ごとの前の型。
  let styleSeed = (Date.now() ^ 0x5bd1e995) >>> 0;
  const styleRnd = () => { styleSeed = (styleSeed * 1664525 + 1013904223) >>> 0; return styleSeed / 4294967296; };
  const lastStyle = {}, styleQuery = new URLSearchParams(location.search), styleForce = styleQuery.get('dodgeStyle'), mirrorForce = styleQuery.get('dodgeMirror');
  const styleCounts = {};
  const kickUpOn = styleQuery.get('kickUp') !== '0';   // ?kickUp=0：蹴り上げの見せ方なし（12/11 より前）
  const counts = { vaults: 0, just: 0 };
  function flash() {
    if (reduced) return;
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.id = 'zombieVaultFlash';
      flashEl.setAttribute('aria-hidden', 'true');
      Object.assign(flashEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '6', opacity: '0',
        boxShadow: 'inset 0 0 90px 18px rgba(255,255,255,.55)', transition: 'opacity .35s ease-out' });
      (document.getElementById('app') || document.body).appendChild(flashEl);
    }
    flashEl.style.transition = 'none'; flashEl.style.opacity = '1';
    requestAnimationFrame(() => { flashEl.style.transition = 'opacity .35s ease-out'; flashEl.style.opacity = '0'; });
  }
  function justSound(sky) {
    const ctx = sky.Ut?.ctx;
    sky.Mn?.(.14, 1800, .9, .32, 'bandpass');
    if (!ctx || !sky.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f, g, d] of [[660, .09, .18], [990, .06, .26]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + d);
      a.gain.setValueAtTime(1e-4, t); a.gain.exponentialRampToValueAtTime(g, t + .01); a.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(a); a.connect(sky.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  window.skyZombieVault = {
    enabled, counts, isJust,
    // Kf（踏み台）が成功した直後に呼ばれる。just は Kf が相手の構えを消す前に判定した値。
    vaulted(target, dx, dz, just) {
      const sky = window.__skyInternals;
      if (!sky) return;
      counts.vaults++;
      const c = sky.c, player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
      let crowd = [];
      if (just) {
        counts.just++;
        target.stun = Math.max(target.stun, ZOMBIE_VAULT.targetStun);
        crowd = crowdAround(sky.Jt, player, target);
        for (const z of crowd) {
          const ox = z.pos.x - player.x, oz = z.pos.z - player.z, d = Math.hypot(ox, oz) || 1;
          z.stun = Math.max(z.stun, ZOMBIE_VAULT.crowdStun); z.atkT = 0; z.lastHitT = sky.z.t; z.act = null;
          z.vel.x += ox / d * ZOMBIE_VAULT.crowdPush; z.vel.z += oz / d * ZOMBIE_VAULT.crowdPush; z.vel.y = Math.max(z.vel.y, 1);
        }
        window.skyFlow?.addLink?.('justVault');
        justSound(sky); flash();
      }
      active = enabled ? { just: !!just, age: 0, duration: just ? ZOMBIE_VAULT.justDuration : ZOMBIE_VAULT.duration } : null;
      document.body.dataset.skyZombieVault = JSON.stringify({ just: !!just, crowd: crowd.length, vaults: counts.vaults, justs: counts.just });
    },
    // 自動のかわし（auto-dodge.js）が体の動きだけ頼む。
    // fwd・side：動く向きを体の向きで見た成分。後ろへ動くなら後ろ宙、横へなら側宙（体の向き＝カメラは変えない）。
    play(kind, duration, fwd = 1, side = 0) { if (enabled) active = { just: kind, age: 0, duration, fwd, side }; },
    // STEP 3：facing は体の向き（c.yaw）からのずれ（rad）。delay の間は姿勢を出さず向きだけ（壁へ寄る・登る間）。
    // 12/08：型と左右を選ぶ。足がかりの連続（前の技の途中で次の段へ）は、同じ足のまま（1 本の並びの始めと終わりが同じ足で踏むため）。
    // opts.hit（12/11、蹴り上げ）：{ at 当たる秒, lift その時の高さ, target 蹴る追手 }。
    playMove(kind, duration, facing = 0, delay = 0, opts = null) {
      if (!enabled) return;
      const chained = !!(active?.move && (kind === 'stomp' || kind === 'relay'));
      const style = pickStyle(kind, lastStyle[kind], styleRnd, styleForce);
      if (style) { lastStyle[kind] = style; const k = kind + ':' + style; styleCounts[k] = (styleCounts[k] || 0) + 1; }
      const mirror = kind === 'sideRoll' ? (opts?.side < 0 ? -1 : 1)   // 横でんぐり返し：転がる側で決まる（乱数で反転しない）
        : styleForce === '0' || mirrorForce === '0' ? 1 : mirrorForce === '1' ? -1 : chained ? (active.mirror || 1) : styleRnd() < .5 ? -1 : 1;
      const sky = window.__skyInternals;
      const hit = kickUpOn && sky && kind === 'kick' && opts?.hit && opts.hit.at > 0 && opts.hit.at < duration * .6 && sky.c?.pos
        ? { at: opts.hit.at, lift: opts.hit.lift || 0, target: opts.hit.target || null, S: { x: sky.c.pos.x, y: sky.c.pos.y, z: sky.c.pos.z }, H: null } : null;
      const clip = hit ? (style === 'tuck' ? 'kickUpTuck' : 'kickUp') : STYLE_CLIPS[kind + ':' + style] || kind;
      // 12/15 夜 2 横でんぐり返し：体を床へ下ろす（犬の下をくぐる）。始めの足元の高さ（体の動きの浮きを消す）。
      const floorY = kind === 'sideRoll' && sky?.c?.pos ? sky.c.pos.y : null;
      active = { just: kind, age: -delay, duration, facing, move: true, style, mirror, clip, hit, floorY }; tail = null;
      document.body.dataset.skyDodgeStyle = `${kind}:${style || '-'}:${mirror < 0 ? 'L' : 'R'}`;
    },
    get styleCounts() { return styleCounts; },
    // 体の向きのずれ（技の間は facing、終わったら 0.2 s で 0 へ）。human-view.js が毎コマ足す。
    facing(dt = 0) {
      if (active?.move) return active.facing;
      if (!tail) return 0;
      tail.age += dt;
      if (tail.age >= .2) { tail = null; return 0; }
      return tail.facing * (1 - smooth(0, .2, tail.age));
    },
    // human-view.js から毎コマ。空中の通常の跳びの間だけ進める。
    step(dt, airborne) {
      if (!active) return null;
      active.age += dt;
      if (active.age < 0) return null; // 技の前の寄り（向きだけ）
      const phase = active.age / active.duration;
      // 地面に戻ったら終わり。技（move）は、最後の 2 割（着地の姿勢）なら地面に着いても見せ切る。
      const grounded = !airborne && active.age > .08;
      if (phase >= 1 || (grounded && !(active.move && phase >= .8))) {
        if (active.move && active.facing) tail = { facing: active.facing, age: 0 };
        active = null; return null;
      }
      return active;
    },
    pose() {
      if (!active || active.age < 0) return null;
      let phase = clamp(active.age / active.duration);
      const h = active.hit;
      let shift = null;
      if (h) {
        // 当たるまでは、追手の頭の今の位置へ足先を合わせ続ける（当たったらそこで止める）。
        if (active.age < h.at || !h.H) { const z = h.target, head = z && !z.dead ? window.skyDodgeShow?.head?.(z) : null;
          h.H = kickUpSpot(h.S, h.lift, head); h.chin = head; }
        shift = kickUpShift(h.S, h.H, h.lift, window.__skyInternals.c.pos, active.age, h.at);
        phase = kickWarp(phase, h.at / active.duration);
      }
      const base = h ? kickUpPose(phase, active.style) : vaultPose(active.just, phase, active.style, active.mirror);
      if (shift) base.shift = shift;
      if (active.floorY != null && sideRollLow) { const c = window.__skyInternals?.c; if (c?.pos) base.shift = { x: 0, y: active.floorY - c.pos.y - sideRollLift(phase), z: 0 }; }
      return { ...(active.move ? base : orient(base, active)), just: active.just, kind: typeof active.just === 'string' ? active.just : active.just ? 'just' : 'vault', phase,
        moveClip: active.move ? 'dodgeMove_' + (active.clip || active.just) : null, movePhase: phase, style: active.style || null, mirror: active.move ? active.mirror || 1 : 1 };
    },
    get active() { return active; },
    cancel() { active = null; tail = null; },
    reset() { active = null; tail = null; counts.vaults = counts.just = 0; }
  };
}
