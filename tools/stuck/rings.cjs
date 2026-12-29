// 直した所（trap-spots.js）を通って一周できるようになった輪を、回り続けるだけの走者に 2 分走らせる（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 7 章）。
//   出口を足すと、その出口を通る輪が新しくできることがある。撃たない・かわさない・追手をよけない走者が 2 分持つ輪は、足した出口が「回るだけの安全地帯」になっている。
//   node tools/stuck/rings.cjs [出力.json]     PART=0/6（場所を分ける）・SEEDS=8・DIFF=normal・ONLY=alley,deck・PORT=8879・MAX=150（輪の長さの上限 m）
//   寺は PAGE=temple.html LIST=bench/data/temple-corner-rings.json（12/29、docs/TEMPLE_CORNERS_2026-12-29.md。MAIN=1 で前の形の往復）
//   RINGS='[["名前",[始まり],[通る点],…],…]' で、表の道ではなく書いた輪を測る（部屋・建物を足して、塊のまわりを回れるようになった所）
//   QUERY='&trap=0' を付けると、同じ 2 点の往復（前の町でいちばん短い道）を測る＝比べる元。
// 走者は経路の線を 6 m/s（登り 3 m/s）でなぞる：人より少し有利。噛みつき・先回り（campRush・loopRush・bigLap など）はふつうの夜のまま。
const fs = require('node:fs'), path = require('node:path'), { open } = require('../temple/harness.cjs'), E = process.env;
const [pi, pn] = (E.PART || '0/1').split('/').map(Number), SEEDS = +(E.SEEDS || 8), MAX = +(E.MAX || 150), ONLY = E.ONLY ? E.ONLY.split(',') : null, MAIN = E.MAIN === '1' || /trap=0/.test(E.QUERY || '');
const ROUTES = (E.RINGS ? JSON.parse(E.RINGS).map(([name, at, ...to]) => ({ id: 'ring', name, at, to })) : JSON.parse(fs.readFileSync(path.join(__dirname, '../..', E.LIST || 'bench/data/trap-spots.json')))).filter(r => !ONLY || ONLY.includes(r.id)).filter((_, i) => i % pn === pi);
const SETUP = () => { const g = __game, I = __skyInternals, c = g.P, K = g.keys, N = g.NAV.nodes, ED = g.NAV.E, out = new Float32Array(N.length), adj = N.map(() => []); ED.forEach((e, i) => adj[e.from].push(i)); const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
  for (const k in I.Tt) if (typeof I.Tt[k] === 'function') I.Tt[k] = () => {}; window.__hold = true;
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  const can = e => { const a = N[e.from], b = N[e.to]; return !((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || e.kind === 5 || Math.hypot(a.x - b.x, a.z - b.z) > 4.6); };
  const route = (from, to, ban) => { if (from < 0 || to < 0) return null; const cost = e => !can(e) || (ban && (ban.has(e.from) || ban.has(e.to))) ? Infinity : I.searchNav.cost(e); I.searchNav.field([to], cost, 400, out, null, null);
    let n = from, guard = 0; const p = [n]; while (n !== to && guard++ < 500) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = ED[ei]; if (cost(e) < Infinity && out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) return null; n = best; p.push(n); } return p; };
  const long = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(N[p[i]].x - N[p[i - 1]].x, N[p[i]].z - N[p[i - 1]].z); return s; };
  // 建物の中は、人がその回に 1 度入るまで追手に閉じている（indoor-access.js）＝道の値段も無限。輪の点に立ったことにしてから道を探す（12/29：前は、中央の建物の中の輪がぜんぶ「輪なし」になっていた）
  window.__ring = (r, main) => { for (const [x, y, z] of [r.at, ...r.to]) window.skyIndoorAccess?.observe({ x, y: y + .1, z }); const pts = [r.at, ...r.to].map(q => near(...q)), a = pts[0], b = pts[pts.length - 1]; let go = [a];
    if (main) { go = route(a, b); if (!go) return null; } else for (let i = 1; i < pts.length; i++) { const p = route(pts[i - 1], pts[i]); if (!p) return null; go.push(...p.slice(1)); }
    const far = (n, q) => Math.hypot(N[n].x - N[q].x, N[n].z - N[q].z) > 1.6, ban = main ? null : new Set(go.filter(n => far(n, a) && far(n, b))), back = route(b, a, ban); return back ? { nodes: [...go, ...back.slice(1)], go: long(go), back: long(back) } : null; };
  window.__run = (ring, k, dir) => { let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
    for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60); const P = (dir < 0 ? [...ring.nodes].reverse() : ring.nodes).map(n => N[n]); g.placeAt({ x: P[0].x, y: P[0].y + .02, z: P[0].z, yaw: 0 }); c.vel.set(0, 0, 0); let i = 1, laps = 0;
    for (let f = 0; f < 60 * 125 && !g.GAME.over; f++) { let left = 1 / 60; for (const q of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']) K[q] = false;
      while (left > 1e-6 && !window.skyBite?.locked) { const q = P[i], p = c.pos, h = Math.hypot(q.x - p.x, q.z - p.z), up = Math.max(0, q.y - p.y), T = Math.max(up > .5 ? h / 6 + up / 3 : h / 6, .001), s = Math.min(1, left / T);
        c.vel.set((q.x - p.x) / T, 0, (q.z - p.z) / T); p.set(p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s + (up > .5 ? .001 : 0), p.z + (q.z - p.z) * s); if (h > .01) c.yaw = Math.atan2(-(q.x - p.x || c.vel.x), -(q.z - p.z || c.vel.z)); c.onGround = true; c.state = 'normal'; c.h = 1.75; left -= T * s; if (s >= 1) { i++; if (i >= P.length) { i = 1; laps++; } } else break; }
      g.frameOnce(1 / 60); }
    const s = window.skyCampRush?.stats || {}; return [Math.round(g.GAME.t), laps, (s.waves || 0) + (s.returns || 0) + (s.loops || 0) + (s.bigLaps || s.bigs || 0)]; }; };
(async () => { const { page, close, errors } = await open({ page: E.PAGE || 'index.html', port: +(E.PORT || 8879), difficulty: E.DIFF || 'normal', query: '&manualFire=1' + (E.QUERY || '') }), all = []; await page.evaluate(SETUP);
  try { for (const r of ROUTES) { const ring = await page.evaluate(([r, m]) => __ring(r, m), [r, MAIN]), len = ring ? ring.go + ring.back : 0; if (!ring || len < 8 || len > MAX) { console.log(`${r.id}\t${r.name}\t輪なし${ring ? `（${len.toFixed(0)} m）` : ''}`); continue; }
      for (const dir of MAIN ? [1] : [1, -1]) { const L = []; for (let k = 0; k < SEEDS; k++) L.push(await page.evaluate(([ring, k, dir]) => __run(ring, k, dir), [ring, k, dir])); const t = L.map(q => q[0]).sort((a, b) => a - b), full = t.filter(v => v >= 119).length; all.push({ id: r.id, name: r.name, len, dir, runs: L });
        console.log(`${r.id}\t${r.name}\t${len.toFixed(0)} m（行き ${ring.go.toFixed(0)}・戻り ${ring.back.toFixed(0)}）${dir > 0 ? '' : ' 逆回り'}\t中央 ${t[t.length >> 1]} 秒\t2 分の回 ${full}/${SEEDS}\t周 ${L.map(q => q[1]).join(' ')}\t秒 ${L.map(q => q[0]).join(' ')}`); } }
    const n = all.reduce((s, q) => s + q.runs.length, 0), f = all.reduce((s, q) => s + q.runs.filter(v => v[0] >= 119).length, 0); console.log(`合計 ${all.length} 本・${n} 回・2 分の回 ${f}`); if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(all)); const err = errors.filter(e => !/404|Failed to load/.test(e)); if (err.length) console.log('エラー', err.slice(0, 3)); }
  finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
