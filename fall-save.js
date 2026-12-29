// 命綱（12/22、docs/FEEL_PASS_2026-12-22.md）：町の外へ落ちたとき、1 ランに 1 回だけ、自動でフックが掛かって町へ引き戻す。イージーとノーマルだけ。
// 根拠（Y8、12/19〜22、旧市街 542 本）：57% の回で 1 回以上落ち、15% は落下で終わる。落ちる人のほぼ全員が、直前に自分で跳んでいる。
// 決まり：
//   ・追手や速さは変えない。ライフは減らない。2 回めからは今までどおり落ちる（奈落の怖さは残す・受け皿は置かない）。
//   ・掛かるのは、町の一番低い床より下まで落ちてから（縁つかみ・着地の補助・フックが間に合う落ち方は、今までどおり自分で助かる）。
//   ・道筋：落ちてきた線を逆にたどって縁の上へ振り上がり（体が通ってきた線なので壁に当たらない）、そこから近くの床へ跳び降りる。
//     床は、追手から離れた・経路の点のある所（追手も来られる＝安全地帯にしない）。無ければ踏み切った所へ戻る。
// ?fallSave=0 で前（RULE）。?fallSave=all は全難易度（確かめる用）。
(() => {
  const mode = new URLSearchParams(location.search).get('fallSave');
  const CFG = Object.freeze({ perRun: 1, levels: ['easy', 'mid', 'normal'], below: 1.4, hang: .12, pull: 19, pullMin: .55, pullMax: 1.15, lift: .7, reach: 9, near: 2, gap: 4.5, drop: 5, guard: 1.2, step: .06, trail: 160 });
  const G = () => window.__game;
  let I = window.__skyInternals; // 本編より先に読まれるので、最初の歩で取り直す
  let used = 0, lastT = 0, fly = null, trail = [], lowest = null, last = null;
  const enabled = () => mode !== '0' && !!(I ||= window.__skyInternals) && !window.skyPracticeMode && !window.skyGuidedMode && !I.demoActive?.() && !I.z.mission
    && (mode === 'all' || CFG.levels.includes(window.skyChallenge?.id));
  function floorLine() {
    if (lowest === null) { lowest = Infinity; for (const n of G()?.NAV?.nodes || []) if (n.y < lowest) lowest = n.y; if (!Number.isFinite(lowest)) lowest = 0; }
    return lowest;
  }
  const smooth = k => k * k * (3 - 2 * k);
  const free = (x, y, z) => I.oe(x, y + .03, z, I.c.r || .3, 1.75);
  const clear = (a, b) => [.25, .5, .75].every(k => I.oe(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + .03, a.z + (b.z - a.z) * k, .3, 1.7));
  // 振り上がった点から床の点への弧（少し上がってから降りる）。体がどこにも当たらなければ秒数を返す。
  function arc(from, to) {
    const g = I.U.gravity, up = Math.sqrt(2 * g * CFG.lift), T = (up + Math.sqrt(Math.max(0, up * up + 2 * g * (from.y - to.y)))) / g;
    if (!(T > .2) || from.y + CFG.lift < to.y + .1) return null;
    if (!free(to.x, to.y, to.z)) return null;
    for (let t = 1 / 60; t < T; t += 1 / 60) {
      const k = t / T; if (!free(from.x + (to.x - from.x) * k, Math.max(t > T - .1 ? to.y : -1e9, from.y + up * t - .5 * g * t * t), from.z + (to.z - from.z) * k)) return null;
    }
    return { T, up };
  }
  function landing(top, home) {
    const nodes = G()?.NAV?.nodes || [], interior = window.skyRescue?.interior, zs = I.Jt.filter(z => !z.dead && !z.remove), list = [];
    for (let id = 0; id < nodes.length; id++) {
      const n = nodes[id]; if (interior && !interior[id]) continue;
      const d = Math.hypot(n.x - top.x, n.z - top.z); if (d < CFG.near || d > CFG.reach || n.y > top.y + .4 || n.y < top.y - CFG.drop) continue;
      let gap = 30; for (const z of zs) if (Math.abs(z.pos.y - n.y) < 4) gap = Math.min(gap, Math.hypot(n.x - z.pos.x, n.z - z.pos.z));
      list.push({ n, gap, score: (gap < CFG.gap ? -20 : 0) + Math.min(gap, 12) * .5 - d * .35 - Math.abs(n.y - home.y) * .4 });
    }
    list.sort((a, b) => b.score - a.score);
    for (const s of list.slice(0, 40)) { const a = arc(top, s.n); if (a) return { x: s.n.x, y: s.n.y, z: s.n.z, gap: s.gap, ...a }; }
    return null;
  }
  function begin() {
    const c = I.c, here = { x: c.pos.x, y: c.pos.y, z: c.pos.z }; if (trail.length < 3) return false;
    let hi = 0; for (let i = 1; i < trail.length; i++) if (trail[i].y > trail[hi].y) hi = i;
    const home = trail[0]; let to = landing(trail[hi], home), from = hi;
    if (!to) from = 0; // 降りられる床が無い：踏み切った所まで線をそのまま戻る
    // 1 歩の動きは「上下 → 横」の順なので、板の角をまたいだ所をまっすぐ結ぶと、体が角に重なる（12/24）。そこだけ、動いた順に戻す（横 → 上下）。
    const back = trail.slice(from).reverse(), line = [here], len = [0];
    // よじ登りの途中は、本編が体を縁の角に 1〜3 cm 掛けて動かす。その点は飛ばして、角の外を回る（12/29）。回る道も掛かるときは、前と同じに点をたどる。
    const fits = p => I.oe(p.x, p.y + .03, p.z, .3, 1.7), corner = (a, p) => ({ x: p.x, y: a.y, z: p.z });
    for (let i = 0; i < back.length; i++) {
      const a = line[line.length - 1]; let p = back[i];
      if (!fits(p)) { let j = i + 1; while (j < back.length && j < i + 8 && !fits(back[j])) j++; const q = j < i + 8 && back[j], m = q && corner(a, q); if (q && fits(m) && clear(a, m) && clear(m, q)) { i = j; p = q; } }
      if (!clear(a, p)) line.push(corner(a, p)); line.push(p);
    }
    for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z));
    const total = len[len.length - 1] || 1, top = line[line.length - 1];
    const T = Math.max(CFG.pullMin, Math.min(CFG.pullMax, total / CFG.pull));
    // 綱の先：振り上がる点の上。見た目だけ（人の手の綱は、フック中の絵をそのまま使う）。
    fly = { t: 0, T, line, len, total, to, top, home, anchor: [top.x + (home.x - top.x) * .5, top.y + 4.5, top.z + (home.z - top.z) * .5], air: 0 };
    used++; I.c.invuln = Math.max(c.invuln, I.ceRef() + CFG.hang + T + (to?.T || 0) + CFG.guard);
    const stats = G()?.stats; if (stats) stats.fallSaves = (stats.fallSaves || 0) + 1;
    last = { t: I.z.t, from: here, to: to ? { x: to.x, y: to.y, z: to.z, gap: to.gap } : { ...home }, home: !to, seconds: +(CFG.hang + T + (to?.T || 0)).toFixed(2) };
    c.wallKey = null; c.ledge = null; c.ladder = null; c.h = 1.75; c.slideBuf = 0;
    I.Tt?.wall?.(); I.Tt?.swish?.(); I.rn('命綱で助かった · 1プレイに1回だけ');
    return true;
  }
  function put(x, y, z, dt) {
    const c = I.c, d = Math.max(dt, 1e-3);
    c.vel.set((x - c.pos.x) / d, (y - c.pos.y) / d, (z - c.pos.z) / d); c.pos.set(x, y, z); c.onGround = false;
  }
  function end(x, y, z) {
    const c = I.c; c.pos.set(x, y + .02, z); c.vel.set(0, -1, 0); c.state = 'normal'; c.hook = null; c.airT = 0; c.edgeJump = false; c.edgeOff = null; c.jumpBuf = 0;
    c.lastGround.set(x, y, z); fly = null; trail = [];
  }
  function stepFly(dt) {
    const c = I.c, f = fly; f.t += dt; c.jumpBuf = 0; c.hookPressed = false; c.hookPick = null; c.crouchPressed = false; c.airT = 0;
    if (f.t < CFG.hang) { c.state = 'hook'; c.hook = f.anchor; c.hookT = 0; put(c.pos.x, c.pos.y - 1.5 * dt, c.pos.z, dt); f.line[0] = { x: c.pos.x, y: c.pos.y, z: c.pos.z }; return; }
    const t = f.t - CFG.hang;
    if (t < f.T) {
      c.state = 'hook'; c.hook = f.anchor; c.hookT = 0;
      const s = smooth(t / f.T) * f.total; let i = 1; while (i < f.len.length - 1 && f.len[i] < s) i++;
      const a = f.line[i - 1], b = f.line[i], k = Math.min(1, Math.max(0, (s - f.len[i - 1]) / ((f.len[i] - f.len[i - 1]) || 1)));
      put(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, dt); return;
    }
    if (!f.to) return end(f.home.x, f.home.y, f.home.z);
    c.state = 'normal'; c.hook = null; const q = t - f.T;
    if (q >= f.to.T) return end(f.to.x, f.to.y, f.to.z);
    const k = q / f.to.T; put(f.top.x + (f.to.x - f.top.x) * k, f.top.y + f.to.up * q - .5 * I.U.gravity * q * q, f.top.z + (f.to.z - f.top.z) * k, dt);
  }
  function reset() { used = 0; fly = null; trail = []; lastT = I?.z.t || 0; }
  // 本編の人の動きの先頭から毎歩呼ばれる。true を返した歩は、本編の動きをしない。
  function step(dt) {
    if (!(I ||= window.__skyInternals)) return false;
    const c = I.c, t = I.z.t; if (t < lastT - .5) reset(); lastT = t;
    if (fly) { if (I.z.over || I.modeRef() !== 'play') { fly = null; return false; } stepFly(dt); return true; }
    if (c.onGround) { trail.length = 0; trail.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z }); return false; }
    if (used >= CFG.perRun || !(dt > 0)) return false;
    const p = trail[trail.length - 1];
    if (p && Math.hypot(c.pos.x - p.x, c.pos.y - p.y, c.pos.z - p.z) > 6) { trail.length = 0; } // 位置が飛んだ（戻された・別の仕掛け）
    if (!p || Math.hypot(c.pos.x - p.x, c.pos.y - p.y, c.pos.z - p.z) > .18) { trail.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z }); if (trail.length > CFG.trail) trail.splice(1, 1); }
    if (c.vel.y > -8 || c.pos.y > floorLine() - CFG.below || c.state !== 'normal' || window.skyParaglider?.holding?.() || window.skyBite?.locked || c.life <= 0 || !enabled()) return false;
    if (!begin()) return false; stepFly(dt); return true;
  }
  window.skyFallSave = { CFG, step, reset, enabled, floorLine, get flying() { return !!fly; }, get used() { return used; }, get last() { return last; } };
})();
