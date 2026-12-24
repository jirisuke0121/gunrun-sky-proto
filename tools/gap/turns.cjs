// 決め技が「曲がりながらの押し」でどちらへ出るかを測る（docs/GAP_TRICK_2026-12-24.md の 22 章）。
//   node tools/gap/turns.cjs [ページ=index.html]    N=400（でたらめな押しの数）  AUTO=1（自動ジャンプあり）  ROOT=<前の版のフォルダ>  SHOW=1（1 回ずつ）
// (a) 旧市街だけ：実プレイのスマホの押しのうち、0.25 秒前に走っていた向きと、押した後に進んだ向きが 25° より違う 98 回（tools/gap/data/turns-touch.json）。
//     [x, y, z（dm）, 前の向き, 押した時の向き, 押した後に進んだ向き（度。視点の向きと同じ数え方）, 押すまでの 0.28 秒で動いた x, z（dm）]
// (b) でたらめな床から走り、縁の手前で 20〜90° 曲げた 0〜0.2 秒後に押す
// を、向きを見ない（?gapWish=0）・今の決まり・決め技なし で比べる。見るのは、倒した向きから 30° より外れて飛んだ数と、ふつうのジャンプなら落ちないのに落ちた数。
const path = require('node:path'), fs = require('node:fs'), ROOT = process.env.ROOT || path.join(__dirname, '../..'), { open } = require(ROOT + '/tools/temple/harness.cjs');
const PAGE = process.argv[2] || 'index.html', N = +process.env.N || 400, AUTO = process.env.AUTO === '1' ? 1 : 0;
const RUN = ({ real, N }) => {
  const g = __game, I = __skyInternals, c = I.c, F = skyFlowVault, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.setMode('play'); g.SCR.off = g.PACE.off = g.MARK.off = true; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  let seed = 20261225; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), R = Math.PI / 180, diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) / R;
  const quiet = () => { for (const z of I.Jt) { z.dead = true; z.remove = true; } }, face = yaw => { c.yaw = yaw; if (window.skyFollowCamera?.view) skyFollowCamera.view.yaw = yaw; };
  const clean = () => { for (const k of Object.keys(g.keys)) g.keys[k] = false; skySwing.reset?.(); window.skyLedgeHang?.reset?.(); window.skyRopeSwing?.cancel?.(); F.reset(); c.life = 8; g.GAME.over = false; g.GAME.t = 20; quiet(); Object.assign(c, { state: 'normal', onGround: true, jumpBuf: 0, slideBuf: 0, hook: null, ledge: null, ladder: null, h: 1.75, coyote: .15 }); };
  // (x,y,z) から yaw0 の向きへ frames コマ走り、最後の flick コマは yaw1 へ倒してから押す。on：決め技あり
  const go = ({ x, y, z, yaw0, yaw1, sp, frames, flick }, press = true, on = true) => {
    clean(); F.enabled = on; const top = F.world.top(x, z, y - 1.2, y + 1); if (top === null) return null;
    c.pos.set(x, top + .01, z); c.lastGround.copy(c.pos); face(yaw0); c.vel.set(-Math.sin(yaw0) * sp, 0, -Math.cos(yaw0) * sp); g.keys.KeyW = true;
    for (let k = 0; k < frames; k++) { face(k < frames - flick ? yaw0 : yaw1); quiet(); g.advance(1 / 60); if (!c.onGround || c.state !== 'normal') return null; }
    const dir = Math.atan2(-c.vel.x, -c.vel.z), at = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)); if (!press) return { dir };
    const n0 = g.stats.gapTricks || 0, f0 = g.stats.falls || 0; let plan = null, fell = false, st = ''; c.jumpBuf = I.U.jumpBuffer || .15;
    for (let i = 0; i < 60 * 4; i++) { face(yaw1); quiet(); g.advance(1 / 60);
      if (!plan && (g.stats.gapTricks || 0) > n0) { const L = F.last; plan = { kind: L.kind, off: Math.round(diff(Math.atan2(-(L.to.x - L.from.x), -(L.to.z - L.from.z)), yaw1)), to: [L.to.x, L.to.y, L.to.z].map(v => +v.toFixed(1)) }; }
      if ((g.stats.falls || 0) > f0 || c.pos.y < -20) { fell = true; break; } if (/swing|zip|hang|rope|wallrun|hook|ladder/.test(c.state)) { st = c.state; break; } if (i > 6 && !F.held && c.onGround && c.state === 'normal') break; }
    F.enabled = true; return { plan, fell, st, at, end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) };
  };
  const out = { real: [], rand: [] };
  for (const [x, y, z, old, now, aft, dx, dz] of real) {   // 押した時の向きが記録に一番近くなる「倒し始め」を探してから押す
    const q = { x: (x - dx) / 10, y: y / 10, z: (z - dz) / 10, yaw0: old * R, yaw1: aft * R, sp: Math.min(6, Math.max(4.5, Math.hypot(dx, dz) / 2.78)), frames: 17 }; let best = null;
    for (let flick = 0; flick <= 15; flick++) { const o = go({ ...q, flick }, false); if (!o) continue; const e = diff(o.dir, now * R); if (!best || e < best.e - .5) best = { e, flick }; }
    if (!best) continue; const a = go({ ...q, flick: best.flick }), b = go({ ...q, flick: best.flick }, true, false); if (a && b) out.real.push({ key: [x, y, z].join(' '), a, b });
  }
  const nodes = g.NAV.nodes.filter(n => n.y > 1 && I.oe(n.x, n.y + .05, n.z, .3, 3)), floor = (x, z, y) => F.world.top(x, z, y - .35, y + .3) !== null;
  for (let tries = 0; out.rand.length < N && tries < N * 60; tries++) {
    const n = nodes[Math.floor(rnd() * nodes.length)], yaw1 = rnd() * Math.PI * 2, bend = (20 + rnd() * 70) * (rnd() < .5 ? -1 : 1) * R, yaw0 = yaw1 + bend, flick = Math.round(rnd() * 12), lead = rnd() * 2.6, fx = -Math.sin(yaw1), fz = -Math.cos(yaw1);
    let lip = 0; for (let s = .2; s < 6; s += .1) if (!floor(n.x + fx * s, n.z + fz * s, n.y)) { lip = s; break; } if (lip < 1.2) continue;
    const s1 = Math.max(0, lip - lead), px = n.x + fx * s1, pz = n.z + fz * s1, x = px + Math.sin(yaw0) * 1.7, z = pz + Math.cos(yaw0) * 1.7;   // 押す所の 1.7 m 手前から、曲がる前の向きで走り込む
    if (!floor(x, z, n.y)) continue; const q = { x, y: n.y, z, yaw0, yaw1, sp: 6, frames: 17, flick }, a = go(q), b = a && go(q, true, false); if (a && b) out.rand.push({ key: [n.x, +n.y.toFixed(1), n.z, +(yaw1 / R).toFixed(0), +(bend / R).toFixed(0), flick, +lead.toFixed(2)].join(' '), a, b });
  }
  return out;
};
module.exports = { RUN };   // bench/gap-trick-browser.cjs も同じ押しで見る
if (require.main === module) (async () => {
  const real = PAGE === 'index.html' ? JSON.parse(fs.readFileSync(path.join(__dirname, 'data/turns-touch.json'))) : []; let port = +process.env.PORT || 8936, bad = 0; const keep = {};
  for (const [name, q] of [['向きを見ない', '&gapWish=0'], ['今の決まり', '']]) {
    const { page, close } = await open({ page: PAGE, port: port++, difficulty: 'normal', query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0&fallSave=0&autoDodge=0&autoJump=' + AUTO + q });
    const o = keep[name] = await page.evaluate(RUN, { real, N }); await close();
    for (const [label, rows] of [['実プレイの曲がる押し', o.real], ['でたらめな曲がる押し', o.rand]]) {
      if (!rows.length) continue; const t = rows.filter(r => r.a.plan), off = t.map(r => r.a.plan.off).sort((a, b) => a - b), worse = rows.filter(r => r.a.fell && !r.b.fell), n = f => rows.filter(f).length;
      console.log(`${name.padEnd(8)} ${label} ${rows.length} 回：決め技 ${t.length}・倒した向きから 30° より外れた ${off.filter(v => v > 30).length}（最大 ${off.at(-1) ?? 0}°）・落下 ${n(r => r.a.fell)}（決め技なしなら ${n(r => r.b.fell)}・新しく落ちた ${worse.length}）・仕掛け ${n(r => r.a.st)}（${n(r => r.b.st)}）`);
      if (name === '今の決まり') { bad += off.filter(v => v > 36).length + worse.length; for (const r of worse) console.log('  新しく落ちた', r.key, JSON.stringify(r.a), 'ふつう', JSON.stringify(r.b.end)); }
      if (process.env.SHOW === '1') for (const r of t.sort((a, b) => b.a.plan.off - a.a.plan.off).slice(0, 25)) console.log(`   ${String(r.a.plan.off).padStart(3)}° ${r.a.plan.kind.padEnd(9)} (${r.a.at}) → (${r.a.plan.to})${r.a.fell ? ' 落ちた' : ''}  ふつう → (${r.b.end})${r.b.fell ? ' 落ちた' : ''}${r.b.st ? ' ' + r.b.st : ''}`);
    }
  }
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(keep)); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
