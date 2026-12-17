// 中央屋上の十字の溝の交点のまわりを回る走者（入力だけ）。撃たない・かわさない。
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = !!o[k]; };
  // 溝を跳ぶ押し：既定はエンジンへ直に（かわしの判定に数えられない）。__keyJump があれば本物のキー（人と同じに、追手のそばの押しは空振りに数えられる）
  const jump = () => { if (window.__keyJump) window.__keyJump(); else c.jumpBuf = U.jumpBuffer || .15; };
  const R0 = window.__R || 4.5;
  // 北西 → 北東 → 南東 → 南西（時計回り）。[行き先 x,z, 踏み切り判定]
  const W = [
    { p: [R0, -1 - (R0 - 4)], jump: () => c.pos.x > -2.9 && c.pos.x < -1.5 },   // 南北の溝（幅4）を東へ
    { p: [R0, 6 + (R0 - 4)], jump: () => c.pos.z > 0.1 && c.pos.z < 1.5 },      // 東西の溝（幅3）を南へ
    { p: [-R0, 6 + (R0 - 4)], jump: () => c.pos.x < 2.9 && c.pos.x > 1.5 },     // 南北の溝を西へ
    { p: [-R0, -1 - (R0 - 4)], jump: () => c.pos.z < 4.9 && c.pos.z > 3.5 },    // 東西の溝を北へ
  ];
  const R = { leg: 0, laps: 0, fail: null, stuck: 0, inPit: 0 };
  window.LOOP = {
    start() { R.leg = 0; R.laps = 0; R.fail = null; R.stuck = 0; R.inPit = 0; },
    step() {
      const L = W[R.leg];
      if (c.pos.y < 7.3 && c.onGround) R.inPit++;
      c.yaw = yawTo(L.p[0] - c.pos.x, L.p[1] - c.pos.z);
      keys({ KeyW: true, ShiftLeft: !window.__RUN });   // 既定は歩き（4.6 m/s）：Shift は「常にダッシュ」の逆。12/16 までの数字はこれ。__RUN で走る（6.0 m/s、人と同じ）
      if (c.onGround && (L.jump() || c.pos.y < 7.3)) jump();
      if (Math.hypot(L.p[0] - c.pos.x, L.p[1] - c.pos.z) < 1.2) { R.leg = (R.leg + 1) % 4; if (R.leg === 0) R.laps++; }
    },
    get state() { return { leg: R.leg, laps: R.laps, inPit: +(R.inPit / 60).toFixed(1) }; },
  };
})();
