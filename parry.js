// 何をしたら「かわした」ことになるか（2026-12-07 夜 3、試作。docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）。
// 本人「かわしてる感覚が持てない。たまたま免れたらいいなの感覚でジャンプ連打してるだけの人が増えそう。
//       ゾンビと当たった時に反動ジャンプ可能にしていいのかも考えもの」。
// 今の作りは、かわしの入口が 4 つあって、どれも「相手の動きを見て押す」ことを求めていなかった（測った数字は設計書 21.1）：
//   1. 自動のかわし（押さなくても出る）  2. 地面からの踏み台（追手が前にいれば、いつ押しても跳ねて噛みつきが消える）
//   3. 空中キック（空中で押すと、1.8 m 以内の前の追手を蹴ってよろけさせ、自分は跳ね返る。続けて出せる）
//   4. ふつうのジャンプ（たまたま 1.25 m 以上浮いている瞬間に噛まれると外れる。低く浮いている間は自動のかわしも出ない）
// この試作は、判定を 1 つに揃える：**追手の噛みつきの構え（0.3 s）の間に、床の上でジャンプを押したか。**
//   合わせて押した  → かわしの技（auto-dodge.js が今までどおり選ぶ。クールダウンなし・よろけと余裕は今の強さ・スロー）
//   構えの外で押した → ふつうのジャンプ（地面から追手を踏み台にしない・空中で追手を蹴って跳ね返らない＝噛みつきは取り消されない。
//                     床から跳んだ高さでは噛みつきは外れない＝「たまたま高く浮いていて免れた」を無くす）
//   連打            → 前の押しから lock 秒以内の押しは「合わせた」にならない（1 回のジャンプは約 0.72 s 空中にいる）
//   押さなかった    → 自動のかわし（クールダウンは今までどおり。弱い＝よろけが autoCut 秒短い・スローなし）
// 構えの合図：構えに入った追手の位置（画面の外なら、その向きの縁）に白い輪が出て、噛みつきの瞬間に縮み切る。短い音。
// 既定は無効。`?parry=1`、または確認用の入口 `?dodgeDemo=1` の欄「判定」・キー 9。`?parryWindup=0.45` で構えの長さを試せる（試作の間だけ）。
// エンジンの入口は 2 か所（3 ページ同じ）：床からのジャンプ Kf → groundJump()、空中キック ah → 判定が有効なら出さない。
// 入れていない物：上から頭に降りたときの踏み台（今も無い。足すと 3.2 m より高い屋根へ届くので、地図の決まりと一緒に別に確かめる）。
// 遊びの決まりを変えるので、既定にするときはランキングの版を上げる（本人の判断）。
export const PARRY = Object.freeze({
  reach: 2.2,     // 構えている追手までの水平の距離の上限（m。噛みつきが届くのは 1.3 m、構えの間に追手は約 2.3 m 進む）
  height: 1.25,   // 高さの差の上限（m。エンジンの噛みつきと同じ）
  fresh: .06,     // 押してからこの秒数（ゲームの時計）以内に、床の上で受け付けた入力だけ（空中で押して着地を待った入力は数えない）
  lock: .8,       // 前の押しからこの秒数以内の押しは「合わせた」にならない（連打よけ。ジャンプ 1 回の滞空 0.72 s より長く）
  hop: 1.6,       // 床から跳んだだけの高さ（m）。この高さまでは、跳ぶ前の床の高さで噛みつきが届くかを決める
  hopTime: 1,     // 床を離れてからこの秒数まで
  autoCut: .7,    // 押さずに出た自動のかわし：周りのよろけをこの秒数だけ短くする（今の「技の時間＋1.7 s」→「＋1.0 s」）
  cueRange: 3.2,  // この距離（m）より遠い構えには合図を出さない
  windup: .3,     // エンジンの構えの長さ（s。読むだけ）
  windupMax: .6,  // ?parryWindup の上限
});

// 構えに入っている追手のうち、いちばん早く噛む 1 体。zombies: { pos, atkT, dead, stalker, act }。player: { x, y, z }。
export function windupNear(zombies, player, reach = PARRY.reach) {
  let best = null;
  for (const z of zombies || []) {
    // biteHold・長い atkT：噛んだ後に組み付いている間（bite-shove.js が噛む動きを流し続ける）は構えではない。
    if (!z || z.dead || z.stalker || z.act || z.biteHold || !z.pos || !(z.atkT > 0) || z.atkT > PARRY.windupMax + .05) continue;
    if (Math.abs(z.pos.y - player.y) >= PARRY.height || Math.hypot(z.pos.x - player.x, z.pos.z - player.z) >= reach) continue;
    if (!best || z.atkT < best.atkT) best = z;
  }
  return best;
}

// 床からのジャンプが受け付けられる瞬間に呼ぶ。now：ゲームの時計。press・prev：直近とその前の押した時刻。
// 返り値 { ok, attacker } か { ok: false, why }。why：safe（無敵の間）／buffered（押してから間が空いた）／state／mash（連打）／timing（構えの外）。
export function judge({ now, press, prev, onGround, state, zombies, player, safe }) {
  if (safe) return { ok: false, why: 'safe' };   // 無敵の間（噛まれた直後・技の直後）は噛まれないので、ふつうのジャンプ
  if (!(now - press <= PARRY.fresh + 1e-6) || now < press - 1e-6) return { ok: false, why: 'buffered' };
  if (!onGround || (state !== 'normal' && state !== 'slide')) return { ok: false, why: 'state' };
  if (press - prev < PARRY.lock - 1e-6) return { ok: false, why: 'mash' };
  const attacker = windupNear(zombies, player);
  return attacker ? { ok: true, attacker } : { ok: false, why: 'timing' };
}

// 合図の輪の大きさ 0..1（1＝構えの始まり、0＝噛みつきの瞬間）。
export const cueLevel = (atkT, length) => Math.max(0, Math.min(1, atkT / Math.max(.05, length)));

if (typeof window !== 'undefined' && !window.skyParry) {
  const query = new URLSearchParams(location.search);
  let on = query.get('parry') === '1';
  const asked = parseFloat(query.get('parryWindup'));
  let windup = Number.isFinite(asked) ? Math.max(PARRY.windup, Math.min(PARRY.windupMax, asked)) : PARRY.windup;
  const sky = () => window.__skyInternals, ce = () => sky()?.ceRef?.() ?? 0;
  const fresh = () => ({ parries: 0, timing: 0, mash: 0, buffered: 0, state: 0, safe: 0, blocked: 0, cues: 0, windups: 0 });
  let stats = fresh(), press = -9, prev = -9, last = null, lastCe = 0;
  let hop = null, groundY = 0, jumps = -1;
  let seen = new WeakMap(), cued = new WeakMap(), cue = null, el = null, hud = null, w = 0, h = 0, sizeDirty = true, proj = null, dir = null;

  // 押した時刻（ゲームの時計）。エンジンのキー・ボタンの処理と同じ出来事を聞く（プログラムが入れたジャンプは数えない）。
  const pressed = () => { if (sky()?.modeRef?.() !== 'play') return; prev = press; press = ce(); };
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) pressed(); }, true);
  document.addEventListener('pointerdown', e => { if (e.target?.closest?.('#tJump')) pressed(); }, true);

  function tone(list) {
    const g = sky(), ctx = g?.Ut?.ctx;
    if (!ctx || !g.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f0, f1, a, d, type] of list) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
      gn.gain.setValueAtTime(1e-4, t); gn.gain.exponentialRampToValueAtTime(a, t + .008); gn.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(gn); gn.connect(g.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  function ensureCue() {
    if (el || !(hud = document.getElementById('hud'))) return el;
    const style = document.createElement('style');
    style.textContent = `#parryCue{position:absolute;left:0;top:0;width:150px;height:150px;margin:0;pointer-events:none;z-index:6;border-radius:50%;
      box-sizing:border-box;border:4px solid rgba(255,255,255,.95);box-shadow:0 0 0 2px rgba(10,16,28,.55),inset 0 0 0 2px rgba(10,16,28,.55);will-change:transform,opacity}
      #parryCue[hidden]{display:none}
      #parryCue.hit{border-color:#fff;border-width:7px;box-shadow:0 0 22px 6px rgba(255,255,255,.75);transition:transform .22s ease-out,opacity .22s ease-out}`;
    document.head.append(style);
    el = document.createElement('div'); el.id = 'parryCue'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
    hud.append(el);
    try { new ResizeObserver(() => { sizeDirty = true; }).observe(hud); } catch {}
    addEventListener('resize', () => { sizeDirty = true; });
    return el;
  }
  // 追手の胸の位置を画面の点にする。画面の外なら、その向きの縁。
  function screenAt(g, z) {
    const Se = g.Se, c = g.c;
    if (!proj) { proj = c.pos.clone(); dir = c.pos.clone(); }
    if (sizeDirty || !w) { w = hud.clientWidth; h = hud.clientHeight; sizeDirty = false; }
    proj.set(z.pos.x, z.pos.y + (z.dog ? .5 : 1.2), z.pos.z).project(Se);
    if (proj.z < 1 && Math.abs(proj.x) < .9 && Math.abs(proj.y) < .82) return [(proj.x * .5 + .5) * w, (-proj.y * .5 + .5) * h];
    const f = Se.getWorldDirection(dir), fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl;
    const dx = z.pos.x - Se.position.x, dz = z.pos.z - Se.position.z;
    let vx = dx * -fz + dz * fx, vy = -(dx * fx + dz * fz); const len = Math.hypot(vx, vy);
    if (len < 1e-4) { vx = 0; vy = 1; } else { vx /= len; vy /= len; }
    const hx = w / 2 - 90, hy = h / 2 - (vy > 0 ? 150 : 96), t = Math.min(vx ? hx / Math.abs(vx) : Infinity, vy ? hy / Math.abs(vy) : Infinity);
    return [w / 2 + vx * t, h / 2 + vy * t];
  }
  function paintCue(g) {
    if (!cue) { if (el && !el.hidden && !el.classList.contains('hit')) el.hidden = true; return; }
    if (!ensureCue()) return;
    const z = cue.z, gone = !(z.atkT > 0) || z.dead || z.biteHold;
    if (gone && !cue.hit) { cue = null; el.hidden = true; return; }
    if (cue.hit) { if (ce() - cue.hitAt > .25) { cue = null; el.hidden = true; el.classList.remove('hit'); } return; }
    const [x, y] = screenAt(g, z), k = cueLevel(z.atkT, cue.length), scale = .3 + .7 * k;
    const text = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%) scale(${scale.toFixed(2)})`;
    if (el._at !== text) { el._at = text; el.style.transform = text; }
    if (el.hidden) { el.classList.remove('hit'); el.style.opacity = '1'; el.hidden = false; }
  }
  function hitCue() {
    if (!cue || !el) return;
    cue.hit = true; cue.hitAt = ce();
    el.classList.add('hit'); el._at = null;
    el.style.transform = el.style.transform.replace(/scale\([^)]*\)/, 'scale(1.25)'); el.style.opacity = '0';
  }

  // 床から跳んだだけでは噛みつきは外れない：追手の「届くか」（エンジンの touching：水平の距離と、高さの差 1.25 m 未満）を、
  // ふつうのジャンプの間だけ、跳ぶ前の床の高さで確かめ直す。ほかの条件（見失い・分身・無敵・縁をつかんでいる）はエンジンのまま。
  // 段の上へ跳び乗った・樽やジャンプ台で飛んだ・綱やフックのときは今までどおり（hop m より高い・ふつうのジャンプではない）。
  function installReach() {
    const Z = window.__game?.Zombie?.prototype;
    if (!Z || Z.__parryReach || typeof Z.touching !== 'function') return;
    const touching = Z.touching;
    Z.__parryReach = true;
    Z.touching = function (t) {
      if (touching.call(this, t)) return true;
      const c = sky()?.c;
      if (!on || !hop || !c || c.onGround || c.state !== 'normal' || window.skyAutoDodge?.flying) return false;
      const y = c.pos.y;
      if (y - hop.y < 0 || y - hop.y > PARRY.hop || ce() - hop.at > PARRY.hopTime) return false;
      c.pos.y = hop.y;
      const hit = touching.call(this, t);
      c.pos.y = y;
      if (hit) stats.hopHits = (stats.hopHits || 0) + 1;
      return hit;
    };
  }

  // 毎回のプレイヤーの更新の始めに auto-dodge.js が呼ぶ（床からのジャンプの判定より前）。
  function tick() {
    const g = sky(), c = g?.c;
    if (!on || !c || !g.Jt || g.modeRef?.() !== 'play') { if (cue) { cue = null; if (el) el.hidden = true; } hop = null; return; }
    const now = ce();
    if (now < lastCe - .5) { press = prev = -9; seen = new WeakMap(); stats = fresh(); hop = null; jumps = -1; } // 時計が巻き戻った＝新しいラン
    lastCe = now;
    installReach();
    // ふつうのジャンプ（エンジンの跳んだ回数が増えた）の間だけ、跳ぶ前の床の高さを覚える。
    const n = window.__game?.stats?.jumps || 0;
    if (c.onGround) { groundY = c.pos.y; hop = null; }
    else if (n !== jumps && jumps >= 0 && n > jumps) hop = { y: groundY, at: now };
    jumps = n;
    for (const z of g.Jt) {
      if (!z || z.dead || !z.pos) continue;
      if (!(z.atkT > 0)) { if (seen.has(z)) seen.delete(z); continue; }
      if (seen.has(z)) continue;
      seen.set(z, now);
      if (z.stalker || z.biteHold || z.atkT > PARRY.windupMax + .05) continue;
      stats.windups++;
      if (windup > PARRY.windup && z.atkT <= PARRY.windup + 1e-6) z.atkT += windup - PARRY.windup;   // 試作：構えを長くして比べる
      z.__parryLen = z.atkT;
    }
    // 合図：合わせられる構えのうち、いちばん早く噛む 1 体に輪を出す（技の間・無敵の間は出さない）。
    const first = window.skyAutoDodge?.flying || now < c.invuln ? null : windupNear(g.Jt, c.pos, PARRY.cueRange);
    if (!first && cue && !cue.hit) cue = null;   // 噛まれた後の組み付き（atkT が残る）・無敵の間に、輪を残さない
    if (first && (!cue || (!cue.hit && cue.z !== first))) {
      cue = { z: first, length: Math.max(first.__parryLen || 0, first.atkT), hit: false };
      if (cued.get(first) !== seen.get(first)) { cued.set(first, seen.get(first)); stats.cues++; tone([[1250, 1900, .07, .09]]); }
    }
    paintCue(g);
  }

  // エンジンの床からのジャンプ（踏み台 Kf の入口）が、判定「合わせて押す」のときに呼ぶ。true＝かわしの技が出た（ジャンプは出さない）。
  function groundJump() {
    const g = sky(), c = g?.c, A = window.skyAutoDodge;
    if (!on || !c || !A?.enabled) return false;
    const v = judge({ now: ce(), press, prev, onGround: c.onGround, state: c.state, zombies: g.Jt, player: c.pos, safe: ce() < c.invuln });
    last = v.ok ? 'parry' : v.why;
    if (!v.ok) { stats[v.why]++; return false; }
    if (!A.tryDodge(v.attacker, { manual: true })) { last = 'blocked'; stats.blocked++; return false; }
    stats.parries++;
    if (cue && cue.z !== v.attacker) cue = { z: v.attacker, length: v.attacker.atkT || PARRY.windup, hit: false };
    hitCue(); tone([[1500, 2400, .09, .12], [2250, 3300, .05, .18, 'sine']]);
    document.body.dataset.skyParry = JSON.stringify({ parries: stats.parries, last });
    return true;
  }

  // 遊びの決まりが変わるので、この判定で遊んだページの記録は channel:dev（本番のランキングに混ぜない。AGENTS.md 1 章）。
  let guarded = false;
  function guardRecords() {
    if (guarded) return;
    const rec = window.skyRunRecording;
    if (!rec?.submit) { setTimeout(guardRecords, 200); return; }
    guarded = true;
    const submit = rec.submit;
    rec.submit = (record, ...rest) => submit({ ...record, channel: 'dev' }, ...rest);
    document.documentElement.dataset.skyParryRecords = 'dev';
  }

  window.skyParry = {
    config: PARRY, judge, windupNear, tick, groundJump,
    get on() { return on; }, set on(v) { on = !!v; if (on) guardRecords(); else { cue = null; if (el) el.hidden = true; } document.documentElement.classList.toggle('sky-parry', on); },
    get windup() { return windup; }, set windup(v) { windup = Math.max(PARRY.windup, Math.min(PARRY.windupMax, +v || PARRY.windup)); },
    get stats() { return stats; }, get last() { return last; }, get cue() { return cue && { atkT: cue.z.atkT, length: cue.length, hit: cue.hit }; },
    // 検査用：押した時刻を直接入れる。
    press: pressed,
    reset() { press = prev = -9; seen = new WeakMap(); stats = fresh(); cue = null; last = null; hop = null; if (el) el.hidden = true; },
    get hop() { return hop; },
    // 場面を作り直した（確認用の入口）：押した時刻と合図だけ忘れる。数は残す。
    forget() { press = prev = -9; seen = new WeakMap(); cued = new WeakMap(); cue = null; hop = null; if (el) el.hidden = true; },
  };
  if (on) { document.documentElement.classList.add('sky-parry'); guardRecords(); }
}
