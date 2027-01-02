// 練習 → 本番の落差を埋める：イージーで、覚えた技の所に来たら、技ごとに 1 回だけゆっくりにする（2026-12-29、docs/FIRST_NIGHT_2026-12-28.md の 13 章）。?ease=0 で前（RULE）。
// 本人「動線としては十分なの？」→ 練習では輪で待ってくれるのに、本番では何も待たない → 「進めて」。
//   ・まだどのマップでもイージー（以上）を逃げ切っていない人の、イージーの本番だけ。逃げ切ったら出ない。
//   ・止めない。世界全体（人・追手・2 分の時計）を同じ倍率で遅くする＝合図の長さも、技の決まりも、点も同じ。押したら、または LAST 秒で、すぐ元の速さ。
//   ・1 つの技につき、1 ランに 1 回。1 度できた技は、もうゆっくりにしない（端末に覚える）。
//   ・言葉は練習と同じ物（訳も同じ）。足した当たり・床・無敵は無い。
//   自動操作のブラウザ（検査・測定の道具）では何もしない。確かめるときは ?ease=1。
(root => {
  const RULE = Object.freeze({ slow: .35, last: 1.2, lead: 3, gap: 1.2, see: .13, look: .07, check: .9, short: .2 });   // 倍率・1 回の長さ（実時間）・ラン開始から・次の 1 回まで（ランの秒。道の輪どうしは続けて）・合図が出てからゆっくりにするまで・乗り越えを探す間隔・できたかを見る間（ランの秒）・これより短く消えた合図は 1 回に数えない（実時間）
  // 今出ている合図から、ゆっくりにする技を 1 つ選ぶ。seen：{ 技の名前: 真偽 }、known：できた技、used：このランで済んだ技。噛まれる方（かわし）が先
  const ORDER = ['kick', 'dodge', 'line', 'wall', 'gap', 'vault'], kindOf = id => id.split(':')[0];
  function choose(seen, known, used) { return seen.filter(id => !known[id] && !used.has(id)).sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)))[0] || null; }
  const WORDS = { dodge: '<i>光った！</i> 今、ジャンプ！', kick: '<i>蹴る！</i> 今、ジャンプ！', gap: '<i>跳び移る</i> 今、ジャンプ！', vault: '<i>乗り越える</i> 今、ジャンプ！', line: '<i>輪が出た</i> 今、ジャンプ！', wall: '<i>輪が出た</i> 今、ジャンプ！' };
  const api = { RULE, ORDER, WORDS, choose, kindOf };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const asked = new URLSearchParams(location.search).get('ease'), here = !root.SKY_CANYON_MAP || root.SKY_TEMPLE_MAP;
  const on = asked !== '0' && here && !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && (asked === '1' || root.navigator?.webdriver !== true);
  const S = root.skyFirstEase = { ...api, on, now: null, log: [], known: {}, used: new Set() }; if (!on) return;
  const KEY = 'gunrun-first-ease-v1'; try { S.known = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* storage unavailable */ }
  const G = () => root.__game, I = () => root.__skyInternals, Y = () => root.skyParry, V = () => root.skyFlowVault, L = () => root.skyTownLine, M = () => root.skyLineMoves, W = () => root.skyWallKicks;
  let left = 0, spent = 0, lastT = 1e9, freeAt = 0, lookT = 0, over = null, judge = null, box = null, eligible = false;
  const STOPS = { dodge: 'move:dodge', kick: 'move:strike', gap: 'move:gap-hop', vault: 'move:vault-over' };   // 初めては画面を止めて押してもらう（stop-guide.js）ので、ここは練習で決めた 4 つだけ
  const novice = () => { const c = root.skyChallenge; return c?.id === 'easy' && !c.debug && !['old-town', 'temple'].some(map => root.skyUnlock?.cleared?.(map, 'easy')) && !root.skyHumanView?.firstPersonRun; };
  // 押せば本当に技が出るときだけ。かわし：合図が出て 0.13 秒から（parry.js は 0.12 秒より前の押しを数えない。先にゆっくりにすると、見てすぐ押した人が「早すぎ」になった）・行き先があるとき
  function cues(dt) {
    const out = [], c = I().c, p = Y(), q = p?.cue, w = p?.wind, ground = c.onGround && ['normal', 'slide'].includes(c.state);
    if (ground && q && !q.hit && I().ceRef() - q.start >= RULE.see && w?.z && ['orange', 'red', 'one'].includes(p.shown) && root.skyAutoDodge?.preview?.(w.z)) out.push(root.skyStrike?.charges > 0 && !w.z.boss ? 'kick' : 'dodge');
    if (L()?.ready) out.push('line:' + (M()?.ready && M().next?.() || (L().canDive?.() ? 'dive' : 'far')));
    if (W()?.ready && !root.skyTrickGuide?.owns) out.push('wall');   // 縮む輪の技は、技ごとの案内（trick-guide.js）が受け持つ
   
    if (ground && !out.length && Math.hypot(c.vel.x, c.vel.z) > 4.5) {   // 走っている人だけ（縁で立ち止まっている人には出さない）
      if (V()?.ready) out.push('gap');
      else if ((lookT -= dt) <= 0) { lookT = RULE.look; const v = V()?.look?.(); over = v && !v.why ? 'vault' : null; if (over) out.push(over); } else if (over) out.push(over);
    } else over = null;
    return out;
  }
  // できたか：技の回数が増えたか
  const count = id => { const st = G().stats, k = kindOf(id), sum = o => Object.entries(o || {}).reduce((n, [key, v]) => key === 'caught' || typeof v !== 'number' ? n : n + v, 0); return k === 'dodge' || k === 'kick' ? Y()?.stats?.parries || 0 : k === 'gap' ? st.gapTricks || 0 : k === 'vault' ? st.leaps || 0 : k === 'wall' ? sum(W()?.stats) : sum(M()?.stats) + (L()?.flight ? 1 : 0) + (L()?.ride ? 1 : 0); };
  // 道の技は、前の技の間に押しておける（queued）。覚えられた時点で「できた」
  const done = j => count(j.id) > j.base || kindOf(j.id) === 'line' && (M()?.queued === j.id.slice(5) || j.id === 'line:far' && L()?.want) || j.id === 'wall' && !!W()?.queued;
  function show(id) {
    if (!id) { if (box && !box.hidden) { box.hidden = true; document.documentElement.classList.remove('sky-ease'); } return; }
    if (!box) {
      const css = document.createElement('style'); css.textContent = `
#firstEase{position:absolute;inset:0;z-index:23;pointer-events:none}#firstEase[hidden]{display:none}
#firstEase b{position:absolute;left:50%;top:max(24%,92px);transform:translateX(-50%);width:max-content;max-width:90%;text-align:center;text-wrap:balance;color:#fff;font:900 clamp(26px,4.4cqw,46px)/1.15 system-ui,sans-serif;text-shadow:0 2px 12px #1a0f05,0 0 3px #1a0f05}
#firstEase i{font-style:normal;color:var(--cue,#ffc35a)}
#firstEase kbd{position:absolute;left:50%;bottom:18%;transform:translateX(-50%);min-width:200px;padding:10px 24px;border:2px solid #fff;border-bottom-width:6px;border-radius:10px;background:#07131cd9;color:#fff;font:800 20px/1.2 system-ui,sans-serif;text-align:center}
.sky-ease :is(#firstNightSay,#shakeMoment,#blastHint,#alert){visibility:hidden}
.sky-ease #tJump{outline:4px solid #ffd98a!important;outline-offset:4px}`;
      document.head.append(css); box = Object.assign(document.createElement('div'), { id: 'firstEase', hidden: true }); box.setAttribute('role', 'status'); (document.getElementById('app') || document.body).append(box);
    }
    box.style.setProperty('--cue', ['dodge', 'kick'].includes(kindOf(id)) ? Y()?.shown === 'red' ? '#ff6a55' : '#ffa53c' : '#ffc35a');
    box.innerHTML = `<b>${WORDS[kindOf(id)]}</b>${root.skyFollowCamera?.touchDevice ? '' : '<kbd>Space</kbd>'}`; box.hidden = false; document.documentElement.classList.add('sky-ease');
  }
  const learned = id => { S.known[id] = 1; try { localStorage.setItem(KEY, JSON.stringify(S.known)); } catch { /* storage unavailable */ } };
  const live = () => { const g = G(); return !!g && !!I() && g.mode === 'play' && !g.GAME.over && !(root.skyFirstNight && root.skyFirstNight.stage !== 'off') && !root.skyFirstNight?.frozen && !['plane', 'glide'].includes(root.skyParaglider?.phase); };
  function stop(t) { const id = S.now; if (!id) return; if (spent < RULE.short && judge && !done(judge)) { S.used.delete(id); S.log.pop(); judge = null; } S.now = null; freeAt = t + (kindOf(id) === 'line' ? .1 : RULE.gap); show(null); }   // 一瞬で消えた合図は、数えない
  // 本編の 1 コマごと（倍率を聞かれたとき）。dt は実時間。返り値＝この技のための倍率
  function step(dt) {
    if (!live()) { if (S.now) { S.now = null; judge = null; show(null); } return 1; }
    const t = I().z.t; if (t < lastT - .5) { S.used = new Set(); S.log = []; S.now = null; judge = null; freeAt = 0; show(null); eligible = novice(); } lastT = t;
    if (!eligible) return 1;
    if (judge && done(judge)) { learned(judge.id); judge.row.ok = true; judge = null; if (S.now) stop(t); }
    else if (judge && !S.now && t - judge.t > RULE.check) judge = null;
    if (t < RULE.lead || root.skyBite?.locked || root.skyFirstNight?.reteach || root.skyFirstRunGuide?.visible) { if (S.now) stop(t); return 1; }
    const seen = cues(dt);
    if (S.now) { spent += dt; if (spent >= RULE.last || !seen.includes(S.now) || I().c.jumpBuf > 0) { stop(t); return 1; } return RULE.slow; }
    if (t < freeAt || judge) return 1; const G2 = root.skyStopGuide, id = choose(G2?.on ? seen.filter(q => STOPS[kindOf(q)] && G2.isKnown(STOPS[kindOf(q)])) : seen, S.known, S.used); if (!id) return 1;
    S.now = id; S.used.add(id); spent = 0; const row = { id, t: +t.toFixed(1), ok: false }; S.log.push(row); judge = { id, base: count(id), t, row }; show(id); return RULE.slow;
  }
  S.step = step;
  // 時間の倍率に重ねる（かわし・覗いた間のスローとは掛け合わせず、遅い方だけ）。後から来る差し替えは、内側へ渡す
  const old = Object.getOwnPropertyDescriptor(root, 'skyTimeScale'); let base = old && 'value' in old ? old.value : null;
  const mine = dt => { const f = old?.get ? old.get.call(root) : base, k = typeof f === 'function' ? f(dt) : 1; return Math.min(k, step(dt)); };
  Object.defineProperty(root, 'skyTimeScale', { configurable: true, get: () => mine, set: v => { if (v === mine) return; if (old?.set) old.set.call(root, v); else base = v; } });
  // プレイ記録：どの技をゆっくりにして、できたか
  const wait = setInterval(() => { const perf = root.skyPerfTrace; if (typeof perf?.snapshot !== 'function') return; clearInterval(wait); const was = perf.snapshot.bind(perf); perf.snapshot = () => { const v = was(); return v && typeof v === 'object' && S.log.length ? { ...v, ease: S.log.map(r => r.id + (r.ok ? '+' : '-')).slice(0, 16) } : v; }; }, 300);
})(typeof window === 'undefined' ? globalThis : window);
