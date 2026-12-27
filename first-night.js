// 最初の 1 回だけの始まり方（2026-12-28 試作、docs/FIRST_NIGHT_2026-12-28.md）。?firstNight=1 のときだけ（既定では何もしない）。
// 本人「チュートリアル見直す余地ある？ユーザが馴染むまでの導線見直したい」→「1 だけを試作 URL で」→「はい」。
//   ① 滑空で決まった屋上（北西の庭）に降りる → ② 追手なしで、光る道を走る・柵を越える・すき間を渡る（約 30 m）
//   → ③ 追手が 1 体だけ来て、赤く光った瞬間に止める「今、ジャンプ！」→ ④ かわせたら、その場から本番の 2 分が始まる（時計・点・ライフは 0 から）。
// 決まり：
//   ・①〜③ の間、ランの時計は進まない（z.t を始めの値に留める）・湧かない・点も体力も減らない。④ で本編の開始（br）を今の場所で呼び直すので、
//     本番の 2 分はふつうのランと同じ物（追手の数・速さ・時間割・武器箱）。
//   ・かわしの判定・技は本番の物（parry.js・auto-dodge.js）。外れは作らない（入門の「かわし」の段と同じ。12/11 本人）：
//     追手が来てから赤までは、移動とジャンプの押しを受けない。押せるのは赤で止まった画面だけ。
//   ・画面には、今使う物だけ出す（時計・点・地図・スキルは ④ から）。
(root => {
  const params = new URLSearchParams(location.search);
  const CFG = Object.freeze({
    spot: Object.freeze({ x: -12.6, y: 8, z: -13.1 }), yaw: Math.atan2(-4.8, -7.4),   // 降りる所（北西の角）と、柵へまっすぐの向き
    dropY: 38, pull: 15,                                                    // 滑空を始める高さ・この高さ（足場から）で決まった所へ寄せる
    // 光る道。kind 1＝柵を越える・6＝すき間を跳ぶ（easy-help.js の光の描き方と同じ番号）
    path: [[-12.6, -13.1], [-8.4, -6.6], [-7.5, -4.2, 1], [-7.6, .4], [-7.6, 4.6, 6], [-6.6, 7.4], [-2.6, 8], [2.7, 8, 6], [5.2, 8]],
    goal: 1.8, chaser: Object.freeze([11.6, 8, 8]), away: [6, 10],
    side: .5, lost: 9, idle: 45, after: .55 });
  const TEXT = {
    move: t => t.touch ? '左側をなぞって、光る道を走る' : t.manual ? 'W で光る道を走る・マウスで向きを変える' : 'W で光る道を走る・A D で曲がる',
    rail: t => t.touch ? '低い柵は「ジャンプ」で越える' : '低い柵は Space で越える',
    gap: () => 'すき間は、走るだけで跳べる',
    push: t => t.touch ? 'いっぱいに倒すと、速く走って跳べる' : 'W を押したまま、縁で Space',
    goal: () => '光る輪まで走ろう',
    come: () => '追手だ。赤く光るまで待つ',
    done: () => 'かわせた！',
  };
  const on = params.get('firstNight') === '1' && !root.SKY_CANYON_MAP && !root.SKY_TEMPLE_MAP;
  const api = root.skyFirstNight = { on, CFG, TEXT, get stage() { return stage; }, get frozen() { return frozen; }, get quiet() { return stage === 'come' || stage === 'done'; }, get spot() { return on && !played ? CFG.spot : null; }, log: [] };
  let stage = 'off', played = false, frozen = false;   // off → air → run → come → done → off
  if (!on) return;

  const $ = id => document.getElementById(id), G = () => root.__game, I = () => root.__skyInternals;
  const input = () => ({ touch: !!root.skyFollowCamera?.touchDevice, manual: root.skyFollowCamera?.manualLook !== false });
  let clock = 0, slow = 0, seg = 1, chaser = null, base = 0, since = 0, tries = 0, okAt = 0, comeAt = 0;
  const go = (next, note = '') => { stage = next; since = clock; api.log.push({ stage: next, at: +clock.toFixed(2), ...(note && { note }) }); document.documentElement.classList.toggle('sky-first-night', next !== 'off'); };

  // ---------- 言葉と、止めた画面 ----------
  const css = document.createElement('style');
  css.textContent = `
.sky-first-night :is(#unityScoreHud,.hud-tl,#autoDodgeNote,#combatFeedback,#skillDock,#skyMinimap,#tSlide,#tFire,#ammoBox,#hookMark,#markMark,#blastMark,#easyHelpArrow,#toast,#hint,#scorePop,#skillTasks,#nightGoal,#edgePins,#contextActions){display:none!important}
#firstNightSay{position:absolute;left:50%;top:max(17%,64px);transform:translateX(-50%);z-index:24;pointer-events:none;max-width:min(88%,600px);padding:10px 20px;border-radius:8px;background:#07131cd9;color:#f3f8fb;font-size:18px;font-weight:700;line-height:1.4;text-align:center;text-wrap:balance}
#firstNightSay[data-kind=done]{background:none;color:#ffe2a8;font-size:34px;font-weight:800;text-shadow:0 2px 10px #1a0f05,0 0 2px #1a0f05}
#firstNightStop{position:absolute;inset:0;z-index:23;pointer-events:none;background:radial-gradient(circle at 50% 56%,#0000 0 24%,#120509b8 62%)}
#firstNightStop b{position:absolute;left:50%;top:max(15%,54px);transform:translateX(-50%);white-space:nowrap;color:#fff;font-size:clamp(30px,5.2cqw,54px);font-weight:900;line-height:1.2;text-shadow:0 3px 14px #3a0508,0 0 3px #3a0508}
#firstNightStop b i{font-style:normal;color:#ff6a55}
#firstNightStop kbd{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);min-width:240px;padding:12px 26px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#0d1a24e6;color:#fff;font:800 24px/1.2 system-ui,sans-serif;text-align:center;animation:firstNightKey .7s infinite alternate}
.sky-first-night-stop #tJump{z-index:25!important;background:#ff6a55!important;color:#fff!important;border-color:#fff!important;opacity:1!important;box-shadow:0 0 0 6px #ffffff40,0 0 26px #ff6a55!important;animation:firstNightKey .7s infinite alternate}
@keyframes firstNightKey{from{filter:brightness(1)}to{filter:brightness(1.45)}}
@media(prefers-reduced-motion:reduce){#firstNightStop kbd,.sky-first-night-stop #tJump{animation:none}}
#firstNightSay[hidden],#firstNightStop[hidden]{display:none}`;
  document.head.append(css);
  let box = null, stop = null, shown = '';
  function ui() {
    if (box) return; const app = $('app') || document.body;
    box = Object.assign(document.createElement('div'), { id: 'firstNightSay', hidden: true }); box.setAttribute('role', 'status');
    stop = Object.assign(document.createElement('div'), { id: 'firstNightStop', hidden: true }); stop.setAttribute('role', 'status'); app.append(box, stop);
  }
  function say(id) {
    ui(); if (shown === id) return; shown = id; box.hidden = !id; box.dataset.kind = id || ''; if (id) box.textContent = TEXT[id](input());
  }
  function freeze(v) {
    if (frozen === v) return; frozen = v; ui(); stop.hidden = !v; document.documentElement.classList.toggle('sky-first-night-stop', v);
    if (v) { say(''); stop.innerHTML = `<b><i>赤！</i> 今、ジャンプ！</b>${input().touch ? '' : '<kbd>Space</kbd>'}`; api.log.push({ stage: 'red', at: +clock.toFixed(2) }); }
  }

  // ---------- 時間を止める（描画は続ける。ゲームの時計 ce ごと止まるので、赤の合図は押すまで赤のまま） ----------
  let scaled = false;
  function hookTime() {
    if (scaled) return; scaled = true;
    const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
    const inner = () => old?.get ? old.get.call(root) : base;
    const mine = dt => { if (frozen) return 0; const f = inner(); return typeof f === 'function' ? f(dt) : 1; };
    Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  }

  // ---------- 押しの受け方：来てから赤までは捨てる・赤で止まっている間はジャンプだけ通す ----------
  const isJump = e => e.type === 'keydown' ? e.code === 'Space' : !!e.target?.closest?.('#tJump');
  const waiting = () => stage === 'come' && !frozen;
  for (const type of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) root.addEventListener(type, e => {
    if (G()?.mode !== 'play') return;
    if (frozen) {
      if (isJump(e) && !e.repeat) { freeze(false); okAt = 0; return; }   // 同じ押しが、そのまま本編の判定へ届く
      if (e.type === 'keydown' && ['KeyF', 'KeyE', 'KeyQ', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
    } else if (waiting() && isJump(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true, passive: false });
  function still() {
    const g = G(), s = I(); for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) g.keys[k] = false;
    s.inputState.x = s.inputState.y = 0;
  }

  // ---------- 光る道 ----------
  const P = CFG.path.map(([x, z, kind]) => ({ x, y: CFG.spot.y, z, kind }));
  function guide() {
    const c = G().P, d = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
    // 近づいたか、その先の線に乗ったら、次の点へ
    while (seg < P.length - 1) { const a = P[seg], b = P[seg + 1], l = d(a, b) || 1, t = ((c.pos.x - a.x) * (b.x - a.x) + (c.pos.z - a.z) * (b.z - a.z)) / l; if (d(c.pos, a) < 1.3 || t > .4 && Math.abs((c.pos.x - a.x) * (b.z - a.z) - (c.pos.z - a.z) * (b.x - a.x)) / l < 3) seg++; else break; }
    const here = { x: c.pos.x, y: c.onGround ? c.pos.y : CFG.spot.y, z: c.pos.z }, next = P[seg], pts = [here, ...P.slice(seg)];
    if (next.kind && d(c.pos, P[seg - 1]) > 1.2 && !passed(c.pos, P[seg - 1], next)) pts.splice(1, 0, P[seg - 1]);
    // 道から外れたら（溝の底・別の屋上）、町の道の網で戻る線を引く
    const lost = off(c.pos) > 4.5 || c.onGround && c.pos.y < CFG.spot.y - 1.2, back = lost ? root.skyEasyHelp?.routeTo?.(P[Math.max(seg - (next.kind ? 1 : 0), 0)]) : null;
    root.skyEasyHelp?.guide?.(back || pts);
  }
  const passed = (p, a, b) => (p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z) > 0;
  function off(p) { let m = 1e9; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / l)); m = Math.min(m, Math.hypot(p.x - a.x - (b.x - a.x) * t, p.z - a.z - (b.z - a.z) * t)); } return m; }

  // ---------- 追手 ----------
  const clear = () => { const s = I(); for (const e of s.Jt) { s.ue.remove(e.m.root); e.pool && s.ue.remove(e.pool); } s.Jt.length = 0; };
  // 置く所：決めた所から走ってきた人なら決めた点。違う所にいれば、同じ高さで見通せる 6〜10 m 先の、カメラの前に近い点。
  function place() {
    const g = G(), s = I(), c = g.P, [x, y, z] = CFG.chaser;
    if (Math.abs(c.pos.y - y) < .5 && Math.hypot(c.pos.x - x, c.pos.z - z) > 4.5 && Math.hypot(c.pos.x - x, c.pos.z - z) < 11 && Math.abs(c.pos.z - z) < 3 && c.pos.x > 2) return { x, y, z };
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); let best = null, score = -1e9;
    for (const n of g.NAV.nodes) { const dx = n.x - c.pos.x, dz = n.z - c.pos.z, l = Math.hypot(dx, dz); if (l < CFG.away[0] || l > CFG.away[1] || Math.abs(n.y - c.pos.y) > .4 || g.NAV.out[n.id].length < 3) continue;
      if (s.raycast(c.pos.x, c.pos.y + .9, c.pos.z, dx / l, 0, dz / l, l)) continue; const k = (dx * fx + dz * fz) / l; if (k > score) { score = k; best = n; } }
    return best;
  }
  function send() {
    const g = G(), s = I(), c = g.P, at = place(); clear(); chaser = null; if (!at) return false;
    chaser = new s.ri(at.x, at.y + 3, at.z); chaser.spawnT = .1; chaser.flank = false; chaser.yaw = Math.atan2(-(c.pos.x - at.x), -(c.pos.z - at.z)); s.Jt.push(chaser);
    root.skyParry?.forget?.(); base = root.skyParry?.stats?.parries || 0; comeAt = clock; return true;
  }
  function turn(want, k, dead = 0) { const c = G().P, d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); if (Math.abs(d) > dead) c.yaw += d * Math.min(1, k); }
  function face(dt) {   // 追手が見えるまで、視点をゆっくり向ける
    const c = G().P; if (!chaser) return; const want = Math.atan2(-(chaser.pos.x - c.pos.x), -(chaser.pos.z - c.pos.z)); turn(want + CFG.side, dt * 4, .03);   // まっすぐ向けると、来る追手が走者の背中に隠れる。少し横から見せて、右寄りに出す
    c.pitch += (-.12 - c.pitch) * Math.min(1, dt * 3);
  }

  // ---------- 本番へ ----------
  function release() {
    const g = G(), s = I(), c = g.P, pitch = c.pitch, vel = { x: c.vel.x, z: c.vel.z }, keep = chaser && !chaser.dead && !chaser.remove ? chaser : null;
    if (keep) s.Jt.splice(s.Jt.indexOf(keep), 1);   // かわした追手は消さずに、本番の最初の 1 体として残す
    played = true; root.skyEasyHelp?.guide?.(null); say(''); go('off'); chaser = null;
    s.br({ x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw });
    c.pitch = pitch; c.vel.x = vel.x; c.vel.z = vel.z; s.z.startAt = null;   // もう一度のときは、いつもの開幕から
    if (keep) { const out = s.Jt.length >= root.skyChallenge.initial(5) ? s.Jt.pop() : null; if (out) {   // 数はイージーの始まりと同じ 3 体
      s.ue.remove(out.m.root); out.pool && s.ue.remove(out.pool); } s.Jt.push(keep); }
    try { root.skyWeaponDrops?.seedOpening?.(s.Jt.filter(e => !e.dead).map(e => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z }))); } catch { /* 武器箱は 10 秒ごとにも来る */ }
    const guideCard = root.skyFirstRunGuide, at = () => document.querySelector('#unityScoreHud .unity-counter');
    setTimeout(() => { if (g.mode === 'play' && !guideCard?.visible) guideCard?.light?.({ kind: 'mission', blocking: false, ms: 4500, place: 'below', title: '夜明けまで、生き延びろ！', body: '朝日が昇れば、ゾンビは動けなくなる。', targets: () => [at()].filter(Boolean), after: () => {} }); }, 350);
  }

  // ---------- 1 コマごと（本編の Da の始めと終わり） ----------
  function before() {
    const g = G(), s = I(); if (!g || !s) return;
    if (g.mode === 'menu' || g.mode === 'over') { if (stage !== 'off') { freeze(false); root.skyEasyHelp?.guide?.(null); say(''); go('off'); } return; }
    if (g.mode !== 'play' || played) return;
    if (stage === 'off') { if (!['plane', 'glide'].includes(root.skyParaglider?.phase)) return; hookTime(); ui(); seg = 1; tries = 0; chaser = null; clock = 0; root.skyEntry?.coach?.stop?.(); go('air'); }
    if (stage === 'air' || waiting()) { if (waiting()) still(); }
  }
  function after(dt) {
    if (stage === 'off') return; const g = G(), s = I(), c = g.P, z = s.z; if (g.mode !== 'play') return; clock += dt;
    if (stage === 'air') {
      clear(); if (root.skyParaglider.holding()) { if (c.pos.y < CFG.spot.y + CFG.pull) { turn(CFG.yaw, dt * 2.6); c.pitch += (-.34 - c.pitch) * Math.min(1, dt * 2); } return; }   // 降りながら、道の方へ視点を回しておく
      root.skyWeaponDrops?.reset?.(); c.yaw = CFG.yaw; go('run');
    }
    z.t = Math.min(z.t, .05); z.spawnT = 3; c.life = root.skyChallenge.maxLives(3);
    if (stage === 'run') {
      clear(); guide(); const end = P[P.length - 1], near = Math.hypot(c.pos.x - end.x, c.pos.z - end.z);
      const railZ = seg <= 2 && c.pos.z > -10.4 && c.pos.z < -4.6;
      // 倒し方が足りないと、縁で止まって跳ばない（gap-auto.js は倒し切った向きだけを走りと見る）。止まりかけたら、その一言に替える。
      const push = Math.hypot(s.inputState.x || 0, s.inputState.y || 0) > .18 || g.keys.KeyW || g.keys.ArrowUp; slow = push && c.onGround && Math.hypot(c.vel.x, c.vel.z) < (input().touch ? 4 : 1.2) ? slow + dt : Math.max(0, slow - dt * 2);
      say(slow > .8 ? 'push' : railZ || seg === 2 ? 'rail' : seg <= 1 ? 'move' : seg <= 7 ? 'gap' : 'goal');
      if (near < CFG.goal && c.onGround || clock - since > CFG.idle && c.onGround && c.state === 'normal') { if (send()) { root.skyEasyHelp?.guide?.(null); go('come'); say('come'); } }
      return;
    }
    if (stage === 'come') {
      if (frozen) { for (const e of s.Jt) e.anim?.(0); return; }   // 描く前に姿勢を作り直す（しないと、噛みつきの溜めの絵が毎コマ重なって、体が浮き上がる）
      say('come'); face(dt); const P0 = root.skyParry;
      if ((P0?.stats?.parries || 0) > base) { go('done'); say('done'); okAt = 0; return; }
      if (P0?.shown === 'red' && P0.cueShown && cueRed()) { freeze(true); return; }
      if (!s.Jt.includes(chaser) || chaser.dead || clock - comeAt > CFG.lost) { if (++tries > 2) release(); else send(); }   // 来られない・落ちたら置き直す
      return;
    }
    if (stage === 'done') {   // 技が終わって床に着いたら、その場から本番
      if (chaser) chaser.atkCD = Math.max(chaser.atkCD || 0, 1);
      if (root.skyAutoDodge?.flying || !c.onGround || c.state !== 'normal') { okAt = 0; return; }
      okAt += dt; if (okAt > CFG.after) release();
    }
  }
  const cueRed = () => ['parrySense', 'parryMark', 'parryCue'].some(id => { const e = $(id); return e && !e.hidden && e.classList.contains('red'); });
  root.skyContextTutorial = { beforeFrame: before, afterFrame: after, freezePlayer: false, worldPaused: false, active: false };   // 本編にある、今は使われていない差し込み口

  // 湧きを止める・イージーで始める
  const attach = setInterval(() => {
    const search = root.skyZombieSearch, select = $('challengeDifficulty'), button = $('bStart'); if (!search?.suppressSpawns || !select || !button) return; clearInterval(attach);
    const old = search.suppressSpawns.bind(search); search.suppressSpawns = () => stage !== 'off' || old();
    if (select.value !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change', { bubbles: true })); }
  }, 100);
})(window);
