// 自動射撃の撃つ・撃たないの判断（2026-12-06、docs/AUTO_FIRE_GATE_2026-12-06.md）。
// 銃はスパイス：ゾンビを落とす・逃げる時間を作る道具。HG はノーマルで1体に8発要るので、遠くの平地にいる追手を撃っても
// 倒しきれず、弾だけが減っていた（弾切れの主因）。ボタンは足さず、自動射撃が撃つ場面だけを絞る。
//   撃つ（水平 15 m 以内だけ）：登ってくる・跳び移ってくる最中（当たると動きが止まり落ちる）／水平 7 m 以内で、自分より 2 m 以上
//         低くない（足止め）／押せば縁から落ちる位置（zombie-fall.js の lipAhead。痛い高さの縁が 2.6 m 以内）
//   撃たない：それ以外（15 m より遠く、7〜15 m の平地、下にいて登っていない）
// 照準の印（#lockMk）は狙い続け、撃たない間は点線で薄く出す。入門コース・練習場は従来どおり。?autoFireGate=0 で外せる。
// 弾の記録（自動で撃った数とその距離・理由、弾切れの秒数、手動射撃で遊んだか manual）はプレイ記録の diagnostics.gun に乗せる（記録の送信と同じ扱い）。
import { lipAhead } from './zombie-fall.js?v=20261216-bossfall-v1';

export const GATE = Object.freeze({
  near: 7,          // m（水平）：近接の区切り。gun-recoil.js の「連射」の距離と同じ。ノーマル終盤 6.8 m/s で約1秒で届く
  below: 2,         // m：これより低い所にいて登っていない追手は、すぐには届かない
  far: 15,          // m（水平）：これより遠くは撃たない（縁・登りでも）。gun-recoil.js の「単発」の距離。12/06 の計測で、
                    //   縁の撃ち落としを 25 m まで撃つと、遠くの縁で弾を使い切るランが出た（docs の表 1）
  climbKinds: ['pillar', 'ladder', 'leap'], // 壁を登る・はしご・隙間の跳び移り（当たると act が消えて落ちる）
  cache: .1,        // s：同じ相手の判断を使い回す時間（縁の判定はレイを最大13本飛ばす）
});
export const DIST_EDGES = [4, 7, 11, 15];   // 撃った距離の区切り（m）：<4, 4-7, 7-11, 11-15, 15+

// 撃つか。lip() は縁までの距離か null を返す（必要なときだけ呼ぶ）。
export function decide(player, target, lip, cfg = GATE) {
  if (!player || !target) return { fire: true, why: 'none' };
  const dx = target.pos.x - player.pos.x, dz = target.pos.z - player.pos.z, flat = Math.hypot(dx, dz);
  if (flat > cfg.far) return { fire: false, why: 'far' };
  if (target.act && cfg.climbKinds.includes(target.act.kind)) return { fire: true, why: 'climb' };
  const below = player.pos.y - target.pos.y > cfg.below;
  if (flat <= cfg.near && !below) return { fire: true, why: 'near' };
  if (flat > .3 && lip && lip(dx / flat, dz / flat) != null) return { fire: true, why: 'ledge' };
  return { fire: false, why: below ? 'below' : 'far' };
}

export function bucketOf(distance, edges = DIST_EDGES) {
  let i = 0; while (i < edges.length && distance >= edges[i]) i++;
  return i;
}

export function createStats() {
  // shots: 実際に撃った弾を、撃つと決めた理由で（manual＝自動射撃の判断なしで撃った弾）。dist: その水平距離の内訳。
  // holdS: 狙っているが温存した秒数。magS: 弾倉が空（装填中を含む）の秒数。emptyS: 予備も尽きて撃てない秒数。
  // ammo: 30・60・90・120 秒時点の残り（弾倉＋予備）。
  return { v: 1, shots: { near: 0, ledge: 0, climb: 0, none: 0, manual: 0 }, dist: [0, 0, 0, 0, 0], holdS: 0, magS: 0, emptyS: 0,
    firstEmpty: null, ammo: [], gate: true };
}

export function installAutoFireGate(game, opts = {}) {
  const { c, z, Et } = game;
  const params = new URLSearchParams(location.search);
  const off = params.get('autoFireGate') === '0' || !!window.skyGuidedMode || !!window.skyPracticeMode;
  const recoil = window.skyGunRecoil;
  if (!recoil || typeof recoil.canAutoFire !== 'function') return null;
  const cache = new WeakMap();
  let stats = createStats(); stats.gate = !off;
  const lipFor = target => (dx, dz) => lipAhead(target.pos.x, target.pos.y, target.pos.z, dx, dz, game.raycast, game.oe);
  function judge(target) {
    const hit = cache.get(target);
    if (hit && z.t - hit.t >= 0 && z.t - hit.t < GATE.cache) return hit.r;
    const r = decide(c, target, game.raycast ? lipFor(target) : null);
    cache.set(target, { t: z.t, r });
    return r;
  }
  const original = recoil.canAutoFire.bind(recoil);
  let pending = null, shotsSeen = 0;
  recoil.canAutoFire = target => {
    if (!target?.pos) return original(target);
    // 外しているとき（?autoFireGate=0・入門・練習場）も、撃った数と距離は同じ物差しで数える（前後の比較用）
    const r = off ? { fire: true, why: 'none' } : judge(target);
    if (!r.fire) return false;
    const ok = original(target);
    if (ok !== false) pending = { why: r.why, bucket: bucketOf(Math.hypot(target.pos.x - c.pos.x, target.pos.z - c.pos.z)), t: z.t };
    return ok;
  };

  // 照準の印：狙っているが撃たない間は点線で薄く（「見えているけど温存中」）
  const mark = document.getElementById('lockMk');
  if (mark && !document.getElementById('autoFireGateStyle')) {
    const style = document.createElement('style'); style.id = 'autoFireGateStyle';
    style.textContent = '.lockmk.on.hold{opacity:.38;border-style:dashed}';
    document.head.append(style);
  }
  let last = -1, held = false;
  function tick() {
    const t = z.t;
    const fired = window.__game?.stats?.shots ?? 0;
    if (t < last || fired < shotsSeen) { stats = createStats(); stats.gate = !off; shotsSeen = fired; pending = null; }   // 新しいラン
    if (fired > shotsSeen) {
      const n = fired - shotsSeen, mine = pending && t - pending.t < .5 ? pending : null;
      stats.shots[mine ? mine.why : 'manual'] += n;
      if (mine) stats.dist[mine.bucket] += n;
      shotsSeen = fired; pending = null;
    }
    const dt = last >= 0 && t > last ? Math.min(.25, t - last) : 0;
    last = t;
    const playing = game.modeRef() === 'play' && !z.over;
    let hold = false;
    if (!off && playing && game.U.gunOn && game.U.autoFire) {
      const target = game.aimLock?.();
      hold = !!(target && !target.dead && !judge(target).fire);
    }
    if (hold !== held) { held = hold; mark?.classList.toggle('hold', hold); }
    if (playing && dt > 0) {
      if (hold) stats.holdS += dt;
      const held = game.U.gunOn || !!window.skyWeaponDrops?.ranDry?.(); // 12/25: a spent gun is dropped, the dry time still counts
      if (Et.ammo <= 0 && held) stats.magS += dt;
      for (const at of [30, 60, 90, 120]) if (last - dt < at && t >= at - .05 && stats.ammo.length < at / 30) stats.ammo.push(Math.max(0, Et.ammo) + Math.max(0, Et.reserve));
      if (Et.ammo <= 0 && Et.reserve <= 0 && held) {
        stats.emptyS += dt;
        if (stats.firstEmpty == null) stats.firstEmpty = Math.round(t * 10) / 10;
      }
    }
  }
  const frame = () => { tick(); requestAnimationFrame(frame); };
  if (!opts.noLoop) requestAnimationFrame(frame);

  const snapshot = () => ({ ...stats, manual: !game.U.autoFire, shots: { ...stats.shots }, dist: stats.dist.slice(),
    ammo: stats.ammo.slice(), holdS: Math.round(stats.holdS * 10) / 10, magS: Math.round(stats.magS * 10) / 10, emptyS: Math.round(stats.emptyS * 10) / 10 });
  const probe = window.skyTelemetryProbe;
  if (probe && typeof probe.snapshot === 'function' && !probe.__gunGate) {
    const base = probe.snapshot.bind(probe);
    probe.snapshot = t => { const s = base(t); return s && typeof s === 'object' ? { ...s, gun: snapshot() } : s; };
    probe.__gunGate = true;
  }
  const api = { config: GATE, get off() { return off; }, judge, snapshot, tick };
  window.skyAutoFireGate = api;
  return api;
}

if (typeof window !== 'undefined' && window.__skyInternals && !window.skyAutoFireGate) installAutoFireGate(window.__skyInternals);
