// ゾンビ越え（2026-12-06）。近くのゾンビへ向かってジャンプすると、肩に手をついて頭上を越える。
// 跳ぶ・越える動き自体は従来の「踏み台」（各ページの Kf：上へ 9.5 m/s、前へ 7 m/s 以上、相手は 0.8 s よろける）。
// ここで足したもの：
//   1. 立ち止まっていても出る（Kf 側）。歩きより遅いときは体の向き、1.5 m 以内のゾンビだけ（走っているときは従来どおり 1.9 m）。
//   2. 体の動き（human-view.js が pose() を読む）：乗り越えの姿勢で前へ体を倒して越える。
//   3. ジャスト：ゾンビが攻撃の構えに入っている間（atkT > 0、0.3 s）か、構えに入る直前（1.2 m 以内・次の攻撃を待っていない）に跳ぶと、
//      周り 2.5 m のゾンビもまとめてよろける（1.0 s、外へ 3 m/s 押す。噛まれたときの押し返し bite-shove.js と同じ距離感）。
//      体は側転で越え、短い効果音と画面の光。失敗して噛まれたら従来どおり（噛まれ→押し返し）。
// 見た目と、ゾンビの「よろけ」だけ。人の速さ・スコア・ランキングの版は変えない。`?zombieVault=0` で 2・3 を外す（1 は Kf の変更なので残る）。
// 12/06（続き）自動のかわし（auto-dodge.js）の体の動きもここで出す（play(kind, duration)。kind は over / spin / roll / crowd）。
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export const ZOMBIE_VAULT = Object.freeze({
  duration: .5,          // s 普通の越え
  justDuration: .6,      // s 側転
  justReady: 1.2,        // m 構えに入る直前とみなす距離
  crowdRadius: 2.5,      // m ジャストでよろける範囲
  crowdStun: 1.0,        // s
  crowdPush: 3,          // m/s 外へ（よろけ中は exp(-3.5 t) で止まるので約 0.9 m）
  targetStun: 1.2        // s ジャストのときの踏み台の相手
});

// zombies: { pos:{x,y,z}, atkT, atkCD, stun, dead, stalker }。player: { x, y, z }。
export function isJust(target, zombies, player) {
  const ready = z => !z.dead && !z.stalker && !(z.stun > 0) &&
    (z.atkT > 0 || (z.atkCD <= 0 && Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < ZOMBIE_VAULT.justReady && Math.abs(z.pos.y - player.y) < 1.2));
  return ready(target) || zombies.some(z => z !== target && z.atkT > 0 && !z.dead && !z.stalker &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < 1.6 && Math.abs(z.pos.y - player.y) < 1.2);
}

export function crowdAround(zombies, player, target) {
  return zombies.filter(z => z !== target && !z.dead && !z.stalker &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < ZOMBIE_VAULT.crowdRadius && Math.abs(z.pos.y - player.y) < 1.2);
}

// phase 0..1。pitch：前へ倒す（腰中心）。roll：側転（進む向きを軸に1回転）。clip：乗り越えの姿勢の進み。
export function vaultPose(just, phase) {
  const p = clamp(phase);
  // 自動のかわし（auto-dodge.js）。spin：縦の軸で1回転ひねる。roll：前へ飛び込んで丸まって1回転。
  // over：相手の頭上を前宙で越える。crowd：壁を蹴るように一度体を後ろへ倒し、群れの頭上を前宙で越える。
  // hop：動きを減らす設定のときの横っ跳び（回転なし）。
  if (just === 'hop') return { pitch: .12 * Math.sin(Math.PI * p), twist: 0, roll: 0, clip: 0 };
  if (just === 'spin') return { pitch: .18 * Math.sin(Math.PI * p), twist: TAU * smooth(.04, .8, p), roll: 0, clip: 0 };
  if (just === 'roll') return { pitch: TAU * smooth(.08, .88, p), twist: 0, roll: 0, clip: smooth(0, .3, p) * (1 - smooth(.8, 1, p)) };
  if (just === 'over') return { pitch: TAU * smooth(.1, .88, p), twist: 0, roll: 0, clip: smooth(.05, .6, p) * (1 - smooth(.85, 1, p)) };
  if (just === 'crowd') {
    const lean = -.5 * smooth(0, .14, p);
    return { pitch: lean + (TAU + .5) * smooth(.14, .9, p), twist: 0, roll: 0, clip: smooth(.12, .7, p) * (1 - smooth(.86, 1, p)) };
  }
  if (just) return { pitch: .25 * Math.sin(Math.PI * p), twist: 0, roll: TAU * smooth(.04, .82, p), clip: smooth(0, .7, p) };
  return { pitch: .55 * Math.sin(Math.PI * smooth(0, .9, p)), twist: 0, roll: 0, clip: smooth(0, .85, p) };
}

// 前宙の回転を、動く向きに合わせて後ろ宙・側宙に置き換える（spin のひねりと、踏み台の越えはそのまま）。
export function orient(pose, a) {
  if (!a || a.fwd === undefined || a.just === 'spin' || a.just === 'hop' || typeof a.just !== 'string') return pose;
  const f = a.fwd, s = a.side;
  if (Math.abs(f) >= Math.abs(s)) return f >= 0 ? pose : { ...pose, pitch: -pose.pitch };
  return { ...pose, roll: (s > 0 ? -1 : 1) * pose.pitch, pitch: 0 };
}

if (typeof window !== 'undefined') {
  const enabled = new URLSearchParams(location.search).get('zombieVault') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let active = null, flashEl = null;
  const counts = { vaults: 0, just: 0 };
  function flash() {
    if (reduced) return;
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.id = 'zombieVaultFlash';
      flashEl.setAttribute('aria-hidden', 'true');
      Object.assign(flashEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '6', opacity: '0',
        boxShadow: 'inset 0 0 90px 18px rgba(255,255,255,.55)', transition: 'opacity .35s ease-out' });
      (document.getElementById('app') || document.body).appendChild(flashEl);
    }
    flashEl.style.transition = 'none'; flashEl.style.opacity = '1';
    requestAnimationFrame(() => { flashEl.style.transition = 'opacity .35s ease-out'; flashEl.style.opacity = '0'; });
  }
  function justSound(sky) {
    const ctx = sky.Ut?.ctx;
    sky.Mn?.(.14, 1800, .9, .32, 'bandpass');
    if (!ctx || !sky.Ut.master || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const [f, g, d] of [[660, .09, .18], [990, .06, .26]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + d);
      a.gain.setValueAtTime(1e-4, t); a.gain.exponentialRampToValueAtTime(g, t + .01); a.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(a); a.connect(sky.Ut.master); o.start(t); o.stop(t + d + .02);
    }
  }
  window.skyZombieVault = {
    enabled, counts, isJust,
    // Kf（踏み台）が成功した直後に呼ばれる。just は Kf が相手の構えを消す前に判定した値。
    vaulted(target, dx, dz, just) {
      const sky = window.__skyInternals;
      if (!sky) return;
      counts.vaults++;
      const c = sky.c, player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
      let crowd = [];
      if (just) {
        counts.just++;
        target.stun = Math.max(target.stun, ZOMBIE_VAULT.targetStun);
        crowd = crowdAround(sky.Jt, player, target);
        for (const z of crowd) {
          const ox = z.pos.x - player.x, oz = z.pos.z - player.z, d = Math.hypot(ox, oz) || 1;
          z.stun = Math.max(z.stun, ZOMBIE_VAULT.crowdStun); z.atkT = 0; z.lastHitT = sky.z.t; z.act = null;
          z.vel.x += ox / d * ZOMBIE_VAULT.crowdPush; z.vel.z += oz / d * ZOMBIE_VAULT.crowdPush; z.vel.y = Math.max(z.vel.y, 1);
        }
        window.skyFlow?.addLink?.('justVault');
        justSound(sky); flash();
      }
      active = enabled ? { just: !!just, age: 0, duration: just ? ZOMBIE_VAULT.justDuration : ZOMBIE_VAULT.duration } : null;
      document.body.dataset.skyZombieVault = JSON.stringify({ just: !!just, crowd: crowd.length, vaults: counts.vaults, justs: counts.just });
    },
    // 自動のかわし（auto-dodge.js）が体の動きだけ頼む。
    // fwd・side：動く向きを体の向きで見た成分。後ろへ動くなら後ろ宙、横へなら側宙（体の向き＝カメラは変えない）。
    play(kind, duration, fwd = 1, side = 0) { if (enabled) active = { just: kind, age: 0, duration, fwd, side }; },
    // human-view.js から毎コマ。空中の通常の跳びの間だけ進める。
    step(dt, airborne) {
      if (!active) return null;
      active.age += dt;
      if (!airborne && active.age > .08 || active.age >= active.duration) active = null;
      return active;
    },
    pose() { return active ? { ...orient(vaultPose(active.just, active.age / active.duration), active), just: active.just, kind: typeof active.just === 'string' ? active.just : active.just ? 'just' : 'vault', phase: clamp(active.age / active.duration) } : null; },
    get active() { return active; },
    cancel() { active = null; },
    reset() { active = null; counts.vaults = counts.just = 0; }
  };
}
