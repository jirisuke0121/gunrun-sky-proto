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
// 時間は遅くしない・速さは変えない（AGENTS.md 6 章）。動きを減らす設定（prefers-reduced-motion）ではカメラと光を動かさない。
// `?dodgeShow=0` で外す（12/06 夕方までの見え方）。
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

if (!off && typeof window !== 'undefined' && !window.skyDodgeShow) {
  const sky = () => window.__skyInternals;
  let act = null, focus = { x: 0, z: 0 }, shown = 0, flashEl = null, countEl = null, countAt = -9, raf = 0;
  const reacts = new Map();
  const stats = { shows: 0, reacts: 0, impacts: 0, combo: 0 };

  function start(info) {
    if (!info) return;
    const c = sky()?.c;
    act = { ...info, t0: now(), end: now() + (info.total || .8) };
    focus = { x: 0, z: 0 };
    if (c && info.attacker?.pos) focus = target(c, 0);
    shown++; stats.shows++;
    document.body.dataset.skyDodgeShow = JSON.stringify({ kind: info.kind, shows: stats.shows });
  }
  // 引き具合 0..1（始まり 0.2 s で 1、着地 +0.45 s まで保ち、0.55 s で戻る）。
  function level() {
    if (!act) return 0;
    const t = now(), age = t - act.t0, hold = act.end + DODGE_SHOW.after;
    if (t > hold + DODGE_SHOW.back) { act = null; return 0; }
    return smooth(0, DODGE_SHOW.rise, age) * (1 - smooth(hold, hold + DODGE_SHOW.back, t));
  }
  // 注目点のずれ（水平）：人物から相手へ 4 割（最大 1.6 m）。相手が倒れて遠くへ行ったら弱める。
  function target(c, k) {
    const a = act?.attacker;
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
    if (!k || reduced() || window.skyHumanView?.view === 'first') return null;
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
    return { k, shift: { x: focus.x * k, y: 0, z: focus.z * k }, distance: DODGE_SHOW.pullDistance * k,
      height: (DODGE_SHOW.pullHeight + DODGE_SHOW.behindHeight * behind) * k, closeMin: DODGE_SHOW.closeMin };
  }
  // follow-camera.js（自動カメラ）が読む：さらに下を向く量（rad）。
  const pitch = () => reduced() ? 0 : DODGE_SHOW.pitch * level();

  // ---- 相手の反応（見た目だけ） ----
  // type：down 倒れて起きる / press 肩を押されて沈む / sink 頭を踏まれて沈む / slam 壁へ突っ込む / whiff つんのめる / reel のけぞる。
  // dir：倒れる・傾く向き（水平、長さは問わない）。dur：長さ（s）。
  function react(z, type, dur, dir) {
    if (!z || z.dead || !z.pos) return;
    const d = Math.hypot(dir?.x || 0, dir?.z || 0) || 1;
    const prev = reacts.get(z);
    // 倒れている最中に軽い反応が来ても、倒れたまま。
    if (prev && prev.type === 'down' && type !== 'down' && now() - prev.t0 < prev.dur) return;
    reacts.set(z, { type, t0: now(), dur: Math.max(.3, dur || .8), dx: (dir?.x || 0) / d, dz: (dir?.z || 1) / d, dy: 0, y: NaN, last: { ang: 0, drop: 0 } });
    stats.reacts++;
    hook();
  }
  // その時点の傾き（rad、dir の向きへ頭が出る）と沈み（m、負なら持ち上げ）。
  function shape(r, age) {
    const p = age / r.dur;
    switch (r.type) {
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
    };
  }
  function paintReacts() {
    const t = now();
    for (const [z, r] of reacts) {
      const root = z.m?.root;
      const yaw = Number.isFinite(z.yaw) ? z.yaw : root?.rotation.y || 0;
      const age = t - r.t0;
      if (!root || z.dead || age >= r.dur) {
        if (root) { root.rotation.set(0, yaw, 0); if (root.position.y === r.y) root.position.y += r.dy; root.updateMatrixWorld(true); }
        reacts.delete(z); continue;
      }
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
  }
  function combo(n) {
    stats.combo = Math.max(stats.combo, n);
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
    act = null;
    for (const [z, r] of reacts) { const root = z.m?.root; if (root) { root.rotation.set(0, Number.isFinite(z.yaw) ? z.yaw : root.rotation.y, 0); if (root.position.y === r.y) root.position.y += r.dy; } }
    reacts.clear();
    if (countEl) countEl.hidden = true;
  }

  window.skyDodgeShow = { start, camera, pitch, react, drop, impact, reset, config: DODGE_SHOW, stats,
    get active() { return level() > 0; }, get level() { return level(); },
    reaction: z => { const r = reacts.get(z); return r ? { type: r.type, age: +(now() - r.t0).toFixed(2), ang: +r.last.ang.toFixed(3), drop: +r.last.drop.toFixed(3) } : null; } };
}
