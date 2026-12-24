// 近づく声：一番近い追手 1 体の声だけが、近づくほど大きく・間隔が詰まる（12/25、docs/NEAR_VOICE_2026-12-25.md）。
// 本人「近づいた時にゾンビの声が大きく聞こえるようにする。こうすれば緊迫感とか近づいたかわかるのでは？」
// 試作：?nearVoice=1 のときだけ。プレイ中に 左の札／V キーで、今までの声と切り替えて聞き比べられる。
//
// 今までの声（voice-sfx.js の Tt.groan）は、20 m 先と 3 m 先で 2 倍弱しか大きさが変わらず、4.5 m 以内でも約 2 秒に 1 回、
// 壁や床の向こうでも同じ大きさだった。ここでは：
//   主役の 1 体  近い順に選ぶ（壁・床の向こうは遠く数える）。大きさは距離に反比例、間隔は 18 m で 3 秒 → 4 m 以内はほぼ途切れない。
//               鳴っている途中も、距離・向き・壁に合わせて大きさを動かす（振り切ると声がすっと引く）。
//   ほかの追手   主役より小さい声を、まとめて 1 本の順番で鳴らす（囲まれてもうるさくならない）。
//   背後の声    voice-sfx.js の rearCue は残し、主役が後ろにいるときは主役に任せる。
// 音だけ：追手の動き・当たり・点・本編の乱数の列は変えない（エンジンの声の呼び出しは受けて捨てるので、乱数の減り方も同じ）。
((root, make) => {
  const api = make();
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const m = /[?&]nearVoice=([^&]*)/.exec(root.location.search || '');
  if (!m || m[1] === '0') return;
  root.addEventListener('load', () => api.start(root));
})(typeof window !== 'undefined' ? window : globalThis, () => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * clamp(k, 0, 1);
  const NEAR = Object.freeze({ far: 18, mid: 8, close: 4, reach: 34, wall: 1.4, swap: 1.8, others: .3 });

  // 大きさ：4 m で 1、離れるとほぼ距離に反比例（8 m で 0.55・18 m で 0.28）。4 m より内側はもう少しだけ上がる。
  const level = d => d >= NEAR.close ? (NEAR.close / d) ** .85 : mix(1.25, 1, (d - 1.2) / (NEAR.close - 1.2));
  // 声の出だしから次の出だしまでの秒。録音は 0.65〜0.84 秒なので、4 m 以内（低く伸ばして鳴らす）はほぼ途切れない。
  function gap(d) {
    if (d <= NEAR.close) return .8;
    if (d <= NEAR.mid) return mix(.95, 1.3, (d - NEAR.close) / (NEAR.mid - NEAR.close));
    if (d <= NEAR.far) return mix(1.9, 3, (d - NEAR.mid) / (NEAR.far - NEAR.mid));
    return 6;
  }
  // 明るさ（低域通過の Hz）：近いほど生々しく。
  const bright = d => clamp(9000 / (1 + d / 9), 900, 7000);
  // 主役を選ぶ：聞こえ方の距離（壁の向こうは wall 倍）が一番短い追手。今の主役より swap m 以上近くなければ替えない（声が飛び回らない）。
  function pick(list, held) {
    let best = null, cur = null;
    for (const e of list) { if (e.id === held) cur = e; if (!best || e.heard < best.heard) best = e; }
    return cur && best && cur.heard - best.heard < NEAR.swap ? cur : best;
  }

  function start(window) {
    const game = window.__skyInternals, V = window.skyVoice; if (!game || !V) return;
    const { c, z, Tt, Ut } = game, document = window.document;
    const now = () => window.performance.now() / 1000, rand = (a, b) => a + Math.random() * (b - a);
    const stats = { lead: 0, other: 0, dropped: 0, swaps: 0, dist: null, gain: 0 };
    let on = true, lead = null, leadAt = -9, otherAt = -9, voice = null, last = {}, turn = 0, seen = [], sightAt = 0;
    const live = () => on && game.modeRef() === 'play' && !z.over;

    // エンジンの声のうち、置き換えるのは 1 体ごとのうめき（n が .9 未満の半端な値）と至近距離の声（close）だけ。
    // 増援・待ち伏せ・挟み撃ちの予告の声（.85・.9・.95 の決まった値）は、方向の予告なのでそのまま鳴らす。
    const groan = Tt.groan, CUE = [.85, .9, .95];
    Tt.groan = (n, pan, close, ...rest) => {
      if (on && V.has?.('zgroan') && (close || !CUE.includes(n))) { stats.dropped++; return; }
      return groan(n, pan, close, ...rest);
    };

    // 同じ録音を続けて鳴らさない（短い間隔だと、くり返しが耳につく）。
    function say(kind, opts) {
      const n = V.BANK[kind].length; let take = (Math.random() * n) | 0;
      if (take === last[kind]) take = (take + 1) % n;
      last[kind] = take; return V.play(kind, { ...opts, take });
    }
    function look(t) {
      const list = [];
      for (const e of game.Jt) {
        if (e.dead || e.remove || e.rise || e.spawnT > 0) continue;
        const d = Math.hypot(e.pos.x - c.pos.x, e.pos.y - c.pos.y, e.pos.z - c.pos.z);
        if (d < NEAR.reach) list.push({ id: e, d, heard: d, blocked: false });
      }
      list.sort((a, b) => a.d - b.d);
      // 壁の有無を見るのは近い 3 体と今の主役だけ（1 秒に 4 回）
      if (t >= sightAt) {
        sightAt = t + .25; seen = [];
        for (const e of list.filter((e, i) => i < 3 || e.id === lead)) if (e.d > 2 && V.blocked(e.id.pos.x, e.id.pos.y + 1.4, e.id.pos.z)) seen.push(e.id);
      }
      for (const e of list) if (seen.includes(e.id)) { e.blocked = true; e.heard = e.d * NEAR.wall; }
      return list;
    }
    function tick(t = now()) {
      if (!live()) { lead = null; stats.dist = null; hush(.12); return; }
      const list = look(t), top = pick(list, lead);
      if (top?.id !== lead) { if (lead && top) stats.swaps++; lead = top?.id || null; }
      stats.dist = top ? +top.d.toFixed(1) : null; stats.blocked = !!top?.blocked;
      follow(list);
      if (top && t - leadAt >= gap(top.heard)) {
        leadAt = t; stats.lead++; turn++;
        const e = top.id, big = e.boss ? .74 : e.dog ? 1.32 : 1, d = top.heard, g = level(d);
        // 4 m 以内：低く伸ばした唸り。4〜8 m：うめきと鋭い声を交互に。それより遠く：うめき。
        const sharp = d > NEAR.close && d <= NEAR.mid && turn % 2 === 0;
        const src = say(sharp ? 'zalert' : 'zgroan', {
          gain: g * LEAD * (sharp ? .85 : 1), pan: V.panOf(e.pos.x, e.pos.z), lp: top.blocked ? 700 : bright(d),
          rate: big * (d <= NEAR.close ? rand(.78, .88) : sharp ? rand(.94, 1.04) : rand(.86, 1)),
        });
        stats.gain = +(g * LEAD).toFixed(3);
        if (src) voice = { ...src, id: e, base: sharp ? .85 : 1 };
      }
      // ほかの追手：1.1 秒より詰めず、主役の 3 割の大きさまで。近い順ではなく順番に回す（まわりに何体もいるのがわかる）。
      const rest = list.filter(e => e.id !== lead && e.d < 24);
      if (rest.length && t - otherAt >= Math.max(1.1, 4.5 / rest.length)) {
        otherAt = t + rand(0, .5); stats.other++;
        const e = rest[(Math.random() * rest.length) | 0], sp = V.spatial(e.id.pos.x, e.id.pos.y + 1.1, e.id.pos.z);
        say('zgroan', { gain: Math.min(NEAR.others, level(e.d) * .4) * (sp.blocked ? .5 : 1), pan: sp.pan, lp: Math.min(sp.lp, 2600), rate: rand(1.02, 1.18) * (e.id.dog ? 1.25 : 1) });
      }
    }
    // 鳴っている声を、今の距離・向き・壁に合わせて動かす。
    function follow(list) {
      if (!voice || !Ut.ctx) return;
      const e = list.find(e => e.id === voice.id), t = Ut.ctx.currentTime;
      try {
        voice.gain.gain.setTargetAtTime(e ? level(e.heard) * LEAD * voice.base : 0, t, .09);
        if (e) voice.pan?.pan.setTargetAtTime(V.panOf(e.id.pos.x, e.id.pos.z), t, .06);
      } catch {}
    }
    function hush(time) {
      if (!voice || !Ut.ctx) return;
      try { voice.gain.gain.setTargetAtTime(0, Ut.ctx.currentTime, time); } catch {}
      voice = null;
    }
    const LEAD = 1.05;
    window.setInterval(tick, 100);

    // ---------- 聞き比べの札（この URL を開いた人にだけ出る） ----------
    const chip = document.createElement('button');
    chip.id = 'nearVoiceChip'; chip.type = 'button'; chip.lang = 'ja';
    chip.style.cssText = 'position:fixed;z-index:60;left:max(10px,env(safe-area-inset-left));top:30%;padding:9px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.45);' +
      'background:rgba(12,18,30,.72);color:#fff;font:700 13px/1.2 system-ui,sans-serif;touch-action:manipulation;pointer-events:auto';
    const key = window.matchMedia?.('(pointer: coarse)').matches ? '' : '（V）';
    const paint = () => { chip.textContent = (on ? '声：新しい' : '声：今まで') + key; chip.style.opacity = on ? '1' : '.72'; };
    const set = v => { on = !!v; if (!on) hush(.05); lead = null; leadAt = otherAt = -9; paint(); };
    const stop = e => e.stopPropagation();
    for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) chip.addEventListener(type, stop, { passive: true });
    chip.addEventListener('click', e => { e.stopPropagation(); set(!on); chip.blur(); });
    window.addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName || '')) set(!on); });
    paint(); document.body.append(chip);
    window.setInterval(() => { const show = game.modeRef() === 'play' && !z.over; if (chip.hidden === show) chip.hidden = !show; }, 250);

    window.skyNearVoice = { tick, set, stats, get on() { return on; }, get lead() { return lead; }, level, gap };
  }
  return { NEAR, level, gap, bright, pick, start };
});
