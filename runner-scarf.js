// 走者の首巻き（2026-12-23、docs/RUSH_FEEL_2026-12-23.md 4 章）。参考動画の、速さと向きに遅れてなびく長い髪・リボンの役。
// 後ろから見る三人称では、体だけだと「どちらへ・どのくらい速く動いたか」が絵に残らない。布が 0.2 秒ほど遅れて付いてくるので、
// 曲がり・跳び・着地・急停止が見て分かる。絵だけ：当たり・位置・速さ・追手・点に触らない。描画 1 回（2 本の布＋首の巻き）。`?scarf=0` で外す。
(() => {
  const sky = window.__skyInternals;
  if (!sky || window.skyScarf || new URLSearchParams(location.search).get('scarf') === '0') return;
  const { c, ue: scene } = sky, { Mesh, BufferGeometry, Float32Attribute, Standard, Vector3 } = sky.Geom;
  const COLOR = 0x8c2433;                     // 深い紅。黄・橙（目印）・水色（DASH）を避け、夜の藍・朝の漆喰のどちらでも沈まない
  const TAILS = [{ n: 9, seg: .135, w: .105, x: -.07, phase: 0 }, { n: 7, seg: .13, w: .09, x: .07, phase: 1.9 }];
  const PACK = { back: -.40, slope: .12, top: .05, low: -.78 };
  const RING = 14, tris = TAILS.reduce((s, t) => s + (t.n - 1) * 2, 0) + RING * 2;
  const pos = new Float32Array(tris * 9), nor = new Float32Array(tris * 9), geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32Attribute(pos, 3)); geometry.setAttribute('normal', new Float32Attribute(nor, 3));
  const P = geometry.attributes.position, N = geometry.attributes.normal;
  const material = new Standard({ color: COLOR, roughness: .95, metalness: 0, side: 2, emissive: COLOR, emissiveIntensity: .1 });
  const mesh = new Mesh(geometry, material); mesh.name = 'Runner scarf'; mesh.frustumCulled = false; mesh.visible = false; mesh.castShadow = false; scene.add(mesh);
  for (const t of TAILS) { t.p = Array.from({ length: t.n }, () => new Vector3()); t.q = t.p.map(() => new Vector3()); t.side = t.p.map(() => new Vector3(1, 0, 0)); }
  const neck = new Vector3(), was = new Vector3(), root = new Vector3(), d = new Vector3(), side = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3();
  const moved = new Vector3(); let time = 0, live = false, speed = 0;
  function settle(fx, fz) { for (const t of TAILS) for (let i = 0; i < t.n; i++) { const back = Math.min(.45, i * t.seg); t.p[i].set(neck.x - fx * back, neck.y + .05 - Math.max(0, i * t.seg - .45), neck.z - fz * back); t.q[i].copy(t.p[i]); } was.copy(neck); }
  // fx, fz：体の前。背中と背のうの内側へ布が入らないよう、背中の面より後ろへ押し出す
  function step(dt, fx, fz, go) {
    const rx = fz, rz = -fx, air = Math.exp(-4.6 * dt), gust = Math.min(1, speed / 6);
    // 滑る坂を上から見下ろす間（flow-smooth.js）は、受ける風を弱める：速いと布が伸びてカメラの前まで届き、人を隠した（12/28）
    const calm = Math.min(1, (window.skyFlowSmooth?.lean || 0) / .16) * .88, aside = calm * 22;
    for (const t of TAILS) {
      t.p[0].set(neck.x + rx * t.x, neck.y, neck.z + rz * t.x);
      for (let i = 1; i < t.n; i++) {
        const p = t.p[i], q = t.q[i], k = i / (t.n - 1);
        const vx = (p.x - q.x) * air, vy = (p.y - q.y) * air, vz = (p.z - q.z) * air; q.copy(p); if (calm) { p.addScaledVector(go, calm); q.addScaledVector(go, calm); }
        const wave = Math.sin(time * (9 + 7 * gust) - i * .95 + t.phase) * (1.2 + 15 * gust) * k * dt * dt, lift = Math.sin(time * (7 + 6 * gust) - i * .8 + t.phase * 2) * 11 * gust * k * dt * dt;
        p.x += vx + rx * (wave - aside * dt * dt); p.z += vz + rz * (wave - aside * dt * dt); p.y += vy - 9 * dt * dt + lift;
      }
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 1; i < t.n; i++) {
          const p = t.p[i], o = t.p[i - 1]; d.copy(p).sub(o); const len = d.length() || 1e-6, over = (len - t.seg) / len;
          if (i === 1) p.addScaledVector(d, -over); else { p.addScaledVector(d, -over * .5); o.addScaledVector(d, over * .5); }
        }
        // 背のう（首の後ろ 0.38 m・首から 0.72 m 下まで）：近い方＝上か後ろへ出す
        for (let i = 1; i < t.n; i++) {
          const p = t.p[i], h = p.y - neck.y, along = (p.x - neck.x) * fx + (p.z - neck.z) * fz, across = (p.x - neck.x) * rx + (p.z - neck.z) * rz;
          const back = PACK.back + PACK.slope * h;                       // 下ほど出ている
          if (Math.abs(across) < .24 && along > back && along < .25 && h < PACK.top && h > PACK.low) {
            const lift = PACK.top - h, push = back - along;
            if (lift < -push) p.y += lift; else { p.x += fx * push; p.z += fz * push; }
          }
          if (c.onGround && p.y < c.pos.y + .04) p.y = c.pos.y + .04;
        }
      }
    }
  }
  let at = 0;
  function tri(A, B, C) {
    a.copy(B).sub(A); b.copy(C).sub(A); n.crossVectors(a, b).normalize(); if (n.y < 0) n.multiplyScalar(-1);
    for (const v of [A, B, C]) { pos[at] = v.x; pos[at + 1] = v.y; pos[at + 2] = v.z; nor[at] = n.x; nor[at + 1] = n.y; nor[at + 2] = n.z; at += 3; }
  }
  const L0 = new Vector3(), R0 = new Vector3(), L1 = new Vector3(), R1 = new Vector3(), up = new Vector3(0, 1, 0);
  function draw(fx, fz) {
    at = 0; const rx = fz, rz = -fx, eye = window.skyCamRoom ? sky.Se?.position : null;   // 壁ぎわでカメラがすぐ後ろに来たとき（camera-room.js）、目の前の布を細くして画面をふさがない
    for (const t of TAILS) for (let i = 0; i < t.n; i++) {
      const k = i / (t.n - 1); d.copy(t.p[Math.min(t.n - 1, i + 1)]).sub(t.p[Math.max(0, i - 1)]).normalize();
      side.set(rx, 0, rz); side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < .01) side.crossVectors(d, up); side.normalize();
      b.crossVectors(d, side); const twist = .55 * Math.sin(time * 5 - i * .55 + t.phase) * Math.min(1, speed / 5) + .35 * (t.x > 0 ? 1 : -1);
      side.multiplyScalar(Math.cos(twist)).addScaledVector(b, Math.sin(twist)); const w = t.w * (1 - .35 * k) * (i ? 1 : .7) * (eye ? Math.min(1, Math.max(0, (t.p[i].distanceTo(eye) - .7) / .8)) : 1);
      L1.copy(t.p[i]).addScaledVector(side, -w); R1.copy(t.p[i]).addScaledVector(side, w);
      if (i) { tri(L0, R0, L1); tri(R0, R1, L1); } L0.copy(L1); R0.copy(R1);
    }
    // 首の巻き：首のまわりの帯（前が少し低い）
    for (let i = 0; i <= RING; i++) {
      const t = i / RING * Math.PI * 2, s = Math.sin(t), q = Math.cos(t), lean = -.05 * q;
      L1.set(root.x + rx * s * .13 + fx * q * .125, root.y + lean - .06, root.z + rz * s * .13 + fz * q * .125); R1.set(root.x + rx * s * .1 + fx * q * .1, root.y + lean + .045, root.z + rz * s * .1 + fz * q * .1);
      if (i) { tri(L0, R0, L1); tri(R0, R1, L1); } L0.copy(L1); R0.copy(R1);
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  // human-view.js が、体の姿勢を決めた後に毎コマ呼ぶ。point：いまの姿勢の首の後ろ（世界）。無ければ隠す。
  function frame(dt, visible, point, yaw) {
    if (!visible || !point) { mesh.visible = false; if (!point) live = false; return; }
    neck.copy(point); const fx = Math.sin(yaw), fz = Math.cos(yaw);
    root.copy(neck); root.x += fx * .07; root.z += fz * .07; root.y -= .02;
    if (!live || neck.distanceTo(was) > 2.2) { settle(fx, fz); live = true; }
    if (dt > 0 && sky.modeRef() === 'play') {
      const total = Math.min(.1, dt), steps = Math.max(1, Math.ceil(total / .0167)), h = total / steps, fromX = was.x, fromY = was.y, fromZ = was.z, toX = neck.x, toY = neck.y, toZ = neck.z;
      speed += (neck.distanceTo(was) / dt - speed) * (1 - Math.exp(-6 * dt));
      moved.set(toX - fromX, toY - fromY, toZ - fromZ).multiplyScalar(1 / steps);
      for (let i = 1; i <= steps; i++) { const k = i / steps; neck.set(fromX + (toX - fromX) * k, fromY + (toY - fromY) * k, fromZ + (toZ - fromZ) * k); time += h; step(h, fx, fz, moved); }
      was.copy(neck);
    }
    draw(fx, fz); mesh.visible = true;
  }
  window.skyScarf = { frame, mesh, material, get state() { return { live, speed: +speed.toFixed(2), tail: TAILS[0].p.map(p => [+(p.x - neck.x).toFixed(3), +(p.y - neck.y).toFixed(3), +(p.z - neck.z).toFixed(3)]) }; } };
})();
