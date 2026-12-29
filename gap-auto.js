// 走るだけの跳び（2026-12-24、docs/GAP_LEAP_2026-12-24.md）。本人「移動先がある場合は自動で、その先にジャンプでいいのでは？（なので基本手動でジャンプしない限りは落ちない）」。
// 走って縁に来たら、着く所を先に決めて（gap-trick.js の planRun）、そこに着く弧で跳ぶ。押さなくてよい。行ける所も速さも、ふつうのジャンプより増えない。
// スイッチは vault-switch.js の auto（12/25 から既定。`?gapAuto=0` で前）。前の自動ジャンプ（flow-feel.js の gapAt。かんたん操作の人だけ）の代わりに出る。
//   ・踏み切りはここで直に行う（c.jumpBuf を立てない）＝乗り越えの技・決め技・かわしの「押した」に数えない。
//   ・宙の間は、決めた点へ向かう速さに毎コマ直す（edge-assist.js の着地補助の口から air を呼ぶ）。スティックを大きく外せば（60° より）やめて、ふつうの物理に戻る。
//   ・出さない所（上の床・3 m より深い所・狭い所・広い隙間・仕掛けの前・着く所に追手）では、今までどおり縁で止まる。
import { GAP, GAP_RUN, planRun, runArc, arcAt, runClear } from './gap-trick.js?v=20261229-window-v1';
(() => {
  if (!window.SKY_VAULT?.auto || window.skyGapAuto) return;
  const I = window.__skyInternals, { c, U } = I, G = GAP.gravity;
  let enabled = true, plan = null, armed = false, launched = false, age = 0, last = null, lastWhy = null, wait = 0, lastT = 0, count = 0, hush = 0, held = null; const SKIP = new Set(['state', 'idle', 'busy', 'slow', 'side', 'landing']);
  const solid = b => !b.off && b.solid !== false && b.type !== 'rail' && b.maxY - b.minY > .04, inside = (b, x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
  const world = {
    ground(x, z, lo, hi) { for (const b of I.near(x, z, x, z)) if (b.maxY >= lo && b.maxY <= hi && solid(b) && inside(b, x, z)) return true; return false; },
    tops(x, z, lo, hi) { const out = []; for (const b of I.near(x, z, x, z)) if (b.maxY >= lo && b.maxY <= hi && b.type !== 'mono' && solid(b) && inside(b, x, z)) out.push(b.maxY); return out.length > 1 ? out.sort((p, q) => q - p) : out; },
    free: (x, y, z, r, h) => I.oe(x, y, z, r, h),
  };
  // 道の上の仕掛け（同じ跳びで先につかむ物）。鉄棒・ジップ・復帰ロープは弧の上の点から、はしご・取っ手・樽は道の線から見る。
  function gadget(p) {
    const { lip: L, d, D, arc: a } = p, y0 = L.y;
    const hit = (x, y, z, r) => { const q = (x - L.x) * d.x + (z - L.z) * d.z, side = Math.abs((x - L.x) * -d.z + (z - L.z) * d.x); return q > -.6 && q < D + 1.4 && side < r && y > y0 + .3 && y < y0 + 3.6; };
    for (const l of I.mo || []) if (hit(l.x, Math.min(l.y1, Math.max(l.y0, y0 + 1)), l.z, .9) && d.x * -l.nx + d.z * -l.nz > .3) return 'ladder';
    const H = window.skyLedgeHang, holds = H?.holds?.length && H.findGrab ? H.holds : null;   // 取っ手：弧の上で、本編と同じ条件でつかむか
    const R = window.SKY_ROPE_STATIONS, bars = window.skySwing?.course?.bars || [], zips = I.$a || [];
    for (let t = 0; t <= a.T + .001; t += .05) {
      const x = L.x + d.x * a.vh * t, z = L.z + d.z * a.vh * t, y = y0 + a.vy * t - G * t * t / 2;
      for (const n of zips) if (Math.hypot(x - n.a[0], z - n.a[2]) <= 2.4 && y <= n.a[1] - .8 && y >= n.a[1] - 3.4) return 'zip';
      for (const b of bars) { const e = b.direction || [d.x, d.z], across = (x - b.at[0]) * -e[1] + (z - b.at[2]) * e[0], along = (x - b.at[0]) * e[0] + (z - b.at[2]) * e[1]; if (b.at[1] - y > .5 && Math.abs(across) < (b.width || 1.6) / 2 + .6 && Math.hypot(along, b.at[1] - y) < 3.25) return 'bar'; }
      if (holds && H.findGrab(holds, { x, y, z }, { x: d.x * a.vh, z: d.z * a.vh }, d)) return 'hold';
      if (R) for (const r of R.STATIONS) if (Math.hypot(x - r.px, z - r.pz) <= R.GRAB.r + .2 && y >= r.parkY - R.GRAB.dyLow - .2 && y <= r.parkY + R.GRAB.dyHigh + .2) return 'rope';
    }
    // 窓破りダイブ：線がガラスの面を横切る跳びは、押した人だけ（見せ場。走るだけで割れない。flow-vault.js の gimmick と同じ見方）
    const W = window.SKY_WINDOW_DIVE?.PANE; if (W && Math.abs(d.x) > .1) { const s = (W.x - L.x) / d.x, z = L.z + d.z * s; if (s > 0 && s < D + 2.2 && z > W.minZ - .4 && z < W.maxZ + .4 && Math.max(y0, p.y) < W.maxY && y0 + 1.35 > W.minY) return 'window'; }
    return window.skyFlowVault?.wallRun?.({ from: L, d, land: D, T: a.T, y0, vy: a.vy, y: p.y }) || null;   // ふつうに跳ぶと壁走りに入る壁の横（決め技と同じ見方）
  }
  // 弧の途中（着く点の手前）に、体の前の「よじ登りが届く高さ」の別の縁があるか：エンジンは空中でも前の縁をつかむので、着く床より上の梁に吸われる（設計書 4.4）
  function ledge(p) {
    const { lip: L, d, D, arc: a } = p;
    for (let t = .08; t < a.T - .04; t += .04) { const s = a.vh * t, y = L.y + a.vy * t - G * t * t / 2;
      for (const f of [.35, .6]) { if (s + f > D - .2) continue; const x = L.x + d.x * (s + f), z = L.z + d.z * (s + f);
        for (const b of I.near(x - .05, z - .05, x + .05, z + .05)) if (!b.off && b.solid !== false && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > y + .5 && b.maxY <= y + 2.1 && Math.abs(b.maxY - p.y) > .3 && b.minY < y + 1.75) return true; } }
    return false;
  }
  // 追手が 20 m より遠回りしないと来られない跳び（tools/gap/zcheck-auto.cjs で測った。踏み切り x,y,z → 着く所 x,y,z、どちらも 2.2 m 以内）：走るだけでは渡らない＝押した人だけ。
  //   走るだけで追手を置いていける所を作らないため。地図を変えたら測り直す。zombie-gaps.js に足して追手も跳べるようにしたら、ここから消す。
  const FAR = window.SKY_CANYON_MAP
    ? [[-12.8, 4.6, 0.5, -8.5, 4.6, 0.8], [-4, 6.2, -25.8, -4, 3.5, -28.3], [-4, 6.2, -25.8, -1.7, 3.5, -28.3], [-4, 6.2, -25.8, -6.3, 3.5, -28.3], [-0.8, 3, -22.7, -1.8, 3.6, -21.1], [5.0, 6.2, -25.8, 6.5, 3.5, -28.8], [5.1, 6.2, -25.8, 2.8, 3.5, -28.5], [9, 6.2, -25.8, 9, 3.5, -28.3], [9, 6.2, -25.8, 11.3, 3.5, -28.3], [24.0, 7.6, -3.1, 20.3, 4.6, -2.9], [23.9, 7.6, -1.0, 20.3, 4.6, 0.5], [24.0, 7.6, 2.1, 20.2, 4.6, 2.6], [23.9, 7.6, 0.1, 20.3, 4.6, 2.6], [23.9, 7.6, -1.0, 20.3, 4.6, -1.9],
      [-12.6, 4.6, 0.5, -9.1, 4.6, 3.1], [-12.6, 4.6, 0, -9, 4.6, -1.8], [5.6, 3.4, -12.9, 5.8, 3.7, -8.9], [23.8, 7.6, -3.1, 19, 4.6, -5.3], [-57.5, 3.5, 9, -53.3, 3.5, 7.9]]   // 2 行め：12/25 その 2（幅 4 m まで跳ぶようにした分）
    : [[-46.7, 11.9, 1.4, -51.6, 10.7, 2.9], [-43.1, 11.2, -3.0, -40.7, 11.5, -6.5], [-42.6, 12, -7, -40.8, 11.5, -7], [-41.1, 11.5, -7, -43, 12, -7], [-41.0, 11.5, -5.9, -43.1, 11.2, -2.6], [0.3, 4, 14.3, 1.2, 4, 12.1], [1, 4, 12.8, 1, 4, 15.1], [1, 4, 12.9, -1.6, 4, 14.6],
      [-6, 0, -24, -10.3, 0, -24], [18, 0, -24.2, 13.7, 0, -24], [18, 0, -18.7, 18, 0, -23], [13.9, 0, -22.7, 14.4, 0, -18.4], [13.9, 0, -18.7, 13.8, 0, -23], [1.7, 4, -12, 4.7, 1.1, -12], [48, 3, 1.5, 51.8, 3.6, 1.5], [-49.2, 3.6, 3.3, -52.4, 3.4, 4.2]];
  const FREE = window.SKY_TRAP_FIX?.free || [];   // 追手も跳べるようにした隙間（trap-spots.js、12/29）
  if (!window.SKY_CANYON_MAP && FREE.length) for (let i = FAR.length - 1; i >= 0; i--) if (FREE.some(q => Math.hypot(FAR[i][0] - q[0], FAR[i][1] - q[1], FAR[i][2] - q[2]) < .3 && Math.hypot(FAR[i][3] - q[3], FAR[i][4] - q[4], FAR[i][5] - q[5]) < .3)) FAR.splice(i, 1);
  const far = p => FAR.some(q => Math.hypot(p.lip.x - q[0], p.lip.y - q[1], p.lip.z - q[2]) < 2.2 && Math.hypot(p.x - q[3], p.y - q[4], p.z - q[5]) < 2.2);
  // 着く点のそばに追手がいれば跳ばない。走りの速さのまま下の床へ遠く降りるとき（gap-trick.js の dropRun）は、宙の 0.7〜0.9 秒のあいだに追手も寄って来るので、広く見る（追手から 3.2 m 離れた所まで縮める。無ければ、今までの手前の点へ）。
  //   0.9 m のままだと、降りる先の 4〜8 m に追手がいるとき、噛まれる回数が 72 → 98（153 回中）に増えた。3.2 m で 73 に戻り、後ろから追われるときの良さ（40 → 21）は残る。
  const NEAR = { land: .9, far: 3.2 };
  function chaser(p) { const r = p.level || p.D <= p.gap + 1.05 ? NEAR.land : NEAR.far; for (const q of I.Jt) if (!q.dead && !q.remove && Math.abs(q.pos.y - p.y) < 1.5 && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < r) return true; return false; }
  const block = p => (far(p) ? 'far2' : null) || gadget(p) || (ledge(p) ? 'ledge2' : null) || (chaser(p) ? 'landing' : null);
  const limits = () => ({ run: U.sprintSpeed || 6, jumpVel: U.jumpVel || 7.2, body: c.r });
  // 進む操作をしているか（エンジンの読み方と同じ）：フック・緊急退避で着いた勢いのまま、触っていないのに次の床へ跳び降りていた（12/25）。
  const pushing = () => { const k = I.keys || {}, q = I.inputState || {}; return !!(k.KeyW || k.KeyS || k.KeyA || k.KeyD || k.ArrowUp || k.ArrowDown) || !!q.on && Math.hypot(q.x || 0, q.y || 0) > .18; };
  // 走り出したばかり（12/25 その 2）：縁まで 1 m 無い所から走り出すと、縁のブレーキ（edge-assist.js）が先に効いて走りの速さにならず、跳べる所の前で止まっていた。
  //   倒し切って同じ向きへ押し続けていれば（動いていれば PUSH[0] 秒、縁で止まっていれば PUSH[1] 秒）、走っているのと同じに見る。そっと倒した歩きは、今までどおり縁で止まる。
  const SLOW = Object.freeze({ ...GAP_RUN, fan: GAP_RUN.slowFan }), PUSH = [.1, .22]; let push = 0, wx = 0, wz = 0, wished = -1;
  function wish(x, z, magnitude, limit, dt) {   // edge-assist.js の steer が、床の上の毎歩、入力の向きと出したい速さを渡す
    const full = magnitude > 0 && limit >= (U.sprintSpeed || 6) * GAP_RUN.minRate; wished = I.z.t;
    if (!full) { push = 0; return; } const n = Math.hypot(x, z) || 1; push = push > 0 && (x * wx + z * wz) / n > .94 ? push + dt : dt; wx = x / n; wz = z / n;
  }
  // 今の走りから跳べる所（出さないときは { why }）
  function look() {
    if (!c.onGround || c.state !== 'normal' || c.h < 1.5) return { why: 'state' };
    if (!pushing()) return { why: 'idle' };
    if (window.skyBite?.locked || window.skyAutoDodge?.active || window.skySwing?.active || window.skyRopeSwing?.active?.() || window.skyLedgeHang?.active?.() || window.skyFlowVault?.active || window.skyAscent?.active || window.skySouthLine?.active) return { why: 'busy' };
    const v = Math.hypot(c.vel.x, c.vel.z), L = limits(), go = v >= L.run * GAP_RUN.minRate;
    if (!go && !(I.z.t - wished < .1 && push >= PUSH[v > 1.5 ? 0 : 1])) return { why: 'slow' };
    const hx = go ? c.vel.x / v : wx, hz = go ? c.vel.z / v : wz;
    if (-Math.sin(c.yaw) * hx - Math.cos(c.yaw) * hz < .9) return { why: 'side' };   // 体の向きと進む向きがそろっているときだけ
    if (go) return planRun(world, c.pos, { x: hx, z: hz }, v, L, GAP_RUN, block);
    let p = planRun(world, c.pos, { x: hx, z: hz }, L.run, L, SLOW, block);   // 走り出したばかり：同じ高さの床へ、ほぼ正面だけ
    //   正面が壁走りの壁の横だけは、走って来たときと同じ向きまでよける（12/29）：東の橋の切れ目の手前 0.6 m で止まった人が、前へ押し続けても縁から動けなかった（町でここだけ。渡れる幅が 0.3 m 広がっただけで、壁ぎわ 0.9 m は今も縁で止まる＝壁走りの場所）
    if (p.why === 'wallrun') { const q = planRun(world, c.pos, { x: hx, z: hz }, L.run, L, GAP_RUN, block); if (!q.why && q.level) p = q; }
    return p.why || p.level ? p : { why: 'slow' };
  }
  const on = () => enabled && !window.skyGuidedMode && !window.skyPracticeMode;
  // flow-feel.js の gapStep が毎コマ（操作を読む前に）呼ぶ。行き先がある間は armed（縁のブレーキを掛けない）。
  function step(dt) {
    armed = launched = false; const t = I.z.t; if (t < lastT - .5) reset(); lastT = t; wait = Math.max(0, wait - dt);
    if (plan) { age += dt; if (c.onGround || c.state !== 'normal') plan = null; else if (age > plan.arc.T + .04) drop(); }
    if (!on() || plan || wait > 0 || c.jumpBuf > 0 || window.skyLineMoves?.holding /* 12/29 つながる道：着いて次の技を待つ 0.9 秒は、足場から連れ出さない（line-moves.js） */) { held = null; return false; }
    if (hush > 0) { hush -= dt; return false; }             // 縁はあるのに行き先が無かった直後の 1/30 秒は探さない（縁に沿って走る間、毎回全部の向きを探さない）
    let p = look(); lastWhy = p.why || null;
    if (p.why) {
      const h = held; held = null;
      if (h && Math.max(h.s, h.s0) <= .35 && !SKIP.has(p.why)) return armed = launch(h, dt);   // 踏み切る直前（2〜3 cm 手前）まであった行き先が、境目の上で消えた：その行き先へ跳ぶ
      if (p.why !== 'far' && !SKIP.has(p.why)) hush = .03; return false;
    }
    held = p;
    const v = Math.hypot(c.vel.x, c.vel.z);
    armed = Math.max(p.s, p.s0) > (p.wide ? Math.max(GAP_RUN.wideTake, v * dt * 1.2) : Math.max(GAP_RUN.take, v * dt * 2.5)) || launch(p, dt);   // s0：まっすぐ先の縁。斜めに寄せる跳びでも、本当に縁へ来てから
    return armed;
  }
  function launch(p, dt) {
    const dx = p.x - c.pos.x, dz = p.z - c.pos.z, D = Math.hypot(dx, dz), L = limits();
    const a = p.low ? runArc(D, p.y - c.pos.y, p.v, L.jumpVel) : p.mid ? arcAt(D, p.y - c.pos.y, Math.min(L.jumpVel, Math.max(p.arc.vy, p.arc.vy * D / p.D))) : null, disc = L.jumpVel ** 2 - 2 * G * (p.y - c.pos.y), T = (L.jumpVel + Math.sqrt(Math.max(0, disc))) / G;
    const arc = a || { T, vy: L.jumpVel, vh: Math.min(p.v, D / T) };
    if (!runClear(world, c.pos, { x: dx / D, z: dz / D }, arc, L.body)) return false;   // 計画は縁から見た弧。実際の踏み切り（縁の少し手前）からの弧でも、頭・体が当たらないこと（天井に当たって手前へ落ちた）
    if (window.SKY_VAULT.gap) window.skyFlowVault?.hold?.({ x: dx / D, z: dz / D });   // 直後 0.2 秒の押しで、決め技に切り替えられるように計画を控える
    held = null; window.skyHookLanding?.cancel?.(); window.skyLandingRoll?.cancel?.();
    c.vel.x = dx / D * arc.vh; c.vel.z = dz / D * arc.vh; c.vel.y = arc.vy + G * dt / 2;   // エンジンは重力を先に引いてから動かすので、半コマ分だけ足す
    //   edgeJump：決めた所へ着くまでは切＝途中の梁・箱の縁をつかまない（つかんだ先から落ちた）。着くはずの時刻を過ぎたら入（drop）＝届かなかった時は、今までどおり縁をつかめる
    c.onGround = false; c.edgeJump = false; c.edgeOff = null; c.coyote = 0; c.airT = 0; c.wallKey = null; I.Tt?.jump?.();
    const stats = window.__game?.stats; if (stats) { stats.jumps++; stats.gapAuto = (stats.gapAuto || 0) + 1; }
    try { window.skyTelemetryProbe?.jumpAccepted(I.z.t, 'gap_auto'); } catch {}
    plan = { ...p, from: [c.pos.x, c.pos.y, c.pos.z], d: { x: dx / D, z: dz / D }, arc, D }; age = 0; wait = .15; launched = true; count++;
    last = { at: [+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)], deg: p.deg, gap: +p.gap.toFixed(2), D: +p.D.toFixed(2), dy: +p.dy.toFixed(2), to: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], low: p.low ? 1 : 0, T: +arc.T.toFixed(3) };
    return true;
  }
  // 宙の間（edge-assist.js の着地補助の代わり）：決めた点へ向かう速さに直す。返り値が真なら、着地補助は働かない。
  function air(ix, iz, magnitude) {
    if (!plan || c.onGround || c.state !== 'normal') return false;
    if (window.skyBite?.locked || window.skyAutoDodge?.active || c.vel.y > plan.arc.vy + .6 || c.vel.y < plan.arc.vy - G * (age + .04) - 1) { drop(); return false; }   // かわし・噛まれ・打ち上げ（爆破・跳ね台）が人を動かした・頭が天井に当たった
    if (magnitude > 0 && ix * plan.d.x + iz * plan.d.z < .5) { drop(); return false; }     // 大きく外へ倒した：別の所へ行きたい
    const dx = plan.x - c.pos.x, dz = plan.z - c.pos.z, D = Math.hypot(dx, dz);
    if (D > .05 && dx * plan.d.x + dz * plan.d.z > 0) { c.vel.x = dx / D * plan.arc.vh; c.vel.z = dz / D * plan.arc.vh; }
    return true;
  }
  function drop() { plan = null; if (!c.onGround && c.state === 'normal') c.edgeJump = true; }
  function reset() { plan = held = null; push = 0; wished = -1; armed = launched = false; age = wait = hush = 0; count = 0; }
  // 縁で止まっていても、倒し切って押し続けている向き（長さ 1）。無ければ null。広い隙間・高台の決め技が、走っているのと同じに見る（flow-vault.js、12/26）
  const pressing = () => push >= PUSH[0] && I.z.t - wished < .1 ? { x: wx, z: wz } : null;
  window.skyGapAuto = { step, air, look, wish, pressing, reset, world, block, GAP_RUN, get on() { return on(); }, get armed() { return armed; }, get launched() { return launched; }, get flying() { return !!plan; }, get plan() { return plan; }, get next() { return held; }, get last() { return last; }, get lastWhy() { return lastWhy; }, get count() { return count; },
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!v) reset(); } };
  document.body.dataset.skyGapAuto = 'on';
})();
