// 決め技の「押したのに出ない」を、押し方の側から測る（docs/GAP_TRICK_2026-12-24.md の 21 章）。
//   node tools/gap/presses.cjs [ページ=index.html]    N=400（でたらめな押しの数）  AUTO=1（自動ジャンプあり）
// (a) 旧市街だけ：実プレイのスマホの押し（tools/gap/data/presses-touch.json＝場所・向き・速さだけ）を、同じ所から同じ速さで押す
// (b) でたらめな床・向きへ走り、縁の 0〜4 m 手前のどこかで押す
// を、向きの許しと持ち越しなし（?gapTurn=0&gapEarly=0）→ それぞれだけ → 両方 で比べる。落ちた数・決めた所に着かなかった数・仕掛けに入る数が増えていないかを見る。
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const PAGE = process.argv[2] || 'index.html', N = +process.env.N || 400, AUTO = process.env.AUTO === '1' ? 1 : 0;
const RUN = ({ real, N }) => {
  const g = __game, I = __skyInternals, c = I.c, F = skyFlowVault, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.setMode('play'); g.SCR.off = g.PACE.off = g.MARK.off = true; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  let seed = 20261224; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), quiet = () => { for (const z of I.Jt) { z.dead = true; z.remove = true; } };
  const clean = () => { for (const k of Object.keys(g.keys)) g.keys[k] = false; skySwing.reset?.(); window.skyLedgeHang?.reset?.(); window.skyRopeSwing?.cancel?.(); F.reset(); c.life = 8; g.GAME.over = false; g.GAME.t = 20; quiet(); Object.assign(c, { state: 'normal', onGround: true, jumpBuf: 0, slideBuf: 0, hook: null, ledge: null, ladder: null, h: 1.75, coyote: .15 }); };
  const go = (x, y, z, yaw, v, wait) => {
    clean(); c.pos.set(x, y + .01, z); c.lastGround.copy(c.pos); const fx = -Math.sin(yaw), fz = -Math.cos(yaw), face = () => { c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; };
    c.vel.set(fx * v, 0, fz * v); g.keys.KeyW = true; const n0 = g.stats.gapTricks || 0, l0 = g.stats.leaps || 0, f0 = g.stats.falls || 0, e0 = F.counts.early, t0 = F.counts.turned, o = { trick: null, vault: false, fell: false, miss: 0, st: '', early: false, turned: false, delay: null, t: null };
    let pressed = -1, plan = null, k = 0;
    for (; k < 60 * 5; k++) {
      face(); quiet(); if (pressed < 0 && (wait === null || (c.pos.x - x) * fx + (c.pos.z - z) * fz >= wait)) { if (wait !== null && (!c.onGround || c.state !== 'normal')) return null; c.jumpBuf = I.U.jumpBuffer; pressed = k; }
      g.advance(1 / 60);
      if (!plan && (g.stats.gapTricks || 0) > n0) { plan = F.last; o.trick = plan.kind; o.delay = k - pressed; }
      if ((g.stats.leaps || 0) > l0) o.vault = true; if ((g.stats.falls || 0) > f0 || c.pos.y < -20) { o.fell = true; break; }
      if (pressed >= 0 && k > pressed + 4 && !F.held && c.onGround && c.state === 'normal') { o.t = k - pressed; break; }
      if (/swing|zip|hang|rope|wallrun|hook|ladder/.test(c.state)) { o.st = c.state; break; }
      if (pressed < 0 && k > 200) return null;
    }
    if (plan && !o.fell && !o.st) o.miss = Math.hypot(c.pos.x - plan.to.x, c.pos.z - plan.to.z) > .9 || Math.abs(c.pos.y - plan.to.y) > .4 ? 1 : 0;
    o.early = F.counts.early > e0; o.turned = F.counts.turned > t0; o.end = [c.pos.x, c.pos.y, c.pos.z].map(q => +q.toFixed(1)); return o;
  };
  const out = { real: real.map(([x, y, z, yaw, v]) => go(x, y, z, yaw, v, null)), rand: [] };
  const nodes = g.NAV.nodes.filter(n => n.y > 1 && I.oe(n.x, n.y + .05, n.z, .3, 3));
  const floor = (x, z, y) => F.world.top(x, z, y - .35, y + .3) !== null;
  for (let tries = 0; out.rand.length < N && tries < N * 60; tries++) {
    const n = nodes[Math.floor(rnd() * nodes.length)], yaw = rnd() * Math.PI * 2, u = rnd(), fx = -Math.sin(yaw), fz = -Math.cos(yaw); let lip = 0; for (let s = .2; s < 7; s += .1) if (!floor(n.x + fx * s, n.z + fz * s, n.y)) { lip = s; break; } if (lip < 2.5) continue;
    let wall = false; for (let s = .3; s < lip; s += .3) if (!I.oe(n.x + fx * s, n.y + .4, n.z + fz * s, .3, 1.3)) wall = true; if (wall) continue;
    out.rand.push({ key: [n.x, +n.y.toFixed(1), n.z, +yaw.toFixed(2)].join(' '), before: +Math.min(4, lip - .3).toFixed(2) * u, r: go(n.x, n.y, n.z, yaw, 6, Math.max(0, lip - Math.min(4, lip - .3) * u)) });
  }
  return out;
};
(async () => {
  const real = PAGE === 'index.html' ? JSON.parse(fs.readFileSync(path.join(__dirname, 'data/presses-touch.json'))) : [], all = {};
  let port = +process.env.PORT || 8940;
  for (const [name, q] of [['前', '&gapTurn=0&gapEarly=0'], ['向きだけ', '&gapEarly=0'], ['持ち越しだけ', '&gapTurn=0'], ['両方', '']]) {
    const { page, close } = await open({ page: PAGE, port: port++, difficulty: 'normal', query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0&fallSave=0&autoDodge=0&autoJump=' + AUTO + q });
    const o = all[name] = await page.evaluate(RUN, { real, N }); await close();
    const sum = (rows, label) => { rows = rows.filter(Boolean); const n = f => rows.filter(f).length, d = rows.filter(r => r.early).map(r => r.delay).sort((a, b) => a - b); console.log(name.padEnd(8), label, rows.length + ' 回', '決め技', n(r => r.trick), '（向きを曲げた', n(r => r.trick && r.turned), '・持ち越し', n(r => r.trick && r.early) + '）乗り越え', n(r => r.vault), '落下', n(r => r.fell), '技で落下', n(r => r.trick && r.fell), 'ずれ', n(r => r.miss), '仕掛け', n(r => r.st), d.length ? '待ち（コマ）中央 ' + d[d.length >> 1] + ' 最長 ' + d[d.length - 1] : ''); };
    if (real.length) sum(o.real, '実プレイの押し'); sum(o.rand.map(q => q.r), 'でたらめ');
  }
  const A = all['前'].rand, B = all['両方'].rand, m = new Map(A.map(r => [r.key, r.r])); let worse = 0, better = 0, lost = 0;
  for (const b of B) { const a = m.get(b.key); if (!a || !b.r) continue; if (b.r.fell && !a.fell) { worse++; console.log('  新しく落ちた', b.key, b.before.toFixed(2), JSON.stringify(b.r), '前', JSON.stringify(a)); } if (!b.r.fell && a.fell) better++; if (a.st && !b.r.st) { lost++; console.log('  仕掛けに入らなくなった', b.key, a.st, JSON.stringify(b.r)); } }
  console.log('前と比べて 新しく落ちた', worse, '落ちなくなった', better, '仕掛けに入らなくなった', lost);
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(all));
})().catch(e => { console.error(e); process.exit(1); });
