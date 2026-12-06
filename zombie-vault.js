// ゾンビ越え（2026-12-06）。近くのゾンビへ向かってジャンプすると、肩に手をついて頭上を越える。
// 跳ぶ・越える動き自体は従来の「踏み台」（各ページの Kf：上へ 9.5 m/s、前へ 7 m/s 以上、相手は 0.8 s よろける）。
// ここで足したもの：
//   1. 立ち止まっていても出る（Kf 側）。歩きより遅いときは体の向き、1.5 m 以内のゾンビだけ（走っているときは従来どおり 1.9 m）。
//   2. 体の動き（human-view.js が pose() を読む）：乗り越えの姿勢で前へ体を倒して越える。
//   3. ジャスト：ゾンビが攻撃の構えに入っている間（atkT > 0、0.3 s）か、構えに入る直前（1.2 m 以内・次の攻撃を待っていない）に跳ぶと、
//      周り 2.5 m のゾンビもまとめてよろける（1.0 s、外へ 3 m/s 押す。噛まれたときの押し返し bite-shove.js と同じ距離感）。
//      体は側転で越え、短い効果音と画面の光。失敗して噛まれたら従来どおり（噛まれ→押し返し）。
// 見た目と、ゾンビの「よろけ」だけ。人の速さ・スコア・ランキングの版は変えない。`?zombieVault=0` で 2・3 を外す（1 は Kf の変更なので残る）。
// 12/06（続き）状況別のかわし技を2つ足し、かわし技にスタミナを付けた（docs/DODGES_2026-12-06.md）：
//   4. 横からの身かわし：普通のジャンプの瞬間、横か後ろ 1.7 m 以内のゾンビが噛みつこうとしていたら、体を1回転ひねって
//      かわす（その相手の攻撃を消して 0.6 s よろけ）。跳び方は普通のジャンプのまま（速さを足さない）。
//   5. 壁蹴り前宙：背中に壁、前（前半分）2.6 m 以内にゾンビ 2 体以上でジャンプすると、壁を蹴って群れの頭上を前宙で越える。
//      跳び方は踏み台（Kf）と同じ数字（上へ stompUp、前へ 7.5 m/s）。前の群れは 0.5 s よろける。
//   スタミナ：3 回ぶん、3.5 s で 1 回ぶん戻る。使うのはジャスト・身かわし・壁蹴り前宙。切れていると、ジャストは普通の越え、
//   4・5 は出ない（普通のジャンプ）。フックには付けない。残りは使ったときだけ体の上に小さく出る。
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
  targetStun: 1.2,       // s ジャストのときの踏み台の相手
  stamina: 3, regen: 3.5,                                   // 回・s/回
  side: { radius: 1.7, ready: 1.3, duration: .55, stun: .6 },
  wall: { crowd: 2, radius: 2.6, behind: .65, speed: 7.5, duration: .78, stun: .5 }
});

// 横からの身かわしの相手：前（踏み台の範囲）ではなく、横か後ろで噛みつこうとしているゾンビ。fx,fz は進む向き（単位）。
export function sideThreat(zombies, player, fx, fz) {
  const S = ZOMBIE_VAULT.side;
  let best = null, bestD = S.radius;
  for (const z of zombies) {
    if (!z || z.dead || z.stalker || z.stun > 0 || !z.pos) continue;
    const ox = z.pos.x - player.x, oz = z.pos.z - player.z, d = Math.hypot(ox, oz);
    if (d >= bestD || d < .2 || Math.abs(z.pos.y - player.y) > 1.2) continue;
    if ((ox * fx + oz * fz) / d > .5) continue;              // 前は踏み台の担当
    if (!(z.atkT > 0 || (z.atkCD <= 0 && d < S.ready))) continue;
    best = z; bestD = d;
  }
  return best;
}

// 壁蹴り前宙の条件。free(x,y,z,r,h) は「その空間が空いている」（各ページの oe）。
export function wallFlipCrowd(zombies, player, fx, fz, free) {
  const W = ZOMBIE_VAULT.wall;
  const front = zombies.filter(z => z && !z.dead && !z.stalker && z.pos && Math.abs(z.pos.y - player.y) < 1.2 &&
    Math.hypot(z.pos.x - player.x, z.pos.z - player.z) < W.radius &&
    ((z.pos.x - player.x) * fx + (z.pos.z - player.z) * fz) > 0);
  if (front.length < W.crowd) return null;
  const wallBehind = !free(player.x - fx * W.behind, player.y + .35, player.z - fz * W.behind, .22, 1.1);
  if (!wallBehind) return null;
  // 越える道が空いているか（頭上と、群れの向こうの着地側の空中）。
  if (!free(player.x + fx * 1.4, player.y + 2.1, player.z + fz * 1.4, .3, .9)) return null;
  if (!free(player.x + fx * 3.2, player.y + 1.4, player.z + fz * 3.2, .3, .9)) return null;
  return front;
}

// スタミナ（時間で戻る分は使うときにまとめて足す）。t はゲーム時間 s。
export function staminaAt(state, t) {
  if (t < state.at) return ZOMBIE_VAULT.stamina; // ゲーム時間が巻き戻った＝新しいラン
  return Math.min(ZOMBIE_VAULT.stamina, state.left + Math.max(0, t - state.at) / ZOMBIE_VAULT.regen);
}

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
  // 身かわし：体を進む向きのまわりではなく、縦の軸で1回転ひねる（少し前へ倒して勢いを見せる）。
  if (just === 'side') return { pitch: .18 * Math.sin(Math.PI * p), twist: TAU * smooth(.04, .8, p), roll: 0, clip: 0 };
  // 壁蹴り前宙：最初の 0.16 は壁に足をついて体を後ろへ倒し、そこから前へ1回転（丸めた姿勢＝乗り越えの姿勢を進める）。
  if (just === 'wall') {
    const lean = -.5 * smooth(0, .14, p);
    return { pitch: lean + (TAU + .5) * smooth(.14, .9, p), twist: 0, roll: 0, clip: smooth(.12, .7, p) * (1 - smooth(.86, 1, p)) };
  }
  if (just) return { pitch: .25 * Math.sin(Math.PI * p), twist: 0, roll: TAU * smooth(.04, .82, p), clip: smooth(0, .7, p) };
  return { pitch: .55 * Math.sin(Math.PI * smooth(0, .9, p)), twist: 0, roll: 0, clip: smooth(0, .85, p) };
}

if (typeof window !== 'undefined') {
  const enabled = new URLSearchParams(location.search).get('zombieVault') !== '0';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let active = null, flashEl = null, pipsEl = null, pipsUntil = 0, pipsRaf = 0;
  const counts = { vaults: 0, just: 0, side: 0, wall: 0, empty: 0 };
  const stamina = { left: ZOMBIE_VAULT.stamina, at: 0 };
  let lastWhy = '';
  const gameT = () => window.__skyInternals?.z?.t ?? performance.now() / 1000;
  function spend() {
    const t = gameT(), left = staminaAt(stamina, t);
    if (left < 1) { counts.empty++; showPips(); return false; }
    stamina.left = left - 1; stamina.at = t; showPips();
    return true;
  }
  // 残りのスタミナ：使ったとき（切れていて出なかったときも）だけ、体の上に 2.2 s。
  function showPips() {
    if (!pipsEl) {
      pipsEl = document.createElement('div');
      pipsEl.id = 'dodgeStamina'; pipsEl.setAttribute('aria-hidden', 'true');
      Object.assign(pipsEl.style, { position: 'absolute', left: '0', top: '0', display: 'flex', gap: '4px', pointerEvents: 'none',
        zIndex: '7', transform: 'translate(-50%,-50%)', transition: 'opacity .25s', opacity: '0' });
      for (let i = 0; i < ZOMBIE_VAULT.stamina; i++) {
        const d = document.createElement('i');
        Object.assign(d.style, { display: 'block', width: '14px', height: '5px', borderRadius: '3px', background: '#7fe0c0',
          boxShadow: '0 0 0 1px rgba(10,30,26,.7)' });
        pipsEl.appendChild(d);
      }
      (document.getElementById('app') || document.body).appendChild(pipsEl);
    }
    pipsUntil = performance.now() + 2200;
    if (!pipsRaf) pipsRaf = requestAnimationFrame(paintPips);
  }
  function paintPips() {
    pipsRaf = 0;
    const left = staminaAt(stamina, gameT()), now = performance.now();
    const cam = window.__game?.debug?.camera, c = window.__skyInternals?.c;
    let shown = now < pipsUntil && cam && c;
    if (shown) {
      const e = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, x = c.pos.x, y = c.pos.y + 2.25, z = c.pos.z;
      const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = e[2] * x + e[6] * y + e[10] * z + e[14];
      const cx = P[0] * vx + P[4] * vy + P[8] * vz + P[12], cy = P[1] * vx + P[5] * vy + P[9] * vz + P[13], cw = P[3] * vx + P[7] * vy + P[11] * vz + P[15];
      if (cw <= .05) shown = false;
      else {
        const host = pipsEl.parentElement.getBoundingClientRect();
        pipsEl.style.left = ((cx / cw * .5 + .5) * host.width).toFixed(1) + 'px';
        pipsEl.style.top = ((.5 - cy / cw * .5) * host.height).toFixed(1) + 'px';
      }
    }
    [...pipsEl.children].forEach((d, i) => {
      const fill = clamp(left - i);
      d.style.opacity = fill >= 1 ? '1' : (.25 + .45 * fill).toFixed(2);
      d.style.background = fill >= 1 ? '#7fe0c0' : '#9aa7a3';
    });
    pipsEl.style.opacity = shown ? '1' : '0';
    if (shown) pipsRaf = requestAnimationFrame(paintPips);
  }
  function whoosh(sky, high) {
    sky.Mn?.(.12, high ? 2400 : 1500, .8, .26, 'bandpass');
  }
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
      if (just && !spend()) just = false;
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
    // 各ページの通常のジャンプ（N_）の直後に呼ばれる。状況に合えば、身かわし（4）か壁蹴り前宙（5）にする。
    jumped() {
      const sky = window.__skyInternals;
      if (!enabled || !sky) return false;
      const c = sky.c, U = sky.U;
      if (c.onGround || c.state !== 'normal' || Math.abs(c.vel.y - U.jumpVel) > .01) { lastWhy = 'not-a-jump'; return false; }
      const sp = Math.hypot(c.vel.x, c.vel.z);
      const fx = sp > 1 ? c.vel.x / sp : -Math.sin(c.yaw), fz = sp > 1 ? c.vel.z / sp : -Math.cos(c.yaw);
      const player = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
      const crowd = typeof sky.oe === 'function' ? wallFlipCrowd(sky.Jt, player, fx, fz, sky.oe) : null;
      const threat = crowd ? null : sideThreat(sky.Jt, player, fx, fz);
      if (!crowd && !threat) { lastWhy = 'no-situation'; return false; }
      if (!spend()) { lastWhy = 'no-stamina'; return false; }
      lastWhy = crowd ? 'wall' : 'side';
      const t = sky.z.t;
      if (crowd) {
        const W = ZOMBIE_VAULT.wall;
        c.vel.set(fx * W.speed, U.stompUp, fz * W.speed);
        for (const z of crowd) { z.atkT = 0; z.stun = Math.max(z.stun || 0, W.stun); z.lastHitT = t; z.act = null; }
        counts.wall++;
        active = { just: 'wall', age: 0, duration: W.duration };
        window.skyFlow?.addLink?.('justVault');
        justSound(sky); whoosh(sky, false); flash();
      } else {
        const S = ZOMBIE_VAULT.side;
        threat.atkT = 0; threat.stun = Math.max(threat.stun || 0, S.stun); threat.lastHitT = t; threat.act = null;
        counts.side++;
        active = { just: 'side', age: 0, duration: S.duration };
        window.skyFlow?.addLink?.('justVault');
        whoosh(sky, true);
      }
      document.body.dataset.skyZombieDodge = JSON.stringify({ kind: active.just, side: counts.side, wall: counts.wall, empty: counts.empty,
        stamina: +staminaAt(stamina, t).toFixed(2) });
      return true;
    },
    stamina: () => staminaAt(stamina, gameT()),
    get why() { return lastWhy; },
    // human-view.js から毎コマ。空中の通常の跳びの間だけ進める。
    step(dt, airborne) {
      if (!active) return null;
      active.age += dt;
      if (!airborne && active.age > .08 || active.age >= active.duration) active = null;
      return active;
    },
    pose() { return active ? { ...vaultPose(active.just, active.age / active.duration), just: active.just, kind: typeof active.just === 'string' ? active.just : active.just ? 'just' : 'vault', phase: clamp(active.age / active.duration) } : null; },
    get active() { return active; },
    cancel() { active = null; },
    reset() { active = null; for (const k in counts) counts[k] = 0; stamina.left = ZOMBIE_VAULT.stamina; stamina.at = gameT(); }
  };
}
