// 本人の線をなぞる走者（12/17、docs/LOOP_HUMAN_2026-12-17.md）。入力だけ（前進・向き・ジャンプ）。位置は書き換えない。
// 線は trench-line.json（本人の 1 ラン、43.7 秒ぶん。始まりと終わりがつながる）。四角い走者（old-town-trench.js）は対照として残す。
// 追手は見ない（よけない）。かわしは trench-trace-measure.cjs の PRESS= で押す。
(() => {
  const g = window.__game, c = g.P, K = g.keys, U = window.__skyInternals.U;
  const P = window.__LINE.pts, N = P.length, at = i => P[((i % N) + N) % N];
  const keys = on => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = false; K.KeyW = on; };   // Shift は押さない：「常にダッシュ」が既定なので、押すと歩く（4.6 m/s）
  const jump = () => { if (window.__keyJump) window.__keyJump(); else c.jumpBuf = U.jumpBuffer || .15; };
  const flat = (p, q) => Math.hypot(p[0] - q.x, p[2] - q.z);
  const R = {};
  const LOOP = window.LOOP = {
    start(i0 = 0) { Object.assign(R, { i: i0, aim: i0, done: 0, stuck: 0, resync: 0, jumps: 0, off: 0, n: 0, fired: -1, last: { x: c.pos.x, z: c.pos.z }, still: 0 }); },
    startPoint(i0) { const p = at(i0), q = at(i0 + 6); return { x: p[0], y: p[1] + .05, z: p[2], yaw: Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])) }; },
    // 始められる番号：床にいて、次の踏切まで 8 点（0.4 秒）以上ある所
    starts() { const out = []; for (let i = 0; i < N; i++) if (P[i][1] > 7.95 && P[i][1] < 8.1 && Array.from({ length: 12 }, (_, k) => at(i + k)).every(p => !p[3] && p[1] < 8.1)) out.push(i); return out; },
    step() {
      // いちばん近い点まで進める（先 14 点＝0.7 秒ぶんまで。戻らない）
      let best = R.i, bd = flat(at(R.i), c.pos);
      const reach = Math.max(14, R.aim - R.i);
      for (let k = 1; k <= reach; k++) { const d = flat(at(R.i + k), c.pos); if (d < bd || (k > 14 && d < .5)) { bd = d; best = R.i + k; } }
      const from = R.i; R.done += best - R.i; R.i = best;
      R.n++; if (bd > 1.5) R.off++;
      // 線から外れた・止まった：線の上のいちばん近い点（同じ高さ）へ乗り直す
      const moved = Math.hypot(c.pos.x - R.last.x, c.pos.z - R.last.z); R.last = { x: c.pos.x, z: c.pos.z };
      R.still = moved < .02 ? R.still + 1 : 0;
      if (bd > 4 || R.still > 50) { let b = R.i, d0 = 1e9; for (let k = 0; k < N; k++) { const p = at(k), d = flat(p, c.pos) + (p[1] < 7.9 ? 3 : 0); if (d < d0 && (R.still <= 50 || d > 1)) { d0 = d; b = k; } } R.i = b; R.resync++; R.still = 0; }
      let a = c.onGround ? 4 : 7; while (a < 60 && flat(at(R.i + a), c.pos) < .9) a++;   // 本人が止まった・つかえた所では、その先を狙う
      R.aim = R.i + a;
      const t = at(R.aim);
      c.yaw = Math.atan2(-(t[0] - c.pos.x), -(t[2] - c.pos.z));
      keys(true);
      // 踏切：本人が跳んだ点（前後 2 点＝0.1 秒）に来たら 1 回。溝へ落ちたら跳んで上がる
      for (let k = Math.max(from, R.i - 2); k <= R.i + 1; k++) if (at(k)[3] && R.fired !== k && c.onGround) { R.fired = k; R.jumps++; jump(); break; }
      if (c.onGround && c.pos.y < 7.3) jump();
    },
    dbg: () => R.i % N,
    get state() { return { laps: +(R.done / N).toFixed(2), jumps: R.jumps, resync: R.resync, off: +(R.off / Math.max(1, R.n)).toFixed(2) }; },
  };
})();
