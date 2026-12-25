// 素手の一撃の見た目（2026-12-25、docs/STRIKE_2026-12-25.md 3 章）。当たり・点・動きには触らない（決まりは strike.js）。
//   手の光   … 残り 1＝右手・2＝両手・3＝両手が強く光る。走ると手の跡が細く残る（数字を出さずに、後ろから見て残りがわかる）。
//   蹴りの筋 … 蹴り足の通った跡を三日月で残し、前 3 m まで弧が広がる（届く範囲がそのまま見える）。
//   当たり   … 閃光・輪・飛び散る筋。飛ばされた追手は、少しの間、筋を引く。
//   ボタン   … スマホの射撃ボタン（素手・弾切れの間）を蹴りの絵にし、残りを 3 つの点で。残りがあれば水色に光り、前に届く相手がいる間はさらに明るい。
//              PC はボタンが無いので、残弾の箱の場所（素手の間は空いている）に同じ絵を出す。
// 色は水色〜白（技の色。黄・橙＝目印、赤・オレンジ＝かわしの合図、緑＝大物、桃＝分身）。1 つの動くメッシュだけ＝描画 1 回。材質は足元の輪（gap-show.js）と同じ設定なので、シェーダーを新しく組まない。
(() => {
  const S = window.skyStrike; if (!S) return;
  const CORE = [.92, 1, 1], GLOW = [.30, .90, 1], EDGE = [.16, .62, 1], calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, out = t => 1 - (1 - t) ** 3;
  const MAX = 5200; let I = null, V = null, mesh = null, pos, col, count = 0, time = 0, pop = 0, shown = 0, lastT = 0;
  const R = { x: 1, y: 0, z: 0 }, U = { x: 0, y: 1, z: 0 };
  const trails = { rh: [], lh: [], foot: [] }, waves = [], hits = [], streaks = [];
  const rnd = (() => { let v = 7919; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); })();   // 見た目だけの乱数（ゲームの乱数を引かない）

  function build() {
    const { Mesh, Basic, BufferGeometry, Float32Attribute, Vector3 } = I.Geom, g = new BufferGeometry(); V = Vector3;
    pos = new Float32Attribute(new Float32Array(MAX * 3), 3); col = new Float32Attribute(new Float32Array(MAX * 4), 4); g.setAttribute('position', pos); g.setAttribute('color', col); g.setDrawRange(0, 0);
    const m = new Basic({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: 2, fog: false, toneMapped: false }); m.forceSinglePass = true; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    mesh = new Mesh(g, m); mesh.name = 'Strike light'; mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; I.ue.add(mesh);
  }
  const v = (x, y, z, c, a) => { if (count >= MAX) return; const i = count++; pos.array[i * 3] = x; pos.array[i * 3 + 1] = y; pos.array[i * 3 + 2] = z; const j = i * 4; col.array[j] = c[0]; col.array[j + 1] = c[1]; col.array[j + 2] = c[2]; col.array[j + 3] = a; };
  // カメラを向いた丸い光（中心 a → 縁 0）
  function disc(p, r, c, a, n = 14) {
    if (!(a > .01) || !(r > .001)) return;
    for (let i = 0; i < n; i++) { const s = i / n * Math.PI * 2, t = (i + 1) / n * Math.PI * 2, cs = Math.cos(s) * r, sn = Math.sin(s) * r, ct = Math.cos(t) * r, st = Math.sin(t) * r;
      v(p.x, p.y, p.z, c, a); v(p.x + R.x * cs + U.x * sn, p.y + R.y * cs + U.y * sn, p.z + R.z * cs + U.z * sn, c, 0); v(p.x + R.x * ct + U.x * st, p.y + R.y * ct + U.y * st, p.z + R.z * ct + U.z * st, c, 0); }
  }
  // カメラを向いた輪（中ほどが濃く、内と外へ消える）
  function hoop(p, r, w, c, a, n = 22) {
    if (!(a > .01)) return; const r0 = Math.max(0, r - w), r1 = r + w * .5;
    for (let i = 0; i < n; i++) { const s = i / n * Math.PI * 2, t = (i + 1) / n * Math.PI * 2; const at = (ang, q) => { const x = Math.cos(ang) * q, y = Math.sin(ang) * q; return [p.x + R.x * x + U.x * y, p.y + R.y * x + U.y * y, p.z + R.z * x + U.z * y]; };
      const A = at(s, r0), B = at(t, r0), C = at(s, r), D = at(t, r), E = at(s, r1), F = at(t, r1);
      v(...A, c, 0); v(...C, c, a); v(...D, c, a); v(...A, c, 0); v(...D, c, a); v(...B, c, 0); v(...C, c, a); v(...E, c, 0); v(...F, c, 0); v(...C, c, a); v(...F, c, 0); v(...D, c, a); }
  }
  // a → b の細い筋（カメラへ向けた幅 w。a の側が濃い）
  function streak(ax, ay, az, bx, by, bz, w, c, a0, a1 = 0) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, F = { x: R.y * U.z - R.z * U.y, y: R.z * U.x - R.x * U.z, z: R.x * U.y - R.y * U.x }; let sx = dy * F.z - dz * F.y, sy = dz * F.x - dx * F.z, sz = dx * F.y - dy * F.x; const l = Math.hypot(sx, sy, sz); if (l < 1e-5) return; sx *= w / l; sy *= w / l; sz *= w / l;
    v(ax + sx, ay + sy, az + sz, c, 0); v(ax, ay, az, c, a0); v(bx, by, bz, c, a1); v(ax - sx, ay - sy, az - sz, c, 0); v(ax, ay, az, c, a0); v(bx, by, bz, c, a1);
  }
  // 点の並びをつないだ帯（古いほど細く薄い）
  function ribbon(T, w, c, a, life) {
    const Fx = R.y * U.z - R.z * U.y, Fy = R.z * U.x - R.x * U.z, Fz = R.x * U.y - R.y * U.x; let last = null;
    for (let i = 0; i < T.length; i++) {
      const p = T[Math.max(0, i - 1)], q = T[i], r = T[Math.min(T.length - 1, i + 1)], k = clamp(1 - (time - q.t) / life), dx = r.x - p.x, dy = r.y - p.y, dz = r.z - p.z;
      let sx = dy * Fz - dz * Fy, sy = dz * Fx - dx * Fz, sz = dx * Fy - dy * Fx; const l = Math.hypot(sx, sy, sz) || 1, h = w * (.3 + .7 * k) / l, now = { x: q.x, y: q.y, z: q.z, sx: sx * h, sy: sy * h, sz: sz * h, a: a * k };
      if (last && (last.a > .01 || now.a > .01)) for (const e of [1, -1]) { const A = [last.x + last.sx * e, last.y + last.sy * e, last.z + last.sz * e], B = [now.x + now.sx * e, now.y + now.sy * e, now.z + now.sz * e];
        v(last.x, last.y, last.z, c, last.a); v(now.x, now.y, now.z, c, now.a); v(...B, c, 0); v(last.x, last.y, last.z, c, last.a); v(...B, c, 0); v(...A, c, 0); }
      last = now;
    }
  }
  const push = (T, p, life) => { T.push({ x: p.x, y: p.y, z: p.z, t: time }); while (T.length && time - T[0].t > life) T.shift(); while (T.length > 26) T.shift(); };

  // 三日月：蹴り足の跡。外の縁＝足先の少し外、内の縁＝体の軸の方へ
  function crescent(T, a, life) {
    for (let i = 1; i < T.length; i++) {
      const p = T[i - 1], q = T[i]; if (q.cut) continue; const k = clamp(1 - (time - p.t) / life), m = clamp(1 - (time - q.t) / life); if (k <= 0 && m <= 0) continue;
      const edge = (s, f) => [s.cx + (s.x - s.cx) * f, s.cy + (s.y - s.cy) * f, s.cz + (s.z - s.cz) * f], Ao = edge(p, 1.30), Bo = edge(q, 1.30), Am = edge(p, 1.06), Bm = edge(q, 1.06), Ai = edge(p, mix(.98, .52, k)), Bi = edge(q, mix(.98, .52, m));
      v(...Am, CORE, a * k); v(...Bm, CORE, a * m); v(...Bo, GLOW, 0); v(...Am, CORE, a * k); v(...Bo, GLOW, 0); v(...Ao, GLOW, 0);
      v(...Am, GLOW, a * k * .9); v(...Bm, GLOW, a * m * .9); v(...Bi, EDGE, 0); v(...Am, GLOW, a * k * .9); v(...Bi, EDGE, 0); v(...Ai, EDGE, 0);
    }
  }
  // 足は 1 コマで 40〜60° 回るので、体の軸のまわりの角度で間を埋める（直線で結ぶと多角形に見える）
  function arcPoint(f, b) {
    const T = trails.foot, last = T.at(-1), at = { ang: Math.atan2(f.x - b.x, f.z - b.z), r: Math.hypot(f.x - b.x, f.z - b.z), y: f.y - b.y };
    const add = (ang, r, y, x, by, z, t, cut) => T.push({ x: x + Math.sin(ang) * r, y: by + y, z: z + Math.cos(ang) * r, cx: x, cy: mix(by + .95, by + y, .75), cz: z, t, cut, ang, r, h: y });
    if (!last || time - last.t > .06) { add(at.ang, at.r, at.y, b.x, b.y, b.z, time, true); return; }
    const turn = Math.atan2(Math.sin(at.ang - last.ang), Math.cos(at.ang - last.ang)), n = Math.max(1, Math.min(8, Math.ceil(Math.abs(turn) / .16)));
    for (let i = 1; i <= n; i++) { const k = i / n; add(last.ang + turn * k, mix(last.r, at.r, k), mix(last.h, at.y, k), mix(last.cx, b.x, k), b.y, mix(last.cz, b.z, k), mix(last.t, time, k), false); }
  }
  // 前へ広がる弧（届く範囲 3 m まで）
  function wave(w) {
    const p = clamp(w.age / w.life), r = mix(1.0, S.STRIKE.reach, out(p)), a = (1 - p) ** 1.4 * (w.hit ? .85 : .38), half = 1.05, n = 18, th = mix(.55, .16, p), h = mix(.34, .20, p);
    for (let i = 0; i < n; i++) {
      const s = (i / n * 2 - 1) * half, t = ((i + 1) / n * 2 - 1) * half, fa = a * Math.cos(s / half * Math.PI / 2) ** .8, fb = a * Math.max(0, Math.cos(t / half * Math.PI / 2)) ** .8;
      const at = (ang, q, y) => [w.x + Math.sin(w.yaw + ang) * q, w.y + y + ang * w.tilt, w.z + Math.cos(w.yaw + ang) * q];
      const A = at(s, r, 0), B = at(t, r, 0), Ai = at(s, r - th, 0), Bi = at(t, r - th, 0), Au = at(s, r, h), Bu = at(t, r, h), Ad = at(s, r, -h), Bd = at(t, r, -h);
      v(...A, CORE, fa); v(...B, CORE, fb); v(...Bi, GLOW, 0); v(...A, CORE, fa); v(...Bi, GLOW, 0); v(...Ai, GLOW, 0);
      v(...A, GLOW, fa * .8); v(...B, GLOW, fb * .8); v(...Bu, EDGE, 0); v(...A, GLOW, fa * .8); v(...Bu, EDGE, 0); v(...Au, EDGE, 0);
      v(...A, GLOW, fa * .8); v(...B, GLOW, fb * .8); v(...Bd, EDGE, 0); v(...A, GLOW, fa * .8); v(...Bd, EDGE, 0); v(...Ad, EDGE, 0);
    }
  }
  function burst(h) {
    const t = h.age, p = h;
    disc(p, mix(.30, .62, clamp(t / .05)), CORE, clamp(1 - (t - .02) / .08), 18); disc(p, mix(.5, 1.05, clamp(t / .08)), GLOW, .55 * clamp(1 - t / .15), 20);
    if (t < .20) hoop(p, mix(.25, 1.05, out(t / .20)), mix(.20, .06, t / .20), GLOW, .8 * (1 - t / .20) ** 1.3);
    for (const s of h.sparks) { if (t > s.life) continue; const q = out(t / s.life), a = 1 - t / s.life, d0 = .25 + s.v * q, d1 = d0 + s.len * (1 - q * .6), g = -2.2 * t * t; streak(p.x + s.x * d1, p.y + s.y * d1 + g, p.z + s.z * d1, p.x + s.x * d0, p.y + s.y * d0 + g, p.z + s.z * d0, s.w, CORE, a, 0); }
  }

  const api = {
    impact(list) {   // 当たった瞬間（strike.js の land）
      for (const w of waves) w.hit = true;
      for (const t of list) { const z = t.z, d = t.way?.dir || t.u, big = z.boss || z.stalker, y = z.pos.y + (z.dog ? .55 : big ? 1.5 : 1.25), sparks = [];
        for (let i = 0; i < (calm ? 7 : 15); i++) { const a = (rnd() * 2 - 1) * 1.05, b = (rnd() * 1.5 - .45), cs = Math.cos(a), sn = Math.sin(a), l = Math.hypot(1, b) || 1; sparks.push({ x: (d.x * cs + d.z * sn) / l, y: b / l, z: (d.z * cs - d.x * sn) / l, v: 1.3 + rnd() * 2.6, len: .35 + rnd() * .7, w: .02 + rnd() * .028, life: .18 + rnd() * .16 }); }
        hits.push({ x: z.pos.x - t.u.x * Math.min(.35, t.d * .3), y, z: z.pos.z - t.u.z * Math.min(.35, t.d * .3), age: 0, sparks }); }
    },
    launched(z, u) { streaks.push({ z, u, t0: time, pts: [[], [], []] }); },
    gained() { pop = 1; },
    reset() { for (const k in trails) trails[k].length = 0; waves.length = hits.length = streaks.length = 0; shown = 0; pop = 0; },
    // human-view.js が、体の姿勢とカメラを決めた後に毎コマ呼ぶ。limbs()：手先・足先（世界）
    frame(dt, visible, limbs) {
      I ||= window.__skyInternals; if (!I) return; if (!mesh) build();
      const on = S.playing, T = I.z.t; if (T < lastT - .5) api.reset(); lastT = T; time += Math.max(0, Math.min(.1, dt)); button(on);
      count = 0; if (!on) { mesh.visible = false; return; }
      const e = I.Se.matrixWorld.elements; R.x = e[0]; R.y = e[1]; R.z = e[2]; U.x = e[4]; U.y = e[5]; U.z = e[6];
      const m = S.move, want = S.bare ? S.charges : 0; pop = Math.max(0, pop - dt / .45); shown += (want - shown) * (1 - Math.exp(-14 * dt));
      const need = visible && (shown > .02 || m || trails.foot.length), P = need ? limbs?.() : null;
      if (P) {
        const swing = m?.phase === 'swing', p = m ? S.rules.progress(m.phase, m.t, undefined, m.contact) : 0, away = m ? clamp(p / .3) : 0;   // 蹴る間は、手の光が足へ移る
        const beat = .88 + .12 * Math.sin(time * 9);
        for (const [k, i] of [['rh', 0], ['lh', 1]]) {
          const a = clamp(shown - i) * (1 - .85 * away), more = clamp(shown - 2); if (a < .02) { trails[k].length = 0; continue; }
          const life = .26 + .10 * more; push(trails[k], P[k], life); ribbon(trails[k], .075 + .035 * more, GLOW, (.8 + .15 * more) * a, life); ribbon(trails[k], .025 + .012 * more, CORE, .9 * a, life * .6);
          const grow = 1 + .25 * more + .9 * pop; disc(P[k], (.36 + .04 * beat) * grow, GLOW, (.72 + .2 * more) * a * beat); disc(P[k], .13 * grow, CORE, a);
        }
        if (m) {   // 蹴り足（左右反転した体でも、モデルの右足が蹴る）
          const f = P.rf, b = I.c.pos, a = m.phase === 'wind' ? clamp(m.t / S.STRIKE.wind) : 1 - clamp((p - .62) / .3);
          disc(f, .42 * (.6 + .4 * a), GLOW, .75 * a); disc(f, .17, CORE, a);
          if (swing && p > .22 && p < .84) arcPoint(f, b);
          if (swing && !m.waved) { m.waved = true; const w = m.aim || m.dir; waves.push({ x: b.x, y: b.y + 1.15, z: b.z, yaw: Math.atan2(w.x, w.z), age: -m.contact, life: .24, tilt: .16 * m.side, hit: false }); }
        }
      } else { trails.rh.length = trails.lh.length = 0; }
      while (trails.foot.length && time - trails.foot[0].t > .24) trails.foot.shift(); if (trails.foot.length > 1) crescent(trails.foot, .95, .24);
      for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i]; w.age += dt; if (w.age >= w.life) waves.splice(i, 1); else if (w.age >= 0) wave(w); }
      for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; h.age += dt; if (h.age > .42) hits.splice(i, 1); else burst(h); }
      for (let i = streaks.length - 1; i >= 0; i--) { const s = streaks[i], age = time - s.t0, z = s.z; if (age > .62 || z.remove) { streaks.splice(i, 1); continue; }
        if (age < .40) [.5, 1.0, 1.5].forEach((h, j) => push(s.pts[j], { x: z.pos.x - s.u.x * .15 + (j - 1) * s.u.z * .16, y: z.pos.y + (z.dog ? h * .45 : h), z: z.pos.z - s.u.z * .15 - (j - 1) * s.u.x * .16 }, .24)); else for (const t of s.pts) while (t.length && time - t[0].t > .24) t.shift();
        for (const t of s.pts) ribbon(t, .055, GLOW, .8, .24); }
      mesh.visible = count > 0; pos.needsUpdate = col.needsUpdate = true; mesh.geometry.setDrawRange(0, count);
    },
    get count() { return count; }, get mesh() { return mesh; },
  };
  S.view = api;

  // 得点のルールの文（試作の間だけ。1.3 倍の条件は challenge-score.js）
  for (const p of document.querySelectorAll('.unity-score-rule')) if (p.textContent.includes('1体も倒さずに完走')) p.innerHTML = p.innerHTML.replace('銃を撃たず、1体も倒さずに完走すると', '銃を撃たずに完走すると（素手で倒すのはよい）');

  // ---- ボタン ----
  const ICON = "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none' stroke='white' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='9.4' cy='7.2' r='2.9' fill='white' stroke='none'/%3E%3Cpath stroke-width='3.4' d='M10.6 12.2 13.2 18.4'/%3E%3Cpath stroke-width='3' d='M13.2 18.4 25.6 11.2'/%3E%3Cpath stroke-width='3' d='M13.2 18.4 12.4 23.4 9.6 28'/%3E%3Cpath stroke-width='2.4' d='M10.8 12.8 5 15.6M11.4 13 16.4 11.4'/%3E%3Cpath stroke-width='1.9' d='M28.2 6.6 29.6 4.4M29.6 10.6 31 10.2M27.6 15 29 16.6'/%3E%3C/svg%3E";
  const MOUSE = "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 18'%3E%3Crect x='1' y='1' width='12' height='16' rx='6' fill='none' stroke='%23172630' stroke-width='1.6'/%3E%3Cpath d='M7 1.4V8H1.6V7A5.6 5.6 0 0 1 7 1.4Z' fill='%23172630'/%3E%3C/svg%3E";
  const DOT = (x, i) => `radial-gradient(circle at ${x} 50%,var(--sk${i},#ffffff30) 0 3.1px,#0d2a30 3.3px 4.2px,transparent 4.5px)`;
  const style = Object.assign(document.createElement('style'), { id: 'strikeStyle', textContent: `
.strike-face{--sk1:#ffffff2e;--sk2:#ffffff2e;--sk3:#ffffff2e;background-image:url("data:image/svg+xml,${ICON}")!important;background-repeat:no-repeat!important;background-position:50% 36%!important;background-size:56%!important;font-size:0!important;color:transparent!important}
.strike-face::after{content:"";position:absolute;left:50%;bottom:15%;width:34px;height:10px;transform:translateX(-50%);background:${DOT('17%', 1)},${DOT('50%', 2)},${DOT('83%', 3)};pointer-events:none}
.strike-face[data-n="1"]{--sk1:#9ffbff}.strike-face[data-n="2"]{--sk1:#9ffbff;--sk2:#9ffbff}.strike-face[data-n="3"]{--sk1:#9ffbff;--sk2:#9ffbff;--sk3:#9ffbff}
.strike-face[data-max="2"]::after{background:${DOT('31%', 1)},${DOT('69%', 2)}}
#tFire.strike-face::before,#strikeBox .strike-ring{content:"";position:absolute;inset:-6px;border-radius:50%;background:conic-gradient(#9ffbff calc(var(--sp,0)*1turn),#ffffff24 0);-webkit-mask:radial-gradient(farthest-side,#0000 calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,#0000 calc(100% - 4px),#000 calc(100% - 3px));pointer-events:none;opacity:var(--so,0)}
.strike-face.strike-on{border-color:#8bf1f0!important;background-color:#19666be6!important;box-shadow:0 0 0 3px #7ee8ef44}
.strike-face.strike-near{border-color:#e6ffff!important;background-color:#1f9aa3f2!important;box-shadow:0 0 0 4px #9ffbff88,0 0 16px #7ee8efaa}
.strike-face.strike-gain{animation:strike-gain .45s ease-out}
@keyframes strike-gain{0%{scale:1}25%{scale:1.22}100%{scale:1}}
#strikeBox{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(22px,env(safe-area-inset-bottom));width:62px;height:62px;border-radius:50%;border:1px solid #ffffff50;background-color:#1b3138cc;pointer-events:none;z-index:6}
#strikeBox::before{content:"";position:absolute;left:-13px;bottom:-5px;width:22px;height:24px;border-radius:6px;background:#f4f7f8 url("data:image/svg+xml,${MOUSE}") center/14px 18px no-repeat;box-shadow:0 1px 3px #0008}
#strikeBox.strike-beside{right:calc(max(18px,env(safe-area-inset-right)) + 116px)}
#strikeBox[hidden]{display:none}
#tFire.manual-fire-button.manual-fire-dry.strike-face{opacity:1}` });
  document.head.append(style);
  let box = null, key = ''; const fire = () => document.getElementById('tFire');
  function button(on) {
    const face = on && S.bare, touch = document.documentElement.classList.contains('touch'), n = S.charges, max = S.rule.max, fill = n < max ? Math.min(1, S.tricks / S.rule.need) : 0, more = n < max, near = face && S.inRange && n > 0, dry = face && !!I.U.gunOn, k = `${face}|${touch}|${n}|${max}|${fill}|${more}|${near}|${dry}`;
    if (!touch && face && !box) { box = Object.assign(document.createElement('div'), { id: 'strikeBox', className: 'strike-face', hidden: true }); box.setAttribute('aria-hidden', 'true'); box.append(Object.assign(document.createElement('i'), { className: 'strike-ring' })); (document.getElementById('hud') || document.body).append(box); }
    if (pop > .98) for (const b of [fire(), box]) if (b?.classList.contains('strike-face')) { b.classList.remove('strike-gain'); void b.offsetWidth; b.classList.add('strike-gain'); }
    if (k === key) return; key = k; if (box) { box.hidden = !(face && !touch); box.classList.toggle('strike-beside', dry); }   // 弾切れの間は、残弾の箱と「EMPTY」の左へ
   
    for (const b of [touch ? fire() : null, touch ? null : box]) { if (!b) continue; b.classList.toggle('strike-face', face); b.classList.toggle('strike-on', face && n > 0); b.classList.toggle('strike-near', near); b.dataset.n = n; b.dataset.max = max; b.style.setProperty('--sp', fill.toFixed(3)); b.style.setProperty('--so', face && more ? '1' : '0'); }
  }
})();
