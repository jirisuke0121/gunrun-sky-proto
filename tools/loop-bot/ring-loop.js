// どこでも使える「小さい輪」の走者（ページの中で動く）。docs/LOOP_RUSH_2026-12-16.md 9 章
// window.__RING = { c: [x, y, z], R, dir }：中心 c のまわり、半径 R の 8 点（同じ高さ ±0.7 m の経路の点）を dir（+1／−1）の向きに回る。
// 入力だけで動く：走って、足元の先 0.8 m に同じ高さの床が無ければ跳ぶ（隙間を跳び越える）。止まったら跳ぶ。下へ落ちたら次の点へ向かってよじ登る。
// 撃たない。かわしは押さない（tools/loop-bot/ring-measure.cjs の PRESS= で押す）。
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = !!o[k]; };
  const jump = () => { if (window.__keyJump) window.__keyJump(); else c.jumpBuf = U.jumpBuffer || .15; };
  const R = { pts: [], i: 0, laps: 0, jumps: 0, off: 0, n: 0, mv: null, fail: null };
  function plan(ring) {
    const [cx, cy, cz] = ring.c, out = [];
    for (let k = 0; k < 8; k++) {
      const a = ring.dir * k * Math.PI / 4, tx = cx + Math.cos(a) * ring.R, tz = cz + Math.sin(a) * ring.R;
      let best = null, bd = 2.5;
      for (const n of g.NAV.nodes) { if (Math.abs(n.y - cy) > .7) continue; const d = Math.hypot(n.x - tx, n.z - tz); if (d < bd) { bd = d; best = n; } }
      if (best && !out.some(p => p.x === best.x && p.z === best.z)) out.push({ x: best.x, y: best.y, z: best.z });
    }
    return out;
  }
  window.LOOP = {
    start(ring = window.__RING) { R.ring = ring; R.pts = plan(ring); R.i = 1; R.laps = 0; R.jumps = 0; R.off = 0; R.n = 0; R.mv = null; R.fail = R.pts.length < 4 ? 'points' : null;
      if (!R.fail) { const p = R.pts[0]; g.placeAt({ x: p.x, y: p.y + .05, z: p.z, yaw: 0 }); c.vel.set(0, 0, 0); } },
    step() {
      if (R.fail) { keys({}); return; }
      const p = R.pts[R.i], cy = R.ring.c[1]; R.n++;
      if (c.pos.y < cy - 1.2) R.off++;
      c.yaw = yawTo(p.x - c.pos.x, p.z - c.pos.z); keys({ KeyW: true, ShiftLeft: true });
      if (c.onGround) {
        const sp = Math.hypot(c.vel.x, c.vel.z), dx = sp > 1 ? c.vel.x / sp : -Math.sin(c.yaw), dz = sp > 1 ? c.vel.z / sp : -Math.cos(c.yaw);
        const gap = !g.groundBelow(c.pos.x + dx * .8, c.pos.z + dz * .8, c.pos.y, .45, .45);
        if ((gap && sp > 2) || c.pos.y < cy - 1.2 || p.y > c.pos.y + .6) { jump(); if (gap) R.jumps++; }
      }
      const m = R.mv || (R.mv = { x: c.pos.x, z: c.pos.z, t: 0, i: R.i });
      m.t += 1 / 60; if (m.i !== R.i) { R.mv = null; }
      else if (m.t > .6) { if (Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < .4 && c.onGround) jump(); m.t = 0; m.x = c.pos.x; m.z = c.pos.z; }
      if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 1.2 && Math.abs(p.y - c.pos.y) < 1) { R.i = (R.i + 1) % R.pts.length; if (R.i === 1) R.laps++; }
    },
    get state() { return { laps: R.laps, jumps: R.jumps, offLevel: +(R.off / Math.max(1, R.n)).toFixed(2), pts: R.pts.length, fail: R.fail }; },
  };
})();
