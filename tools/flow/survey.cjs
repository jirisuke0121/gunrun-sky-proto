// 経路の「技」（登る・跳び移る・降りる）を場所ごとにまとめ、実ゲームの入力で 1 本ずつ試す。
//   node survey.cjs index.html out.json [count]
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const PAGE = process.argv[2] || 'index.html', OUT = process.argv[3] || 'survey.json', COUNT = process.argv[4] === 'count';
(async () => {
  const { page, close } = await open({ page: PAGE, port: 8920 + (PAGE[0] === 't' ? 1 : 0), difficulty: 'normal', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/lib.js' });
  const raw = await page.evaluate(() => {
    const g = __game, s = __skyInternals, W = window, r = v => Math.round(v * 100) / 100;
    const nodes = g.NAV.nodes.map(n => [r(n.x), r(n.y), r(n.z)]);
    const edges = g.NAV.E.filter(e => e.to != null && e.to >= 0).map(e => [e.from, e.to, e.kind, r(e.climb || 0), r(e.fall || 0), e.hang ? 1 : 0]);
    const boxes = s.jn.filter(b => !b.off && b.maxY - b.minY > .04 && b.maxY > -1).map(b => [r(b.minX), r(b.minY), r(b.minZ), r(b.maxX), r(b.maxY), r(b.maxZ), b.type || '', b.hidden ? 1 : 0]);
    const sp = [];
    for (const z of g.ZIPS || []) sp.push({ kind: 'zip', name: 'ジップ', a: z.a, b: z.b });
    for (const p of W.SKY_JUMP_PADS || []) sp.push({ kind: 'pad', name: '跳ね台', a: p.at, b: p.land });
    for (const h of g.HOOKS || []) sp.push({ kind: 'hook', name: 'フック', a: [h[0], h[1], h[2]] });
    for (const st of W.SKY_ROPE_STATIONS?.STATIONS || []) sp.push({ kind: 'rope', name: '綱 ' + st.id, a: [st.px, st.py, st.pz], b: st.land ? [st.px + st.dx * st.land.end, st.land.f, st.pz + st.dz * st.land.end] : null });
    for (const b of W.skyBlastBarrels?.barrels || []) sp.push({ kind: 'barrel', name: '爆風樽', a: [b.x, b.y + 1.1, b.z], b: b.land });
    const C = W.skyOldTownSwingCourse; if (C) for (const rt of C.routes || []) sp.push({ kind: 'bar', name: '鉄棒 ' + rt.name, a: rt.approach, b: rt.exit });
    const TT = W.SKY_TOWER_TUNNEL; if (TT) sp.push({ kind: 'tunnel', name: '塔の筒', a: [TT.XT + 2, TT.YT + .5, (TT.Z0 + TT.Z1) / 2], b: [-19, 6.4, (TT.Z0 + TT.Z1) / 2] });
    const D = W.SKY_WINDOW_DIVE; if (D) sp.push({ kind: 'dive', name: '窓破り', a: [(D.PAD.minX + D.PAD.maxX) / 2, D.PAD.y, (D.PAD.minZ + D.PAD.maxZ) / 2], b: [D.WINDOW.maxX + 1, 4, (D.WINDOW.minZ + D.WINDOW.maxZ) / 2] });
    let area = null; try { area = nodes.map(n => g.areaName(n[0], n[2], n[1])); } catch (e) { area = String(e); }
    return { nodes, edges, boxes, sp, area, ladders: (g.LADDERS || []).map(l => [l.x, l.y0, l.z, l.y1]) };
  });
  // 床のかたまり
  const { nodes, edges } = raw, P = nodes.map((_, i) => i), find = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  for (const [a, b, k] of edges) if (k <= 3 && Math.abs(nodes[a][1] - nodes[b][1]) <= .45) { const x = find(a), y = find(b); if (x !== y) P[x] = y; }
  const cOf = nodes.map((_, i) => find(i));
  // 技の辺 → 場所ごとの束（port）
  const ports = new Map();
  for (const [a, b, k, climb, fall, hang] of edges) { const A = nodes[a], B = nodes[b], dy = B[1] - A[1], len = Math.hypot(B[0] - A[0], B[2] - A[2]);
    let cls = null, pri = 0; if (k === 6) { cls = 'J'; pri = 0; } else if (k === 1 && dy > .45 && dy <= 3.26) cls = 'U'; else if ((k === 2 || k === 7) && dy < -.45) { cls = 'J'; pri = 1; } if (!cls || hang) continue;
    if (Math.max(A[1], B[1]) < 2) continue;                      // 地面どうしは見ない
    if (len < .5) continue;
    const dir = Math.round(Math.atan2(B[2] - A[2], B[0] - A[0]) / (Math.PI / 4));
    // 縁から跳ぶ物は「どの床の・どの辺りから・どの向きへ」でまとめる（跳び移りの辺を優先。行き先は物理が決める）
    const key = cls === 'J' ? (pri ? ['D', cOf[a], Math.round(A[0] / 12), Math.round(A[2] / 12), Math.round(Math.atan2(B[2] - A[2], B[0] - A[0]) / (Math.PI / 2))] : ['J', cOf[a], Math.round(A[0] / 9), Math.round(A[2] / 9), dir]).join(':') : ['U', cOf[a], cOf[b], Math.round((A[0] + B[0]) / 12), Math.round((A[2] + B[2]) / 12), dir >> 1].join(':');
    let p = ports.get(key); if (!p) ports.set(key, p = { cls, es: [] }); p.es.push([a, b, len, dy, pri]); }
  const list = [...ports.values()].map(p => { const mx = p.es.reduce((s, e) => s + nodes[e[0]][0], 0) / p.es.length, mz = p.es.reduce((s, e) => s + nodes[e[0]][2], 0) / p.es.length;
    const sorted = p.es.slice().sort((x, y) => (x[4] - y[4]) || (x[2] - y[2]) || (Math.hypot(nodes[x[0]][0] - mx, nodes[x[0]][2] - mz) - Math.hypot(nodes[y[0]][0] - mx, nodes[y[0]][2] - mz)));
    const e = sorted[0]; return { cls: p.cls, n: p.es.length, a: e[0], b: e[1], len: +e[2].toFixed(2), dy: +e[3].toFixed(2), leap: e[4] === 0 && p.cls === 'J' }; });
  const cnt = {}; for (const p of list) cnt[p.cls] = (cnt[p.cls] || 0) + 1; console.log(PAGE, 'nodes', nodes.length, 'ports', list.length, JSON.stringify(cnt), 'area', Array.isArray(raw.area) ? [...new Set(raw.area)].slice(0, 30).join('/') : raw.area);
  if (COUNT) { await close(); return; }
  const t0 = Date.now(); await close();
  let h = null, used = 0;
  const fresh = async () => { if (h) await Promise.race([h.close(), new Promise(r => setTimeout(r, 5000))]).catch(() => {}); require('child_process').spawnSync('pkill', ['-f', 'chrome-linux64']);
    h = await open({ page: PAGE, port: 8920 + (PAGE[0] === 't' ? 1 : 0) + Math.floor(Math.random() * 40), difficulty: 'normal', viewport: { width: 640, height: 360 } }); await h.page.addScriptTag({ path: __dirname + '/lib.js' }); used = 0; };
  const runChunk = (chunk, ms) => Promise.race([h.page.evaluate(chunk => chunk.map(p => { const N = __game.NAV.nodes; const t = F.trial(N[p.a], N[p.b], p.cls); let e = null; if (p.leap && t.ok) { const x = F.trial(N[p.a], N[p.b], p.cls, 'early'); e = { ok: x.ok, gim: x.gim, hit: x.hit, land: x.land, jumpAt: x.jumpAt }; } return { t, e }; }), chunk),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  await fresh();
  for (let k = 0; k < list.length; k += 10) { const chunk = list.slice(k, k + 10);
    if (used >= 150) await fresh();
    try { const res = await runChunk(chunk, 45000); res.forEach((r, j) => Object.assign(chunk[j], r)); used += 10; }
    catch (e) { console.log('chunk', k, String(e).slice(0, 80)); for (const p of chunk) { await fresh(); try { const [r] = await runChunk([p], 20000); Object.assign(p, r); } catch (e2) { p.crash = String(e2).slice(0, 60); console.log('  crash', JSON.stringify([p.cls, nodes[p.a], nodes[p.b]])); } } await fresh(); }
    if (k % 200 === 0) console.log(k, ((Date.now() - t0) / 1000 | 0) + 's'); }
  await h.close().catch(() => {});
  fs.writeFileSync(OUT, JSON.stringify({ page: PAGE, ...raw, cOf, ports: list }));
  console.log('done', list.length, ((Date.now() - t0) / 1000 | 0) + 's');
})().catch(e => { console.error(e); process.exit(1); });
