// 初見の人が本番に着くまでの道（2026-12-23、docs/ENTRY_STEP_2026-12-23.md）。初回カードを押した後の行き先だけを決める。
//   既定は direct（12/23 本人「直行に切り替える」）。
//   ?entry=0      前の形：操作を選ぶ → 操作の図 → 入門 20 段 → 完了カード → 本番イージー
//   ?entry=direct ページを移らずにそのまま本番イージー。操作は、機上・滑空の間（時計は止まっている）と最初の数秒に 1 行ずつ
//   ?entry=short  短い入門：操作の図 → 進む・越える・跳ぶ・よじ登る・赤でかわす の 1 本道 → 自動で本番イージー
//   ?entry=exit   入門は 20 段のまま。操作を選ぶ画面を省き、「練習を終えて本番へ」を最初の段から出す
// 案内だけで、本番の決まり・点・ランキングの版には触らない（rule-flags.js の LOOK）。
(root => {
  const DEFAULT = 'direct', MODES = ['0', 'direct', 'short', 'exit'];
  const asked = new URLSearchParams(location.search).get('entry');
  const mode = MODES.includes(asked) ? asked : DEFAULT;
  const $ = id => document.getElementById(id);
  const entry = root.skyEntry = { mode, coach: null, guide() { entry.coach ||= createCoach(); }, started: false,   // started：このページで初回カードから本番を始めた
    // 初回カードのボタン（人のクリックの中で呼ばれる＝音とマウスの固定の許可が取れる）。true＝ここで本番を始めた。
    start() {
      if (mode !== 'direct') return false;
      const select = $('challengeDifficulty'), button = $('bStart');
      if (!select || !button || button.disabled) return false;
      if (select.value !== 'easy') { select.value = 'easy'; select.dispatchEvent(new Event('change', { bubbles: true })); }
      entry.started = true; root.skyFirstNight?.arm?.();   // 12/29 初めての人は、練習の 1 周から（first-night.js、?firstNight=0 で前）
      button.click(); if (!root.skyFirstNight?.spot) entry.guide(); return true;
    },
  };

  // 本番の中の 1 行。止めない・1 つずつ・できたら消える。順番：進む → 跳ぶ → かわす（→ 止まらず越える。vault-switch.js）。
  function createCoach() {
    const touch = !!root.skyFollowCamera?.touchDevice, manual = root.skyFollowCamera?.manualLook !== false;
    const el = document.createElement('div'); el.id = 'entryCoach'; el.setAttribute('role', 'status'); el.hidden = true; ($('app') || document.body).append(el);
    const STEPS = [
      // 12/24：動くまで出し続ける（max なし）。前は飛行機・滑空の間に出て、滑空で 8 m 進んだだけで「できた」になり、降りた後は一度も出なかった。
      { id: 'move', text: touch ? '左側をなぞって進む' : manual ? 'W A S D で進む・マウスで向きを変える' : 'W で進む・A D で曲がる', max: Infinity },
      { id: 'jump', get text() { return root.skyGapAuto?.on ? touch ? '段差は「ジャンプ」、すき間は走るだけ' : '段差は Space でジャンプ、すき間は走るだけ' : touch ? '段差・すき間は「ジャンプ」' : '段差・すき間は Space でジャンプ'; }, max: 12 },   // 12/25 走るだけの跳び（gap-auto.js）が既定
      { id: 'dodge', text: touch ? '追手が赤く光ったら「ジャンプ」でかわす' : '追手が赤く光ったら Space でかわす', max: 9 },
    ];
    if (root.SKY_VAULT?.on) STEPS.push({ id: 'leap', text: touch ? '段差の手前で「ジャンプ」、止まらず越える' : '段差の手前で Space、止まらず越える', max: 9 });
    if (root.SKY_VAULT?.gap && root.SKY_VAULT?.auto) STEPS.push({ id: 'gap', text: touch ? 'すき間の手前で「ジャンプ」、速く渡る' : 'すき間の手前で Space、速く渡る', max: 9 });   // 12/24 走るだけの跳びが 3 回出た後に（gap-auto.js）
    let step = 0, shown = 0, moved = 0, last = null, base = null, landed = false, done = [];
    let said = ''; const say = text => { const hide = !text; if (el.hidden !== hide) el.hidden = hide; if (text && said !== text) el.textContent = said = text; };   // 訳で書き換わった文を毎回戻さない
    const stop = () => { clearInterval(timer); el.remove(); root.skyFoundation?.entry?.('run-' + api.stage); entry.coach = null; };
    const next = ok => { done.push(STEPS[step].id + (ok ? '' : '-')); step++; shown = 0; say(''); if (step >= STEPS.length) stop(); };
    // 進む操作をしているか（エンジンの読み方と同じ：キーか、18% より倒したスティック）。12/24：噛まれるたびに 1 m ほど押されるので、動いた距離だけで見ると、
    // 進み方が分からず立ったままの人が 4 回噛まれた所で「できた」になり、いちばん要る 1 行が消えていた。
    const steering = () => { const I = root.__skyInternals, k = I?.keys || {}, t = I?.inputState || {}; return Math.hypot(t.x || 0, t.y || 0) > .18 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some(q => k[q]); };
    function tick() {
      const g = root.__game; if (!g) return;
      if (g.mode === 'over' || g.mode === 'menu' && shown) { stop(); return; }
      if (g.mode !== 'play' || root.skyFirstRunGuide?.visible) { say(''); return; }
      const c = g.P, s = g.stats, t = g.GAME.t;
      if (t < .5) { say(''); return; }                             // 降り立つまで待つ（機上・滑空の操作は paraglider-opening.js が 1 行出す）
      landed = true; base ||= { jumps: (s.jumps || 0) - (s.gapAuto || 0), mantles: s.mantles || 0, vaults: s.vaults || 0, parries: root.skyParry?.stats?.parries || 0, leaps: s.leaps || 0, tricks: s.gapTricks || 0 };
      if (last && steering()) moved += Math.min(1.5, Math.hypot(c.pos.x - last.x, c.pos.z - last.z)); last = { x: c.pos.x, z: c.pos.z };   // 自分で動かしている間だけ
      const S = STEPS[step], near = g.zombies.some(z => !z.dead && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 7 && Math.abs(z.pos.y - c.pos.y) < 2.5);
      if (S.id === 'dodge' && !near) { say(''); return; }            // 追手が来たときだけ
      if (S.id === 'leap' && (s.leaps || 0) > base.leaps) { next(true); return; }   // もうできている人には出さない
      if (S.id === 'gap' && (s.gapTricks || 0) > base.tricks) { next(true); return; }
      if (S.id === 'gap' && (near || (s.gapAuto || 0) < 3)) { say(''); return; }
      if (S.id === 'leap' && near) { say(''); return; }             // 追手がそばにいる間は、かわしが先
      say(S.text); shown += .1;
      if (S.id === 'move' && moved > 4 && shown > 1.5) next(true);
      else if (S.id === 'jump' && ((s.jumps || 0) - (s.gapAuto || 0) > base.jumps /* 自分で押した分だけ */ || (s.mantles || 0) > base.mantles) && shown > 1.5) next(true);
      else if (S.id === 'dodge' && (root.skyParry?.stats?.parries || 0) > base.parries) next(true);
      else if (shown > S.max) next(false);
    }
    const timer = setInterval(tick, 100);
    const api = { get step() { return STEPS[step]?.id || null; }, get text() { return el.hidden ? '' : el.textContent; }, get done() { return [...done]; },
      // 記録用（foundation-runtime.js）：どの操作までできたか。1＝できた・0＝出したができなかった・x＝まだ。'air'＝降り立つ前
      get stage() { return landed ? STEPS.map((S, i) => S.id[0] + (i >= done.length ? 'x' : done[i].endsWith('-') ? '0' : '1')).join('-') : 'air'; }, stop };
    return api;
  }
})(window);
