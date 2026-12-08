// 旧市街の設計図の候補（町ぜんたいの道の網を直す案）を、道のつながりの図に重ねて数える。
//   node tools/route-map/candidates.cjs            → tools/route-map/candidates.json（図は tools/route-map/index.html の「設計図の候補」）
// 元は data-default.json（export.cjs が既定の地図から書き出した物）。ゲームの地図は変えない（図の上の案だけ）。
// 数えるのは export.cjs と同じ決まり：人がよじ登れるのは 3.25 m まで・跳び降りは一方通行・仕掛け（ジップ・跳ね台・綱・窓破り・樽・鉄棒・筒・フック）も人の道。
// 案の物は町の素材で描く（docs/WORLD_CONCEPT_2026-11-22.md）：stone＝塔・土台・高い壁／plaster＋slate＝家／wood＝後から渡した足場（0x8ea4bd の木の足場と同じ）。
const fs = require('fs'), path = require('path');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'data-default.json'), 'utf8'));
const HUMAN_CLIMB = 3.25;

// --- 案 ---
// part: { box:[x0,y0,z0,x1,y1,z1], mat, walk（上に立てる＝新しい床）, name }
// link: { a:[x,y,z], b:[x,y,z], kind, two（両向き。省くと「上がる高さが 3.25 m 以下なら両向き」） }
//   kind：walk（歩いて続く）・stair（石段・木の段）・leap（跳び移り）・bar（鉄棒）・drop（跳び降り＝一方通行）
// cut：今ある物のうち、案で作り直す所（図では隠す）
const CANDIDATES = [
  {
    id: 'A', name: 'A. 北の城壁の歩廊', view: 'north',
    concept: '町の北の縁にある切れ切れの城壁（高さ 3.4・5 m）を、西の見張り台 #99（4.4 m）から北東の角まで 1 本の歩廊（4.4 m）につなぎ、東の倉の台 #156（3.4 m）と東の縁の台 #187（4 m）へ石段で降りる。中央の屋上の北の張り出し（4 m）から木の橋を 1 本渡す。',
    look: '石の城壁の上の歩廊。胸壁（低い石の縁）と、橋の所の小さな門の塔。「雲海の上の古い城塞の町」の外周そのもの。',
    parkour: '中央の屋上を通らない、西の網と東の網を結ぶ 1 本め。西の端で今ある振り子の綱（北西の岩から #102 へ）と北の鉄棒（中央の北の張り出し → #102）に、東の端で鉄棒（東の広場 → #156）と城壁の壁走り（x 30〜38）につながる。歩廊は地面から 4.4 m で、人も追手もよじ登れない＝入口は橋と両端の段だけ（はしごと同じ「1 体ずつ来る入口」）。',
    parts: [
      { name: '歩廊（西）', box: [-24.6, -3, -27.4, -3, 4.4, -25.2], mat: 'stone', walk: true },
      { name: '歩廊（中）', box: [-3, -3, -27.4, 23, 4.4, -25.2], mat: 'stone', walk: true },
      { name: '歩廊（東・今ある 5 m の壁の上）', box: [23, 4.7, -27.4, 36, 5.0, -25.2], mat: 'stone', walk: true },
      { name: '歩廊（北東・新しい壁）', box: [38, -3, -27.4, 59.5, 4.4, -25.2], mat: 'stone', walk: true },
      { name: '北東の角の塔', box: [59.5, -3, -27.4, 62, 6.6, -24.4], mat: 'stone', walk: false },
      { name: '北東の石段（東の縁の台へ）', box: [59.6, -3, -24.4, 62, 4.0, -16.5], mat: 'stone', walk: true },
      { name: '胸壁', box: [-24.6, 4.4, -27.4, 59.5, 5.0, -27.0], mat: 'stone', walk: false },
      { name: '門の塔', box: [3, -3, -28.6, 7, 6.6, -24.6], mat: 'stone', walk: false },
      { name: '北の橋（木）', box: [4, 3.9, -25.2, 6, 4.2, -17], mat: 'wood', walk: true },
      { name: '東の石段', box: [36, -3, -25.2, 38, 4.0, -17.2], mat: 'stone', walk: true },
    ],
    links: [
      { a: [-26.5, 4.4, -26.3], b: [-23.5, 4.4, -26.3], kind: 'walk' },            // 西の見張り台 #99 → 歩廊
      { a: [-4, 4.4, -26.3], b: [-2, 4.4, -26.3], kind: 'walk' },
      { a: [22, 4.4, -26.3], b: [24, 5.0, -26.3], kind: 'stair' },                  // 今ある 5 m の壁の上
      { a: [5, 4.4, -25.8], b: [5, 4.2, -24.5], kind: 'walk' },                     // 歩廊 → 橋
      { a: [5, 4.2, -17.5], b: [5, 4.0, -15.5], kind: 'walk' },                     // 橋 → 中央の北の張り出し #110
      { a: [35, 5.0, -26.3], b: [37, 4.0, -24.5], kind: 'stair' },                  // 5 m の壁 → 東の石段
      { a: [37, 4.0, -18], b: [36.5, 3.4, -16], kind: 'stair' },                    // 石段 → 東の倉の台 #156
      { a: [37, 4.0, -25.8], b: [39, 4.4, -26.3], kind: 'walk' },                   // 東の石段の上 → 北東の歩廊
      { a: [59, 4.4, -26.3], b: [60.8, 4.0, -23.5], kind: 'stair' },                // 北東の角 → 石段
      { a: [60.8, 4.0, -17], b: [60.8, 3.6, -15.5], kind: 'stair' },                // 石段 → 東の縁の台 #187
    ],
    cut: [],
  },
  {
    id: 'B', name: 'B. 木の渡り廊下（北と南の 2 本）', view: 'ne',
    concept: '中央と東のあいだ（x 14〜34。今は地面だけ）と北東（x 47〜53）に、家を 4 軒建てて屋根の高さを 4.4・6.4 m に揃え、木の渡り廊下と鉄棒で中央の北の張り出し（4 m）・中央の屋上の南東の角（8 m）から東の台（3.4・4.4 m）へ渡す。',
    look: 'アサシン クリード ユニティの屋根の網に近い：漆喰と木組みの家・スレートの屋根・通りをまたぐ木の渡り廊下。通りの上の道（street-line.js）の「張り出し」「下屋」と同じ作り。',
    parkour: '北の線は今ある北の鉄棒（中央の北の張り出し → 西の #102）の東の続き＝西の #102 から、東の倉の台 #156・7.4 m の台・東の縁の台 #187 まで「北の線」が 1 本になる（中央の屋上を通らない、西の網と東の網を結ぶ 1 本め）。北の家と東の台のあいだ（7 m の通り）は鉄棒 2 本で渡る。南の線は中央の屋上から段々に降りて、東の 4.4 m の台と東の鉄棒の着地（#179）へ。',
    parts: [
      { name: '北の渡り廊下（木）', box: [14, 3.7, -16.4, 21, 4.0, -14.6], mat: 'wood', walk: true },
      { name: '北の家（倉）', box: [21, 0, -19, 27, 4.4, -12], mat: 'house', walk: true },
      { name: '北の鉄棒（2 本）', box: [29, 5.6, -16.3, 33, 5.7, -14.7], mat: 'bar', walk: false },
      { name: '北東の木の通路', box: [38, 3.1, -19.2, 47, 3.4, -17.4], mat: 'wood', walk: true },
      { name: '北東の家', box: [47, 0, -21, 53, 4.4, -14], mat: 'house', walk: true },
      { name: '北東の渡り廊下（木）', box: [53, 4.1, -16.3, 59.6, 4.4, -14.5], mat: 'wood', walk: true },
      { name: '南の家（1 軒め）', box: [16, 0, 12, 22, 6.4, 19], mat: 'house', walk: true },
      { name: '南の家（2 軒め）', box: [25, 0, 9, 31, 4.6, 16], mat: 'house', walk: true },
      { name: '南の渡り廊下（木）', box: [31, 4.3, 10.5, 38, 4.6, 12.3], mat: 'wood', walk: true },
    ],
    links: [
      { a: [13, 4.0, -15.5], b: [15, 4.0, -15.5], kind: 'walk' },                   // #110 → 北の渡り廊下
      { a: [20.5, 4.0, -15.5], b: [22, 4.4, -15.5], kind: 'walk' },                 // → 北の家の屋根
      { a: [26.5, 4.4, -15.5], b: [35.5, 3.4, -15.5], kind: 'bar', two: true },      // 北の家 ⇄ 鉄棒 2 本 ⇄ #156
      { a: [36.5, 3.4, -16.5], b: [38.5, 3.4, -18.3], kind: 'walk' },              // #156 → 北東の木の通路
      { a: [46.5, 3.4, -18.3], b: [48, 4.4, -18], kind: 'walk' },                   // → 北東の家（1 m 上がる）
      { a: [52.5, 4.4, -15.4], b: [54, 4.4, -15.4], kind: 'walk' },                 // → 北東の渡り廊下
      { a: [59, 4.4, -15.4], b: [60.6, 3.6, -15.3], kind: 'walk' },                 // → 東の縁の台 #187
      { a: [13, 8, 16], b: [17, 6.4, 15.5], kind: 'leap' },                         // 中央の屋上の南東の角 → 南の家 1（1.6 m 下）
      { a: [21.5, 6.4, 14], b: [25.5, 4.6, 12.5], kind: 'leap' },                   // → 南の家 2（3 m の通りを跳ぶ）
      { a: [30.5, 4.6, 11.4], b: [31.5, 4.6, 11.4], kind: 'walk' },                 // → 南の渡り廊下
      { a: [37.5, 4.6, 11.4], b: [39.5, 4.4, 11], kind: 'walk' },                   // → 東の 4.4 m の台 #163
      { a: [33, 4.6, 11.4], b: [36.5, 2.6, 9.5], kind: 'drop', two: false },          // → 東の 2.6 m の台 #157（跳び降り）
    ],
    cut: [],
  },
  {
    id: 'C', name: 'C. 中央の屋上を段々に割る', view: 'center',
    concept: '中央の屋上（8 m・914 ㎡＝高い床の 4 割が 1 枚の平ら）を、幅 3 m の溝で 3 枚に割り、高さを 6.4・8・9.6 m の段にする。溝は跳べる幅にして、梁と鉄棒を 1 本ずつ渡す。',
    look: '1 枚の広場ではなく、高さの違う 3 棟の屋根に見える。溝は「家と家のあいだの細い路地」。',
    parkour: '中央の屋上の中に、跳び移り・鉄棒・落ちたら回廊（4 m）へ、の選択が生まれる。西↔東を中央の屋上を通らずに結ぶ道は増えない（網の形は変わらない）。',
    parts: [
      { name: '西の棟（6.4 m）', box: [-14, 0, -14, -5.5, 6.4, 14], mat: 'house', walk: false },
      { name: '中の棟（8 m のまま）', box: [-2.5, 0, -14, 2.5, 8, 14], mat: 'house', walk: false },
      { name: '東の棟（9.6 m）', box: [5.5, 0, -14, 14, 9.6, 14], mat: 'house', walk: false },
      { name: '西の路地の床（4 m・回廊の高さ）', box: [-5.5, 3.6, -14, -2.5, 4, 14], mat: 'stone', walk: false },
      { name: '東の路地の床（4 m・回廊の高さ）', box: [2.5, 3.6, -14, 5.5, 4, 14], mat: 'stone', walk: false },
      { name: '西の路地の梁（木）', box: [-5.5, 7.7, -1, -2.5, 8.0, -.5], mat: 'wood', walk: false },
      { name: '東の路地の鉄棒', box: [2.5, 9.0, 4, 5.5, 9.1, 4.1], mat: 'bar', walk: false },
    ],
    links: [],
    // 図で隠す今の物（中央の建物のうち、高さ 6 m より上に届く箱）。[x0, z0, x1, z1, この高さより上に届く物だけ]
    cut: [[-14.1, -14.1, -2.5, 14.1, 6], [2.5, -14.1, 14.1, 14.1, 6]],
  },
];

// --- 今の網（export.cjs と同じ決まり） ---
const C = D.comps.map(c => ({ ...c })), human = new Set(['climb', 'down', 'leap', 'drop', 'ladder']);
const SP = ['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel'];
const isE0 = new Set(C.filter(c => c.elev).map(c => c.id));
function baseGraph() {
  const dir = new Map(), via = [];
  const add = (f, t, kind) => { if (!dir.has(f)) dir.set(f, new Set()); if (!dir.has(t)) dir.set(t, new Set()); dir.get(f).add(t); via.push([f, t, kind]); };
  for (const l of D.links) if (human.has(l.type)) add(l.from, l.to, l.type);
  for (const s of D.sp) if (SP.includes(s.kind) && s.ca >= 0 && s.cb >= 0 && s.ca !== s.cb) add(s.ca, s.cb, s.kind);
  for (const s of D.sp.filter(s => s.kind === 'hook' && s.cb >= 0)) for (const f of s.from) add(f.c, s.cb, 'hook');
  return { dir, via };
}
const nearNode = (p, maxD = 2.5) => { let best = -1, bd = 1e9; D.nodes.forEach((n, i) => { const d = Math.hypot(n[0] - p[0], (n[1] - p[1]) * 1.5, n[2] - p[2]); if (d < bd) { bd = d; best = i; } }); return bd <= maxD ? D.cOf[best] : -1; };

function analyse(isE, dir, comps, hubId) {
  const E = [...isE], out = u => [...(dir.get(u) || [])].filter(v => isE.has(v));
  const tarjan = skip => { let t = 0; const idx = new Map(), low = new Map(), on = new Set(), st = [], res = [];
    const go = u => { idx.set(u, t); low.set(u, t++); st.push(u); on.add(u); for (const v of out(u)) { if (v === skip) continue; if (!idx.has(v)) { go(v); low.set(u, Math.min(low.get(u), low.get(v))); } else if (on.has(v)) low.set(u, Math.min(low.get(u), idx.get(v))); }
      if (low.get(u) === idx.get(u)) { const m = []; let w; do { w = st.pop(); on.delete(w); m.push(w); } while (w !== u); res.push(m); } };
    for (const u of E) if (u !== skip && !idx.has(u)) go(u); return res.filter(m => m.length >= 2).map(m => ({ members: m, area: m.reduce((s, u) => s + comps[u].size, 0), x0: Math.min(...m.map(u => comps[u].cx)), x1: Math.max(...m.map(u => comps[u].cx)) })).sort((a, b) => b.area - a.area); };
  const loops = tarjan(null), noHub = tarjan(hubId);
  // 西の網と東の網を、中央の屋上を通らずに行き来できる道の本数（床を共有しない道。行きと帰りの少ない方）
  const W = WEST.filter(u => isE.has(u)), Ea = EAST.filter(u => isE.has(u));
  const flow = (S, T) => { // 点を分けた最大流（各床の容量 1）
    const id = new Map(); let n = 2; const nid = u => { if (!id.has(u)) { id.set(u, n); n += 2; } return id.get(u); };
    const cap = new Map(), key = (a, b) => a * 100000 + b, adj = new Map(), addE = (a, b, c) => { cap.set(key(a, b), (cap.get(key(a, b)) || 0) + c); if (!cap.has(key(b, a))) cap.set(key(b, a), 0); (adj.get(a) || adj.set(a, new Set()).get(a)).add(b); (adj.get(b) || adj.set(b, new Set()).get(b)).add(a); };
    const Sset = new Set(S), Tset = new Set(T);
    for (const u of E) { if (u === hubId) continue; const i = nid(u); addE(i, i + 1, Sset.has(u) || Tset.has(u) ? 1e6 : 1); for (const v of out(u)) if (v !== hubId) addE(i + 1, nid(v), 1e6); }
    for (const u of S) addE(0, nid(u), 1e6); for (const u of T) addE(nid(u) + 1, 1, 1e6);
    let f = 0; for (;;) { const prev = new Map([[0, -1]]), q = [0]; while (q.length && !prev.has(1)) { const a = q.shift(); for (const b of adj.get(a) || []) if (!prev.has(b) && cap.get(key(a, b)) > 0) { prev.set(b, a); q.push(b); } }
      if (!prev.has(1)) break; let b = 1; while (b !== 0) { const a = prev.get(b); cap.set(key(a, b), cap.get(key(a, b)) - 1); cap.set(key(b, a), cap.get(key(b, a)) + 1); b = a; } if (++f >= 9) break; }
    return f; };
  // 西の網・東の網の床は「同じ側」として 1 つに数える（側の中の行き来は数えない）
  const we = Math.min(flow(W, Ea), flow(Ea, W));
  const inLoop = new Map(); noHub.forEach((l, i) => l.members.forEach(u => inLoop.set(u, i))); // 中央の屋上を取っても回れる輪
  const dead = E.filter(u => { const nb = new Set([...out(u), ...E.filter(v => (dir.get(v) || new Set()).has(u))]); nb.delete(u); return nb.size <= 1; }).length;
  return { loops: loops.length, loopArea: loops.reduce((s, l) => s + l.area, 0), bigLoop: loops[0] ? { area: loops[0].area, x0: Math.round(loops[0].x0), x1: Math.round(loops[0].x1), n: loops[0].members.length } : null,
    loopsNoHub: noHub.length, noHub: noHub.slice(0, 4).map(l => ({ n: l.members.length, area: l.area, x0: Math.round(l.x0), x1: Math.round(l.x1) })), westEastNoHub: we, deadEnds: dead, inLoop };
}

const hubId = D.hubId;
// 西の網・東の網＝今の地図で中央の屋上を取ったときの、いちばん大きい輪（x -68〜-1）と東の輪（x 33〜60）
let WEST = [], EAST = [];
{ const b0 = baseGraph(), nh = (D.noHub || []); WEST = nh.find(l => l.x1 < 5)?.members || []; EAST = nh.find(l => l.x0 > 30)?.members || []; }
const base = baseGraph(), before = analyse(isE0, base.dir, C, hubId);
// 仕掛けが、中央の屋上を取っても回れる輪の中にあるか（入口と出口が同じ輪＝中央に頼らず回って戻ってまた使える）
const loopedSp = (A, comps) => D.sp.filter(s => SP.includes(s.kind) && s.ca !== hubId && s.cb !== hubId && s.ca >= 0 && s.cb >= 0 && s.ca !== s.cb && A.inLoop.has(s.ca) && A.inLoop.get(s.ca) === A.inLoop.get(s.cb)).map(s => s.kind);
const count = a => a.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});
const res = [];
for (const cand of CANDIDATES) {
  const comps = C.map(c => ({ ...c })), isE = new Set(isE0), dir = new Map([...base.dir].map(([k, v]) => [k, new Set(v)]));
  // 新しい床
  const partComp = cand.parts.map(p => { if (!p.walk) return -1; const [x0, , z0, x1, y1, z1] = p.box, id = comps.length;
    comps.push({ id, y: y1, size: Math.max(1, Math.round((x1 - x0) * (z1 - z0))), cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, elev: true, name: p.name }); isE.add(id); dir.set(id, new Set()); return id; });
  // 点が入っている案の床（ぴったり中 → 0.6 m の余裕の順）、無ければ今の床
  const inPart = (p, m) => cand.parts.findIndex((q, i) => partComp[i] >= 0 && p[0] >= q.box[0] - m && p[0] <= q.box[3] + m && p[2] >= q.box[2] - m && p[2] <= q.box[5] + m && Math.abs(p[1] - q.box[4]) < .7);
  const resolve = p => { let k = inPart(p, 0); if (k < 0) { const n = nearNode(p, 1.2); if (n >= 0) return n; k = inPart(p, .6); } return k >= 0 ? partComp[k] : nearNode(p); };
  const unresolved = [];
  for (const l of cand.links) { const a = resolve(l.a), b = resolve(l.b); if (a < 0 || b < 0) { unresolved.push(l); continue; }
    const up = l.b[1] - l.a[1], two = l.two ?? (Math.abs(up) <= HUMAN_CLIMB); l.ca = a; l.cb = b;
    dir.get(a)?.add(b) ?? dir.set(a, new Set([b])); if (two) dir.get(b)?.add(a) ?? dir.set(b, new Set([a])); }
  // C：中央の屋上を 3 枚に割る（網の形は変えない。数えるのは平らの広さだけ）
  const A = analyse(isE, dir, comps, hubId);
  // 道の両端でつながる今の仕掛け（案の線が結ぶ今の床に、入口か出口がある物。中央の屋上は除く）
  const ends = new Set(cand.links.flatMap(l => [l.ca, l.cb]).filter(c => c != null && c < C.length && c !== hubId));
  const touch = D.sp.filter(s => ['zip', 'pad', 'rope', 'dive', 'barrel', 'bar', 'tunnel', 'wallrun'].includes(s.kind) && (ends.has(s.ca) || ends.has(s.cb))).map(s => s.kind)
    .concat(D.sp.filter(s => s.kind === 'hook' && (ends.has(s.cb) || (s.from || []).some(f => ends.has(f.c)))).map(() => 'hook'));
  const added = cand.links.filter(l => ['bar', 'rope', 'zip'].includes(l.kind)).map(l => l.kind);
  // いちばん広い平ら：C は割った 3 棟のうち広い方の屋根（足場の箱の広さ）。A・B は今の中央の屋上のまま
  const flat = cand.cut.length ? Math.max(...cand.parts.filter(p => p.mat === 'house').map(p => Math.round((p.box[3] - p.box[0]) * (p.box[5] - p.box[2])))) : 914;
  res.push({ id: cand.id, name: cand.name, view: cand.view, concept: cand.concept, look: cand.look, parkour: cand.parkour, parts: cand.parts, cut: cand.cut,
    links: cand.links.map(l => ({ a: l.a, b: l.b, kind: l.kind, two: l.two ?? (Math.abs(l.b[1] - l.a[1]) <= HUMAN_CLIMB), from: comps[l.ca]?.name || (l.ca != null ? `#${l.ca}・${comps[l.ca]?.y} m` : null), to: comps[l.cb]?.name || (l.cb != null ? `#${l.cb}・${comps[l.cb]?.y} m` : null) })),
    unresolved: unresolved.length, metrics: { ...A, inLoop: undefined, loopedSp: count(loopedSp(A, comps)), touchSp: count(touch), addedSp: count(added), biggestFlat: flat, newArea: comps.slice(C.length).reduce((s, c) => s + c.size, 0) } });
}
const out = { before: { ...before, inLoop: undefined, loopedSp: count(loopedSp(before, C)), biggestFlat: 914 }, candidates: res };
fs.writeFileSync(path.join(__dirname, 'candidates.json'), JSON.stringify(out, null, 1));
const line = (n, m) => `${n.padEnd(22)} 輪 ${m.loops}（いちばん大きい輪 ${m.bigLoop?.area} ㎡・x ${m.bigLoop?.x0}〜${m.bigLoop?.x1}）・中央なしの輪 ${m.loopsNoHub}（${m.noHub.map(l => `${l.area}㎡ x${l.x0}〜${l.x1}`).join(' / ')}）・中央を通らない西↔東 ${m.westEastNoHub} 本・行き止まり ${m.deadEnds}・中央なしで回れる仕掛け ${JSON.stringify(m.loopedSp)}・いちばん広い平ら ${m.biggestFlat} ㎡`;
console.log(line('今', out.before));
for (const r of res) console.log(line(r.name, r.metrics) + `・端でつながる今の仕掛け ${JSON.stringify(r.metrics.touchSp)}・足す仕掛け ${JSON.stringify(r.metrics.addedSp)}` + (r.unresolved ? `・つなげなかった線 ${r.unresolved}` : '') + '\n   ' + r.links.map(l => `${l.from} ${l.two ? '⇄' : '→'} ${l.to}（${l.kind}）`).join('／'));
