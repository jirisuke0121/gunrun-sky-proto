// 人は歩いて数歩で行けるのに、追手だけ大回りする所を、町ぜんたいから探す（2026-12-30、docs/OPEN_WAYS_2026-12-29.md の 8 章）。
//   経路の点は 1 m おきの整数の座標にあり、段の浅い階段では「点が段の継ぎ目に当たって無い」ことがある。続けて 2 つ無いと、階段の下と上がつながらず、
//   下にいる追手は階段を登らずに町を回って、上から降りて来る（南の階段で 20 秒。人から見ると、後ろの追手が消えて、前から来る）。
//   node tools/stuck/lost-stairs.cjs [出力.json]     PAGE=temple.html・ROOT=<前の版>・QUERY='&ways=0'・FAR=20（これより遠回りなら出す）・REACH=5（人が歩く長さ m）・PORT=…
//   人の歩き：0.25 m おきに、1 歩 0.42 m までの上り下り・体（半分 0.32 m・高さ 1.7 m）が入る所だけ。
const fs = require('node:fs'), path = require('node:path'), E = process.env, { open } = require(path.join(path.resolve(E.ROOT || path.join(__dirname, '../..')), 'tools/temple/harness.cjs'));
(async () => { const { page, close } = await open({ page: E.PAGE || 'index.html', port: +(E.PORT || 8993), difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' + (E.QUERY || '') });
  try { const r = await page.evaluate(([FAR, REACH]) => { window.__hold = true; const g = __game, I = __skyInternals, N = g.NAV.nodes, ED = g.NAV.E, top = (x, z, lo, hi) => skyFlowVault.world.top(x, z, lo, hi), fits = (x, y, z) => I.oe(x, y + .43, z, .318, 1.27), S = .25;
      // 追手の道のり：点ごとに、近い所だけを広げる（FAR + REACH まで）
      const out = N.map(() => []); ED.forEach(e => out[e.from].push([e.to, e.cost ?? e.len ?? Math.hypot(N[e.from].x - N[e.to].x, N[e.from].y - N[e.to].y, N[e.from].z - N[e.to].z)]));
      const nav = (a, want) => { const D = new Map([[a, 0]]), q = [[0, a]]; let left = want.size; while (q.length && left) { let k = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[k][0]) k = i; const [d, n] = q.splice(k, 1)[0]; if (d > D.get(n)) continue; if (want.has(n)) left--; if (d > FAR + REACH) break; for (const [m, w] of out[n]) { const v = d + Math.hypot(N[n].x - N[m].x, N[n].y - N[m].y, N[n].z - N[m].z); if (v < (D.get(m) ?? 1e9)) { D.set(m, v); q.push([v, m]); } } } return D; };
      const byCell = new Map(); for (const n of N) { const k = n.x + ',' + n.z; (byCell.get(k) || byCell.set(k, []).get(k)).push(n); }
      const memo = new Map(), step = (i, j, y) => { const k = i + ',' + j + ',' + Math.round(y * 50); if (memo.has(k)) return memo.get(k); const x = i * S, z = j * S; let t = top(x, z, y - .42, y + .42); if (t !== null && !fits(x, t, z)) t = null; memo.set(k, t); return t; };
      const bad = []; for (const n of N) { const i0 = Math.round(n.x / S), j0 = Math.round(n.z / S), seen = new Map([[i0 + ',' + j0, n.y]]), q = [[i0, j0, n.y, 0]], reach = new Map();
        for (let h = 0; h < q.length; h++) { const [i, j, y, d] = q[h]; if (d >= REACH) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + ',' + (j + b); if (seen.has(k)) continue; const t = step(i + a, j + b, y); if (t === null) continue; seen.set(k, t); q.push([i + a, j + b, t, d + S]); if ((i + a) % 4 === 0 && (j + b) % 4 === 0) for (const m of byCell.get((i + a) / 4 + ',' + (j + b) / 4) || []) if (Math.abs(m.y - t) < .3 && m !== n) reach.set(m.id, d + S); } }
        if (!reach.size) continue; const D = nav(n.id, reach); for (const [m, d] of reach) if ((D.get(m) ?? 1e9) - d > FAR) bad.push([[n.x, n.y, n.z], [N[m].x, N[m].y, N[m].z], d]); }
      return bad.map(b => [b[0].map(v => +v.toFixed(2)), b[1].map(v => +v.toFixed(2)), b[2]]); }, [+(E.FAR || 20), +(E.REACH || 5)]);
    if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(r)); const G = []; for (const b of r) { const m = b[0].map((v, i) => (v + b[1][i]) / 2), h = G.find(h => Math.hypot(h.m[0] - m[0], h.m[1] - m[1], h.m[2] - m[2]) < 6); if (h) { h.n++; if (b[2] < h.b[2]) h.b = b; } else G.push({ m, n: 1, b }); }
    console.log(`人は ${E.REACH || 5} m 以内を歩いて行けるのに、追手は ${E.FAR || 20} m より遠回り：${r.length} 組・${G.length} か所`); for (const h of G.sort((a, b) => b.n - a.n)) console.log(`  (${h.b[0].join(', ')}) → (${h.b[1].join(', ')}) 人 ${h.b[2]} m・${h.n} 組`); }
  finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
