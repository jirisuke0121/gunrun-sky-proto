// 乗り越えの技（試作 2026-12-24、docs/FLOW_VAULT_2026-12-24.md）。本人「タイミング良い位置でジャンプ押すと、潜水するような姿勢で前宙して
//   勢い保ったまま乗り越えられる」「台がただ突起物だった場合は、そのまま跳び箱のように駆け抜ける」。スイッチは vault-switch.js（今は `?vault=1` のときだけ。RULE）。旧市街・寺・入門・練習場。
// 走りながら、段の手前（着くまで lead 秒以内）でジャンプを押すと、ふつうのジャンプの代わりに出る：
//   over … 突起物（高さ 1.35 m・奥行き 1.7 m まで、向こうに床）：両手をついて脚を開いて越える。
//   dive … 台（0.6〜2.2 m）：頭から飛び込み、台の上で前転して走り抜ける。
//   flip … 高い台（2.2〜3.2 m）：壁を 1 歩蹴って縁に手をつき、前宙で上がる。
// 決まり：
//   ・出るときの速さは、入った速さ＋1.5 m/s（7.5 m/s まで。続けても重ならない）で、約 0.6 秒で走りの速さへ戻る。押さない・早すぎる押しは、今までどおり（自動の乗り越え・よじ登り・ジャンプ）。
//   ・新しく行ける所を作らない：上がる高さは今の上限（最後に立った床から 3.25 m）の内。着く所の先に床が無ければ出さない。
//   ・かわしの合図が出ている・追手が目の前なら出さない（同じボタンなので、かわしが先）。鉄棒・綱・ジップ・はしご・取っ手の前でも出さない。
//   ・噛まれないのは宙にいる間だけ（今の乗り越え・よじ登りと同じ）。台の上の前転はふつうの走り＝操作できる・噛まれる。
// 人の動きを持つのは宙の間だけ（エンジンの step の先頭から。fall-save.js と同じ口）。体の形は human-dodge.js、描くのは human-view.js。
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export const LEAP = Object.freeze({
  minSpeed: 4.5, lead: .30, body: .32, reach: 2.7,          // 走っている速さ（m/s）・縁に触れるまでの秒数・人の半径・縁を探す距離（m）
  minRise: .6, overRise: 1.35, overDepth: 1.7, diveRise: 2.2, maxRise: 3.2, drop: 1.6,
  runout: 1.3, flipRunout: .9,                              // 着いた先に要る床（m）
  // 12/24 その 2（本人「もう少し速めてほしい」）：宙の速さと出る速さを、入った速さ＋boost にする（cap まで。重ならない＝続けても cap を超えない。もともと速ければそのまま）。
  //   出た後はエンジンの momentumDecay（2.5 m/s²）で、約 0.6 秒かけて走りの速さへ戻る。
  boost: 1.5, cap: 7.5,
  // 12/24 その 3（本人「短すぎない？滑らかじゃない。余韻に浸りたい」）：当たりの体の速さ・着く時刻は同じまま、見た目の体だけ長く見せる。
  //   当たりの体が着いた後も、見た目は lift m 浮いたまま float 秒かけて降り、そこから settle 秒で沈んで（dive は前転して）走りへ渡す。しゃがんだ形で長く止めない＝足が床を滑って見える。前傾とカメラは human-view.js と camera がゆっくり戻す。
  //  pF・pL：当たりの着地・見た目の着地での技の進み。
  over: Object.freeze({ min: .32, max: .66, pF: .56, pL: .76, lift: .42, float: .22, settle: .15 }),
  dive: Object.freeze({ min: .26, rise: .03, pF: .30, pL: .46, lift: .50, float: .24, settle: .56 }),
  flip: Object.freeze({ min: .20, rise: .065, pF: .54, pL: .80, lift: .55, float: .32, settle: .16 }),   // ふつうに跳んで登るより遅くしない（tools/vault/race.cjs）
  front: 1.9, landClear: .9,                                // 追手：前のこの距離・着く所のこの距離にいたら出さない
});
// 折れ線（なめらか）。keys：[[進み, 値], …]
export function along(keys, p) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (p <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i]; return mix(va, vb, smooth(a, b, p)); }
  return keys[keys.length - 1][1];
}
// 折れ線を、つなぎ目で止まらない曲線で結ぶ（単調な 3 次）。along は点ごとに速さが 0 になるので、回りに使うとカクカクする。
export function flow(keys, p) {
  const n = keys.length; if (p <= keys[0][0]) return keys[0][1]; if (p >= keys[n - 1][0]) return keys[n - 1][1];
  const slope = i => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  const at = i => { if (i === 0) return slope(0); if (i === n - 1) return 0; const a = slope(i - 1), b = slope(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  let i = 0; while (p > keys[i + 1][0]) i++;
  const h = keys[i + 1][0] - keys[i][0], t = (p - keys[i][0]) / h, u = 1 - t;
  return keys[i][1] * (1 + 2 * t) * u * u + at(i) * h * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - at(i + 1) * h * t * t * u;
}
// 見た目の時間割。着いた先の床が短いときは、浮きと余韻を縮める（縁の外で回っている絵にしない）。
export function showing(plan, L = LEAP) {
  const P = L[plan.kind], ahead = plan.kind === 'over' ? 9 : plan.depth - (plan.land - plan.edge), room = clamp((ahead - .9) / 2.6);
  const float = P.float * mix(.35, 1, room), settle = P.settle * mix(.6, 1, room), lift = P.lift * mix(.3, 1, room);
  return { float, settle, lift, total: float + settle, time: [[-plan.T, 0], [0, P.pF], [float, P.pL], [float + settle, 1]] };
}
// 体の前への回り（rad、腰が軸）。p：技ぜんたいの進み。
export const PITCH = Object.freeze({
  over: [[0, 0], [.2, .46], [.42, .4], [.66, .14], [.8, .22], [1, .26]],
  dive: [[0, .1], [.16, 1.25], [.30, 1.6], [.46, 2.2], [.86, Math.PI * 2 + .1], [1, Math.PI * 2 + .24]],
  flip: [[0, -.1], [.12, -.08], [.24, .5], [.54, 3.3], [.80, Math.PI * 2 + .1], [1, Math.PI * 2 + .26]],
});
// 段を読む。world：{ top(x,z,lo,hi) その点のいちばん高い面（無ければ null）, step(x,z,lo,hi) 立てる面のうちいちばん低い物, free(x,y,z,r,h) }、
//   from：{x,y,z}、d：進む向き、v：速さ。
export function readStep(world, from, d, v, L = LEAP) {
  const at = (s, side = 0) => [from.x + d.x * s - d.z * side, from.z + d.z * s + d.x * side], y0 = from.y;
  const edgeOf = side => { for (let s = .08; s <= Math.min(L.reach, L.body + L.lead * v) + .6; s += .04) { const [x, z] = at(s, side); if (!world.free(x, y0 + .46, z, .06, 1.2)) return s; } return null; };
  const edge = edgeOf(0); if (edge === null || edge > L.body + L.lead * v || edge > L.reach) return { why: 'far' };
  const topOf = (s, side) => { const [x, z] = at(s + .06, side); return (world.step || world.top)(x, z, y0 + .46, y0 + L.maxRise + .05); };   // 上に屋根がある台は、屋根ではなく台の面
  const top = topOf(edge, 0); if (top === null) return { why: 'high' };
  const rise = top - y0; if (rise < L.minRise) return { why: 'low' }; if (rise > L.maxRise) return { why: 'high' };
  const [bx, bz] = at(edge - .1), before = world.top(bx, bz, y0 - .6, top + .05); if (before !== null && before > top - .5) return { why: 'stairs' };
  for (const side of [-.26, .26]) { const e = edgeOf(side); if (e === null || Math.abs(e - edge) > .5) return { why: 'narrow' }; const t = topOf(e, side); if (t === null || Math.abs(t - top) > .12) return { why: 'uneven' }; }
  let depth = 0, end = 'open';
  for (let s = edge + .06; s <= edge + 4.2; s += .08) { const [x, z] = at(s), t = world.top(x, z, top - .4, top + .44); if (t === null) { end = 'drop'; break; } if (!world.free(x, t + .46, z, .08, 1.1)) { end = 'wall'; break; } depth = s - edge; }
  return { edge, top, rise, depth, end };
}
// 出す技と着く所を決める。出さないときは { why }。
export function planLeap(world, from, d, v, L = LEAP) {
  if (!(v >= L.minSpeed)) return { why: 'slow' };
  const s = readStep(world, from, d, v, L); if (s.why) return s;
  const y0 = from.y, at = k => [from.x + d.x * k, from.z + d.z * k], out = Math.max(v, Math.min(v + L.boost, L.cap));   // out：宙の速さ・出る速さ
  const clear = (a, b, y, h) => { for (let k = a; k <= b + .001; k += .14) { const [x, z] = at(k); if (!world.free(x, y, z, .28, h)) return false; } return true; };
  const stand = (k, y) => { const [x, z] = at(k); return world.free(x, y + .02, z, L.body, 1.75); };
  const rising = () => { const [x, z] = at(Math.max(0, s.edge - .3)); return world.free(x, y0 + .5, z, .12, s.rise + .9); };
  const done = (kind, land, y1, T) => { const [x, z] = at(land); return { kind, ...s, land, x, y: y1, z, y0, T, v, out, d, from: { ...from } }; };
  if (!rising()) return { why: 'ceiling' };
  if (s.rise <= L.overRise && s.depth <= L.overDepth && s.end === 'drop') {
    const far = s.edge + s.depth; let best = null;
    for (let k = far + .5; k <= far + 1.7; k += .15) {
      const [x, z] = at(k), y1 = world.top(x, z, y0 - L.drop, y0 + .42); if (y1 === null || !stand(k, y1)) { if (best) break; continue; }
      const [rx, rz] = at(k + .8), ry = world.top(rx, rz, y1 - .5, y1 + .45); if (ry === null || !stand(k + .5, y1)) { if (best) break; continue; }
      best = { k, y1 }; if (k >= out * L.over.min) break;
    }
    if (best && clear(s.edge, best.k, s.top + .05, 1.1)) return done('over', best.k, best.y1, clamp(best.k / out, L.over.min, L.over.max));
  }
  for (const kind of s.rise <= L.diveRise ? ['dive', 'flip'] : ['flip']) {
    if (kind === 'flip' && s.rise < 1.5) break;
    const room = s.depth - (kind === 'dive' ? L.runout : L.flipRunout); if (room < .45) continue;
    const P = L[kind], T0 = P.min + P.rise * s.rise, k = s.edge + clamp(out * T0 - s.edge, .5, Math.min(room, kind === 'dive' ? 1.2 : .9));
    const [x, z] = at(k), y1 = world.top(x, z, s.top - .4, s.top + .44); if (y1 === null || !stand(k, y1)) continue;
    if (!clear(s.edge, k, s.top + .06, kind === 'dive' ? 1.15 : 1.7) || !clear(k, k + .6, y1 + .46, 1.25)) continue;
    return done(kind, k, y1, Math.max(T0, k / out));
  }
  return { why: s.end === 'wall' ? 'wall' : 'short' };
}
// 宙の間の足元の線（見た目の体の、いちばん低い所の高さ）。k：宙の進み 0..1。段の角・台の上に体が入らないように、縁を越える前に上がりきる。
export function lowLine(plan, k) {
  const e = clamp((plan.edge - .12) / plan.land, .08, .8), { y0, top, y: y1 } = plan;
  const end = y1 + (plan.show?.lift || 0);   // 当たりの体が着く時、見た目はまだこの高さに浮いている
  if (plan.kind === 'over') { const f = clamp((plan.edge + plan.depth + .1) / plan.land, e + .1, .95); return flow([[0, y0], [e, top + .04], [(e + f) / 2, top + .16], [f, Math.max(top + .02, end)], [1, end]], k); }
  if (plan.kind === 'dive') return flow([[0, y0], [e, top + .12], [Math.min(.9, e + .28), Math.max(top + .3, end - .06)], [1, end]], k);
  return flow([[0, y0], [.2, y0 + .62], [.36, y0 + .62 + (plan.rise - .62) * .42], [.6, top + .14], [.8, top + .4], [1, end]], k);
}
// 当たりの体（カメラはこれに付いていく）の、進んだ割合と高さ。
export function bodyLine(plan, k) {
  if (plan.kind === 'flip') {   // 壁まで走る → 壁を蹴って上がる（ほぼ真上）→ 縁を越えて前へ
    const wall = clamp((plan.edge - LEAP.body - .02) / plan.land, .02, .9);
    return { s: along([[0, 0], [.28, wall], [.52, wall + (1 - wall) * .12], [1, 1]], k) * plan.land, y: along([[0, plan.y0], [.16, plan.y0 + .3], [.62, plan.y], [1, plan.y]], k) };
  }
  const y = plan.kind === 'over' ? along([[0, plan.y0], [.45, mix(plan.y0, plan.top, .7)], [1, plan.y]], k) : along([[0, plan.y0], [.85, plan.y], [1, plan.y]], k);
  return { s: k * plan.land, y };
}
if (typeof window !== 'undefined') (() => {
  if (!window.SKY_VAULT?.on || window.skyFlowVault) return;
  let enabled = true, lastWhy = null, I = window.__skyInternals || null, fly = null, tail = null, lastT = 0, last = null;
  const counts = { over: 0, dive: 0, flip: 0, pressed: 0, why: {} };
  const world = {
    top(x, z, lo, hi) { let y = null; for (const b of I.near(x, z, x, z)) if (b.solid && !b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > lo && b.maxY <= hi && (y === null || b.maxY > y)) y = b.maxY; return y; },
    step(x, z, lo, hi) { let y = null; for (const b of I.near(x, z, x, z)) if (b.solid && !b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > lo && b.maxY <= hi && (y === null || b.maxY < y) && I.oe(x, b.maxY + .02, z, .06, .95)) y = b.maxY; return y; },
    free: (x, y, z, r, h) => I.oe(x, y, z, r, h),
  };
  // 近くの仕掛け（同じボタンで先につかむ物）が、道の上にあるか
  function gimmick(p) {
    const { c } = I, d = p.d;
    if (p.kind !== 'over' && window.skyNoGrab?.(p.x, p.y, p.z, p.y0, p.y0)) return 'nograb';   // 寺：人だけつかめない縁（temple-world.js の NO_GRAB・MAX_UP）
    const hit = (x, y, z, r) => { const s = (x - c.pos.x) * d.x + (z - c.pos.z) * d.z, side = Math.abs((x - c.pos.x) * -d.z + (z - c.pos.z) * d.x); return s > -.6 && s < p.land + 1.4 && side < r && y > p.y0 + .3 && y < p.top + 3; };
    for (const b of window.skySwing?.course?.bars || []) if (hit(b.at[0], b.at[1], b.at[2], 1.4)) return 'bar';
    for (const n of I.$a) if (Math.hypot(c.pos.x - n.a[0], c.pos.z - n.a[2]) <= 2.4 && c.pos.y <= n.a[1] - .8 && c.pos.y >= n.a[1] - 3.4) return 'zip';
    for (const l of I.mo) if (hit(l.x, Math.min(l.y1, Math.max(l.y0, p.y0 + 1)), l.z, .9) && d.x * -l.nx + d.z * -l.nz > .3) return 'ladder';
    for (const h of window.skyLedgeHang?.holds || []) { const a = h.a || h.p0, b = h.b || h.p1; const x = a && b ? (a.x ?? a[0]) / 2 + (b.x ?? b[0]) / 2 : h.x, z = a && b ? (a.z ?? a[2] ?? a[1]) / 2 + (b.z ?? b[2] ?? b[1]) / 2 : h.z; if (Number.isFinite(x) && hit(x, h.y, z, 1.6)) return 'hold'; }
    for (const b of window.skyBlastBarrels?.barrels || []) { const q = b.at || b.pos || b; const x = q.x ?? q[0], y = q.y ?? q[1], z = q.z ?? q[2]; if (Number.isFinite(x) && hit(x, y + .5, z, 1)) return 'barrel'; }
    return null;
  }
  function chaser(p) {
    const { c } = I, P = window.skyParry;
    if (P?.on && P.cue && P.shown !== 'gray') return 'cue';
    for (const q of I.Jt) {
      if (q.dead || q.remove) continue; const x = q.pos.x - c.pos.x, z = q.pos.z - c.pos.z, r = Math.hypot(x, z);
      if (Math.abs(q.pos.y - c.pos.y) < 1.2 && r < LEAP.front && (x * p.d.x + z * p.d.z) > r * .7) return 'front';
      if (Math.abs(q.pos.y - p.y) < 1.5 && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < LEAP.landClear) return 'landing';
    }
    return null;
  }
  // 今ここで押したら出る技（出さないときは { why }）
  function look() {
    if (!(I ||= window.__skyInternals)) return { why: 'boot' };
    const c = I.c, slide = c.state === 'slide';
    if (!c.onGround || !(slide || c.state === 'normal' && c.h >= 1.5)) return { why: 'state' };
    if (slide && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, LEAP.body, 1.7)) return { why: 'state' };   // スライディングからも出る（頭上がふさがっている間は出ない）
    if (window.skyBite?.locked || window.skyAutoDodge?.active || window.skySwing?.active || window.skyRopeSwing?.active?.() || window.skyLedgeHang?.active?.()) return { why: 'busy' };
    const v = Math.hypot(c.vel.x, c.vel.z); if (!(v >= LEAP.minSpeed)) return { why: 'slow' };
    const p = planLeap(world, { x: c.pos.x, y: c.pos.y, z: c.pos.z }, { x: c.vel.x / v, z: c.vel.z / v }, v);
    if (p.why) return p;
    const why = gimmick(p) || chaser(p); return why ? { why } : p;
  }
  function begin(p) {
    const c = I.c, G = window.__game; p.show = showing(p);
    counts[p.kind]++; fly = { p, t: 0, mirror: counts.over + counts.dive + counts.flip & 1 ? 1 : -1, landed: false }; tail = null;
    window.skyHookLanding?.cancel?.(); window.skyLandingRoll?.cancel?.();
    try { window.skyTelemetryProbe?.jumpAccepted(I.z.t, 'leap_' + p.kind); } catch {}
    c.jumpBuf = 0; c.coyote = 0; c.edgeJump = false; c.edgeOff = null; c.wallKey = null; c.slideBuf = 0; c.airT = 0;
    if (c.state === 'slide') c.slideCD = .35; c.h = 1.75;
    c.state = 'ledge'; c.ledge = { sx: p.from.x, sy: p.y0, sz: p.from.z, tx: p.x, ty: p.y, tz: p.z, t: 0, dur: p.T, kind: p.kind === 'over' ? 'vault' : 'mantle', low: false, dx: p.d.x, dz: p.d.z, speed: p.out, leap: p.kind };
    if (G?.stats) { G.stats[p.kind === 'over' ? 'vaults' : 'mantles']++; G.stats.leaps = (G.stats.leaps || 0) + 1; }
    I.Tt?.jump?.(); I.Mn?.(.3, 2100, .8, p.T * .7, 'bandpass');   // 踏み切り＋風を切る音（合成）
    last = { t: I.z.t, kind: p.kind, rise: +p.rise.toFixed(2), depth: +p.depth.toFixed(2), edge: +p.edge.toFixed(2), T: +p.T.toFixed(3), v: +p.v.toFixed(2), from: p.from, to: { x: p.x, y: p.y, z: p.z } };
  }
  function land() {
    const c = I.c, p = fly.p; c.pos.set(p.x, p.y + 1e-3, p.z); c.vel.set(p.d.x * p.out, 0, p.d.z * p.out); c.state = 'normal'; c.ledge = null; c.onGround = true; c.airT = 0; c.lastGround.copy(c.pos);
    tail = { p, t: 0, mirror: fly.mirror, yaw: Math.atan2(p.d.x, p.d.z), down: false }; fly = null;
  }
  // エンジンの人の動きの先頭から毎歩。true を返した歩は、エンジンの動きをしない。
  function step(dt) {
    if (!(I ||= window.__skyInternals)) return false;
    const c = I.c, t = I.z.t; if (t < lastT - .5) { fly = null; tail = null; Object.assign(counts, { over: 0, dive: 0, flip: 0, pressed: 0, why: {} }); } lastT = t;   // ランのやり直しで 0 から
    if (tail) {
      tail.t += dt; const S = tail.p.show, v = Math.hypot(c.vel.x, c.vel.z);
      if (!tail.down && tail.t >= S.float) { tail.down = true; if (tail.p.kind === 'dive') I.Mn?.(.17, 850, .6, .42); else { I.Tt?.land?.(.14); I.Mn?.(.08, 620, .6, .35); } }   // 着く音は、見た目が着く時に
      if (v > 1) { const to = Math.atan2(c.vel.x, c.vel.z), turn = Math.atan2(Math.sin(to - tail.yaw), Math.cos(to - tail.yaw)); tail.yaw += turn * (1 - Math.exp(-dt * 9)); }   // 余韻の間に曲がったら、体も進む方へ
      // 次の動き（跳ぶ・滑る・かわす・つかまれる・止まる・縁から出る）が始まったら、そこで終わる。残りの回りは human-view.js がなめらかに戻す
      if (tail.t >= S.total || !c.onGround || c.state !== 'normal' || c.jumpBuf > 0 || window.skyAutoDodge?.active || window.skyBite?.locked || v < 2.5 && tail.down) tail = null;
    }
    if (fly) {
      if (I.z.over || I.modeRef() !== 'play' || c.state !== 'ledge') { fly = null; return false; }
      const p = fly.p, was = fly.hand; fly.t += dt; c.jumpBuf = Math.max(0, c.jumpBuf - dt); c.slideBuf = c.crouchPressed ? .35 : Math.max(0, c.slideBuf - dt); c.crouchPressed = false; c.hookCD > 0 && (c.hookCD = Math.max(0, c.hookCD - dt));
      const k = Math.min(1, fly.t / p.T), b = bodyLine(p, k); c.ledge.t = k; c.vel.set(0, 0, 0); c.onGround = false;
      c.pos.set(p.from.x + p.d.x * b.s, b.y, p.from.z + p.d.z * b.s);
      fly.hand = k > (p.kind === 'flip' ? .5 : p.kind === 'over' ? .25 : 2); if (fly.hand && !was) I.Tt?.vault?.();
      if (p.kind === 'flip' && !fly.foot && k > .2) { fly.foot = true; I.Tt?.step?.(1); }
      if (k >= 1) land();
      return true;
    }
    if (!enabled || !(c.jumpBuf > 0) || !c.onGround || c.state !== 'normal' && c.state !== 'slide') return false;
    const p = look(); counts.pressed++; lastWhy = p.why || null;
    if (p.why) { counts.why[p.why] = (counts.why[p.why] || 0) + 1; return false; }
    begin(p); return step(dt);
  }
  // human-view.js が毎コマ読む：回り・姿勢の並び・いちばん低い所の高さ・体の向き。
  function pose() {
    const f = fly || tail; if (!f) return null;
    const p = f.p, S = p.show, k = fly ? Math.min(1, f.t / p.T) : 1, phase = flow(S.time, fly ? f.t - p.T : f.t), up = fly ? 0 : S.lift * (1 - clamp(f.t / S.float) ** 2);
    const name = { over: 'leapOver', dive: 'leapDive', flip: 'leapFlip' }[p.kind];
    return { leap: true, just: name, kind: name, phase, pitch: flow(PITCH[p.kind], phase), twist: 0, roll: 0, clip: smooth(0, .3, phase), hold: fly ? 1 : 1 - smooth(S.total - Math.min(.2, S.settle * .7), S.total, f.t), moveClip: 'dodgeMove_' + name, movePhase: phase, style: null,
      mirror: f.mirror, yaw: fly ? Math.atan2(p.d.x, p.d.z) : f.yaw, low: fly ? lowLine(p, k) : I.c.pos.y + up, air: !!fly, up: fly || up > .02 };
  }
  // カメラの余韻（human-view.js が毎コマ読む）：技の間は人に置いていかれず（on：疾走感の遅れを止める）、少し寄って横へずれ、体の回りが見えるようにする。見た目が着いた時に少し沈み、ゆっくり元へ。向きは変えない。
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1, cam = { distance: 0, y: 0, side: 0, on: false, dv: 0, yv: 0, sv: 0 };
  function camera(dt) {
    if (!(dt > 0)) return cam; const f = fly || tail, h = Math.min(dt, .066) / 4;
    const spring = (k, v, to, w) => { for (let i = 0; i < 4; i++) { cam[v] += ((to - cam[k]) * w * w - 2 * w * cam[v]) * h; cam[k] += cam[v] * h; } };
    if (tail?.down && !tail.dip) { tail.dip = true; cam.yv -= 1.5 * calm; }
    cam.on = !!f; spring('distance', 'dv', (f ? -1.1 : 0) * calm, f ? 8 : 3.2); spring('side', 'sv', (f ? .8 : 0) * calm, f ? 8 : 3.2); spring('y', 'yv', 0, 9);
    return cam;
  }
  window.skyFlowVault = { LEAP, step, pose, camera, look, plan: planLeap, world, counts, get active() { return !!fly; }, get up() { return !!fly || !!tail && tail.t < tail.p.show.float; },   // up：見た目の体が浮いている（足音・土ぼこり・着地の輪を待たせる）
    get last() { return last; }, get lastWhy() { return lastWhy; },
    get enabled() { return enabled; }, set enabled(v) { enabled = !!v; if (!v) { fly = null; tail = null; } },   // 検査用（同じページで技あり・なしを比べる）
    reset() { fly = null; tail = null; } };
  document.body.dataset.skyFlowVault = 'on';
  for (const a of document.querySelectorAll('a[href*="canyon.html?"]')) if (location.search.includes('vault=')) a.href += '&vault=1';   // 練習場へもスイッチを持っていく
  // プレイ記録へ：diagnostics.perf.leap（出た回数と、押したのに出なかった理由。camp-rush.js と同じ道）
  let tries = 0; const attach = setInterval(() => {
    const perf = window.skyPerfTrace;
    if (perf && !perf.leapAttached && typeof perf.snapshot === 'function') {
      const original = perf.snapshot.bind(perf); perf.leapAttached = true;
      perf.snapshot = () => { const v = original(); return v && typeof v === 'object' && counts.pressed ? { ...v, leap: { over: counts.over, dive: counts.dive, flip: counts.flip, pressed: counts.pressed, why: { ...counts.why } } } : v; };
    }
    if (perf?.leapAttached || ++tries > 120) clearInterval(attach);
  }, 500);
})();
