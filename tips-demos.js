// 「コツ」の立体図（2026-12-21 に作り直し、docs/TIPS_3D_2026-12-21.md）。コツの画面（onboarding.js）と、2回目のゲームオーバーのカード（tip-cards.js）が使う。
//   ・スキルの図（skill-art.js）と同じ見せ方：夜の屋上を斜め上から。主人公＝オレンジ、追手＝緑、目印は黄。前は真横から見た線画で、壁・奥行き・高さが読めなかった。
//   ・場面はメートルの箱と道のり（x＝進む向き、y＝奥、z＝高さ）で書く。画面の大きさには自動で合わせる。
//   ・押す瞬間だけ場面が止まり、押すボタンが出る（hold）。道のりは最初から点線で見せる。
//   ・見せるだけ（ゲームの状態は読まない・変えない）。絵・音のファイルは足さない。
//   ・下の文は日本語で書き、i18n.js が画面に出るときに訳す。図の中に書く字は「押すボタン」だけ（skyI18n.tr を通す）。
//   ・ゲームの動きを変えたら、ここの steps と図も直す（どの項目が何を根拠にしているかは設計書の表）。
(() => {
  const W = 380, H = 180, TAU = Math.PI * 2;
  const ORANGE = '#ffa25c', PALE = '#ffe2c4', GREEN = '#7d9a69', GO = '#7ef0aa', AMBER = '#ffaa35', RED = '#ff3b2f', TEAL = '#35c79a', GOLD = '#ffc943';
  const cl = u => Math.max(0, Math.min(1, u)), lerp = (a, b, u) => a + (b - a) * u, mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  const ease = u => u * u * (3 - 2 * u);
  const tr = s => window.skyI18n?.tr?.(s) || s;
  const touch = () => !!(window.skyFollowCamera?.touchDevice ?? window.matchMedia?.('(pointer:coarse)').matches);
  const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let g, V;   // 描く先と、いまの場面の見え方

  // ---- 投影：斜め上から見た平行投影（右へ進む道が、少し手前へ下がって見える） ----
  const YAW = 27 * Math.PI / 180, PITCH = 29 * Math.PI / 180;
  const cy = Math.cos(YAW), sy = Math.sin(YAW), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
  const raw = p => [p[0] * cy + p[1] * sy, -(p[2] * cp + (p[1] * cy - p[0] * sy) * sp)];
  const P = p => { const q = raw(p); return [V.ox + q[0] * V.s, V.oy + q[1] * V.s]; };
  function fit(points, pad = [14, 26, 14, 12]) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const p of points) { const q = raw(p); a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
    const s = Math.min((W - pad[0] - pad[2]) / (b - a), (H - pad[1] - pad[3]) / (d - c));
    return { s, ox: pad[0] + (W - pad[0] - pad[2] - (b - a) * s) / 2 - a * s, oy: pad[1] + (H - pad[1] - pad[3] - (d - c) * s) / 2 - c * s };
  }

  // ---- 描く部品 ----
  const poly = (pts, fill, stroke, w = 1) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
  const line = (pts, stroke, w = 1.5, dash) => { g.beginPath(); pts.forEach((p, i) => { const q = P(p); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.strokeStyle = stroke; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  const ring = (p, r, stroke, w = 2, fill) => { const q = P(p); g.beginPath(); g.ellipse(q[0], q[1], r * V.s, r * V.s * sp * 1.05, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
  const roundRect = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  function sky() {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#0a121d'); s.addColorStop(1, '#22314a'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    const m = g.createRadialGradient(346, 24, 0, 346, 24, 30); m.addColorStop(0, 'rgba(246,231,198,.5)'); m.addColorStop(1, 'rgba(246,231,198,0)'); g.fillStyle = m; g.fillRect(310, 0, 70, 60);
    g.fillStyle = '#f3e3c0'; g.beginPath(); g.arc(346, 24, 7, 0, TAU); g.fill();
    g.fillStyle = '#101a27'; g.beginPath(); g.moveTo(0, H); let x = 0;
    [44, 62, 38, 70, 52, 30, 58, 46, 66, 34, 54, 42, 60, 36, 50, 64].forEach((h, i) => { const w = 18 + (i * 7) % 14; g.lineTo(x, 116 - h); g.lineTo(x + w, 116 - h); x += w; }); g.lineTo(W, 80); g.lineTo(W, H); g.closePath(); g.fill();
    const f = g.createLinearGradient(0, 70, 0, H); f.addColorStop(0, 'rgba(34,49,74,0)'); f.addColorStop(1, '#22314a'); g.fillStyle = f; g.fillRect(0, 70, W, H - 70);
  }
  // 建物の箱：[x, y, 幅, 奥行き, 上面の高さ, 足元の高さ, 種類]。下は霧に溶ける（高さが分かる）
  function box([x, y, w, d, top, base = -9, kind = 'house']) {
    const X = x + w, Y = y + d, tone = kind === 'wood' ? ['#7a5f40', '#5a4630', '#46361f'] : ['#3b5068', '#26364a', '#1a2636'];
    const foot = base < -5, face = (pts, color) => {
      if (!foot) return poly(pts, color);
      const t = P(pts[0])[1], b = P(pts[2])[1], q = g.createLinearGradient(0, t, 0, Math.max(t + 1, Math.min(b, H + 6))); q.addColorStop(0, color); q.addColorStop(.45, color); q.addColorStop(1, '#22314a'); poly(pts, q);
    };
    face([[x, y, top], [X, y, top], [X, y, base], [x, y, base]], tone[1]);
    face([[X, y, top], [X, Y, top], [X, Y, base], [X, y, base]], tone[2]);
    poly([[x, y, top], [X, y, top], [X, Y, top], [x, Y, top]], tone[0]);
    if (kind !== 'wood') {
      for (let i = 1; i < w / 1.6; i++) line([[x + i * 1.6, y, top], [x + i * 1.6, Y, top]], 'rgba(255,255,255,.07)', 1);
      for (let i = 1; i < d / 1.6; i++) line([[x, y + i * 1.6, top], [X, y + i * 1.6, top]], 'rgba(255,255,255,.07)', 1);
      if (foot && kind === 'house') for (let r = 0; r < 3; r++) for (let i = 0; i < Math.floor((w - .6) / 1.7); i++) { const lit = (i * 5 + r * 3 + Math.round(x)) % 7 === 0, a = x + .6 + i * 1.7, b = top - 1.5 - r * 2.1; poly([[a, y, b], [a + .7, y, b], [a + .7, y, b - 1.05], [a, y, b - 1.05]], lit ? 'rgba(231,180,106,.5)' : 'rgba(10,18,29,.38)'); }
    }
    line([[x, Y, top], [x, y, top], [X, y, top], [X, Y, top]], kind === 'wood' ? '#c79a62' : 'rgba(214,228,242,.5)', 1.3);
  }

  // ---- 人と追手：関節のある太い線の体（向きは左右だけ） ----
  // 角度は真下から前へ（度）。[体の傾き, もも1, すね1, もも2, すね2, 上腕1, 前腕1, 上腕2, 前腕2]
  const POSE = {
    stand: [3, 6, -2, -8, -10, 12, 30, -14, 8],
    bigDraw: [-16, 34, 2, -26, -34, -96, -168, 58, 128], bigSwing: [34, 54, 8, -38, -52, 104, 96, -50, -16], bigSway: [46, 34, -20, -14, -44, 40, 14, -34, -46], bigLift: [-4, 24, -2, -24, -14, 146, 176, 206, 186], aim: [4, 14, -4, -14, -18, 90, 92, 80, 96], runA: [16, 62, -2, -26, -84, -46, 34, 52, 120], runB: [16, -26, -84, 62, -2, 52, 120, -46, 34],
    air: [12, 74, 4, -8, -72, 96, 126, -52, -20], hang: [2, 10, -14, -10, -34, 176, 182, 168, 180], back: [-10, 38, 20, 22, -4, 176, 182, 168, 180], fwd: [14, 30, 6, 12, -26, 176, 182, 168, 180],
    wallA: [10, 64, 6, -20, -76, 70, 110, -40, 10], wallB: [10, -20, -76, 64, 6, -40, 10, 70, 110], kick: [-24, 100, 96, -6, -30, -40, -10, 60, 90], tuck: [30, 112, 6, 100, -8, 74, 40, 60, 30],
    land: [30, 78, -34, 34, -70, 60, 84, -50, -20], down: [22, 26, -10, -14, -40, 24, 4, 14, -4], climb: [16, 84, -10, 10, -30, 150, 176, 120, 160],
    zA: [22, 34, -4, -18, -36, 88, 82, 76, 92], zB: [22, -18, -36, 34, -4, 76, 92, 88, 82], bite: [34, 40, -2, -26, -40, 92, 84, 96, 90], split: [48, 104, 92, -62, -84, 40, 20, 30, 12], plunge: [10, -8, -14, -20, -30, 170, 176, 162, 170], fall: [-10, 30, 12, 12, -8, 120, 150, 60, 90], climbZ: [10, 60, -20, 4, -20, 170, 178, 130, 164],
  };
  const tween = (a, b, u) => POSE[a].map((v, i) => lerp(v, POSE[b][i], u));
  const step = (a, b, t, hz) => { const k = Math.sin(t * hz) * .5 + .5; return tween(a, b, k); };
  const rad = d => d * Math.PI / 180, vec = (d, n) => [Math.sin(rad(d)) * n, Math.cos(rad(d)) * n];
  // at：anchor の点（feet＝足、hand＝手、mid＝体の中心）。tall：身長（m）
  function body(at, a, { dir = 1, color = ORANGE, tall = 1.95, anchor = 'feet', spin = 0, lie = 0, alpha = 1, glow = false, head = 1, bulk = 1, fist = null } = {}) {
    const S = Math.max(tall * V.s * 1.2, tall * 16), [bx, by] = P(at), T = [vec(180 - a[0], .3)[0], -vec(a[0], .3)[1]];
    const leg = (t, s) => { const k = vec(t, .24), f = vec(s, .25); return [k, [k[0] + f[0], k[1] + f[1]]]; }, l1 = leg(a[1], a[2]), l2 = leg(a[3], a[4]);
    const arm = (u, f) => { const e = vec(u, .16), h = vec(f, .17), o = [T[0] * .92, T[1] * .92]; return [o, [o[0] + e[0], o[1] + e[1]], [o[0] + e[0] + h[0], o[1] + e[1] + h[1]]]; }, r1 = arm(a[5], a[6]), r2 = arm(a[7], a[8]);
    let off = anchor === 'hand' ? [-(r1[2][0] + r2[2][0]) / 2, -Math.min(r1[2][1], r2[2][1])] : anchor === 'mid' ? [0, 0] : [0, -Math.max(l1[1][1], l2[1][1])];
    g.save(); g.translate(bx, by); g.scale(dir * S, S); if (spin && anchor === 'hand') g.rotate(rad(spin)); g.translate(off[0], off[1] + lie * .4); if (spin && anchor !== 'hand') { g.translate(0, -.08); g.rotate(rad(spin)); g.translate(0, .08); }
    g.globalAlpha = alpha; g.lineCap = g.lineJoin = 'round'; if (glow) { g.shadowColor = '#ff9a4a'; g.shadowBlur = 9 * (V.dpr || 1); }
    const limb = (pts, w) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.lineWidth = w; g.stroke(); };
    g.strokeStyle = g.fillStyle = color; limb([r2[0], r2[1], r2[2]], .068 * bulk); limb([[0, 0], l2[0], l2[1]], .086);
    limb([[0, 0], T], .145 * (1 + (bulk - 1) * .6)); limb([[0, 0], l1[0], l1[1]], .09); limb([r1[0], r1[1], r1[2]], .07 * bulk);
    g.beginPath(); g.arc(T[0] * 1.32 + .02, T[1] * 1.3 - .055, .088 * head, 0, TAU); g.fill();
    if (fist) { g.fillStyle = fist; g.shadowColor = fist; g.shadowBlur = 7 * (V.dpr || 1); for (const r of [r2, r1]) { g.beginPath(); g.arc(r[2][0], r[2][1], .062, 0, TAU); g.fill(); } }
    g.restore();
    return P(at);
  }
  const hero = (at, a, o = {}) => body(at, a, { glow: true, ...o });
  const zombie = (at, a, o = {}) => body(at, a, { color: GREEN, tall: 1.9, ...o });
  // 大物（12/25、big-attack.js・character-look.js の BIG）：ふつうの追手の 1.4 倍・太い腕・緑に光る拳
  const big = (at, a, o = {}) => body(at, a, { color: '#5f8a55', tall: 2.75, bulk: 1.55, head: .86, fist: '#9dff8c', ...o });
  const zrun = (at, t, o = {}) => zombie(at, step('zA', 'zB', t + at[0] * .3 + at[1], 9), o);
  const shade = (sc, p, r = .42) => { let z = null; for (const b of sc.boxes) if (p[0] > b[0] - .1 && p[0] < b[0] + b[2] + .1 && p[1] > b[1] - .1 && p[1] < b[1] + b[3] + .1 && b[4] <= p[2] + .15 && (z === null || b[4] > z)) z = b[4]; if (z !== null) ring([p[0], p[1], z], r * (1 - Math.min(.5, (p[2] - z) * .06)), null, 0, 'rgba(0,0,0,.42)'); };

  // ---- 目印・ボタン ----
  const ICON = {
    jump: 'M4 19c5 0 6-13 11-13h5M17 3l3 3-3 3', shock: 'M12 3a9 9 0 1 0 .01 0M13 7l-4 6h4l-1 4 4-6h-4z', decoy: 'M9 6a3 3 0 1 0 .01 0M4 20v-5a5 5 0 0 1 10 0v5M17 4a3 3 0 0 1 0 6M18 12a5 5 0 0 1 3 4.5V20', rescue: 'M3 20h8v-7h10M5 14c1-6 6-9 12-8M14 3l3 3-3 3', launch: 'M5 13l7-8 7 8M12 5v14M6 21h12', shoot: 'M4 8h8c5 0 8 2 8 4s-3 4-8 4H4zM9 8v8', tap: 'M9 11V5a2 2 0 0 1 4 0v6l5 1.5c1 .4 1.4 1.2 1.2 2.2L18 20H9l-4-6 1.6-1L9 14.6z',
  };
  const icon = (id, x, y, size, color, w = 2.3) => { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(ICON[id])); g.restore(); };
  // 押すボタン：体の点 p の横に出る丸い札。pulse で脈を打つ
  function press(p, id, label, t, color = ORANGE, side = 0) {
    const q = P(p), text = tr(label); g.font = '800 12.5px system-ui,sans-serif'; const w = g.measureText(text).width + 34, h = 24;
    const x = Math.max(5, Math.min(W - w - 5, q[0] - w / 2 + side)), y = Math.max(5, q[1] - 36), k = 1 + .5 * ((t * 1.5) % 1);
    g.save(); g.translate(x + w / 2, y + h / 2); g.globalAlpha = 1 - (t * 1.5) % 1; g.strokeStyle = color; g.lineWidth = 2; g.save(); g.scale(1 + (k - 1) * .35, k); roundRect(-w / 2, -h / 2, w, h, 12); g.restore(); g.stroke(); g.restore();
    roundRect(x, y, w, h, 12); g.fillStyle = color; g.fill(); icon(id, x + 16, y + h / 2, 15, '#1b1206', 2.6);
    g.fillStyle = '#1b1206'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x + 27, y + h / 2 + .5); g.textBaseline = 'alphabetic';
  }
  const grips = (p, ready) => { const c = ready ? GO : AMBER, q = P(p); g.save(); if (ready) { g.shadowColor = GO; g.shadowBlur = 12 * (V.dpr || 1); } g.fillStyle = c; g.beginPath(); g.arc(q[0], q[1], ready ? 5.5 : 4.5, 0, TAU); g.fill(); g.restore(); };
  const wave = (p, u, r, color = PALE) => { if (u <= 0 || u >= 1) return; g.globalAlpha = 1 - u; ring(p, r * ease(u), color, 3, 'rgba(255,210,166,.22)'); g.globalAlpha = 1; };
  const burst = (p, u, color = '#ffb072') => { if (u <= 0 || u >= 1) return; const q = P(p), r = V.s * (0.5 + 1.9 * Math.sqrt(u)); const f = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); f.addColorStop(0, '#fff3d0'); f.addColorStop(.35, color); f.addColorStop(1, 'rgba(255,90,40,0)'); g.globalAlpha = 1 - u; g.fillStyle = f; g.beginPath(); g.arc(q[0], q[1], r, 0, TAU); g.fill(); g.globalAlpha = 1; };

  // 頭のまわりの光（ゲームの合図と同じ色。かわし・大物の図が使う）
  function sense(p, red) {
    const c = red ? RED : AMBER, q = P(p); g.save(); g.strokeStyle = c; g.lineWidth = red ? 3.6 : 2.8; g.lineCap = 'round'; g.shadowColor = c; g.shadowBlur = 8 * V.dpr;
    for (let i = -2; i <= 2; i++) { const a = -Math.PI / 2 + i * .52, r0 = 11, r1 = red ? 22 : 18; g.beginPath(); g.moveTo(q[0] + r0 * Math.cos(a), q[1] + r0 * Math.sin(a)); g.lineTo(q[0] + (r0 + r1) / 2 * Math.cos(a + .1), q[1] + (r0 + r1) / 2 * Math.sin(a + .1)); g.lineTo(q[0] + r1 * Math.cos(a), q[1] + r1 * Math.sin(a)); g.stroke(); } g.restore();
  }

  // ---- 道のり ----
  const go = (a, b) => u => mix(a, b, u), hop = (a, b, h) => u => { const p = mix(a, b, u); p[2] += 4 * h * u * (1 - u); return p; };
  const S = (t0, t1, f, pose, o = {}) => ({ t0, t1, f, pose, ...o });
  const RUN = t => step('runA', 'runB', t, 11);
  function at(sc, t) { const s = sc.path; let q = s[0]; for (const k of s) if (t >= k.t0) q = k; const u = cl((t - q.t0) / (q.t1 - q.t0)); return { q, u, p: q.f(u) }; }
  const mid = e => { const p = [...e.p]; p[2] += e.q.anchor === 'hand' ? -1 : e.q.anchor === 'mid' ? 0 : .95; return p; };
  function route(sc, t) {   // 点線＝これから、実線＝通った所
    const n = 90, a = sc.path[0].t0, b = sc.path[sc.path.length - 1].t1, pts = Array.from({ length: n + 1 }, (_, i) => mid(at(sc, lerp(a, b, i / n))));
    line(pts, 'rgba(255,162,92,.42)', 1.6, [2, 6]);
    const done = pts.slice(0, Math.max(1, Math.floor((t - a) / (b - a) * n) + 1)); if (done.length > 1) line(done.slice(-34), 'rgba(255,162,92,.75)', 2.4);
    const e = P(pts[n]), d = P(pts[n - 3]), r = Math.atan2(e[1] - d[1], e[0] - d[0]); g.strokeStyle = 'rgba(255,162,92,.8)'; g.lineWidth = 2; g.beginPath(); for (const k of [2.6, -2.6]) { g.moveTo(e[0], e[1]); g.lineTo(e[0] + 8 * Math.cos(r + k), e[1] + 8 * Math.sin(r + k)); } g.stroke();
  }
  function runner(sc, t) {
    const e = at(sc, t), q = e.q; shade(sc, q.anchor === 'hand' ? [e.p[0], e.p[1], e.p[2] - 2] : e.p);
    const pose = typeof q.pose === 'function' ? q.pose(t, e.u) : POSE[q.pose]; hero(e.p, pose, { anchor: q.anchor || 'feet', spin: q.spin ? q.spin(e.u) : 0, dir: q.dir || 1 }); return e;
  }
  // 追手の列：縁 x で止まって手を伸ばす
  const chase = (list, t, stop, speed = 4.4) => { for (const [x, y, z, dt = 0] of list) { const px = Math.min(stop - dt, x + speed * t), end = px >= stop - dt - .01; zrun([px, y, z], end ? t * .35 : t, {}); } };
  const cutHold = 1.05;   // 押す瞬間に止める秒数

  // ---- 場面 ----
  // dur：場面の長さ（s）。hold：[時刻, 押すボタンの描き方]。steps：[時刻, 文]。back／draw：人より奥／手前に描く物
  const pend = (piv, L, a) => [piv[0] + L * Math.sin(a), piv[1], piv[2] - L * Math.cos(a)];
  const bars = [[4.4, .2, 4], [8.8, .2, 4]];
  const ropePiv = [5, .2, 8.4], ropeL = 5.7;
  const zipA = [-1.5, .2, 5.9], zipB = [9.6, .2, 3.2], zipP = u => mix(zipA, zipB, u);
  const holds = [[3.1, 2.5], [5.9, 4.1], [3.3, 5.7]];
  const SC = {
    dodge: { name: 'かわし', dur: 5.2, boxes: [[-16, -3, 24.6, 6.4, 0], [3.8, -.6, 4.4, 3.6, 2.7, 0]], pts: [[-5.2, -2.6, 0], [8.8, 3, 0], [8.6, -3, -.4], [5.4, 1, 6], [-5.2, 3, 0]],
      path: [S(0, 2.25, () => [-.2, .4, 0], (t, u) => tween('stand', 'land', .25 + .1 * Math.sin(t * 5)), { dir: -1 }), S(2.25, 2.5, () => [-.2, .4, .25], 'kick', { dir: -1 }), S(2.5, 3.5, hop([-.2, .4, .25], [5.7, 1, 2.7], 2.1), (t, u) => POSE[u > .12 && u < .82 ? 'tuck' : 'land'], { spin: u => -360 * ease(cl((u - .08) / .8)), dir: -1 }), S(3.5, 5.2, () => [5.7, 1, 2.7], 'land', { dir: -1 })],
      hold: [[2.2, t => press([-.2, .4, 2.5], 'jump', 'ジャンプ', t, RED, 70)]],
      steps: [[0, '噛まれる直前、オレンジから赤に光る'], [1.9, '赤でジャンプ（連打では出ない）'], [2.5, '追手を蹴って、近くの足場へ逃げる']],
      draw: t => {
        const x = lerp(-7.4, -1.55, ease(cl(t / 1.9))), hit = cl((t - 2.35) / .8);
        const z2 = lerp(-9.6, -5, ease(cl(t / 2.1))) - .9 * hit; ring([z2, 2.4, 0], .42, null, 0, 'rgba(0,0,0,.42)'); zrun([z2, 2.4, 0], hit ? 0 : t);
        ring([x - 2.6 * ease(hit), .4, 0], .45, null, 0, 'rgba(0,0,0,.42)');
        if (hit) zombie([x - 2.6 * ease(hit), .4, 1.5 * Math.sin(Math.PI * hit)], POSE.fall, { spin: -74 * hit, lie: hit }); else zombie([x, .4, 0], t > 1.5 ? tween('zA', 'bite', ease(cl((t - 1.5) / .6))) : step('zA', 'zB', t, 9));
      },
      over: t => {   // 頭のまわりの光（ゲームの合図と同じ色と順）
        if (t < 1.15 || t > 2.32) return; sense([-.2, .4, 2.05], t >= 1.95);
        // 左下：オレンジ → 赤 の順と、いまの位置
        const u = cl((t - 1.15) / 1.05), x = 12, y = H - 32; roundRect(x, y, 122, 22, 11); g.fillStyle = 'rgba(10,15,22,.85)'; g.fill(); roundRect(x + 10, y + 8, 68, 6, 3); g.fillStyle = AMBER; g.fill(); roundRect(x + 80, y + 8, 32, 6, 3); g.fillStyle = RED; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 10 + 86 * u, y + 11, 5, 0, TAU); g.fill();
      } },
    // 回し蹴り（12/26、strike.js）：決め技・乗り越えでたまると手足が光り、光っている間にかわしを合わせると、まわりの追手をまとめて蹴り飛ばす
    strike: { name: '回し蹴り', dur: 5.8, boxes: [[-14, -2.6, 15.4, 5.2, 0], [4.2, -2.6, 18, 5.2, 0]], pts: [[-3, -2.6, 0], [14, -2.6, 0], [14, 2.6, 0], [6, 0, 3.8], [-3, 2.6, 0]],
      path: [S(0, .8, go([-3.4, .2, 0], [.9, .2, 0]), RUN), S(.8, 1.7, hop([.9, .2, 0], [5, .2, 0], 1.6), (t, u) => POSE[u > .14 && u < .84 ? 'tuck' : 'land'], { spin: u => 360 * ease(cl((u - .1) / .78)) }), S(1.7, 2.2, go([5, .2, 0], [8, .2, 0]), RUN),
        S(2.2, 3.05, () => [8, .2, 0], (t, u) => tween('stand', 'land', .25 + .1 * Math.sin(t * 5))), S(3.05, 3.25, () => [8, .2, .15], (t, u) => tween('land', 'kick', u)), S(3.25, 3.9, () => [8, .2, .25], 'kick'), S(3.9, 4.1, () => [8, .2, 0], (t, u) => tween('land', 'stand', u)), S(4.1, 5.8, go([8, .2, 0], [16.4, .2, 0]), RUN)],
      hold: [[3.03, t => press([8, .2, 2.5], 'jump', 'ジャンプ', t, AMBER)]],
      steps: [[0, '決め技や乗り越えでたまると、手足が光る'], [2.2, '光っている間に、かわしを合わせる'], [3.2, 'まわりの追手をまとめて蹴り飛ばす']],
      draw: t => {
        const u = ease(cl((t - .9) / 2.1)), k = cl((t - 3.28) / .8);
        for (const [from, near, to] of [[[17, .4], [9.7, .3], [13.4, 1.2]], [[16, 2.1], [8.9, 1.7], [11.2, 4.4]], [[15, -2], [7.2, -1.5], [5.2, -4.4]]]) {
          const x = lerp(from[0], near[0], u), y = lerp(from[1], near[1], u); if (!k) { zrun([x, y, 0], t < 3 ? t : 0); continue; }
          zombie([lerp(near[0], to[0], ease(k)), lerp(near[1], to[1], ease(k)), 1.7 * Math.sin(Math.PI * k)], POSE.fall, { spin: -74 * Math.min(1, k * 1.4), lie: k });
        }
      },
      over: t => {
        if (t > 1.6 && t < 3.3) { const p = at(SC.strike, t).p, pulse = .75 + .25 * Math.sin(t * 9); for (const [dx, dz, r] of [[-.5, 1.05, .5], [.5, 1.05, .5], [-.35, .12, .38], [.35, .12, .38]]) { const q = P([p[0] + dx, p[1], p[2] + dz]), R = V.s * r, f = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], R); f.addColorStop(0, 'rgba(230,255,255,.95)'); f.addColorStop(.35, 'rgba(126,232,239,.7)'); f.addColorStop(1, 'rgba(126,232,239,0)'); g.globalAlpha = pulse; g.fillStyle = f; g.beginPath(); g.arc(q[0], q[1], R, 0, TAU); g.fill(); } g.globalAlpha = 1; }
        if (t > 2.45 && t < 3.15) sense([8, .2, 2.05], false);
        wave([8, .2, .9], (t - 3.27) / .55, 4.2, '#7ee8ef'); wave([8, .2, .05], (t - 3.33) / .6, 4.2, '#7ee8ef'); burst([8.9, .3, 1.1], (t - 3.27) / .35, '#7ee8ef');
      } },
    // 乗り越えの技（12/24、flow-vault.js）。技が有効なときだけ一覧に出す（下の ORDER）
    leap: { name: '止まらず越える', dur: 5.2, boxes: [[-18, -2, 38, 4.6, 0], [5.6, -2, 14, 4.6, 1.9, 0, 'plain'], [-.5, -1.4, .9, 3.4, 1.1, 0, 'wood']], pts: [[-4.4, -2, -.3], [11.6, -2, .4], [11.6, 2.4, 1.9], [7, 1, 4.4], [-4.4, 2.4, 0]],
      path: [S(0, .95, go([-6.4, .2, 0], [-2.4, .2, 0]), RUN), S(.95, 1.65, hop([-2.4, .2, 0], [2.7, .2, 0], 1.45), (t, u) => tween('land', 'split', cl(Math.sin(Math.PI * u) * 1.6))), S(1.65, 2.05, go([2.7, .2, 0], [3.6, .2, 0]), RUN),
        S(2.05, 2.6, u => { const p = mix([3.6, .2, 0], [7.9, .2, 1.9], u); p[2] = lerp(0, 1.9, ease(cl(u * 1.6))) + 1.1 * Math.sin(Math.PI * Math.min(1, u * 1.1)) * (1 - .6 * u); return p; }, 'plunge', { spin: u => lerp(0, 108, ease(u)) }),
        S(2.6, 3.1, go([7.9, .2, 1.9], [10.2, .2, 1.9]), 'tuck', { spin: u => lerp(108, 360, u) }), S(3.1, 5.2, go([10.2, .2, 1.9], [19, .2, 1.9]), RUN)],
      hold: [[.93, t => press([-2.4, .2, 2.1], 'jump', 'ジャンプ', t)], [2.03, t => press([3.6, .2, 2.1], 'jump', 'ジャンプ', t)]],
      steps: [[0, '走ったまま、段差へ向かう'], [.9, '手前でジャンプ。早すぎるとふつうの登りになる'], [2.6, '止まらずに飛び越えて、走り抜ける']],
      draw: t => { chase([...(t > 2.4 ? [] : [[-10.5, 1, 0, .1]]), [-12.5, -1, 0, 2.2]], t, -.9); if (t > 2.4) zombie([-.95, .4, .2], tween('climbZ', 'climb', .5 + .5 * Math.sin(t * 5))); } },
    // 跳び移りの決め技（12/24、gap-trick.js・flow-vault.js）。絵は①の低い前宙。スマホはジャンプのボタンが光る（#tJump.gap-ready）・足元に輪（gap-show.js）
    //   12/26 後半に高台からの飛び込み（gap-trick.js の planPlunge）を足した
    gap: { name: '決め技で跳び移る', dur: 6.4, boxes: [[-18, -2, 19.4, 4.6, 0], [5.4, -2, 8.6, 4.6, 0], [15.6, -2, 16, 4.6, -5.2]], pts: [[-4.2, -2, -.4], [21.6, -2, -6.2], [21.6, 2.4, -5.2], [3.4, .2, 3.9], [-4.2, 2.4, 0]],
      path: [S(0, 1.15, go([-6.4, .2, 0], [.5, .2, 0]), RUN), S(1.15, 1.95, hop([.5, .2, 0], [6.6, .2, 0], 1.5), (t, u) => POSE[u > .14 && u < .84 ? 'tuck' : u < .5 ? 'air' : 'land'], { spin: u => 360 * ease(cl((u - .1) / .78)) }), S(1.95, 2.15, go([6.6, .2, 0], [7.7, .2, 0]), 'land'), S(2.15, 3.05, go([7.7, .2, 0], [13.3, .2, 0]), RUN),
        S(3.05, 4.15, u => { const p = mix([13.3, .2, 0], [18.6, .2, -5.2], u); p[2] = 2.4 * u - 7.6 * u * u; return p; }, 'plunge', { spin: u => lerp(10, 118, ease(cl(u * 1.25))) }), S(4.15, 4.6, go([18.6, .2, -5.2], [20.6, .2, -5.2]), 'tuck', { spin: u => lerp(118, 360, u) }), S(4.6, 6.4, go([20.6, .2, -5.2], [30, .2, -5.2]), RUN)],
      hold: [[1.13, t => press([.5, .2, 2.1], 'jump', 'ジャンプ', t, '#7ee8ef')], [3.03, t => press([13.3, .2, 2.1], 'jump', 'ジャンプ', t, '#7ee8ef')]],
      steps: [[0, '走ったまま、屋根の縁へ向かう'], [.72, '足元に水色の輪が出たらジャンプ'], [1.5, '噛まれずに跳び移り、その後しばらく速く走れる'], [2.6, '高台でも、輪が出れば飛び込んで降りられる']],
      draw: t => { chase([[-9.6, 1.1, 0, .2], [-11.4, -1, 0, 1.5]], t, 1); const cue = (x, edge) => { ring([x, .22, 0], .95, '#7ee8ef', 3.5, 'rgba(126,232,239,.22)'); line([[edge, -1.9, 0], [edge, 2.5, 0]], '#7ee8ef', 3); }; if (t > .55 && t < 1.17) cue(-6.4 + 6.9 * t / 1.15, 1.36); if (t > 2.55 && t < 3.07) cue(7.7 + 5.6 * (t - 2.15) / .9, 13.96); } },
    hook: { name: 'フック', dur: 4.6, boxes: [[-18, -2.4, 19.4, 5.2, 0], [7, -1.6, 9, 4.8, 5]], pts: [[-5.4, -2.4, -.6], [13, -1.6, 2.6], [13, 3, 5], [10, 0, 7.8], [-5.4, 2.4, 0]],
      path: [S(0, 1.35, go([-5.2, .2, 0], [.4, .2, 0]), RUN), S(1.35, 1.6, () => [.4, .2, 0], 'climb'), S(1.6, 2.75, u => { const p = mix([.4, .2, 0], [8.3, .4, 5], ease(u)); p[2] += 1.1 * Math.sin(Math.PI * u) - (u > .9 ? 0 : 0); return p; }, 'air'), S(2.75, 4.3, go([8.3, .4, 5], [12.6, .4, 5]), RUN)],
      hold: [[1.4, t => press([.4, .2, 2.5], 'tap', touch() ? 'タップ' : 'Q', t)]],
      steps: [[0, '高い所に、ひし形の印が出たら'], [1.1, '画面をタップ ／ Qキー'], [1.7, '綱で一気に引き上げられる']],
      draw: t => chase([[-9.4, 1.4, 0, .3], [-11.6, -1.1, 0, 2.4]], t, 1),
      over: t => { const a = [7.05, .4, 5.3], q = P(a); if (t > 1.42 && t < 2.6) { const e = at(SC.hook, t), h = [e.p[0] + .35, e.p[1], e.p[2] + 1.75]; line([h, mix(h, a, cl((t - 1.42) / .16))], PALE, 2.4); }   // 12/26 綱は投げて伸びる（hook-show.js）
        if (t > .55 && t < 2.6) { const r = 9 + 1.6 * Math.sin(t * 7); g.save(); g.shadowColor = '#7ceaff'; g.shadowBlur = 9 * V.dpr; g.strokeStyle = '#a9f3ff'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(q[0], q[1] - r); g.lineTo(q[0] + r, q[1]); g.lineTo(q[0], q[1] + r); g.lineTo(q[0] - r, q[1]); g.closePath(); g.stroke(); g.restore(); } } },
    items: { name: 'アイテム', dur: 7.2, boxes: [[5.4, 1.2, 6, 4.4, 4.6], [-18, -3.4, 24.6, 6.8, 0]], pts: [[-6, -3.4, -.2], [10.2, 1.2, 2], [10.2, 4, 4.6], [8, 3, 6.6], [-6, 3, 0]], pad: [10, 10, 10, 34],
      steps: [[0, '衝撃玉：近くのゾンビを吹き飛ばす'], [2.4, '分身：追手をおびき寄せる'], [4.8, '緊急退避：安全な高台へ自動で逃げる']],
      draw: t => {
        const k = Math.min(2, Math.floor(t / 2.4)), u = t - k * 2.4, Z = [[-3.6, .8], [-2.7, -1.9], [2.9, 1.3], [2.3, -2]], sh = (x, y) => ring([x, y, 0], .42, null, 0, 'rgba(0,0,0,.42)');
        if (k === 0) { const b = cl((u - .9) / .9); wave([-.3, -.2, .1], b, 5.6); const all = Z.map(([x, y]) => { const n = ease(cl(u / .9)), d = 1.9 * ease(b); const px = lerp(x * 1.5, x, n), py = lerp(y * 1.3, y, n), l = Math.hypot(x, y); return [px + x / l * d, py + y / l * d, b, x]; }).sort((a, c) => c[1] - a[1]);
          for (const [x, y] of all) sh(x, y); const h = () => { sh(-.3, -.2); hero([-.3, -.2, 0], POSE[u > .85 && u < 1.2 ? 'land' : 'stand']); }; let done = false;
          for (const [x, y, q, s] of all) { if (!done && y < -.2) { h(); done = true; } q ? zombie([x, y, 1.1 * Math.sin(Math.PI * q)], POSE.fall, { spin: -74 * q, lie: q, dir: s < 0 ? 1 : -1 }) : zombie([x, y, 0], step('zA', 'zB', t + x, 9), { dir: s < 0 ? 1 : -1 }); } if (!done) h(); }
        if (k === 1) { const d = [3.1, .8], n = ease(cl(u / 1.7)), from = [[-4.6, 1.6], [-3.6, .1], [-5.6, -.6]], to = [[1.6, 1.8], [1.7, .1], [2.9, -.9]]; ring([d[0], d[1], 0], 1.1, TEAL, 1.6); sh(...d); from.map((f, i) => [lerp(f[0], to[i][0], n), lerp(f[1], to[i][1], n)]).forEach(p => { sh(...p); zombie([p[0], p[1], 0], step('zA', 'zB', t + p[0], 9)); }); body([d[0], d[1], 0], POSE.stand, { color: '#5fe0b8', alpha: .85, dir: -1 }); const r = [lerp(-1.6, -5, ease(cl((u - .2) / 1.9))), -2.6, 0]; sh(r[0], r[1]); hero(r, RUN(t), { dir: -1 }); }
        if (k === 2) { const j = cl((u - .75) / .9), a = [-1, -.4, 0], b = [7.6, 2.6, 4.6], p = hop(a, b, 2.2)(ease(j)); line(Array.from({ length: 25 }, (_, i) => { const q = hop(a, b, 2.2)(i / 24); q[2] += .9; return q; }), 'rgba(255,162,92,.6)', 1.8, [2, 6]); const n = ease(cl(u / .8)); [[-3.9, .9], [-3.2, -2], [1.9, 1]].forEach(([x, y]) => { const q = [lerp(x * 1.5, x * .62, n), lerp(y * 1.3, y * .8, n)]; sh(...q); zombie([q[0], q[1], 0], step('zA', 'zB', t + x, 9), { dir: x < 0 ? 1 : -1 }); }); if (!j) sh(a[0], a[1]); if (j > .02 && j < 1) line([[p[0] + .4, p[1], p[2] + 1.8], [b[0] - 1.4, b[1], b[2] + .3]], PALE, 2); hero(p, j > .02 && j < 1 ? POSE.air : POSE[j >= 1 ? 'land' : 'stand']); if (j >= 1) wave([b[0], b[1], b[2]], cl((u - 1.65) / .5), 1.5); }
      },
      over: t => { const k = Math.min(2, Math.floor(t / 2.4)), n = ['衝撃玉', '分身', '緊急退避'], ic = ['shock', 'decoy', 'rescue'], c = ['#EF9F27', TEAL, '#8fcf4a']; g.font = '700 11.5px system-ui,sans-serif'; g.textBaseline = 'middle'; const ws = n.map(s => g.measureText(tr(s)).width + 36), sum = ws.reduce((a, b) => a + b, 0) + 16; let x = Math.max(4, (W - sum) / 2);
        n.forEach((s, i) => { const on = i === k; roundRect(x, H - 30, ws[i], 24, 12); g.fillStyle = on ? c[i] : 'rgba(10,15,22,.85)'; g.fill(); g.strokeStyle = on ? PALE : 'rgba(255,255,255,.18)'; g.lineWidth = 1.2; g.stroke(); icon(ic[i], x + 16, H - 18, 15, on ? '#1b1206' : c[i], 2.3); g.fillStyle = on ? '#1b1206' : '#c9d2da'; g.textAlign = 'left'; g.fillText(tr(s), x + 27, H - 17.5); x += ws[i] + 8; }); g.textBaseline = 'alphabetic'; } },
    wallrun: { name: '壁走り', dur: 4.9, boxes: [[2.2, 1, 9.4, 3, 4.6, -9, 'plain'], [-18, -2, 19.2, 4.6, 0], [12.4, -2, 8, 4.6, 0]], pts: [[-4.4, -1.6, -.4], [16.6, -1.6, -.6], [2.2, 2.6, 4.6], [11.6, 2.6, 4.6], [16.6, 2, 0]],
      path: [S(0, 1.05, go([-3.8, .45, 0], [.8, .45, 0]), RUN), S(1.05, 1.45, hop([.8, .45, 0], [2.9, .62, 1.1], .5), 'air'), S(1.45, 2.9, go([2.9, .62, 1.1], [10.3, .62, 1.1]), (t => step('wallA', 'wallB', t, 13)), { spin: () => -14 }), S(2.9, 3.6, hop([10.3, .62, 1.1], [13.4, 0, 0], 1.3), 'air'), S(3.6, 4.7, go([13.4, 0, 0], [16.4, 0, 0]), RUN)],
      hold: [[1.0, t => press([.8, .45, 2], 'jump', 'ジャンプ', t, ORANGE, -26)], [2.86, t => press([10.3, .62, 3.5], 'jump', 'ジャンプ', t, GOLD, 40)]],
      steps: [[0, '青緑の帯がある壁へ走る'], [.85, '壁ぎわでジャンプ。前へ進むと壁を走る'], [2.6, '「JUMP」の看板で、もう一度ジャンプ']],
      back: () => { const y = .99, a = 2.3, b = 11.5; poly([[a, y, .55], [b, y, .55], [b, y, 1.35], [a, y, 1.35]], '#0f6d60', '#96e2ce', 1); for (let x = a + .6; x < 11.2; x += 1.2) line([[x, y, 1.16], [x + .36, y, .95], [x, y, .74]], '#e6f4ea', 2.2);
        poly([[8.5, y, 2.2], [11.4, y, 2.2], [11.4, y, 3.8], [8.5, y, 3.8]], '#2a1a10', '#ffb92a', 2); const p = P([9.95, y, 3]); g.save(); g.transform(cy, sy * sp, 0, 1, p[0], p[1]); g.fillStyle = '#ffb92a'; g.font = '900 9.5px Georgia,serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('↑JUMP', 0, 0); g.restore(); g.textBaseline = 'alphabetic'; },
      draw: t => chase([[-8.4, 1.6, 0, .3], [-10.4, -.9, 0, 1.9]], t, 1) },
    blast: { name: '爆破ジャンプ', dur: 4.7, boxes: [[9, -2, 7, 5.4, 5.4], [-18, -2.8, 25.4, 5.8, 0]], pts: [[-5.4, -2.8, -.2], [14.4, -2, 3.6], [14.4, 3, 5.4], [9.5, 0, 9], [-5.4, 2.6, 0]],
      path: [S(0, .95, go([-5.6, .2, 0], [-.6, .2, 0]), RUN), S(.95, 1.35, go([-.6, .2, 0], [2.1, .2, 0]), RUN), S(1.35, 1.75, hop([2.1, .2, 0], [4, .2, 1.12], .5), 'air'), S(1.75, 2.15, () => [4, .2, 1.12], 'down'), S(2.15, 3.35, hop([4, .2, 1.12], [10.6, .4, 5.4], 3), 'air'), S(3.35, 4.5, go([10.6, .4, 5.4], [13.8, .4, 5.4]), RUN)],
      hold: [[.92, t => press([4, .2, 2.9], 'tap', touch() ? '爆破' : 'Q', t, '#ff7a5c')]],
      steps: [[0, '赤いドラム缶に近づく'], [.8, '缶をタップ ／ Qキー'], [1.3, '自動で缶へ跳び乗り、爆風で高い屋上へ']],
      back: t => { if (t >= 2.15) return; const q = P([4, .2, 0]), r = .52 * V.s, h = 1.12 * V.s * cp, e = r * sp; g.fillStyle = '#b52d1d'; g.beginPath(); g.ellipse(q[0], q[1], r, e, 0, 0, Math.PI); g.lineTo(q[0] - r, q[1] - h); g.lineTo(q[0] + r, q[1] - h); g.closePath(); g.fill(); g.fillStyle = GOLD; g.fillRect(q[0] - r, q[1] - h * .62, r * 2, h * .24); g.fillStyle = '#e0533d'; g.beginPath(); g.ellipse(q[0], q[1] - h, r, e, 0, 0, TAU); g.fill();
        if (t < 1.35) { const b = P([4, .2, 2]), k = 7 + Math.sin(t * 8); g.fillStyle = '#e63b2e'; g.strokeStyle = '#fff4d6'; g.lineWidth = 1.6; g.beginPath(); g.arc(b[0], b[1], k, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#fff4d6'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, d = i % 2 ? k * .34 : k * .72; g[i ? 'lineTo' : 'moveTo'](b[0] + d * Math.cos(a), b[1] + d * Math.sin(a)); } g.fill(); } },
      draw: t => { const b = cl((t - 2.15) / .7); if (!b) chase([[-9.4, 1.6, 0, 1.2], [-11.4, -1.2, 0, 2.8]], t, 1.6, 4); else for (const [x, y] of [[-.8, 1.6], [-2.8, -1.2]]) zombie([x - 2.2 * ease(b), y, 1.2 * Math.sin(Math.PI * b)], POSE.fall, { spin: -74 * b, lie: b }); },
      over: t => { burst([4, .2, .7], (t - 2.15) / .6, '#ff8a3c'); wave([4, .2, .05], (t - 2.15) / .7, 4.4, '#ffb072'); } },
    jumpgun: { name: 'ジャンプ弾', dur: 4.7, boxes: [[8.6, -2, 7, 5.4, 5.4], [-18, -2.8, 24.6, 5.8, 0]], pts: [[-5.4, -2.8, -.2], [14.2, -2, 3.6], [14.2, 3, 5.4], [9.5, 0, 9], [-5.4, 2.6, 0]],
      path: [S(0, .8, go([-5.6, .2, 0], [-1.6, .2, 0]), RUN), S(.8, 1.9, go([-1.6, .2, 0], [3.8, .2, 0]), RUN), S(1.9, 2.1, () => [3.8, .2, 0], 'down'), S(2.1, 3.3, hop([3.8, .2, 0], [10.4, .4, 5.4], 3.2), 'air'), S(3.3, 4.5, go([10.4, .4, 5.4], [13.6, .4, 5.4]), RUN)],
      hold: [[1.95, t => press([3.8, .2, 2.1], 'launch', touch() ? 'ジャンプ弾' : '4', t, GOLD)]],
      steps: [[0, '金色のJUMPを拾う'], [1.0, '「ジャンプ弾」ボタン ／ 4キー'], [2.1, '金の印の床へ、大ジャンプ']],
      back: t => { if (t >= .8) return; const p = [-1.6, .2, .95 + .1 * Math.sin(t * 5)], q = P(p), r = .3 * V.s; ring([-1.6, .2, 0], .8, 'rgba(255,197,104,.6)', 1.6); g.save(); g.shadowColor = GOLD; g.shadowBlur = 12 * V.dpr; g.fillStyle = GOLD; g.beginPath(); g.moveTo(q[0], q[1] - r * 1.3); g.lineTo(q[0] + r, q[1]); g.lineTo(q[0], q[1] + r * 1.3); g.lineTo(q[0] - r, q[1]); g.closePath(); g.fill(); g.restore(); g.font = '900 11px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#573313'; g.strokeText('JUMP', q[0], q[1] - r * 2); g.fillStyle = '#ffe2a2'; g.fillText('JUMP', q[0], q[1] - r * 2); g.textAlign = 'left'; },
      draw: t => chase([[-9.8, 1.6, 0, .9], [-11.8, -1.2, 0, 2.8]], t, 3, 4.2),
      over: t => { if (t > .8 && t < 3.3) ring([10.4, .4, 5.42], .72, GOLD, 2.6); wave([3.8, .2, .05], (t - 2.1) / .6, 3, '#7ceaff'); if (t > .8 && t < 1.2) { const u = (t - .8) / .4, q = P([lerp(-1.6, .4, u), .2, 2.3 + u]); g.globalAlpha = 1 - u; g.fillStyle = GOLD; g.font = '900 13px system-ui'; g.textAlign = 'center'; g.fillText('+1', q[0], q[1]); g.textAlign = 'left'; g.globalAlpha = 1; } } },
    zip: { name: 'ジップライン', dur: 5.1, boxes: [[9.6, -2, 8, 4.6, 0], [-18, -2, 17.4, 4.6, 3.2]], pts: [[-5, -2, 3], [14.8, -2, -.6], [14.8, 2.4, 0], [-1.5, 2, 6.6], [-5, 2.4, 3.2]],
      path: [S(0, .9, go([-5, .2, 3.2], [-1.6, .2, 3.2]), RUN), S(.9, 1.2, hop([-1.6, .2, 5.2], zipP(.02), .3), 'hang', { anchor: 'hand' }), S(1.2, 3.05, u => zipP(lerp(.02, .9, u * (1.5 + .5 * u) / 2)), (t, u) => tween('back', 'hang', cl(u * 2)), { anchor: 'hand' }), S(3.05, 3.8, u => hop([8.5, .2, 1.45], [12, .2, 0], 1.3)(u), 'air'), S(3.8, 4.9, go([12, .2, 0], [14.4, .2, 0]), RUN)],
      hold: [[.88, t => press([-1.6, .2, 5.4], 'jump', 'ジャンプ', t, ORANGE, 40)], [3.0, t => press([8.5, .2, 4], 'jump', 'ジャンプ', t)]],
      steps: [[.0, 'ロープの下でジャンプ'], [1.3, 'あとは自動で渡る'], [2.8, '降りるときもジャンプで遠くへ']],
      back: t => { const a = zipA, b = [10.4, .2, 3]; line([[a[0], a[1], 3.2], [a[0], a[1], 6.1]], '#8d6f4c', 4); line([[b[0], b[1], 0], [b[0], b[1], 3.15]], '#8d6f4c', 4); line([a, b], '#cfdbe6', 2); const e = at(SC.zip, t); if (t >= 1.2 && t < 3.05) grips(e.p, false); },
      draw: t => chase([[-9, 1.5, 3.2, .4], [-11, -1, 3.2, 2]], t, -.8) },
    rope: { name: 'ロープ振り', dur: 5.3, boxes: [[10, -2, 8, 4.6, 1.4], [-18, -2, 19.2, 4.6, 0]], pts: [[-4.8, -2, -.4], [15, -2, 0], [15, 2.4, 1.4], [5, 1.4, 8.4], [-4.8, 2.4, 0]],
      path: [S(0, 1, go([-4.4, .2, 0], [.4, .2, 0]), RUN), S(1, 1.35, hop([.4, .2, 2], pend(ropePiv, ropeL, -.72), .35), 'climb', { anchor: 'hand' }), S(1.35, 3.0, u => pend(ropePiv, ropeL, lerp(-.72, .66, ease(u))), (t, u) => tween('back', 'fwd', u), { anchor: 'hand' }), S(3.0, 3.85, u => hop([8.5, .2, 1.9], [11.6, .2, 1.4], 1.3)(u), 'air'), S(3.85, 5, go([11.6, .2, 1.4], [14.6, .2, 1.4]), RUN)],
      hold: [[.97, t => press([.4, .2, 1.9], 'jump', 'ジャンプ', t, ORANGE, -34)], [2.93, t => press([8.5, .2, 4.3], 'jump', 'ジャンプ', t, GO)]],
      steps: [[0, '縁で跳ぶと、ロープを自動でつかむ'], [1.4, '前へ押し続けて、大きく振る'], [2.6, '持ち手が緑に変わったらジャンプ']],
      back: t => { line([[ropePiv[0], 1.8, -6], [ropePiv[0], 1.8, 8.5]], '#6e573c', 5); line([[ropePiv[0], 1.8, 8.4], ropePiv], '#8d6f4c', 4); ring([.4, .2, 0], .7, AMBER, 2); const e = at(SC.rope, t), h = t < 1.35 ? pend(ropePiv, ropeL, -.72) : t < 3 ? e.p : pend(ropePiv, ropeL, .66 * Math.cos((t - 3) * 2)); line([ropePiv, h], '#d8c39c', 2.4); grips(h, t > 2.6 && t < 3.05); },
      draw: t => chase([[-9, 1.5, 0, .4], [-11, -1, 0, 2]], t, .6) },
    bar: { name: '鉄棒', dur: 5.4, boxes: [[12, -2, 8, 4.6, .8], [-18, -2, 19.2, 4.6, 1.4]], pts: [[-4.6, -2, 1], [17, -2, 0], [17, 2.4, .8], [6, .2, 6.2], [-4.6, 2.4, 1.4]],
      path: [S(0, .85, go([-4.2, .2, 1.4], [.8, .2, 1.4]), RUN), S(.85, 1.3, hop([.8, .2, 3.4], bars[0], .5), 'climb', { anchor: 'hand' }), S(1.3, 2.3, () => bars[0], (t, u) => tween('back', 'fwd', ease(u)), { anchor: 'hand', spin: u => lerp(38, -44, ease(u)) }), S(2.3, 2.85, hop(bars[0], bars[1], .8), 'climb', { anchor: 'hand' }), S(2.85, 3.7, () => bars[1], (t, u) => tween('back', 'fwd', ease(u)), { anchor: 'hand', spin: u => lerp(34, -44, ease(u)) }), S(3.7, 4.4, hop([10, .2, 2.4], [13.4, .2, .8], 1.3), 'air'), S(4.4, 5.3, go([13.4, .2, .8], [16.6, .2, .8]), RUN)],
      hold: [[2.27, t => press([5.6, .2, 4.7], 'jump', 'ジャンプ', t, GO)]],
      steps: [[0, '鉄棒へ跳ぶと自動でつかむ'], [1.4, '前へ振れて、持ち手が緑になったらジャンプ'], [2.5, '次の鉄棒や足場へつなぐ']],
      back: t => bars.forEach((b, i) => { for (const s of [-1.5, 1.5]) line([[b[0], b[1] + s, b[2]], [b[0], b[1] + s, -7]], 'rgba(120,146,172,.55)', 2.4); line([[b[0], b[1] - 1.5, b[2]], [b[0], b[1] + 1.5, b[2]]], '#b9c8d6', 4); const ready = i ? t > 3.4 && t < 3.75 : t > 2 && t < 2.35; for (const s of [-.42, .42]) grips([b[0], b[1] + s, b[2]], ready); }),
      draw: t => chase([[-9, 1.5, 1.4, .4], [-11, -1, 1.4, 2]], t, 1) },
    hang: { name: 'ぶら下がり', dur: 5.4, boxes: [[1, 1, 8.4, 3, 7.3, 0, 'plain'], [-18, -2.4, 27.4, 3.4, 0]], pts: [[-4, -1.6, -.2], [9.4, -2.4, .4], [9.4, 3, 7.3], [1, 3, 7.3], [4, 2, 9], [-4, 1, 0]], pad: [10, 6, 10, 4],
      path: [S(0, 1, go([-5.2, -.4, 0], [2.4, .3, 0]), RUN), S(1, 1.4, hop([2.4, .5, 2], [3.6, .9, 2.5], .35), 'climb', { anchor: 'hand' }), S(1.4, 1.8, () => [3.6, .9, 2.5], 'hang', { anchor: 'hand' }), S(1.8, 2.3, hop([3.6, .9, 2.5], [6.5, .9, 4.1], .5), 'climb', { anchor: 'hand' }), S(2.3, 2.65, () => [6.5, .9, 4.1], 'hang', { anchor: 'hand' }), S(2.65, 3.15, hop([6.5, .9, 4.1], [4, .9, 5.7], .5), 'climb', { anchor: 'hand', dir: -1 }), S(3.15, 3.5, () => [4, .9, 5.7], 'hang', { anchor: 'hand', dir: -1 }), S(3.5, 3.95, hop([4, .9, 5.7], [4.6, .9, 7.3], .3), 'climb', { anchor: 'hand' }), S(3.95, 4.3, go([4.6, .9, 6.4], [5, 2, 7.3]), 'climb'), S(4.3, 5.4, go([5, 2, 7.3], [8, 2.4, 7.3]), RUN)],
      hold: [[.97, t => press([2.4, .3, 1.9], 'jump', 'ジャンプ', t, ORANGE, -52)], [1.78, t => press([3.6, .9, 2.4], 'jump', 'ジャンプ', t, ORANGE, -70)]],
      steps: [[0, '窓台へ跳ぶと、自動でぶら下がる'], [1.45, 'ジャンプで次の取っ手へ、止まらず登る'], [3.3, '追手も登ってくる。上まで登り切る']],
      back: () => { const y = .98; for (const x of [1.3, 4.9, 9.1]) poly([[x - .12, y, 0], [x + .12, y, 0], [x + .12, y, 7.2], [x - .12, y, 7.2]], '#4b3826'); for (const [x, z] of holds) { poly([[x + .25, y, z + .12], [x + 1.25, y, z + .12], [x + 1.25, y, z + 1.25], [x + .25, y, z + 1.25]], '#5b4a38', '#2c2118', 1); line([[x + .75, y, z + .12], [x + .75, y, z + 1.25]], '#2c2118', 1); box([x - .25, .72, 2, .28, z + .08, z - .1, 'wood']); } },
      draw: t => { const c = t - 2.3; if (c < 0) chase([[-9, -1.4, 0, .3], [-11, .2, 0, 1.6]], t, 1.6, 4.4); else { zrun([1.3, -1.4, 0], t * .4); const u = cl(c / 1.4); zombie(mix([3, .8, .1], [3.4, .8, .75], ease(u)), tween('climbZ', 'climb', .5 + .5 * Math.sin(t * 5))); } } },
    // 大物（12/25、big-attack.js・docs/BIG_ZOMBIE_2026-12-25.md）：拳を引く → 赤で横なぎ。高い所の人には、そばのゾンビを持ち上げて投げる（撃つと落とす）
    big: { name: '大物', dur: 7.6, boxes: [[-16, -3, 20.6, 6.4, 0], [4.6, -2.4, 9, 5.4, 2.6, 0]], pts: [[-7, -2.6, 0], [12.4, -2.4, 1.6], [12.4, 3, 2.6], [-1.6, .4, 5.3], [-7, 3, 0]], pad: [8, 6, 8, 6],
      path: [S(0, 1.95, () => [.7, .4, 0], (t, u) => tween('stand', 'land', .25 + .1 * Math.sin(t * 5)), { dir: -1 }), S(1.95, 2.2, u => [lerp(.7, .95, u), .4, 1.25 * ease(cl(u * 1.8))], 'kick', { dir: -1 }), S(2.2, 3.05, hop([.95, .4, 1.25], [6.6, .8, 2.6], 1.5), (t, u) => POSE[u > .12 && u < .82 ? 'tuck' : 'land'], { spin: u => -360 * ease(cl((u - .08) / .8)), dir: -1 }), S(3.05, 3.3, () => [6.6, .8, 2.6], 'land', { dir: -1 }), S(3.3, 4.1, go([6.6, .8, 2.6], [10.2, .8, 2.6]), RUN), S(4.1, 6.4, () => [10.2, .8, 2.6], 'aim', { dir: -1 }), S(6.4, 7.6, go([10.2, .8, 2.6], [15.6, .8, 2.6]), RUN)],
      hold: [[1.9, t => press([.7, .4, 2.5], 'jump', 'ジャンプ', t, RED, 58)], [5.3, t => press([10.2, .8, 5], 'shoot', touch() ? '射撃' : '左クリック', t, GOLD)]],
      steps: [[0, 'ハードから出る。殴られると遠くへ飛ばされる'], [1.55, '赤に光ったら、ジャンプで蹴ってかわす'], [3.6, 'ゾンビを持ち上げたら、撃って投げを止める']],
      draw: t => {
        const x = lerp(-7.2, -1.35, ease(cl(t / 1.15))), sh = (a, b, r) => ring([a, b, 0], r, null, 0, 'rgba(0,0,0,.42)');
        const lift = ease(cl((t - 4.1) / .45)), shot = cl((t - 5.42) / .5), H = [x + .1, .4, 4.35];   // 頭上のゾンビ
        const other = [-4.7, -1.5, 0], from = lerp(-9.4, other[0], ease(cl(t / 2.4)));
        sh(x, .4, .72);
        if (t < 4.1) { sh(from, other[1], .42); }
        const pose = t < 1.15 ? step('zA', 'zB', t, 7) : t < 1.9 ? tween('zA', 'bigDraw', ease(cl((t - 1.15) / .4))) : t < 2.35 ? tween('bigDraw', 'bigSwing', cl((t - 2.02) / .16)) : t < 3.5 ? tween('bigSwing', 'bigSway', ease(cl((t - 2.35) / .35))) : t < 4.1 ? tween('bigSway', 'stand', ease(cl((t - 3.5) / .5))) : t < 5.42 ? tween('stand', 'bigLift', lift) : tween('bigLift', 'stand', ease(cl((t - 5.6) / .4)));
        big([x, .4, 0], pose);
        if (t < 4.1) zombie([from, other[1], 0], step('zA', 'zB', t < 2.4 ? t : t * .3, 9));
        else if (!shot) zombie(mix([other[0], other[1], .95], H, lift), tween('zA', 'fall', .5 + .5 * Math.sin(t * 14)), { anchor: 'mid', spin: -88 * lift, color: '#93b57c' });
        else { const d = [H[0] - 2.6 * ease(shot), .1, H[2] * (1 - shot * shot)]; sh(d[0], d[1], .5); zombie([d[0], d[1], d[2] + .3], POSE.fall, { anchor: 'mid', spin: -88, color: '#93b57c' }); }
      },
      over: t => {
        if (t > 1.15 && t < 2.02) sense([.7, .4, 2.05], t >= 1.6);
        const m = [9.5, .8, 4.05], h = [-1.25, .4, 4.35]; if (t > 5.3 && t < 5.5) { const u = cl((t - 5.3) / .12); line([mix(m, h, Math.max(0, u - .35)), mix(m, h, u)], GOLD, 3); } burst(m, (t - 5.3) / .16, GOLD); burst(h, (t - 5.42) / .4, '#ffd27a');
      } },
  };
  // 大事な順（12/21。実プレイ448本：かわしは合図の1割しか合っていない／ジャンプ弾は拾った人の4人に1人しか使わない）
  const ORDER = ['dodge', 'strike', 'hook', 'items', 'wallrun', 'blast', 'jumpgun', 'zip', 'rope', 'bar', 'hang', 'big'];

  if (window.SKY_VAULT?.on) ORDER.splice(1, 0, 'leap');
  if (window.SKY_VAULT?.gap) ORDER.splice(2, 0, 'gap');

  const views = {};
  function view(id) { return views[id] ||= fit(SC[id].pts, SC[id].pad); }
  // 空と箱は動かないので、場面ごとに 1 回だけ描いて使い回す
  function backdrop(id, dpr) {
    const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; const keep = g; g = c.getContext('2d'); g.scale(dpr, dpr); V = { ...view(id), dpr };
    sky(); SC[id].boxes.forEach(box); g = keep; return c;
  }
  function renderScene(id, t, hold, holdT, bg, dpr, marks) {
    const sc = SC[id]; V = { ...view(id), dpr }; g.clearRect(0, 0, W, H); g.drawImage(bg, 0, 0, W, H);
    sc.back?.(t); if (sc.path) route(sc, t); sc.draw?.(t); if (sc.path) runner(sc, t); sc.over?.(t); if (hold && marks) hold(holdT);
  }
  const captionAt = (sc, t) => { let k = 0; sc.steps.forEach((s, i) => { if (t >= s[0]) k = i; }); return k; };
  // 再生の時計 → 場面の時計（押す瞬間で止まる）
  const total = sc => sc.dur + (sc.hold?.length || 0) * cutHold;
  function clock(sc, now) { let t = now; for (const [at0, draw] of sc.hold || []) { if (t < at0) return { t }; if (t < at0 + cutHold) return { t: at0, hold: draw, holdT: t - at0 }; t -= cutHold; } return { t: Math.min(t, sc.dur) }; }

  // One player per canvas. show(id) restarts the loop for that tip; onStep(text, index, total) fires when the caption changes.
  function createPlayer(canvas, opts = {}) {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const marks = opts.marks !== false;
    let id = null, t0 = 0, last = -1, dead = false, bg = null, run = 0;
    function paint(now) {
      const sc = SC[id], len = total(sc) + 1; let c, k;
      if (still()) { const n = sc.steps.length; k = Math.floor(now / 2.6) % n; const a = sc.steps[k][0], b = sc.steps[k + 1]?.[0] ?? sc.dur, h = (sc.hold || []).find(([x]) => x >= a && x < b); c = h ? { t: h[0], hold: h[1], holdT: 0 } : { t: (a + b) / 2 }; }   // 動きを減らす設定：段ごとの止め絵
      else { c = clock(sc, now % len); k = captionAt(sc, c.t); }
      g = ctx; renderScene(id, c.t, c.hold, c.holdT, bg, dpr, marks);
      if (k !== last) { last = k; opts.onStep?.(sc.steps[k][1], k, sc.steps.length); }
    }
    function frame(now, me) {
      if (dead || me !== run || !canvas.isConnected) return;
      if (canvas.offsetParent !== null) { paint((now - t0) / 1000); requestAnimationFrame(n => frame(n, me)); }
      else setTimeout(() => requestAnimationFrame(n => frame(n, me)), 250);
    }
    return {
      show(next) { if (!SC[next]) return; id = next; bg = backdrop(id, dpr); t0 = performance.now(); last = -1; const me = ++run; requestAnimationFrame(n => frame(Math.max(n, t0), me)); },
      // 検査・見た目の確認用：場面の時刻 t の 1 枚
      still(next, now) { run++; id = next; bg = backdrop(id, dpr); const sc = SC[id], c = clock(sc, now); g = ctx; renderScene(id, c.t, c.hold, c.holdT, bg, dpr, marks); return c.t; },
      destroy() { dead = true; }
    };
  }
  window.skyTips = { ORDER, names: Object.fromEntries(Object.entries(SC).map(([k, v]) => [k, v.name])), createPlayer,
    seconds: Object.fromEntries(Object.entries(SC).map(([k, v]) => [k, total(v)])),
    steps: Object.fromEntries(Object.entries(SC).map(([k, v]) => [k, v.steps.map(s => s[1])])) };
})();
