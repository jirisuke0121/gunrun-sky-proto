// フックの見せ方（2026-12-26、docs/HOOK_SHOW_2026-12-26.md）。前は、押した最初の 1 コマで綱が支点まで張られ、体は 1 つの形のまま約 1 秒引かれていた
// （投げる動きが無い・弧を通るのに体が振られない・後ろから見ると綱が体に隠れる）。直したのは 4 つ：
//   1. 投げる：左腕を後ろへ引いて振り出し、綱の先（鉤）が飛んで支点に掛かる（約 0.15 秒）。引かれ始めるのは今までどおり押した瞬間＝操作は遅くならない
//   2. 体を振る：出だしは伸びて前へ → 弧の内側へ倒れる → 膝をたたみ、着く前に足を前へ振り出す
//   3. 綱を見せる：太さ 1.6 倍・張った瞬間のしなり・引かれている間だけカメラが横へずれる（rush-feel.js が足す）
//   4. 離れ際：綱を引いて体を放り上げ、綱は手へ戻る（宙返りはしない）
// 絵だけ：位置・速さ・届く距離・当たり・点・順位に触らない。姿勢は今ある鉄棒の層だけで、モデル・絵・音のファイルは足さない。`?hookShow=0` で前。
(() => {
  const sky = window.__skyInternals;
  if (!sky || window.skyHookShow || /[?&]hookShow=0(&|$)/.test(String(globalThis.location?.search || ''))) return;
  const { c, ue: world, Geom } = sky, { Mesh, BufferGeometry, Float32Attribute, Basic, Vector3 } = Geom;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const CFG = Object.freeze({
    cock: .03, whip: .11,                        // 腕を引き終わる・振り終わる秒
    let: .045, fly: [.05, .11], perMetre: .007,  // 綱が手を離れる秒・飛ぶ秒数（1 m あたり。短い／長いフックの下限と上限）
    radius: .032, wave: .17, ring: .085,         // 綱の太さ（半径 m）・飛ぶ間のうねり・張った瞬間のしなり（m）
    arrive: 1.6,                                 // 本体が手を離す距離（index.html の X_ と同じ。姿勢の進みを読むだけ）
    roll: .42, turn: .45,                        // 弧の内側へ倒す角度（rad）・体を進む向きへ回す割合
    toss: .42, back: .15,                        // 離れ際の秒数・綱が手へ戻る秒数
    side: [1.3, 2.0], near: .9,                         // カメラを横へずらす量（右・左。カメラは普段から右へ 0.6 m 寄っているので、右は少なく）・近づく量（m）。前は人が小さく、綱が体に隠れていた
  });
  const s = { on: false, anchor: null, age: 0, r0: 0, u: 0, hookT: 0, latch: 0, off: -1, side: 0, near: 0, sign: 1, pitch: 0, casts: 0 };
  const tip = new Vector3(), hand = new Vector3(), along = new Vector3(), across = new Vector3(), upward = new Vector3(), end = new Vector3();

  // 毎コマ、姿勢を決める前に human-view.js が呼ぶ。live：三人称でプレイ中か。
  function step(dt, live) {
    const hooked = live && c.state === 'hook' && !!c.hook;
    if (hooked) {
      const r = Math.hypot(c.hook[0] - c.pos.x, c.hook[1] + .6 - c.pos.y, c.hook[2] - c.pos.z);
      if (!s.on || s.anchor !== c.hook || (c.hookT || 0) < s.hookT - .05) {
        s.on = true; s.anchor = c.hook; s.age = 0; s.r0 = r; s.casts++;
        s.latch = CFG.let + clamp(r * CFG.perMetre, CFG.fly[0], CFG.fly[1]);
      } else s.age += dt;
      s.hookT = c.hookT || 0; s.off = -1;
      s.u = clamp((s.r0 - r) / Math.max(.5, s.r0 - CFG.arrive));
    } else if (s.on) { s.on = false; s.off = live && c.state === 'normal' && !c.onGround ? 0 : -1; end.set(...s.anchor); }
    else if (s.off >= 0) { s.off += dt; if (!live || c.state !== 'normal' || c.onGround || s.off > CFG.toss) s.off = -1; }
    if (!live) { s.off = -1; s.side = s.near = 0; }
  }
  // 弧（hook-arc.js）の今の曲がり：横の向き・大きさ・進み
  function arc() {
    const a = window.skyHookArc?.last?.(); if (!a || a.none || a.anchor !== s.anchor || !a.r0) return null;
    const r = Math.hypot(c.hook[0] - c.pos.x, c.hook[1] + .6 - c.pos.y, c.hook[2] - c.pos.z); return { side: a.side, lat: a.lat, tau: clamp(1 - r / a.r0) };
  }
  // 引かれている間の体。incline：支点への向きの、真上からの角度（rad）。返す phase は鉄棒のクリップ（0＝脚が後ろへ伸びる・0.5＝膝をたたむ・1＝足を前へ）。
  const legs = u => u < .5 ? mix(.02, .24, smooth(.05, .5, u)) : mix(.24, .97, smooth(.55, .93, u));
  function body(incline) {
    const lean = Math.max(0, Math.min(1.15, incline * .8)), go = smooth(0, .13, s.age), brake = smooth(.58, .97, s.u), k = reduced ? .35 : 1;
    const a = arc(), bend = a ? a.lat / .489 : 0, w = a ? 2 * Math.PI * a.tau : 0;
    return { phase: legs(s.u), pitch: s.pitch = mix(mix(.12, lean, go), mix(lean, -.42, k), brake),
      roll: a ? CFG.roll * k * a.side * bend * Math.cos(w) * go * (1 - .6 * brake) : 0, turn: a ? -a.side * a.lat * Math.sin(w) * CFG.turn * k : 0 };
  }
  // 腕：0＝後ろへ引いた所、1＝綱の向き。
  const whip = () => smooth(CFG.cock, CFG.whip, s.age);
  // 離れ際：綱を引き下ろしながら胸を開き、膝をたたんで上がる（左手を引く量 pull・腕を今の形で持つ重み arm）。
  function toss() {
    if (s.off < 0) return null; const t = s.off / CFG.toss, k = reduced ? .4 : 1;
    return { t, pull: smooth(0, .42, t), arm: 1 - smooth(.55, 1, t), pitch: mix(s.pitch, mix(.24 * k, 0, smooth(.5, 1, t)), smooth(0, .5, t)) };
  }

  // ---- 綱：手から鉤まで 1 つのメッシュ（輪 15 × 5 角）。毎コマ 90 点を書き直すだけで、描画は前と同じ 1 回 ----
  const RINGS = 15, SIDES = 5, CLAW = 3, count = RINGS * SIDES + CLAW * 4, place = new Float32Array(count * 3);
  let rope = null;
  function build() {
    const uv = new Float32Array(count * 2), index = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      uv[(i * SIDES + j) * 2] = j / SIDES; uv[(i * SIDES + j) * 2 + 1] = i / (RINGS - 1);
      if (i < RINGS - 1) { const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES; index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    }
    for (let k = 0; k < CLAW; k++) { const a = RINGS * SIDES + k * 4; index.push(a, a + 1, a + 2, a, a + 2, a + 3, a, a + 2, a + 1, a, a + 3, a + 2); }   // 爪は両側から見える
    const shape = new BufferGeometry(); shape.setAttribute('position', new Float32Attribute(place, 3)); shape.setAttribute('uv', new Float32Attribute(uv, 2)); shape.setIndex(index);
    rope = new Mesh(shape, new Basic({ color: 0x9a8066 })); rope.name = 'Hook rope'; rope.frustumCulled = false; rope.castShadow = false; rope.visible = false; world.add(rope);
  }
  const put = (i, x, y, z) => { place[i * 3] = x; place[i * 3 + 1] = y; place[i * 3 + 2] = z; };
  // from：手の点。shown：体が見えているか。
  function draw(from, shown) {
    const flying = s.on && s.age < s.latch, back = !s.on && s.off >= 0 && s.off < CFG.back;
    if (!shown || !from || !(s.on ? s.age >= CFG.let : back)) { if (rope) rope.visible = false; return null; }
    if (!rope) build();
    if (!rope.material.map && window.skyRopeMap) { rope.material.map = window.skyRopeMap(8); rope.material.needsUpdate = true; }
    hand.copy(from); if (s.on) end.set(c.hook[0], c.hook[1], c.hook[2]);
    const q = flying ? 1 - Math.pow(1 - clamp((s.age - CFG.let) / (s.latch - CFG.let)), 1.6) : back ? 1 - smooth(0, 1, s.off / CFG.back) : 1;
    tip.copy(hand).lerp(end, q); along.copy(tip).sub(hand); const length = along.length();
    if (length < .12) { rope.visible = false; return null; }
    along.multiplyScalar(1 / length); across.set(-along.z, 0, along.x); if (across.lengthSq() < 1e-4) across.set(1, 0, 0); across.normalize(); upward.crossVectors(across, along).normalize(); if (upward.y < 0) upward.multiplyScalar(-1);
    // 飛ぶ間は大きくうねり、掛かった瞬間に張って、短く震えて止まる
    const since = s.age - s.latch, loose = flying ? CFG.wave * Math.min(1, length / 4) : back ? CFG.wave * 1.4 * Math.min(1, length / 4) : 0, pluck = !flying && !back ? CFG.ring * Math.exp(-since * 11) * Math.cos(since * 62) * Math.min(1, length / 6) : 0;
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1), hold = Math.sin(Math.PI * t), wx = loose * hold * Math.sin(t * 9 - (s.on ? s.age : s.off) * 55), wy = loose * hold * .8 * Math.cos(t * 7 - (s.on ? s.age : s.off) * 48) + pluck * hold;
      const x = hand.x + along.x * length * t + across.x * wx + upward.x * wy, y = hand.y + along.y * length * t + across.y * wx + upward.y * wy, z = hand.z + along.z * length * t + across.z * wx + upward.z * wy;
      for (let j = 0; j < SIDES; j++) { const a = j / SIDES * Math.PI * 2, u = Math.cos(a) * CFG.radius, v = Math.sin(a) * CFG.radius; put(i * SIDES + j, x + across.x * u + upward.x * v, y + across.y * u + upward.y * v, z + across.z * u + upward.z * v); }
    }
    // 鉤：先から手前へ開いた 3 本の爪
    for (let k = 0; k < CLAW; k++) {
      const a = k / CLAW * Math.PI * 2 + .5, ca = Math.cos(a), sa = Math.sin(a), at = RINGS * SIDES + k * 4, dx = across.x * ca + upward.x * sa, dy = across.y * ca + upward.y * sa, dz = across.z * ca + upward.z * sa;
      const p = (n, out, fore) => put(at + n, tip.x + dx * out + along.x * fore, tip.y + dy * out + along.y * fore, tip.z + dz * out + along.z * fore);
      p(0, 0, .16); p(1, .15, .05); p(2, .17, -.10); p(3, .03, .02);
    }
    if (rope.material.map) rope.material.map.repeat.set(1, Math.max(2, Math.round(length * 5)));
    rope.geometry.attributes.position.needsUpdate = true; rope.visible = true;
    return length;
  }
  // カメラを横へ：綱が体の陰から出る向きへ。横が詰まっている所ではずらさない。rush-feel.js が、カメラを置く時に毎コマ読む。
  function camera(dt, forward, right, distance, hold) {
    let want = 0, close = 0;
    if (s.on && !hold && !reduced && s.r0 > 5) {
      if (s.age === 0 || s.side === 0) { const a = arc(); s.sign = a ? -a.side : -1; }
      const most = CFG.side[s.sign > 0 ? 0 : 1], free = sign => [.5, 1].every(k => sky.oe(c.pos.x + right.x * most * sign * k - forward.x * distance * k, c.pos.y + 1.2, c.pos.z + right.z * most * sign * k - forward.z * distance * k, .2, .5));
      if (free(s.sign)) want = most * s.sign * (1 - .5 * smooth(.75, 1, s.u));
      close = CFG.near;
    }
    if (dt > 0) { s.side += (want - s.side) * (1 - Math.exp(-dt * (want ? 9 : 4.5))); s.near += (close - s.near) * (1 - Math.exp(-dt * (close ? 6 : 3))); if (!want && Math.abs(s.side) < .004) s.side = 0; }
    return s;
  }
  window.skyHookShow = { CFG, state: s, step, body, whip, toss, draw, camera, legs, get rope() { return rope; } };
  document.body.dataset.skyHookShow = 'on';
})();
