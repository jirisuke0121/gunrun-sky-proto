// 自動のかわしの見せ方（2026-12-06 夜、docs/HANDOFF_AUTO_DODGE_2026-12-06.md の 4 章 1・2）。
// 本人の評価「当初求めてた感じからずれてる」：軌道と安全はできたが、技が画面に映らず、相手も動かなかった。ここで足すもの：
//   1. カメラ：かわしの間だけ、少し引いて上げ、注目点を相手との間へずらす（人物と相手が両方入る）。向きは変えない
//      （設計書 O3＝「右に倒す＝画面の右」が変わらない）。下を向くのは自動カメラのときだけ（マウス・FPS の視点は触らない）。
//      寄りすぎによる一人称への切り替えは、かわしの間は 0.9 m まで我慢する（路地で前半が見えなかった）。後ろが壁で詰まるときは、
//      上から見下ろす位置へ逃がす（human-view.js）。振り切りの演出（shakeoff-moment.js）の「引いて上げる」と同じ作り。
//   2. 相手の反応（見た目だけ。当たり判定・位置は auto-dodge.js が決める）：蹴り＝後ろへ倒れて起き上がる、踏まれる＝沈む、
//      倒立越え＝肩を押されて沈む、壁キック＝壁へ突っ込んでのけぞる、前転・スライディング＝いた所へつんのめる、群れ＝のけぞる。
//      体の向きを傾けるだけ（追手の位置・向き・乱数・スコアには触らない）。
//   3. 手応え：蹴り・踏み・壁の瞬間に短い打撃音と画面の縁の光。足がかりの2回目から上に「×2」「×3」と音の高さ（設計書 4 章）。
//   4. 決めの一瞬だけスロー（12/06 夜 3、本人「あっさりしすぎて、かわしてる俺かっけー感が持てない。マトリックスみたいにスローでは」→ 案 A）：
//      噛みつきが空を切る瞬間と、決めの瞬間（肩に手・壁を蹴る・蹴りが当たる・頭を踏む）だけ、世界全体の時間を一瞬遅くする
//      （下の DODGE_SLOW。1 回のかわしで延びる実時間は 0.9 s まで）。人も追手も 2 分の時計も同じだけ遅くなるので、
//      有利不利・点数・記録（どれもゲームの時間）は変わらない。技の速さそのものは変えない。各ページのループが
//      window.skyTimeScale(実時間の dt) を掛ける（ヘッドショットの止め __stopT と同じ場所）。
//      12/08 から既定で有効（仮値。本人「スローは規定にする（仮値で）」）。`?dodgeSlow=0` で無効（12/07 までの既定）、確認用の入口（`?dodgeDemo=1`）は
//      欄の「スロー」で なし／決めの一瞬／全編（見比べ用。技の間ずっと 0.4 倍＝`?dodgeSlow=full`）を切り替える。
//   5. 大きいスロー（12/07 夜、本人「マトリックスみたいに、オレかっけー感を感じるには、もう少しスローの方がいいかも」。設計書 20 章）：
//      長さよりも「噛みつきが届く前から遅くなる」「遅い間にカメラが回り込む」「周りが空を切ってつんのめるのが見える」で決まる。
//      噛みつきが届く 0.15 s（ゲームの時間）前から 0.25 倍・実時間で約 1 秒。その間にカメラが人を中心に回り込み、着地までに戻る
//      （操作が戻るときの向きは変えない＝O3）。毎回やるとテンポが落ちるので、出すのは見せ場だけ＝追手が 2 体以上そばにいるときと、
//      そのランの最初のかわし。それ以外は 4. の短いスローのまま。`?dodgeBig=0` で出さない（12/06 の形）、`?dodgeBig=all` で毎回（見比べ用）。
//      12/08 から空中キック（auto-dodge.js の airKick）はいつも大きいスロー（本人「それもマトリックスで」）。
// 動きを減らす設定（prefers-reduced-motion）ではカメラと光を動かさず、スローもしない。
// `?dodgeShow=0` で全部外す（12/06 夕方までの見え方）。
import { createStumble, windupAt, WINDUP_TIME } from './stumble-pose.js?v=20261226-kick-look2';
const query = new URLSearchParams(location.search);
const off = query.get('dodgeShow') === '0';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 時計はゲームの時間（__game.time）。止めている間は演出も止まり、1 コマずつ撮る検査（tools/dodge-film.cjs）でも
// 実際の速さで進む。ランが変わってゲームの時間が戻っても、こちらは戻らない（差分だけ足す）。
let gameLast = null, gameClock = 0;
const now = () => {
  const g = window.__game?.time;
  if (typeof g !== 'number' || !isFinite(g)) return performance.now() / 1000;
  if (gameLast === null || g < gameLast) gameLast = g;
  gameClock += g - gameLast; gameLast = g;
  return gameClock;
};

export const DODGE_SHOW = Object.freeze({
  rise: .2,             // s 引き始めてから最大まで
  after: .45,           // s 着地のあとも保つ
  back: .55,            // s 戻る
  pullDistance: 1,      // m 後ろへ（12/06 夜 2：1.5 では群れの足がかりで体が画面の 12% ほどに小さくなった）
  pullHeight: .6,       // m 上へ
  behindHeight: .7,     // m 相手がカメラと人物の間にいるときは、さらに上へ（前転で後ろの相手がカメラの前に入って隠した）
  focusShare: .4,       // 注目点：人物から相手への 4 割
  focusMax: 1.2,        // m 注目点のずれの上限
  pitch: 0,             // rad 自動カメラのとき、さらに下を向く（12/06 夜 2：上げる分を human-view.js で回して出すので 0）
  closeMin: .9,         // m かわしの間、これより寄ったら一人称（ふだんは 1.65）
});

// 決めの一瞬のスロー。in で遅くなり、hold だけ保ち、out で戻る（どれも実時間の秒）。min＝そのときの時間の速さ（1＝ふつう）。
export const DODGE_SLOW = Object.freeze({
  whiff: Object.freeze({ at: .07, in: .03, hold: .06, out: .07, min: .2 }),   // 噛みつきが空を切る瞬間（技の始まりから at 秒＝ゲームの時間）
  solo: Object.freeze({ at: .1, in: .04, hold: .18, out: .12, min: .14 }),    // 決めの瞬間が無い技（前転・スライディング）は、ここを決めにする
  peak: Object.freeze({ in: .04, hold: .2, out: .12, min: .12 }),             // 決めの瞬間（1 回のかわしで最初の 1 つ）
  again: Object.freeze({ in: .03, hold: .1, out: .08, min: .18 }),            // 2 つめから（足がかりの頭）は短く
  // 大きいスロー（見せ場だけ）：噛みつきが届く lead 秒（ゲームの時間）前から。near 体以上が radius m 以内にいるとき・そのランの最初のかわし。
  // 実時間の長さ in + hold + out ＝ 1.0 s、延びるのは約 0.61 s。その間カメラは寄らずに、技の間と同じ「引いて上げ、相手との間を見る」形へ
  // frame 秒（実時間）で移る（寄ると人の背中で正面の相手が隠れた）。向きは変えない。
  big: Object.freeze({ lead: .15, in: .08, hold: .62, out: .3, min: .25, near: 2, radius: 4.5, frame: .36 }),
  // 大きいスローの間の回り込み：angle（rad）まで、rise 秒（実時間）で回り、技の back 割を過ぎたら戻り始めて着地までに 0。
  orbit: Object.freeze({ angle: .65, rise: .5, back: .45 }),
  full: .4,             // ?dodgeSlow=full（見比べ用）：技の間ずっと
  budget: 1.5,          // s 1 回のかわしで延びる実時間の上限（超えたら、それ以上は遅くしない。12/07 夜：0.9 → 1.5）
  pushIn: .3,           // m 決めの瞬間、カメラを寄せる（寄るほど体が画面の下へ広がる。倒立越えの手元はもともとスキル欄の上端にあるので、控えめに）
  cutoff: 700,          // Hz 決めの瞬間、音をこもらせる
  // 時空が歪む音（12/08、本人「マトリックスみたいな時空が歪んだような効果音」。見せ場＝大きいスローだけ。ほかのスローは前の軽い音）：
  // 入り＝音の高さが drop[0] → drop[1] Hz へ落ちる低いうねり（ずらした 2 本）と、高い所から下りる風／間＝世界の音（曲・追手）を
  // こもらせたうえで揺らす（遅れ wobble 秒を wobbleHz で揺らした音を wet だけ混ぜる＝音程がゆがむ）と、心音 1 拍／
  // 抜け＝高さが上がって戻り、風切り。自分の音（この効果音）は揺らさない。ファイルは使わず合成（容量 0）。
  warp: Object.freeze({ drop: Object.freeze([196, 46]), level: .085, wobble: .006, wobbleHz: 5.2, wet: .6, beat: .5, rise: Object.freeze([70, 330]) }),
});
// 時間の速さ（0..1]。age：その拍が始まってからの実時間、from：始まったときの速さ（前の拍の途中から続くとき）。
export function slowScale(spec, age, from = 1) {
  if (!spec || !(age >= 0)) return 1;
  if (age < spec.in) return from + (spec.min - from) * smooth(0, spec.in, age);
  if (age < spec.in + spec.hold) return spec.min;
  const end = spec.in + spec.hold + spec.out;
  return age >= end ? 1 : spec.min + (1 - spec.min) * smooth(spec.in + spec.hold, end, age);
}
export const slowLength = spec => spec.in + spec.hold + spec.out;
// その拍で延びる実時間（s）。
export const slowCost = spec => (1 - spec.min) * (spec.in / 2 + spec.hold + spec.out / 2);

// スローの音の通り道：世界の音（master）→ こもらせる（lp）→ そのまま（world）＋ 揺らした遅れ（delay → wet）→ out。
// 自分の音は dry（こもらせない・揺らさない）。master は out から外して、ここを通す。
export function slowBus(ctx, master, out = ctx.destination) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .5;
  const world = ctx.createGain(), wet = ctx.createGain(), delay = ctx.createDelay(.1), lfo = ctx.createOscillator(), depth = ctx.createGain(), dry = ctx.createGain();
  wet.gain.value = 0; delay.delayTime.value = .02; lfo.frequency.value = DODGE_SLOW.warp.wobbleHz; depth.gain.value = DODGE_SLOW.warp.wobble;
  lfo.connect(depth); depth.connect(delay.delayTime); lfo.start();
  try { master.disconnect(out); } catch {}
  master.connect(lp); lp.connect(world); world.connect(out); lp.connect(delay); delay.connect(wet); wet.connect(out); dry.connect(out);
  return { ctx, lp, world, wet, delay, lfo, dry };
}
let noiseBuf = null;
function noiseOf(ctx) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
// 1 回のスローの音を、時刻 t から予約する（途中で止まっても、こもったままにならない）。kind：'warp'（時空が歪む）／'light'（前の軽い音）。
// level：自分の音の大きさ（音量の設定）。返り値：鳴らした部品の数（検査用）。
export function slowVoices(bus, spec, kind, t, level = 1) {
  const { ctx, lp, world, wet, dry } = bus, W = DODGE_SLOW.warp, back = t + spec.in + spec.hold, end = back + Math.max(.05, spec.out);
  let parts = 0;
  const env = (gain, at, peak, attack, len) => { gain.setValueAtTime(1e-4, at); gain.exponentialRampToValueAtTime(peak, at + attack); gain.exponentialRampToValueAtTime(1e-4, at + len); };
  const f = lp.frequency;
  f.cancelScheduledValues(t); f.setValueAtTime(Math.max(200, f.value), t);
  f.exponentialRampToValueAtTime(DODGE_SLOW.cutoff, t + Math.max(.02, spec.in));
  f.setValueAtTime(DODGE_SLOW.cutoff, back); f.exponentialRampToValueAtTime(20000, end);
  dry.gain.setValueAtTime(level, t);
  // 低い一音（前から）。
  { const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(40, t + .32);
    env(g.gain, t, .3, .02, .36); o.connect(g); g.connect(dry); o.start(t); o.stop(t + .4); parts++; }
  // 戻るときの風切り（前から）。
  { const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), dur = Math.max(.12, spec.out + .06);
    n.buffer = noiseOf(ctx); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(350, back); bp.frequency.exponentialRampToValueAtTime(2600, back + dur);
    g.gain.setValueAtTime(1e-4, back); g.gain.exponentialRampToValueAtTime(.16, back + dur * .45); g.gain.exponentialRampToValueAtTime(1e-4, back + dur);
    n.connect(bp); bp.connect(g); g.connect(dry); n.start(back); n.stop(back + dur + .02); parts++; }
  if (kind !== 'warp') { wet.gain.cancelScheduledValues(t); wet.gain.setValueAtTime(0, t); world.gain.cancelScheduledValues(t); world.gain.setValueAtTime(1, t); return parts; }
  // 世界の音を揺らす：揺れた遅れを混ぜ、そのままの音を少し下げる。抜けで戻す。
  wet.gain.cancelScheduledValues(t); wet.gain.setValueAtTime(0, t); wet.gain.linearRampToValueAtTime(W.wet, t + spec.in + .05);
  wet.gain.setValueAtTime(W.wet, back); wet.gain.linearRampToValueAtTime(0, end);
  world.gain.cancelScheduledValues(t); world.gain.setValueAtTime(1, t); world.gain.linearRampToValueAtTime(.55, t + spec.in + .05);
  world.gain.setValueAtTime(.55, back); world.gain.linearRampToValueAtTime(1, end); parts++;
  // 入り：高さが落ちるうねり（ずらした 2 本のノコギリ波を、閉じていくフィルターに通す）。
  const fall = Math.max(.25, spec.in + spec.hold * .6);
  for (const det of [-9, 11]) {
    const o = ctx.createOscillator(), lo = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.detune.value = det; o.frequency.setValueAtTime(W.drop[0], t); o.frequency.exponentialRampToValueAtTime(W.drop[1], t + fall);
    lo.type = 'lowpass'; lo.Q.value = 4; lo.frequency.setValueAtTime(1800, t); lo.frequency.exponentialRampToValueAtTime(220, t + fall);
    g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(W.level, t + .05); g.gain.setValueAtTime(W.level, t + fall * .55); g.gain.exponentialRampToValueAtTime(1e-4, back + .05);
    o.connect(lo); lo.connect(g); g.connect(dry); o.start(t); o.stop(back + .1); parts++;
  }
  // 入り：高い所から下りる風（フォォン）。
  { const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), dur = Math.max(.3, spec.in + .3);
    n.buffer = noiseOf(ctx); bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(260, t + dur);
    env(g.gain, t, .13, .06, dur); n.connect(bp); bp.connect(g); g.connect(dry); n.start(t); n.stop(t + dur + .02); parts++; }
  // 間：心音 1 拍（どくん）。
  for (const [at, a] of [[t + spec.in + spec.hold * W.beat - .12, .2], [t + spec.in + spec.hold * W.beat, .26]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(64, at); o.frequency.exponentialRampToValueAtTime(38, at + .14);
    env(g.gain, at, a, .012, .16); o.connect(g); g.connect(dry); o.start(at); o.stop(at + .2); parts++;
  }
  // 抜け：高さが上がって戻る。
  { const o = ctx.createOscillator(), lo = ctx.createBiquadFilter(), g = ctx.createGain(), dur = Math.max(.12, spec.out);
    o.type = 'triangle'; o.frequency.setValueAtTime(W.rise[0], back); o.frequency.exponentialRampToValueAtTime(W.rise[1], back + dur);
    lo.type = 'lowpass'; lo.frequency.value = 1400;
    env(g.gain, back, .09, dur * .6, dur + .04); o.connect(lo); lo.connect(g); g.connect(dry); o.start(back); o.stop(back + dur + .08); parts++; }
  return parts;
}

if (!off && typeof window !== 'undefined' && !window.skyDodgeShow) {
  const sky = () => window.__skyInternals;
  let act = null, focus = { x: 0, z: 0 }, shown = 0, flashEl = null, countEl = null, countAt = -9, raf = 0;
  const reacts = new Map();
  const stats = { shows: 0, reacts: 0, impacts: 0, combo: 0, beats: 0, slowAdded: 0, bigs: 0, misses: 0, sfx: { warp: 0, light: 0 } };
  // スロー：'peak'（決めの一瞬）・'full'（見比べ用）・'off'。
  // 既定は 'peak'（12/08 から。本人「スローは規定にする（仮値で）」。設計書 25 章）。?dodgeSlow=0 で 'off'（12/07 までの既定）、確認用の入口は欄で切り替える。
  const slowQuery = query.get('dodgeSlow');
  let slowMode = slowQuery === '0' ? 'off' : slowQuery === 'full' ? 'full' : 'peak';
  let beat = null, lastK = 1, veilEl = null, veilShown = 0, muffle = null;
  // スローの音：'warp'（見せ場＝大きいスローだけ時空が歪む音・ほかは軽い音）・'light'（いつも軽い音＝12/07 まで）・'off'（鳴らさない）。`?slowSfx=`。
  const sfxQuery = query.get('slowSfx');
  let sfxMode = sfxQuery === 'light' || sfxQuery === 'off' ? sfxQuery : 'warp', warpUntil = -9, realClock = 0;   // realClock：実時間（コマの dt の和。音の長さは実時間）
  // 大きいスロー：'auto'（見せ場だけ）・'off'（出さない＝12/06 の短いスローだけ）・'all'（毎回。見比べ用）。
  const bigQuery = query.get('dodgeBig');
  let bigMode = bigQuery === '0' ? 'off' : bigQuery === 'all' ? 'all' : 'auto';
  // pre：噛みつきが届く前に始めた大きいスロー（技が始まったら act に引き継ぐ）。orbitNow：いまの回り込み（rad）。
  // leadK：大きいスローで、技より先に引いておく具合 0..1（実時間で進む）。
  let pre = null, orbitK = 0, orbitNow = 0, leadK = 0;
  let biteSeen = new WeakMap();

  function start(info) {
    if (!info) return;
    const c = sky()?.c;
    act = { ...info, t0: now(), end: now() + (info.total || .8) };
    // 大きいスローで先に相手との間を見ているときは、注目点をそのまま引き継ぐ。
    if (!pre) { focus = { x: 0, z: 0 }; if (c && info.attacker?.pos) focus = target(c, 0); }
    shown++; stats.shows++;
    // 決めの瞬間（impact）が来ない技は、始まりの一瞬を決めにする。
    act.solo = !['wall', 'over', 'kick', 'crowd'].includes(info.kind);
    act.slowAt = act.t0 + (act.solo ? DODGE_SLOW.solo.at : DODGE_SLOW.whiff.at); act.peaked = false; act.spent = 0;
    // 大きいスローの途中で技が始まった：空振りの拍は足さない（もう遅い）。カメラが回り込む。
    if (pre) { act.big = true; act.spent = pre.spent; act.slowAt = undefined; act.orbit = orbitSide(info); pre = null; stats.bigs++; }
    // 判定「合わせて押す」（parry.js）で、押さずに出た自動のかわし：スローなし。
    if (info.quiet) { act.quiet = true; act.slowAt = undefined; if (beat) beat = null; }
    document.body.dataset.skyDodgeShow = JSON.stringify({ kind: info.kind, shows: stats.shows });
  }
  // 引き具合 0..1（始まり 0.2 s で 1、着地 +0.45 s まで保ち、0.55 s で戻る）。
  function level() {
    if (!act) return 0;
    const t = now(), age = t - act.t0, hold = act.end + DODGE_SHOW.after;
    if (t > hold + DODGE_SHOW.back) { act = null; return 0; }
    // 大きいスローでは、噛みつきが届く前から引いてある（leadK）。
    return Math.max(smooth(0, DODGE_SHOW.rise, age), act.big ? leadK : 0) * (1 - smooth(hold, hold + DODGE_SHOW.back, t));
  }
  // 注目点のずれ（水平）：人物から相手へ 4 割（最大 1.6 m）。相手が倒れて遠くへ行ったら弱める。
  function target(c, k, a = act?.attacker) {
    if (!a || a.dead || !a.pos) return { x: 0, z: 0 };
    let x = (a.pos.x - c.pos.x) * DODGE_SHOW.focusShare, z = (a.pos.z - c.pos.z) * DODGE_SHOW.focusShare;
    const d = Math.hypot(x, z);
    if (d > DODGE_SHOW.focusMax) { x *= DODGE_SHOW.focusMax / d; z *= DODGE_SHOW.focusMax / d; }
    if (Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) > 9) { x = z = 0; }
    return { x: x * k, z: z * k };
  }
  // human-view.js が毎コマ読む（三人称・固定カメラ以外）。forward：カメラの前向き。戻り値は足す量（m）。
  function camera(forward, dt = 1 / 60) {
    const k = level();
    if (reduced() || window.skyHumanView?.view === 'first') return null;
    // スローの深さ 0..1（決めの拍・大きいスローの間）。
    const depth = beat && beat.loud ? clamp01((1 - lastK) / (1 - beat.spec.min)) : 0;
    // 噛みつきが届く前（大きいスロー）：技の間と同じ形へ先に移る＝引いて上げ、噛みに来た相手との間を見る。向きは変えない（まだ操作できる）。
    if (!k) {
      if (leadK < .01) return null;
      const c = sky()?.c; if (!c) return null;
      if (pre) focus = target(c, 1, pre.z);
      return { k: leadK, shift: { x: focus.x * leadK, y: 0, z: focus.z * leadK }, distance: DODGE_SHOW.pullDistance * leadK, height: DODGE_SHOW.pullHeight * leadK, closeMin: DODGE_SHOW.closeMin, orbit: 0 };
    }
    const c = sky()?.c; if (!c) return null;
    const want = target(c, 1);
    // 相手がカメラ側（人物の後ろ）にいるときは、注目点を後ろへずらさない（カメラごと下がって、群れの足がかりで人が 6 m 先・画面の 1 割になった）。
    if (forward) {
      const fl = Math.hypot(forward.x, forward.z) || 1, fx = forward.x / fl, fz = forward.z / fl, al = want.x * fx + want.z * fz;
      if (al < 0) { want.x -= al * fx; want.z -= al * fz; }
    }
    const ease = 1 - Math.exp(-8 * Math.min(.05, Math.max(0, dt)));
    focus.x += (want.x - focus.x) * ease; focus.z += (want.z - focus.z) * ease;
    // 相手がカメラ側（人物より手前）にいるときは、もっと上から。
    const a = act.attacker;
    const along = a?.pos && forward ? (a.pos.x - c.pos.x) * forward.x + (a.pos.z - c.pos.z) * forward.z : 0;
    const behind = smooth(-.2, -1.2, along);
    // 決めの瞬間は寄せる（スローの深さに合わせて）。
    const push = depth && beat.name !== 'big' ? depth * DODGE_SLOW.pushIn : 0;
    return { k, shift: { x: focus.x * k, y: 0, z: focus.z * k }, distance: DODGE_SHOW.pullDistance * k - push,
      height: (DODGE_SHOW.pullHeight + DODGE_SHOW.behindHeight * behind) * k, closeMin: DODGE_SHOW.closeMin, orbit: orbitNow };
  }
  // 回り込む側（+1：カメラが画面の右へ回る／-1：左／0：回らない）。人が動く向きの反対側へ（人がカメラへ向かって来ない）。
  // 前後に動く技は、相手のいない側へ。回った先が壁・物でふさがっていたら反対側、どちらもふさがっていたら回らない。
  function orbitSide(info) {
    const g = sky(), c = g?.c, e = g?.Se?.matrixWorld?.elements;
    if (!c || !e || !g.oe || reduced()) return 0;
    let fx = -e[8], fz = -e[10]; const fl = Math.hypot(fx, fz);
    if (fl < 1e-3) return 0;
    fx /= fl; fz /= fl;
    const right = (x, z) => -x * fz + z * fx;
    let want = info.to && info.from ? -right(info.to.x - info.from.x, info.to.z - info.from.z) : 0;
    if (Math.abs(want) < .6 && info.attacker?.pos) want = -right(info.attacker.pos.x - c.pos.x, info.attacker.pos.z - c.pos.z);
    const first = want >= 0 ? 1 : -1, y = c.pos.y + (c.eye || 1.5) + .3;
    const free = sign => {
      for (const a of [.34, .67, 1]) {
        const phi = sign * DODGE_SLOW.orbit.angle * a, cs = Math.cos(phi), sn = Math.sin(phi);
        const bx = -(fx * cs + fz * sn), bz = -(-fx * sn + fz * cs);   // 後ろ向きを上向きの軸まわりに phi 回す
        for (const s of [1.4, 2.4, 3.4, 4.3]) if (!g.oe(c.pos.x + bx * s, y - .16, c.pos.z + bz * s, .16, .32)) return false;
      }
      return true;
    };
    return free(first) ? first : free(-first) ? -first : 0;
  }
  // follow-camera.js（自動カメラ）が読む：さらに下を向く量（rad）。
  const pitch = () => reduced() ? 0 : DODGE_SHOW.pitch * level();

  // ---- 相手の反応（見た目だけ） ----
  // type：down 倒れて起きる / kickUp 蹴り上げられて浮き、背中から落ちて起きる / press 肩を押されて沈む / sink 頭を踏まれて沈む / slam 壁へ突っ込む / whiff つんのめる / reel のけぞる。
  // dir：倒れる・傾く向き（水平、長さは問わない）。dur：長さ（s）。
  // 12/07：長いよろけ（技の時間＋1.7 s）は、立ったまま固まらずに倒れて起きる＝ pressDown 肩を押されて倒れる / sinkDown 頭を踏まれて崩れる / crash 壁・物へ突っ込んで尻もち。
  const FALLS = new Set(['down', 'kickUp', 'crash', 'pressDown', 'sinkDown']);
  // 12/07 夜：倒れる反応は、体ごとの傾きではなく骨を曲げて作る（stumble-pose.js。つんのめる → 手と膝をつく／尻もち → 起きる。犬は横倒し）。
  // 骨の無い体と `?stumblePose=0`（見比べ用）は、下の体ごとの傾きのまま。
  const stumble = query.get('stumblePose') === '0' ? null : createStumble(sky);
  // delay：始まるまでの秒数（壁へ飛びかかった追手は、ぶつかる瞬間から）。
  // opts.pre：先に出す反応（12/08：足が頭に着いた瞬間に沈み始める）。後から同じ種類の反応が来たら、やり直さずに長さだけ延ばす。
  function react(z, type, dur, dir, delay = 0, opts = null) {
    if (!z || z.dead || !z.pos || window.skyBigAttack?.owns?.(z)) return;   // 12/25 殴っている・空振りした大物の姿勢は big-attack.js
    const d = Math.hypot(dir?.x || 0, dir?.z || 0) || 1;
    const prev = reacts.get(z);
    if (prev && prev.pre && prev.type === type && !opts?.pre && now() - prev.t0 < prev.dur) { prev.dur = Math.max(prev.dur, now() - prev.t0 + Math.max(.3, dur || .8)); prev.pre = false; return; }
    // 倒れている最中に軽い反応が来ても、倒れたまま。
    if (prev && FALLS.has(prev.type) && !FALLS.has(type) && now() - prev.t0 < prev.dur) return;
    // 飛びかかっていた追手（噛みつきの溜め）：姿勢の重みを 1 から始めて、飛びかかりから転びへそのまま続ける。
    const cont = wind && wind.z === z && !wind.after;
    reacts.set(z, { type, born: now() - (cont ? .1 : 0), t0: now() + Math.max(0, delay || 0), dur: Math.max(.3, dur || .8), dx: (dir?.x || 0) / d, dz: (dir?.z || 1) / d, dy: 0, y: NaN, last: { ang: 0, drop: 0 }, pre: !!opts?.pre, vary: opts?.vary || 0 });
    stats.reacts++;
    hook();
  }
  // その時点の傾き（rad、dir の向きへ頭が出る）と沈み（m、負なら持ち上げ）。
  function shape(r, age) {
    const p = age / r.dur;
    switch (r.type) {
      // 蹴り上げられる（12/11）：骨の無い体は、倒れながら 0.4 m 浮いて落ちる。
      case 'kickUp': {
        const fall = Math.pow(clamp01(age / .32), 1.6), up = smooth(r.dur - .55, r.dur, age), ang = 1.42 * fall * (1 - up);
        return { ang, drop: -.13 * Math.sin(Math.min(Math.PI / 2, ang)) - .4 * Math.sin(Math.PI * clamp01(age / .46)) };
      }
      case 'down': {
        const fall = Math.pow(clamp01(age / .32), 1.6), up = smooth(r.dur - .55, r.dur, age);
        const ang = 1.42 * fall * (1 - up);
        return { ang, drop: -.13 * Math.sin(Math.min(Math.PI / 2, ang)) };
      }
      case 'press': { const b = smooth(0, .1, age) * (1 - smooth(.25, r.dur, age)); return { ang: .5 * b, drop: .28 * b }; }
      case 'sink': { const b = smooth(0, .07, age) * (1 - smooth(.18, r.dur, age)); return { ang: .32 * b, drop: .5 * b }; }
      case 'slam': {
        const hit = smooth(0, .16, age) * (1 - smooth(.16, .42, age)), recoil = smooth(.2, .45, age) * (1 - smooth(.6, r.dur, age));
        return { ang: .55 * hit - .3 * recoil, drop: .06 * recoil };
      }
      // 壁・物へ突っ込む：前のめりにぶつかり、はね返って尻もち、終わりの 0.55 s で起きる。
      case 'crash': {
        const hit = smooth(0, .1, age) * (1 - smooth(.14, .36, age)), back = smooth(.26, .7, age) * (1 - smooth(r.dur - .55, r.dur, age));
        return { ang: .55 * hit - 1.3 * back, drop: -.13 * Math.sin(Math.min(Math.PI / 2, 1.3 * back)) };
      }
      // 肩を押される／頭を踏まれる：始めの 0.18 s は press・sink と同じ（手・足の高さを合わせる接触がこの沈みを読む）。そのまま同じ向きへ倒れ、終わりの 0.55 s で起きる。
      case 'pressDown': case 'sinkDown': {
        const P = r.type === 'pressDown' ? { ang: .5, drop: .28, rise: .1 } : { ang: .32, drop: .5, rise: .07 };
        const b = smooth(0, P.rise, age), fall = smooth(.18, .62, age), up = smooth(r.dur - .55, r.dur, age);
        const lie = 1.42 * fall * (1 - up);
        return { ang: P.ang * b * (1 - fall) + lie, drop: P.drop * b * (1 - fall) - .13 * Math.sin(Math.min(Math.PI / 2, lie)) };
      }
      case 'whiff': { const b = smooth(0, .15, age) * (1 - smooth(.4, r.dur, age)); return { ang: .45 * b, drop: .12 * b }; }
      default: { const b = smooth(0, .12, age) * (1 - smooth(.25, r.dur, age)); return { ang: -.3 * b, drop: 0 }; }
    }
  }
  // 見た目の沈み（auto-dodge.js の接触が、踏む頭・押す肩の高さに使う）。
  function drop(z) { const r = reacts.get(z); return r ? Math.max(0, r.last.drop) : 0; }

  let hooked = false;
  function hook() {
    if (hooked) return;
    const scene = sky()?.ue; if (!scene) return;
    hooked = true;
    // character-look.js も同じ所で体をずらすので、その後に（前の処理を先に呼ぶ）。
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, s, camera, target) {
      before?.call(this, renderer, s, camera, target);
      if (camera === sky().Se && reacts.size) paintReacts();
      if (camera === sky().Se && (wind || window.skyParry?.on)) paintWindup();
    };
  }
  // 噛みつきの溜め（12/08、設計書 21.7・24 章、parry.js の合図の 1 体）：膝を曲げて沈み腕を上げる → 飛びかかる → 噛む瞬間に手が人へ届く。見た目だけ。
  // 噛む時刻と届く距離はエンジンのまま（構え 0.3 s・1.3 m）。反応（よろけ・転び）の最中の追手は、そちらを優先する。
  // 合図が消えたとき、噛む瞬間まで来ていたら（噛まれた・届かず空を切った）手を届かせたまま 0.35 s で戻す（after）。
  let wind = null;
  const aimOn = new URLSearchParams(location.search).get('biteAim') !== '0';   // 手を人の位置へ向ける（24.1）。?biteAim=0 で前
  function paintWindup() {
    let info = window.skyParry?.wind; if (info?.z?.skyBig && window.skyBigAttack?.on) info = null;   // 12/25 大物の構えは big-attack.js が描く
    const z = info?.z, t = now();
    const drop = () => { if (wind.r.st) stumble?.release(wind.z, wind.r); wind = null; };
    // 噛んだ後の手の残しは 0.35 s で終わる（同じ追手がまた構えたら、次の溜めを描く）。転び・倒れたら、そちらへ。
    if (wind?.after && (t - wind.after >= WINDUP_TIME.after || t < wind.after || reacts.has(wind.z) || wind.z.dead)) drop();
    if (wind && !wind.after && (wind.z !== z || reacts.has(wind.z))) {
      const end = !reacts.has(wind.z) && !wind.z.dead && (wind.last?.left ?? 1) < .08;
      if (end) { wind.after = t; stats.bites = (stats.bites || 0) + 1; }   // 手は噛んだ瞬間の人の位置（wind.aim）のまま
      else drop();
    }
    if (wind?.after) {
      const a = windupAt(1, { after: t - wind.after });
      wind.r.fixed = Object.assign(a, { aim: wind.aim, after: t - wind.after });   // after：犬の溜め（stumble-pose.js の dogWindupAt）も同じ時刻で戻す
      if (stumble?.apply(wind.z, wind.r, t - wind.r.t0, 1)) wind.last = { name: 'bite', w: +a.w.toFixed(2), p: 1, left: 0 };
      return;
    }
    if (!stumble || !z || reacts.has(z) || !z.m?.root) return;
    if (!wind) wind = { z, r: { fixed: null, dx: 0, dz: 0, t0: t } };
    const c = sky()?.c, dist = c?.pos && z.pos ? Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) : NaN;
    const { pose, w, aimW } = windupAt(info.p, { left: info.left, dist });
    // 手の行き先：人の今の位置（足。高さは stumble-pose.js が体のうち手に近い所を選ぶ。跳んでいる・横へ動いている人へも手を向ける。見た目だけ）。
    if (c?.pos && aimOn) (wind.aim ||= c.pos.clone()).copy(c.pos);
    wind.r.fixed = { pose, w, aimW, aim: c?.pos && aimOn ? wind.aim : null, left: info.left };   // left：犬の溜めの時間割（人と同じ）
    if (!stumble.apply(z, wind.r, t - wind.r.t0, 1)) return;
    stats.windups = (stats.windups || 0) + 1; wind.last = { name: pose.name, w: +w.toFixed(2), p: +info.p.toFixed(2), left: +(info.left ?? 0).toFixed(3) };
  }
  function paintReacts() {
    const t = now();
    for (const [z, r] of reacts) {
      const root = z.m?.root;
      const yaw = Number.isFinite(z.yaw) ? z.yaw : root?.rotation.y || 0;
      const age = Math.max(0, t - r.t0);
      if (!root || z.dead || age >= r.dur) {
        if (root) { if (r.st) stumble?.release(z, r); root.rotation.set(0, yaw, 0); if (root.position.y === r.y) root.position.y += r.dy; root.updateMatrixWorld(true); }
        reacts.delete(z); continue;
      }
      if (stumble && FALLS.has(r.type) && stumble.apply(z, r, age, t - r.born)) continue;
      // ゲームが位置を書き直さなかったコマ（一時停止など）は、前に足した分を戻してから。
      if (root.position.y === r.y) root.position.y += r.dy;
      const { ang, drop: dy } = shape(r, age);
      r.last = { ang, drop: dy };
      // 頭が (dx,dz) の向きへ出る回転：軸＝上×向き。体の向き（yaw）の後に、世界の軸で傾ける。
      const ax = r.dz, az = -r.dx, s = Math.sin(ang / 2), w = Math.cos(ang / 2), sy = Math.sin(yaw / 2), cy = Math.cos(yaw / 2);
      const qx = ax * s, qz = az * s;
      // (qx,0,qz,w) * (0,sy,0,cy)
      root.quaternion.set(qx * cy - qz * sy, w * sy, qx * sy + qz * cy, w * cy);
      root.position.y -= dy; r.dy = dy; r.y = root.position.y;
      root.updateMatrixWorld(true);
    }
  }

  // ---- 手応え ----
  function flash(strength) {
    if (reduced()) return;
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.id = 'dodgeShowFlash'; flashEl.setAttribute('aria-hidden', 'true');
      Object.assign(flashEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '6', opacity: '0',
        boxShadow: 'inset 0 0 80px 14px rgba(255,246,228,.6)', transition: 'opacity .3s ease-out' });
      (document.getElementById('app') || document.body).appendChild(flashEl);
    }
    flashEl.style.transition = 'none'; flashEl.style.opacity = String(strength);
    requestAnimationFrame(() => { flashEl.style.transition = 'opacity .3s ease-out'; flashEl.style.opacity = '0'; });
  }
  function tone(list) {
    const g = sky(), ctx = g?.Ut?.ctx;
    if (!ctx || !g.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f, a, d, type] of list) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(type === 'sine' ? f * .45 : f * 1.5, t + d);
      gn.gain.setValueAtTime(1e-4, t); gn.gain.exponentialRampToValueAtTime(a, t + .008); gn.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(gn); gn.connect(g.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  // kind：kick / press / wall / stomp。n：足がかりの何回目か（stomp だけ）。
  function impact(kind, n = 0) {
    const g = sky(); stats.impacts++;
    g?.Mn?.(.1, kind === 'wall' ? 380 : 300, .9, .5, 'lowpass');
    tone([[kind === 'stomp' ? 150 : 120, .16, .14, 'sine']]);
    if (kind === 'stomp') {
      // 足がかり：1回ごとに音を上げる。2回目（＝最初の技の次）から「×2」「×3」。
      const base = 520 * Math.pow(1.26, Math.max(0, n - 1));
      tone([[base, .07, .16], [base * 1.5, .05, .22]]);
      if (n >= 1) combo(n + 1);
    }
    flash(kind === 'kick' || kind === 'wall' ? .8 : .55);
    if (act) { beginBeat(act.peaked ? 'again' : 'peak'); act.peaked = true; act.slowAt = undefined; }
  }

  // ── 決めの一瞬のスロー ──
  function beginBeat(name) {
    const spec = DODGE_SLOW[name], owner = act || pre;
    if (slowMode !== 'peak' || reduced() || !owner || !spec || owner.quiet) return false;
    if (owner.spent + slowCost(spec) > DODGE_SLOW.budget) return false;
    beat = { name, spec, age: 0, from: lastK, loud: name === 'peak' || name === 'solo' || name === 'big' };
    stats.beats++;
    if (beat.loud) slowSound(spec, name);
    return true;
  }
  // 大きいスローの始まり：噛みつきの振りかぶり（エンジンの atkT 0.3 s）が残り lead 秒になった追手を探す。
  // 出すのは、かわしが出せるとき（クールダウンが溜まっている・技が選べる）で、見せ場（そばに 2 体以上／そのランの最初）だけ。
  function scanBite(A) {
    const g = sky(), c = g?.c, B = DODGE_SLOW.big;
    if (!g || !c || !g.Jt || !A?.enabled || g.modeRef?.() !== 'play') return;
    const t = now();
    for (const z of g.Jt) {
      if (!z || z.dead || z.stalker || z.skyLeap || !z.pos || !(z.atkT > 0) || z.atkT > B.lead) continue;
      // 1 回の噛みつきにつき 1 度だけ調べる（次の噛みつきまで 1.2 s ある）。
      if (t - (biteSeen.get(z) ?? -9) < .5) continue;
      biteSeen.set(z, t);
      if (!z.touching?.(1.3) || (g.ceRef?.() ?? 0) < c.invuln || !A.ready?.()) continue;
      let near = 0;
      for (const o of g.Jt) if (o && !o.dead && !o.stalker && o.pos && Math.abs(o.pos.y - c.pos.y) <= 1.2 && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < B.radius) near++;
      // 確認用の入口（?dodgeDemo=1）は場面を何度もやり直すので、「ランの最初」は数えない。
      const first = !A.demo && A.counts?.dodges === 0;
      if (bigMode !== 'all' && !first && near < B.near) continue;
      if (!A.preview?.(z)) continue;
      pre = { z, spent: 0, near, first };
      if (!beginBeat('big')) pre = null;
      return;
    }
  }
  // 判定「合わせて押す」（parry.js）：構えに合わせて押した瞬間に auto-dodge.js が呼ぶ（噛む前の先読みの代わり）。
  // 見せ場（そばに 2 体以上／そのランの最初／?dodgeBig=all）なら、大きいスローをここから始める。直後の start() が引き継ぐ。
  function prime(z, first) {
    const g = sky(), c = g?.c, B = DODGE_SLOW.big;
    if (slowMode !== 'peak' || bigMode === 'off' || reduced() || !c || !z || pre || beat) return false;
    let near = 0;
    for (const o of g.Jt) if (o && !o.dead && !o.stalker && o.pos && Math.abs(o.pos.y - c.pos.y) <= 1.2 && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < B.radius) near++;
    if (bigMode !== 'all' && !first && near < B.near) return false;
    pre = { z, spent: 0, near, first: !!first };
    if (!beginBeat('big')) { pre = null; return false; }
    return true;
  }
  // 各ページのループが毎コマ呼ぶ。dt：実時間（s）。返り値をゲームの dt に掛ける。
  // 素手の一撃（strike.js）も、当たる蹴りの間だけ遅くする。かわしのスローと重なったら、かわしの方だけ（掛け合わせない）。
  function timeScale(dt) {
    const k = dodgeScale(dt), s = Math.min(window.skyStrike?.timeScale?.(dt) ?? 1, window.skyBigLeap?.timeScale?.(dt) ?? 1);
    return k < 1 ? k : s;
  }
  function dodgeScale(dt) {
    dt = Math.min(.05, Math.max(0, +dt || 0)); realClock += dt;
    if (slowMode === 'off' || reduced()) { beat = null; pre = null; lastK = 1; orbitK = orbitNow = leadK = 0; veil(0); return 1; }
    const A = window.skyAutoDodge;
    if (slowMode === 'peak' && bigMode !== 'off' && !pre && !beat && !A?.flying && !window.skyParry?.on) scanBite(A);
    // 噛みつきが来なかった（離れた・相手が撃たれた・技が出せなかった）：すぐ戻す。
    if (pre && !A?.flying && !(pre.z.atkT > 0)) { if (beat && beat.name === 'big') beat.age = Math.max(beat.age, beat.spec.in + beat.spec.hold); pre = null; stats.misses++; }
    if (act && act.slowAt !== undefined && !beat && now() >= act.slowAt) {
      act.slowAt = undefined;
      if (window.skyAutoDodge?.flying) beginBeat(act.solo ? 'solo' : 'whiff');
    }
    let k = 1;
    if (beat) {
      beat.age += dt; k = slowScale(beat.spec, beat.age, beat.from);
      if (beat.age >= slowLength(beat.spec)) beat = null;
    } else if (slowMode === 'full' && window.skyAutoDodge?.flying) k = DODGE_SLOW.full;
    if (act) act.spent += (1 - k) * dt; else if (pre) pre.spent += (1 - k) * dt;
    stats.slowAdded += (1 - k) * dt;
    lastK = k;
    veil(beat && beat.loud ? clamp01((1 - k) / (1 - beat.spec.min)) : 0);
    // 先に引く具合：噛みつきが届く前から技の間まで 1、それ以外は 0 へ（どちらも実時間）。
    const lead = pre || (act && act.big && A?.flying) ? 1 : 0;
    leadK += (lead - leadK) * (1 - Math.exp(-dt / (DODGE_SLOW.big.frame / 3)));
    if (!lead && leadK < .01) leadK = 0;
    // 回り込み：実時間で進む（世界が遅い間に、カメラだけが動く）。戻りはゲームの時間で、着地までに 0（操作が戻るときの向きは変えない）。
    const O = DODGE_SLOW.orbit, on = act && act.big && act.orbit && A?.flying ? 1 : 0;
    orbitK = on ? orbitK + (1 - orbitK) * (1 - Math.exp(-dt / (O.rise / 3))) : 0;
    orbitNow = on ? act.orbit * O.angle * orbitK * (1 - smooth(act.t0 + (act.end - act.t0) * O.back, act.end - .03, now())) : 0;
    return k;
  }
  // 画面の四隅を少し暗く（決めの瞬間だけ）。値が変わったときだけ書く。
  function veil(v) {
    v = Math.round(v * 20) / 20;
    if (v === veilShown) return;
    if (!veilEl) {
      veilEl = document.createElement('div');
      veilEl.id = 'dodgeSlowVeil'; veilEl.setAttribute('aria-hidden', 'true');
      Object.assign(veilEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '5', opacity: '0',
        background: 'radial-gradient(ellipse at 50% 55%, rgba(10,14,30,0) 46%, rgba(10,14,30,.55) 100%)' });
      (document.getElementById('app') || document.body).appendChild(veilEl);
    }
    veilShown = v; if (window.skyVeil) window.skyVeil(veilEl, v, .05); else veilEl.style.opacity = String(v);   // screen-veil.js
  }
  // こもらせる道（主音量 → こもり → 出口）は 1 本だけ作って、スナイパーの覗きのスロー（sniper.js）と分け合う（2 本作ると主音量が 2 回つながる）。
  function sharedBus(ctx, master) { if (!muffle || muffle.ctx !== ctx) muffle = slowBus(ctx, master); return muffle; }
  function bus() { const g = sky(), ctx = g?.Ut?.ctx, master = g?.Ut?.master; return ctx && master ? sharedBus(ctx, master) : null; }
  // 音：見せ場（大きいスロー）は時空が歪む音、ほかは軽い音（低い一音・全体をこもらせる・戻るときに風切り）。部品は slowVoices。
  function slowSound(spec, name) {
    if (sfxMode === 'off') return;
    const kind = sfxMode === 'warp' && name === 'big' ? 'warp' : 'light';
    // 歪む音が鳴っている間（同じかわしの決めの一瞬など）は、軽い音を重ねない（こもり・揺れを途中で上書きして切ってしまう）。
    if (kind === 'light' && realClock < warpUntil) { stats.sfx.held = (stats.sfx.held || 0) + 1; return; }
    stats.sfx[kind]++; stats.sfxLast = kind;
    if (kind === 'warp') warpUntil = realClock + slowLength(spec);
    const g = sky(), ctx = g?.Ut?.ctx, master = g?.Ut?.master;
    if (!ctx || !master || ctx.state !== 'running') return;
    try {
      muffle = sharedBus(ctx, master);
      stats.sfxParts = slowVoices(muffle, spec, kind, ctx.currentTime, master.gain.value); (stats.sfxPartsBy ||= {})[kind] = stats.sfxParts;
    } catch {}
  }
  function combo(n) {
    stats.combo = Math.max(stats.combo, n);
    // 2026-12-13：点にならない数字は出さない（本人「点にならないならいらない派」）。数は stats.combo にだけ残す。`?dodgeCount=1` で前。
    if (!/[?&]dodgeCount=1(&|$)/.test(location.search)) return;
    if (!countEl) {
      const style = document.createElement('style');
      style.textContent = `#dodgeCombo{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 31%);transform:translate(-50%,0);z-index:40;pointer-events:none;padding:4px 18px 6px;border-radius:6px;background:linear-gradient(90deg,#162d29cc,#1c302bcc);border-bottom:2px solid #7fe0c0cc;color:#ffdfa0;font:700 34px/1 system-ui,sans-serif;letter-spacing:.04em;white-space:nowrap;will-change:transform,opacity}
#dodgeCombo[hidden]{display:none}
@media (max-height:430px){#dodgeCombo{font-size:28px}}`;
      document.head.appendChild(style);
      countEl = document.createElement('div'); countEl.id = 'dodgeCombo'; countEl.hidden = true; countEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(countEl);
    }
    countEl.textContent = '×' + n; countEl.hidden = false; countAt = now();
    if (!raf) raf = requestAnimationFrame(paintCombo);
  }
  function paintCombo() {
    raf = 0;
    if (!countEl || countEl.hidden) return;
    const age = now() - countAt;
    if (age > 1.1) { countEl.hidden = true; return; }
    const pop = reduced() ? 1 : age < .12 ? 1.3 - .3 * smooth(0, .12, age) : 1;
    countEl.style.opacity = String(Math.min(1, age / .05, (1.1 - age) / .25));
    countEl.style.transform = `translate(-50%,0) scale(${pop.toFixed(3)})`;
    raf = requestAnimationFrame(paintCombo);
  }
  function reset() {
    act = null; beat = null; pre = null; lastK = 1; orbitK = orbitNow = leadK = 0; veil(0); biteSeen = new WeakMap();
    for (const [z, r] of reacts) { const root = z.m?.root; if (root) { if (r.st) stumble?.release(z, r); root.rotation.set(0, Number.isFinite(z.yaw) ? z.yaw : root.rotation.y, 0); if (root.position.y === r.y) root.position.y += r.dy; } }
    reacts.clear();
    if (wind) { if (wind.r.st) stumble?.release(wind.z, wind.r); wind = null; }
    if (countEl) countEl.hidden = true;
  }

  window.skyTimeScale = timeScale;
  // 溜め（parry.js の合図）は反応が無くても描くので、場面ができたら描く前の処理を付けておく。
  (function hookSoon() { hook(); if (!hooked) setTimeout(hookSoon, 300); })();
  window.skyDodgeShow = { start, prime, camera, pitch, react, reactType: z => reacts.get(z)?.type || null, head: z => stumble?.head?.(z) || null, drop, impact, reset, timeScale, config: DODGE_SHOW, slow: DODGE_SLOW, stats, get windLast() { return wind?.last || null; }, windupAt,
    get slowMode() { return slowMode; }, set slowMode(v) { slowMode = v === 'off' || v === 'full' ? v : 'peak'; beat = null; pre = null; lastK = 1; veil(0); },
    get bigMode() { return bigMode; }, set bigMode(v) { bigMode = v === 'off' || v === 'all' ? v : 'auto'; },
    bus, get sfxMode() { return sfxMode; }, set sfxMode(v) { sfxMode = v === 'light' || v === 'off' ? v : 'warp'; }, sfxModes: ['warp', 'light', 'off'], slowBus, slowVoices,
    get orbit() { return orbitNow; }, get big() { return pre ? 'pre' : act && act.big ? 'act' : null; },
    get beat() { return beat ? { name: beat.name, age: +beat.age.toFixed(3), k: +lastK.toFixed(3) } : null; },
    get active() { return level() > 0; }, get level() { return level(); },
    poseInfo: z => reacts.get(z)?.pose || null, get stumble() { return stumble; },
    reaction: z => { const r = reacts.get(z); return r ? { type: r.type, age: +(now() - r.t0).toFixed(2), ang: +r.last.ang.toFixed(3), drop: +r.last.drop.toFixed(3) } : null; } };
}
