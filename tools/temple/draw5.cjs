// お寺マップの設計図（SVG）を、地形データと実測の記録から描く。node tools/temple/draw.cjs [入力のフォルダ] [出力のフォルダ]
// 図はすべて temple-world.js の箱から作る（手で描かない）。地形を直したら描き直すだけで図が追従する。
const fs = require('node:fs'), path = require('node:path');
const { MAP } = require(path.resolve(__dirname, '../../temple-world.js'));
const inDir = process.argv[2] || '/home/claude/work', outDir = process.argv[3] || '/home/claude/work/out';
fs.mkdirSync(outDir, { recursive: true });
const readJson = (name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(inDir, name), 'utf8')); } catch { return fallback; } };
const traces = readJson('temple-traces.json', {}), nav = readJson('temple-nav.json', null);

const INK = '#2b2622', PAPER = '#faf6ee', GRID = '#d9cfbd', HUMAN = '#0b7d77', GIM = '#d9601a', ZOMB = '#7a4bb0', START = '#2f7d32';
// 高さの色（低い＝明るい、高い＝濃い）。池だけ青。
const tierColor = h => h < -1 ? '#bdd0db' : h < 0.1 ? '#f1ead9' : h < 0.6 ? '#e6dcc6' : h < 2.5 ? '#dccba6' : h < 3.45 ? '#cdb588' : h < 3.9 ? '#c8a574' : h < 5 ? '#b98f60'
  : h < 6.6 ? '#a67a52' : h < 7.3 ? '#996c4a' : h < 7.8 ? '#8d6145' : h < 9 ? '#7c5039' : h < 11 ? '#674033' : h < 14 ? '#52322b' : '#3a2622';
const lightOn = h => h >= 6.6;
const KIND = { ground: '#e9dfc9', pond: '#b9cdd8', stone: '#a9a49b', wall: '#ece3d1', roof: '#59606a', wood: '#b98d5e', post: '#8f3d2b' };
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = v => (Math.round(v * 10) / 10).toString();
const solids = MAP.solids.filter(s => s.id !== 'base');
const byId = Object.fromEntries(MAP.solids.map(s => [s.id, s]));
const arrowDefs = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" fill="${color}"/></marker>`;
const text = (x, y, t, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size || 13}" font-weight="${o.bold ? 700 : 400}" text-anchor="${o.anchor || 'middle'}" fill="${o.fill || INK}"${o.halo ? ` stroke="${o.halo}" stroke-width="${o.haloW || 3.5}" paint-order="stroke" stroke-linejoin="round"` : ''}${o.cls ? ` class="${o.cls}"` : ''}>${esc(t)}</text>`;
const svg = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" font-family="'Zen Kaku Gothic New','Hiragino Sans','Noto Sans JP',sans-serif">${body}</svg>`;

// ───────── 平面図 ─────────
const EMIN = MAP.bounds.e[0], EMAX = MAP.bounds.e[1];
const S = 10, PAD = 44, PW = (EMAX - EMIN) * S + PAD * 2, PH = 64 * S + PAD * 2 + 6;
const X = e => PAD + (e - EMIN) * S, Y = n => PAD + (64 - n) * S;
function planBase({ dim = false, grid = true } = {}) {
  let o = `<rect x="0" y="0" width="${PW}" height="${PH}" fill="${PAPER}"/>`;
  o += `<rect x="${X(-6)}" y="${Y(34)}" width="${22 * S}" height="${24 * S}" fill="#bdd0db"/>`;
  o += `<rect x="${X(44)}" y="${Y(34)}" width="${22 * S}" height="${24 * S}" fill="${tierColor(-1.8)}" stroke="${INK}" stroke-width="0.6" stroke-opacity="0.55"${dim ? ' opacity="0.5"' : ''}/>`;
  const list = [...solids].sort((a, b) => a.h1 - b.h1);
  for (const s of list) {
    if (s.id.startsWith('torii') || s.id.startsWith('porch-post') || s.id.startsWith('bell-post') || COVERS.includes(s.id)) continue;
    const fill = s.kind === 'pond' ? tierColor(-1.8) : tierColor(s.h1);
    o += `<rect x="${f1(X(s.e0))}" y="${f1(Y(s.n1))}" width="${f1((s.e1 - s.e0) * S)}" height="${f1((s.n1 - s.n0) * S)}" fill="${fill}" stroke="${s.stair || s.slide ? 'none' : INK}" stroke-width="${s.stair || s.slide ? 0 : 0.6}" stroke-opacity="0.55"${dim ? ' opacity="0.5"' : ''}/>`;
  }
  // 階段：段の線と上り向きの矢印
  const flights = {};
  for (const s of solids) if (s.stair && !s.gable) (flights[s.stair] ||= []).push(s);
  // 切妻屋根：段は高さの色の帯として見せ、棟の線（太）と屋根の外形だけ引く。階段の矢印は付けない。
  for (const g of MAP.gables || []) {
    const big = g.top - g.eave > 0.6, l0 = (g.axis === 'N' ? g.n0 : g.e0) + g.end0, l1 = (g.axis === 'N' ? g.n1 : g.e1) - g.end1;
    const seg = (a, b) => g.axis === 'N' ? `<line x1="${f1(X(a))}" y1="${f1(Y(l0))}" x2="${f1(X(b))}" y2="${f1(Y(l1))}"` : `<line x1="${f1(X(l0))}" y1="${f1(Y(a))}" x2="${f1(X(l1))}" y2="${f1(Y(b))}"`;
    o += seg(g.c, g.c) + ` stroke="${INK}" stroke-width="${big ? 2 : 1}" stroke-opacity="${big ? 0.9 : 0.55}"${dim ? ' opacity="0.5"' : ''}/>`;
    if (big) { const a0 = (g.axis === 'N' ? g.e0 : g.n0) + g.band0, a1 = (g.axis === 'N' ? g.e1 : g.n1) - g.band1;
      o += seg(a0, a0) + ` stroke="${INK}" stroke-width="0.5" stroke-opacity="0.45"/>` + seg(a1, a1) + ` stroke="${INK}" stroke-width="0.5" stroke-opacity="0.45"/>`; }
  }
  // 寄棟：棟の線（太）・隅の線・軒の帯の内側の線。
  for (const h of MAP.hips || []) { const EW = h.e1 - h.e0 >= h.n1 - h.n0, L = (x1, y1, x2, y2, w, op) => `<line x1="${f1(X(x1))}" y1="${f1(Y(y1))}" x2="${f1(X(x2))}" y2="${f1(Y(y2))}" stroke="${INK}" stroke-width="${w}" stroke-opacity="${op}"${dim ? ' opacity="0.5"' : ''}/>`;
    const r = EW ? [[h.e0 + h.half, (h.n0 + h.n1) / 2], [h.e1 - h.half, (h.n0 + h.n1) / 2]] : [[(h.e0 + h.e1) / 2, h.n0 + h.half], [(h.e0 + h.e1) / 2, h.n1 - h.half]], b = h.band;
    const B = [[h.e0 + b, h.n0 + b], [h.e1 - b, h.n0 + b], [h.e1 - b, h.n1 - b], [h.e0 + b, h.n1 - b]];
    o += L(...r[0], ...r[1], 2, 0.9); for (let k = 0; k < 4; k++) { o += L(...B[k], ...B[(k + 1) % 4], 0.5, 0.45); const t = EW ? (k === 0 || k === 3 ? r[0] : r[1]) : (k < 2 ? r[0] : r[1]); o += L(...B[k], ...t, 0.7, 0.6); } }
  for (const [id, steps] of Object.entries(flights)) {
    const e0 = Math.min(...steps.map(s => s.e0)), e1 = Math.max(...steps.map(s => s.e1)), n0 = Math.min(...steps.map(s => s.n0)), n1 = Math.max(...steps.map(s => s.n1));
    o += `<rect x="${f1(X(e0))}" y="${f1(Y(n1))}" width="${f1((e1 - e0) * S)}" height="${f1((n1 - n0) * S)}" fill="none" stroke="${INK}" stroke-width="0.8"${dim ? ' opacity="0.5"' : ''}/>`;
    const alongE = (e1 - e0) > (n1 - n0), lo = steps.reduce((a, b) => a.h1 < b.h1 ? a : b), hi = steps.reduce((a, b) => a.h1 > b.h1 ? a : b);
    for (const s of steps) o += alongE ? `<line x1="${f1(X(s.e0))}" y1="${f1(Y(n1))}" x2="${f1(X(s.e0))}" y2="${f1(Y(n0))}" stroke="${INK}" stroke-width="0.4" opacity="0.5"/>` : `<line x1="${f1(X(e0))}" y1="${f1(Y(s.n0))}" x2="${f1(X(e1))}" y2="${f1(Y(s.n0))}" stroke="${INK}" stroke-width="0.4" opacity="0.5"/>`;
    const a = [(lo.e0 + lo.e1) / 2, (lo.n0 + lo.n1) / 2], b = [(hi.e0 + hi.e1) / 2, (hi.n0 + hi.n1) / 2];
    o += `<line x1="${f1(X(a[0]))}" y1="${f1(Y(a[1]))}" x2="${f1(X(b[0]))}" y2="${f1(Y(b[1]))}" stroke="${INK}" stroke-width="1.6" marker-end="url(#arrInk)"/>`;
  }
  { const sl = solids.filter(s => s.slide); if (sl.length) { const e0 = Math.min(...sl.map(s => s.e0)), e1 = Math.max(...sl.map(s => s.e1)), n0 = sl[0].n0, n1 = sl[0].n1;
    o += `<rect x="${f1(X(e0))}" y="${f1(Y(n1))}" width="${f1((e1 - e0) * S)}" height="${f1((n1 - n0) * S)}" fill="none" stroke="${INK}" stroke-width="0.8"${dim ? ' opacity="0.5"' : ''}/>`; } }
  for (const s of solids) if (s.id.startsWith('torii') || s.id.startsWith('porch-post') || s.id.startsWith('bell-post'))
    o += `<rect x="${f1(X(s.e0) - 1)}" y="${f1(Y(s.n1) - 1)}" width="${f1((s.e1 - s.e0) * S + 2)}" height="${f1((s.n1 - s.n0) * S + 2)}" fill="${KIND.post}"/>`;
  for (const id of COVERS) { const s = byId[id]; o += `<rect x="${f1(X(s.e0))}" y="${f1(Y(s.n1))}" width="${f1((s.e1 - s.e0) * S)}" height="${f1((s.n1 - s.n0) * S)}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="5 4"${dim ? ' opacity="0.5"' : ''}/>`; }
  if (grid) {
    for (let e = Math.ceil(EMIN / 10) * 10; e <= EMAX; e += 10) o += `<line x1="${X(e)}" y1="${Y(64)}" x2="${X(e)}" y2="${Y(0)}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + text(X(e), Y(0) + 18, e, { size: 12, fill: '#7a6f60' });
    for (let n = 0; n <= 64; n += 10) o += `<line x1="${X(EMIN)}" y1="${Y(n)}" x2="${X(EMAX)}" y2="${Y(n)}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + text(X(EMIN) - 8, Y(n) + 4, n, { size: 12, fill: '#7a6f60', anchor: 'end' });
    o += text(X(EMAX) - 2, Y(0) + 34, '東へ（m）→', { size: 12, fill: '#7a6f60', anchor: 'end' }) + text(X(EMIN) - 8, Y(64) - 10, '北（m）', { size: 12, fill: '#7a6f60', anchor: 'start' });
    // 方位と縮尺
    o += `<g transform="translate(${X(EMAX) - 16},${Y(64) - 26})"><path d="M0 16L0 -12M-6 -4L0 -14L6 -4" fill="none" stroke="${INK}" stroke-width="1.6"/>${text(0, 30, '北', { size: 12 })}</g>`;
    o += `<g><line x1="${X(EMIN + 4)}" y1="${Y(64) - 22}" x2="${X(EMIN + 14)}" y2="${Y(64) - 22}" stroke="${INK}" stroke-width="2"/><line x1="${X(EMIN + 4)}" y1="${Y(64) - 27}" x2="${X(EMIN + 4)}" y2="${Y(64) - 17}" stroke="${INK}" stroke-width="1.4"/><line x1="${X(EMIN + 14)}" y1="${Y(64) - 27}" x2="${X(EMIN + 14)}" y2="${Y(64) - 17}" stroke="${INK}" stroke-width="1.4"/>${text(X(EMIN + 9), Y(64) - 28, '10 m', { size: 12 })}</g>`;
  }
  return o;
}
const COVERS = ['pagoda-cap', 'bell-roof']; // 上に立てない屋根。平面図では下の床を見せ、輪郭だけ点線で描く
const defs = `<defs>${arrowDefs('arrInk', INK)}${arrowDefs('arrHuman', HUMAN)}${arrowDefs('arrGim', GIM)}${arrowDefs('arrZ', ZOMB)}${arrowDefs('arrStart', START)}</defs>`;
const callout = (e, n, num, color = INK) => `<g><circle cx="${f1(X(e))}" cy="${f1(Y(n))}" r="11" fill="${color}" stroke="${PAPER}" stroke-width="1.5"/>${text(X(e), Y(n) + 4.5, num, { size: 13, bold: true, fill: '#fff' })}</g>`;
function iso(file, { yaw = 32, pitch = 36, scale = 9.2, label, names }) {
  // 目は南から東へ yaw° 回った方角の、仰角 pitch° の上。画面の右 = (cos, sin, 0)、画面の上 = (-sin el sin az, sin el cos az, cos el)
  const az = yaw * Math.PI / 180, el = pitch * Math.PI / 180, cE = Math.sin(az), cN = -Math.cos(az);
  const P = (e, n, h) => { const E = e - 36, N = n - 32; return [(E * Math.cos(az) + N * Math.sin(az)) * scale, -(-E * Math.sin(el) * Math.sin(az) + N * Math.sin(el) * Math.cos(az) + h * Math.cos(el)) * scale]; };
  // 切妻の段は、当たり判定では軒の 0.3 m 下から生えている。描く順を決めるときは軒の上に載っている箱として扱う（胴の上面に隠れないように）。
  const eaveOf = Object.fromEntries((MAP.gables || []).map(g => [g.id, g.eave]));
  const boxes = MAP.solids.map(s => s.gable ? { ...s, h0: Math.max(s.h0, eaveOf[s.gable]) } : s);
  // 手前ほど後に描く（目の側：cE > 0 なら東、cN < 0 なら南、上）
  const behind = (a, b) => (cE > 0 ? a.e1 <= b.e0 + 1e-6 : a.e0 >= b.e1 - 1e-6) || (cN < 0 ? a.n0 >= b.n1 - 1e-6 : a.n1 <= b.n0 + 1e-6) || (a.h1 <= b.h0 + 1e-6);
  const n = boxes.length, indeg = new Array(n).fill(0), adj = boxes.map(() => []);
  const ext = boxes.map(s => { const pts = [[s.e0, s.n0, s.h0], [s.e1, s.n0, s.h0], [s.e0, s.n1, s.h0], [s.e1, s.n1, s.h0], [s.e0, s.n0, s.h1], [s.e1, s.n0, s.h1], [s.e0, s.n1, s.h1], [s.e1, s.n1, s.h1]].map(p => P(...p)); return [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1]))]; });
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j) continue; if (ext[i][1] < ext[j][0] || ext[j][1] < ext[i][0] || ext[i][3] < ext[j][2] || ext[j][3] < ext[i][2]) continue; if (behind(boxes[i], boxes[j]) && !behind(boxes[j], boxes[i])) { adj[i].push(j); indeg[j]++; } }
  const depth = s => ((s.e0 + s.e1) / 2) * cE + ((s.n0 + s.n1) / 2) * cN + s.h1 * 0.5;
  const order = [], ready = []; for (let i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
  while (ready.length) { ready.sort((a, b) => depth(boxes[a]) - depth(boxes[b])); const i = ready.shift(); order.push(i); for (const j of adj[i]) if (--indeg[j] === 0) ready.push(j); }
  for (let i = 0; i < n; i++) if (!order.includes(i)) order.push(i);
  // 地面は必ず先に描く（大きい箱は並べ替えの輪に巻き込まれやすい）
  order.sort((a, b) => (boxes[b].id === 'base') - (boxes[a].id === 'base') || (boxes[b].kind === 'ground') - (boxes[a].kind === 'ground') || 0);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9; for (const e of ext) { minX = Math.min(minX, e[0]); maxX = Math.max(maxX, e[1]); minY = Math.min(minY, e[2]); maxY = Math.max(maxY, e[3]); }
  const ox = -minX + 16, oy = -minY + 30, W = maxX - minX + 32, H = maxY - minY + 46, Q = (e, nn, h) => { const [x, y] = P(e, nn, h); return `${f1(x + ox)},${f1(y + oy)}`; };
  let o = `<rect width="${f1(W)}" height="${f1(H)}" fill="${PAPER}"/>`;
  for (const i of order) {
    const s = boxes[i], base = KIND[s.kind] || '#ccc', line = s.stair ? 'none' : shade(base, 0.55), sw = s.stair ? 0 : 0.5, h0 = Math.max(s.h0, -2.6);
    const top = s.kind === 'wall' ? KIND.roof : base, eF = cE > 0 ? s.e1 : s.e0, nF = cN < 0 ? s.n0 : s.n1;
    o += `<polygon points="${Q(eF, s.n0, h0)} ${Q(eF, s.n1, h0)} ${Q(eF, s.n1, s.h1)} ${Q(eF, s.n0, s.h1)}" fill="${shade(base, 0.86)}" stroke="${line}" stroke-width="${sw}"/>`;
    o += `<polygon points="${Q(s.e0, nF, h0)} ${Q(s.e1, nF, h0)} ${Q(s.e1, nF, s.h1)} ${Q(s.e0, nF, s.h1)}" fill="${shade(base, 0.72)}" stroke="${line}" stroke-width="${sw}"/>`;
    o += `<polygon points="${Q(s.e0, s.n0, s.h1)} ${Q(s.e1, s.n0, s.h1)} ${Q(s.e1, s.n1, s.h1)} ${Q(s.e0, s.n1, s.h1)}" fill="${top}" stroke="${line}" stroke-width="${sw}"/>`;
  }
  const xy = (e, nn, h) => Q(e, nn, h).split(',');
  const L = (a, b, color, dash) => `<line x1="${xy(...a)[0]}" y1="${xy(...a)[1]}" x2="${xy(...b)[0]}" y2="${xy(...b)[1]}" stroke="${color}" stroke-width="2.4"${dash ? ` stroke-dasharray="${dash}"` : ''} marker-end="url(#arrGim)"/>`;
  for (const Z of MAP.zips) o += L([Z.a[0], Z.a[1], Z.a[2] + 2.3], [Z.b[0], Z.b[1], Z.b[2] + 2.3], GIM, '9 5');
  for (const b of MAP.bars) { const px = -b.dN, pn = b.dE, w = b.width / 2, a = xy(b.e - px * w, b.n - pn * w, b.h), c = xy(b.e + px * w, b.n + pn * w, b.h); o += `<line x1="${a[0]}" y1="${a[1]}" x2="${c[0]}" y2="${c[1]}" stroke="${GIM}" stroke-width="3.5" stroke-linecap="round"/>`; }
  for (const b of MAP.barrels) { const [x, y] = xy(b.e, b.n, 0.9); o += `<circle cx="${x}" cy="${y}" r="4.5" fill="#c33b25" stroke="${INK}" stroke-width="0.8"/>`; }
  for (const p of MAP.pads) { const [x, y] = xy(p.at[0], p.at[1], p.at[2] + 0.2); o += `<ellipse cx="${x}" cy="${y}" rx="8" ry="4.5" fill="#f2c230" stroke="${INK}" stroke-width="0.9"/>`; }
  for (const lab of names) { const [x, y] = xy(lab[1], lab[2], lab[3]).map(Number); o += text(x, y, lab[0], { size: 15, bold: true, halo: PAPER, haloW: 4 }); }
  fs.writeFileSync(path.join(outDir, file), svg(W, H, label, defs + o));
}

// ───────── v5：平面図・動線図・立体図 ─────────
const line = (pts, color, o = {}) => `<polyline points="${pts.map(([e, n]) => f1(X(e)) + ',' + f1(Y(n))).join(' ')}" fill="none" stroke="${color}" stroke-width="${o.w || 3}" stroke-linecap="round" stroke-linejoin="round" opacity="${o.op ?? 1}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.arrow ? ` marker-end="url(#${o.arrow})"` : ''}/>`;
const NAMES = [['山門', 36, 5.8, '楼 7.0・棟 8.2'], ['中門', 36, 17, '棟 6.1'], ['金堂', 36, 32, '下 4.6／上 6.2・棟 8.0'], ['講堂', 34, 51.5, '軒 6.2・棟 7.7'], ['五重塔', 66, 32, '4.6〜13.6'], ['鐘楼', 12.5, 26.5, '4.6'],
  ['弁天堂', 4, 13.7, '棟 4.5'], ['経蔵', -15, 18, '棟 6.1'], ['奥の院', 86.5, 57.3, '9.2'], ['雲の池', 10.5, 14, '−1.8'], ['御神木', 72, 12.6, 'フック 8.6'], ['灯籠渡り', 70.3, 53.6, '3.5'], ['手水舎', 76.3, 17.6, '3.0'], ['西僧房', -2.2, 53, '棟 6.1 ×3'], ['東僧房', 84.2, 30, '棟 6.1 ×2'], ['裏山', 80, 49, '2.3／4.6／6.9'], ['回廊', 54, 37, '軒先 4.3・棟 4.9'], ['外周の築地塀', 62, 3.5, '3.5（上を走る）']];
const pondRect = `<rect x="${X(-6)}" y="${Y(34)}" width="${22 * S}" height="${24 * S}" fill="#bdd0db"/>`;
const labels = () => NAMES.map(([t, e, n, h]) => text(X(e), Y(n) - 2, t, { size: 15, bold: true, halo: PAPER, haloW: 4 }) + text(X(e), Y(n) + 13, h + ' m', { size: 10.5, halo: PAPER, haloW: 3 })).join('');
const zipLines = () => MAP.zips.map(z => line([[z.a[0], z.a[1]], [z.b[0], z.b[1]]], '#2a6fb0', { w: 2.2, dash: '7 5', arrow: 'arrZip' })).join('');
const defs5 = `<defs>${arrowDefs('arrZip', '#2a6fb0')}${arrowDefs('arrInk', INK)}</defs>`;
fs.writeFileSync(path.join(outDir, 'plan.svg'), svg(PW, PH, '暁鐘の寺 v7 の平面図。南の山門から北へ、中門・金堂・講堂が一直線に並ぶ。回廊の東に五重塔、西に鐘楼と雲の池', defs5 + planBase() + zipLines() + labels()));
// 動線図：赤茶＝外周の塀の輪、紺＝回廊の輪、橙＝区画をつなぐ塀・渡廊、緑＝僧房の棟、青の破線＝綱
{ let o = defs5 + planBase({ grid: false });
  const RED = '#a8432c', NAVY = '#27406b', ORA = '#d9801a', GRN = '#2f7d32';
  o += line([[30, 3.5], [-22.5, 3.5], [-22.5, 60.5], [76, 60.5]], RED, { w: 5, op: 0.85 }) + line([[42, 3.5], [92.5, 3.5], [92.5, 43]], RED, { w: 5, op: 0.85 });
  o += line([[18, 17], [18, 47], [24, 47]], NAVY, { w: 5, op: 0.85 }) + line([[48, 47], [54, 47], [54, 17], [44, 17]], NAVY, { w: 5, op: 0.85 }) + line([[28, 17], [18, 17]], NAVY, { w: 5, op: 0.85 }) + line([[31, 17], [41, 17]], NAVY, { w: 5, op: 0.85 });
  for (const p of [[[36, 9], [36, 14]], [[20, 32], [26, 32]], [[46, 32], [52, 32]], [[36, 39], [36, 45]], [[56.7, 32], [59.7, 32]], [[56, 24.2], [77, 24.2], [80, 24.4]], [[56, 47], [71.4, 47], [74.7, 47]], [[-8, 4.4], [-8, 40]], [[-8, 39.5], [13, 39.5], [16, 39]], [[3.1, 39.5], [3.1, 17.7]], [[-8, 17], [0, 17]], [[-9.4, 18], [-11, 18]]]) o += line(p, ORA, { w: 4, op: 0.9 });
  for (const p of [[[-14.2, 39], [-14.2, 57]], [[-2.2, 40.2], [-2.2, 60]], [[9.3, 40.2], [9.3, 57]], [[-14.2, 50], [9.3, 50], [16, 44]], [[84.2, 4.5], [84.2, 40], [84.2, 57]], [[36, 45], [36, 58]], [[26, 25.6], [46, 25.6], [46, 38.4], [26, 38.4], [26, 25.6]]]) o += line(p, GRN, { w: 3.2, op: 0.85 });
  o += zipLines();
  const lg = [[RED, '外周の築地塀（一周。3.5 m）'], [NAVY, '回廊の屋根（金堂を囲む輪。4.6 m）'], [ORA, '輪と区画をつなぐ塀・灯籠・石幢・渡廊'], [GRN, '建物の棟と屋根の上'], ['#2a6fb0', '綱（下り一方通行）']];
  lg.forEach(([c, t], i) => { o += `<rect x="${X(57.5)}" y="${Y(21) + i * 17}" width="20" height="5" fill="${c}"/>` + text(X(60), Y(21) + 6 + i * 17, t, { size: 11.5, anchor: 'start', halo: PAPER }); });
  fs.writeFileSync(path.join(outDir, 'routes.svg'), svg(PW, PH, '動線図。外周の塀の輪と回廊の輪の二重の輪を、塀・灯籠・渡廊がつなぐ', o + NAMES.slice(0, 9).map(([t, e, n]) => text(X(e), Y(n), t, { size: 13, bold: true, halo: PAPER, haloW: 4 })).join(''))); }
const ISO = [['山門', 36, 5.8, 9.6], ['中門', 36, 17, 7.3], ['金堂', 36, 32, 9.4], ['講堂', 36, 51.5, 9], ['五重塔', 66, 32, 18.4], ['鐘楼', 12.5, 26.5, 9.6], ['弁天堂', 4, 13.7, 5.6], ['経蔵', -15, 18, 7.2], ['奥の院', 86.5, 57.3, 10.6], ['西僧房', -2.2, 50, 7.4], ['東僧房', 84.2, 30, 7.4]];
iso('iso-se.svg', { yaw: 32, pitch: 36, label: '立体図。南東の上から見た v5', names: ISO });
iso('iso-s.svg', { yaw: 0, pitch: 40, label: '立体図。南の正面の上から見た v5（軸が奥へ伸びる）', names: ISO });
iso('iso-nw.svg', { yaw: 212, pitch: 36, label: '立体図。北西の上から見た v5', names: ISO });
console.log('drawn');
