// 最初の 1 周（2026-12-28 試作、?firstNight=1 のときだけ、docs/FIRST_NIGHT_2026-12-28.md の 9 章）。first-night.js が、かわしを 2 回覚えた後に呼ぶ。
// 本人「入門コースで体験できる一連の操作をメインマップでスムーズに体験できるなら」「基本操作覚えたあと、ユーザが一連のパルクールを楽しめる状態にさせたい」。
//   ロープで通りへ（rope）→ フックで屋上へ戻る（hook）→ 赤い缶で東の橋へ（can）→ 輪が出たらジャンプだけの通し（line：鉄棒 → 壁 → 塔 → 滑り台 → 大飛び → 大車輪 → 棟 → 中央屋上）→ その場から本番。
// 決まり：
//   ・足した物は無い。今の町の仕掛けと、つながる道・登る道（town-line.js・line-moves.js）をそのまま使う。前の仕掛けの着く所が、次の仕掛けの始まり。
//   ・追手は出さない（通しの後ろの群れは絵だけ。噛まれない）。印は、次に使う物に 1 つだけ。1 回できたら次へ。
//   ・外れたら、その場の近くからやり直す。「本番へ」はいつでも押せる。
(root => {
  const N = root.skyFirstNight; if (!N?.on) return;
  const CFG = Object.freeze({
    rope: [-12, 8, 12], ropeTop: [-12, 10.1, 12], back: [-12, 10.3, 12], reach: 30, off: -26, can: [11.5, 8, -6.5], drop: [23.4, 12, -2.5], land: [18.7, 12, -2.8],
    near: 2.6, late: .4, slow: .4, lost: 7, stuck: 16, tries: 2, all: 4, fade: .28,   // 押す合図を出す距離・輪が出て押さない人の時間をゆっくりにするまで（秒）と倍率・進まないときにやり直すまで・仕掛けを見つけられない人を、すぐ前へ置くまで・同じ所のやり直しの数・全部で
    from: { bridge: [18.4, 12, -2.7, -Math.PI / 2], mouth: [43.4, 14.4, -8, Math.PI / 2], deck: [-31, 11.9, -9.6, Math.PI / 2], ridge: [-43.4, 15, 3.7, -Math.PI / 2] } });
  const ORDER = ['rope', 'hook', 'can', 'line'], PARTS = ['bridge', 'mouth', 'deck', 'ridge', 'crane'];
  const TEXT = {
    rope: t => '町を 1 周してみよう。まず、ロープまで走る', ropeNow: t => t.touch ? 'ロープの下で、ジャンプ' : 'ロープの下で、Space', ride: () => 'つかまっていれば、通りまで滑る',
    hookFar: () => '降りられた。屋上の方へ走る',
    hook: t => t.touch ? '「タップ」の印を押すと、屋上へ飛び移る' : 'Q を押すと、屋上へ飛び移る',
    edge: t => t.touch ? '縁で止まったら、ジャンプ' : '縁で止まったら、Space',   // 3 m より高い縁は、走るだけでは降りない（gap-auto.js）
    can: () => '次は、赤い缶まで走る', canNow: t => t.touch ? '赤い缶をタップ。高く飛ばされる' : 'Q で、赤い缶に乗る。高く飛ばされる',
    line: () => '足元に輪が出たら、ジャンプ！', lineNow: t => t.touch ? '輪が出るたびに、ジャンプ！' : '輪が出るたびに、Space！', again: () => 'もう一度。輪が出たら、ジャンプ！', now: t => t.touch ? '今、ジャンプ！' : '今、Space！',
    all: () => '一周、つながった！' };
  let kit = null, step = 'off', clock = 0, since = 0, part = 'bridge', idle = 0, tries = {}, retries = 0, wait = 0, fade = 0, pending = null, held = null, turnTo = null, won = 0, told = false, skip = false, throwV = null, zips = 0, blasts = 0, hooks = 0, jumps = 0, slow = 0, still = null, dark = 0, off = false;
  const $ = id => document.getElementById(id), G = () => root.__game, I = () => root.__skyInternals, L = () => root.skyTownLine, M = () => root.skyLineMoves;
  const flat = (a, x, z) => Math.hypot(a.x - x, a.z - z), html = document.documentElement;
  const css = document.createElement('style');
  css.textContent = `
.sky-first-night:not(.fl-hook) #hookMark,.sky-first-night:not(.fl-can) #blastMark,.sky-first-night :is(#blastHint,#shakeMoment,.catchbox){display:none!important}
.fl-hook #firstNightSay{top:auto;bottom:9%}
.fl-now #tJump{outline:4px solid #ffd98a!important;outline-offset:4px;animation:firstNightKey .7s infinite alternate}
#firstLapMark{position:absolute;left:0;top:0;z-index:22;width:0;height:0;pointer-events:none}
#firstLapMark[hidden],#firstLapSkip[hidden]{display:none!important}
#firstLapMark svg{position:absolute;left:-22px;top:-52px;width:44px;height:52px;filter:drop-shadow(0 2px 5px #000a);animation:firstLapBob .8s infinite alternate ease-in-out}
#firstLapMark.side svg{top:-26px;left:-22px;animation:none}
@keyframes firstLapBob{to{transform:translateY(-7px)}}
#firstLapSkip{position:absolute;z-index:26;right:max(14px,env(safe-area-inset-right));top:max(17%,64px);min-width:104px;min-height:44px;padding:8px 16px;border:2px solid #ffffffb0;border-radius:10px;background:#07131cd9;color:#fff;font:700 16px/1.2 system-ui,sans-serif;pointer-events:auto;cursor:pointer}
#firstLapSkip kbd{margin-right:8px;padding:2px 7px;border:1px solid #fff;border-bottom-width:3px;border-radius:5px;font:700 13px/1.2 system-ui,sans-serif}
#firstLapFade{position:absolute;inset:0;z-index:21;background:#0a1219;pointer-events:none}
@media(prefers-reduced-motion:reduce){#firstLapMark svg,.fl-now #tJump{animation:none!important}}`;
  document.head.append(css);
  let markBox = null, button = null, veil = null;
  function ui() {
    if (markBox) return; const app = $('app') || document.body;
    markBox = Object.assign(document.createElement('div'), { id: 'firstLapMark', hidden: true }); markBox.setAttribute('aria-hidden', 'true');
    markBox.innerHTML = '<svg viewBox="0 0 44 52"><path d="M22 50 4 26h10V4h16v22h10z" fill="#ffc35a" stroke="#2a1604" stroke-width="3" stroke-linejoin="round"/></svg>';
    button = Object.assign(document.createElement('button'), { id: 'firstLapSkip', type: 'button', hidden: true }); button.addEventListener('click', () => { skip = true; });
    veil = Object.assign(document.createElement('div'), { id: 'firstLapFade' }); app.append(veil, markBox, button); root.skyVeil(veil, 0);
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
  // フックは、この 1 周の間だけ、戻るときの支点に絞る＝降りてきたロープの柱（西へ飛ぶと、道が分からなくなる）
  function anchors(mode) {   // 'back'＝ロープの柱だけ・'none'＝掛けない・false＝元に戻す
    const list = I()?.us; if (!list) return; if (!mode) { if (held) list.splice(0, list.length, ...held); held = null; root.skyHookRange = undefined; return; }
    root.skyHookRange = mode === 'back' ? CFG.reach : undefined; held ||= [...list]; list.splice(0, list.length, ...(mode === 'back' ? [[...CFG.back]] : [])); }
  // 赤い缶は、通しの入口（橋の南の縁）へ投げる。いつもの着く所（1.9 m 北）だと、輪の出る所まで歩いて探すことになった。本番でも同じ所へ（さっきの道で逃げられる）
  function land() { const b = root.skyBlastBarrels?.barrels[1]; if (b) b.land = [...CFG.land]; }
  const cls = (name, yes) => html.classList.toggle(name, yes);
  function to(next) { step = next; since = clock; since = clock; throwV = null; off = false; idle = 0; N.log.push({ stage: 'lap-' + next, at: +clock.toFixed(1) }); cls('fl-now', false); cls('fl-hook', next === 'hook'); cls('fl-can', false); anchors(next === 'hook' ? 'back' : 'none'); if (next === 'line') { part = 'bridge'; told = false; } fresh(); }
  // 1 周の間は、ランの時計を進める（止めると、時計で待つ処理が終わらない：自動で跳んだ直後 0.3 秒の押しを捨てる flow-feel.js が、通しの押しを全部捨てていた）。
  // 場面が変わる・やり直すたびに始めへ戻す＝大飛び（60 秒に 1 回）・登る道（90 秒に 1 回）の待ちも戻る。鐘（30 秒）より前で留める。
  function fresh() { const l = L(); I().z.t = .05; if (!l) return; l.last = -1e9; l.count = 0; l.crane = null; l.climb.go = l.climb.top = -1e9; }
  function put(where) { pending = where; fade = CFG.fade; }
  const turn = (yaw, k) => { const c = G().P, view = root.skyFollowCamera?.view, by = v => Math.atan2(Math.sin(yaw - v), Math.cos(yaw - v)) * Math.min(1, k); c.yaw += by(c.yaw); if (view && Number.isFinite(view.yaw)) view.yaw += by(view.yaw); };

  const api = root.skyFirstLap = { CFG, TEXT, ORDER, PARTS, get step() { return step; }, get part() { return part; }, get retries() { return retries; }, get done() { return won > 0; }, get cap() { return step === 'line' ? 28 : 8; },
    start(k) { kit = k; ui(); land(); clock = 0; tries = {}; retries = 0; won = 0; skip = false; pending = null; fade = 0; zips = G().stats.zips || 0; jumps = G().stats.jumps || 0; hooks = G().stats.hooks || 0; blasts = 0; root.skyBlastBarrels?.reset?.();
      const t = kit.input(); button.innerHTML = t.touch ? '本番へ ▶' : '<kbd>Enter</kbd>本番へ'; button.hidden = false; to('rope'); },
    stop() { if (step === 'off') return; step = 'off'; anchors(false); for (const n of ['fl-now', 'fl-hook', 'fl-can']) cls(n, false); if (markBox) { markBox.hidden = button.hidden = true; dark = 0; root.skyVeil(veil, 0); } kit?.slow(0); },
    // コマの始め：ロープ・フックの途中のジャンプは受けない（連打の人は途中で手を離して、同じ所へ落ち続けた）
    before() { const c = G().P; if ((c.state === 'zip' || c.state === 'hook') && c.jumpBuf > 0) c.jumpBuf = 0; },
    // 赤い缶に投げられてから橋に着くまで、投げられた線を守る（缶へ走ってきた向きのまま前を押していると、北へ外れて 14 m 下の溝へ落ちた。本番の 1 回めも同じ）
    carry(dt, look) {
      const c = G().P, n = G().stats.blastLaunches || 0, up = !c.onGround && c.state === 'normal' && c.pos.x > 9 && Math.abs(c.pos.z + 5) < 6; if (n < blasts) blasts = n; if (n === blasts || !up) { if (n !== blasts && throwV) { blasts = step === 'can' ? blasts : n; throwV = null; } return false; }
      throwV ||= [c.vel.x, c.vel.z]; c.vel.x = throwV[0]; c.vel.z = throwV[1]; if (look) turn(-Math.PI / 2, dt * 4); return true; },
    // 1 コマごと。真を返したら終わり（本番へ）
    tick(dt) {
      const g = G(), s = I(), c = g.P, p = c.pos, st = g.stats, touch = kit.input(), hop = (st.jumps || 0) > jumps && !M()?.active && !root.skySwing?.active, ground = (c.onGround || hop) && ['normal', 'slide'].includes(c.state), words = id => kit.say(TEXT[id](touch), id === 'all' ? 'done' : ''); clock += dt; jumps = st.jumps || 0;   // 連打の人は、着いたコマのうちに次を跳ぶ（コマの終わりには、いつも宙にいる）。跳べた＝床に着いた、と数える
      if (skip) { N.log.push({ stage: 'lap-skip', from: step, at: +clock.toFixed(1) }); return true; }
      if (pending) {   // 暗くして、置き直す
        fade -= dt; dark = Math.min(1, 1 - fade / CFG.fade); root.skyVeil(veil, dark); if (fade > 0) return false; const [x, y, z, yaw] = CFG.from[pending] || pending; g.placeAt({ x, y: y + .02, z, yaw }); c.vel.set(0, 0, 0); if (root.skyFollowCamera?.view) root.skyFollowCamera.view.yaw = yaw; pending = null; fresh(); since = clock; idle = 0; wait = 0; return false; }
      if (step === 'out') return true;
      if (dark) { dark = Math.max(0, dark - dt / CFG.fade); root.skyVeil(veil, dark); }
      // 縁で止まった人：高さ 3 m より上の縁（鐘楼の上など）は走るだけでは降りず、倒し方が足りないときも跳ばない。どちらもジャンプで進める
      { const i = s.inputState, push = Math.hypot(i.x || 0, i.y || 0) > .18 || g.keys.KeyW || g.keys.ArrowUp; if (!push || !ground) { still = null; slow = 0; } else if (!still) still = [p.x, p.z, clock]; else if (clock - still[2] > .7) { slow = flat(p, still[0], still[1]) < 2 ? 1 : 0; still = [p.x, p.z, clock]; } }   // 縁に沿って横へずれ続ける人もいるので、0.7 秒で 2 m 進んだかで見る
      const stuck = slow > 0, lead = id => words(stuck ? 'edge' : id);
      const home = p.y > 7 && p.y < 12.5 && Math.abs(p.x) < 14.2 && Math.abs(p.z) < 14.2;
      if (step === 'rope') {
        if (c.state === 'zip' && p.x < CFG.off) { c.state = 'normal'; c.setCD = .5; c.onGround = false; c.vel.set(-1.5, 1, 0); off = true; }   // 終点は木箱の間で、カメラが箱に入って人が見えなくなる。手前の広い所で手を離す
        if (off && !ground) { c.vel.x = -1.5; c.vel.z = 0; }   // 前へ倒したままの人も、同じ所へ降りる（西へ流れて木箱の間に入っていた）
        if (c.state === 'zip' || (st.zips || 0) > zips && !ground) { kit.clear(); words('ride'); point(null); cls('fl-now', false); return false; }
        if ((st.zips || 0) > zips && ground || ground && p.y < 5) { to('hook'); return false; }   // 落ちて通りに降りた人も、フックで戻れる
        const d = flat(p, CFG.rope[0], CFG.rope[2]), now = d < CFG.near && p.y > 7; now ? words('ropeNow') : lead('rope'); cls('fl-now', (now || stuck) && touch.touch); point(CFG.ropeTop); if (ground && clock - since > CFG.stuck) put([-6, 8, 9.5, Math.atan2(6, -2.5)]); return false; }
      if (step === 'hook') {
        if (home && ground && clock - since > .4) { to('can'); return false; }
        const a = CFG.back, seen = (st.hooks || 0) > hooks || $('hookMark')?.classList.contains('on') || c.state === 'hook'; words(seen ? 'hook' : 'hookFar'); const want = Math.atan2(-(a[0] - p.x), -(a[2] - p.z)); if (clock - since < .55) c.vel.x = c.vel.z = 0;   // 視点が回り切るまで、着いた所で待つ
        if (clock - since < 1) { turn(want, dt * 5); for (const o of [c, root.skyFollowCamera?.view]) if (o && Number.isFinite(o.pitch)) o.pitch += (.27 - o.pitch) * Math.min(1, dt * 5); }
        point(seen ? null : a);
        if (ground && p.y < 7 && clock - since > 16) put([-27, 0, 9.4, Math.atan2(-(a[0] + 27), -(a[2] - 9.4))]); return false; }
      if (step === 'can') {
        if ((st.blastLaunches || 0) > blasts && ground && p.x > 15) { to('line'); return false; }
        if (ground && !root.skyBlastBarrels.sequence && (p.y < 6 || !root.skyBlastBarrels.barrels[1].active)) { wait += dt; if (wait > 1.2) { root.skyBlastBarrels.reset(); blasts = 0; throwV = null; put([4, 8, -8.6, -Math.PI / 2]); } }   // 溝・通りへ落ちた・缶だけ先に壊れた
        if (api.carry(dt, true)) { point(null); kit.say('', ''); return false; }
        const d = flat(p, CFG.can[0], CFG.can[2]), mark = d < 7 && Math.abs(p.y - 8) < .4 && !!root.skyBlastBarrels.assistTarget() && !s.raycast(p.x, p.y + .3, p.z, (CFG.can[0] - p.x) / d, 0, (CFG.can[2] - p.z) / d, Math.max(.1, d - 1.1));   // 石段の上や柱の陰からは、缶まで走り込めない
        cls('fl-can', mark); cls('fl-now', stuck && !mark && touch.touch); if (root.skyBlastBarrels.sequence) { point(null); return false; } mark ? words('canNow') : lead('can'); point(mark || (st.blastLaunches || 0) > blasts ? null : [CFG.can[0], CFG.can[1] + 2.9, CFG.can[2]]); if (ground && !root.skyBlastBarrels.sequence && clock - since > CFG.stuck) put([11.5, 8, 2.4, 0]);
        return false; }
      // 通し：輪が出たらジャンプだけ
      const l = L(), m = M(), bar = root.skySwing?.active, busy = !!(m?.active || m?.queued || bar || l?.dive || l?.ride || l?.flight || root.skyTowerTunnel?.active?.() || root.skyFlingActive), at = l?.flight ? 'deck' : m?.active?.id === 'kick' || l?.dive || l?.ride || p.x > 40 && p.y > 13.5 && ground ? 'mouth' : bar?.bar.id === 'line-crane' ? 'crane' : bar?.bar.id === 'oldtown-high-bar-1' || m?.active?.id === 'tumble' ? 'ridge' : null;
      if (at && PARTS.indexOf(at) > PARTS.indexOf(part)) { part = at; since = clock; }
      if (won) { won += dt; kit.slow(0); words('all'); point(null); return won > 1.4; }
      if (part === 'crane' && ground && p.y > 7) { won = .001; if (!home) put([-9, 8, 5.3, -Math.PI / 2]); return false; }   // 荷揚げの棒を早く離して手前の屋根に降りた人も、屋上から本番へ
      if (part === 'ridge' && c.state === 'slide') turn(-Math.PI / 2, dt * 6);   // 滑り板の先は細い。手がぶれても、次の棒へ向ける
      const hold = retries > 0 && part === 'bridge' && !!l?.ready && !busy;   // 1 回外した人には、入口の輪で止めて待つ（押せば必ず始まる）
      wait = l?.ready ? wait + dt : 0; kit.slow(hold ? 1e-4 : wait > CFG.late && wait < 3 ? CFG.slow : 0); cls('fl-now', hold && touch.touch); if (busy) { told = true; since = clock; }
      point(part === 'bridge' && !busy && !l?.ready ? CFG.drop : null); words(hold ? 'now' : told ? 'lineNow' : retries ? 'again' : 'line');
      idle = busy ? 0 : ground || p.y < 2 ? idle + dt : idle; const low = p.y < (part === 'bridge' ? 11 : part === 'mouth' ? 13 : part === 'deck' ? 11 : 13) && ground && !busy;
      if (idle > (low ? .9 : CFG.lost) || p.y < -8 || part === 'bridge' && p.x > 27.5 && ground && p.y > 11) {   // 外れた：いちばん近い始まりから
        const from = part === 'crane' ? 'ridge' : part; retries++; tries[from] = (tries[from] || 0) + 1; N.log.push({ stage: 'lap-miss', part: from, at: +clock.toFixed(1), pos: [p.x, p.y, p.z].map(v => +v.toFixed(1)) }); if (tries[from] > CFG.tries || retries > CFG.all) { put([-11, 8, -10.6, -2.3]); step = 'out'; return false; } put(from); }
      return false;
    } };
})(window);
