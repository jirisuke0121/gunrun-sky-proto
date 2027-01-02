// 最初の 1 周（2026-12-28、12/29 から既定、docs/FIRST_NIGHT_2026-12-28.md の 9 章）。初めての人の最初の 1 回だけ、first-night.js が、かわしを 2 回覚えた後に呼ぶ。
// 本人「入門コースで体験できる一連の操作をメインマップでスムーズに体験できるなら」「基本操作覚えたあと、ユーザが一連のパルクールを楽しめる状態にさせたい」。
// 12/28 その 5（本人「テキストじゃなくて着実にできるように誘導」「技が決まるとゲージが溜まってキックができる紹介」「その都度止めてプレイヤーに操作覚えてもらいたい」）：
//   行き＝覚える：溝を跳び移る・柵を乗り越える（skill。右の手足 → 両手両足が光る）→ 追手を蹴る（kick）→ ロープで通りへ（rope）→ フックで屋上へ戻る（hook）
//   帰り＝自分でつなぐ：行きと同じ溝・柵・蹴り（chain。止めない）→ 赤い缶で東の橋へ（can）
//   見せ場：輪が出たらジャンプだけの通し（line：鉄棒 → 壁 → 塔 → 滑り台 → 大飛び → 大車輪 → 棟 → 中央屋上）→ その場から本番。
//   新しい操作は、押せば必ず決まる所に来た瞬間に時間を止め、これから飛ぶ線を点で描いて、押してもらう。押すまで進まない。
// 決まり：
//   ・足した物は無い。今の町の仕掛けと、つながる道・登る道（town-line.js・line-moves.js）をそのまま使う。前の仕掛けの着く所が、次の仕掛けの始まり。
//   ・追手は、蹴る 1 体だけ（ほかは出さない。通しの後ろの群れは絵だけ。噛まれない）。印は、次に使う物に 1 つだけ。1 回できたら次へ。
//   ・外れたら、その場の近くからやり直す。「本番へ」はいつでも押せる。
(root => {
  const N = root.skyFirstNight; if (!N) return;
  let ready = false; const install = root.skyFirstLapInstall = () => {   // first-night.js が出ると決まった人にだけ用意する
  if (ready) return; ready = true;
  const CFG = Object.freeze({
    rope: [-12, 8, 12], ropeTop: [-12, 10.1, 12], back: [-12, 10.3, 12], reach: 30, off: -26, skill: [-9.6, 8, 10.6, .1], rail: [-12.3, 8, 1.8, 0], fight: [-10.5, 8, -4.4, 0], can: [11.5, 8, -6.5], drop: [23.4, 12, -2.5], land: [18.7, 12, -2.5],
    near: 2.6, late: .4, slow: .4, linger: .22, ease: .35, lost: 7, stuck: 16, tries: 2, all: 4, fade: .28,   // 押す合図を出す距離・輪が出て押さない人の時間をゆっくりにするまで（秒）と倍率・進まないときにやり直すまで・仕掛けを見つけられない人を、すぐ前へ置くまで・同じ所のやり直しの数・全部で
    from: { bridge: [18.4, 12, -2.45, -Math.PI / 2], mouth: [43.4, 14.4, -8, Math.PI / 2], deck: [-31, 11.9, -9.6, Math.PI / 2], ridge: [-43.4, 15, 3.7, -Math.PI / 2] } });
  // 矢印の行き先：溝（W＝西・E＝東・N＝北の小さい溝）と柵。どちらからでも越えられる
  const GAPS = [[-8, 8, 5.4, -8, -.4], [8, 8, 5.4, 8, -.4], [-.6, 8, -8.7, -5.6, -8.7]], RAIL = [-12.3, 9, -.6, -12.3, -4.6];
  const ORDER = ['skill', 'kick', 'rope', 'hook', 'chain', 'can', 'line'], PARTS = ['bridge', 'mouth', 'deck', 'ridge', 'crane'];
  const TEXT = {
    gap: () => '溝を跳び移ろう', vault: () => '柵を乗り越えよう', half: () => '右の手足が光った。あと 1 回！', full: () => '手足が光った！',
    rope: () => '次は、ロープ', ride: () => '通りまで滑る', hookFar: () => '屋上へ戻ろう', chain: () => '今度は自分で。止まらずに赤い缶まで',
    edge: t => t.touch ? '縁で止まったら、ジャンプ' : '縁で止まったら、Space',   // 3 m より高い縁は、走るだけでは降りない（gap-auto.js）
    can: () => '赤い缶へ', line: () => '足元に輪が出たら、ジャンプ！', lineNow: t => t.touch ? '輪が出るたびに、ジャンプ！' : '輪が出るたびに、Space！', again: () => 'もう一度。輪が出たら、ジャンプ！',
    all: () => '一周、つながった！' };
  // 止めた画面の言葉（色の付く所＝覚える技の名前）
  const STOP = { gap: '<i>跳び移る</i> 今、ジャンプ！', vault: '<i>乗り越える</i> 今、ジャンプ！', rope: '<i>つかまる</i> 今、ジャンプ！', hook: t => `<i>フック</i> ${t.touch ? '印をタップ' : '印へ飛ぶ'}`, can: t => `<i>赤い缶</i> ${t.touch ? '印をタップ' : '高く飛ぶ'}`, line: '<i>輪が出た</i> 今、ジャンプ！', ridge: '<i>回って渡る</i> 今、ジャンプ！', crane: '<i>手を離す</i> 今、ジャンプ！' };
  let kit = null, step = 'off', clock = 0, since = 0, part = 'bridge', idle = 0, tries = {}, retries = 0, wait = 0, fade = 0, pending = null, held = null, turnTo = null, won = 0, told = false, skip = false, zips = 0, blasts = 0, hooks = 0, jumps = 0, slow = 0, still = null, dark = 0, off = false, learned = {}, count = { gap: 0, leap: 0 }, leg = 0, cheer = null, cheerT = 0, keep = null, ringT = 0, hangT = 0, flyV = null, near = false, own = false;   // own：帰りの蹴りを済ませた
  const $ = id => document.getElementById(id), G = () => root.__game, I = () => root.__skyInternals, L = () => root.skyTownLine, M = () => root.skyLineMoves;
  const flat = (a, x, z) => Math.hypot(a.x - x, a.z - z), html = document.documentElement;
  const css = document.createElement('style');
  css.textContent = `
.sky-first-night:not(.fl-hook) #hookMark,.sky-first-night:not(.fl-can) #blastMark,.sky-first-night :is(#blastHint,#shakeMoment,.catchbox,#swingHint,#swingGripStatus){display:none!important}
.fl-hook #firstNightSay{top:auto;bottom:9%}
.fl-now #tJump{outline:4px solid #ffd98a!important;outline-offset:4px;animation:firstNightKey .7s infinite alternate}
#firstLapMark{position:absolute;left:0;top:0;z-index:22;width:0;height:0;pointer-events:none}
#firstLapMark[hidden],#firstLapSkip[hidden]{display:none!important}
#firstLapMark svg{position:absolute;left:-22px;top:-52px;width:44px;height:52px;filter:drop-shadow(0 2px 5px #000a);animation:firstLapBob .8s infinite alternate ease-in-out}
#firstLapMark.side svg{top:-26px;left:-22px;animation:none}
@keyframes firstLapBob{to{transform:translateY(-7px)}}
#firstLapSkip{position:absolute;z-index:26;right:calc(max(14px,env(safe-area-inset-right)) + 116px);top:max(9px,env(safe-area-inset-top));min-width:104px;min-height:44px;padding:8px 16px;border:2px solid #ffffffb0;border-radius:10px;background:#07131cd9;color:#fff;font:700 16px/1.2 system-ui,sans-serif;pointer-events:auto;cursor:pointer}
#firstLapSkip kbd{margin-right:8px;padding:2px 7px;border:1px solid #fff;border-bottom-width:3px;border-radius:5px;font:700 13px/1.2 system-ui,sans-serif}
#firstLapFade{position:absolute;inset:0;z-index:21;background:#0a1219;pointer-events:none}
#firstLapTrace{position:absolute;inset:0;z-index:22;width:100%;height:100%;pointer-events:none;overflow:visible}
#firstLapTrace[hidden]{display:none}
.has-pause :is(#firstLapMark,#firstLapSkip,#firstLapTrace,#firstLapFade){visibility:hidden!important}
#firstLapTrace path{fill:none;stroke-linecap:round;stroke-dasharray:1 17}
#firstLapTrace path.b{stroke:#2a1604;stroke-width:11}
#firstLapTrace path.f{stroke:#ffd98a;stroke-width:7;animation:firstLapFlow .7s infinite linear}
#firstLapTrace ellipse{fill:#ffc35a40;stroke:#ffd98a;stroke-width:4}
@keyframes firstLapFlow{from{stroke-dashoffset:18}to{stroke-dashoffset:0}}
@media(prefers-reduced-motion:reduce){#firstLapTrace path.f,#firstLapMark svg,.fl-now #tJump{animation:none!important}}`;
  document.head.append(css);
  let markBox = null, button = null, veil = null, trace = null;
  function ui() {
    if (markBox) return; const app = $('app') || document.body;
    markBox = Object.assign(document.createElement('div'), { id: 'firstLapMark', hidden: true }); markBox.setAttribute('aria-hidden', 'true');
    markBox.innerHTML = '<svg viewBox="0 0 44 52"><path d="M22 50 4 26h10V4h16v22h10z" fill="#ffc35a" stroke="#2a1604" stroke-width="3" stroke-linejoin="round"/></svg>';
    button = Object.assign(document.createElement('button'), { id: 'firstLapSkip', type: 'button', hidden: true }); button.addEventListener('click', () => { skip = true; });
    veil = Object.assign(document.createElement('div'), { id: 'firstLapFade' }); trace = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trace.id = 'firstLapTrace'; trace.setAttribute('aria-hidden', 'true'); trace.innerHTML = '<path class="b"/><path class="f"/><ellipse/>'; trace.setAttribute('hidden', '');
    app.append(veil, trace, markBox, button); root.skyVeil(veil, 0);
  }
  root.addEventListener('keydown', e => { if (e.code !== 'Enter' || e.repeat || step === 'off' || G()?.mode !== 'play') return; skip = true; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  // 次に使う物の上に、下向きの矢印 1 つ。画面の外なら、端でその向きを指す
  function point(at) {
    if (!at) { markBox.hidden = true; return; } const s = I(), W = root.__VW(), H = root.__VH(), v = G().P.pos.clone().set(...at); s.Se.updateMatrixWorld(); v.project(s.Se); const behind = v.z > 1;
    let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, side = behind || x < 40 || x > W - 40 || y < -H || y > H - 60, a = 0;
    if (side) { let dx = x - W / 2, dy = y - H / 2; if (behind) { dx = -dx; dy = Math.abs(dy) * .3; } const k = Math.min((W / 2 - 60) / Math.max(1, Math.abs(dx)), (H / 2 - 84) / Math.max(1, Math.abs(dy))); x = W / 2 + dx * k; y = H / 2 + dy * k; a = Math.atan2(dy, dx) - Math.PI / 2; }
    if (!side) y = Math.max(y, H * .17 + 104);   // 上の 1 行に隠れない所まで下げる
    markBox.hidden = false; markBox.className = side ? 'side' : ''; markBox.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${a.toFixed(3)}rad)`;
  }
  // これから飛ぶ線（世界の点の並び）を、点線と着く所の輪で描く
  function draw(line) {
    if (!line) { trace?.setAttribute('hidden', ''); return; } const s = I(), W = root.__VW(), H = root.__VH(); s.Se.updateMatrixWorld(); trace.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let d = '', end = null; const v = G().P.pos.clone(); for (const q of line) { v.set(...q).project(s.Se); if (v.z > 1) { if (d) break; continue; } end = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; d += (d ? 'L' : 'M') + end[0].toFixed(1) + ' ' + end[1].toFixed(1); }
    if (!d) { draw(null); return; } trace.removeAttribute('hidden'); for (const p of trace.querySelectorAll('path')) p.setAttribute('d', d); const e = trace.querySelector('ellipse'); for (const [k, x] of [['cx', end[0]], ['cy', end[1]], ['rx', 22], ['ry', 9]]) e.setAttribute(k, x.toFixed(1)); }
  const arc = (a, b, h, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 4 * h * k * (1 - k), a[2] + (b[2] - a[2]) * k]; });
  const here = (up = .1) => { const p = G().P.pos; return [p.x, p.y + up, p.z]; };
  // 時間を止めて、押してもらう。name：STOP の名前・line：飛ぶ線
  function stopFor(name, line, o = {}) { point(null); const t = kit.input(), w = STOP[name]; ringT = clock; kit.hold({ name, key: 'jump', text: typeof w === 'function' ? w(t) : w, draw: () => draw(line), ...o }); }
  const again = () => clock - ringT > (step === 'line' ? .3 : .7);   // 押した後、すぐにもう一度は止めない
  // 今押せば出る技（flow-vault.js に聞く。屋上の、同じ高さへ跳び移る溝と、柵・台だけ）
  function trick() {
    const V = root.skyFlowVault, c = G().P; if (!V || !c.onGround || c.state !== 'normal') return null; const v = V.look(); if (!v.why && c.pos.y > 7.5 && (v.kind === 'over' || step !== 'skill')) return { id: 'vault', q: v, line: arc(here(), [v.x, v.y + .1, v.z], 1.35) };
    if (Math.hypot(c.vel.x, c.vel.z) < 4.5) return null;   // 止まりかけの人の計画は、押した時に出る技と違うことがある
    const q = V.lookGap(true); return q.why || Math.abs(q.y - 8) > .5 || q.wide ? null : { id: 'gap', q, line: arc(here(), [q.x, q.y + .1, q.z], .95) }; }
  // 帰りの蹴り：たまっていたら、追手を 1 体だけ前へ（1 回だけ）
  function kickNow() { const p = G().P.pos; if (own || !(root.skyStrike?.charges > 0) || Math.abs(p.y - 8) > .3) return false; own = true; kit.slow(0); point(null); draw(null); cls('fl-now', false); kit.kick(false); return true; }
  // 矢印：まだの物を、ロープまでの道のりがいちばん短くなる順に
  function aimSkill() {
    const p = G().P.pos, L = (x, z, a, b) => Math.hypot(x - a, z - b), ways = []; const both = g => [g, [g[3], g[1], g[4], g[0], g[2]]];
    const gaps = learned.gap ? [null] : GAPS.flatMap(both), rails = learned.vault ? [null] : both(RAIL);
    for (const g of gaps) for (const v of rails) for (const order of g && v ? [[g, v], [v, g]] : [[g || v]]) { let x = p.x, z = p.z, l = 0; for (const o of order) { l += L(x, z, o[0], o[2]) + 3; x = o[3]; z = o[4]; } ways.push([l + L(x, z, CFG.rope[0], CFG.rope[2]), order[0]]); }
    const w = ways.sort((a, b) => a[0] - b[0])[0][1]; return { id: w[1] > 8.5 ? 'vault' : 'gap', at: [(w[0] + w[3]) / 2, w[1] + .5, (w[2] + w[4]) / 2] }; }
  // フックは、この 1 周の間だけ、戻るときの支点に絞る＝降りてきたロープの柱（西へ飛ぶと、道が分からなくなる）
  function anchors(mode) {   // 'back'＝ロープの柱だけ・'none'＝掛けない・false＝元に戻す
    const list = I()?.us; if (!list) return; if (!mode) { if (held) list.splice(0, list.length, ...held); held = null; root.skyHookRange = undefined; return; }
    root.skyHookRange = mode === 'back' ? CFG.reach : undefined; held ||= [...list]; list.splice(0, list.length, ...(mode === 'back' ? [[...CFG.back]] : [])); }
  // 赤い缶は、通しの入口（橋の南の縁）へ投げる。いつもの着く所（1.9 m 北）だと、輪の出る所まで歩いて探すことになった。本番でも同じ所へ（さっきの道で逃げられる）
  function land() { const b = root.skyBlastBarrels?.barrels[1]; if (b) b.land = [...CFG.land]; }
  const cls = (name, yes) => html.classList.toggle(name, yes);
  function to(next) { step = next; since = clock; draw(null); leg = 0; ringT = next === 'chain' ? 0 : -9; kit.slow(0); off = false; near = true; idle = 0; N.log.push({ stage: 'lap-' + next, at: +clock.toFixed(1) }); cls('fl-now', false); cls('fl-hook', next === 'hook'); cls('fl-can', false); anchors(next === 'hook' ? 'back' : 'none'); if (next === 'line') { part = 'bridge'; told = false; fresh(); } }
  // 1 周の間は、ランの時計を進める（止めると、時計で待つ処理が終わらない：自動で跳んだ直後 0.3 秒の押しを捨てる flow-feel.js が、通しの押しを全部捨てていた）。
  // 通しの前・やり直すたび・27 秒たったら始め（0.6 秒。0 だと、前に自動で跳んだ時刻と重なって、押しが「自動の押し」と読まれる）へ戻す＝大飛び（60 秒に 1 回）・登る道（90 秒に 1 回）の待ちも戻る。鐘（30 秒）より前で戻す。
  // 時計が戻ると、蹴りのため（strike.js）はランの始めの数に戻るので、今の数を入れ直す。
  function fresh() { const l = L(), S = root.skyStrike; if (S && I().z.t > 1.05) keep = [S.charges, S.tricks, 3]; I().z.t = .6; if (!l) return; l.last = -1e9; l.count = 0; l.crane = null; l.climb.go = l.climb.top = -1e9; }
  function put(where) { pending = where; fade = CFG.fade; }
  const turn = (yaw, k) => { const c = G().P, view = root.skyFollowCamera?.view, by = v => Math.atan2(Math.sin(yaw - v), Math.cos(yaw - v)) * Math.min(1, k); c.yaw += by(c.yaw); if (view && Number.isFinite(view.yaw)) view.yaw += by(view.yaw); };

  // 通しの棒から棒へ飛ぶ間・塔の上と、終盤（大車輪 → 棟 → 滑り板 → 荷揚げの棒 → 中央屋上）。終盤は足場が幅 1〜2 m で、少し横へ倒すだけで落ちた。スティックがずれても、行く線の上に保つ（進む速さはそのまま・横だけ）
  const RIDGE = Object.freeze({ x: -43.5, z: [3.2, 8.4], board: 3.7, crane: 3.5 });
  function rail(dt, bar, ground) {
    const c = G().P, p = c.pos, v = c.vel, m = M()?.active, pull = (to, at, k, most) => Math.max(-most, Math.min(most, (to - at) * k)); if (m || bar || root.skyBite?.locked) { flyV = null; return; }
    if (part === 'mouth' && ground && p.x > 38.4 && p.y > 13.5) { turn(Math.PI / 2, dt * 5); v.x = -5; v.z = pull(-8.1, p.z, 6, 4); }   // 塔の上：滑り台の口へ
    else if (part === 'ridge' && p.x < -38.5 && p.y > 13 && p.z > -5.5) {   // 大車輪を離した宙・棟の上
      if (ground) { turn(-Math.PI / 2, dt * 5); flyV = null; v.set(M()?.next?.() === 'tumble' ? 0 : 3, v.y, pull(Math.min(RIDGE.z[1] - .6, Math.max(RIDGE.z[0] + .4, p.z)), p.z, 6, 3)); }
      else { turn(Math.PI, dt * 5); flyV ||= [0, v.z]; v.x = pull(RIDGE.x, p.x, 6, 4); v.z = p.z > RIDGE.z[1] - 1.6 ? Math.min(flyV[1], pull(RIDGE.z[1] - .8, p.z, 6, 6)) : flyV[1]; }
    } else if (part === 'ridge' && p.x >= -38.5 && p.x < -20.5 && p.y > 8.5 && Math.abs(p.z - RIDGE.board) < 2.5) { v.z = pull(p.x > -29 ? RIDGE.crane : RIDGE.board, p.z, 7, 3); if (ground) flyV = null; else { flyV ||= [v.x, 0]; v.x = flyV[0]; } turn(-Math.PI / 2, dt * 6); }   // 滑り板と、棒までの宙
    else if (part === 'crane' && !ground && p.x < -8 || part === 'bridge' && told && !ground && p.x > 26 && p.y > 4) { flyV ||= [v.x, v.z]; v.x = flyV[0]; v.z = flyV[1]; }   // 棒を離してから、次の棒・屋上に着くまで（後ろへ倒している人は、届かずに落ちた）
    else flyV = null; }

  const api = root.skyFirstLap = { CFG, TEXT, STOP, ORDER, PARTS, get step() { return step; }, get part() { return part; }, get retries() { return retries; }, get done() { return won > 0; }, get cap() { return 28; }, get skipping() { return skip; }, get riding() { return step === 'line' && told; }, get learned() { return { ...learned }; }, get leg() { return leg; }, trick,
    start(k) { kit = k; ui(); land(); learned = {}; own = false; cheer = null; cheerT = 0; ringT = -9; near = true; keep = null; count = { gap: G().stats.gapTricks || 0, leap: G().stats.leaps || 0 }; if (root.skyStrike) { root.skyStrike.partial = true; root.skyStrike.charges = 0; root.skyStrike.tricks = 0; } clock = 0; tries = {}; retries = 0; won = 0; skip = false; pending = null; fade = 0; zips = G().stats.zips || 0; jumps = G().stats.jumps || 0; hooks = G().stats.hooks || 0; blasts = G().stats.blastLaunches || 0; root.skyBlastBarrels?.reset?.();
      const t = kit.input(); button.innerHTML = t.touch ? '本番へ ▶' : '<kbd>Enter</kbd><span>本番へ ▶</span>'; button.hidden = false; I().z.t = .6; to('skill'); near = true; if (G().P.pos.x > -1.5 || G().P.pos.y > 8.6) put(CFG.skill); },   // 東側にいる人は、溝の手前から（東からだと十字の溝と柱で道が切れて、覚える順が人によって変わる）。帰り（chain）に通るのと同じ溝・同じ向き
    // 蹴りの場面（first-night.js の kick）から戻った。teach の後はロープへ・帰りは続きから
    back(ok) { N.log.push({ stage: 'lap-kick', ok, at: +clock.toFixed(1) }); if (step === 'kick' && !ok && !skip && (tries.kick = (tries.kick || 0) + 1) < 3) { step = 'skill'; put(CFG.fight); }   // 角に入ったなど、蹴れない所にいた：広い所からもう一度
      else if (step === 'kick') to('rope'); else { own = true; leg = 3; } since = clock; count = { gap: G().stats.gapTricks || 0, leap: G().stats.leaps || 0 }; },
    stop() { if (step === 'off') return; step = 'off'; anchors(false); for (const n of ['fl-now', 'fl-hook', 'fl-can']) cls(n, false); if (markBox) { markBox.hidden = button.hidden = true; draw(null); dark = 0; root.skyVeil(veil, 0); } kit?.slow(0); },
    // コマの始め：ロープ・フックの途中のジャンプは受けない（連打の人は途中で手を離して、同じ所へ落ち続けた）
    before(fired) { const c = G().P; if (!fired && ['skill', 'rope', 'line'].includes(step) && near && !slow && c.pos.y > 7.6 && c.jumpBuf > 0) c.jumpBuf = 0;   // 覚える溝・柵・ロープ・通しの入口の手前では、止まるまでジャンプを受けない（連打の人は、いつも宙にいて止める所に着かなかった）
      if (step === 'can' && c.jumpBuf > 0 && root.skyBlastBarrels.flightAge() >= 0) c.jumpBuf = 0;   // 投げられている間の押しが、着いた瞬間に通しを始めてしまう（入口の輪で止められない）
      if ((c.state === 'zip' || c.state === 'hook') && c.jumpBuf > 0) c.jumpBuf = 0; },
    // 赤い缶に投げられてから橋に着くまで（線は blast-barrels.js が守る）、視点を行く手へ回す
    carry(dt) { const up = (root.skyBlastBarrels?.flightAge?.() ?? -1) >= 0; if (up) turn(-Math.PI / 2, dt * 4); return up; },
    // 1 コマごと。真を返したら終わり（本番へ）
    tick(dt) {
      const g = G(), s = I(), c = g.P, p = c.pos, st = g.stats, touch = kit.input(), hop = (st.jumps || 0) > jumps && !M()?.active && !root.skySwing?.active, ground = (c.onGround || hop) && ['normal', 'slide'].includes(c.state), words = id => kit.say(TEXT[id](touch), id === 'all' ? 'done' : ''); clock += dt; jumps = st.jumps || 0; if (I().z.t > 27) fresh(); draw(null);   // 連打の人は、着いたコマのうちに次を跳ぶ（コマの終わりには、いつも宙にいる）。跳べた＝床に着いた、と数える
      if (skip) { N.log.push({ stage: 'lap-skip', from: step, at: +clock.toFixed(1) }); return true; }
      if (keep) { const S = root.skyStrike; if (S.charges !== keep[0] || S.tricks !== keep[1]) { S.charges = keep[0]; S.tricks = keep[1]; } if (--keep[2] <= 0) keep = null; }
      if (pending) {   // 暗くして、置き直す
        fade -= dt; dark = Math.min(1, 1 - fade / CFG.fade); root.skyVeil(veil, dark); if (fade > 0) return false; const [x, y, z, yaw] = CFG.from[pending] || pending; g.placeAt({ x, y: y + .02, z, yaw }); c.vel.set(0, 0, 0); if (root.skyFollowCamera?.view) root.skyFollowCamera.view.yaw = yaw; pending = null; fresh(); since = clock; idle = 0; wait = 0; return false; }
      if (step === 'out') return true;
      if (dark) { dark = Math.max(0, dark - dt / CFG.fade); root.skyVeil(veil, dark); }
      // 縁で止まった人：高さ 3 m より上の縁（鐘楼の上など）は走るだけでは降りず、倒し方が足りないときも跳ばない。どちらもジャンプで進める
      { const i = s.inputState, push = Math.hypot(i.x || 0, i.y || 0) > .18 || g.keys.KeyW || g.keys.ArrowUp; if (!push || !ground) { still = null; slow = 0; } else if (!still) still = [p.x, p.z, clock]; else if (clock - still[2] > .7) { slow = flat(p, still[0], still[1]) < 2 ? 1 : 0; still = [p.x, p.z, clock]; } }   // 縁に沿って横へずれ続ける人もいるので、0.7 秒で 2 m 進んだかで見る
      const stuck = slow > 0 && clock - since > 1.6, lead = id => words(stuck ? 'edge' : id);
      const home = p.y > 7 && p.y < 12.5 && Math.abs(p.x) < 14.2 && Math.abs(p.z) < 14.2;
      const did = { gap: (st.gapTricks || 0) > count.gap, vault: (st.leaps || 0) > count.leap }; if (did.gap) count.gap = st.gapTricks; if (did.vault) count.leap = st.leaps; for (const k of ['gap', 'leap']) count[k] = Math.min(count[k], (k === 'gap' ? st.gapTricks : st.leaps) || 0);
      if (cheerT > 0) cheerT -= dt;
      if (step === 'skill') {   // 溝と柵：来た順に、1 つずつ止めて教える
        for (const k of ['gap', 'vault']) if (did[k] && !learned[k]) { learned[k] = true; N.log.push({ stage: 'lap-learn', skill: k, at: +clock.toFixed(1) }); cheer = learned.gap && learned.vault ? 'full' : 'half'; cheerT = 1.5; since = clock; const S = root.skyStrike; if (S && cheer === 'full' && !S.charges) { S.charges = 1; S.tricks = 0; } }
        if (learned.gap && learned.vault) { words('full'); point(null); if (ground && !root.skyFlowVault?.up && cheerT < 1) { step = 'kick'; N.log.push({ stage: 'lap-kick-start', at: +clock.toFixed(1) }); draw(null); kit.kick(true); } return false; }
        const t = again() && ground && home ? trick() : null; if (t && !learned[t.id]) { stopFor(t.id, t.line, { launch: () => root.skyFlowVault.launch(t.q) }); return false; }   // 見せた線のとおりに飛ばす（押したのに出ない、を作らない）
        const a = aimSkill(); cheerT > 0 ? words(cheer) : lead(a.id); near = flat(p, a.at[0], a.at[2]) < 6; point(a.at); cls('fl-now', stuck && touch.touch);
        if (ground && (p.y < 4 || clock - since > CFG.stuck)) { tries.skill = (tries.skill || 0) + 1; if (tries.skill > 3) { to('rope'); return false; } put(learned.gap ? CFG.rail : CFG.skill); }
        return false; }
      if (step === 'rope') {
        if (c.state === 'zip' && p.x < CFG.off) { c.state = 'normal'; c.setCD = .5; c.onGround = false; c.vel.set(-1.5, 1, 0); off = true; }   // 終点は木箱の間で、カメラが箱に入って人が見えなくなる。手前の広い所で手を離す
        if (off && !ground) { c.vel.x = -1.5; c.vel.z = 0; }   // 前へ倒したままの人も、同じ所へ降りる（西へ流れて木箱の間に入っていた）
        if (c.state === 'zip' || (st.zips || 0) > zips && !ground) { kit.clear(); words('ride'); point(null); cls('fl-now', false); return false; }
        if ((st.zips || 0) > zips && ground) { to('hook'); return false; }
        if (ground && p.y < 6) { put([-12.3, 8, 5.4, Math.PI]); return false; }   // 屋上から落ちた人は、ロープの手前から
        if (clock - since < .7 && flat(p, CFG.rope[0], CFG.rope[2]) > 5) turn(Math.atan2(-(CFG.rope[0] - p.x), -(CFG.rope[2] - p.z)), dt * 5);
        const d = flat(p, CFG.rope[0], CFG.rope[2]); near = d < 9; if (d < 2 && p.y > 7 && ground && again()) { c.zipChoice = s.$a.find(n => Math.hypot(n.a[0] - CFG.rope[0], n.a[2] - CFG.rope[2]) < .5) || null; /* 止めた後にどちらへ倒していても、押せばつかむ（escape-routes.js の zipLeaving） */ stopFor('rope', [here(1.4), CFG.ropeTop, [-17, 8.9, 12], [-22, 7.4, 12]]); return false; }
        lead('rope'); cls('fl-now', stuck && touch.touch); point(CFG.ropeTop); if (ground && clock - since > CFG.stuck) put([-12.3, 8, 5.4, Math.PI]); return false; }
      if (step === 'hook') {
        if (home && ground && clock - since > .4) { to('chain'); return false; }
        const a = CFG.back, seen = (st.hooks || 0) > hooks || $('hookMark')?.classList.contains('on') || c.state === 'hook'; words('hookFar'); if ($('hookMark')?.classList.contains('on') && c.state !== 'hook' && ground && clock - since > .6 && again()) { stopFor('hook', [here(1.2), a], { key: 'mark', at: 'low' }); return false; } const want = Math.atan2(-(a[0] - p.x), -(a[2] - p.z)); if (clock - since < .55) c.vel.x = c.vel.z = 0;   // 視点が回り切るまで、着いた所で待つ
        if (clock - since < 1) { turn(want, dt * 5); for (const o of [c, root.skyFollowCamera?.view]) if (o && Number.isFinite(o.pitch)) o.pitch += (.27 - o.pitch) * Math.min(1, dt * 5); }
        point(seen ? null : a);
        if (ground && p.y < 7 && clock - since > 16) put([-27, 0, 9.4, Math.atan2(-(a[0] + 27), -(a[2] - 9.4))]); return false; }
      if (step === 'chain') {   // 帰り：行きに覚えた溝・柵・蹴りを、止めずに自分で。押せる所では、飛ぶ線とボタンが光るだけ
        if (did.gap || did.vault) { if (did.gap && leg === 0) leg = 1; if (did.vault && leg < 2) leg = 2; }
        if (leg === 0 && p.z < .8 && ground) leg = 1; if (leg === 1 && p.z < -3.2 && ground) leg = 2;
        if (leg === 2 && ground && !root.skyFlowVault?.up) { if (kickNow()) return false; leg = 3; }
        if (leg >= 3 && ground || p.x > -1 && ground || p.y < 4) { to('can'); return false; }
        if (clock - since < .7) turn(Math.atan2(-(-10.4 - p.x), -(2.5 - p.z)), dt * 5);   // フックで着いた時は東を向いている。溝の方へ回す
        const t = ground ? trick() : null; if (t) draw(t.line); ringT = t ? ringT + dt : 0; kit.slow(t && leg < 2 && ringT < 1 ? CFG.ease : 0); cls('fl-now', !!(t || stuck) && touch.touch);
        lead('chain'); point(leg === 0 ? [-10.4, 8.6, 2.5] : [-12, 9.4, -2.6]); if (ground && clock - since > CFG.stuck) to('can');
        return false; }
      if (step === 'can') {
        if ((st.blastLaunches || 0) > blasts && ground && p.x > 15) { to('line'); return false; }
        if (ground && !root.skyBlastBarrels.sequence && (p.y < 6 || !root.skyBlastBarrels.barrels[1].active)) { wait += dt; if (wait > 1.2) { root.skyBlastBarrels.reset(); blasts = st.blastLaunches || 0; put([4, 8, -8.6, -Math.PI / 2]); } }   // 溝・通りへ落ちた・缶だけ先に壊れた
        if (api.carry(dt)) { point(null); kit.say('', ''); return false; }
        const d = flat(p, CFG.can[0], CFG.can[2]), mark = d < 7 && Math.abs(p.y - 8) < .4 && !!root.skyBlastBarrels.assistTarget() && !s.raycast(p.x, p.y + .3, p.z, (CFG.can[0] - p.x) / d, 0, (CFG.can[2] - p.z) / d, Math.max(.1, d - 1.1));   // 石段の上や柱の陰からは、缶まで走り込めない
        cls('fl-can', mark); cls('fl-now', stuck && !mark && touch.touch); if (root.skyBlastBarrels.sequence) { point(null); return false; } const m = mark && $('blastMark')?.getBoundingClientRect(), k = m?.width > 0 ? (m.x + m.width / 2) / innerWidth : -1;   // 印が画面の端にある間は、まだ止めない
        if (mark && c.state === 'normal' && (k > .14 && k < .86 || k >= 0 && d < 2.8) && again()) { const b = CFG.can, l = CFG.land; stopFor('can', [...arc(here(1), [b[0], b[1] + 1.2, b[2]], .8, 8), ...arc([b[0], b[1] + 1.2, b[2]], [l[0], l[1] + .1, l[2]], 3, 14)], { key: 'mark' }); return false; }
        const t = ground && !mark ? trick() : null; if (t) { draw(t.line); cls('fl-now', touch.touch); } lead('can'); point(mark || (st.blastLaunches || 0) > blasts ? null : [CFG.can[0], CFG.can[1] + 2.9, CFG.can[2]]); if (ground && !root.skyBlastBarrels.sequence && clock - since > CFG.stuck) put([11.5, 8, 2.4, 0]);
        return false; }
      // 通し：輪が出たらジャンプだけ
      const l = L(), m = M(), bar = root.skySwing?.active, busy = !!(m?.active || m?.queued || bar || l?.dive || l?.ride || l?.flight || root.skyTowerTunnel?.active?.() || root.skyFlingActive), at = l?.flight ? 'deck' : m?.active?.id === 'kick' || l?.dive || l?.ride || p.x > 40 && p.y > 13.5 && ground ? 'mouth' : bar?.bar.id === 'line-crane' ? 'crane' : bar?.bar.id === 'oldtown-high-bar-1' || m?.active?.id === 'tumble' ? 'ridge' : null;
      if (at && PARTS.indexOf(at) > PARTS.indexOf(part)) { part = at; since = clock; }
      near = part === 'bridge' && !busy && !told && p.x < 26;
      if (won) { won += dt; kit.slow(0); words('all'); point(null); return won > 1.4; }
      if (part === 'crane' && ground && p.y > 7) { won = .001; const S = root.skyStrike; if (S) { S.charges = 1; S.tricks = 0; S.sound?.('gain'); S.view?.gained?.(1); } if (!home) put([-9, 8, 5.3, -Math.PI / 2]); return false; }   // 荷揚げの棒を早く離して手前の屋根に降りた人も、屋上から本番へ
      rail(dt, bar, c.onGround);
      // 棟の上と、荷揚げの棒でも、押すまで時間を止めて待つ（先に押しておいた人は、止まらずに続く）
      const nx = m?.next?.(), idleRing = !!l?.ready && !m?.queued; hangT = part === 'crane' && bar && !bar.want ? hangT + dt : 0;
      if (idleRing && again() && (part === 'ridge' && nx === 'tumble' && c.onGround || hangT > .45 && nx === 'crane')) { kit.slow(0); stopFor(nx === 'crane' ? 'crane' : 'ridge', null); return false; }
      const hold = part === 'bridge' && !!l?.ready && !busy && ground; if (hold && again()) { kit.slow(0); stopFor('line', null); return false; }   // 入口の輪では止めて待つ（押せば必ず始まる）。ここから先は、すぐ押せる人は止まらずに続く
      wait = l?.ready ? wait + dt : 0; if (wait > CFG.late + CFG.linger && idleRing && again()) { kit.slow(0); wait = 0; stopFor('line', null); return false; }   // ゆっくりにしても押さない人には、止めて待つ（押し遅れで落ちない）
      kit.slow(wait > CFG.late ? CFG.slow : 0); cls('fl-now', false); if (busy) { told = true; since = clock; }
      point(part === 'bridge' && !busy && !l?.ready ? CFG.drop : null); words(told ? 'lineNow' : retries ? 'again' : 'line');
      idle = busy ? 0 : ground || p.y < 2 ? idle + dt : idle; const low = p.y < (part === 'bridge' ? 11 : part === 'mouth' ? 13 : part === 'deck' ? 11 : 13) && ground && !busy;
      if (idle > (low ? .9 : CFG.lost) || p.y < -8 || part === 'bridge' && p.x > 27.5 && ground && p.y > 11) {   // 外れた：いちばん近い始まりから
        const from = part === 'crane' ? 'ridge' : part; retries++; tries[from] = (tries[from] || 0) + 1; N.log.push({ stage: 'lap-miss', part: from, at: +clock.toFixed(1), pos: [p.x, p.y, p.z].map(v => +v.toFixed(1)) }); if (tries[from] > CFG.tries || retries > CFG.all) { put([-11, 8, -10.6, -2.3]); step = 'out'; return false; } put(from); }
      return false;
    } };
  };
  if (N.on) install();
})(window);
