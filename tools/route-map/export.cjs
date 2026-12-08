// 旧市街の「人が通れるつながり」を立体の図にするためのデータを書き出す（tools/route-map/index.html が読む）。
//   node tools/route-map/export.cjs [クエリ] [出力.json]      例：node tools/route-map/export.cjs '' tools/route-map/data-default.json
//                                                                  node tools/route-map/export.cjs '&street=1' tools/route-map/data-street.json
// 元にするのは追手の経路データ（__game.NAV：1 m 格子の足場点と、点どうしの動き）。
//   動きの種類：0 歩く・1 よじ登る（高さ climb）・2 段を降りる・3 くぐる・5 はしご・6 跳び移る・7 跳び降りる（落ちる高さ fall）
//   人がよじ登れるのは 3.25 m まで（enhancements.js・寺の MAX_UP と同じ）、追手は 3.6 m まで。3.25〜3.6 m は「追手だけ」として分ける。
// 床のかたまり：歩いて（段差 0.45 m 以下）行き来できる点をまとめた物。かたまりどうしのつながりを種類ごとに 1 本へまとめる。
// 仕掛け（ジップ・跳ね台・綱・鉄棒・窓破り・フック・爆風樽）は、ゲームの一覧から位置だけ取る（人だけが使える物）。
const fs = require('fs'), path = require('path');
const { open } = require(path.join(__dirname, '../temple/harness.cjs'));
const query = process.argv[2] ?? '', out = process.argv[3] || path.join(__dirname, 'data-default.json');
const HUMAN_CLIMB = 3.25, STEP = .45;
(async () => {
  const { page, close } = await open({ page: process.env.PAGE || 'index.html', query, port: 8967, difficulty: 'normal' });
  const raw = await page.evaluate(() => {
    const g = __game, s = __skyInternals, r = v => Math.round(v * 100) / 100;
    const nodes = g.NAV.nodes.map(n => [r(n.x), r(n.y), r(n.z)]);
    const edges = g.NAV.E.filter(e => e.to != null && e.to >= 0).map(e => [e.from, e.to, e.kind, r(e.climb || 0), r(e.fall || 0)]);
    const boxes = s.jn.filter(b => !b.off && b.maxY - b.minY > .04 && b.maxY > -1).map(b => [r(b.minX), r(Math.max(b.minY, -3)), r(b.minZ), r(b.maxX), r(b.maxY), r(b.maxZ), b.type || '', b.hidden ? 1 : 0, b.tint != null ? b.tint : -1]);
    const W = window, sp = [];
    for (const z of g.ZIPS || []) sp.push({ kind: 'zip', name: 'ジップ', a: z.a, b: z.b });
    for (const p of W.SKY_JUMP_PADS || []) sp.push({ kind: 'pad', name: '跳ね台 ' + (p.name || ''), a: p.at, b: p.land });
    for (const h of g.HOOKS || []) sp.push({ kind: 'hook', name: 'フックの的', a: h });
    for (const st of W.SKY_ROPE_STATIONS?.STATIONS || []) sp.push({ kind: 'rope', name: '振り子の綱 ' + st.id, a: [st.px, st.py, st.pz], b: [st.px + st.dx * st.land.end, st.land.f, st.pz + st.dz * st.land.end] });
    const D = W.SKY_WINDOW_DIVE; if (D) sp.push({ kind: 'dive', name: '窓破り', a: [(D.PAD.minX + D.PAD.maxX) / 2, D.PAD.y, (D.PAD.minZ + D.PAD.maxZ) / 2], b: [D.WINDOW.maxX + 1, 4, (D.WINDOW.minZ + D.WINDOW.maxZ) / 2] });
    for (const b of W.skyBlastBarrels?.barrels || []) sp.push({ kind: 'barrel', name: '爆風樽 ' + b.id, a: [b.x, b.y + 1.1, b.z], b: b.land });
    for (const l of g.LADDERS || []) sp.push({ kind: 'ladderMark', name: 'はしご', a: [l.x, l.y0, l.z], b: [l.x, l.y1, l.z] });
    // 鉄棒：入口（approach）→ 鉄棒 → 着地（exit）。鉄棒の位置は線の途中の点（via）
    const C = W.skyOldTownSwingCourse; if (C) for (const rt of C.routes || []) { const bars = (C.bars || []).filter(b => b.route === rt.id || (rt.sharedBars || []).includes(b.id)).map(b => b.at);
      sp.push({ kind: 'bar', name: '鉄棒 ' + rt.name, a: rt.approach, b: rt.exit, via: bars }); }
    // 壁走り：壁沿いの近道（走る向きに 8 m。リング西壁は run の範囲）
    for (const w of window.__skyWallRunRoutes || []) { const len = w.run ? Math.abs(w.run[1] - w.at[2]) : 8; sp.push({ kind: 'wallrun', name: '壁走り ' + w.name, a: [w.at[0], 1.9, w.at[2]], b: [w.at[0] + w.direction[0] * len, 1.9, w.at[2] + w.direction[1] * len] }); }
    // 塔の筒：東の斜面を滑り降りて入る → 屋上の穴から打ち上がって西へ（着地は tower-tunnel.js の説明の「x≈-19」。おおよそ）
    const TT = W.SKY_TOWER_TUNNEL; if (TT) sp.push({ kind: 'tunnel', name: '塔の筒（打ち上げ）', a: [TT.XT + 2, TT.YT + .5, (TT.Z0 + TT.Z1) / 2], b: [-19, 6.4, (TT.Z0 + TT.Z1) / 2], via: [[(TT.HOLE_E + TT.HOLE_W) / 2, 23, (TT.Z0 + TT.Z1) / 2]] });
    for (const p of W.skyJumpPickups?.pickups || []) sp.push({ kind: 'jumpgun', name: 'ジャンプガン（拾う所）', a: p.position });
    return { nodes, edges, boxes, sp, query: location.search };
  });
  await close();
  // --- 床のかたまり ---
  const { nodes, edges } = raw, P = nodes.map((_, i) => i), find = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  for (const [a, b, k] of edges) if ((k === 0 || k === 3 || k === 1 || k === 2) && Math.abs(nodes[a][1] - nodes[b][1]) <= STEP && (k !== 1 || true)) { const x = find(a), y = find(b); if (x !== y) P[x] = y; }
  const compOf = nodes.map((_, i) => find(i)), ids = new Map(); const comps = [];
  nodes.forEach((n, i) => { const c = compOf[i]; if (!ids.has(c)) { ids.set(c, comps.length); comps.push({ id: comps.length, nodes: [] }); } comps[ids.get(c)].nodes.push(i); });
  const cOf = compOf.map(c => ids.get(c));
  for (const c of comps) { const ys = c.nodes.map(i => nodes[i][1]).sort((a, b) => a - b); c.size = c.nodes.length; c.y = ys[ys.length >> 1]; c.y0 = ys[0]; c.y1 = ys[ys.length - 1];
    c.cx = c.nodes.reduce((s, i) => s + nodes[i][0], 0) / c.size; c.cz = c.nodes.reduce((s, i) => s + nodes[i][2], 0) / c.size; }
  const ground = comps.filter(c => c.nodes.some(i => Math.abs(nodes[i][1]) < .2)).sort((a, b) => b.size - a.size)[0];
  // --- つながり（かたまりどうし。種類ごとに 1 本） ---
  const type = (a, b, k, climb, fall) => { const dy = nodes[b][1] - nodes[a][1];
    if (k === 5) return 'ladder'; if (k === 6) return 'leap'; if (k === 7) return 'drop';
    if (k === 1) return dy > HUMAN_CLIMB + .01 ? 'climbZ' : 'climb'; if (k === 2) return 'down'; return dy > 0 ? 'climb' : 'down'; };
  const links = new Map();
  for (const [a, b, k, climb, fall] of edges) { const ca = cOf[a], cb = cOf[b]; if (ca === cb) continue; const t = type(a, b, k, climb, fall), key = ca + '>' + cb + ':' + t;
    let l = links.get(key); if (!l) links.set(key, l = { from: ca, to: cb, type: t, n: 0, a: [0, 0, 0], b: [0, 0, 0], dyMin: 1e9, dyMax: -1e9 });
    l.n++; for (let j = 0; j < 3; j++) { l.a[j] += nodes[a][j]; l.b[j] += nodes[b][j]; } const dy = nodes[b][1] - nodes[a][1]; l.dyMin = Math.min(l.dyMin, dy); l.dyMax = Math.max(l.dyMax, dy); }
  const L = [...links.values()].map(l => ({ ...l, a: l.a.map(v => +(v / l.n).toFixed(2)), b: l.b.map(v => +(v / l.n).toFixed(2)), dyMin: +l.dyMin.toFixed(2), dyMax: +l.dyMax.toFixed(2) }));
  // 仕掛けを、近いかたまりへ結ぶ
  const nearComp = p => { let best = -1, bd = 1e9; nodes.forEach((n, i) => { const d = Math.hypot(n[0] - p[0], (n[1] - p[1]) * 1.5, n[2] - p[2]); if (d < bd) { bd = d; best = i; } }); return bd < 3.5 ? cOf[best] : -1; };
  for (const s of raw.sp) { s.ca = s.a ? nearComp(s.a) : -1; s.cb = s.b ? nearComp(s.b) : -1; }
  // 塔の筒の着地：説明の点（x≈-19）に近い、いちばん高い床（高さは見ない）
  for (const s of raw.sp.filter(s => s.kind === 'tunnel' && s.cb < 0)) { let best = -1, bd = 1e9; nodes.forEach((n, i) => { const d = Math.hypot(n[0] - s.b[0], n[2] - s.b[2]) - n[1] * .05; if (n[1] > 2 && d < bd) { bd = d; best = i; } }); if (best >= 0) { s.b = nodes[best]; s.cb = cOf[best]; } }
  // フック：的の下（4 m 以内）の床へ着く。引けるのは水平 7〜16 m（free-hook ではなく通常のフック。skyHookArc の minRange・fullRange）で、的より 1 m 以上低い床から
  for (const s of raw.sp.filter(s => s.kind === 'hook')) { const [hx, hy, hz] = s.a; let best = -1, bd = 1e9;
    nodes.forEach((n, i) => { if (n[1] > hy || n[1] < hy - 4.5) return; const d = Math.hypot(n[0] - hx, n[2] - hz) + (hy - n[1]) * .3; if (d < bd) { bd = d; best = i; } });
    s.cb = best >= 0 && bd < 3 ? cOf[best] : -1; s.b = best >= 0 ? nodes[best] : null;
    const from = new Map(); nodes.forEach((n, i) => { const d = Math.hypot(n[0] - hx, n[2] - hz); if (d < 7 || d > 16 || n[1] > hy - 1) return; const c = cOf[i]; if (c === s.cb) return; if (!from.has(c) || from.get(c).d > d) from.set(c, { d, p: n }); });
    s.from = [...from.entries()].map(([c, v]) => ({ c, p: v.p, d: +v.d.toFixed(1) })); }
  // --- 数える（人の動きだけ。ジップ・跳ね台・綱・窓破り・樽も人の道に入れる。フック・鉄棒は位置だけ） ---
  const human = new Set(['climb', 'down', 'leap', 'drop', 'ladder']), G = ground ? ground.id : -1;
  const elev = c => c.id !== G && c.y >= 2 && c.size >= 4;
  const E = comps.filter(elev), isE = new Set(E.map(c => c.id));
  const adj = new Map(E.map(c => [c.id, new Set()])), toGround = new Map(E.map(c => [c.id, []])), fromGround = new Map(E.map(c => [c.id, []]));
  const addLink = (f, t, kind) => { if (isE.has(f) && isE.has(t)) { adj.get(f).add(t); adj.get(t).add(f); } else if (isE.has(f) && !isE.has(t)) toGround.get(f).push(kind); else if (!isE.has(f) && isE.has(t)) fromGround.get(t).push(kind); };
  for (const l of L) if (human.has(l.type)) addLink(l.from, l.to, l.type);
  for (const s of raw.sp) if (['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel'].includes(s.kind) && s.ca >= 0 && s.cb >= 0 && s.ca !== s.cb) addLink(s.ca, s.cb, s.kind);
  for (const s of raw.sp.filter(s => s.kind === 'hook' && s.cb >= 0)) for (const f of s.from) addLink(f.c, s.cb, 'hook');
  // 屋根の島（高い床だけでつながる塊）・輪の数（辺 − 点 + 1）・行き止まり（隣が 1 つだけ）
  const seen = new Set(), islands = [];
  for (const c of E) { if (seen.has(c.id)) continue; const q = [c.id], mem = []; seen.add(c.id); while (q.length) { const u = q.pop(); mem.push(u); for (const v of adj.get(u)) if (!seen.has(v)) { seen.add(v); q.push(v); } }
    let e2 = 0; for (const u of mem) e2 += adj.get(u).size; const ne = e2 / 2, area = mem.reduce((s, u) => s + comps[u].size, 0);
    islands.push({ id: islands.length, members: mem, area, links: ne, loops: ne - mem.length + 1, ups: mem.reduce((s, u) => s + fromGround.get(u).length, 0), downs: mem.reduce((s, u) => s + toGround.get(u).length, 0), y0: Math.min(...mem.map(u => comps[u].y)), y1: Math.max(...mem.map(u => comps[u].y)) }); }
  islands.sort((a, b) => b.area - a.area); islands.forEach((s, i) => { s.id = i; for (const u of s.members) comps[u].island = i; });
  // 切れ目になる床（取ると島が分かれる＝要の床）
  const art = new Set(); { let t = 0; const disc = new Map(), low = new Map();
    const dfs = (u, p) => { disc.set(u, ++t); low.set(u, t); let ch = 0; for (const v of adj.get(u)) { if (!disc.has(v)) { ch++; dfs(v, u); low.set(u, Math.min(low.get(u), low.get(v))); if (p != null && low.get(v) >= disc.get(u)) art.add(u); } else if (v !== p) low.set(u, Math.min(low.get(u), disc.get(v))); } if (p == null && ch > 1) art.add(u); };
    for (const c of E) if (!disc.has(c.id)) dfs(c.id, null); }
  // 向きのあるつながり（跳び降りは一方通行）。地面に降りずに回って戻れる床の組＝強連結成分（2 つ以上の床）を「輪」とする
  const dir = new Map(E.map(c => [c.id, new Set()]));
  for (const l of L) if (human.has(l.type) && isE.has(l.from) && isE.has(l.to)) dir.get(l.from).add(l.to);
  for (const s of raw.sp) if (['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel'].includes(s.kind) && isE.has(s.ca) && isE.has(s.cb) && s.ca !== s.cb) dir.get(s.ca).add(s.cb);
  for (const s of raw.sp.filter(s => s.kind === 'hook' && isE.has(s.cb))) for (const f of s.from) if (isE.has(f.c)) dir.get(f.c).add(s.cb);
  const sccs = []; { let t = 0; const idx = new Map(), low = new Map(), on = new Set(), st = [];
    const go = u => { idx.set(u, t); low.set(u, t++); st.push(u); on.add(u); for (const v of dir.get(u)) { if (!idx.has(v)) { go(v); low.set(u, Math.min(low.get(u), low.get(v))); } else if (on.has(v)) low.set(u, Math.min(low.get(u), idx.get(v))); }
      if (low.get(u) === idx.get(u)) { const m = []; let w; do { w = st.pop(); on.delete(w); m.push(w); } while (w !== u); sccs.push(m); } };
    for (const c of E) if (!idx.has(c.id)) go(c.id); }
  const loops = sccs.filter(m => m.length >= 2).map(m => ({ members: m, area: m.reduce((s, u) => s + comps[u].size, 0), y0: Math.min(...m.map(u => comps[u].y)), y1: Math.max(...m.map(u => comps[u].y)) })).sort((a, b) => b.area - a.area);
  loops.forEach((lp, i) => { lp.id = i; for (const u of lp.members) comps[u].loop = i; });
  // 要の床：いちばん広い高い床（中央の屋上）を取ると、輪がどう分かれるか
  const hub = [...E].sort((a, b) => b.size - a.size)[0];
  const sccSkip = skip => { let t = 0; const idx = new Map(), low = new Map(), on = new Set(), st = [], res = [];
    const go = u => { idx.set(u, t); low.set(u, t++); st.push(u); on.add(u); for (const v of dir.get(u)) { if (v === skip) continue; if (!idx.has(v)) { go(v); low.set(u, Math.min(low.get(u), low.get(v))); } else if (on.has(v)) low.set(u, Math.min(low.get(u), idx.get(v))); }
      if (low.get(u) === idx.get(u)) { const m = []; let w; do { w = st.pop(); on.delete(w); m.push(w); } while (w !== u); res.push(m); } };
    for (const c of E) if (c.id !== skip && !idx.has(c.id)) go(c.id); return res.filter(m => m.length >= 2).sort((a, b) => b.reduce((s, u) => s + comps[u].size, 0) - a.reduce((s, u) => s + comps[u].size, 0)); };
  const noHub = sccSkip(hub.id).map((m, i) => ({ id: i, members: m, area: m.reduce((s, u) => s + comps[u].size, 0), x0: Math.min(...m.map(u => comps[u].cx)), x1: Math.max(...m.map(u => comps[u].cx)) }));
  noHub.forEach(l => { for (const u of l.members) comps[u].loopNoHub = l.id; }); hub.hub = true;
  for (const c of E) { c.out = dir.get(c.id).size; c.inn = E.filter(d => dir.get(d.id).has(c.id)).length; }
  for (const c of E) { c.elev = true; c.nb = adj.get(c.id).size; c.ups = fromGround.get(c.id).length; c.downs = toGround.get(c.id).length; c.dead = c.nb + (c.downs > 0 ? 1 : 0) <= 1; c.cut = art.has(c.id); }
  const summary = { query: raw.query, nodes: nodes.length, comps: comps.length, ground: ground ? ground.size : 0, elevated: E.length, elevatedArea: E.reduce((s, c) => s + c.size, 0),
    islands: islands.length, bigIslands: islands.filter(s => s.area >= 30).length, deadEnds: E.filter(c => c.dead).length, loops: loops.length, loopPlatforms: loops.reduce((s, l) => s + l.members.length, 0), loopArea: loops.reduce((s, l) => s + l.area, 0), oneWayOnly: E.filter(c => c.loop == null).length, hubY: hub.y, hubArea: hub.size, loopsNoHub: noHub.length, noDown: E.filter(c => c.downs === 0).length, cutPlatforms: art.size,
    heights: Object.entries(E.reduce((h, c) => { const k = (Math.round(c.y * 2) / 2).toFixed(1); h[k] = (h[k] || 0) + c.size; return h; }, {})).sort((a, b) => +a[0] - +b[0]) };
  const data = { summary, nodes, cOf, comps: comps.map(({ nodes: _n, ...c }) => ({ ...c, cx: +c.cx.toFixed(2), cz: +c.cz.toFixed(2) })), links: L, islands, loops, noHub, hubId: hub.id, sp: raw.sp, boxes: raw.boxes };
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(JSON.stringify(summary));
  console.log('回って戻れる輪（広い順）\n' + loops.slice(0, 12).map(l => `輪${l.id} 床${l.members.length}・${l.area}㎡・${l.y0}〜${l.y1} m：` + l.members.map(u => `${comps[u].y}m(${comps[u].cx.toFixed(0)},${comps[u].cz.toFixed(0)})`).join(' ')).join('\n'));
  console.log('屋根の島（広い順）', islands.slice(0, 12).map(s => `#${s.id} 床${s.members.length}・${s.area}㎡・つながり${s.links}・輪${s.loops}・地面から${s.ups}・地面へ${s.downs}・${s.y0}〜${s.y1} m`).join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
