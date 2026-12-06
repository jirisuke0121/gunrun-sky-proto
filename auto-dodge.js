// 自動のかわし（2026-12-06）。噛まれる瞬間に、クールダウンが溜まっていれば噛まれる代わりに自動でかわす。
// 本人：「リアルタイムでかわすのは難しい。自動で演出が展開される方が易しいし俺カッケーになる。決まったら距離を取れる」→ 制限は案A（クールダウン）。
//
// 出る瞬間：各ページの Dd（ゾンビの攻撃が当たってライフが減る所）の入口。噛まれる場面と同じ数だけ出番がある。
// 技は状況で自動に選ぶ（ボタン不要）：
//   crowd 周り 2.5 m に 3 体以上 → 一度体を後ろへ倒し、いちばん空いている向きへ群れの頭上を前宙で越える（4 m）
//   over  正面から          → 相手の頭上を前宙で越えて、背後 3 m に降りる
//   spin  横から            → 体を1回転ひねりながら、相手と反対の斜め前へ 3 m
//   roll  後ろから          → 前へ飛び込んで前転、3.2 m
// 決まりごと：
//   - 着地点に同じ高さの床があり、通り道が空いていて、着地点の 1.3 m 以内に追手がいないときだけ出す（ほかの向きも試す）。
//     出せないときは従来どおり噛まれる（bite-shove.js の押し返し）。
//   - 横の速さは 3.8〜5.5 m/s で、走りの速さ（6 m/s）を超えない（技で速くしない）。時間も遅くしない。
//   - 相手は 1 s よろける（群れ越えは周りも 1 s）。かわしている間と着地後 0.4 s は無敵。
//   - 大物（stalker）の攻撃はかわさない。地上（通常・スライディング）にいるときだけ。
//   - クールダウンは難易度ごと（イージー 6 s・ノーマル 8 s・ハード 12 s・超ベリーハード 16 s）。ランの最初は溜まっている。
//   - かわしている間は軌道を固定する（lockInput）。走っている人はスティックを倒したままなので、空中の操作を効かせると
//     安全を確かめた着地点から最大 5.2 m ずれた（12/06 実測）。移動・ジャンプ・スライド・フックの入力は着地まで受け付けない。
//   - 操作の決まり（docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md の 5 章）：
//     O3 かわしの間〜着地後 0.3 s はカメラの向きを回さない（follow-camera.js が holdView を読む）。かんたん操作では進む向きも保つ。
//     O4 倒しているスティックの向き ±60° に安全な候補があれば、その中でいちばん近いものを選ぶ。
//     O8 その人の最初の1回だけ「自動でかわした」。O9 溜まり具合はスキル欄の左の細いゲージ（ボタンに見せない・押すと「自動で出ます」）。
//     O10 出た回数・溜まっていたのに噛まれた回数をプレイ記録（diagnostics.perf.autoDodge）へ。O11 一人称では出さない。
//     O12 動きを減らす設定では回転なしの横っ跳び。
//   - 頭上が低くて跳ぶ技が出せないときは、スライディングで相手の脇を抜ける（C）。
// `?autoDodge=0` で外す（従来の噛まれ→押し返しだけ）。
const TAU = Math.PI * 2;

export const AUTO_DODGE = Object.freeze({
  cooldown: Object.freeze({ easy: 6, normal: 8, hard: 12, extreme: 16 }),
  crowdCount: 3, crowdRadius: 2.5,
  kinds: Object.freeze({
    crowd: { dist: 4, time: .95 },
    over: { beyond: 3, time: .9 },
    spin: { dist: 3, time: .55 },
    roll: { dist: 3.2, time: .6 },
    slide: { dist: 3.2, time: .55, side: .7 },
  }),
  wishCone: Math.PI / 3, // ±60°：スティックの向きに近い候補を優先する範囲（設計書 O4）
  viewHold: .3,          // s 着地のあともカメラの向きを回さない時間（O3）
  slideHeight: .85, standHeight: 1.7,
  gravity: 20,
  landClear: 1.3,      // m 着地点のまわりに追手がいない
  stepUp: .4, stepDown: .6, // m 着地点の床の高さの許容（同じ高さ）
  stun: 1, crowdStun: 1, afterInvuln: .4,
});

const norm = (x, z) => { const d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; };

// 技の候補（優先順）。player:{x,y,z}、f:向き（単位）、attacker:{pos}、zombies:配列。
export function plan(player, f, attacker, zombies, wish = null) {
  const K = AUTO_DODGE.kinds, out = [];
  const ax = attacker.pos.x - player.x, az = attacker.pos.z - player.z, ad = Math.hypot(ax, az) || .01;
  const a = { x: ax / ad, z: az / ad }, dot = a.x * f.x + a.z * f.z;
  const crowd = zombies.filter(z => z && !z.dead && !z.stalker && z.pos && Math.abs(z.pos.y - player.y) < 1.2 &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < AUTO_DODGE.crowdRadius);
  // 16 方向を「いちばん近い追手からの角度」が大きい順に（空いている向き）。
  const open = [];
  for (let i = 0; i < 16; i++) {
    const ang = i / 16 * TAU, d = { x: Math.sin(ang), z: Math.cos(ang) };
    let gap = Math.PI;
    for (const z of crowd) {
      const zx = z.pos.x - player.x, zz = z.pos.z - player.z, zd = Math.hypot(zx, zz) || .01;
      gap = Math.min(gap, Math.acos(Math.max(-1, Math.min(1, (zx * d.x + zz * d.z) / zd))));
    }
    open.push({ d, gap });
  }
  open.sort((p, q) => q.gap - p.gap);
  if (crowd.length >= AUTO_DODGE.crowdCount) for (const o of open.slice(0, 6)) out.push({ kind: 'crowd', dir: o.d, ...K.crowd });
  if (dot > .5) out.push({ kind: 'over', dir: a, dist: ad + K.over.beyond, time: K.over.time });
  else if (dot < -.5) out.push({ kind: 'roll', dir: f, ...K.roll });
  else out.push({ kind: 'spin', dir: norm(-a.x + f.x * .6, -a.z + f.z * .6), ...K.spin });
  // 決めた向きが塞がっていたら、空いている向きへひねって逃げる。
  for (const o of open.slice(0, 8)) out.push({ kind: 'spin', dir: o.d, ...K.spin });
  // 行きたい向き（O4）。その向きの候補も足しておく（囲まれなら群れ越え、それ以外はひねり）。
  if (wish) out.push(crowd.length >= AUTO_DODGE.crowdCount ? { kind: 'crowd', dir: wish, ...K.crowd } : { kind: 'spin', dir: wish, ...K.spin });
  return out;
}

// 頭上が低くて跳ぶ技が出せないときのスライディング（C）。相手の脇 0.7 m を抜ける向き・相手から離れる向き・行きたい向き・空いている向き。
export function slidePlan(player, f, attacker, wish) {
  const K = AUTO_DODGE.kinds.slide, out = [];
  const ax = attacker.pos.x - player.x, az = attacker.pos.z - player.z, ad = Math.hypot(ax, az) || .01;
  const a = { x: ax / ad, z: az / ad }, perp = { x: -a.z, z: a.x };
  for (const side of [1, -1]) out.push({ kind: 'slide', dir: norm(ax + perp.x * K.side * side, az + perp.z * K.side * side), dist: K.dist, time: K.time });
  out.push({ kind: 'slide', dir: { x: -a.x, z: -a.z }, dist: K.dist, time: K.time });
  if (wish) out.push({ kind: 'slide', dir: wish, dist: K.dist, time: K.time });
  for (let i = 0; i < 8; i++) { const g = i / 8 * TAU; out.push({ kind: 'slide', dir: { x: Math.sin(g), z: Math.cos(g) }, dist: K.dist, time: K.time }); }
  return out;
}

// 安全な候補から1つ選ぶ（O4）。wish があれば ±60° 以内でいちばん近いもの（同じなら先の候補）、なければ並びの最初。
export function choose(cands, check, wish) {
  let first = null, best = null, bestAng = Infinity;
  for (const cand of cands) {
    const move = check(cand);
    if (!move) continue;
    if (!first) first = { cand, move };
    if (!wish) break;
    const ang = Math.acos(Math.max(-1, Math.min(1, cand.dir.x * wish.x + cand.dir.z * wish.z)));
    if (ang <= AUTO_DODGE.wishCone + 1e-6 && ang < bestAng - 1e-6) { best = { cand, move }; bestAng = ang; }
  }
  return best || first;
}

// 候補が安全か。free(x,y,z,r,h)：空間が空いている。floorAt(x,z,y)：その位置の、y 付近の床の高さ（無ければ null）。
// why（任意）：駄目だった理由。頭上だけが塞がっていた（低い体なら通れた）ときは why.low = true。
export function safe(player, cand, zombies, free, floorAt, why = null) {
  if (cand.kind === 'slide') return safeSlide(player, cand, zombies, free, floorAt);
  const T = cand.time, vy = AUTO_DODGE.gravity * T / 2;
  const tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  const floor = floorAt(tx, tz, player.y);
  if (floor === null || floor > player.y + AUTO_DODGE.stepUp || floor < player.y - AUTO_DODGE.stepDown) return null;
  for (const z of zombies) {
    if (!z || z.dead || !z.pos) continue;
    if (Math.abs(z.pos.y - floor) < 1.5 && Math.hypot(z.pos.x - tx, z.pos.z - tz) < AUTO_DODGE.landClear) return null;
  }
  // 0.15 m ごとに体の大きさ（半径 0.35 m・高さ 1.5 m）で通り道を確かめる（薄い壁・低い柵も見逃さない）。
  const n = Math.max(6, Math.ceil(cand.dist / .15));
  for (let i = 1; i <= n; i++) {
    const s = i / n, t = s * T, h = vy * t - AUTO_DODGE.gravity * t * t / 2;
    const px = player.x + cand.dir.x * cand.dist * s, pz = player.z + cand.dir.z * cand.dist * s;
    if (!free(px, player.y + Math.max(.05, h) + .05, pz, .35, 1.5)) {
      if (why && free(px, player.y + .05, pz, .35, AUTO_DODGE.slideHeight)) why.low = true;
      return null;
    }
  }
  return { x: tx, y: floor, z: tz, vx: cand.dir.x * cand.dist / T, vy, vz: cand.dir.z * cand.dist / T };
}

// スライディング：低い体（0.85 m）で通れて、途中も床があり（地面を滑るので）、着いた所で立ち上がれること。
function safeSlide(player, cand, zombies, free, floorAt) {
  const T = cand.time, tx = player.x + cand.dir.x * cand.dist, tz = player.z + cand.dir.z * cand.dist;
  for (const z of zombies) {
    if (!z || z.dead || !z.pos) continue;
    if (Math.abs(z.pos.y - player.y) < 1.5 && Math.hypot(z.pos.x - tx, z.pos.z - tz) < AUTO_DODGE.landClear) return null;
  }
  const n = Math.max(6, Math.ceil(cand.dist / .15));
  let floor = player.y;
  for (let i = 1; i <= n; i++) {
    const s = i / n, px = player.x + cand.dir.x * cand.dist * s, pz = player.z + cand.dir.z * cand.dist * s;
    const f = floorAt(px, pz, player.y);
    if (f === null || Math.abs(f - player.y) > .25) return null;
    if (!free(px, f + .05, pz, .35, AUTO_DODGE.slideHeight)) return null;
    floor = f;
  }
  if (!free(tx, floor + .05, tz, .35, AUTO_DODGE.standHeight)) return null;
  return { x: tx, y: floor, z: tz, vx: cand.dir.x * cand.dist / T, vy: 0, vz: cand.dir.z * cand.dist / T, slide: true };
}

export function cooldownFor(id) { return AUTO_DODGE.cooldown[id] ?? AUTO_DODGE.cooldown.normal; }

if (typeof window !== 'undefined') {
  const enabled = new URLSearchParams(location.search).get('autoDodge') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const SEEN_KEY = 'sky.autoDodgeSeen';
  let lastUse = -Infinity, lastCe = 0, flight = null, holdUntil = -Infinity, wishAt = -Infinity, wish = null;
  let gauge = null, gaugeFill = -1, note = null, noteTimer = 0;
  const fresh = () => ({ dodges: 0, blocked: 0, low: 0, cooling: 0, skipped: 0, wished: 0, byKind: { crowd: 0, over: 0, spin: 0, roll: 0, slide: 0 } });
  let counts = fresh();
  const sky = () => window.__skyInternals;
  const ce = () => sky()?.ceRef?.() ?? 0;
  const cd = () => cooldownFor(window.skyChallenge?.id);
  const tr = text => window.skyI18n?.tr?.(text) || text;
  function ready() {
    const now = ce();
    if (now < lastCe - .5) { lastUse = -Infinity; flight = null; holdUntil = -Infinity; counts = fresh(); } // 時計が巻き戻った＝新しいラン
    lastCe = now;
    return now - lastUse >= cd();
  }
  function floorAt(x, z, y) {
    const near = sky()?.near; if (!near) return null;
    let best = null;
    for (const r of near(x - .1, z - .1, x + .1, z + .1)) {
      if (!r.solid || r.off || r.type === 'mono') continue;
      if (x <= r.minX || x >= r.maxX || z <= r.minZ || z >= r.maxZ) continue;
      if (r.maxY > y + AUTO_DODGE.stepUp + .05 || r.maxY < y - AUTO_DODGE.stepDown - .05) continue;
      if (best === null || r.maxY > best) best = r.maxY;
    }
    return best;
  }
  function whoosh(g, crowd) {
    g.Mn?.(.14, crowd ? 1500 : 2300, .85, .3, 'bandpass');
    const ctx = g.Ut?.ctx;
    if (!ctx || !g.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f, a, d] of crowd ? [[520, .08, .2], [780, .06, .3]] : [[880, .05, .16]]) {
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + d);
      gn.gain.setValueAtTime(1e-4, t); gn.gain.exponentialRampToValueAtTime(a, t + .01); gn.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(gn); gn.connect(g.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  // 出さない場面（O10・O11）。理由を返す（出せるなら null）。
  function skipReason(g, attacker) {
    const c = g.c;
    if (attacker.stalker) return 'stalker';
    if (window.skyHumanView?.view === 'first') return 'firstPerson';
    if (!c.onGround || (c.state !== 'normal' && c.state !== 'slide')) return 'state';
    return null;
  }
  function tryDodge(attacker) {
    const g = sky();
    if (!enabled || !g || !attacker) return false;
    const c = g.c;
    if (skipReason(g, attacker)) { counts.skipped++; return false; }
    if (!ready()) { counts.cooling++; return false; }
    const sp = Math.hypot(c.vel.x, c.vel.z);
    const f = sp > 1 ? { x: c.vel.x / sp, z: c.vel.z / sp } : { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) };
    const player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
    const now = ce(), w = now - wishAt < .25 ? wish : null;
    const why = {};
    let chosen = choose(plan(player, f, attacker, g.Jt, w), cand => safe(player, cand, g.Jt, g.oe, floorAt, why), w);
    // 跳ぶ技が頭上の低さで出せなかったときだけ、スライディング（C）。
    if (!chosen && why.low) chosen = choose(slidePlan(player, f, attacker, w), cand => safe(player, cand, g.Jt, g.oe, floorAt), w);
    if (!chosen) { counts.blocked++; if (why.low) counts.low++; return false; }
    const { cand: pick, move } = chosen;
    if (w && Math.acos(Math.max(-1, Math.min(1, pick.dir.x * w.x + pick.dir.z * w.z))) <= AUTO_DODGE.wishCone + 1e-6) counts.wished++;
    lastUse = now;
    const startYaw = c.yaw;
    if (move.slide) {
      c.vel.set(move.vx, 0, move.vz);
      g.startSlide?.();
      c.vel.set(move.vx, 0, move.vz);
    } else {
      if (c.state === 'slide') c.state = 'normal';
      c.vel.set(move.vx, move.vy, move.vz);
      c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.airT = 0;
    }
    c.invuln = Math.max(c.invuln, now + pick.time + AUTO_DODGE.afterInvuln);
    flight = { vx: move.vx, vz: move.vz, until: now + pick.time + .15, air: false, slide: !!move.slide, yaw: startYaw, follow: !!window.skyFollowCamera?.active };
    holdUntil = Infinity;
    const t = g.z?.t ?? now;
    attacker.atkT = 0; attacker.act = null; attacker.lastHitT = t; attacker.stun = Math.max(attacker.stun || 0, AUTO_DODGE.stun);
    if (pick.kind === 'crowd') for (const z of g.Jt) {
      if (!z || z.dead || z.stalker || !z.pos || Math.abs(z.pos.y - c.pos.y) > 1.2) continue;
      if (Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < AUTO_DODGE.crowdRadius) { z.atkT = 0; z.act = null; z.lastHitT = t; z.stun = Math.max(z.stun || 0, AUTO_DODGE.crowdStun); }
    }
    if (!move.slide) {
      // 体の向き（c.yaw、カメラと同じ）で見た動く向き。後ろへ動くなら後ろ宙、横へなら側宙になる（zombie-vault.js の orient）。
      // 動きを減らす設定では回転なしの横っ跳び（O12）。
      const bx = -Math.sin(c.yaw), bz = -Math.cos(c.yaw);
      window.skyZombieVault?.play?.(reduced ? 'hop' : pick.kind, pick.time, pick.dir.x * bx + pick.dir.z * bz, pick.dir.x * -bz + pick.dir.z * bx);
    }
    window.skyFlow?.addLink?.('justVault');
    whoosh(g, pick.kind === 'crowd');
    counts.dodges++; counts.byKind[pick.kind]++;
    document.body.dataset.skyAutoDodge = JSON.stringify({ kind: pick.kind, dodges: counts.dodges, blocked: counts.blocked, cooling: counts.cooling,
      wished: !!w, from: [+player.x.toFixed(2), +player.z.toFixed(2)], to: [+move.x.toFixed(2), +move.z.toFixed(2)] });
    firstNotice();
    paintGauge(true);
    return true;
  }

  // 各ページのプレイヤーの更新が、その回の入力を持って呼ぶ（bite-shove.js の lockInput の直後）。
  // ・いつも：倒している向きを世界の向きにして覚える（O4。かわしが出たときの「行きたい向き」）。
  // ・かわしの間：入力を落とし、横の速さを決めた値に保つ（O2）。かんたん操作では進む向きも始めの値に保つ（O3）。
  function lockInput(controls) {
    const g = sky(), c = g?.c;
    if (!c) return;
    const fwd = controls.fwdIn || 0, str = controls.strIn || 0;
    if (!flight && Math.hypot(fwd, str) > .2 && (c.state === 'normal' || c.state === 'slide')) {
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), x = -sn * fwd + cs * str, z = -cs * fwd - sn * str, d = Math.hypot(x, z) || 1;
      wish = { x: x / d, z: z / d }; wishAt = ce();
    }
    if (!flight) return;
    const okState = c.state === 'normal' || (flight.slide && c.state === 'slide');
    if (ce() > flight.until || !okState || (flight.air && c.onGround) || g.modeRef?.() !== 'play') {
      flight = null; holdUntil = ce() + AUTO_DODGE.viewHold; return;
    }
    if (!c.onGround) flight.air = true;
    controls.fwdIn = controls.strIn = controls.tmag = 0;
    if ('steer' in controls) controls.steer = 0;
    controls.reversing = controls.reversePending = false;
    c.jumpBuf = 0; c.slideBuf = 0; c.crouchPressed = false; c.hookPressed = false; c.hookPick = null; c.zipWish = 0;
    c.vel.x = flight.vx; c.vel.z = flight.vz;
    if (flight.follow) c.yaw = flight.yaw;
  }

  // その人の最初の1回だけ、画面上部に「自動でかわした」（O8）。
  function firstNotice() {
    let seen = false;
    try { seen = localStorage.getItem(SEEN_KEY) === '1'; localStorage.setItem(SEEN_KEY, '1'); } catch {}
    if (!seen) toast(tr('自動でかわした'), 1500);
  }
  function toast(text, ms) {
    if (!note) {
      note = document.createElement('div');
      note.id = 'autoDodgeNote'; note.setAttribute('role', 'status');
      Object.assign(note.style, { position: 'absolute', left: '50%', top: 'calc(env(safe-area-inset-top,0px) + 27%)', transform: 'translateX(-50%)',
        zIndex: '40', pointerEvents: 'none', padding: '5px 14px', borderRadius: '6px', background: '#13262acc', color: '#dff7ee',
        borderBottom: '2px solid #7fe0c0', font: '700 15px/1.3 system-ui,sans-serif', letterSpacing: '.03em', whiteSpace: 'nowrap',
        transition: 'opacity .2s', opacity: '0' });
      (document.getElementById('app') || document.body).appendChild(note);
    }
    note.textContent = text; note.style.opacity = '1';
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.style.opacity = '0'; }, ms);
  }

  // かわしの溜まり具合（O9）。押すボタンに見せない：スキル欄の左に細い横長のゲージと小さい文字。数字キーなし。
  // 上に置くと、同じ所に出るゲームの通知（「技で閃光弾+1」など、各ページの rn）と重なったので左へ（12/06）。
  // 押されたら「自動で出ます」を 1 秒（無反応にしない）。
  function ensureGauge() {
    if (gauge) return gauge;
    const dock = document.getElementById('skillDock');
    if (!dock) return null;
    const style = document.createElement('style');
    style.textContent = `#autoDodgeGauge{position:absolute;right:calc(100% + 10px);top:calc(var(--skill-size,60px) / 2);transform:translateY(-50%);pointer-events:auto;
display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 8px;border-radius:8px;background:#13262ab8;cursor:default;user-select:none;-webkit-user-select:none;touch-action:none}
#autoDodgeGauge .adg-label{font:700 10px/1 system-ui,sans-serif;letter-spacing:.06em;color:#cfeee3;text-shadow:0 1px 2px #000a;white-space:nowrap}
#autoDodgeGauge .adg-bar{width:56px;height:5px;border-radius:3px;background:#ffffff2e;box-shadow:0 0 0 1px #0008;overflow:hidden}
#autoDodgeGauge .adg-fill{display:block;height:100%;width:calc(var(--adg,1)*100%);background:#8fa39d;border-radius:3px}
#autoDodgeGauge.adg-ready .adg-fill{background:#7fe0c0;box-shadow:0 0 6px #7fe0c0}
#autoDodgeGauge:not(.adg-ready) .adg-label{color:#9fb3ad}`;
    document.head.appendChild(style);
    gauge = document.createElement('div');
    gauge.id = 'autoDodgeGauge'; gauge.className = 'adg-ready';
    gauge.setAttribute('role', 'img');
    gauge.innerHTML = `<span class="adg-label"></span><span class="adg-bar"><i class="adg-fill"></i></span>`;
    gauge.querySelector('.adg-label').textContent = tr('自動かわし');
    gauge.setAttribute('aria-label', tr('自動かわし'));
    gauge.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toast(tr('自動で出ます'), 1000); });
    dock.appendChild(gauge);
    return gauge;
  }
  function paintGauge(force) {
    const el = ensureGauge(); if (!el) return;
    const k = Math.max(0, Math.min(1, (ce() - lastUse) / cd()));
    const q = Math.round(k * 40) / 40;
    if (!force && q === gaugeFill) return;
    gaugeFill = q;
    el.style.setProperty('--adg', String(q));
    el.classList.toggle('adg-ready', q >= 1);
  }
  function loop() {
    if (enabled && sky()?.modeRef?.() === 'play') { ready(); paintGauge(false); }
    requestAnimationFrame(loop);
  }
  if (enabled) window.addEventListener('load', () => requestAnimationFrame(loop));

  // プレイ記録へ（O10）：diagnostics.perf.autoDodge（gpu-caps.js と同じ道。記録を送る人だけ・?perf=0 で止まる）。
  let attachTries = 0;
  const attachTimer = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.autoDodgeAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf);
      perf.snapshot = () => { const v = original(); return v && typeof v === 'object' ? { ...v, autoDodge: { ...counts, byKind: { ...counts.byKind }, cooldown: cd() } } : v; };
      perf.autoDodgeAttached = true;
    }
    if (perf?.autoDodgeAttached || ++attachTries > 120) clearInterval(attachTimer);
  }, 500);

  window.skyAutoDodge = { enabled, tryDodge, lockInput, get counts() { return counts; }, ready, config: AUTO_DODGE,
    get flying() { return !!flight; },
    // follow-camera.js が読む：かわしの間〜着地後 0.3 s はカメラの向きを回さない（O3）。
    get holdView() { return !!flight || ce() < holdUntil; },
    get cooldown() { return cd(); },
    remaining: () => Math.max(0, cd() - (ce() - lastUse)),
    reset() { lastUse = -Infinity; flight = null; holdUntil = -Infinity; },
    _wish: () => wish };
}
