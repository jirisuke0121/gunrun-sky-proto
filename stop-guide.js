// 初めての技で、画面を止めて押してもらう（2026-12-31、docs/TRICK_GUIDE_2026-12-30.md の 7 章）。既定、?stopGuide=0 で前（横の札。RULE：時計も追手も止まる）。
// 本人「チュートリアルの時みたいに、初見の場所なら、画面止めてボタン押させて促すでもいい気がする」→ 見解（追われて走りながら、小さな札は読めない）→ まず鉄棒と肩の踏み台 → 「はい」（全部に広げる）。
//   ・練習の 1 周（first-lap.js）と同じ見せ方：これから飛ぶ線・光るボタン・短い 1 行。追手も 2 分の時計も止まる。
//   ・技ごとに 1 回だけ（場所ごとではない）。止めるのは、押せば必ず決まる瞬間だけ。押したら、その押しで技が出る。
//   ・ふつうの技（跳び移り・乗り越え・鉄棒・綱・壁・ジップ・坂・フック）：1 ランに 2 回まで・間は 15 秒。かわしだけは数えない（逃すと噛まれる）。
//   ・道の技（輪の技）：道ごとに、始まりの 1 つと、縮む輪（瞬間で決まる技）だけ。残りは輪だけ。
//   ・縮む輪・緑の手前の早い押しは受けない（押すと外れるので、止まるまで待つ）。
//   ・やりたくない人は、別の方向（90° より多く）へ倒せば、そのまま再開。2 回断ったら、もう止めない。
//   ・練習（first-night.js・first-lap.js）で決めた技では止めない。ノーマル以上を逃げ切った人にも、基本の技では止めない。取っ手は押すボタンが無いので止めない。
//   これが出る人には、横の札とゆっくり（trick-guide.js・move-guide.js）は出ない。自動操作のブラウザでは出ない（?stopGuide=1）。
(root => {
  const RULE = Object.freeze({ early: 260, tap: 120, away: 0, hold: .22, ease: .3, from: .35, perRun: 2, gap: 15, no: 2, first: 2.5, wait: 2.6, lead: .75, grab: .15, rope: 4, lost: 15 });   // 止まってすぐの押しを捨てる ms・同じ 1 回のタップの続き ms・別の方向（内積がこれより下）・倒し続ける秒・再開のなだらか（秒・始めの倍率）・ふつうの技の回数と間（ランの秒）・断れる回数・ランの始まりは止めない秒（降り立った瞬間に止まると、何が起きたか分からない）・鉄棒で押しを待たせる上限・輪が重なる何秒前から押しを待たせるか・つかんでから止めるまで（つかんだのが見える間）・綱で押しを待たせる上限・フックの印が消えてから再開するまでのコマ
  // 別の方向へ倒したか。first：止まった時に倒していた向き（無ければ前）・now：今
  const turned = (first, now, R = RULE) => { if (!now) return false; const a = first || [0, 1], l = Math.hypot(...a) * Math.hypot(...now) || 1; return (a[0] * now[0] + a[1] * now[1]) / l < R.away - 1e-6; };
  const allow = (s, known, R = RULE) => !known && (s.route || s.count < R.perRun && s.t - s.last >= R.gap);
  // 同じ 1 つの技に数える物：鉄棒・綱の「離す」と壁の技は、道の途中でも同じ。縁で押す跳び移り・段差で押す乗り越えは、形（前宙・飛び込み）が違っても押し方は同じ。高台・広い隙間（swan）と窓は、初めてだと気づかないので別に止める
  const SAME = Object.freeze({ 'move:bar': ['line:bar', 'line:crane', 'line:e1', 'line:e2', 'line:e3', 'south:bou1', 'ascent:hari', 'wall:bar', 'wall:land'], 'move:rope': ['ascent:rope', 'ascent:shumoku'], 'move:wallrun': ['wall:wall'], 'move:walljump': ['wall:kick'], 'move:gap-hop': ['move:gap-flip', 'move:gap-dive'], 'move:vault-over': ['move:vault-dive', 'move:vault-flip'] });
  const BARS = new Set(['move:bar', ...SAME['move:bar']]), nameOf = key => { for (const n in SAME) if (n === key || SAME[n].includes(key)) return n; return key.startsWith('move:') ? key : null; };
  const BASIC = ['move:gap-hop', 'move:vault-over', 'move:dodge', 'move:strike', 'move:hook', 'move:zip'];   // 練習で決める技
  const FREE = new Set(['move:dodge', 'move:strike']), SKIP = new Set(['move:hang']);
  // 止めた画面の言葉（色の付く所＝技の名前）。ここに無い技は「技の言葉（trick-guide.js・move-guide.js の VERB）＋今、ジャンプ！」
  const WORDS = Object.freeze({ 'move:bar': '手を離す', 'move:rope': '手を離す', 'move:dodge': '光った！', 'move:strike': '蹴る！', 'move:hook': 'フック' }), PRESS = Object.freeze({ jump: () => '今、ジャンプ！', slide: () => '今、スライド！', mark: touch => touch ? '印をタップ' : '印へ飛ぶ' });
  const api = { RULE, WORDS, PRESS, SAME, BARS, BASIC, FREE, SKIP, nameOf, turned, allow };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const asked = new URLSearchParams(root.location?.search || '').get('stopGuide'), here = !root.SKY_CANYON_MAP || root.SKY_TEMPLE_MAP;
  const on = asked !== '0' && here && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && (asked === '1' || root.navigator?.webdriver !== true);
  const S = root.skyStopGuide = { ...api, on, known: {}, held: null, get frozen() { return !!S.held; }, covers: () => on, isKnown: name => known(name), log: [] }; if (!on) return;
  const KEY = 'gunrun-stop-guide-v1'; try { S.known = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S.known)); } catch { /* 残せなければ、次も止まる */ } };
  const known = name => (S.known[name] || 0) >= RULE.no;   // 決めた＝9・断った＝その回数
  const learn = names => { let n = 0; for (const k of names) if (!known(k)) { S.known[k] = 9; n++; } if (n) save(); };
  const $ = id => document.getElementById(id), html = document.documentElement, G = () => root.__game, I = () => root.__skyInternals, T = () => root.skyTrickGuide, touch = () => !!root.skyFollowCamera?.touchDevice;
  try { if (JSON.parse(localStorage.getItem('gunrun-first-night-v1') || '{}').done && !S.known.taught) { S.known.taught = 1; learn([...BASIC, 'start:line']); } } catch { /* storage unavailable */ }   // この版より前に練習を終えた人

  // ── 今、止めるか ── → { name, key, line, fire, press: 'jump'|'slide'|'mark', free, valid } か { armed: name }（押しを待たせる）か null
  const jump = () => { I().c.jumpBuf = .15; }, arc = (a, b, h, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 4 * h * k * (1 - k), a[2] + (b[2] - a[2]) * k]; });
  const at = (up = .1) => { const p = I().c.pos; return [p.x, p.y + up, p.z]; };
  const fly = (v, secs, from = at()) => { const out = [from], g = I().U.gravity; for (let t = .06; t <= secs; t += .06) out.push([from[0] + v[0] * t, from[1] + v[1] * t - g * t * t / 2, from[2] + v[2] * t]); return out; };
  const sample = (p, most = 1.5) => Array.from({ length: 23 }, (_, i) => { const q = p.at(Math.min(p.T - 1e-6, Math.min(p.T, most) * i / 22)); return [q[0], q[1] + .1, q[2]]; });
  // 輪の技の線：その道の計画にそのまま聞く（描くだけ。聞けない技は、線なし）
  const groupOf = (way, id) => way !== 'ascent' ? way : [['cross', root.SKY_CROSS], ['hall', root.SKY_HALL], ['taki', root.SKY_TAKI]].find(([, o]) => o?.ORDER?.includes(id))?.[0] || 'ascent';
  function route(way, id) {
    if (id === 'dive') { const p = I().c.pos, y = x => 14.4 - .246 * Math.max(0, 40 - x) + .1; return [...arc(at(), [p.x - 3, y(p.x - 3), (p.z - 8) / 2], .5, 6), ...[5, 8, 11, 14].map(k => [p.x - k, y(p.x - k), -8])]; }   // 塔の筒の滑り台（town-line.js の MOUTH）：坂の真ん中へ寄りながら下る
    try { const c = I().c, g = I().U.gravity, by = { south: root.SKY_SOUTH, front: root.SKY_FRONT, line: root.skyLineMoves, east: root.skyLapLine?.defs?.find(d => d.MOVES[id]), ascent: { cross: root.SKY_CROSS, hall: root.SKY_HALL, taki: root.SKY_TAKI }[groupOf(way, id)] || root.skyAscent }[way]; const p = by?.plan?.(id, c.pos, g); return p?.at && p.T ? sample(p) : null; } catch { return null; }
  }
  const alongWall = (n, d) => { const c = I().c, p = c.pos, o = .5; return Array.from({ length: 12 }, (_, i) => { const k = i / 11; return [p.x + d[0] * 6 * k - n.x * o * Math.min(1, k * 3), p.y + .4 + 1.3 * Math.sin(Math.PI * Math.min(1, .15 + k * .8)), p.z + d[1] * 6 * k - n.z * o * Math.min(1, k * 3)]; }); };
  function release(key) {   // 鉄棒：緑で、離した先に着く床か次の棒がある時
    const a = root.skySwing.active, road = key !== 'move:bar', p = a.ready && a.age >= RULE.grab ? root.skySwing.preview?.() : null;
    if (p && (p.lands || road)) return { name: 'move:bar', line: p.path, fire: () => { jump(); root.skySwing.press(); } };   // 本物の 1 回の押しと同じ 2 つの口へ
    return !road && a.age < RULE.wait ? { armed: 'move:bar' } : null;   // 道の途中の棒は、輪が出ていれば早くても決まるので、そのまま受ける
  }
  function letGo() { const R = root.skyRopeStations, r = R.current(), c = I().c; if (r.ok && r.age >= RULE.grab) { const v = R.releaseVelocity(r.th, r.w); return { name: 'move:rope', line: fly([r.e.x * v.u, v.y, r.e.z * v.u], 1.1, [c.pos.x, c.pos.y + .1, c.pos.z]), fire: () => { jump(); R.press(); } }; } return r.age < RULE.rope ? { armed: 'move:rope' } : null; }
  function ring(q) {
    if (q.off || q.got) return null;
    if (q.judged) return q.wait <= 0 ? q.wait > -Math.max(.05, q.win / 2) /* もう遅い所では止めない（押しても外れる） */ && { name: q.key, free: true, line: q.R.cue?.()?.path, fire: jump } : q.wait < RULE.lead ? { armed: q.key } : null;
    if (BARS.has(q.key)) return root.skySwing?.active ? release(q.key) : null;
    if (SAME['move:rope'].includes(q.key)) return root.skyRopeStations?.current?.() ? letGo() : null;
    if (q.wait > 0 || root.skyParry?.takes || [root.skySouth, root.skyFrontLine, root.skyLapLine, root.skyLineMoves, root.skyAscent, root.skyWallKicks].some(o => o?.active)) return null;   // 前の技の途中の押しは「先に押しておく」になり、着いた時に別の方を向いていると出ない。着いてから止める
    if (q.way === 'wall') { if (q.id !== 'wall' && q.id !== 'kick') return null; const c = I().c, p = root.skyWallKicks.path?.(q.spot, q.id); return p && (c.onGround && Math.hypot(c.vel.x, c.vel.z) > 3 || q.id === 'kick') ? { name: nameOf(q.key), line: sample(p), fire: jump } : null; }
    if (!I().c.onGround && I().c.state !== 'zip') return null;   // 宙では、押しが届かないことがある
    const start = 'start:' + groupOf(q.way, q.id), name = !known(start) ? start : q.key === 'south:kata' ? q.key : null;   // 肩の踏み台は、屋根から始める時も 1 回
    return name && { name, also: q.key === 'south:kata' ? start : null, free: true, line: route(q.way, q.id), fire: () => { jump(); if (root.skySwing?.active) root.skySwing.press(); } };
  }
  const near = z => { const p = I().c.pos; return (G().ZIPS || []).some(l => Math.hypot(p.x - l.a[0], p.z - l.a[2]) < 2.5 && l.a[1] - p.y > .6 && l.a[1] - p.y < 3.6); };   // 同じジャンプで先につかむ滑車のそば
  // 構えに入る前（予告の間）に止めると、押した瞬間に構えさせて渡す。その時に判定の外（遠い犬）・無敵の間になる相手は、本当に構えるまで待つ（2027-01-02、止まったのに押しても出なかった）
  const sure = z => { const c = I().c; return z.atkT > 0 || Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 2 && !(c.invuln > I().ceRef() + .2); };
  function plain(n) {
    const g = I(), c = g.c, id = n.id, name = nameOf(n.key), V = root.skyFlowVault, P = root.skyParry, v = Math.hypot(c.vel.x, c.vel.z);
    if (id === 'bar') return root.skySwing?.active ? release(name) : null; if (id === 'rope') return root.skyRopeStations?.current?.() ? letGo() : null;
    if (id === 'dodge' || id === 'strike') { const z = P?.wind?.z; return z && P.takes && sure(z) && !near() && root.skyAutoDodge?.preview?.(z)?.ways >= 2 ? { name, free: true, pin: { x: c.pos.x, z: c.pos.z } /* 止まっている間も、体の重なりをほどく処理で 10 cm ほど押される。着ける向きが変わるので、止まった所に留める */, fire: () => { P.fresh(); if (!(z.atkT > 0)) { z.atkT = .25; z.atkCD = 0; } P.teach(); jump(); } } : null; }   // 渡し方は練習と同じ（first-night.js の press）
    if (P?.shown && P.shown !== 'gray') return null;
    if (id.startsWith('gap-')) { if (!V?.ready || !c.onGround) return null; const q = V.lookGap(true); if (q.why || !q.wide && v < 4.5) return null; const from = [q.from.x + q.d.x * Math.max(0, q.go || 0), q.y0 + .1, q.from.z + q.d.z * Math.max(0, q.go || 0)]; return { name, line: [...(q.go > .3 ? [at()] : []), ...fly([q.d.x * q.land / q.T, q.vy, q.d.z * q.land / q.T], q.T + .03, from)], fire: () => { if (!V.launch(q)) jump(); } }; }   // 見せた線のとおりに飛ばす
    if (id.startsWith('vault-')) { const q = V.look(); return q.why ? null : { name, line: arc(at(), [q.x, q.y + .1, q.z], 1.35), fire: () => { if (!V.launch(q)) jump(); } }; }
    if (id === 'wallrun') {   // 跳べば必ず壁を走る所だけ：本編が横へ探すのは 1.47 m まで・体が触れていると壁を蹴ってしまう・走る先が塞がっていると駆け上がりになる
      const R = { ...T().more.RULE, near: 1.25 }, f = c.onGround && T().more.alongWall(c.pos, c.vel, T().more.faces(), R); if (!f || f.y1 - c.pos.y < 2.9) return null;
      const x = !!f.n.x, side = f.n.x || f.n.z, off = ((x ? c.pos.x : c.pos.z) - f.plane) * side, s = Math.sign(x ? c.vel.z : c.vel.x), d = x ? [0, s] : [s, 0]; if (off < .5) return null;
      for (let k = 1; k <= 4; k++) { const px = x ? f.plane + side * .45 : c.pos.x + d[0] * k, pz = x ? c.pos.z + d[1] * k : f.plane + side * .45; for (const w of g.near(px - .3, pz - .3, px + .3, pz + .3)) if (!w.off && w.type === 'mono' && w.minX < px + .3 && w.maxX > px - .3 && w.minZ < pz + .3 && w.maxZ > pz - .3 && w.minY < c.pos.y + 2 && w.maxY > c.pos.y + .6) return null; }
      return { name, line: alongWall(f.n, d), fire: jump };
    }
    if (id === 'walljump') { const w = c.wallN; if (!w) return null; const s = Math.min(1, g.U.sprintSpeed / (v || 1)); return { name, line: fly([c.vel.x * s + w.x * g.U.wallJumpPush, g.U.jumpVel * .95, c.vel.z * s + w.z * g.U.wallJumpPush], .75), fire: jump }; }
    if (id === 'zip') { const z = (root.skyEscapeRoutes?.zipOptions?.() || [])[0]; if (!z) return null; const k = Math.min(1, 14 / Math.hypot(z.b[0] - z.a[0], z.b[2] - z.a[2])), a = [z.a[0], z.a[1] - .2, z.a[2]]; return { name, line: [at(1.4), a, ...[.33, .66, 1].map(i => a.map((q, j) => q + (z.b[j] - z.a[j]) * k * i))], fire: () => { c.zipChoice = z; jump(); } }; }
    if (id === 'slope') { const s = root.skySlopeSlide?.canStart?.() && root.skySlopeSlide.here?.(); return s ? { name, press: 'slide', line: [0, 1, 2, 3, 4].map(k => [c.pos.x + s.dx * 1.5 * k, c.pos.y + .1 - s.grade * 1.5 * k, c.pos.z + s.dz * 1.5 * k]), fire: () => { c.crouchPressed = true; } } : null; }
    if (id === 'hook') { if (v < 2) return null; /* 立ち止まっている人には「走って逃げろ」（control-nudge.js）が先 */ const a = $('hookMark')?.classList.contains('on') && c.onGround && !(c.hookCD > 0) && g.hookAssist?.()?.target?.(); return a ? { name, press: 'mark', line: [at(1.2), [...a]], valid: () => g.hookAssist().valid(a), fire: () => { c.hookPressed = true; c.hookPick = a; c.skyHookSource = 'key'; } } : null; }
    return null;
  }
  function find() {
    const q = T()?.current?.(), n = T()?.now; if (q) return ring(q);
    if (n?.way !== 'move' || SKIP.has(n.key) || known(nameOf(n.key))) return null; return plain(n);
  }

  // ── 絵 ──（練習の 1 周の止めた画面と同じ。first-night.js・first-lap.js）
  let box = null, trace = null;
  function build() {
    const css = document.createElement('style'); css.textContent = `
#stopGuide{position:absolute;inset:0;z-index:23;pointer-events:none;background:radial-gradient(circle at 50% 50%,#0000 0 26%,#120509b8 66%)}
#stopGuide b{position:absolute;left:50%;top:max(17%,58px);transform:translateX(-50%);width:max-content;max-width:90%;text-align:center;text-wrap:balance;color:#fff;font:900 clamp(30px,5.2cqw,54px)/1.2 system-ui,sans-serif;text-shadow:0 3px 14px #3a0508,0 0 3px #3a0508}
#stopGuide b i{font-style:normal;color:var(--cue,#ffc35a)}
#stopGuide kbd{position:absolute;left:50%;bottom:15%;transform:translateX(-50%);min-width:240px;box-sizing:border-box;padding:12px 26px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#0d1a24e6;color:#fff;font:800 24px/1.2 system-ui,sans-serif;text-align:center;animation:stopGuideKey .7s infinite alternate}
.sky-stop-jump #tJump,.sky-stop-slide #tSlide{z-index:25!important;background:#ff7a4a!important;color:#fff!important;border-color:#fff!important;opacity:1!important;box-shadow:0 0 0 6px #ffffff40,0 0 26px #ff7a4a!important;animation:stopGuideKey .7s infinite alternate}
.sky-stop :is(#swingHint,#swingGripStatus,#ropeHint,#wallrunGuide,#blastHint,#escapeRouteHint,#trickMiss,#controlNudge,#turnWay,#hint,#toast,#hookMiss,#dawnLine,#nightGoal,#alert,#shakeMoment,#skillTaskHud,#catchBox),.sky-stop:not(.sky-stop-mark) #hookMark{visibility:hidden!important}
#stopGuideTrace{position:absolute;inset:0;z-index:22;width:100%;height:100%;pointer-events:none;overflow:visible}
#stopGuideTrace path{fill:none;stroke-linecap:round;stroke-dasharray:1 17}
#stopGuideTrace path.b{stroke:#2a1604;stroke-width:11}
#stopGuideTrace path.f{stroke:#ffd98a;stroke-width:7;animation:stopGuideFlow .7s infinite linear}
#stopGuideTrace ellipse{fill:#ffc35a40;stroke:#ffd98a;stroke-width:4}
#stopGuide[hidden],#stopGuideTrace[hidden]{display:none!important}
@keyframes stopGuideKey{from{filter:brightness(1)}to{filter:brightness(1.45)}}
@keyframes stopGuideFlow{from{stroke-dashoffset:18}to{stroke-dashoffset:0}}
.sky-stop-mark #hookMark{z-index:25!important;animation:stopGuideTap .6s infinite alternate}
@keyframes stopGuideTap{from{filter:brightness(1) drop-shadow(0 0 4px #fff)}to{filter:brightness(1.4) drop-shadow(0 0 16px #ffd98a)}}
@media(prefers-reduced-motion:reduce){#stopGuide kbd,.sky-stop-jump #tJump,.sky-stop-slide #tSlide,.sky-stop-mark #hookMark,#stopGuideTrace path.f{animation:none!important}}`;
    document.head.append(css); const app = $('app') || document.body;
    box = Object.assign(document.createElement('div'), { id: 'stopGuide', hidden: true }); box.setAttribute('role', 'status');
    trace = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); trace.id = 'stopGuideTrace'; trace.setAttribute('aria-hidden', 'true'); trace.setAttribute('hidden', ''); trace.innerHTML = '<path class="b"/><path class="f"/><ellipse ry="9" rx="22"/>'; app.append(box, trace);
  }
  function draw(line) {
    if (!line) { trace.setAttribute('hidden', ''); return; }
    const s = I(), W = root.__VW(), H = root.__VH(), v = G().P.pos.clone(); s.Se.updateMatrixWorld(); let d = '', end = null;
    for (const q of line) { v.set(...q).project(s.Se); if (v.z > 1) { if (d) break; continue; } end = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; d += (d ? 'L' : 'M') + end[0].toFixed(1) + ' ' + end[1].toFixed(1); }
    if (!d) { trace.setAttribute('hidden', ''); return; } trace.setAttribute('viewBox', `0 0 ${W} ${H}`); trace.removeAttribute('hidden'); for (const p of trace.querySelectorAll('path')) p.setAttribute('d', d); const e = trace.querySelector('ellipse'); e.setAttribute('cx', end[0].toFixed(1)); e.setAttribute('cy', end[1].toFixed(1));
  }
  const word = h => { const key = h.key || h.name, M = T()?.more?.VERB || {}, [way, id] = key.split(':'); return WORDS[h.name] || (way === 'move' ? M[id] : T()?.VERB[way]?.[id]) || ''; };
  function view(yes) { if (!box) { if (!yes) return; build(); } if (box.hidden === !yes) return; box.hidden = !yes; for (const k of ['', '-jump', '-slide', '-mark']) html.classList.toggle('sky-stop' + k, yes && (!k || k === '-' + S.held.press)); if (!yes) { trace.setAttribute('hidden', ''); return; }
    const h = S.held; box.style.setProperty('--cue', FREE.has(h.name) ? root.skyParry?.shown === 'red' ? '#ff6a55' : '#ffa53c' : '#ffc35a'); box.innerHTML = `<b><i>${word(h)}</i> ${PRESS[h.press](touch())}</b>${touch() ? '' : `<kbd>${{ jump: 'Space', slide: 'E', mark: 'Q' }[h.press]}</kbd>`}`; }

  // ── 止める・再開 ──
  let fire = null, freedAt = -1e9, prevT = 1e9, count = 0, last = -1e9, ramp = 0, off = 0, lost = 0, skip = new Set(), armed = null, base0 = null;
  const push = () => { const g = I(), k = g.keys, i = g.inputState, x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (Math.abs(i.x) > .18 ? i.x : 0), y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (Math.abs(i.y) > .18 ? -i.y : 0); return Math.hypot(x, y) > .3 ? [x, y] : null; };
  const live = () => { const g = G(), i = I(), N = root.skyFirstNight; return !!g && !!i && g.mode === 'play' && !g.GAME.over && !i.z.over && i.z.t >= RULE.first && !(N && N.stage !== 'off') && !N?.frozen && !N?.waiting && !N?.reteach && !root.skyEntry?.coach?.text && !html.classList.contains('fr-say') && !root.skyBite?.locked && !root.skyFirstEase?.now && !root.skyFirstRunGuide?.visible && (root.skySniper?.state || 'off') === 'off' && !root.skyHumanView?.firstPersonRun && !['plane', 'glide'].includes(root.skyParaglider?.phase); };
  function stop(h) { S.held = { press: 'jump', key: T()?.current?.()?.key || h.name, ...h, at: performance.now(), first: push() }; off = lost = 0; armed = null; if (!h.free) { count++; last = I().z.t; } S.log.push(h.name + '?'); view(true); }
  function free(how) { const h = S.held; if (!h) return; S.held = null; ramp = RULE.ease; view(false); if (how !== 'lost') S.known[h.name] = how === 'done' ? 9 : (S.known[h.name] || 0) + 1; if (how === 'done' && h.also) S.known[h.also] = 9; save(); S.log[S.log.length - 1] = h.name + (how === 'done' ? '+' : '-'); if (how !== 'done') skip.add(h.name); }
  const isJump = e => e.type === 'keydown' ? e.code === 'Space' : !!e.target?.closest?.('#tJump');
  const onMark = e => { const t = e.touches?.[0] || e, r = $('hookMark')?.getBoundingClientRect(); return r?.width > 0 && Math.hypot(t.clientX - r.x - r.width / 2, t.clientY - r.y - r.height / 2) < Math.max(70, r.width); };
  const hits = (h, e) => h.press === 'jump' ? isJump(e) : h.press === 'slide' ? e.type === 'keydown' ? e.code === 'KeyE' || e.code === 'KeyC' : !!e.target?.closest?.('#tSlide') : e.type === 'keydown' ? e.code === 'KeyQ' : onMark(e);
  // 押しの受け口（どのファイルよりも先に受けたいので、読み込みの時点で window の capture に登録する）
  for (const type of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) root.addEventListener(type, e => {
    if (G()?.mode !== 'play') return; const drop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (!S.held) { if (performance.now() - freedAt < RULE.tap && base0 && hits(base0, e)) drop(); else if (armed && isJump(e) && !e.repeat) drop(); return; }   // 同じ 1 回のタップの続き・止まる直前の早い押し（受けると外れる）
    if (hits(S.held, e)) { drop(); if (e.repeat || performance.now() - S.held.at < RULE.early) return; fire = S.held.fire; base0 = S.held; freedAt = performance.now(); free('done'); return; }   // 連打の人にも、止まった画面が見えるだけの間
    if (type === 'keydown' ? ['Space', 'KeyF', 'KeyE', 'KeyQ', 'KeyB', 'KeyC', 'KeyZ', 'KeyX', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) : e.target?.closest?.('#tJump,#skillDock,#tFire,#tSlide,#tHook,#hookMark,#blastMark') || type === 'mousedown' && document.pointerLockElement) drop();
  }, { capture: true, passive: false });
  // 練習で決めた技は、覚えた物に数える
  function lesson(N) { const L = root.skyFirstLap, l = L?.learned || {}, st = G().stats, out = []; if (l.gap) out.push('move:gap-hop'); if (l.vault) out.push('move:vault-over'); if (root.skyParry?.stats?.parries) out.push('move:dodge'); if (N.log.some(q => q.stage === 'lap-kick' && q.ok)) out.push('move:strike'); if (st.zips) out.push('move:zip'); if (st.hooks) out.push('move:hook'); if (L?.done) out.push('start:line', 'move:bar'); S.known.taught = 1; learn(out); }
  // 本編の 1 コマごと（時間の倍率を聞かれたとき）。返り値＝倍率（0＝止まっている）
  function step(dt) {
    const i = I(); if (!i) return 1; const t = i.z.t, N = root.skyFirstNight;
    if (N && N.stage !== 'off') lesson(N);
    if (t < prevT - .5) { count = 0; last = -1e9; skip = new Set(); S.log = []; ramp = 0; fire = armed = null; if (S.held) { S.held = null; view(false); } if (['old-town', 'temple'].some(m => root.skyUnlock?.cleared?.(m, 'normal'))) learn(BASIC); prevT = t; return 1; }   // 新しいランの最初の 1 コマ：前のランの輪がまだ片づいていないので、見ない
    prevT = t;
    if (S.held) {
      if (G().mode === 'pause') { view(false); return 1; } if (G().mode !== 'play' || G().GAME.over || i.z.over) { S.held = null; view(false); return 1; }
      view(true); draw(S.held.line); i.c.hookPressed = i.c.crouchPressed = false; for (const e of i.Jt) e.anim?.(0);   // 描く前に姿勢を作り直す（しないと、噛みつきの溜めの絵が毎コマ重なって、体が浮き上がる。first-night.js と同じ）
      lost = S.held.valid && !S.held.valid() ? lost + 1 : 0; if (lost > RULE.lost) { free('lost'); return 0; }   // 印が消えた（カメラが回った）：押す物が無いまま止めておかない
      off = turned(S.held.first, push()) ? off + dt : 0; if (off >= RULE.hold) free('no'); return 0; }
    if (fire) { const f = fire, q = base0?.pin; fire = null; if (q) { i.c.pos.x = q.x; i.c.pos.z = q.z; } f(); }
    armed = null; if (live()) { const h = find(), name = h && (h.name || h.armed); if (h && !skip.has(name) && allow({ route: h.free || !h.name && !nameOf(name), count, t, last }, known(name))) { if (h.name) { stop(h); return 0; } armed = name; } }
    if (ramp > 0) { ramp -= dt; return 1 - (1 - RULE.from) * Math.max(0, ramp / RULE.ease); } return 1;
  }
  S.step = step; S.find = find;
  const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
  const mine = dt => { const f = old?.get ? old.get.call(root) : base, own = step(dt); if (!own) return 0; const k = typeof f === 'function' ? f(dt) : 1; return Math.min(k, own); };
  Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  // プレイ記録：技:結果（+ 決めた・- 断った・? 止まったまま終わった）
  const waiting = setInterval(() => { const perf = root.skyPerfTrace; if (typeof perf?.snapshot !== 'function') return; clearInterval(waiting); const was = perf.snapshot.bind(perf); perf.snapshot = () => { const v = was(); return v && typeof v === 'object' && S.log.length ? { ...v, stop: S.log.slice(0, 12) } : v; }; }, 300);
})(typeof window === 'undefined' ? globalThis : window);
