// 床の角・階段・坂で、倒している向きへ進めるか（docs/TRAP_SPOTS_2026-12-29.md 12-3）。縁の処理（edge-assist.js）・段の決まり（corner-slip.js）を直したら、前の版と比べる。
//   node tools/stuck/edges.cjs <出力.json> corners|stairs     ROOT=<前の版>・PAGE=temple.html・STEP=5（点を間引く）・V=9.4（放す速さ。既定は走りの 6。DASH の輪・決め技の後の 7.8 までは、その速さが続く。9.4 は滑り台・フックの後で、すぐ走りの速さへ戻る）・PART=0/3（分けて並べて回す。SNAG_PORT も変える）
//   node tools/stuck/edges.cjs cmp <前.json,…> <今.json,…>    同じ点・同じ向きの走りどうしを比べる
// corners：床の 4 つの角のそば（1.2 m × 0.5 m 内側）から 12 向き。stairs：段のそばの経路の点から、x・z の向き ±6°。どちらも走りの速さで放し、1.1 秒倒し続ける。
// 数える物：倒した向きへ進んだ m・止まったコマ・倒している向きと逆へ走らされたコマ・落ちた深さ。
const fs = require('fs'), [,, a1, a2, a3] = process.argv;
const line = (name, r) => console.log(name, '走り', r.length, '・進んだ m', (r.reduce((n, q) => n + q[6], 0) / r.length).toFixed(3), '・5 コマ以上止まった', r.filter(q => q[4] >= 5).length, '・逆へ走らされた', r.filter(q => q[8]).length, '・3 m より下', r.filter(q => q[7] < -3).length, '・奈落', r.filter(q => q[7] < -12).length);
if (a1 === 'cmp') {
  const load = list => new Map(list.split(',').flatMap(f => JSON.parse(fs.readFileSync(f, 'utf8'))).map(q => [q.slice(0, 4).join(), q])), A = load(a2), B = load(a3), K = [...A.keys()].filter(k => B.has(k));
  line('前', K.map(k => A.get(k))); line('今', K.map(k => B.get(k)));
  const worse = K.filter(k => B.get(k)[6] < A.get(k)[6] - .8), better = K.filter(k => B.get(k)[6] > A.get(k)[6] + .8), stop = K.filter(k => B.get(k)[4] >= A.get(k)[4] + 5 && B.get(k)[6] < A.get(k)[6] - .3);
  console.log('0.8 m より遠くへ', better.length, '・0.8 m より手前で', worse.length, '・新しく止まる', stop.length); for (const k of stop.slice(0, 12)) console.log('  ', k, '前', A.get(k).slice(4, 8).join(), '→ 今', B.get(k).slice(4, 8).join());
} else (async () => {
  const { open } = require('./probe.cjs'), { chromium } = require('playwright'), { browser, server, page } = await open(chromium, '&bigLap=0&pack=0&paraglider=0');
  try {
    const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
    const r = await page.evaluate(({ mode, part, parts, step, V }) => {
      const g = __game, s = __skyInternals, c = g.P, dt = 1 / 60, r2 = v => Math.round(v * 100) / 100, spots = [], seen = new Set(), key = (k, t) => dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true }));
      if (mode === 'stairs') { const N = g.NAV.nodes; for (const n of N) if (N.some(m => { const h = Math.abs(m.y - n.y); return h > .15 && h < 2.4 && Math.abs(m.x - n.x) < 2.3 && Math.abs(m.z - n.z) < 2.3 && Math.hypot(m.x - n.x, m.z - n.z) < 2.3; })) spots.push([n.x, n.y, n.z]); }
      else for (const b of s.jn) { if (b.off || b.solid === false || b.maxY < -1 || b.maxX - b.minX < .8 || b.maxZ - b.minZ < .8) continue;
        for (const [cx, cz, sx, sz] of [[b.minX, b.minZ, 1, 1], [b.maxX, b.minZ, -1, 1], [b.minX, b.maxZ, 1, -1], [b.maxX, b.maxZ, -1, -1]]) for (const [p, q] of [[1.2, .5], [.5, 1.2]]) { const x = cx + sx * p, z = cz + sz * q, y = b.maxY, k = [x, y, z].map(v => v.toFixed(1)).join(); if (seen.has(k)) continue; seen.add(k); if (x > b.minX + .3 && x < b.maxX - .3 && z > b.minZ + .3 && z < b.maxZ - .3 && s.oe(x, y + .02, z, c.r, c.h)) spots.push([x, y, z]); } }
      const degs = mode === 'stairs' ? [0, 90, 180, 270].flatMap(q => [q, q + 6, q - 6]) : [...Array(12)].map((_, i) => i * 30 + 7), out = []; g.debug.renderer.render = g.debug.renderer.clear = () => {};
      if (V > 6 && V <= 7.8) { const D = window.skyDash, f = D.speed; D.speed = (base, sprinting = true) => Math.max(f(base, sprinting), sprinting ? V : 0); }
      for (const [x, y, z] of spots.filter((_, i) => i % step === 0).filter((_, i) => i % parts === part)) for (const deg of degs) {
        const yaw = deg * Math.PI / 180, hx = -Math.sin(yaw), hz = -Math.cos(yaw); if (!s.oe(x, y + .05, z, c.r, c.h - .05)) continue;
        __put(x, y + .02, z, yaw); for (let i = 0; i < 8 && !c.onGround; i++) g.advance(dt); if (!c.onGround) continue; c.vel.set(hx * V, 0, hz * V); key('KeyW', 'keydown'); g.GAME.t = 70;
        let still = 0, run = 0, most = 0, low = 0, back = 0; const X = c.pos.x, Y = c.pos.y, Z = c.pos.z;
        for (let k = 0; k < 66 && c.pos.y > -9; k++) { __clear(); c.yaw = yaw; g.advance(dt); const v = Math.hypot(c.vel.x, c.vel.z); low = Math.min(low, c.pos.y - Y); if (!c.onGround || c.state !== 'normal') { run = 0; continue; } if (v < .5) { still++; most = Math.max(most, ++run); } else run = 0; if (v > 1.5 && c.vel.x * hx + c.vel.z * hz < -.3 * v) back++; }
        key('KeyW', 'keyup'); out.push([r2(x), r2(y), r2(z), deg, most, still, r2((c.pos.x - X) * hx + (c.pos.z - Z) * hz), r2(low), back]);
      }
      return out;
    }, { mode: a2 || 'corners', part, parts, step: +(process.env.STEP || 1), V: +(process.env.V || 6) });
    fs.writeFileSync(a1 || 'edges.json', JSON.stringify(r)); line(process.env.PAGE || 'index.html', r);
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
