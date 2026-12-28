// 最初の 1 回だけの始まり方（2026-12-28 試作、docs/FIRST_NIGHT_2026-12-28.md）。?firstNight=1 のときだけ（既定では何もしない）。
// 本人「チュートリアル見直す余地ある？ユーザが馴染むまでの導線見直したい」→「1 だけを試作 URL で」→「はい」。
//   ① 滑空で決まった屋上（中央屋上の北西の角）に降りる → ② 追手なしで、光る道を走る・柵を越える・すき間を渡る
//   → ③ 後ろから追手が来る。走ったまま、光った所で止める「今、ジャンプ！」 → ④ もう 1 体。今度は止めず、ゆっくりになる間に自分で押す
//   → ⑤ その場から本番の 2 分が始まる（時計と点は 0、ライフは満タンから）。最初の 20 秒は、逃げる先が光り続ける。
// 12/28 その 2（本人「これで十分だと思う？」→ 弱い所を挙げて「そうして」）：1 回めの作りは、立って赤まで待たせていた。
//   噛まれた回の半分は止まっているとき＝走りながら教える。赤（0.15 秒）は待たせず、光ったら（オレンジでも）成功にする。
// 決まり：
//   ・①〜④ の間、ランの時計は進まない（z.t を始めの値に留める）・湧かない・点も体力も減らない。⑤ で本編の開始（br）を今の場所で呼び直すので、
//     本番の 2 分はふつうのランと同じ物（追手の数・速さ・時間割・武器箱）。
//   ・かわしの判定・技は本番の物（parry.js・auto-dodge.js）。移動はずっと自分でできる。合図の前のジャンプだけ、追手がそばにいる間は受けない
//     （早押しの後の「合わせられない 1.2 秒」に入れないため）。
//   ・画面には、今使う物だけ出す（時計・点・地図・スキルは ⑤ から）。
(root => {
  const params = new URLSearchParams(location.search);
  const CFG = Object.freeze({
    spot: Object.freeze({ x: -12.6, y: 8, z: -13.1 }), yaw: Math.atan2(-4.8, -7.4),   // 降りる所（北西の角）と、柵へまっすぐの向き
    dropY: 38, pull: 15,                                                    // 滑空を始める高さ・この高さ（足場から）で決まった所へ寄せる
    // 光る道。kind 1＝柵を越える・6＝すき間を跳ぶ（easy-help.js の光の描き方と同じ番号）
    path: [[-12.6, -13.1], [-8.4, -6.6], [-7.5, -4.2, 1], [-7.6, .4], [-7.6, 4.6, 6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8, 6], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]], loop: 8,
    first: 5, second: 8,                                                    // この点へ向かい始めたら 1 体め（西の庭）・2 体め（東の庭）
    away: [3.9, 5.8], chase: 8.4, see: .14, slow: .3, swallow: 5,             // 出す距離（m、後ろ）・足の速さ（m/s。イージーの追手は 5.4 までで、走る人 6.0 に追いつかない＝教える間だけ速くする）・合図が出てから押せるまで・2 体めの間の時間の倍率・押しを受けない距離
    lost: 7, idle: 45, rest: 2.2, tries: 3, after: .45, lead: 20 });
  const TEXT = {
    move: t => t.touch ? '左側をなぞって、光る道を走る' : t.manual ? 'W で光る道を走る・マウスで向きを変える' : 'W で光る道を走る・A D で曲がる',
    rail: t => t.touch ? '低い柵は「ジャンプ」で越える' : '低い柵は Space で越える',
    gap: () => 'すき間は、走るだけで跳べる',
    push: t => t.touch ? 'いっぱいに倒すと、速く走って跳べる' : 'W を押したまま、縁で Space',
    first: () => '後ろから来た！ 光る道へ走れ',
    done: () => 'かわせた！',
    second: () => '次は自分で。走りながら、光ったらジャンプ',
    miss: () => '大丈夫。光ったらジャンプ',
    start: () => '本番！ 光る道へ逃げろ',   // すぐ後に、本編の目標のカード（夜明けまで、生き延びろ！）が出る
  };
  const on = params.get('firstNight') === '1' && !root.SKY_CANYON_MAP && !root.SKY_TEMPLE_MAP;
  let stage = 'off', played = false, frozen = false, slowing = false, leading = false;   // off → air → run → chase（1 体め）→ done → run → chase（2 体め）→ done → off（本番）
  let clock = 0, slow = 0, seg = 1, turnNo = 1, chaser = null, base = 0, since = 0, tries = 0, okAt = 0, comeAt = 0, again = 0, pend = false, litAt = -9, kicks = 0;
  const api = root.skyFirstNight = { on, CFG, TEXT, get stage() { return stage; }, get turn() { return turnNo; }, get frozen() { return frozen; }, get slowing() { return slowing; }, get lead() { return leading; }, get chaser() { return chaser; },
    get quiet() { return stage !== 'off'; }, get spot() { return on && !played ? CFG.spot : null; }, log: [] };
  if (!on) return;

  const $ = id => document.getElementById(id), G = () => root.__game, I = () => root.__skyInternals, Y = () => root.skyParry;
  const input = () => ({ touch: !!root.skyFollowCamera?.touchDevice, manual: root.skyFollowCamera?.manualLook !== false });
  const note = (name, more) => api.log.push({ stage: name, turn: turnNo, at: +clock.toFixed(2), ...more });
  const go = next => { stage = next; since = clock; note(next); document.documentElement.classList.toggle('sky-first-night', next !== 'off'); };

  // ---------- 言葉と、止めた画面・ゆっくりの画面 ----------
  const css = document.createElement('style');
  css.textContent = `
.sky-first-night :is(#unityScoreHud,.hud-tl,#autoDodgeNote,#combatFeedback,#skillDock,#skyMinimap,#tSlide,#tFire,#ammoBox,#hookMark,#markMark,#blastMark,#easyHelpArrow,#toast,#hint,#scorePop,#skillTasks,#nightGoal,#edgePins,#contextActions){display:none!important}
#firstNightSay{position:absolute;left:50%;top:max(17%,64px);transform:translateX(-50%);z-index:24;pointer-events:none;max-width:min(88%,600px);padding:10px 20px;border-radius:8px;background:#07131cd9;color:#f3f8fb;font-size:18px;font-weight:700;line-height:1.4;text-align:center;text-wrap:balance}
#firstNightSay[data-kind=done]{background:none;color:#ffe2a8;font-size:34px;font-weight:800;text-shadow:0 2px 10px #1a0f05,0 0 2px #1a0f05}
#firstNightStop{position:absolute;inset:0;z-index:23;pointer-events:none;background:radial-gradient(circle at 50% 56%,#0000 0 24%,#120509b8 62%)}
#firstNightStop b{position:absolute;left:50%;top:max(15%,54px);transform:translateX(-50%);white-space:nowrap;color:#fff;font-size:clamp(30px,5.2cqw,54px);font-weight:900;line-height:1.2;text-shadow:0 3px 14px #3a0508,0 0 3px #3a0508}
#firstNightStop[data-kind=slow]{background:none}
#firstNightStop b i{font-style:normal;color:var(--cue,#ffa53c)}
#firstNightStop kbd{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);min-width:240px;padding:12px 26px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#0d1a24e6;color:#fff;font:800 24px/1.2 system-ui,sans-serif;text-align:center;animation:firstNightKey .7s infinite alternate}
.sky-first-night-stop #tJump{z-index:25!important;background:#ff7a4a!important;color:#fff!important;border-color:#fff!important;opacity:1!important;box-shadow:0 0 0 6px #ffffff40,0 0 26px #ff7a4a!important;animation:firstNightKey .7s infinite alternate}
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
  function prompt(kind) {   // 'stop'＝止めた画面・'slow'＝ゆっくり・''＝なし
    ui(); if (stop.dataset.kind === kind && stop.hidden === !kind) return; stop.dataset.kind = kind; stop.hidden = !kind; document.documentElement.classList.toggle('sky-first-night-stop', !!kind);
    if (!kind) return; say(''); stop.style.setProperty('--cue', Y()?.shown === 'red' ? '#ff6a55' : '#ffa53c');
    stop.innerHTML = `<b>${kind === 'stop' ? '<i>光った！</i> 今、ジャンプ！' : '<i>光ったら</i>ジャンプ！'}</b>${input().touch ? '' : '<kbd>Space</kbd>'}`;
  }

  // ---------- 時間（描画は続ける。ゲームの時計 ce ごと止まる・遅くなるので、合図は押すまで同じ長さだけ残る） ----------
  let scaled = false;
  function hookTime() {
    if (scaled) return; scaled = true;
    const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
    const inner = () => old?.get ? old.get.call(root) : base;
    const mine = dt => { if (frozen) return 0; const f = inner(), k = typeof f === 'function' ? f(dt) : 1; return slowing ? Math.min(k, CFG.slow) : k; };
    Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  }

  // ---------- 押しの受け方 ----------
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), away = () => chaser ? flat(chaser.pos, G().P.pos) : 99;
  // 今、押せば本番の判定で合う合図が出ているか（合図の追手がこの 1 体で、出てから見える時間がたった）
  const cueAge = () => { const p = Y(), q = p?.cue; return q && !q.hit && p.wind?.z === chaser ? I().ceRef() - q.start : -1; };
  const isJump = e => e.type === 'keydown' ? e.code === 'Space' : !!e.target?.closest?.('#tJump');
  for (const type of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) root.addEventListener(type, e => {
    if (G()?.mode !== 'play' || stage !== 'chase') return;
    const drop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (frozen) {
      if (isJump(e) && !e.repeat) { frozen = false; prompt(''); return; }   // 同じ押しが、そのまま本編の判定へ届く
      if (e.type === 'keydown' && ['KeyF', 'KeyE', 'KeyQ', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'].includes(e.code)) drop();
      return;
    }
    if (!isJump(e) || away() > CFG.swallow) return;
    const age = cueAge(); if (age >= CFG.see) return;                       // 光っている：本編へ
    if ((age >= 0 || slowing) && !e.repeat) pend = true;                    // 光った直後の早い押し：押せるようになった所で出す
    drop();
  }, { capture: true, passive: false });

  // ---------- 光る道（最後の 3 点は、東の庭をまわり続ける） ----------
  const P = CFG.path.map(([x, z, kind]) => ({ x, y: CFG.spot.y, z, kind }));
  const next = i => i + 1 < P.length ? i + 1 : CFG.loop, passed = (p, a, b) => (p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z) > 0;
  let prev = 0;
  function guide() {
    const c = G().P;
    for (let k = 0; k < 4; k++) {   // 近づいたか、その先の線に乗ったら、次の点へ
      const a = P[seg], b = P[next(seg)], l = flat(a, b) || 1, t = ((c.pos.x - a.x) * (b.x - a.x) + (c.pos.z - a.z) * (b.z - a.z)) / l;
      if (flat(c.pos, a) < 1.5 || t > .4 && t < l && Math.abs((c.pos.x - a.x) * (b.z - a.z) - (c.pos.z - a.z) * (b.x - a.x)) / l < 3) { prev = seg; seg = next(seg); } else break;
    }
    const here = { x: c.pos.x, y: c.onGround ? c.pos.y : CFG.spot.y, z: c.pos.z }, to = P[seg], from = P[prev], pts = [here];
    if (to.kind && flat(c.pos, from) > 1.2 && !passed(c.pos, from, to)) pts.push(from);
    for (let i = seg, k = 0; k < 4; k++, i = next(i)) pts.push(P[i]);
    // 道から外れたら（溝の底・別の屋上）、町の道の網で戻る線を引く
    const lost = off(c.pos) > 4.5 || c.onGround && Math.abs(c.pos.y - CFG.spot.y) > 1.3, back = lost ? root.skyEasyHelp?.routeTo?.(to.kind ? from : to) : null;
    root.skyEasyHelp?.guide?.(back || pts);
  }
  function off(p) { let m = 1e9; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / l)); m = Math.min(m, Math.hypot(p.x - a.x - (b.x - a.x) * t, p.z - a.z - (b.z - a.z) * t)); } return m; }

  // ---------- 追手 ----------
  const drop = e => { const s = I(); s.ue.remove(e.m.root); e.pool && s.ue.remove(e.pool); };
  const clear = keep => { const s = I(); for (const e of s.Jt) if (e !== keep) drop(e); s.Jt.length = 0; if (keep) s.Jt.push(keep); };
  const heading = () => { const c = G().P, v = Math.hypot(c.vel.x, c.vel.z); return v > 1.5 ? [c.vel.x / v, c.vel.z / v] : [-Math.sin(c.yaw), -Math.cos(c.yaw)]; };
  // 置く所：同じ高さで見通せる、進む向きの斜め後ろ（カメラの後ろ＝急に現れて見えない）。追いつくと、走者の脇から画面に入ってくる。
  function place() {
    const g = G(), s = I(), c = g.P, [fx, fz] = heading(); let best = null, score = -1e9;
    for (const n of g.NAV.nodes) { const dx = n.x - c.pos.x, dz = n.z - c.pos.z, l = Math.hypot(dx, dz); if (l < CFG.away[0] || l > CFG.away[1] || Math.abs(n.y - c.pos.y) > .4 || g.NAV.out[n.id].length < 3) continue;
      if (s.raycast(c.pos.x, c.pos.y + .3, c.pos.z, dx / l, 0, dz / l, l)) continue; const k = -Math.abs((dx * fx + dz * fz) / l + .84); if (k > score) { score = k; best = n; } }
    return best;
  }
  function send() {
    const s = I(), c = G().P; again = 0; pend = false; slowing = false; litAt = -9; Y()?.forget?.(); base = Y()?.stats?.parries || 0; comeAt = clock; c.invuln = Math.min(c.invuln, s.ceRef() - .01);
    const [fx, fz] = heading(), e = chaser, d = e ? away() : 99, ahead = e && ((e.pos.x - c.pos.x) * fx + (e.pos.z - c.pos.z) * fz) / (d || 1) > -.2;
    if (e && !e.dead && !e.remove && ahead && d < 14 && Math.abs(e.pos.y - c.pos.y) < 1) { clear(e); e.atkCD = 0; return true; }   // 前に見えている追手は、置き直さずにそのまま来る
    const at = place(); if (!at) return false;
    clear(); chaser = new s.ri(at.x, at.y + .01, at.z); chaser.spawnT = .05; chaser.flank = false; chaser.speedMul = 1; chaser.yaw = Math.atan2(-(c.pos.x - at.x), -(c.pos.z - at.z)); s.Jt.push(chaser); return true;
  }

  // ---------- 本番へ ----------
  function release() {
    const s = I(), c = G().P, pitch = c.pitch, vel = { x: c.vel.x, z: c.vel.z }, keep = chaser && !chaser.dead && !chaser.remove && s.Jt.includes(chaser) ? chaser : null;
    if (keep) { s.Jt.splice(s.Jt.indexOf(keep), 1); }   // かわした追手は消さずに、本番の最初の 1 体として残す
    played = true; frozen = slowing = false; prompt(''); root.skyEasyHelp?.guide?.(null); say(''); chaser = null; go('off');
    s.br({ x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw });
    c.pitch = pitch; c.vel.x = vel.x; c.vel.z = vel.z; s.z.startAt = null; if (root.skyStrike) root.skyStrike.charges = kicks;   // もう一度のときは、いつもの開幕から
    if (keep) { if (s.Jt.length >= root.skyChallenge.initial(5)) drop(s.Jt.pop()); s.Jt.push(keep); }   // 数はイージーの始まりと同じ 3 体
    try { root.skyWeaponDrops?.seedOpening?.(s.Jt.filter(e => !e.dead).map(e => ({ x: e.pos.x, y: e.pos.y, z: e.pos.z }))); } catch { /* 武器箱は 10 秒ごとにも来る */ }
    leading = true; say('start');
  }
  function lead() {   // 本番の最初の 20 秒：逃げる先を光らせ続ける（easy-help.js の道。走っていても消さない）
    const g = G(); if (g.mode === 'pause') return;
    if (g.mode !== 'play' || g.GAME.over || g.GAME.t > CFG.lead) { leading = false; say(''); return; }
    if (g.GAME.t > 4 || root.skyFirstRunGuide?.visible) say('');   // 本編の目標のカードと重ねない
  }

  // ---------- 1 コマごと（本編の Da の始めと終わり） ----------
  function before() {
    const g = G(), s = I(); if (!g || !s) return;
    if (g.mode === 'menu' || g.mode === 'over') { if (stage !== 'off') { frozen = slowing = false; prompt(''); root.skyEasyHelp?.guide?.(null); say(''); chaser = null; go('off'); } return; }
    if (g.mode !== 'play' || played) return;
    if (stage === 'off') { if (!['plane', 'glide'].includes(root.skyParaglider?.phase)) return; hookTime(); ui(); seg = 1; prev = 0; turnNo = 1; tries = 0; chaser = null; clock = 0; root.skyEntry?.coach?.stop?.(); kicks = root.skyStrike?.charges || 0; go('air'); }
    if (stage === 'chase' && pend && !frozen && cueAge() >= CFG.see) { pend = false; Y().press({}); s.c.jumpBuf = .15; }
  }
  function after(dt) {
    if (leading) lead();
    if (stage === 'off') return; const g = G(), s = I(), c = g.P, z = s.z, full = root.skyChallenge.maxLives(3); if (g.mode !== 'play') return; clock += dt;
    if (stage === 'air') {
      clear(); if (root.skyParaglider.holding()) { if (c.pos.y < CFG.spot.y + CFG.pull) { turn(CFG.yaw, dt * 2.6); c.pitch += (-.34 - c.pitch) * Math.min(1, dt * 2); } return; }   // 降りながら、道の方へ視点を回しておく
      root.skyWeaponDrops?.reset?.(); c.yaw = CFG.yaw; go('run');
    }
    if (root.skyStrike?.charges) root.skyStrike.charges = 0;   // 回し蹴りは本番から。蹴られて飛ぶ体はランの時計で動くので、時計を止めている間に出すと、その追手が固まったままになる
    const bitten = c.life < full; z.t = Math.min(z.t, .05); z.spawnT = 3; c.life = full;
    if (frozen) { for (const e of s.Jt) e.anim?.(0); return; }   // 描く前に姿勢を作り直す（しないと、噛みつきの溜めの絵が毎コマ重なって、体が浮き上がる）
    guide(); const ground = c.onGround && ['normal', 'slide'].includes(c.state);
    if (stage === 'run') {
      if (turnNo === 1) {
        clear(); const rail = seg <= 2 && c.pos.z > -10.4 && c.pos.z < -4.6;
        // 倒し方が足りないと、縁で止まって跳ばない（gap-auto.js は倒し切った向きだけを走りと見る）。止まりかけたら、その一言に替える。
        const push = Math.hypot(s.inputState.x || 0, s.inputState.y || 0) > .18 || g.keys.KeyW || g.keys.ArrowUp; slow = push && ground && Math.hypot(c.vel.x, c.vel.z) < (input().touch ? 4 : 1.2) ? slow + dt : Math.max(0, slow - dt * 2);
        say(slow > .8 ? 'push' : rail || seg === 2 ? 'rail' : seg <= 1 ? 'move' : 'gap');
      } else { if (chaser) chaser.atkCD = 9; say('second'); }
      const reach = ground && Math.abs(c.pos.y - CFG.spot.y) < .3 && seg >= (turnNo === 1 ? CFG.first : CFG.second) && clock - since > (turnNo === 1 ? 0 : CFG.rest);
      if ((reach || ground && clock - since > (turnNo === 1 ? CFG.idle : 14)) && send()) go('chase');
      return;
    }
    if (stage === 'chase') {
      if ((Y()?.stats?.parries || 0) > base) { slowing = false; prompt(''); go('done'); say('done'); okAt = 0; return; }
      if (bitten) { note('bite'); slowing = false; prompt(''); again = clock + 1.6; tries++; pend = false; litAt = -9; }
      if (again) { chaser.atkCD = 9; say('miss'); if (clock < again || root.skyBite?.locked || !ground) return; if (tries >= CFG.tries) release(); else if (!send()) release(); return; }
      const age = cueAge(), lit = age >= 0 && ground;
      if (turnNo === 1) { say('first'); if (lit && age >= CFG.see) { frozen = true; note('stop', { cue: Y().shown }); prompt('stop'); return; } }
      else {   // 走者が止まりかけると、合図は 1〜2 コマおきに消えたり出たりする（近づく速さから読むため）。いちど光ったら、離れるまで続きとして見せる
        if (lit) litAt = clock; const near = clock - litAt < .6 && away() < 2.8; if (!near) pend = false;
        slowing = near && !pend; prompt(slowing ? 'slow' : ''); if (!near) say('second');   // 早く押した人は、時間を戻して、すぐに技へつなぐ
      }
      if (!s.Jt.includes(chaser) || chaser.dead || clock - comeAt > CFG.lost) { if (++tries >= CFG.tries) release(); else send(); }   // 来られない・落ちたら置き直す
      return;
    }
    if (stage === 'done') {   // 技が終わって床に着いたら、次へ
      if (chaser) chaser.atkCD = 9;
      if (root.skyAutoDodge?.flying) { okAt = 0; return; }
      okAt += dt; if (okAt < CFG.after || !ground) return;   // 跳び続ける人も、着いた 1 コマで先へ進む
      if (turnNo === 1) { turnNo = 2; tries = 0; go('run'); } else { if (chaser) chaser.atkCD = 1; release(); }
    }
  }
  function turn(want, k) { const c = G().P, d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); c.yaw += d * Math.min(1, k); }
  root.skyContextTutorial = { beforeFrame: before, afterFrame: after, freezePlayer: false, worldPaused: false, active: false };   // 本編にある、今は使われていない差し込み口

  // 湧きを止める・イージーで始める
  const attach = setInterval(() => {
    const search = root.skyZombieSearch, select = $('challengeDifficulty'), button = $('bStart'); if (!search?.suppressSpawns || !select || !button) return; clearInterval(attach);
    const old = search.suppressSpawns.bind(search); search.suppressSpawns = () => stage !== 'off' || old();
    const pace = search.speed?.bind(search); search.speed = (e, v) => e === chaser && stage !== 'off' ? stage === 'chase' && !again ? CFG.chase : 3 : pace ? pace(e, v) : v;
    if (select.value !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change', { bubbles: true })); }
  }, 100);
})(window);
