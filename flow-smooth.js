// 技のつなぎ目をなめらかにする（2026-12-28、docs/TOWN_LINE_2026-12-27.md の 12 章。本人「全体的に動きかくついてない？滑らかに」）。
//   通しを 1/60 秒ずつ記録して体の点の動きを数えると、かくつきはゲームの絵そのものにあった：
//   ① 滑り台は 0.2 m の段なので、体が 5 コマごとに 20 cm ずつ落ちていた ② 棒をつかむ・離す・着く境目で、体が 1 コマに最大 1.4 m 跳んでいた
//   ③ 技と技の間に、別の姿勢（着地・ふつうの跳び）が 1 コマだけ挟まっていた ④ 姿勢の並びが折れ線なので、決めの形で手足が急に止まっていた
// 絵とカメラだけ。人の位置・速さ・当たり・点は変えない。?flowSmooth=0 で前。
//   使い方（human-view.js）：root（毎コマの始め・見せる足元）→ blend（姿勢の重み）→ turn（体の回り）→ place（体の位置）→ aim（カメラの注目点）。
(root => {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), len = v => Math.hypot(v[0], v[1], v[2]);
  // 残り x・その速さ v を、行き過ぎずに 0 へ（臨界減衰。コマの長さがばらついても同じ曲線）
  const settle = (s, w, dt) => { const e = Math.exp(-w * dt); for (let i = 0; i < 3; i++) { const b = s.v[i] + w * s.x[i]; s.x[i] = (s.x[i] + b * dt) * e; s.v[i] = (s.v[i] - w * b * dt) * e; } };
  const R = Object.freeze({ pose: 17, turn: 15, place: 17, climb: 24, view: 13, far: 2.8, grab: 4.5, hold: 2, window: .055, tilt: .8 });
  // 段の角を結んだ線の高さ − 今乗っている段の高さ（滑る坂の上だけ）。体のまんなかの所で読む
  function nose(p, r, solids) {   // 乗っている段は、足元の高さで選ぶ（速いと、1 コマの終わりには体がもう段の先へ出ている）
    let b = null, best = 1e9; for (const s of solids) if (s.slideSlope && !s.off && Math.abs(s.maxY - p.y) < .05) { const d = Math.hypot(Math.max(s.minX - p.x, 0, p.x - s.maxX), Math.max(s.minZ - p.z, 0, p.z - s.maxZ)); if (d < r + .7 && d < best) { best = d; b = s; } }
    if (!b) return null; const { dx, dz, grade } = b.slideSlope, at = dx * p.x + dz * p.z, edge = Math.max(dx * b.minX, dx * b.maxX) + Math.max(dz * b.minZ, dz * b.maxZ);
    return clamp(grade * (edge - at), -.45, .45);
  }
  // 折れ線の並びを、前後 h の幅でならして読む（角が丸くなり、決めの形へ入る・出る速さがつながる）。返す値：姿勢の名前 → 重み
  function soften(info, phase, h) {
    const out = {}, T = info.times, F = info.frames, add = (p, w) => { p = clamp(p, 0, T[T.length - 1]); let i = 0; while (i < T.length - 2 && p > T[i + 1]) i++; const s = T[i + 1] - T[i], f = s > 1e-4 ? clamp((p - T[i]) / s, 0, 1) : 1; out[F[i]] = (out[F[i]] || 0) + (1 - f) * w; out[F[i + 1]] = (out[F[i + 1]] || 0) + f * w; };
    const q = Math.min(h, phase, T[T.length - 1] - phase); if (q < 1e-3) { add(phase, 1); return out; }   // 両端では幅を狭めて、始まりと終わりの形は変えない
    for (const [d, w] of [[-1, 1], [-.6, 3], [-.2, 4], [.2, 4], [.6, 3], [1, 1]]) add(phase + d * q, w / 16); return out;
  }
  const api = { R, settle, nose, soften };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (new URLSearchParams(root.location?.search || '').get('flowSmooth') === '0') return;

  const zero = () => ({ x: [0, 0, 0], v: [0, 0, 0] });
  let foot = { off: [0, 0, 0] }, eye = { off: [0, 0, 0] }, fade = 0, lean = 0, lift = 0, liftK = 0, slope = 0, base = null, flowAge = 9, far = -1, out = 0, easing = 0, room = 1, tight = 0, moved = null;   // 見せる足元・カメラ
  let key = '', wait = 0, left = null, shown = null, age = 9, rest = 0, holding = false;                             // 姿勢
  let first = false, qShown = null, qStep = null, hip = null, hipV = [0, 0, 0], offQ = zero(), offP = zero(), rel = null, raw = null, rawV = [0, 0, 0];   // 体
  // よじ登り・縁つかみ・乗り越え（12/29、?climbView=0 で前）：手を縁に合わせるために、体の絵が 1 コマで 0.6〜2 m 動いていた → 体の絵だけ、続きから寄せる（カメラの扱いは near のまま＝技の間とは数えない）
  const CLIMB = /^(catch|mantle|vault)$/, climbOn = new URLSearchParams(root.location?.search || '').get('climbView') !== '0', climb = k => climbOn && CLIMB.test(k);
  let since = 9, topped = 9, grip = false;   // since＝技の境目からの秒・topped＝よじ登りの始まり／終わりからの秒・grip＝今の境目がよじ登りの境目か
  const I = () => root.__skyInternals, TRANSIT = /^(jump|land|idle|walk|run|roll|swingF)/, FLOW = /^(line|fling|ascent)$/, flow = k => k.startsWith('F:') || k === 'swing', near = () => flow(key) || since < .6, joining = () => near() || climb(key) || age < .6, rate = w => grip ? R.climb : w;
  function cut() { foot = { off: [0, 0, 0] }; eye = { off: [0, 0, 0] }; far = -1; out = easing = 0; offQ = zero(); offP = zero(); first = false; left = null; hip = raw = rel = qShown = qStep = null; }   // 復帰・瞬間移動：引き継がない
  function reset() { cut(); lift = liftK = slope = lean = fade = 0; base = null; key = ''; wait = 0; shown = null; age = flowAge = since = topped = 9; holding = grip = false; }
  // ばねで追う：遅れは残さず（目標の速さも渡す）、位置の飛びと速さの折れだけを丸める
  function follow(T, to, dt) {
    if (!T.x || !fade) { T.tv = T.x ? to.map((v, i) => (v - T.last[i]) / dt) : null; T.v = T.tv ? T.tv.slice() : [0, 0, 0]; T.x = to.slice(); T.last = to; T.off = [0, 0, 0]; return; }   // 技の外でも動きは覚えておく（最初の棒をつかむ飛びから、なめらかにする）
    const c = I().c, step = to.map((v, i) => (v - T.last[i]) / dt), jump = T.tv && len(step.map((v, i) => (v - T.tv[i]) * dt)) > .28, tv = jump ? [c.vel.x, c.vel.y, c.vel.z] : step; if (!T.tv) T.v = tv.slice();
    const w = R.view, e = Math.exp(-w * dt); for (let i = 0; i < 3; i++) { const d = T.x[i] - (to[i] - tv[i] * dt), dv = T.v[i] - tv[i], b = dv + w * d; T.x[i] = to[i] + (d + b * dt) * e; T.v[i] = tv[i] + (dv - w * b * dt) * e; }
    T.last = to; T.tv = tv; T.off = T.x.map((v, i) => clamp(v - to[i], -2, 2) * fade);
  }
  const off = () => ({ x: foot.off[0], y: foot.off[1] + lift, z: foot.off[2] });
  const S = root.skyFlowSmooth = { ...api, reset, off,
    // 毎コマの始め。見せる足元 − 当たりの足元 を決める（off。カメラの遅れと、滑る体の高さに足す）
    root(dt) {
      const g = I(), c = g?.c; if (!c) return; const mode = g.modeRef(); if (mode !== 'play') { if (mode !== 'pause') reset(); return; } if (!(dt > 0)) return;
      const on = root.skySlopeSlide?.active && c.state === 'slide'; flowAge = on || flow(key) || c.state === 'swing' ? 0 : flowAge + dt;
      if (on) { slope = nose(c.pos, c.r, g.near(c.pos.x - 1.2, c.pos.z - 1.2, c.pos.x + 1.2, c.pos.z + 1.2)) ?? slope; liftK += (1 - liftK) * (1 - Math.exp(-dt * 18)); } else liftK *= Math.exp(-dt * 18); lift = slope * liftK;
      const tilt = on && root.skySlopeSlide.slope ? Math.atan(root.skySlopeSlide.slope.grade) * R.tilt : 0; lean += (tilt - lean) * (1 - Math.exp(-dt * (tilt > lean ? 7 : root.skyTowerTunnel?.active?.() ? 16 : 5))); if (lean < .002) lean = 0;
      if (base && len([c.pos.x - base[0], c.pos.y - base[1], c.pos.z - base[2]]) > R.far + 20 * dt) cut(); base = [c.pos.x, c.pos.y, c.pos.z];
      fade = flowAge < .5 ? 1 : Math.max(0, 1 - (flowAge - .5) / .4); follow(foot, [c.pos.x, c.pos.y + lift, c.pos.z], dt);
    },
    // カメラの注目点。y は滑る坂では当たりの高さから直に読む（段でなまった camY だと、上下に揺れる）
    aim(dt, p) {
      const c = I().c; if (liftK > .02 && root.skySlopeSlide?.active) p.y = c.pos.y + c.eye; p.y += lift; if (dt > 0) follow(eye, [p.x, p.y, p.z], dt); moved = null; if (!eye.x) return;
      const g = I(), free = k => g.oe(p.x + eye.off[0] * k, p.y + eye.off[1] * k - .16, p.z + eye.off[2] * k, .16, .32), k = [1, .8, .6, .4, .2].find(free) || 0; tight = Math.max(0, tight - dt); room = k < room ? k : tight ? room * Math.exp(-dt * 14) : room + (k - room) * (1 - Math.exp(-dt * 9)); moved = Math.hypot(...eye.off) * room > .01 ? p.clone().set(eye.off[0] * room, eye.off[1] * room, eye.off[2] * room) : null; if (moved) p.add(moved);   // ずらした先が壁の中なら、ずらさない（一人称に化ける）
    },
    get shift() { return moved; }, ease() { tight = .4; }, drop() { room = 0; tight = .4; moved = null; },
    get lean() { return lean; },   // 滑る坂では、カメラを坂に沿って上げて見下ろす（水平のままだと、後ろの坂の面に詰まって人のすぐ後ろまで寄っていた）
    // 姿勢：name＝今の動き、targets＝姿勢の名前 → 重み、current＝今見せている重み。技の間とその前後だけ、つないだ重みを返す（null＝今までどおり）
    blend(dt, name, leap, targets, current) {
      const k = leap ? (FLOW.test(leap.kind) ? 'F:' + leap.just + ':' + leap.moveClip : 'other') : name;
      if (dt > 0) {
        if (k !== key && flow(key) && !flow(k) && TRANSIT.test(k) && shown && wait < R.hold) { wait++; holding = true; return shown; }   // 技から技へ移る間の 1〜2 コマ：前の形のまま待つ
        holding = false; wait = 0; age += dt; since += dt; topped += dt;
        if (k !== key) { const f = flow(k) || flow(key); if (f || climb(k) || climb(key) || grip && age < .6 && !near()) {   // 登り終わってすぐの着地・走り出しも、続きから寄せる（寄せずに変えると、手足が 1 コマで 0.5 m 動いた）
          const was = current(); left = {}; for (const n of new Set([...Object.keys(was), ...Object.keys(targets)])) { const d = (was[n] || 0) - (targets[n] || 0); if (Math.abs(d) > .002) left[n] = d; } age = 0; first = true; grip = !f; if (f) since = 0; if (climb(k) || climb(key)) topped = 0; } key = k; }
      }
      if (!joining()) { left = shown = null; return null; }
      const w = rate(R.pose), e = left ? (1 + w * age) * Math.exp(-w * age) : 0, out = { ...targets }; rest = e; if (e > .004) for (const n in left) out[n] = (out[n] || 0) + left[n] * e; else left = null;
      return shown = out;
    },
    // よじ登りの境目から、前の姿勢が残っている割合（1 → 0）。1＝境目のコマ。銃を持つ手の点を、体の絵と同じ速さで移す（human-view.js）。よじ登りの境目でなければ null
    get carry() { return grip && shown ? rest : null; },
    // 体の回り（腰を軸に）。向きを決めた後・手や床に合わせる前に呼ぶ
    turn(holder, dt) {
      const now = holder.quaternion.clone(); let out = now;
      if (dt > 0) {
        if (holding && qShown) offQ.x = angle(qShown, now); else if (first && qShown) { offQ.x = angle(qStep ? qStep.clone().multiply(qShown) : qShown, now); offQ.v = [0, 0, 0]; } else settle(offQ, rate(R.turn), dt);
      }
      const a = len(offQ.x); if (a > .002) { const s = Math.sin(a / 2) / a; out = now.clone().set(offQ.x[0] * s, offQ.x[1] * s, offQ.x[2] * s, Math.cos(a / 2)).multiply(now);
        const v = holder.position.clone(); holder.position.add(v.set(0, .92, 0).applyQuaternion(now)).sub(v.set(0, .92, 0).applyQuaternion(out)); holder.quaternion.copy(out); }
      if (dt > 0) { if (qShown && !holding) qStep = out.clone().multiply(qShown.clone().invert()); qShown = out.clone(); }
    },
    // 体の位置。いちばん最後に呼ぶ。floor：これより下へ体を入れない高さ（分からなければ null）
    place(holder, dt, lowest, floor) {
      const c = I().c, p0 = holder.position; let leapt = false; const tip = p0.clone().set(0, .92, 0).applyQuaternion(holder.quaternion), now = [p0.x + tip.x, p0.y + tip.y, p0.z + tip.z];
      if (dt > 0) {
        if (holding && rel) offP.x = [c.pos.x + rel[0] - now[0], c.pos.y + rel[1] - now[1], c.pos.z + rel[2] - now[2]];
        else { settle(offP, rate(R.place), dt);
          if (hip && joining()) {
          if (first) { leapt = true; const d = now.map((v, i) => hip[i] + hipV[i] * dt - v); offP = len(d) > R.grab ? zero() : { x: d, v: [hipV[0] - c.vel.x, hipV[1] - c.vel.y, hipV[2] - c.vel.z].map((v, i) => clamp(v, i === 1 && c.onGround ? -1.5 : -6, 6)) }; }   // 着いた瞬間は、落ちてきた速さを引き継がない（床で跳ね返って見える）
          else if (raw) { const d = now.map((v, i) => raw[i] + rawV[i] * dt - v); if (len(d) > .25) { leapt = true; if (len(d) < R.far) offP.x = offP.x.map((v, i) => v + d[i]); } } } first = false; }   // 技の途中で目標だけが跳んだ（床に合わせる高さなど）：跳んだ分だけ引き継ぐ
      }
      p0.x += offP.x[0]; p0.y += offP.x[1]; p0.z += offP.x[2];
      if (floor != null && !(grip && topped < .16) && len(offP.x) + len(offQ.x) > .02) {   // よじ登った直後は、体の絵が床まで上がり切るのを待つ（床の上へ 1 コマで押し上げると、0.6 m 跳ねて見えた）
        const low = lowest(); if (low < floor) { p0.y += floor - low; if (dt > 0) { offP.x[1] += floor - low; offP.v[1] = Math.max(0, offP.v[1]); } } }
      if (dt > 0) { rawV = raw && !leapt ? now.map((v, i) => (v - raw[i]) / dt) : [c.vel.x, c.vel.y, c.vel.z]; raw = now; const p = now.map((v, i) => v + offP.x[i]); hipV = hip ? p.map((v, i) => (v - hip[i]) / dt) : [c.vel.x, c.vel.y, c.vel.z]; hip = p; rel = [p[0] - c.pos.x, p[1] - c.pos.y, p[2] - c.pos.z]; }
    },
    // カメラまでの距離：詰まったらすぐ（小さい差は 2〜3 コマで）寄り、空いたらゆっくり離れる
    reach(want, dt) {
      if (near()) easing = 1.2; else if (easing > 0) easing = far >= want - .02 ? 0 : easing - Math.max(0, dt);   // 技の間と、その後に離れ切るまで（長くて 1.2 秒）だけ。ふだんの走り・壁走りでは、前と同じにすぐ離れる（12/28：ずっと効いていて、壁ぎわでカメラが寄ったまま、壁走りの射撃の構えも崩れていた）
      if (far < 0 || !(easing > 0)) return far = want; if (!(dt > 0)) return far = Math.min(far, want);   // 技が終わっても、離れ切るまではゆっくり
      if (root.skyTowerTunnel?.active?.()) want = Math.min(want, far + (1.35 - far) * (1 - Math.exp(-dt * 7)));   // 塔の筒：口を抜けると後ろが屋根で詰まるので、筒の中で先に寄っておく
      if (want < far) far = far - want > .5 ? want : Math.max(want, far + (want - far) * (1 - Math.exp(-dt * 30))); else { out = Math.min(4, out + dt * 9); far = Math.min(want, far + Math.min(want - far, out * dt)); } if (want <= far + 1e-4) out = 0; return far;
    },
    sync(length) { far = length; out = 0; },   // ふだんの走りのカメラ（camera-room.js）が決めた長さから続ける
    get lift() { return lift; },
    on: near,   // 技の間と、その後の 0.6 秒
    get state() { return { key, holding, age, view: foot.off, eye: eye.off, far, lift, offP: offP.x.slice(), offQ: offQ.x.slice() }; } };
  // to から from への回り（回転軸 × 角度）
  function angle(from, to) { const d = from.clone().multiply(to.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const s = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z); if (s < 1e-4) return [0, 0, 0]; const a = 2 * Math.atan2(s, d.w); return [d.x / s * a, d.y / s * a, d.z / s * a]; }
})(typeof window !== 'undefined' ? window : globalThis);
