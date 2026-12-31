// 疾走感（2026-12-23、docs/RUSH_FEEL_2026-12-23.md）。本人の参考動画 3 本（TACHYON FLOW の開発動画）と同じ物差しで測ると、
// 床が流れる速さは同じ（画面の高さの 1.2〜1.4 倍/秒）で、違ったのは 4 つ：
//   1. カメラが人に固定（人が画面の真ん中に貼り付いたまま。横の動き ±2%、参考は ±10%）
//   2. 水平線がまったく傾かない（壁走りのほかは 0°、参考は曲がりで 13° まで）
//   3. 足音の間隔 0.34 秒・脚の間隔 0.28 秒（参考は 0.21 秒）
//   4. 速い技（滑り・フック・打ち上がり）でも視野がほとんど広がらない
// ここはカメラの置き場所・傾き・視野と、足の運び（絵と音）だけ。走る速さ・跳ぶ高さ・当たり・追手・点は変えない。`?rush=0` で前。
(() => {
  const sky = window.__skyInternals;
  if (!sky || window.skyRush) return;
  const params = new URLSearchParams(location.search);
  if (params.get('rush') === '0' || window.skyGuidedMode) return;   // 入門は、案内の印とカメラの場面を今のまま使う
  const { c, U, z } = sky;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));
  const soft = (x, m) => m * Math.tanh(x / m);             // m を超えない（手前はそのまま、近づくほど詰まる）
  const RUSH = {
    lag: .15, settle: .75, turn: .35,                       // 人に追いつくまでの秒数・前後のずれが元の距離へ戻る秒数・曲がりを見る秒数
    back: 1.25, front: .55, side: .8, up: .5, down: .5,     // ずれの上限（m）：引き離される・寄る・横・上がるとき・落ちるとき
    roll: .22, rollMax: .17,                                // 横のずれ 1 m あたりの傾き（rad）と上限（約 10°）
    slideNear: 1.1,                                         // 滑りの間は低く寄る（m）
    fov: 13, fovFrom: 6.2, fovTo: 11.5,                       // 走り（6 m/s）より速い分だけ広げる視野角
    trick: 4,                                                // 決め技の勢い（flow-vault.js の rush）が続く間に足す視野角（12/25。7.5 m/s だけでは 2° しか広がらず、速くなったのが見えなかった）
    stride: params.get('runCapture') === '1' ? 3.3 : 2.85,                                           // 走りの 2 歩ぶんの長さ（m）。前は絵 3.36・音 4.05。記録した人の走りは、足が床で滑らない長さ
    bank: .40, bankGain: .13, lean: params.get('runCapture') === '1' ? .03 : .12,                    // 体を曲がりの内側へ倒す上限と効き・走りの前傾の足し分（rad）
  };
  const scale = reduced ? .3 : 1;
  const L = { f: 0, slow: 0, s: 0, y: 0, vx: 0, vz: 0 }, last = { x: 0, y: 0, z: 0, on: false };
  const out = { x: 0, y: 0, z: 0, roll: 0 };
  let amount = 1, roll = 0, slide = 0, fov = 0, patched = false, speed = 0;
  // dL/dt = v − L/τ の厳密な解（コマの長さがばらついても、同じ速さなら同じずれ＝カクつかない）
  const follow = (value, v, tau, dt) => { const e = Math.exp(-dt / tau); return value * e + v * tau * (1 - e); };
  function reset() { L.f = L.slow = L.s = L.y = L.vx = L.vz = 0; last.on = false; roll = slide = fov = speed = 0; }

  // human-view.js が、三人称のカメラを置く直前に毎コマ呼ぶ。forward・right はカメラの向き、footY は見た目の足の高さ、distance・base は今の追う距離と視野角。
  // hold：別の処理（かわしの見せ方・寺の塔の登り）がカメラを持っている間は 0 へ戻す。
  function frame(dt, footY, forward, right, hold, distance = 3.5, base = 78, off = null) {   // off：見せる足元のずれ（flow-smooth.js。棒をつかむ・離す所で、当たりの体が 1 コマに動く分を消す）
    if (sky.modeRef() !== 'play') { if (sky.modeRef() !== 'pause') { reset(); out.x = out.y = out.z = out.roll = 0; } return out; }
    if (!patched && window.skyDash) { patched = true; const before = window.skyDash.fov; window.skyDash.fov = base => before(base) + fov; }
    if (dt > 0) {
      const px = c.pos.x + (off?.x || 0), pz = c.pos.z + (off?.z || 0), dx = px - last.x, dy = footY - last.y, dz = pz - last.z, step = Math.hypot(dx, dy, dz);
      const jumped = !last.on || step > Math.max(1.2, 45 * dt);   // 復帰・瞬間移動は動きに数えない
      last.x = px; last.y = footY; last.z = pz; last.on = true;
      if (jumped) { L.f = L.slow = L.s = L.y = L.vx = L.vz = roll = 0; } else {
        const h = Math.hypot(forward.x, forward.z) || 1, vx = dx / dt, vz = dz / dt;
        const vf = (vx * forward.x + vz * forward.z) / h;
        // 横は、画面の横へ走る分＋曲がりの分（少し前の進む向きとの差。カメラが真後ろに付いている曲がりでも出る）
        L.vx = ease(L.vx, vx, dt, 1 / RUSH.turn); L.vz = ease(L.vz, vz, dt, 1 / RUSH.turn);
        const vs = (2 * vx - L.vx) * right.x + (2 * vz - L.vz) * right.z;
        L.f = follow(L.f, vf, RUSH.lag, dt); L.s = follow(L.s, vs, RUSH.lag, dt); L.y = follow(L.y, dy / dt, RUSH.lag * .7, dt);
        L.slow = ease(L.slow, L.f, dt, 1 / RUSH.settle);          // 前後は変わり目だけ：走り続ければ今までの距離に戻る
        speed = ease(speed, Math.hypot(vx, vz, dy / dt * .6), dt, 12);
      }
      amount = ease(amount, hold ? 0 : 1, dt, hold ? 14 : 5);
      slide = ease(slide, c.state === 'slide' ? 1 : 0, dt, c.state === 'slide' ? 5 : 4);
      const aiming = window.skyHumanView?.isFiring ? .35 : 1;
      const tilt = U.camRoll > 0 ? clamp(U.camRoll / .36, 0, 1.5) : 0;   // 設定の「カメラの傾き」を 0 にしている人には傾けない
      roll = ease(roll, reduced || c.state === 'wallrun' ? 0 : clamp(-soft(L.s, RUSH.side) * RUSH.roll, -RUSH.rollMax, RUSH.rollMax) * tilt * aiming, dt, 7);
      fov = ease(fov, RUSH.fov * scale * smooth(RUSH.fovFrom, RUSH.fovTo, speed) + (window.skyFlowVault?.rush > 0 && speed > RUSH.fovFrom ? RUSH.trick * scale : 0), dt, 9);
    }
    const k = amount * scale, gap = L.f - L.slow;
    // 視野を広げた分だけ近づく：人の大きさは変わらず、まわりだけが速く流れる
    const open = fov > .05 ? 1 - Math.tan((base - fov) * Math.PI / 360) / Math.tan(base * Math.PI / 360) : 0;
    const hook = window.skyHookShow?.camera(dt, forward, right, distance, hold);   // 12/26 フックで引かれている間は、綱が体の陰から出るだけ横へ・少し近くへ（hook-show.js、?hookShow=0 で無し）
    const f = distance * open * amount + (hook?.near || 0) * amount - (gap > 0 ? soft(gap, RUSH.back) : soft(gap, RUSH.front)) * k + RUSH.slideNear * slide * amount;
    const s = hook?.side ? soft(-soft(L.s, RUSH.side) * k + hook.side * amount, 2.6) : -soft(L.s, RUSH.side) * k, y = -(L.y > 0 ? soft(L.y, RUSH.up) : soft(L.y, RUSH.down)) * k;
    out.x = forward.x * f + right.x * s; out.z = forward.z * f + right.z * s; out.y = forward.y * f + right.y * s + y;
    out.roll = roll * amount;
    return out;
  }
  window.skyRush = { config: RUSH, frame, reset,
    get stride() { return RUSH.stride; }, get bank() { return RUSH.bank; }, get bankGain() { return RUSH.bankGain; }, get lean() { return RUSH.lean * scale; },
    // 本体の足音の刻み（1 m あたり。π で 1 歩）。走りの間は脚の絵と同じ間隔に、歩きは前のまま。
    pace: v => window.skyFlowVault?.up ? 0 : v > U.walkSpeed + .15 ? 2 * Math.PI / RUSH.stride : 1.55,
    get state() { return { back: +(L.f - L.slow).toFixed(3), side: +L.s.toFixed(3), up: +L.y.toFixed(3), roll: +roll.toFixed(4), fov: +fov.toFixed(2), slide: +slide.toFixed(2), amount: +amount.toFixed(2), speed: +speed.toFixed(2) }; } };
  document.body.dataset.skyRush = 'on';
})();
