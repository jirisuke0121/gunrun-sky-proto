// 初めての技で、画面を止めて押してもらう（2026-12-31、docs/TRICK_GUIDE_2026-12-30.md の 7 章）。既定、?stopGuide=0 で前（横の札。RULE：時計も追手も止まる）。
// 本人「チュートリアルの時みたいに、初見の場所なら、画面止めてボタン押させて促すでもいい気がする」→ 見解（追われて走りながら、小さな札は読めない）→「そうして」。
//   ・練習の 1 周（first-lap.js）と同じ見せ方：これから飛ぶ線・光るボタン・短い 1 行。追手も 2 分の時計も止まる。
//   ・技ごとに 1 回だけ（場所ごとではない）。止めるのは、押せば必ず決まる瞬間だけ：鉄棒＝緑で、離した先に着く所がある時・肩の踏み台＝縮む輪が重なった時。
//   ・その手前の早い押しは受けない（押すと外れるので、止まるまで待つ）。押したら、その押しで技が出る。
//   ・やりたくない人は、別の方向（90° より多く）へ倒せば、そのまま再開。2 回断ったら、もう止めない。
//   ・ふつうの技は 1 ランに 2 回まで・間は 15 秒（道の技は別に数える）。
//   止める技には、横の札とゆっくりは出ない（trick-guide.js が covers を見る）。自動操作のブラウザでは出ない（?stopGuide=1）。
(root => {
  const RULE = Object.freeze({ early: 260, tap: 120, away: 0, hold: .22, ease: .3, from: .35, perRun: 2, gap: 15, no: 2, wait: 2.6, lead: .75, grab: .15 });   // 止まってすぐの押しを捨てる ms・同じ 1 回のタップの続き ms・別の方向（内積がこれより下）・倒し続ける秒・再開のなだらか（秒・始めの倍率）・ふつうの技の回数と間（ランの秒）・断れる回数・鉄棒で押しを待たせる上限・輪が重なる何秒前から押しを待たせるか・つかんでから止めるまで（つかんだのが見える間）
  // 別の方向へ倒したか。first：止まった時に倒していた向き（無ければ前）・now：今
  const turned = (first, now, R = RULE) => { if (!now) return false; const a = first || [0, 1], l = Math.hypot(...a) * Math.hypot(...now) || 1; return (a[0] * now[0] + a[1] * now[1]) / l < R.away - 1e-6; };
  const allow = (s, known, R = RULE) => !known && (s.route || s.count < R.perRun && s.t - s.last >= R.gap);
  const WORDS = Object.freeze({ 'move:bar': '<i>手を離す</i> 今、ジャンプ！', 'south:kata': '<i>肩を踏む</i> 今、ジャンプ！' });
  // 鉄棒の「離す」は、道の途中の棒（輪の技）でも同じ 1 つの技に数える
  const BARS = new Set(['move:bar', 'line:bar', 'line:crane', 'line:e1', 'line:e2', 'line:e3', 'south:bou1', 'ascent:hari', 'wall:bar', 'wall:land']);
  const nameOf = key => BARS.has(key) ? 'move:bar' : WORDS[key] ? key : null;
  const api = { RULE, WORDS, BARS, nameOf, turned, allow };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const asked = new URLSearchParams(root.location?.search || '').get('stopGuide'), here = !root.SKY_CANYON_MAP || root.SKY_TEMPLE_MAP;
  const on = asked !== '0' && here && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && (asked === '1' || root.navigator?.webdriver !== true);
  const S = root.skyStopGuide = { ...api, on, known: {}, held: null, get frozen() { return !!S.held; }, covers: key => on && !!nameOf(key), log: [] }; if (!on) return;
  const KEY = 'gunrun-stop-guide-v1'; try { S.known = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S.known)); } catch { /* 残せなければ、次も止まる */ } };
  const known = key => (S.known[key] || 0) >= RULE.no;   // 決めた＝9・断った＝その回数
  const $ = id => document.getElementById(id), html = document.documentElement, G = () => root.__game, I = () => root.__skyInternals, T = () => root.skyTrickGuide, touch = () => !!root.skyFollowCamera?.touchDevice;

  // 技：wait＝押しを待たせる間か・now＝今止めるか（止めるなら { line, fire }）
  const MOVES = {
    'move:bar': { route: false,
      own: () => !!root.skySwing?.active && BARS.has(T()?.now?.key),
      wait() { return this.own() && T().now.key === 'move:bar' && root.skySwing.active.age < RULE.wait; },   // 道の途中の棒は、輪が出ていれば早くても決まるので、そのまま受ける
      now() { if (!this.own() || !root.skySwing.active.ready || root.skySwing.active.age < RULE.grab) return null; const p = root.skySwing.preview?.(), road = T().now.key !== 'move:bar'; return p && (p.lands || road) ? { line: p.path, fire: () => { I().c.jumpBuf = .15; root.skySwing.press(); } } : null; } },   // 本物の 1 回の押しと同じ 2 つの口へ
    'south:kata': { route: true,
      cue: () => { const q = root.skySouth?.active && root.skySouth.cue?.(); return q?.id === 'kata' && !q.off && !q.got ? q : null; },
      wait() { const q = this.cue(); return !!q && q.wait > 0 && q.wait < RULE.lead; },
      now() { const q = this.cue(), fire = () => { I().c.jumpBuf = .15; }; if (q) return q.wait <= 0 ? { line: q.path, fire } : null;
        const n = T()?.now, c = I().c; if (n?.key !== 'south:kata' || n.judged || !c.onGround || c.state !== 'normal') return null;   // 屋根から（前の技を外した人・歩いて来た人）：輪が出たら
        const p = root.SKY_SOUTH.plan('kata', c.pos, I().U.gravity); return { line: Array.from({ length: 19 }, (_, i) => p.at(p.T * i / 18.01)), fire }; } },
  };

  // ── 絵 ──（練習の 1 周の止めた画面と同じ。first-night.js・first-lap.js）
  let box = null, trace = null;
  function build() {
    const css = document.createElement('style'); css.textContent = `
#stopGuide{position:absolute;inset:0;z-index:23;pointer-events:none;background:radial-gradient(circle at 50% 50%,#0000 0 26%,#120509b8 66%)}
#stopGuide b{position:absolute;left:50%;top:max(17%,58px);transform:translateX(-50%);width:max-content;max-width:90%;text-align:center;text-wrap:balance;color:#fff;font:900 clamp(30px,5.2cqw,54px)/1.2 system-ui,sans-serif;text-shadow:0 3px 14px #3a0508,0 0 3px #3a0508}
#stopGuide b i{font-style:normal;color:#ffc35a}
#stopGuide kbd{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);min-width:240px;box-sizing:border-box;padding:12px 26px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#0d1a24e6;color:#fff;font:800 24px/1.2 system-ui,sans-serif;text-align:center;animation:stopGuideKey .7s infinite alternate}
.sky-stop #tJump{z-index:25!important;background:#ff7a4a!important;color:#fff!important;border-color:#fff!important;opacity:1!important;box-shadow:0 0 0 6px #ffffff40,0 0 26px #ff7a4a!important;animation:stopGuideKey .7s infinite alternate}
.sky-stop :is(#swingHint,#swingGripStatus,#ropeHint,#wallrunGuide,#blastHint,#escapeRouteHint,#trickMiss,#controlNudge,#hookMiss){visibility:hidden!important}
#stopGuideTrace{position:absolute;inset:0;z-index:22;width:100%;height:100%;pointer-events:none;overflow:visible}
#stopGuideTrace path{fill:none;stroke-linecap:round;stroke-dasharray:1 17}
#stopGuideTrace path.b{stroke:#2a1604;stroke-width:11}
#stopGuideTrace path.f{stroke:#ffd98a;stroke-width:7;animation:stopGuideFlow .7s infinite linear}
#stopGuideTrace ellipse{fill:#ffc35a40;stroke:#ffd98a;stroke-width:4}
#stopGuide[hidden],#stopGuideTrace[hidden]{display:none!important}
@keyframes stopGuideKey{from{filter:brightness(1)}to{filter:brightness(1.45)}}
@keyframes stopGuideFlow{from{stroke-dashoffset:18}to{stroke-dashoffset:0}}
@media(prefers-reduced-motion:reduce){#stopGuide kbd,.sky-stop #tJump,#stopGuideTrace path.f{animation:none!important}}`;
    document.head.append(css); const app = $('app') || document.body;
    box = Object.assign(document.createElement('div'), { id: 'stopGuide', hidden: true }); box.setAttribute('role', 'status');
    trace = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trace.id = 'stopGuideTrace'; trace.setAttribute('aria-hidden', 'true'); trace.setAttribute('hidden', ''); trace.innerHTML = '<path class="b"/><path class="f"/><ellipse ry="9" rx="22"/>'; app.append(box, trace);
  }
  function draw(line) {
    const s = I(), W = root.__VW(), H = root.__VH(), v = G().P.pos.clone(); s.Se.updateMatrixWorld(); let d = '', end = null;
    for (const q of line) { v.set(...q).project(s.Se); if (v.z > 1) { if (d) break; continue; } end = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; d += (d ? 'L' : 'M') + end[0].toFixed(1) + ' ' + end[1].toFixed(1); }
    if (!d) { trace.setAttribute('hidden', ''); return; } trace.setAttribute('viewBox', `0 0 ${W} ${H}`); trace.removeAttribute('hidden'); for (const p of trace.querySelectorAll('path')) p.setAttribute('d', d); const e = trace.querySelector('ellipse'); e.setAttribute('cx', end[0].toFixed(1)); e.setAttribute('cy', end[1].toFixed(1));
  }
  function view(yes) { if (!box) { if (!yes) return; build(); } if (box.hidden === !yes) return; box.hidden = !yes; html.classList.toggle('sky-stop', yes); if (yes) box.innerHTML = `<b>${WORDS[S.held.key]}</b>${touch() ? '' : '<kbd>Space</kbd>'}`; else trace.setAttribute('hidden', ''); }

  // ── 止める・再開 ──
  let fire = null, freedAt = -1e9, prevT = 1e9, count = 0, last = -1e9, ramp = 0, off = 0, skip = new Set(), armed = null;
  const push = () => { const g = I(), k = g.keys, i = g.inputState, x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (Math.abs(i.x) > .18 ? i.x : 0), y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (Math.abs(i.y) > .18 ? -i.y : 0); return Math.hypot(x, y) > .3 ? [x, y] : null; };
  const live = () => { const g = G(), i = I(), N = root.skyFirstNight; return !!g && !!i && g.mode === 'play' && !g.GAME.over && !i.z.over && !(N && N.stage !== 'off') && !N?.frozen && !N?.reteach && !root.skyBite?.locked && !root.skyFirstEase?.now && !root.skyFirstRunGuide?.visible && (root.skySniper?.state || 'off') === 'off' && !root.skyHumanView?.firstPersonRun && !['plane', 'glide'].includes(root.skyParaglider?.phase); };
  function stop(key, q) { S.held = { key, ...q, at: performance.now(), first: push() }; off = 0; armed = null; if (!MOVES[key].route) { count++; last = I().z.t; } S.log.push(key + '?'); view(true); }
  function free(done) { const h = S.held; if (!h) return; S.held = null; ramp = RULE.ease; view(false); S.known[h.key] = done ? 9 : (S.known[h.key] || 0) + 1; save(); S.log[S.log.length - 1] = h.key + (done ? '+' : '-'); if (!done) skip.add(h.key); }
  const isJump = e => e.type === 'keydown' ? e.code === 'Space' : !!e.target?.closest?.('#tJump');
  // 押しの受け口（どのファイルよりも先に受けたいので、読み込みの時点で window の capture に登録する）
  for (const type of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) root.addEventListener(type, e => {
    if (G()?.mode !== 'play') return; const drop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, jump = isJump(e);
    if (jump && performance.now() - freedAt < RULE.tap) { drop(); return; }
    if (!S.held) { if (jump && armed && !e.repeat) drop(); return; }   // 止まる直前の早い押し：受けると外れる
    if (jump) { drop(); if (e.repeat || performance.now() - S.held.at < RULE.early) return; fire = S.held.fire; freedAt = performance.now(); free(true); return; }   // 連打の人にも、止まった画面が見えるだけの間
    if (type === 'keydown' ? ['KeyF', 'KeyE', 'KeyQ', 'KeyB', 'KeyC', 'KeyZ', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) : e.target?.closest?.('#skillDock,#tFire,#tSlide,#tHook,#hookMark,#blastMark') || type === 'mousedown' && document.pointerLockElement) drop();
  }, { capture: true, passive: false });
  // 本編の 1 コマごと（時間の倍率を聞かれたとき）。返り値＝倍率（0＝止まっている）
  function step(dt) {
    const i = I(); if (!i) return 1; const t = i.z.t;
    if (t < prevT - .5) { count = 0; last = -1e9; skip = new Set(); S.log = []; ramp = 0; if (S.held) { S.held = null; view(false); } } prevT = t;
    if (S.held) {
      if (G().mode === 'pause') { view(false); return 1; } if (G().mode !== 'play' || G().GAME.over || i.z.over) { S.held = null; view(false); return 1; }
      view(true); draw(S.held.line); i.c.hookPressed = i.c.crouchPressed = false; for (const e of i.Jt) e.anim?.(0);   // 描く前に姿勢を作り直す（しないと、噛みつきの溜めの絵が毎コマ重なって、体が浮き上がる。first-night.js と同じ）
      off = turned(S.held.first, push()) ? off + dt : 0; if (off >= RULE.hold) free(false); return 0; }
    if (fire) { const f = fire; fire = null; f(); }
    armed = null; if (live()) for (const key in MOVES) { if (skip.has(key)) continue; const m = MOVES[key]; if (!allow({ route: m.route, count, t, last }, known(key))) continue;
      const q = m.now(); if (q) { stop(key, q); return 0; } if (m.wait()) armed = key; }
    if (ramp > 0) { ramp -= dt; return 1 - (1 - RULE.from) * Math.max(0, ramp / RULE.ease); } return 1;
  }
  S.step = step; S.MOVES = MOVES;
  const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
  const mine = dt => { const f = old?.get ? old.get.call(root) : base, own = step(dt); if (!own) return 0; const k = typeof f === 'function' ? f(dt) : 1; return Math.min(k, own); };
  Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  // プレイ記録：技:結果（+ 決めた・- 断った・? 止まったまま終わった）
  const waiting = setInterval(() => { const perf = root.skyPerfTrace; if (typeof perf?.snapshot !== 'function') return; clearInterval(waiting); const was = perf.snapshot.bind(perf); perf.snapshot = () => { const v = was(); return v && typeof v === 'object' && S.log.length ? { ...v, stop: S.log.slice(0, 12) } : v; }; }, 300);
})(typeof window === 'undefined' ? globalThis : window);
