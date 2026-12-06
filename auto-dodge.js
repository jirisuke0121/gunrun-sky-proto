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
//   - スキル欄に「かわし」の印（押すボタンではない）。溜まっていく様子を下から塗って見せる。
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
  }),
  gravity: 20,
  landClear: 1.3,      // m 着地点のまわりに追手がいない
  stepUp: .4, stepDown: .6, // m 着地点の床の高さの許容（同じ高さ）
  stun: 1, crowdStun: 1, afterInvuln: .4,
});

const norm = (x, z) => { const d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; };

// 技の候補（優先順）。player:{x,y,z}、f:向き（単位）、attacker:{pos}、zombies:配列。
export function plan(player, f, attacker, zombies) {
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
  return out;
}

// 候補が安全か。free(x,y,z,r,h)：空間が空いている。floorAt(x,z,y)：その位置の、y 付近の床の高さ（無ければ null）。
export function safe(player, cand, zombies, free, floorAt) {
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
    if (!free(player.x + cand.dir.x * cand.dist * s, player.y + Math.max(.05, h) + .05, player.z + cand.dir.z * cand.dist * s, .35, 1.5)) return null;
  }
  return { x: tx, y: floor, z: tz, vx: cand.dir.x * cand.dist / T, vy, vz: cand.dir.z * cand.dist / T };
}

export function cooldownFor(id) { return AUTO_DODGE.cooldown[id] ?? AUTO_DODGE.cooldown.normal; }

if (typeof window !== 'undefined') {
  const enabled = new URLSearchParams(location.search).get('autoDodge') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let lastUse = -Infinity, lastCe = 0, icon = null, iconFill = -1, flight = null;
  const counts = { dodges: 0, blocked: 0, cooling: 0, byKind: { crowd: 0, over: 0, spin: 0, roll: 0 } };
  const sky = () => window.__skyInternals;
  const ce = () => sky()?.ceRef?.() ?? 0;
  const cd = () => cooldownFor(window.skyChallenge?.id);
  function ready() {
    const now = ce();
    if (now < lastCe - .5) lastUse = -Infinity; // 時計が巻き戻った＝新しいラン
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
  function tryDodge(attacker) {
    const g = sky();
    if (!enabled || !g || !attacker || attacker.stalker) return false;
    const c = g.c;
    if (!c.onGround || (c.state !== 'normal' && c.state !== 'slide')) return false;
    if (!ready()) { counts.cooling++; return false; }
    const sp = Math.hypot(c.vel.x, c.vel.z);
    const f = sp > 1 ? { x: c.vel.x / sp, z: c.vel.z / sp } : { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) };
    const player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
    let pick = null, move = null;
    for (const cand of plan(player, f, attacker, g.Jt)) { move = safe(player, cand, g.Jt, g.oe, floorAt); if (move) { pick = cand; break; } }
    if (!move) { counts.blocked++; return false; }
    const now = ce();
    lastUse = now;
    if (c.state === 'slide') c.state = 'normal';
    c.vel.set(move.vx, move.vy, move.vz);
    c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.airT = 0;
    c.invuln = Math.max(c.invuln, now + pick.time + AUTO_DODGE.afterInvuln);
    flight = { vx: move.vx, vz: move.vz, until: now + pick.time + .15, air: false };
    const t = g.z?.t ?? now;
    attacker.atkT = 0; attacker.act = null; attacker.lastHitT = t; attacker.stun = Math.max(attacker.stun || 0, AUTO_DODGE.stun);
    if (pick.kind === 'crowd') for (const z of g.Jt) {
      if (!z || z.dead || z.stalker || !z.pos || Math.abs(z.pos.y - c.pos.y) > 1.2) continue;
      if (Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < AUTO_DODGE.crowdRadius) { z.atkT = 0; z.act = null; z.lastHitT = t; z.stun = Math.max(z.stun || 0, AUTO_DODGE.crowdStun); }
    }
    // 体の向き（c.yaw、カメラと同じ）で見た動く向き。後ろへ動くなら後ろ宙、横へなら側宙になる（zombie-vault.js の orient）。
    const bx = -Math.sin(c.yaw), bz = -Math.cos(c.yaw);
    window.skyZombieVault?.play?.(pick.kind, pick.time, pick.dir.x * bx + pick.dir.z * bz, pick.dir.x * -bz + pick.dir.z * bx);
    window.skyFlow?.addLink?.('justVault');
    whoosh(g, pick.kind === 'crowd');
    counts.dodges++; counts.byKind[pick.kind]++;
    document.body.dataset.skyAutoDodge = JSON.stringify({ kind: pick.kind, dodges: counts.dodges, blocked: counts.blocked, cooling: counts.cooling,
      from: [+player.x.toFixed(2), +player.z.toFixed(2)], to: [+move.x.toFixed(2), +move.z.toFixed(2)] });
    paintIcon(true);
    return true;
  }

  // 各ページのプレイヤーの更新が、その回の入力を持って呼ぶ（bite-shove.js の lockInput の直後）。
  // かわしの間は入力を落とし、横の速さを決めた値に保つ。着地・時間切れ・別の状態（フックなど）で終わる。
  function lockInput(controls) {
    if (!flight) return;
    const g = sky(), c = g?.c;
    if (!c || ce() > flight.until || c.state !== 'normal' || (flight.air && c.onGround) || g.modeRef?.() !== 'play') { flight = null; return; }
    if (!c.onGround) flight.air = true;
    controls.fwdIn = controls.strIn = controls.tmag = 0;
    if ('steer' in controls) controls.steer = 0;
    controls.reversing = controls.reversePending = false;
    c.jumpBuf = 0; c.slideBuf = 0; c.crouchPressed = false; c.hookPressed = false; c.hookPick = null; c.zipWish = 0;
    c.vel.x = flight.vx; c.vel.z = flight.vz;
  }

  // スキル欄の「かわし」の印（押すボタンではない）。下から塗って溜まり具合を見せ、溜まったら縁が光る。
  function ensureIcon() {
    if (icon) return icon;
    const dock = document.getElementById('skillDock');
    if (!dock) return null;
    const style = document.createElement('style');
    style.textContent = `#tAutoDodge{position:relative;cursor:default;overflow:visible}
#tAutoDodge .ad-fill{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(127,224,192,.38) calc(var(--ad,1)*360deg),transparent 0)}
#tAutoDodge.ad-ready{box-shadow:0 0 0 2px #7fe0c0 inset}
#tAutoDodge:not(.ad-ready) svg{opacity:.5}`;
    document.head.appendChild(style);
    icon = document.createElement('div');
    icon.id = 'tAutoDodge'; icon.className = 'player-skill ad-ready'; icon.setAttribute('aria-hidden', 'true');
    const label = window.skyI18n?.tr?.('かわし') || 'かわし';
    icon.innerHTML = `<span class="ad-fill"></span><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="19" cy="6" r="3"/><path d="M8 27l5-7 4 3 3-8 5 3M13 20l3-7 6 2M4 15h6M3 20h5"/></svg><span class="skill-name">${label}</span>`;
    dock.appendChild(icon);
    return icon;
  }
  function paintIcon(force) {
    const el = ensureIcon(); if (!el) return;
    const k = Math.max(0, Math.min(1, (ce() - lastUse) / cd()));
    const q = Math.round(k * 40) / 40;
    if (!force && q === iconFill) return;
    iconFill = q;
    el.style.setProperty('--ad', String(q));
    el.classList.toggle('ad-ready', q >= 1);
  }
  function loop() {
    if (enabled && sky()?.modeRef?.() === 'play') { ready(); paintIcon(false); }
    requestAnimationFrame(loop);
  }
  if (enabled) window.addEventListener('load', () => requestAnimationFrame(loop));

  window.skyAutoDodge = { enabled, tryDodge, lockInput, counts, ready, get flying() { return !!flight; }, config: AUTO_DODGE, get cooldown() { return cd(); },
    remaining: () => Math.max(0, cd() - (ce() - lastUse)), reset() { lastUse = -Infinity; flight = null; } };
}
