// 南回り（south-line.js、既定）の動く物：帆柱から張った洗濯ロープ・折れる柱・荷揚げの綱と荷・町の上を渡る綱。どれも当たりなし・追手の道にも関わらない。
//   動かない木（帆柱・荷揚げの腕・屋上の柱）は、町の木材と同じ 1 メッシュへ（SKY_ROOF_TOWN.dress）。docs/SOUTH_LINE_2026-12-29.md
(root => {
  const K = root.SKY_SOUTH; if (!K?.on || typeof window === 'undefined') return;
  const { LINE, HOIST, ZIP, HIP, REACH, swing, zipAt } = K, S = root.skySouth, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, len = v => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]), along = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const UP = HIP + REACH, zipA = [HOIST.x + .1, 0, -5.02], cable = u => { const p = zipAt(u); return [p[0], p[1] + UP - .1, p[2]]; }, C0 = (() => { const a = cable(0), b = cable(1), k = (HOIST.x + .1 - a[0]) / (b[0] - a[0]); return along(a, b, k); })(), C1 = (() => { const a = cable(0), b = cable(1); return along(a, b, 1.045); })(), arm = [HOIST.x, HOIST.arm, HOIST.z], loadArm = [HOIST.load[0], HOIST.arm - .05, HOIST.load[2]];
  // ── 動かない木 ──
  const town = root.SKY_ROOF_TOWN, dress = town?.dress;
  if (town) town.dress = kit => { dress?.(kit); const { addBox, wood } = kit, [mx, my, mz] = LINE.foot, top = LINE.top[1];
    addBox(wood, mx, (my - .6 + top + .5) / 2, mz, .3, top + 1.1 - my, .3); addBox(wood, mx, top - 1.6, mz, .16, .16, 2.6); addBox(wood, mx, top + .2, mz, .46, .14, .46); for (const s of [-1, 1]) addBox(wood, mx + s * .5, my + .3, mz, .7, .16, .2);   // 帆柱
    addBox(wood, LINE.pole[0], LINE.pole[1] + .22, LINE.pole[2], .2, .5, .2); addBox(wood, LINE.pole[0], LINE.pole[1] + .05, LINE.pole[2], .5, .1, .4);   // 柱の根もと（折れた後も残る）
    addBox(wood, (arm[0] + loadArm[0]) / 2, HOIST.arm + .12, HOIST.z, 2.5, .22, .22); for (const x of [arm[0] + .1, loadArm[0] - .3]) addBox(wood, x, HOIST.arm + .12, -5.75, .2, .2, 2); addBox(wood, HOIST.x + .5, HOIST.arm - 1.1, -6.35, .18, 2.4, .18);   // 鐘楼の腕
    addBox(wood, C1[0], (8 + C1[1] + .2) / 2, C1[2], .28, C1[1] + .2 - 8, .28); addBox(wood, C1[0] + .5, 8.35, C1[2], .16, .7, .16); addBox(wood, C1[0], 8.08, C1[2], .8, .16, .8); };   // 屋上の柱
  const CLOTH = [[3.6, 1.1, 1.3, 0xe4e1d8], [5.2, .8, 1.0, 0x6c7a86], [6.5, 1.2, 1.5, 0xd9d6cb], [8.2, .7, .9, 0x8b9a8c], [9.3, 1.1, 1.35, 0xe4e1d8], [10.8, .8, .95, 0x6c7a86], [12.0, .8, 1.0, 0xcfd3d4]], NX = 3, NY = 4;   // [支点からの長さ, 幅, 丈, 色]。赤・黄は使わない（遊びの合図の色）
  let P = null, line = null, load = null, zip = null, clothAt = -1, still = false;   // still：全部が元の姿で止まっていて、そのとおりに置き終えている
  const I = () => root.__skyInternals;
  function build() {
    const g = I(), { Mesh, Box, Torus, Cylinder, Sphere, Group, Standard, Basic, BufferGeometry, Float32Attribute, Vector3 } = g?.Geom || {}; if (!Mesh || !Standard) return;
    const wood = new Standard({ color: 0x5a4335, roughness: .92, metalness: 0 }), dark = new Standard({ color: 0x3a2c25, roughness: .9, metalness: 0 }), rope = new Basic({ color: 0xe8dcc0 }), hot = new Basic({ color: 0xffa21f }), group = new Group(); group.name = 'South props'; g.ue.add(group);
    const add = (geo, m) => { const k = new Mesh(geo, m); k.castShadow = m === wood; group.add(k); return k; }, up = new Vector3(0, 1, 0), dir = new Vector3(), unit = new Box(1, 1, 1);
    const seg = (m, a, b, w) => { const d = sub(b, a), l = len(d) || .01; m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.scale.set(w, l, w); m.quaternion.setFromUnitVectors(up, dir.set(d[0] / l, d[1] / l, d[2] / l)); };
    P = { seg, line: add(unit, rope), pole: add(unit, wood), haul: add(unit, rope), hang: add(unit, rope), cable: add(unit, rope), grip: add(new Torus(.25, .05, 8, 20), hot), ring: add(new Torus(.25, .05, 8, 20), hot), crate: new Group(), lever: add(unit, dark), drapes: [] };
    { const b = (w, h, d, x, y, z, m) => { const k = new Mesh(new Box(w, h, d), m); k.position.set(x, y, z); k.castShadow = true; P.crate.add(k); }; b(1.3, 1.1, 1.3, 0, 0, 0, wood); for (const s of [-1, 1]) { b(1.38, .14, 1.38, 0, s * .42, 0, dark); b(.14, 1.12, 1.38, s * .5, 0, 0, dark); } group.add(P.crate); if (root.skyPropMerge) root.skyPropMerge.rigid(g.Geom, P.crate, 'South crate'); }
    { const start = new Group(); group.add(start); const m = new Standard({ color: 0xe4e1d8, roughness: .96, metalness: 0 }), x = -4.4, z = 14.65; for (const [w, h, d, y, dz] of [[1.5, .03, 1.1, 8.035, -.5], [1.5, 1.0, .03, 7.55, .03]]) { const k = add(new Box(w, h, d), m); k.castShadow = false; k.position.set(x, y, z + dz); k.name = 'South start cloth'; start.add(k); } for (const s of [-.45, .45]) { const k = add(new Box(.16, .034, 1.1), new Standard({ color: 0x6c7a86, roughness: .96, metalness: 0 })); k.castShadow = false; k.position.set(x + s, 8.037, z - .5); start.add(k); } if (root.skyPropMerge) root.skyPropMerge.rigid(g.Geom, start, 'South start cloth'); }   // 始まりの目印：屋上の縁に掛けた洗濯物（ここの手前 2 m だけで輪が出る）
    seg(P.cable, C0, C1, .06);
    const pos = [], col = [], at = [], hex = h => [16, 8, 0].map(s => ((h >> s & 255) / 255) ** 2.2);
    CLOTH.forEach(([s, w, l, h], n) => { const q = hex(h); for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = (j + b) / NY; at.push([s + (i + a) / NX * w, v * l, v, n]); pos.push(0, 0, 0); col.push(...q.map(k => k * (v < .02 ? .8 : 1))); } });
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32Attribute(new Float32Array(pos), 3)); geo.setAttribute('color', new Float32Attribute(new Float32Array(col), 3)); const nor = new Float32Array(pos.length); for (let i = 0; i < nor.length; i += 3) nor[i + 2] = 1; geo.setAttribute('normal', new Float32Attribute(nor, 3));
    P.cloth = add(geo, new Standard({ color: 0xffffff, vertexColors: true, roughness: .96, metalness: 0, side: 2 })); P.cloth.name = 'South laundry'; P.cloth.frustumCulled = false; P.at = at;
    const sheet = new Standard({ color: 0xe4e1d8, roughness: .96, metalness: 0, side: 2 }), dome = new Sphere(1, 9, 6), hood = new Cylinder(.20, .50, 1.15, 9, 1); for (let i = 0; i < 2; i++) { const m = add(i ? hood : dome, sheet); m.visible = false; P.drapes.push({ m, e: null, t: 0 }); }
    reset(); }
  const poleTop = [LINE.pole[0], LINE.poleTop, LINE.pole[2]];
  function reset() { clothAt = -1; still = false; line = { mode: 'rest', e: poleTop.slice(), v: [0, 0, 0], pole: null, gone: 0 }; load = { y: HOIST.load[1], mode: 'rest', kick: 0 }; zip = { u: null }; if (rider) { rider.e.r = rider.r; rider = null; } if (P) for (const d of P.drapes) { d.e = null; d.m.visible = false; } }
  const hands = () => { const a = S.active; return a?.id === 'himo' && a.p.u(a.t) >= 0 ? swing.hand(a.p.u(a.t)) : null; };
  // 柱が折れた所へ来ていた追手 2 体まで：外れた洗濯物をかぶって転ぶ
  function wrap() { const g = root.__game, near = g.zombies.filter(e => !e.dead && !e.remove && !e.boss && !e.stalker && !e.dog && !e.act && Math.abs(e.pos.y - 4.4) < 1.2 && Math.hypot(e.pos.x + 25, e.pos.z - 16) < 9 && e !== rider?.e).slice(0, 1);
    near.forEach((e, i) => { e.stun = Math.max(e.stun || 0, 2.8); e.atkT = 0; root.skyDodgeShow?.react?.(e, 'down', 2.7, { x: -1, z: .2 }, .12 + i * .15); const d = P.drapes[i]; d.e = e; d.t = -.1 - i * .12; }); line.gone = near.length + (rider ? 1 : 0); }
  // 追ってきた 1 体：人のすぐ後にロープへ飛びつき、洗濯物を頭からかぶったまま一緒に振られ、途中で手が離れて海へ落ちる（海の奈落で消える。数え方は、落ちた追手と同じ）
  const RIDE = Object.freeze({ at: 11, leap: .42, drop: .5 }); let rider = null;
  function hitch() { const g = root.__game, c = g.P; let e = null, best = 13; for (const k of g.zombies) { if (k.dead || k.remove || k.boss || k.stalker || k.dog || k === S.foe?.e || k.pos.y < 1.5 || k.pos.y > 9) continue; const d = Math.hypot(k.pos.x - c.pos.x, k.pos.z - c.pos.z); if (d < best) { best = d; e = k; } }
    if (!e) return; e.act = e.fall = e.rise = null; e.spawnT = 0; e.atkT = 0; rider = { e, t: 0, from: e.pos.toArray(), r: e.r, v: null }; e.r = .02; const d = P.drapes[1]; d.e = null; d.ride = rider; I().Tt?.groan?.(1, 0, false); }
  function haul(dt) { const R = rider, e = R.e, d = P.drapes[1]; R.t += dt; if (e.dead || e.remove) { rider = null; d.ride = null; d.m.visible = false; return; }
    const T = LINE.top, n = sub(line.e, T), l = len(n), hold = T.map((v, i) => v + n[i] / l * RIDE.at), at = [hold[0] - n[0] / l * .1, hold[1] - 1.78, hold[2]]; let p;
    if (!R.v) { const u = clamp(R.t / RIDE.leap); p = u < 1 ? [mix(R.from[0], at[0], u), mix(R.from[1], at[1], u) + 1.1 * Math.sin(Math.PI * u), mix(R.from[2], at[2], u)] : at; if (R.last && dt) R.sp = sub(p, R.last).map(v => v / dt); const a = S.active; if (u >= 1 && (!a || a.id !== 'himo' || a.p.u(a.t) > RIDE.drop)) { R.v = [(R.sp?.[0] ?? -11) * .96, .6, 6.5]; I().Tt?.groan?.(1, 0, false); } }
    else { R.v[1] -= 20 * dt; p = R.last.map((v, i) => v + R.v[i] * dt); e.yaw += 5 * dt; }
    R.last = p; e.act = e.fall = null; e.stun = 1; e.atkT = 0; e.pos.set(...p); e.vel.x = e.vel.y = e.vel.z = 0; if (!R.v) e.yaw = Math.PI / 2; d.m.visible = R.t > .2; { const w = .06 * Math.sin(R.t * 17); d.m.scale.set(1 + w, 1, 1 - w); d.m.rotation.set(.12 * Math.sin(R.t * 11), 0, .3 + .1 * Math.sin(R.t * 9)); } { const q = e.m?.root?.position || { x: p[0], y: p[1], z: p[2] }; d.m.position.set(q.x, q.y + 1.36, q.z); }   // 絵の追手は当たりより少し遅れて動くので、布は絵の方に付ける
    if (p[1] < -16) { e.dead = e.remove = true; rider = null; d.ride = null; d.m.visible = false; } }
  S.props = { get line() { return line; }, get load() { return load; }, reset,
    begin() {}, end(id) { if (id === 'himo' && line) { line.mode = 'loose'; const a = swing.hand(.98), b = swing.hand(1); line.e = b.slice(); line.v = sub(b, a).map(v => v * 22); } if (id === 'suberi' && zip) zip.u = null; },
    touch(id, k) { const g = I(); if (!P) return; if (id === 'himo' && k === 4) { line.mode = 'ride'; line.pole = { t: 0, p: along(LINE.pole, poleTop, .5), v: [-3.4, 2.2, 1.6], a: 0 }; g.Mn?.(.12, 1500, 1.4, .5, 'bandpass'); g.Tt?.thud?.(1, 0); g.ur?.(LINE.pole[0], LINE.pole[1] + .7, LINE.pole[2], 14, 'dust', 2.4, .6); hitch(); wrap(); }
      if (id === 'ageru' && k === 1) { load.mode = 'fall'; load.kick = 1; g.Mn?.(.1, 700, 1.6, .5, 'bandpass'); }
      if (id === 'ageru' && k === 2) { load.mode = 'down'; g.Tt?.thud?.(1, 0); g.Mn?.(.35, 110, .8, .8, 'lowpass'); g.ur?.(HOIST.load[0], HOIST.load[1] - 10.4, HOIST.load[2], 34, 'dust', 4.2, 1); } },
    frame(dt) { const g = I(), c = g?.c; if (!P) { if (g?.Geom && g.modeRef && c) build(); if (!P) return; } if (!(dt > 0)) return; const t = g.ceRef(), a = S.active;
      if (load.mode === 'down' && !S.barred('ageru') && !a && Math.hypot(c.pos.x - HOIST.x, c.pos.z - HOIST.z) > 14) { load.mode = 'rest'; load.y = HOIST.load[1]; load.kick = 0; }
      if (line.mode === 'loose' && !S.barred('himo') && !a && c.onGround && Math.hypot(c.pos.x + 32, c.pos.z - 17) > 25) reset();
      { const far = Math.hypot(c.pos.x - HOIST.x, c.pos.z - HOIST.z) > 45; P.lever.visible = P.grip.visible = !far; }   // 小さい物は、遠くでは描かない
      // 洗濯ロープ
      // 12/30：どれも動いていない間（ランのほとんど）は、綱・柱・荷を置き直さない（同じ答えを毎歩 50 個ほどの配列を作って出し直していた。docs/PAGE_MEMORY_2026-12-30.md）
      const rest = line.mode === 'rest' && !line.pole && load.mode === 'rest' && !load.kick && !a && !rider, kept = rest && still; still = rest;
      const h = hands(), T = LINE.top; if (h) { line.v = sub(h, line.e).map(v => v / dt); line.e = h; } else if (line.mode === 'loose') { const L = swing.L; line.v[1] -= 20 * dt; line.v = line.v.map(v => v * (1 - .5 * dt)); line.e = line.e.map((v, i) => v + line.v[i] * dt); const d = sub(line.e, T), l = len(d), n = d.map(v => v / l); line.e = T.map((v, i) => v + n[i] * L); const k = line.v.reduce((s, v, i) => s + v * n[i], 0); line.v = line.v.map((v, i) => v - n[i] * k); }
      if (!kept) P.seg(P.line, T, line.e, .055);
      if (!kept) { const q = line.pole; if (!q) { P.pole.visible = true; P.seg(P.pole, [LINE.pole[0], LINE.pole[1] + .4, LINE.pole[2]], poleTop, .15); } else { q.t += dt; q.v[1] -= 20 * dt; q.a += 5.5 * dt; q.p = q.p.map((v, i) => v + q.v[i] * dt); const s = [Math.sin(q.a) * 1.1, Math.cos(q.a) * 1.1, .2]; P.pole.visible = q.t < 2.2; P.seg(P.pole, q.p.map((v, i) => v - s[i]), q.p.map((v, i) => v + s[i]), .15); } }
      const away = Math.hypot(c.pos.x + 33, c.pos.z - 17); P.cloth.visible = away < 60;
      {
        // 布（504 点）を動かすのは、ロープが止まっている間は絵の 1 コマに 1 回（体の歩みは 1 コマに 2 回以上ある）、30 m より遠ければ 0.05 秒より間を空ける（1 秒に 15〜18 回。12/30：1 コマの計算の 5% をここで使っていた）
        if (P.cloth.visible && (line.mode !== 'rest' || t < clothAt || t - clothAt > (away < 30 ? 0 : .05))) { clothAt = t; const A = P.cloth.geometry.attributes.position.array, L = sub(line.e, T), l = len(L), n = L.map(v => v / l), sp = line.v, pace = len(sp); for (let i = 0; i < P.at.length; i++) { const [s, d, v, k] = P.at[i], f = Math.min(1, s / l), gone = line.gone && k >= CLOTH.length - line.gone; let x = -sp[0] * f * .085, y = -1 - sp[1] * f * .06, z = -sp[2] * f * .085; const m = Math.hypot(x, y, z) || 1, w = v * ((.34 + .1 * Math.sin(t * .7 + k)) * (.6 + .4 * Math.sin(t * 1.6 + k * 1.9)) + (.05 + .022 * pace * f) * Math.sin(t * (2 + .5 * pace) + s * 2.1 - v * 3)), dd = gone ? 0 : d; A[i * 3] = T[0] + n[0] * s + x / m * dd - n[2] * w; A[i * 3 + 1] = T[1] + n[1] * s + y / m * dd + w * .3; A[i * 3 + 2] = T[2] + n[2] * s + z / m * dd + w; } P.cloth.geometry.attributes.position.needsUpdate = true; } }
      if (rider) haul(dt);
      for (const d of P.drapes) { if (!d.e) continue; d.t += dt; if (d.t > 2.5 || d.e.dead || d.e.remove) { d.e = null; d.m.visible = false; continue; } const k = clamp(d.t / .4), e = d.e; d.m.visible = d.t > 0; d.m.scale.set(mix(.40, .62, k), mix(.62, .26, k), mix(.40, .56, k)); d.m.position.set(e.pos.x - 1.15 * k * clamp(2.4 - d.t, 0, 1), e.pos.y + mix(1.35, .34, k), e.pos.z + .2 * k); }
      // 荷揚げ
      if (kept) { P.crate.rotation.y = .3 + .05 * Math.sin(t * .8); return; }
      if (load.mode === 'fall' && a?.id === 'ageru') load.y = HOIST.load[1] - 10.2 * a.p.drop(a.t); if (load.mode === 'down') load.y = HOIST.load[1] - 10.2; const lift = a && (a.id === 'tsuri' && a.p.seg(a.t)[0] === 2 || a.id === 'ageru' && a.p.seg(a.t)[0] < 2) ? c.pos.y + UP - .4 : load.mode === 'rest' ? HOIST.low + UP - .4 : HOIST.high + UP + .6, sway = a && a.id === 'tsuri' && a.p.seg(a.t)[0] === 2 ? c.pos.z : HOIST.z;
      P.crate.position.set(HOIST.load[0], load.y, HOIST.load[2]); P.crate.rotation.y = .3 + .05 * Math.sin(t * .8); P.seg(P.hang, [HOIST.load[0], load.y + .5, HOIST.load[2]], loadArm, .05); P.seg(P.haul, [HOIST.x, lift, sway], arm, .05); P.ring.position.set(HOIST.x, lift - .02, sway); { const up = a?.id === 'suberi' || a?.id === 'ageru' && a.t > a.p.at0[2] + .12 || load.mode === 'down' && a?.id !== 'ageru'; P.haul.visible = P.ring.visible = !up; P.hang.visible = load.mode !== 'down'; } load.kick = Math.max(0, load.kick - dt * 3); P.seg(P.lever, [HOIST.x + .1, 6.2, -5.9], [HOIST.x + .1 + .35 * (load.mode === 'rest' ? 0 : 1), 6.95, -5.45], .13);   // 上がった後の綱は、滑り降りるカメラの前を塞ぐので消す
      // 渡し綱の取っ手
      { const p = a?.id === 'suberi' ? c.pos.toArray() : zipAt(.016); P.grip.position.set(p[0], p[1] + UP - .37, p[2]); P.grip.rotation.y = 0; } } };
  addEventListener('load', () => { if (I()?.Geom) build(); });
})(typeof window !== 'undefined' ? window : globalThis);
