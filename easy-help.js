// イージーの補助（2026-12-23、docs/EASY_HELP_2026-12-23.md）。本人「コースアウトしちゃったりすぐられたりしちゃったり。イージーなら、まだ補助的ななにかいるのかな」
// 根拠（Y8 の直近 7 日。イージー 180 本・ノーマル 277 本）：ノーマルで負けた人が最初に噛まれるのは平均 10 秒で、その 52% は直前の約 4 秒の半分以上
// 立ち止まっていた＝どこへ行けばいいか分からない。落下の 93% は、自分で跳んでから 3 秒以内。
//   glow ：立ち止まる・追手が近いのに遅いときだけ、追手のいない方へ続く足場を光らせる。走り出したら消える。イージーと、ノーマルで 60 秒を越えるまで
//   keep ：ふつうのジャンプで町の外へ落ちない。届く床へ少し寄せ、無ければ手前に降りる（本体は jump-gun.js の watchJump・keepInTown）。イージーだけ
//   hold ：動き出す（10 m 進む）まで、最初の追手は出た所で待つ。長くても 12 秒。イージーだけ
// ?help=0 で全部なし、?help=glow,keep,hold は並べた物だけ、?help=all は全部。入門・練習場・記録の再生では働かない。
(root => {
  const CFG = Object.freeze({
    still: .7, slow: 1.2, near: 7, nearSpeed: 3.2, run: 4.2, leave: 1.1, clear: 4.5, minRun: 6,   // 出す・消す
    refresh: .5, horizon: 6.5, zombie: 11, margin: .5, walk: 5.2, gap: 3.2, rise: 1.9, fall: 3.4, show: 13,   // 道
    hold: 12, holdRun: 10, holdStep: .5 });
  const ALL = ['glow', 'keep', 'hold', 'keep60'], DEFAULT = ['glow', 'keep'];   // keep は 12/23 に本人の判断で既定（版は上げない）。hold は ?help=all の試作のまま
  //   keep60（12/24、docs/GAP_LEAP_2026-12-24.md の 8 章 STEP 4。本人の決め）：keep をノーマルにも、60 秒を越えるまで（光る道と同じ人）。12/25 から、走るだけの跳びと一緒に既定（?gapAuto=0 で前。?help= を書いたときは、書いた名前だけ）
  const asked = new URLSearchParams(location.search).get('help');
  const names = asked === null ? [...DEFAULT] : asked === 'all' ? ALL.filter(n => n !== 'keep60') : asked.split(',').filter(n => ALL.includes(n));
  if (root.SKY_VAULT?.auto && asked === null) names.push('keep60');
  const has = name => names.includes(name);
  const G = () => root.__game, I = () => root.__skyInternals;
  const plain = () => !root.skyGuidedMode && !root.skyPracticeMode && !root.skyOwnerReplay && !G()?.GAME?.mission && !I()?.demoActive?.();
  const level = () => root.skyChallenge?.id;
  const glowOn = () => has('glow') && plain() && !root.skyFirstNight?.quiet && (level() === 'easy' || level() === 'normal' && root.skyNightSteps?.goal?.() === 60);
  const early = () => plain() && level() === 'normal' && root.skyNightSteps?.goal?.() === 60;   // ノーマルで、まだ 60 秒を越えていない人
  const easy = name => has(name) && plain() && level() === 'easy';
  const stats = { shown: 0, glowSeconds: 0, turned: 0, shortened: 0, held: 0 };
  const alive = e => !e.dead && !e.remove && !e.rise;

  // ---------- keep：届けば自分で助かる物（鉄棒・綱・ジップ・取っ手・壁走りの壁） ----------
  const near2 = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[2]) * dz) / l)) : 0; return [Math.hypot(px - a[0] - dx * t, pz - a[2] - dz * t), a[1] + (b[1] - a[1]) * t]; };
  let lines = null;
  function grabLines() {
    if (lines) return lines; lines = [];
    for (const b of root.skySwing?.course?.bars || []) { const w = b.width / 2, sx = -b.direction[1], sz = b.direction[0]; lines.push({ a: [b.at[0] - sx * w, b.at[1], b.at[2] - sz * w], b: [b.at[0] + sx * w, b.at[1], b.at[2] + sz * w], r: .9, lo: .6, hi: 2.4, dir: b.direction, mid: b.at, half: w + .4 }); }   // 本編（parkour-swing.js）と同じ：手が届くのは、棒の前後 0.9 m・棒の端から横へ 0.45 m まで（12/24 までは 1.1 m 外でも「つかまれる」と数えて、そのまま落ちていた）
    for (const z of G()?.ZIPS || []) lines.push({ a: z.a, b: z.a, r: 2.3, lo: .8, hi: 3.4, soon: .6 });   // 本編と同じ：乗れるのは始点のそばだけ・ジャンプを押してから 0.6 秒の間だけ（12/24 までは綱の途中でも「つかまれる」と数えて、そのまま落ちていた）
    for (const n of Object.values(root.skyRopeStations?.nodes || {})) { const s = n.s; lines.push({ a: [s.px, s.py, s.pz], b: [s.px, s.py, s.pz], r: 1.8, lo: 1.5, hi: 9 }); }
    // 壁の取っ手（窓台・軒）は grabs の中で、本編（ledge-hang.js の findGrab）にそのまま聞く。12/25 までは SKY_HANG_ROUTES の holds を見ていたが、その欄は無い＝
    // 取っ手を 1 本も数えておらず、荷揚げ台から窓台へ跳ぶと「町の外へ落ちる」と読んで手前に降ろしていた。
    return lines;
  }
  const FACES = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
  // 本編の縁つかまり（index.html の z_・fb：落ちながら縁の 1 m 以内を通り、まわり 6 m に受ける床が無いとき）と同じ条件。
  // 立つ場所の空きは、本編と同じ体の大きさ（半径 0.32 m・しゃがんだ高さ 0.9 m）・同じ 2 点で見る（12/24 までは 0.3 m の 1 点で、壁の角の脇を通るときに「つかまれる」と数えて、そのまま落ちていた）。
  function ledge(x, y, z) {
    const U = I().U, R = U.edgeSafeR; if (!(U.edgeCatch > 0) || I().c.catchCD > 0) return false; let edge = false; const mid = (v, a, b) => Math.min(b, Math.max(a, v));
    for (const s of I().near(x - R, z - R, x + R, z + R)) { if (s.solid === false || s.off || s.type === 'mono') continue;
      const ax = Math.min(s.maxX, Math.max(s.minX, x)), az = Math.min(s.maxZ, Math.max(s.minZ, z)), d = Math.hypot(ax - x, az - z);
      if (R > 0 && s.maxY <= y - .5 && d <= R) return false;
      if (!edge && d > .001 && d < .85 && s.maxY >= y - .2 && s.maxY <= y + 1.1) edge = [.75, .3].some(k => I().oe(mid(ax + (ax - x) / d * k, s.minX + .05, s.maxX - .05), s.maxY + .02, mid(az + (az - z) / d * k, s.minZ + .05, s.maxZ - .05), .32, .9)); }
    return edge;
  }
  const grabbed = why => !!why;
  // air＝跳んでからの秒数・pressing＝移動の入力を入れている（壁走りは、入れていないと始まらない。12/24 までは入力なしでも「助かる」と数えて、そのまま落ちていた）
  function grabs(x, y, z, vx, vz, vy = 0, pressing = true, air = 0) {
    if (vy < -1 && ledge(x, y, z)) return grabbed('ledge');
    const hang = root.skyLedgeHang; if (hang?.holds?.length && hang.findGrab) { const yaw = I().c.yaw; if (hang.findGrab(hang.holds, { x, y, z }, { x: vx, z: vz }, { x: -Math.sin(yaw), z: -Math.cos(yaw) })) return grabbed('hold'); }
    const speed = Math.hypot(vx, vz) || 1;
    for (const l of grabLines()) { if (l.soon && air > l.soon || l.dir && (Math.abs(vx * l.dir[0] + vz * l.dir[1]) < speed * .6 || Math.abs((z - l.mid[2]) * l.dir[0] - (x - l.mid[0]) * l.dir[1]) > l.half)) continue; const [d, h] = near2(x, z, l.a, l.b); if (d < l.r && h - y > l.lo && h - y < l.hi) return grabbed('line'); }
    const can = root.__skyCanWallRunOnFace, v = Math.hypot(vx, vz); if (!can || v < 3.5 || !pressing || vy < -7) return false;
    for (const w of I().near(x - 1.4, z - 1.4, x + 1.4, z + 1.4)) {
      if (w.off || y + 1 < w.minY || y + 1 > w.maxY || x < w.minX - 1.4 || x > w.maxX + 1.4 || z < w.minZ - 1.4 || z > w.maxZ + 1.4) continue;
      for (const n of FACES) { if (n.x ? z < w.minZ || z > w.maxZ || (x - (n.x > 0 ? w.maxX : w.minX)) * n.x < 0 : x < w.minX || x > w.maxX || (z - (n.z > 0 ? w.maxZ : w.minZ)) * n.z < 0) continue;
        if (Math.abs((vx * n.x + vz * n.z) / v) < .8 && can(w, n)) return grabbed('wall'); }
    }
    return false;
  }

  // ---------- hold：動き出すまで待つ ----------
  let holding = false, lastT = 1e9, went = 0, seen = null;
  function holdStep(g, t) {
    const p = g.P.pos;
    if (t < lastT) { holding = easy('hold') && t < 1; went = 0; seen = null; }
    if (!holding) return;
    if (seen && g.P.onGround) went += Math.min(1, Math.hypot(p.x - seen.x, p.z - seen.z)); seen = { x: p.x, z: p.z };
    if (went >= CFG.holdRun || t >= CFG.hold || g.P.life < root.skyChallenge.maxLives(3)) { holding = false; stats.held = +t.toFixed(1); return; }
    for (const e of g.zombies) if (!e.dead && !e.stalker && !e.boss) e.spawnT = Math.max(e.spawnT || 0, CFG.holdStep);   // 出た直後の「まだ動かない」を延ばすだけ
  }

  // ---------- glow：道を探す ----------
  let net = null;
  function graph() {
    const N = G().NAV; if (net?.nav === N && net.count === N.E.length) return net;
    const n = N.nodes.length; return net = { nav: N, count: N.E.length, human: new Float64Array(n), zombie: new Float64Array(n), from: new Int32Array(n) };
  }
  // 二分木（配列は使い回す）。
  let HK = new Float64Array(4096), HV = new Int32Array(4096), HN = 0;
  function push(k, v) { if (HN === HK.length) { const a = new Float64Array(HN * 2), b = new Int32Array(HN * 2); a.set(HK); b.set(HV); HK = a; HV = b; }
    let i = HN++; while (i) { const p = i - 1 >> 1; if (HK[p] <= k) break; HK[i] = HK[p]; HV[i] = HV[p]; i = p; } HK[i] = k; HV[i] = v; }
  function drop() { const k = HK[--HN], v = HV[HN]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= HN) break; if (c + 1 < HN && HK[c + 1] < HK[c]) c++; if (HK[c] >= k) break; HK[i] = HK[c]; HV[i] = HV[c]; i = c; } HK[i] = k; HV[i] = v; }
  // 初心者が、技なしで行ける辺だけ（歩く・よじ登る・またぐ・飛び降りる・すき間）。
  function humanCost(e) {
    if (e.kind === 0) return e.len / CFG.walk;
    if (e.kind === 1) return e.climb > CFG.rise ? Infinity : e.len / CFG.walk + .25 + .3 * e.climb;
    if (e.kind === 2) return e.len / CFG.walk + .9;   // 降りる道は、ほかに道があれば選ばない（下の通りは見えにくく、上へ戻る手間が増える）
    if (e.kind === 6) return e.len > CFG.gap ? Infinity : e.len / CFG.walk + .5;
    if (e.kind === 7) return (e.fall || 0) > CFG.fall ? Infinity : e.len / CFG.walk + 1;
    return Infinity;
  }
  function flood(field, starts, limit, cost, ok) {
    const N = G().NAV, now = G().time, from = field === net.human ? net.from : null; field.fill(Infinity); HN = 0;
    for (const [id, t] of starts) if (t < field[id]) { field[id] = t; push(t, id); }
    while (HN) { const t = HK[0], a = HV[0]; drop(); if (t > field[a] || t > limit) continue; const out = N.out[a]; if (!out) continue;
      for (let i = 0; i < out.length; i++) { const e = N.E[out[i]], u = t + cost(e); if (u >= field[e.to] || e.jamT > now || ok && !ok(e, u)) continue; field[e.to] = u; if (from) from[e.to] = out[i]; push(u, e.to); } }
  }
  function floorNear(x, z, y, up = .6, down = 1) {
    let top = null; for (const s of I().near(x - .05, z - .05, x + .05, z + .05)) if (!s.off && s.solid !== false && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && s.maxY <= y + up && s.maxY >= y - down && (top === null || s.maxY > top)) top = s.maxY;
    return top;
  }
  function straight(a, b) {   // a から b へ、床の続きをまっすぐ歩けるか
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / .35)); let y = a.y;
    for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, f = floorNear(x, z, y, .42, .45); if (f === null || !I().oe(x, f + .05, z, .42, 1.6)) return false; y = f; }
    return Math.abs(y - b.y) < .5;
  }
  // 行き先の点 to までの道を、点の列にする。
  function trace(S, N, at, to, c) {
    const edges = []; for (let k = to; k !== at;) { const e = N.E[S.from[k]]; edges.unshift(e); k = e.from; }
    // 点の列：歩く所はまっすぐに引き直し、跳ぶ・登る・降りる所は手前と先を残す。
    const start = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, raw = [start]; for (const e of edges) { const n = N.nodes[e.to]; raw.push({ x: n.x, y: n.y, z: n.z, kind: e.kind }); }
    const pts = [start]; let i = 0;
    while (i < raw.length - 1) { let j = i + 1; if (!raw[j].kind) while (j + 1 < raw.length && !raw[j + 1].kind && straight(pts[pts.length - 1], raw[j + 1])) j++; pts.push(raw[j]); i = j; }
    return { pts, goal: raw[raw.length - 1] };
  }
  // カメラから見えるか（画面の中で、間に壁や床が無い）。
  function seen3(f) {
    const cam = I().Se, v = new (I().Geom.Vector3)(f.x, f.y + .5, f.z).project(cam); if (v.z >= 1 || Math.abs(v.x) > .92 || Math.abs(v.y) > .92) return false;
    const a = cam.position, d = Math.hypot(f.x - a.x, f.y + .5 - a.y, f.z - a.z), n = Math.ceil(d / .4);
    for (let i = 1; i < n; i++) { const t = i / n, x = a.x + (f.x - a.x) * t, y = a.y + (f.y + .5 - a.y) * t, z = a.z + (f.z - a.z) * t; for (const s of I().near(x, z, x, z)) if (!s.off && s.solid !== false && x > s.minX && x < s.maxX && y > s.minY && y < s.maxY && z > s.minZ && z < s.maxZ) return false; }
    return true;
  }
  function findRoute() {
    const g = G(), c = g.P, S = graph(), N = g.NAV, at = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); if (!(at >= 0)) return null;
    const speed = Math.max(3, root.skyChallenge.speed(1, 5)), zs = g.zombies.filter(e => alive(e) && !(e.fall));
    flood(S.zombie, zs.map(e => { const id = g.nodeAt(e.pos.x, e.pos.y + .1, e.pos.z); return [id >= 0 ? id : e.node, 0]; }).filter(s => s[0] >= 0), CFG.zombie, e => (e.len + (e.climb || 0)) / speed + (e.kind ? .5 : 0));
    const cam = I().Se.getWorldDirection(new (I().Geom.Vector3)()), fl = Math.hypot(cam.x, cam.z) || 1;
    for (const margin of [CFG.margin, -.6]) {   // 囲まれているときは、すれ違いぎりぎりの道まで見る
      flood(S.human, [[at, 0]], CFG.horizon, humanCost, (e, t) => S.zombie[e.to] > t + margin && root.skyIndoorAccess?.allows?.(N.nodes[e.to]) !== false);
      const cand = [];
      for (let i = 0; i < N.nodes.length; i++) { const t = S.human[i]; if (!(t > 1.4 && t <= CFG.horizon)) continue;
        const n = N.nodes[i], dx = n.x - c.pos.x, dz = n.z - c.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 4) continue;
        const front = (dx * cam.x + dz * cam.z) / d / fl; let kinks = 0, k = i; for (let q = 0; q < 60 && k !== at; q++) { const e = N.E[S.from[k]]; if (e.kind) kinks++; k = e.from; }
        let s = Math.min(S.zombie[i] - t, 6) + t * .55 + front * 2.6 - Math.max(0, kinks - 2) * .5 + Math.min(kinks, 1) * .5; if (route && Math.hypot(n.x - route.goal.x, n.z - route.goal.z) < 3) s += 1.2;
        cand.push([s, i]); }
      if (!cand.length) continue; cand.sort((a, b) => b[0] - a[0]);
      // 点のよい順に、離れた行き先を 6 つまで。その中で、光る足場が画面に見えている道を好む（角や縁の向こうの道は、光らせても見えない）。
      let best = null; const picked = [];
      for (const [s, i] of cand) { if (picked.length >= 6) break; const n = N.nodes[i]; if (picked.some(q => Math.hypot(q.x - n.x, q.z - n.z) < 3)) continue; picked.push(n);
        const r = trace(S, N, at, i, c), line = sample(r.pts); const clear = line.feet.slice(0, 2).filter(seen3).length; r.line = line; r.hidden = !clear; r.score = s + 2.2 * clear; r.margin = S.zombie[i] - S.human[i]; if (!best || r.score > best.score) best = r; }
      return best;
    }
    return null;
  }

  if (typeof document !== 'undefined') { const css = document.createElement('style'); css.textContent = '.sky-easy-help #markMark{display:none!important}'; document.head.append(css); }

  // ---------- glow：描く（1 つのメッシュ。色と透け方は点ごと） ----------
  const MAX = 900; let mesh = null, pos, col, count = 0;
  function build() {
    const { Mesh, Basic, BufferGeometry, Float32Attribute } = I().Geom, g = new BufferGeometry();
    pos = new Float32Attribute(new Float32Array(MAX * 9), 3); col = new Float32Attribute(new Float32Array(MAX * 12), 4); g.setAttribute('position', pos); g.setAttribute('color', col);
    const m = new Basic({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: 2, fog: false, toneMapped: false }); m.forceSinglePass = true; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    mesh = new Mesh(g, m); mesh.name = 'Easy help glow'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; I().ue.add(mesh);
  }
  const RGB = [1, .76, .24];
  function v(x, y, z, a) { const i = count++; pos.array.set([x, y, z], i * 3); col.array.set([RGB[0], RGB[1], RGB[2], Math.min(1, a)], i * 4); }
  const tri = (a, b, c) => { if (count + 3 <= MAX * 3) { v(...a); v(...b); v(...c); } };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  // 道を 0.4 m おきの点にする。air＝跳んでいる間（帯を細く、弧に）。
  function sample(pts) {
    const out = [], feet = []; let s = 0;
    for (let i = 1; i < pts.length && s < CFG.show; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / .4)), air = !!b.kind;
      for (let k = i === 1 ? 0 : 1; k <= n && s < CFG.show; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        let y = a.y + (b.y - a.y) * t; if (air) y = Math.max(a.y, b.y) * Math.sin(Math.PI * t) * 0 + y + Math.sin(Math.PI * t) * (.35 + Math.abs(b.y - a.y) * .35); else y = floorNear(x, z, y) ?? y;
        if (k) s += d / n; out.push({ x, y: y + .05, z, s, air }); }
      if (air || i === pts.length - 1) feet.push({ x: b.x, y: b.y + .05, z: b.z, s });
    }
    // 光る足場は 3 つまで。跳ぶ所が少ない道は、途中の 4 m おきで埋める。
    for (let at = 4; at < CFG.show && feet.length < 3; at += 4) { const p = out.find(q => q.s >= at && !q.air); if (p && feet.every(f => Math.abs(f.s - p.s) > 2.5)) feet.push(p); }
    feet.sort((a, b) => a.s - b.s); return { out, feet: feet.slice(0, 3), length: s };
  }
  function draw(line, fade, time) {
    count = 0; const { out, feet } = line;
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1], b = out[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, w = (a.air || b.air) ? .11 : .24, sx = -dz / l * w, sz = dx / l * w;
      const A = s => fade * Math.min(1, Math.max(0, (s - .5) / .8)) * Math.min(1, Math.max(0, (CFG.show + .5 - s) / 3)) * (.5 + .5 * Math.pow(.5 + .5 * Math.cos((s / 3.2 - time * 1.5) * Math.PI * 2 / 1.25), 6));
      const p = A(a.s), q = A(b.s);
      quad([a.x - sx, a.y, a.z - sz, 0], [a.x, a.y, a.z, p], [b.x, b.y, b.z, q], [b.x - sx, b.y, b.z - sz, 0]);
      quad([a.x, a.y, a.z, p], [a.x + sx, a.y, a.z + sz, 0], [b.x + sx, b.y, b.z + sz, 0], [b.x, b.y, b.z, q]);
    }
    feet.forEach((f, i) => {
      const beat = .72 + .28 * Math.cos((time * 1.2 - i * .33) * Math.PI * 2), k = fade * beat * [1, .8, .6][i], R = .85, N = 20, up = G().P.pos.y - f.y, tall = up > 1.2 ? up + .6 : 0;
      for (let j = 0; j < N; j++) { const t0 = j / N * Math.PI * 2, t1 = (j + 1) / N * Math.PI * 2, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1), r = R * .72;
        const P = (c, s, q, y, a) => [f.x + c * q, f.y + y, f.z + s * q, a];
        tri([f.x, f.y, f.z, .5 * k], P(c0, s0, r, 0, .5 * k), P(c1, s1, r, 0, .5 * k));
        quad(P(c0, s0, r, 0, .5 * k), P(c0, s0, R, 0, k), P(c1, s1, R, 0, k), P(c1, s1, r, 0, .5 * k));
        quad(P(c0, s0, R, 0, .5 * k), P(c1, s1, R, 0, .5 * k), P(c1, s1, R, 1.5, 0), P(c0, s0, R, 1.5, 0));   // 低い光の壁：横から見ても、段の上にあっても見える
        if (tall > 0 && j % 2 === 0) { const c2 = Math.cos(t0 + Math.PI / 5), s2 = Math.sin(t0 + Math.PI / 5);   // 下の足場：細い光の柱を、立っている所の目の高さまで（縁や屋根に隠れて見えないため）
          quad(P(c0, s0, .3, 0, .4 * k), P(c2, s2, .3, 0, .4 * k), P(c2, s2, .3, tall, .4 * k), P(c0, s0, .3, tall, .4 * k)); quad(P(c0, s0, .3, tall, .4 * k), P(c2, s2, .3, tall, .4 * k), P(c2, s2, .3, tall + 1.4, 0), P(c0, s0, .3, tall + 1.4, 0)); } }
    });
    mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.color.needsUpdate = true; mesh.geometry.setDrawRange(0, count);
  }

  let route = null, line = null, want = false, fade = 0, still = 0, running = 0, moved = 0, nextAt = 0, prev = null, lastStep = 0;
  function clear() { route = line = null; want = false; fade = still = running = moved = 0; nextAt = 0; prev = null; if (mesh) mesh.visible = false; }
  function glowStep(g, t, dt) {
    const c = g.P, speed = Math.hypot(c.vel.x, c.vel.z), free = c.onGround && (c.state === 'normal' || c.state === 'slide');
    let threat = 99; for (const e of g.zombies) if (alive(e)) threat = Math.min(threat, Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) + Math.abs(e.pos.y - c.pos.y) * 1.5);
    still = free && speed < CFG.slow ? still + dt : 0; running = speed > CFG.run ? running + dt : 0;
    if (prev) moved += Math.min(1, Math.hypot(c.pos.x - prev.x, c.pos.z - prev.z)); prev = { x: c.pos.x, z: c.pos.z };
    if (!want && free && !root.skyBite?.locked && (still > CFG.still || threat < CFG.near && speed < CFG.nearSpeed)) { want = true; moved = 0; nextAt = 0; stats.shown++; }
    if (want && running > CFG.leave && moved > CFG.minRun && threat > CFG.clear) want = false;
    if (root.skyFirstNight?.lead) want = true;   // 12/28 最初の 1 回の、本番の始めの 20 秒（first-night.js）
    if (!want) return; stats.glowSeconds += dt;
    if (free && t >= nextAt) { nextAt = t + (threat < 12 || !route ? CFG.refresh : CFG.refresh * 2); const r = findRoute(); if (r) { route = r; line = r.line; } else if (!route) line = null; }
  }
  // 本編の 1 歩ごと（camp-rush.js の step の先頭から）。
  function step() {
    const g = G(); if (!g || !names.length) return; const t = g.GAME.t; if (t < lastT) clear();
    holdStep(g, t); const dt = Math.min(.1, Math.max(0, t - lastT)); lastT = t;
    if (glowOn() && !g.GAME.over) glowStep(g, t, dt); else if (route) clear();
  }
  // 描くたび。
  function frame(now) {
    root.requestAnimationFrame(frame); const dt = Math.min(.1, (now - lastStep) / 1000 || 0); lastStep = now; const g = G(); if (!g?.GAME) return;
    const live = g.mode === 'play' && !g.GAME.over; if (!live && g.mode !== 'pause') { fade = 0; want = false; }
    marker(); paint(live ? dt : 0, now / 1000);
  }
  // 道の始まりが画面の外（後ろ・真横）か、光る足場が角や縁に隠れて見えないとき、その側の縁に金の矢印を 1 つ。
  let arrow = null, side = '';
  function pointer(on) {
    let next = '';
    if (on) { const cam = I().Se, f = cam.getWorldDirection(new (I().Geom.Vector3)()), p = line.out.find(q => q.s >= 3.5) || line.out[line.out.length - 1], dx = p.x - cam.position.x, dz = p.z - cam.position.z;
      const ahead = dx * f.x + dz * f.z, right = dz * f.x - dx * f.z, v = new (I().Geom.Vector3)(p.x, p.y, p.z).project(cam); if (ahead < .5 || Math.abs(v.x) > .95 || route?.hidden && Math.abs(right) > ahead * .2) next = right > 0 ? 'right' : 'left'; }
    if (next === side) return; side = next;
    if (!arrow) { arrow = document.createElement('div'); arrow.id = 'easyHelpArrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.innerHTML = '<svg viewBox="0 0 24 32"><path d="M6 3 19 16 6 29"/></svg><svg viewBox="0 0 24 32"><path d="M6 3 19 16 6 29"/></svg>';
      const css = document.createElement('style'); css.textContent = '#easyHelpArrow{position:absolute;z-index:7;top:46%;display:flex;gap:0;pointer-events:none}#easyHelpArrow[hidden]{display:none}#easyHelpArrow svg{width:26px;height:36px;fill:none;stroke:#ffc23d;stroke-width:5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px #1a1030);animation:easyHelpArrow .9s infinite}#easyHelpArrow svg+svg{margin-left:-8px;animation-delay:.18s}#easyHelpArrow[data-side=right]{right:calc(64px + env(safe-area-inset-right))}#easyHelpArrow[data-side=left]{left:calc(64px + env(safe-area-inset-left));transform:scaleX(-1)}@keyframes easyHelpArrow{0%,100%{opacity:.35}40%{opacity:1}}@media(prefers-reduced-motion:reduce){#easyHelpArrow svg{animation:none}}';
      document.head.append(css); (document.getElementById('hud') || document.body).append(arrow); }
    arrow.hidden = !side; if (side) arrow.dataset.side = side;
  }
  // 出会い頭に選ばれる遠くの目印（15〜55 m 先・追手やすき間を見ない・点にならない）は、光の道と別の方を指すので、この補助が出る人には見せない。
  let marked = null;
  function marker() {
    const off = glowOn(), beam = G().MARK_BEAM; if (off !== marked) { marked = off; document.documentElement.classList.toggle('sky-easy-help', off); if (!off) for (const b of beam || []) b.visible = G().MARK.i >= 0; }
    if (off) for (const b of beam || []) b.visible = false;
  }
  // 12/28 決まった道を光らせる（first-night.js）。pts：{ x, y, z, kind } の列。null で終わり。
  let forced = null;
  const guide = pts => { forced = pts && pts.length > 1 ? sample(pts) : null; if (!forced) { want = false; line = route?.line || null; } };
  function routeTo(p) {
    const g = G(), c = g.P, S = graph(), N = g.NAV, at = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z), to = g.nodeAt(p.x, p.y + .1, p.z); if (!(at >= 0) || !(to >= 0) || at === to) return null;
    flood(S.human, [[at, 0]], 60, humanCost, null); return S.human[to] < 60 ? trace(S, N, at, to, c).pts : null;
  }
  function paint(dt, time) {
    if (forced) { line = forced; want = true; }
    fade = Math.min(1, Math.max(0, fade + (want && line ? dt / .25 : -dt / .45)));
    if (!(fade > 0) || !line) { if (mesh) mesh.visible = false; if (side) pointer(false); return; }
    pointer(want);
    if (!mesh) build(); mesh.visible = true; draw(line, fade, time);
  }
  root.skyEasyHelp = { CFG, names, stats, step, paint, grabs, TURNS: [10, -10, 20, -20, 30, -30], keepOn: () => easy('keep') || has('keep60') && early(), kept(kind) { stats[kind === 'turn' ? 'turned' : 'shortened']++; },
    glowOn, get holding() { return holding; }, get showing() { return want; }, get route() { return route; }, get line() { return line; }, findRoute, guide, routeTo };
  if (root.requestAnimationFrame) root.requestAnimationFrame(frame);
})(globalThis);
