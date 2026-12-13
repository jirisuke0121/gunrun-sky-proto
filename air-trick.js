// ジャンプ中の技（2026-12-06）。走って跳んだ空中で、もう一度ジャンプを押すと体だけが回る。
//   前宙（front）：膝を抱えて前へ1回転。上りの跳び・水平の跳び。
//   ひねり（twist）：体を開いたまま横に1回転。着地が踏み切りより 1.5 m 以上低い跳び。
// 見た目と FLOW の連続だけ：位置・速度・向き・当たり判定・カメラ・スコア・ランキングは変えない。
// 出る条件（数字の根拠は docs/AIR_TRICK_2026-12-06.md）：
//   空中で 0.15 s 以上・水平の速さ 4 m/s 以上・着地まで 0.5 s 以上ある（回り切れる跳びだけ）。1回の跳びで1回まで。
//   空中のジャンプ入力を先に使う物（壁ジャンプ・ジップ・フックなど）が使った押下では出ない：
//   本体の処理のあとで、まだ残っているジャンプ入力の立ち上がりだけを見る。
//   鉄棒の完璧な離し（swing-flip.js の前宙）・ロープ・滑空・ドカンの間は出ない（human-view.js が 'jump' の姿勢のときだけ渡す）。
// 2026-12-13 から既定で無効（本人「無駄に横回転する」。空中のジャンプはかわし・取っ手・壁ジャンプにも使うので、狙わずに出ていた）。`?airTrick=1` で有効。
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export const AIR_TRICK = Object.freeze({
  minAir: .15,        // s 踏み切りの押下と区別する
  minSpeed: 4,        // m/s 走って跳んだときだけ（立ち跳びの真上では回らない）
  minRemain: .5,      // s 着地まで。これ未満だと回り切る前に足が着く
  maxDuration: .62,   // s 回転の長さの上限（長い跳びでも間延びさせない）
  twistDrop: 1.5,     // m 着地がこれ以上低ければ横ひねり
  horizon: 1.6        // s 着地を探す長さ
});

// 着地（または壁）までの時間と、その高さ。freeAt(x, y, z) は体が入る所なら true。
export function forecastLanding(pos, vel, gravity, freeAt, step = 1 / 120) {
  for (let t = step; t <= AIR_TRICK.horizon; t += step) {
    const x = pos[0] + vel[0] * t, y = pos[1] + vel[1] * t - .5 * gravity * t * t, z = pos[2] + vel[2] * t;
    if (!freeAt(x, y + .03, z)) return { time: t, y };
  }
  return { time: AIR_TRICK.horizon, y: -Infinity };
}

// 押した瞬間に技を出すか。出すなら種類と長さを返す。
export function chooseTrick({ airTime, speed, remain, landY, y }) {
  if (airTime < AIR_TRICK.minAir || speed < AIR_TRICK.minSpeed || remain < AIR_TRICK.minRemain) return null;
  const duration = Math.min(AIR_TRICK.maxDuration, (remain - .06) * .85);
  return { kind: y - landY >= AIR_TRICK.twistDrop ? 'twist' : 'front', duration };
}

// phase 0..1。pitch は前転の向き（腰を中心に holder.rotation.x へ足す）、twist は体の向きへ足す、tuck は抱え込みの深さ。
export function trickPose(kind, phase) {
  const p = clamp(phase);
  if (kind === 'twist') {
    return { pitch: .22 * Math.sin(Math.PI * p), twist: TAU * smooth(.04, .86, p),
      tuck: .45 * smooth(0, .2, p) * (1 - smooth(.6, .9, p)) };
  }
  return { pitch: TAU * smooth(.03, .88, p), twist: 0,
    tuck: smooth(0, .18, p) * (1 - smooth(.66, .93, p)) };
}

export function createAirTrick(sky, { enabled = true } = {}) {
  const { c, U } = sky;
  const freeAt = (x, y, z) => sky.oe(x, y, z, c.r, 1.75);
  let active = null, prevBuf = 0, usedThisJump = false, count = 0, prevAir = 0;
  const api = {
    get active() { return active; },
    get count() { return count; },
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!enabled) active = null; },
    pose() { return active ? { ...trickPose(active.kind, active.age / active.duration), kind: active.kind, phase: clamp(active.age / active.duration) } : null; },
    cancel() { active = null; usedThisJump = false; },
    // eligible: この1コマの体が「空中の通常の跳び」の姿勢か（human-view.js が決める）。
    step(dt, eligible) {
      const buf = c.jumpBuf || 0, pressed = buf > prevBuf + 1e-4;
      prevBuf = buf;
      // A new airborne stretch (the game's air timer restarted) frees the one-trick-per-jump limit, even after a warp.
      const air = c.airT || 0;
      if (c.onGround || air < prevAir) usedThisJump = false;
      prevAir = air;
      if (active) {
        active.age += dt;
        if (!eligible || c.onGround || active.age >= active.duration) active = null;
        return active;
      }
      if (!enabled || !eligible || !pressed || usedThisJump) return null;
      const speed = Math.hypot(c.vel.x, c.vel.z);
      const land = forecastLanding([c.pos.x, c.pos.y, c.pos.z], [c.vel.x, c.vel.y, c.vel.z], U.gravity, freeAt);
      const pick = chooseTrick({ airTime: c.airT || 0, speed, remain: land.time, landY: land.y, y: c.pos.y });
      if (!pick) return null;
      active = { ...pick, age: 0 };
      usedThisJump = true; count++;
      window.skyFlow?.addLink?.('airTrick');
      sky.Mn?.(.09, 900, 1.1, .28, 'bandpass');
      document.body.dataset.skyAirTrick = JSON.stringify({ kind: pick.kind, duration: +pick.duration.toFixed(3), count });
      return active;
    }
  };
  return api;
}
