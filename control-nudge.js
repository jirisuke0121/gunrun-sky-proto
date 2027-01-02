// 操作に迷っている人への合図（2026-12-30、docs/CONTROL_NUDGE_2026-12-30.md）。?nudge=0 で前（LOOK：案内だけ。速さ・当たり・時計・点には触らない）。
// 本人「ジャンプできてない。迷わない設計になってる？」「ジャンプに限らず、操作に迷いが生じてる問題他にもないか見直して」→「そうして」。
// Y8 の PC の初回 186 人：ノーマルで噛まれた 89 人の 24 人は、噛まれるまで動いていない／Q を押した 114 人の 62 人は 1 度もフックが出ていない／
//   ボタンが常に見えている Android でも、21 人中 9 人はジャンプを 1 度も押していない ＝ 常に出すだけでは足りないので、要る瞬間に 1 行だけ大きく出す。
//   key  ：PC の画面下に「ジャンプ Space」をいつも出し、押しどき（決め技・かわし・壁の技・段差）で光らせる
//   run  ：追手が 8 m 以内なのに 2 秒止まっている → 走って逃げろ
//   jump ：段差へ押し続けて止まっている → Space で跳ぶ（跳び乗れる高さのときだけ）
//   dodge：押さずに噛まれた後 → 追手が光ったら Space。合図の前に「押せ」とは出さない（早い押しは、合わせられない 1.2 秒になる。parry.js）
//   turn ：倒しているのに進めない（町の端・壁の角）→ 空いている方への矢印（12/31。練習の間も出す。本人「６つとも直す」）
//   hook ：Q が空振りした → 届くフックなし・いちばん近いフックの向き
// 出さない人：練習の間（first-night.js）・ほかの案内が出ている間・ノーマル以上を逃げ切った人（hook と key は全員）。
//   jump は自分で 3 回跳べたら、dodge は 1 回かわせたら、この端末ではもう出さない。自動操作のブラウザでは key と hook だけ（?nudge=1 で全部）。
(root => {
  const CFG = Object.freeze({ near: 8, level: 3, still: 2, slow: 1, push: .5, show: 4, lesson: 3.2, gap: 6, perRun: 3, jumps: 3, reach: 1.1, low: .45, high: 3.1, top: 2.85, hook: 1.8, far: 45, stuck: .7, crawl: .25, full: .85, turnMax: 6 });   // stuck：これだけ（秒）倒し続けて crawl（m）も動かなければ行き止まり・full：いっぱいに倒しているときだけ・turnMax：矢印を出しておく上限
  // 段差に跳び乗れるか。hits：足元から heights の高さで前へ引いた線が、reach までに当たったか（下から順）。前がふさがっていて、high までに抜ける高さがあれば true
  const climbable = (hits, heights) => hits[0] === true && hits.some((h, i) => i > 0 && !h && heights[i] <= CFG.high + 1e-6);
  // 今出す 1 つ。s：{ still, near, steering, blocked, taught } → 'run' | 'dodge' | 'jump' | null
  function choose(s, known) {
    if (s.still >= CFG.still && s.near <= CFG.near && !s.steering) return 'run';
    if (s.taught && !known.parry) return 'dodge';
    if (s.blocked >= CFG.push && (known.jumps || 0) < CFG.jumps) return 'jump';
    return null;
  }
  // 行き止まりから抜ける向き。ways：[{ dx, dz（長さ 1）, l（まっすぐ走れる m） }]、push：今倒している向き、foe：追手の向き（無ければ null）
  //   追手の方へは戻さない・長く走れる方・できるだけ曲がりの少ない方
  function pickWay(ways, push, foe) {
    let best = null, score = -1e9;
    for (const w of ways) { const s = Math.min(w.l, 9) / 9 - (foe ? Math.max(0, w.dx * foe.x + w.dz * foe.z) * 1.6 : 0) + (push ? (w.dx * push.x + w.dz * push.z) * .35 : 0); if (s > score) { score = s; best = w; } }
    return best;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { CFG, climbable, choose, pickWay }; return; }
  const asked = new URLSearchParams(location.search).get('nudge'); if (asked === '0' || root.skyOwnerReplay) return;
  const full = asked === '1' || root.navigator?.webdriver !== true, HEIGHTS = [CFG.low, 1.1, 1.7, 2.3, CFG.high];
  const STORE = 'gunrun-control-nudge-v1', $ = id => document.getElementById(id), html = document.documentElement;
  const known = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(known)); } catch { /* 残せなければ、次も出る */ } };
  const G = () => root.__game, I = () => root.__skyInternals, touch = () => !!root.skyFollowCamera?.touchDevice, manual = () => root.skyFollowCamera?.manualLook !== false;
  const TEXT = {
    run: () => touch() ? '左側をなぞって、走って逃げろ' : manual() ? 'W A S D で走って逃げろ' : 'W で走って逃げろ',
    jump: () => touch() ? '「ジャンプ」で跳ぶ' : 'Space で跳ぶ',
    dodge: () => touch() ? '追手が光ったら「ジャンプ」でかわす' : '追手が光ったら Space でかわす',
  };
  let now = null, until = 0, freeAt = 0, lastT = 1e9, still = 0, blocked = 0, taught = 0, life = 0, grabbed = false, lastPress = -9, shots = 0, shotAt = -9, own = 0, parries = 0, count = {}, log = {}, box = null, chip = null, key = null, chipAt = null, chipUntil = 0, wallAt = [], way = null, turnAt = null, stuckAt = null, stuck = 0, turnT = 0;
  const api = root.skyControlNudge = { CFG, full, known, TEXT, get now() { return now; }, get log() { return { ...log }; }, get chip() { return chip && !chip.hidden ? chip.dataset.kind : null; }, get lit() { return !!key?.classList.contains('on'); }, get turning() { return !!way && !way.hidden; }, get turnAt() { return turnAt && { ...turnAt }; }, tick, hookMiss, wall: () => [...wallAt] };

  const css = document.createElement('style');
  css.textContent = `
#controlNudge{position:absolute;left:50%;top:max(24%,96px);transform:translateX(-50%);z-index:23;pointer-events:none;width:max-content;max-width:90%;padding:10px 22px;border-radius:10px;background:#07131cd9;color:#fff;font:900 clamp(20px,3.2cqw,34px)/1.25 system-ui,sans-serif;text-align:center;text-wrap:balance}
#controlNudge[data-kind=run]{border:2px solid #ff8a6a}
#hookMiss{position:absolute;left:50%;top:36%;transform:translateX(-50%);z-index:23;pointer-events:none;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:8px;background:#07131cd9;color:#f3f8fb;font:700 16px/1.3 system-ui,sans-serif;white-space:nowrap}
#hookMiss svg{width:24px;height:24px;fill:none;stroke:#8fe3ff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;will-change:transform}
#controlNudge[hidden],#hookMiss[hidden],#hookMiss [hidden]{display:none!important}
#turnWay{position:absolute;left:50%;top:max(20%,76px);transform:translateX(-50%);z-index:24;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:6px;width:max-content;max-width:90%;padding:8px 24px 12px;border-radius:12px;background:#07131ce0;border:2px solid #ffd98a;color:#fff;font:900 clamp(20px,3.2cqw,34px)/1.25 system-ui,sans-serif;text-align:center}
#turnWay svg{width:72px;height:72px;fill:#ffc35a;stroke:#2a1604;stroke-width:1.2;stroke-linejoin:round;will-change:transform}
#turnWay[hidden]{display:none!important}
.sky-stop #turnWay,.sky-ease #turnWay,.sky-turn :is(#dawnLine,#hookMiss,#shakeMoment,#blastHint,#wallrunGuide,#escapeRouteHint,#unityTickAward){visibility:hidden}
.sky-ease #controlNudge,.sky-first-night :is(#controlNudge,#hookMiss,#pcJumpKey){visibility:hidden}
#pcJumpKey{position:absolute;right:calc(100% + 10px);top:calc(var(--skill-size,60px) + 8px);width:72px;pointer-events:none;color:#fff;font:700 12px/1 system-ui,sans-serif;text-align:center;text-shadow:0 1px 3px #000;white-space:nowrap}
#pcJumpKey kbd{display:block;box-sizing:border-box;width:72px;margin:4px 0 0;padding:3px 0;border-radius:6px;background:#fff;color:#172332;font:900 16px/1 system-ui,sans-serif;text-shadow:none;box-shadow:0 2px 0 #0009}
#pcJumpKey.on kbd{background:#7ef0ff;box-shadow:0 2px 0 #0009,0 0 0 4px #7ef0ff70,0 0 18px #7ef0ff}
html.touch #pcJumpKey{display:none}
html.touch #tJump.nudge-now{outline:4px solid #ffd98a!important;outline-offset:4px}`;
  document.head.append(css);
  function ui() {
    if (box) return; const app = $('app') || document.body, make = (id, inner = '') => { const e = Object.assign(document.createElement('div'), { id, hidden: true, innerHTML: inner }); e.setAttribute('role', 'status'); app.append(e); return e; };
    box = make('controlNudge'); chip = make('hookMiss', '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V4M5 11l7-7 7 7"/></svg>');
    way = make('turnWay', '<span>行き止まり。こっちへ</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 2.5 11.5H8V23h8V11.5h5.5z"/></svg>');
  }
  function keyHint() {
    if (key || !$('skillDock')) return; key = Object.assign(document.createElement('div'), { id: 'pcJumpKey', innerHTML: '<span>ジャンプ</span><kbd>Space</kbd>' }); $('skillDock').append(key);
  }
  function show(kind, t) {
    if (now === kind) return; ui(); now = kind; if (!kind) { box.hidden = true; $('tJump')?.classList.remove('nudge-now'); return; }
    until = t + (kind === 'dodge' ? CFG.lesson : CFG.show); count[kind] = (count[kind] || 0) + 1; (log[kind] ||= [0, 0])[0]++;
    box.dataset.kind = kind; box.textContent = TEXT[kind](); box.hidden = false; $('tJump')?.classList.toggle('nudge-now', kind !== 'run');
  }
  function stop(t, ok) { if (now && ok) log[now][1]++; if (now === 'dodge') taught = 0; show(null); freeAt = t + (ok ? 1.5 : CFG.gap); still = blocked = 0; }

  // 倒している向き（世界）。何も倒していなければ null
  function push() {
    const g = I(), k = g.keys, i = g.inputState, x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (Math.abs(i.x) > .18 ? i.x : 0), y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (Math.abs(i.y) > .18 ? -i.y : 0);
    return Math.hypot(x, y) > .18 ? [x, y] : null;
  }
  // 倒している先の段差。カメラが自動の操作では、体の向き（yaw）が倒した向きへ回るので、前だけを見る
  function step(dir) {
    const g = I(), c = g.c, p = c.pos, s = Math.sin(c.yaw), k = Math.cos(c.yaw), [x, y] = manual() && !touch() ? dir : [0, 1], l = Math.hypot(x, y) || 1, dx = (k * x - s * y) / l, dz = (-s * x - k * y) / l;
const ray = (h, side = 0) => g.raycast(p.x - dz * side, p.y + h, p.z + dx * side, dx, 0, dz, CFG.reach + (side ? .3 : 0));
    const hit = HEIGHTS.map(h => ray(h)); wallAt = hit.map(h => !!h); if (!climbable(wallAt, HEIGHTS) || [[0, 0], [.3, 0], [-.3, 0], [.3, .3], [-.3, .3]].some(([a, b]) => g.raycast(p.x - dz * a - dx * b, p.y + 1.6, p.z + dx * a - dz * b, 0, 1, 0, 1.3))) return false;   // 頭の上がふさがっている所（溝の底など）も外す
    // 抜けている高さへ体が通るか（左右 0.28 m も）。薄い壁の端に当たっているだけの所も外す。腰より高い段は、上に立つ床が 2.85 m までにあるときだけ（実ゲームで 0.9〜2.8 m は全部上がれた。約 3 m は、止まった所からでは上がれない。窓・薄い壁・軒の下では「跳べ」と出さない）
    const i = wallAt.findIndex((h, n) => n > 0 && !h), h = HEIGHTS[i], far = (hit[i - 1]?.t ?? hit[0].t) + .45; if (ray(h, .28) || ray(h, -.28) || !ray(HEIGHTS[i - 1], .28) || !ray(HEIGHTS[i - 1], -.28)) return false;
    const top = g.raycast(p.x + dx * far, p.y + h, p.z + dz * far, 0, -1, 0, h - .3); wallAt.push(top ? +(h - top.t).toFixed(2) : null); return i === 1 || !!top && h - top.t <= CFG.top && !g.raycast(p.x + dx * far, p.y + h - top.t + .1, p.z + dz * far, 0, 1, 0, 1.6);
  }
  const veteran = () => ['old-town', 'temple'].some(map => root.skyUnlock?.cleared?.(map, 'normal'));
  const busy = () => !!root.skyFirstNight && root.skyFirstNight.stage !== 'off' || !!root.skyFirstNight?.reteach || !!root.skyFirstNight?.frozen || !!root.skyEntry?.coach || !!root.skyFirstRunGuide?.visible || !!root.skyTrickGuide?.shown || !!root.skyStopGuide?.frozen || !!$('alert')?.classList.contains('on') || html.classList.contains('sky-ease') || html.classList.contains('fr-say') || root.skyGuidedMode || root.skyPracticeMode || ['plane', 'glide'].includes(root.skyParaglider?.phase);
  root.addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) lastPress = I()?.z.t ?? -9; }, true);
  document.addEventListener('pointerdown', e => { if (e.target?.closest?.('#tJump')) lastPress = I()?.z.t ?? -9; }, true);

  // ── 行き止まり（12/31）：倒しているのに進めない ──
  // まっすぐ走れる長さ：0.6 m ごとに、体が入る（胸の高さで何にも当たらない）・足の下 0.5 m に床がある所まで
  function runLen(dx, dz) {
    const g = I(), p = g.c.pos, side = .34; let l = 9;
    for (const s of [0, side, -side]) for (const h of [.5, 1.3]) { const hit = g.raycast(p.x - dz * s, p.y + h, p.z + dx * s, dx, 0, dz, 9); if (hit) l = Math.min(l, hit.t - .3); }
    for (let k = .6; k <= l; k += .6) if (!g.raycast(p.x + dx * k, p.y + .5, p.z + dz * k, 0, -1, 0, 1.1)) return k - .6;
    return Math.max(0, l);
  }
  function openWay(dir) {
    const c = I().c, yaw = root.skyFollowCamera?.active ? root.skyFollowCamera.view.yaw : c.yaw, s = Math.sin(yaw), k = Math.cos(yaw), l = Math.hypot(...dir) || 1, push = { x: (k * dir[0] - s * dir[1]) / l, z: (-s * dir[0] - k * dir[1]) / l };
    let foe = null, near = CFG.near; for (const z of I().Jt || []) if (z && !z.dead && !z.remove && z.pos && Math.abs(z.pos.y - c.pos.y) < CFG.level) { const x = z.pos.x - c.pos.x, q = z.pos.z - c.pos.z, d = Math.hypot(x, q); if (d < near && d > .01) { near = d; foe = { x: x / d, z: q / d }; } }
    const ways = []; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, dx = Math.sin(a), dz = Math.cos(a), run = runLen(dx, dz); if (run >= 3) ways.push({ dx, dz, l: run }); }
    return pickWay(ways, push, foe);
  }
  function point() { const yaw = root.skyFollowCamera?.active ? root.skyFollowCamera.view.yaw : I().c.yaw, { dx, dz } = turnAt; way.lastElementChild.style.transform = `rotate(${Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)).toFixed(2)}rad)`; }
  function turnOff() { if (way && !way.hidden) { way.hidden = true; html.classList.remove('sky-turn'); } turnAt = stuckAt = null; stuck = turnT = 0; }
  // dt は実時間（練習の間は、ランの時計が止まっている）。at：Space で越えられる段差の前（その案内が先）
  function turnTick(dir, ground, locked, at, dt) {
    const c = I().c, p = c.pos, N = root.skyFirstNight, stage = N?.stage || 'off', full = dir && Math.hypot(...dir) >= CFG.full;
    if (locked || N?.frozen || N?.slowing || N?.waiting || root.skyStopGuide?.frozen || !['off', 'run', 'chase'].includes(stage) || stage === 'off' && (busy() || veteran()) || !['normal', 'slide'].includes(c.state)) { turnOff(); return; }
    if (turnAt) { turnT += dt; const gone = Math.hypot(p.x - turnAt.x, p.z - turnAt.z); if (gone > 1.2 || turnT > CFG.turnMax) { (log.turn ||= [0, 0])[1] += gone > 1.2 ? 1 : 0; turnOff(); } else point(); return; }
    if (!full || !ground || at) { stuckAt = null; stuck = 0; return; }
    if (!stuckAt || Math.hypot(p.x - stuckAt.x, p.z - stuckAt.z) > CFG.crawl) { stuckAt = { x: p.x, z: p.z }; stuck = 0; return; }
    if ((stuck += dt) < CFG.stuck) return; const w = openWay(dir); if (!w) { stuck = 0; return; }   // どこへも走れない所では、うそを言わない
    ui(); if (now) show(null); turnAt = { ...w, x: p.x, z: p.z }; turnT = 0; way.hidden = false; html.classList.add('sky-turn'); (log.turn ||= [0, 0])[0]++; point();
  }

  function reset(c, st) { turnOff(); still = blocked = taught = freeAt = 0; count = {}; log = {}; life = c.life; grabbed = false; lastPress = shotAt = -9; shots = st.shots || 0; own = (st.jumps || 0) - (st.gapAuto || 0); parries = root.skyParry?.stats?.parries || 0; chipUntil = 0; if (chip) chip.hidden = true; if (now) show(null); }
  function tick() {
    const game = G(), g = I(); if (!game || !g) return; keyHint();
    if (game.mode !== 'play' || game.GAME.over) { if (now) show(null); if (chip) chip.hidden = true; turnOff(); lastT = game.mode === 'menu' || game.GAME.over ? 1e9 : lastT; key?.classList.remove('on'); return; }
    const c = g.c, st = game.stats, t = g.z.t, dt = Math.max(0, t - lastT); if (t < lastT - .05) reset(c, st); lastT = t;
    if (chip && !chip.hidden) { if (t >= chipUntil) chip.hidden = true; else aim(); }
    const dir = push(), speed = Math.hypot(c.vel.x, c.vel.z), ground = c.onGround && c.state === 'normal', locked = !!root.skyBite?.locked;
    // 押しどき：スマホのジャンプボタンの光と同じ時刻＋かわしの合図＋段差
    const at = ground && dir && speed < CFG.slow && step(dir), b = $('tJump')?.classList, cue = root.skyParry?.shown;
    if (key) key.classList.toggle('on', !!(at || b?.contains('gap-ready') || b?.contains('line-now') || cue === 'orange' || cue === 'red' || cue === 'one'));
    if (!full) return;
    turnTick(dir, ground, locked, at, .1 /* tick は 0.1 秒ごと */); if (turnAt) return;
    // できるようになったか（この端末に覚える）
    const jumps = (st.jumps || 0) - (st.gapAuto || 0), par = root.skyParry?.stats?.parries || 0;
    if (jumps > own) { if ((known.jumps || 0) < CFG.jumps) { known.jumps = Math.min(CFG.jumps, (known.jumps || 0) + jumps - own); save(); } own = jumps; if (now === 'jump') stop(t, true); }
    if (par > parries) { parries = par; if (!known.parry) { known.parry = 1; save(); } if (now === 'dodge') stop(t, true); }
    if ((st.shots || 0) > shots) { shots = st.shots; shotAt = t; }
    // つかまれた：その前の 1.2 秒に押していなければ、離れた後に 1 行
    if (locked && !grabbed) { grabbed = true; if (t - lastPress > 1.2) taught = -1; } else if (!locked && grabbed) { grabbed = false; if (taught < 0) taught = 1; }
    let near = 99; for (const z of g.Jt || []) if (z && !z.dead && !z.remove && z.pos && Math.abs(z.pos.y - c.pos.y) < CFG.level) near = Math.min(near, Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z));
    const idle = ground && !locked && !dir && speed < CFG.slow && t - shotAt > 2 && (root.skySniper?.state || 'off') === 'off';
    still = idle ? still + dt : 0; blocked = at && !locked ? blocked + dt : 0;
    if (now) {
      if (locked || busy()) { stop(t, false); return; }
      if (now === 'run' && dir && speed > 3) stop(t, true); else if (t >= until) stop(t, false);
      return;
    }
    if (t < 1 || t < freeAt || locked || busy() || veteran()) return;
    const kind = choose({ still, near, steering: !!dir, blocked, taught: taught > 0 }, known);
    if (kind && (count[kind] || 0) < CFG.perRun) show(kind, t);
  }

  // Q の空振り（本編の W_ が、掛ける先が無いときに呼ぶ）
  function hookMiss() {
    const g = I(); if (!g || root.skyGuidedMode || root.skyPracticeMode || touch() || root.skyBite?.locked || root.skyTownLine?.holds?.() || ['hook', 'ledge'].includes(g.c.state)) return;
    ui(); const wait = g.c.hookCD > 0; let best = null, least = CFG.far;
    if (!wait) for (const a of g.us || []) { const d = Math.hypot(a[0] - g.c.pos.x, a[1] - g.c.pos.y, a[2] - g.c.pos.z); if (d >= 4 && d < least) { least = d; best = a; } }
    chipAt = best; chip.dataset.kind = wait ? 'wait' : best ? 'way' : 'none'; chip.firstElementChild.textContent = wait ? 'フックは準備中' : best ? '届くフックなし · 近いのはこの方向' : '届くフックなし';
    chip.lastElementChild.toggleAttribute('hidden', !best); chip.hidden = false; chipUntil = g.z.t + CFG.hook; log.hook = (log.hook || 0) + 1; aim();
  }
  function aim() {
    if (!chipAt) return; const g = I(), p = g.c.pos, yaw = root.skyFollowCamera?.active ? root.skyFollowCamera.view.yaw : g.c.yaw, dx = chipAt[0] - p.x, dz = chipAt[2] - p.z;
    chip.lastElementChild.style.transform = `rotate(${Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)).toFixed(2)}rad)`;
  }
  setInterval(tick, 100);
  // プレイ記録：どの案内が何回出て、何回できたか
  const wait = setInterval(() => { const perf = root.skyPerfTrace; if (typeof perf?.snapshot !== 'function') return; clearInterval(wait); const was = perf.snapshot.bind(perf); perf.snapshot = () => { const v = was(); return v && typeof v === 'object' && Object.keys(log).length ? { ...v, nudge: { ...log } } : v; }; }, 300);
})(typeof window === 'undefined' ? globalThis : window);
