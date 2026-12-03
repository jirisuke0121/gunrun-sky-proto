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
function gimmicks({ numbers = true } = {}) {
  let o = '';
  for (const Z of MAP.zips) o += `<line x1="${f1(X(Z.a[0]))}" y1="${f1(Y(Z.a[1]))}" x2="${f1(X(Z.b[0]))}" y2="${f1(Y(Z.b[1]))}" stroke="${GIM}" stroke-width="2.6" stroke-dasharray="9 5" marker-end="url(#arrGim)"/><circle cx="${f1(X(Z.a[0]))}" cy="${f1(Y(Z.a[1]))}" r="3.5" fill="${GIM}"/>`;
  for (const b of MAP.bars) { const px = -b.dN, pn = b.dE, w = b.width / 2; o += `<line x1="${f1(X(b.e - px * w))}" y1="${f1(Y(b.n - pn * w))}" x2="${f1(X(b.e + px * w))}" y2="${f1(Y(b.n + pn * w))}" stroke="${GIM}" stroke-width="4" stroke-linecap="round"/>`; }
  for (const b of MAP.barrels) o += `<circle cx="${f1(X(b.e))}" cy="${f1(Y(b.n))}" r="5" fill="#c33b25" stroke="${INK}" stroke-width="1"/><line x1="${f1(X(b.e))}" y1="${f1(Y(b.n))}" x2="${f1(X(b.land[0]))}" y2="${f1(Y(b.land[1]))}" stroke="${GIM}" stroke-width="1.6" stroke-dasharray="3 3" marker-end="url(#arrGim)"/>`;
  for (const p of MAP.pads) o += `<circle cx="${f1(X(p.at[0]))}" cy="${f1(Y(p.at[1]))}" r="8" fill="#f2c230" stroke="${INK}" stroke-width="1.2"/><line x1="${f1(X(p.at[0]))}" y1="${f1(Y(p.at[1]) - 9)}" x2="${f1(X(p.land[0]))}" y2="${f1(Y(p.land[1]))}" stroke="${GIM}" stroke-width="2" stroke-dasharray="3 3" marker-end="url(#arrGim)"/>`;
  for (const r of MAP.ropes) { const e2 = r.park[0] + r.dE * (r.land.edge + 2), n2 = r.park[1] + r.dN * (r.land.edge + 2); o += `<circle cx="${f1(X(r.park[0]))}" cy="${f1(Y(r.park[1]))}" r="5" fill="${PAPER}" stroke="${GIM}" stroke-width="2.4"/><line x1="${f1(X(r.park[0]))}" y1="${f1(Y(r.park[1]))}" x2="${f1(X(e2))}" y2="${f1(Y(n2))}" stroke="${GIM}" stroke-width="1.8" stroke-dasharray="3 3" marker-end="url(#arrGim)"/>`; }
  for (const L of MAP.ladders) o += `<g transform="translate(${f1(X(L.e + L.dE * 0.4))},${f1(Y(L.n + L.dN * 0.4))})"><rect x="-6" y="-6" width="12" height="12" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/><path d="M-3 -6V6M3 -6V6M-3 -2H3M-3 2H3" stroke="${INK}" stroke-width="1.1" fill="none"/></g>`;
  for (const s of solids) if (s.wallrun) { const f = s.wallrun, horizontal = f === 'n' || f === 's', at = f === 'n' ? s.n1 + 0.5 : f === 's' ? s.n0 - 0.5 : f === 'e' ? s.e1 + 0.5 : s.e0 - 0.5;
    o += horizontal ? `<line x1="${f1(X(s.e0 + 1.5))}" y1="${f1(Y(at))}" x2="${f1(X(s.e1 - 1.5))}" y2="${f1(Y(at))}" stroke="${GIM}" stroke-width="3" marker-start="url(#arrGim)" marker-end="url(#arrGim)"/>` : `<line x1="${f1(X(at))}" y1="${f1(Y(s.n0 + 1.5))}" x2="${f1(X(at))}" y2="${f1(Y(s.n1 - 1.5))}" stroke="${GIM}" stroke-width="3" marker-start="url(#arrGim)" marker-end="url(#arrGim)"/>`; }
  { const sl = solids.filter(s => s.slide); if (sl.length) o += `<line x1="${f1(X(86.5))}" y1="${f1(Y(44.5))}" x2="${f1(X(67))}" y2="${f1(Y(44.5))}" stroke="${GIM}" stroke-width="3" stroke-dasharray="1 0" marker-end="url(#arrGim)"/>`; }
  if (byId['lantern-1']) o += `<path d="M${f1(X(36))} ${f1(Y(7))}L${f1(X(36))} ${f1(Y(21.4))}M${f1(X(22))} ${f1(Y(27))}L${f1(X(32.9))} ${f1(Y(27))}" fill="none" stroke="${GIM}" stroke-width="2" stroke-dasharray="6 4" marker-end="url(#arrGim)"/>`;
  for (const h of MAP.hooks) o += `<path d="M${f1(X(h.at[0]))} ${f1(Y(h.at[1]) - 6)}l6 6l-6 6l-6 -6z" fill="${HUMAN}" stroke="${PAPER}" stroke-width="1"/>`;
  if (numbers) {
    // 1〜6 = 歩いて上がる所（だれでも）、7〜15 = 人だけの仕掛け
    const N = [[25.4, 31, 1], [46, 9.7, 2], [50.5, 29.6, 3], [12, 54.2, 4], [20.2, 56.4, 5], [51.8, 56.4, 5], [57.2, 19.6, 6],
      [19.5, 14.2, 7], [61.6, 19.4, 8], [19.6, 41.2, 9], [27.4, 30.2, 10], [57.4, 37.4, 11], [38.2, 14.4, 12], [25.2, 24.8, 12], [55.6, 42.6, 12], [38.6, 31, 13], [60.4, 46.5, 14], [8, 25.2, 15],
      ...(byId['kuri'] ? [[16.5, 0.6, 16], [16, 63.6, 16], [57, 63.6, 16], [-25.4, 48, 16], [95.4, 20.5, 16], [78, 47.6, 17], [32.6, 16, 18], [29.6, 29.6, 18], [70, 54.5, 19],
        [-17, 28.4, 20], ...(byId['naya'] ? [[-17, 16.6, 20]] : []), [-17.5, 49.4, 20], [0.4, 39.4, 25], [77.5, 32.8, 21], [-3.6, 45.4, 22], [4, 18.5, 23], [4, 45.5, 23], [68, 7.5, 23], [68, 44.5, 23], [75.5, 28.6, 24]] : []),
      ...(MAP.gables && MAP.gables.length ? [[13, 24.2, 30], [40.2, 12, 31], [40.2, 33, 31], [46.5, 18.8, 32], [14.8, 5, 33], [57.2, 53.4, 33], [55, 21, 34], [47, 37.6, 31]] : []),
      ...(byId['wall-garden'] ? [[-16.6, 25.5, 35], [56, 33, 36], [79.6, 20.5, 37]] : [])];
    for (const [e, n, k] of N) o += callout(e, n, k, k <= 6 || (k >= 20 && k < 30) ? '#4a4138' : k >= 30 ? '#a8432c' : GIM);
  }
  return o;
}
function planLabels() {
  let o = '';
  const L = [['山門', 33.6, 4.2, 7], ['拝殿', 37.6, 45.9, 8], ['本殿', 37.6, 56.6, 8], ['五重塔', 16, 31.4, 17], ['鐘楼', 62.5, 28.4, 4.6], ['鼓楼', 37.9, 23.5, 3.5], ['弁天堂', 54, 13.2, 3.5], ['経蔵', 7.4, 7.4, 4.6], ['宝蔵', 65, 56.6, 4.6], ['雲の池', ...(byId['roka'] ? [61.6, 15.6] : [53, 32.2]), -1.8], ['庭', 28, 37, 0],
    ...(byId['kuri'] ? [['庫裏', -5.5, 8.4, 6.1], ['僧坊', -5.5, 30, 6.1], ['講堂', -5.5, 52.6, 6.1], ...(byId['naya'] ? [['納屋', -18, 9, 3.5], ['浴室', -18, 21, 6.1]] : [['庫裏の庭', -18.6, 21, 0]]), ['書院', -18, 40, 6.1], ['茶所', -18, 55, 6.1], ['裏山', 84, 53, 4.6], ['奥の院', 90.5, 53.6, 9.2], ['沢', 87.5, 21, 2.3]] : [])];
  for (const [t, e, n, h] of L) o += text(X(e), Y(n), t, { size: 19, bold: true, fill: lightOn(h) ? '#fff' : INK, halo: lightOn(h) ? '#3a2622' : PAPER, haloW: 3 });
  const H = [[38.6, 4.6, '7.0 m', 1], [26, 3.8, '4.6'], [49, 3.8, '4.6'], [4.3, 46, '4.6'], [67.7, 46, '4.6'], [8, 59.3, '4.6'], [53.3, 59.3, '4.6'], [19.7, 3.8, '3.4'], [37.6, 48.2, '棟 9.2 m', 1], [37.6, 51.4, '6.2', 1], [37.6, 58.6, '棟 9.2 m', 1], [38.2, 21.9, '3.5 m'], [54, 11.3, '棟 4.5 m'], [62.5, 24.6, '4.6 m'], [...(byId['roka'] ? [61.6, 13.8] : [53, 30.4]), '−1.8 m'], [28, 35.2, '0 m'], [7.4, 5.5, '棟 6.1 m', 1], [65, 54.7, '棟 6.1 m', 1], [16, 33.4, '4.6〜13.6 m', 1],
    ...(byId['kuri'] ? [[-5.5, 6.3, '棟 6.1 m', 1], [-5.5, 28.1, '棟 6.1 m', 1], [-5.5, 50.5, '棟 6.1 m', 1], ...(byId['naya'] ? [[-18, 19, '棟 6.1 m', 1], [-18, 26, '3.5']] : [[-18.6, 19, '0 m']]), [-18, 38, '棟 6.1 m', 1], [-18, 53, '棟 6.1 m', 1], [-5.5, 15, '3.5'], [-5.5, 22, '3.5'], [-5.5, 59, '3.5'], [-18, 33, '3.5'], [-18, 59, '3.5'],
      [72.5, 12, '0'], [78, 12, '2.3'], [84, 12, '4.6'], [90.5, 12, '6.9', 1], [84, 51.1, '4.6 m'], [90.5, 51.7, '9.2 m', 1], [87.5, 19.1, '2.3 m'], [78, 56, '2.3'], [90.5, 36, '6.9', 1], [36, 13.2, '3.6'], [36, 19, '3.6'], [28, 27, '3.6']] : [])];
  for (const [e, n, t, light] of H) o += text(X(e), Y(n), t, { size: 12.5, fill: light ? '#fff' : '#4a3f35' });
  return o;
}
fs.writeFileSync(path.join(outDir, 'plan.svg'), svg(PW, PH, 'お寺マップの平面図。北に本堂、西に五重塔、東に鐘楼と雲の池、南に山門、まんなかに鼓楼。外周を回廊の屋根が囲む。', defs + planBase() + `<g class="lay-gim">${gimmicks()}</g><g class="lay-lab">${planLabels()}</g>`
  + `<g class="lay-cut"><line x1="${X(EMIN + 0.5)}" y1="${Y(26.5)}" x2="${X(EMAX - 0.5)}" y2="${Y(26.5)}" stroke="${INK}" stroke-width="1" stroke-dasharray="14 4 2 4"/>${text(X(EMIN - 0.6), Y(26.5) + 5, 'A', { size: 15, bold: true })}${text(X(EMAX + 0.8), Y(26.5) + 5, 'A′', { size: 15, bold: true })}<line x1="${X(36)}" y1="${Y(-1.5)}" x2="${X(36)}" y2="${Y(65.5)}" stroke="${INK}" stroke-width="1" stroke-dasharray="14 4 2 4"/>${text(X(36), Y(-1.5) + 15, 'B', { size: 15, bold: true })}${text(X(36), Y(65.5) - 5, 'B′', { size: 15, bold: true })}</g>`));

// ───────── 断面図（切った面の箱＋奥に見える箱の影）─────────
function section({ axis, at, file, label, extra = () => '', range, behindRange }) {
  const Ssec = 12, padL = 46, padB = 40, padT = 24, hMax = 18, hMin = -2.6, span = range[1] - range[0];
  const W = span * Ssec + padL + 20, H = (hMax - hMin) * Ssec + padB + padT;
  const U = v => padL + (v - range[0]) * Ssec, V = h => padT + (hMax - h) * Ssec;
  const lo = s => axis === 'N' ? s.e0 : s.n0, hi = s => axis === 'N' ? s.e1 : s.n1, c0 = s => axis === 'N' ? s.n0 : s.e0, c1 = s => axis === 'N' ? s.n1 : s.e1;
  let o = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  for (let h = 0; h <= 16; h += 2) o += `<line x1="${padL}" y1="${V(h)}" x2="${W - 20}" y2="${V(h)}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + text(padL - 6, V(h) + 4, h, { size: 12, anchor: 'end', fill: '#7a6f60' });
  o += text(padL - 6, padT - 8, '高さ（m）', { size: 12, anchor: 'start', fill: '#7a6f60' });
  // 奥（切る面より向こう）に見える箱：淡い影
  const behind = MAP.solids.filter(s => s.id !== 'base' && (behindRange ? c0(s) >= behindRange[0] && c0(s) < behindRange[1] : axis === 'E' ? c1(s) < at : c0(s) > at) && s.h1 > 0.3 && s.kind !== 'ground' && s.kind !== 'pond').sort((a, b) => c0(b) - c0(a));
  for (const s of behind) o += `<rect x="${f1(U(lo(s)))}" y="${f1(V(s.h1))}" width="${f1((hi(s) - lo(s)) * Ssec)}" height="${f1((s.h1 - Math.max(s.h0, 0)) * Ssec)}" fill="#e7dfcf" stroke="#cfc4ad" stroke-width="0.5"/>`;
  const cut = MAP.solids.filter(s => c0(s) <= at && c1(s) >= at).sort((a, b) => (a.kind === 'ground') - (b.kind === 'ground') || a.h1 - b.h1);
  for (const s of cut) o += `<rect x="${f1(U(lo(s)))}" y="${f1(V(s.h1))}" width="${f1((hi(s) - lo(s)) * Ssec)}" height="${f1((s.h1 - Math.max(s.h0, hMin)) * Ssec)}" fill="${s.id === 'base' ? '#cdbfa3' : shade(KIND[s.kind] || '#ccc', s.kind === 'ground' ? 0.93 : 1)}" stroke="${INK}" stroke-width="${s.stair ? 0.3 : 0.9}"/>`;
  o += `<line x1="${padL}" y1="${V(0)}" x2="${W - 20}" y2="${V(0)}" stroke="${INK}" stroke-width="0.5" stroke-opacity="0.4"/>`;
  for (let v = Math.ceil(range[0] / 10) * 10; v <= range[1]; v += 10) o += text(U(v), H - padB + 16, v, { size: 12, fill: '#7a6f60' }) + `<line x1="${U(v)}" y1="${V(hMin)}" x2="${U(v)}" y2="${V(hMin) + 5}" stroke="#7a6f60" stroke-width="0.8"/>`;
  o += text(W - 22, H - padB + 32, axis === 'N' ? '東へ（m）→' : '北へ（m）→', { size: 12, anchor: 'end', fill: '#7a6f60' });
  // 人の大きさ（1.75 m）
  const man = (u, h) => `<g stroke="${HUMAN}" stroke-width="1.8" fill="none" stroke-linecap="round"><circle cx="${f1(U(u))}" cy="${f1(V(h + 1.6))}" r="1.9" fill="${HUMAN}"/><path d="M${f1(U(u))} ${f1(V(h + 1.42))}V${f1(V(h + 0.7))}M${f1(U(u))} ${f1(V(h + 0.7))}L${f1(U(u - 0.28))} ${f1(V(h))}M${f1(U(u))} ${f1(V(h + 0.7))}L${f1(U(u + 0.28))} ${f1(V(h))}M${f1(U(u - 0.3))} ${f1(V(h + 1.05))}H${f1(U(u + 0.3))}"/></g>`;
  o += extra({ U, V, Ssec, man, W, H });
  fs.writeFileSync(path.join(outDir, file), svg(W, H, label, defs + o));
}
// 実測の軌跡を断面に重ねる（axis で見た横の座標と高さ）
const tracePath = (id, U, V, pick, color = HUMAN, width = 2.2) => {
  const t = traces[id]; if (!t) return '';
  let d = '', pen = false, out = '';
  for (const p of t.path) { d += `${pen ? 'L' : 'M'}${f1(U(pick(p)))} ${f1(V(p[2] + 0.02))}`; pen = true; }
  out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return out;
};
const arc = (from, land, g = 20) => { // blast-barrels.js の blastArc と同じ式（樽・太鼓）
  const rise = land[2] - from[2], up = Math.min(17.5, Math.max(11, Math.sqrt(2 * g * Math.max(0.5, rise + 1.1)))), time = (up + Math.sqrt(Math.max(up * up - 2 * g * rise, 0))) / g;
  const pts = []; for (let i = 0; i <= 24; i++) { const t = time * i / 24; pts.push([from[0] + (land[0] - from[0]) * i / 24, from[1] + (land[1] - from[1]) * i / 24, from[2] + up * t - g * t * t / 2]); }
  return { pts, up, time, apex: from[2] + up * up / (2 * g), speed: Math.hypot(land[0] - from[0], land[1] - from[1]) / time };
};
const arcPath = (a, U, V, pick, color = GIM) => `<path d="${a.pts.map((p, i) => `${i ? 'L' : 'M'}${f1(U(pick(p)))} ${f1(V(p[2]))}`).join('')}" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="6 4" marker-end="url(#arrGim)"/>`;
const taiko = arc(MAP.pads[0].at, MAP.pads[0].land), barrelS = arc([36, 15.5, 1.12], [36, 22.3, 3.5]);
section({ axis: 'E', at: 36, range: [1, 63], file: 'section-b.svg', label: '断面図 B–B′（南から北へ。山門・鼓楼・向拝・拝殿・石の間・本殿・北回廊）',
  extra: ({ U, V, man }) => arcPath(taiko, U, V, p => p[1]) + arcPath(barrelS, U, V, p => p[1]) + tracePath('hall-trench', U, V, p => p[1])
    + `<circle cx="${f1(U(15.5))}" cy="${f1(V(0.56))}" r="5" fill="#c33b25" stroke="${INK}"/><rect x="${f1(U(25.1))}" y="${f1(V(3.5 + 0.5))}" width="${f1(1.4 * 12)}" height="6" rx="2" fill="#f2c230" stroke="${INK}"/>`
    + man(5, 7) + man(11, 0) + man(46.5, 8) + man(58.5, 8)
    + text(U(5.4), V(12.1), '山門の楼', { size: 14, bold: true }) + text(U(24.5), V(6.1), '鼓楼', { size: 14, bold: true }) + text(U(46.5), V(12.2), '拝殿', { size: 14, bold: true }) + text(U(57), V(12.2), '本殿', { size: 14, bold: true }) + text(U(51.7), V(4.2), '石の間', { size: 12 })
    + text(U(40.7), V(5.4), '向拝', { size: 12 }) + text(U(35.5), V(10.2), `太鼓の跳び ${f1(taiko.time)} 秒`, { size: 12, fill: GIM, halo: PAPER }) + text(U(18.8), V(5.6), '樽', { size: 12, fill: GIM, halo: PAPER })
    + text(U(62.6), V(12.4), '塀', { size: 12 }) + text(U(1.6), V(11.2), '塀', { size: 12 }) });
section({ axis: 'N', at: 26.5, range: [EMIN + 1, EMAX - 1], file: 'section-a.svg', label: '断面図 A–A′（西から東へ。西回廊・五重塔の南面・鼓楼・雲の池・飛び石・鐘楼・東回廊）', behindRange: [26.6, 38.4],
  extra: ({ U, V, man }) => `<rect x="${f1(U(44))}" y="${f1(V(-0.5))}" width="${f1(22 * 12)}" height="${f1(1.3 * 12)}" fill="#dfe9ee" opacity="0.55"/>` + tracePath('stones', U, V, p => p[0]) + man(4, 4.6) + man(28, 0) + man(36, 3.5) + man(62, 4.6)
    + text(U(16), V(17.6), '五重塔（奥に胴と屋根）', { size: 14, bold: true }) + text(U(36), V(5.4), '鼓楼', { size: 14, bold: true }) + text(U(62.5), V(9.2), '鐘楼', { size: 14, bold: true }) + text(U(49), V(-2.3), '雲の池（底 −1.8 m）', { size: 12 })
    + text(U(47.9), V(1.9), '飛び石', { size: 12, halo: PAPER }) + text(U(-22.6), V(10.7), '塀 10 m', { size: 11.5, anchor: 'start' }) + text(U(93), V(14.1), '塀 13.4 m', { size: 11.5, anchor: 'end' }) + text(U(4.4), V(6.6), '西回廊', { size: 11.5, halo: PAPER }) + text(U(67.6), V(9), '東回廊', { size: 12 }) });

// ───────── 立体図（等角。南東の上から）─────────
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
iso('iso-se.svg', { yaw: 32, pitch: 36, label: '立体図。南東の上から見たお寺マップ', names: [['僧坊町', -11.5, 30, 7.5], ['裏山', 84, 30, 8.5], ['奥の院', 90.5, 53, 10.6], ['山門', 36, 5, 8.2], ['拝殿', 36, 46.5, 9.2], ['本殿', 36, 57.5, 9.2], ['五重塔', 16, 32, 18.4], ['鐘楼', 62.5, 26.5, 9.6], ['鼓楼', 36, 24.5, 4.6], ['弁天堂', 54, 13.7, 4.7], ['経蔵', 7.4, 8, 5.8], ['宝蔵', 65, 57, 5.8]] });
iso('iso-nw.svg', { yaw: 212, pitch: 36, label: '立体図。北西の上から見たお寺マップ（本殿の背と五重塔の西）', names: [['僧坊町', -11.5, 30, 7.5], ['裏山', 84, 30, 8.5], ['奥の院', 90.5, 53, 13], ['山門', 36, 5, 11.2], ['拝殿', 36, 46.5, 9.2], ['本殿', 36, 57.5, 12.4], ['五重塔', 16, 32, 18.4], ['鐘楼', 62.5, 26.5, 9.6], ['鼓楼', 36, 24.5, 4.6], ['弁天堂', 54, 13.7, 4.7], ['経蔵', 7.4, 8, 9], ['宝蔵', 65, 57, 9]] });

// ───────── 五重塔：各層の平面（階段と吹き抜け）─────────
(function pagodaTiers() {
  const s2 = 15, cell = 13.2 * s2 + 34, W = cell * 2 + 10, H = cell * 2 + 34, tops = [4.6, 7.6, 10.6, 13.6], names = ['初層 4.6 m', '二層 7.6 m', '三層 10.6 m', '四層 13.6 m'];
  let o = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  tops.forEach((top, k) => {
    const ox = 14 + (k % 2) * cell, oy = 30 + Math.floor(k / 2) * cell, x = e => ox + (e - 9.5) * s2, y = n => oy + (38.6 - n) * s2;
    o += text(ox + 6.6 * s2, oy - 10, names[k], { size: 15, bold: true });
    o += `<rect x="${x(9.5)}" y="${y(38.6)}" width="${14.4 * s2}" height="${13.2 * s2}" fill="#f1ead9" stroke="none"/>`;
    for (const s of MAP.solids) {
      if (!(s.e0 >= 9.4 && s.e1 <= 23.7 && s.n0 >= 25.4 && s.n1 <= 38.6)) continue;
      if (s.id === 'pagoda-body') { o += `<rect x="${f1(x(s.e0))}" y="${f1(y(s.n1))}" width="${f1((s.e1 - s.e0) * s2)}" height="${f1((s.n1 - s.n0) * s2)}" fill="${KIND.wall}" stroke="${INK}" stroke-width="1"/>` + text(x(16), y(31.7), '胴', { size: 13 }); continue; }
      if (Math.abs(s.h1 - top) < 0.01 && !s.stair) o += `<rect x="${f1(x(s.e0))}" y="${f1(y(s.n1))}" width="${f1((s.e1 - s.e0) * s2)}" height="${f1((s.n1 - s.n0) * s2)}" fill="${KIND.wood}" stroke="${INK}" stroke-width="0.7"/>`;
      if (s.stair && s.h1 > top + 0.01 && s.h1 <= top + 3.01 && s.h0 <= top) o += `<rect x="${f1(x(s.e0))}" y="${f1(y(s.n1))}" width="${f1((s.e1 - s.e0) * s2)}" height="${f1((s.n1 - s.n0) * s2)}" fill="${shade(KIND.wood, 1.18)}" stroke="${INK}" stroke-width="0.4"/>`;
      if (s.stair && s.h1 <= top + 0.01 && s.h1 > top - 3.01 && k > 0 && s.stair.startsWith('stair-pagoda') && s.stair !== 'stair-pagoda-0') o += `<rect x="${f1(x(s.e0))}" y="${f1(y(s.n1))}" width="${f1((s.e1 - s.e0) * s2)}" height="${f1((s.n1 - s.n0) * s2)}" fill="none" stroke="${INK}" stroke-width="0.4" stroke-dasharray="2 2"/>`;
      if (k === 0 && (s.stair === 'stair-pagoda-0' || s.id === 'stair-pagoda-0-top')) o += `<rect x="${f1(x(s.e0))}" y="${f1(y(s.n1))}" width="${f1((s.e1 - s.e0) * s2)}" height="${f1((s.n1 - s.n0) * s2)}" fill="${KIND.stone}" stroke="${INK}" stroke-width="0.4"/>`;
    }
    const up = [[[22.8, 27.5], [22.8, 35.4], '庭から', [20.5, 30.6]], [[18.6, 37.25], [13.4, 37.25], '二層へ', [16, 36.0]], [[10.6, 34.6], [10.6, 29.4], '三層へ', [12.3, 32.3]], [[13.4, 26.75], [18.6, 26.75], '四層へ', [16, 28.0]]];
    const draw = (a, b, label, at, color) => `<line x1="${f1(x(a[0]))}" y1="${f1(y(a[1]))}" x2="${f1(x(b[0]))}" y2="${f1(y(b[1]))}" stroke="${color}" stroke-width="2.4" marker-end="url(#arrHuman)"/>` + text(x(at[0]), y(at[1]) + 4, label, { size: 12, bold: true, fill: color, halo: KIND.wood, haloW: 3 });
    if (k === 0) o += draw(...up[0], HUMAN);
    if (k < 3) o += draw(...up[k + 1], HUMAN);
    if (k === 2) o += `<circle cx="${f1(x(21))}" cy="${f1(y(30.5))}" r="5" fill="${GIM}"/>` + text(x(18.7), y(30.5) + 4, '綱→鼓楼', { size: 12, bold: true, fill: GIM, anchor: 'end', halo: KIND.wall }) + (byId['noboriro-1'] ? text(x(11.4), y(36.8) + 4, '←登廊（僧坊の棟）', { size: 11.5, bold: true, fill: HUMAN, anchor: 'start', halo: KIND.wall }) : '');
    if (k === 3) o += `<circle cx="${f1(x(20.6))}" cy="${f1(y(36.6))}" r="5" fill="${GIM}"/>` + text(x(20.6) - 8, y(36.6) + 4, '綱→拝殿', { size: 12, fill: GIM, anchor: 'end', halo: KIND.wood });
    if (k === 0) o += text(x(11.4), y(32.4), '西回廊へ', { size: 11 }) + text(x(11.4), y(31.4), '3.0 m', { size: 11 });
    if (k === 1) o += text(x(11.4), y(27.9), '西回廊へ', { size: 11 }) + text(x(11.4), y(26.9), '大跳び', { size: 11 });
  });
  fs.writeFileSync(path.join(outDir, 'pagoda-tiers.svg'), svg(W, H, '五重塔の各層の平面。外側の半分が次の層へ上がる階段、内側の半分が平らな通路', defs + o));
})();

// ───────── 仕掛けの横顔（実測の軌跡）─────────
function profile(file, label, { range, hRange, pick, boxes, draw }) {
  const s3 = 22, padL = 40, padB = 34, padT = 18, W = (range[1] - range[0]) * s3 + padL + 16, H = (hRange[1] - hRange[0]) * s3 + padB + padT;
  const flip = range.flip, U = v => flip ? padL + (range[1] - v) * s3 : padL + (v - range[0]) * s3, V = h => padT + (hRange[1] - h) * s3;
  let o = `<rect width="${f1(W)}" height="${f1(H)}" fill="${PAPER}"/>`;
  for (let h = Math.ceil(hRange[0]); h <= hRange[1]; h += 1) o += `<line x1="${padL}" y1="${f1(V(h))}" x2="${f1(W - 16)}" y2="${f1(V(h))}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + (h % 2 === 0 ? text(padL - 6, V(h) + 4, h, { size: 12, anchor: 'end', fill: '#7a6f60' }) : '');
  for (const b of boxes) o += `<rect x="${f1(Math.min(U(b[0]), U(b[1])))}" y="${f1(V(b[3]))}" width="${f1(Math.abs(b[1] - b[0]) * s3)}" height="${f1((b[3] - Math.max(b[2], hRange[0])) * s3)}" fill="${b[4] || KIND.wall}" stroke="${INK}" stroke-width="0.9"/>`;
  o += draw({ U, V, s3, W, H });
  fs.writeFileSync(path.join(outDir, file), svg(W, H, label, defs + o));
}
const ev = (id, name) => (traces[id]?.events || []).filter(e => e.e.startsWith(name));
const dot = (U, V, p, pick, label, color = GIM, dy = -9) => `<circle cx="${f1(U(pick(p)))}" cy="${f1(V(p[2]))}" r="4" fill="${color}" stroke="${PAPER}" stroke-width="1"/>` + (label ? text(U(pick(p)), V(p[2]) + dy, label, { size: 11.5, fill: color, halo: PAPER }) : '');
profile('profile-torii.svg', '鳥居の連続スイングの横顔（実測の軌跡）。庭から3本の貫を渡って経蔵の屋根へ', { range: Object.assign([2, 32], { flip: true }), hRange: [-0.6, 7.6],
  boxes: [[2, 12, -0.6, 4.6, KIND.wall], [12, 32, -0.6, 0, KIND.ground], ...MAP.bars.filter(b => b.id.startsWith('torii')).map(b => [b.e - 0.2, b.e + 0.2, 0, b.h + 0.9, KIND.post])],
  draw: ({ U, V }) => MAP.bars.filter(b => b.id.startsWith('torii')).map(b => `<line x1="${f1(U(b.e - 1.3))}" y1="${f1(V(b.h + 0.75))}" x2="${f1(U(b.e + 1.3))}" y2="${f1(V(b.h + 0.75))}" stroke="${KIND.post}" stroke-width="5"/><circle cx="${f1(U(b.e))}" cy="${f1(V(b.h))}" r="4.5" fill="${GIM}" stroke="${INK}" stroke-width="0.8"/>` + text(U(b.e), V(b.h + 1.25), `貫 ${b.h} m`, { size: 12, halo: PAPER })).join('')
    + tracePath('torii', U, V, p => p[0]) + ev('torii', 'jump').map(e => dot(U, V, e.at, p => p[0], '跳ぶ', HUMAN, 16)).join('') + ev('torii', 'release').map(e => dot(U, V, e.at, p => p[0], '離す', GIM, 15)).join('')
    + text(U(7), V(5.1), '経蔵（軒 4.6・棟 6.1 m）', { size: 12 }) + text(U(29), V(-0.45), '庭 0 m', { size: 12 }) + text(U(27.5), V(6.9), `実測 ${traces.torii?.seconds ?? '-'} 秒`, { size: 13, bold: true, fill: HUMAN }) });
profile('profile-notch.svg', '回廊屋根の切り欠きの横顔（実測の軌跡、西回廊）。幅 3.4 m・深さ 1.2 m', { range: Object.assign([14, 28], { flip: true }), hRange: [-0.6, 7],
  boxes: [[14, 28, -0.6, 3.4, KIND.wall], [14, 20, 3.4, 4.6, KIND.roof], [23.4, 28, 3.4, 4.6, KIND.roof]],
  draw: ({ U, V }) => tracePath('notch', U, V, p => p[1]) + ev('notch', 'jump').map(e => dot(U, V, e.at, p => p[1], '跳ぶ', HUMAN)).join('')
    + `<line x1="${f1(U(20))}" y1="${f1(V(5.6))}" x2="${f1(U(23.4))}" y2="${f1(V(5.6))}" stroke="${INK}" stroke-width="1" marker-start="url(#arrInk)" marker-end="url(#arrInk)"/>` + text(U(21.7), V(5.85), '3.4 m', { size: 12 })
    + text(U(21.7), V(2.6), '底 3.4 m（庭から人は登れない・追手は登れる）', { size: 11.5 }) + text(U(16.6), V(3.9), '屋根 4.6 m', { size: 12, fill: '#fff' }) + text(U(25.8), V(3.9), '屋根 4.6 m', { size: 12, fill: '#fff' }) });
// 撞木：鉄棒の向きに沿った距離で描く
(function shumoku() {
  const b = MAP.bars.find(x => x.id === 'shumoku'), t = traces.shumoku; if (!t) return;
  const along = p => (p[0] - b.e) * b.dE + (p[1] - b.n) * b.dN, ben = byId.benten, bell = byId['bell-base'];
  profile('profile-shumoku.svg', '撞木の横顔（実測の軌跡）。鐘楼から雲の池を越えて弁天堂の屋根へ', { range: [-7, 14], hRange: [-2.2, 9],
    boxes: [[-7, -2.2, -2.6, 4.6, KIND.stone], [-2.2, 14, -2.6, -1.8, KIND.pond], [5.6, 13.2, -1.8, 3.5, KIND.wall]],
    draw: ({ U, V }) => `<line x1="${f1(U(0))}" y1="${f1(V(9))}" x2="${f1(U(0))}" y2="${f1(V(b.h))}" stroke="${INK}" stroke-width="1"/><rect x="${f1(U(-0.9))}" y="${f1(V(b.h + 0.18))}" width="${f1(1.8 * 22)}" height="8" rx="3" fill="${KIND.wood}" stroke="${INK}"/>`
      + `<path d="${t.path.slice(0, t.path.findIndex((p, i) => i > 20 && along(p) > 5.8 && p[3] === 'g') + 14).filter(p => along(p) > -6.5 && along(p) < 13.5).map((p, i) => `${i ? 'L' : 'M'}${f1(U(along(p)))} ${f1(V(p[2] + 0.02))}`).join('')}" fill="none" stroke="${HUMAN}" stroke-width="2.2" stroke-linejoin="round"/>`
      + ev('shumoku', 'jump').slice(0, 1).map(e => dot(U, V, e.at, along, '跳ぶ', HUMAN)).join('') + ev('shumoku', 'release').map(e => dot(U, V, e.at, along, '離す', GIM)).join('')
      + text(U(0), V(b.h + 0.75), `撞木 ${b.h} m`, { size: 12, halo: PAPER }) + text(U(-4.8), V(2.4), '鐘楼 4.6 m', { size: 12 }) + text(U(9.4), V(1.6), '弁天堂（軒 3.5 m）', { size: 12 }) + text(U(2.5), V(-1.55), '雲の池（底 −1.8 m）', { size: 11.5 }) });
})();
// 綱の横顔（3本を並べる）
(function zips() {
  const rows = [['zip-hall', '五重塔 四層 → 拝殿'], ['zip-drum', '五重塔 三層 → 鼓楼'], ['zip-bell', '拝殿 → 鐘楼']], s4 = 11, rowH = 150, W = 30 * s4 + 70, H = rows.length * rowH + 16;
  let o = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  rows.forEach(([id, name], k) => {
    const t = traces[id], Z = MAP.zips.find(z => z.id === ({ 'zip-hall': 'zip-pagoda-hall', 'zip-drum': 'zip-pagoda-drum', 'zip-bell': 'zip-hall-bell' })[id]); if (!t) return;
    const d = [Z.b[0] - Z.a[0], Z.b[1] - Z.a[1]], len = Math.hypot(...d), u = p => ((p[0] - Z.a[0]) * d[0] + (p[1] - Z.a[1]) * d[1]) / len, top = Math.max(Z.a[2], Z.b[2]) + 3.4, base = Math.min(Z.a[2], Z.b[2]) - 1;
    const sc = Math.min(s4, 110 / (top - base)), U = v => 50 + (v + 3) * s4, V = h => 16 + k * rowH + 22 + (top - h) * sc;
    o += text(12, 16 + k * rowH + 14, `${name}　長さ ${f1(len)} m・落差 ${f1(Z.a[2] - Z.b[2])} m・実測 ${t.seconds} 秒`, { size: 13, bold: true, anchor: 'start' });
    o += `<rect x="${f1(U(-3))}" y="${f1(V(Z.a[2]))}" width="${f1(4 * s4)}" height="${f1((Z.a[2] - base) * sc)}" fill="${KIND.wood}" stroke="${INK}" stroke-width="0.8"/><rect x="${f1(U(len - 1))}" y="${f1(V(Z.b[2]))}" width="${f1(7.5 * s4)}" height="${f1((Z.b[2] - base) * sc)}" fill="${KIND.wall}" stroke="${INK}" stroke-width="0.8"/>`;
    o += `<line x1="${f1(U(0))}" y1="${f1(V(Z.a[2] + 2.3))}" x2="${f1(U(len))}" y2="${f1(V(Z.b[2] + 2.3))}" stroke="${GIM}" stroke-width="2" stroke-dasharray="8 4"/>`;
    o += `<path d="${t.path.map((p, i) => `${i ? 'L' : 'M'}${f1(U(u(p)))} ${f1(V(p[2]))}`).join('')}" fill="none" stroke="${HUMAN}" stroke-width="2.2"/>`;
    o += text(U(-1), V(Z.a[2]) + 14, `${Z.a[2]} m`, { size: 11.5 }) + text(U(len + 2.6), V(Z.b[2]) + 14, `${Z.b[2]} m`, { size: 11.5 });
  });
  fs.writeFileSync(path.join(outDir, 'profile-zips.svg'), svg(W, H, '3本の綱の横顔（実測の軌跡）。終点から約 2.7 m 先に降りる', defs + o));
})();

// ───────── 動線図（高い道のつながり）─────────
(function routes() {
  let o = defs + planBase({ dim: true, grid: false });
  const line = (pts, color, o2 = {}) => `<polyline points="${pts.map(p => `${f1(X(p[0]))},${f1(Y(p[1]))}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${o2.w || 3}" stroke-linejoin="round" stroke-linecap="round"${o2.dash ? ` stroke-dasharray="${o2.dash}"` : ''}${o2.arrow ? ` marker-end="url(#${o2.arrow})"` : ''}${o2.op ? ` opacity="${o2.op}"` : ''}/>`;
  // 回廊屋根の輪（だれでも）
  o += line([[4.3, 4.3], [67.7, 4.3], [67.7, 59.7], [4.3, 59.7], [4.3, 4.3]], '#4a4138', { w: 5, op: 0.55 });
  for (const [e, n] of (byId['kuri'] ? [[58.2, 4.3], [67.7, 15.7], [67.7, 38.7], [4.3, 21.7], [4.3, 41.7]] : [[19.7, 4.3], [58.2, 4.3], [67.7, 15.7], [67.7, 38.7], [14.7, 59.7], [58.3, 59.7], [4.3, 21.7], [4.3, 41.7]])) o += `<circle cx="${f1(X(e))}" cy="${f1(Y(n))}" r="6.5" fill="${PAPER}" stroke="#4a4138" stroke-width="2"/>`;
  // だれでも歩ける上り口
  for (const pts of [[[50, 7], [42, 7], [40, 5]], [[16, 57], [8, 57], [8, 59.7]], [[52, 26.5], [59, 26.5], [62.5, 26.5], [67.7, 26.5]], [[22.8, 27], [22.8, 36.6], [20.5, 37.2], [13, 37.2], [10.6, 35], [10.6, 29], [13, 26.8], [19, 26.8], [20.5, 30]], [[20, 59.7], [27.5, 59.7]], [[52, 59.7], [44.5, 59.7]]]) o += line(pts, '#4a4138', { w: 3, arrow: 'arrInk' });
  // 人も追手も跳べる隙間
  o += line([[5.5, 32], [11, 32]], ZOMB, { w: 3, dash: '2 5' }) + line([[53.5, 4.5], [53.5, 12]], HUMAN, { w: 3, dash: '2 5' });
  // 人だけ
  for (const Z of MAP.zips) o += line([Z.a, Z.b], GIM, { w: 3.4, dash: '10 5', arrow: 'arrGim' });
  o += line([[30, 11], [24, 11], [19.5, 11], [15, 11], [8, 11]], GIM, { w: 3.4, arrow: 'arrGim' });
  o += line([[61.5, 24.4], [59, 21.1], [53.6, 13.9]], GIM, { w: 3.4, arrow: 'arrGim' });
  for (const b of MAP.barrels) o += line([[b.e, b.n], [b.land[0], b.land[1]]], GIM, { w: 2.4, dash: '3 4', arrow: 'arrGim' });
  o += line([[36, 25.8], [36, 45.2]], GIM, { w: 3, dash: '3 4', arrow: 'arrGim' });
  o += line([[63, 42.5], [63, 54]], GIM, { w: 2.4, dash: '3 4', arrow: 'arrGim' });
  o += line([[11, 27.5], [4.8, 27.5]], GIM, { w: 3, arrow: 'arrGim' });
  if (byId['kuri']) {
    // 僧坊町：屋根づたい（灰）と路地をまたぐ跳び（白抜きの点）、裏山：段ごとの道と石垣のよじ登り（青緑の点線）
    for (const pts of [[[-5.5, 5], [-5.5, 59]], ...(byId['naya'] ? [[[-18, 5], [-18, 59]], [[-18, 26], [-5.5, 26]]] : [[[-18, 33], [-18, 59]]]), [[-18, 37], [-5.5, 37]], [[-5.5, 30], [4.3, 30]], [[-5.5, 15.5], [4.3, 15.5]], [[67.7, 31.2], [84, 31.2]], [[78, 4], [78, 60]], [[84, 4], [84, 14.5]], [[84, 26.5], [84, 60]], [[90.5, 4], [90.5, 14.5]], [[90.5, 26.5], [90.5, 60]], [[84, 20.5], [91, 20.5]]]) o += line(pts, '#4a4138', { w: 4, op: 0.5 });
    for (const [e, n] of [[-5.5, 18.5], [-5.5, 45.5], ...(byId['naya'] ? [[-18, 15.5], [-18, 29.5], [-11.5, 26]] : []), [-11.5, 37], [0.3, 30], [0.3, 15.5]]) o += `<circle cx="${f1(X(e))}" cy="${f1(Y(n))}" r="5" fill="${PAPER}" stroke="#4a4138" stroke-width="1.8"/>`;
    for (const n of [9, 50]) o += line([[72.5, n], [89, n]], HUMAN, { w: 3, dash: '2 5', arrow: 'arrHuman' });
    if (byId['noboriro-1']) o += line([[-5.5, 36.8], [11.3, 36.8]], '#4a4138', { w: 4, op: 0.75, arrow: 'arrInk' });
    // v3：塀の上の道（赤茶）と、門・切り欠きを跳ぶ所（白抜きの点）
    if (byId['wall-tower-w']) {
      for (const pts of [[[6, 22], [29.2, 22], [34, 23.5]], [[37, 26.5], [42, 26.5]], [[42, 8.5], [42, 39.5], [66.5, 39.5]], [[42.6, 17], [50.5, 17]]]) o += line(pts, '#a8432c', { w: 4.5, op: 0.85 });
      // v4：庫裏の庭の塀・池の渡廊・拝殿の裳階・沢の岩
      if (byId['wall-garden']) { for (const pts of [[[-13.9, 33], [-13.9, 13.3], [-7, 13.3]], [[53.1, 39.5], [53.1, 17.9]], [[84, 14.5], [84, 26.5]]]) o += line(pts, '#a8432c', { w: 4.5, op: 0.85 });
        for (const [e, n] of [[-13.9, 29.6], [84, 17.3], [84, 23.7]]) o += `<circle cx="${f1(X(e))}" cy="${f1(Y(n))}" r="5" fill="${PAPER}" stroke="#a8432c" stroke-width="1.8"/>`; }
      for (const [e, n] of [[7.5, 22], [22.5, 22], [30.8, 22], ...(byId['gate-north'] ? [] : [[53.5, 39.5]]), [64.5, 39.5]]) o += `<circle cx="${f1(X(e))}" cy="${f1(Y(n))}" r="5" fill="${PAPER}" stroke="#a8432c" stroke-width="1.8"/>`;
    }
    // 壁走り（橙の両矢印）・苔の斜面・灯籠・綱は MAP.zips に含まれる
    for (const pts of [[[12.5, 3.4], [21, 3.4]], [[13.5, 60.6], [19, 60.6]], [[54, 60.6], [59.5, 60.6]], [[-22.6, 44.5], [-22.6, 51.5]], [[92.6, 16.5], [92.6, 24.5]]]) o += `<line x1="${f1(X(pts[0][0]))}" y1="${f1(Y(pts[0][1]))}" x2="${f1(X(pts[1][0]))}" y2="${f1(Y(pts[1][1]))}" stroke="${GIM}" stroke-width="4" marker-start="url(#arrGim)" marker-end="url(#arrGim)"/>`;
    o += line([[87, 44.5], [60, 44.5]], GIM, { w: 3.4, arrow: 'arrGim' });
    o += line([[36, 7], [36, 13.2], [36, 19], [36, 22]], GIM, { w: 2.6, dash: '6 4', arrow: 'arrGim' }) + line([[22, 27], [28, 27], [33, 26.6]], GIM, { w: 2.6, dash: '6 4', arrow: 'arrGim' });
    for (const [t, e, n] of [['僧坊', -5.5, 31.6], ['講堂', -5.5, 53], ['庫裏', -5.5, 9], ['書院', -18, 41], ['茶所', -18, 55.6], ...(byId['naya'] ? [['浴室', -18, 21.5], ['納屋', -18, 9]] : [['庫裏の庭', -18.6, 21]]), ['裏山', 84, 40], ['奥の院', 90.5, 55]]) o += text(X(e), Y(n), t, { size: 15, bold: true, halo: PAPER, haloW: 3.5 });
  }
  o += line([[36, 55.5], [36, 47.5]], '#4a4138', { w: 3, dash: '2 5' }) + line([[36, 47.5], [36, 55.5]], '#4a4138', { w: 0.01 });
  o += line([[MAP.ladders[0].e, 21], [MAP.ladders[0].e, 16.5]], '#4a4138', { w: 2.4, arrow: 'arrInk' });
  for (const [t, e, n, h] of [['山門', 36, 5.6, 7], ['拝殿', 30, 46.2, 8], ['本殿', 30, 57.3, 8], ['五重塔', 16, 32.6, 17], ['鐘楼', 62.5, 28.8, 4.6], ['鼓楼', 36, 22.4, 3.5], ['弁天堂', 56, 14.5, 3.5], ['経蔵', 7, 6.4, 4.6], ['宝蔵', 65, 57, 4.6]]) o += text(X(e), Y(n), t, { size: 17, bold: true, halo: PAPER, haloW: 4 });
  fs.writeFileSync(path.join(outDir, 'routes.svg'), svg(PW, PH, '動線図。赤茶は塀の上の道、灰色はだれでも通れる道と階段、紫の点線は人も追手も跳べる隙間、橙は人だけの道（綱・鉄棒・樽・太鼓・幟・大ジャンプ）', o));
})();

// ───────── 庭から高台へ戻るまでの秒（追手の経路の網の地上の点から）─────────
(function returnMap() {
  if (!nav) return;
  const N = nav.nodes.map(([x, y, z]) => ({ e: x + 36, n: 32 - z, h: y })), adj = N.map(() => []);
  for (const [f, t, k, len, climb] of nav.edges) if ((k === 0 && Math.abs(N[f].h - N[t].h) < 0.9) || (k === 1 && climb <= 2.0) || k === 2) adj[t].push([f, k === 1 ? len / 6 + 0.5 : len / 6]);
  // 高台へ戻れる入口（人）：位置と、そこから屋根に立つまでの秒（実測か式）
  const T = id => traces[id]?.seconds, E = [];
  const add = (name, e, n, h, sec, kind) => E.push({ name, e, n, h, sec, kind });
  add('山門の東の階段', 50.4, 7, 0, 1.6, 'stair'); add('本堂の裏の階段', 16.4, 57, 0, 1.6, 'stair'); add('鐘楼の石段（飛び石）', 43.5, 26.5, 0, T('stones') ?? 3.7, 'stair'); add('五重塔の大階段', 22.8, 26.6, 0, 1.7, 'stair');
  add('鳥居の連続スイング', 28.5, 11, 0, 2.5, 'gim'); for (const b of MAP.barrels) add(b.name, b.e, b.n, 0, 2.0, 'gim'); add('北東の幟', 63, 42.5, 0, 3.0, 'gim'); add('池の底のはしご', MAP.ladders[0].e, 18.3, -1.8, T('benten-ladder') ?? 2.6, 'gim');
  if (byId['kuri']) { add('路地の石段', -13.8, 30.3, 0, 1.4, 'stair'); add('百段', 75.2, 35.5, 0, 1.6, 'stair'); add('講堂のはしご', -5.5, 46.4, 0, 2.0, 'gim'); for (let n = 5; n <= 60; n += 5) if (!(n > 33 && n < 47)) add('裏山の石垣', 74.4, n, 0, 2.4, 'climb'); }
  const dist = new Float64Array(N.length).fill(1e9), heap = [];
  for (const en of E) { let best = -1, bd = 2.2; N.forEach((p, i) => { const d = Math.hypot(p.e - en.e, p.n - en.n) + Math.abs(p.h - en.h) * 3; if (d < bd) { bd = d; best = i; } }); if (best >= 0 && en.sec < dist[best]) { dist[best] = en.sec; heap.push([en.sec, best]); en.node = best; } }
  while (heap.length) { heap.sort((a, b) => a[0] - b[0]); const [d, i] = heap.shift(); if (d > dist[i]) continue; for (const [j, w] of adj[i]) if (d + w < dist[j]) { dist[j] = d + w; heap.push([d + w, j]); } }
  const low = N.map((p, i) => ({ ...p, t: dist[i] })).filter(p => p.h < 0.6);
  const color = t => t > 1e8 ? '#555' : t <= 3 ? '#2e8b57' : t <= 5 ? '#9bbf3b' : t <= 7 ? '#e9b824' : t <= 9 ? '#e07b1f' : '#c0392b';
  let o = defs + planBase({ dim: true, grid: false });
  for (const p of low) o += `<rect x="${f1(X(p.e) - 4.2)}" y="${f1(Y(p.n) - 4.2)}" width="8.4" height="8.4" rx="2" fill="${color(p.t)}" opacity="0.9"/>`;
  for (const en of E) if (en.kind !== 'climb') o += `<circle cx="${f1(X(en.e))}" cy="${f1(Y(en.n))}" r="8" fill="${PAPER}" stroke="${en.kind === 'gim' ? GIM : INK}" stroke-width="3"/>`;
  const ok = low.filter(p => p.t < 1e8), q = f => { const s = ok.map(p => p.t).sort((a, b) => a - b); return s[Math.floor((s.length - 1) * f)]; };
  const worst = [...ok].sort((a, b) => b.t - a.t).slice(0, 5);
  fs.writeFileSync(path.join(outDir, 'return-map.svg'), svg(PW, PH, '庭と池の底の各点から、いちばん近い上り口を使って高台に立つまでの秒', o));
  fs.writeFileSync(path.join(outDir, 'return-map.json'), JSON.stringify({ points: low.length, unreachable: low.length - ok.length, median: q(0.5), p90: q(0.9), max: q(1), share: [3, 5, 7, 9].map(s => [s, ok.filter(p => p.t <= s).length / ok.length]), worst: worst.map(p => [f1(p.e), f1(p.n), f1(p.h), f1(p.t)]), entries: E.map(e => ({ name: e.name, sec: e.sec, kind: e.kind })) }));
})();
console.log(fs.readdirSync(outDir).join(' '));

// ───────── 大回り（1本の通し走行。実測の軌跡）─────────
function runFig(id, base, marks, title, sub) {
  const t = traces[id]; if (!t) return;
  const P = t.path, T = i => i / 30, col = k => k === 'z' || k === 's' ? GIM : HUMAN;
  let o = defs + planBase({ dim: true, grid: false });
  let seg = [P[0]], kind = P[0][3] === 'z' || P[0][3] === 's' ? 'g2' : 'g1';
  const flush = k => { if (seg.length > 1) o += `<polyline points="${seg.map(p => `${f1(X(p[0]))},${f1(Y(p[1]))}`).join(' ')}" fill="none" stroke="${k === 'g2' ? GIM : HUMAN}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>`; };
  for (let i = 1; i < P.length; i++) { const k = P[i][3] === 'z' || P[i][3] === 's' ? 'g2' : 'g1'; if (k !== kind) { seg.push(P[i]); flush(kind); seg = [P[i]]; kind = k; } else seg.push(P[i]); }
  flush(kind);
  // 節目：いちばん近い時刻の点に印
  const at = (e, n, h) => { let b = 0, d = 1e9; P.forEach((p, i) => { const q = Math.hypot(p[0] - e, p[1] - n) + Math.abs(p[2] - h) * 2; if (q < d) { d = q; b = i; } }); return b; };
  const stamps = [];
  for (const [e, n, h, name, dx, dy] of marks) { const i = name === marks[0][3] ? 0 : name === marks[marks.length - 1][3] ? P.length - 1 : at(e, n, h), p = P[i]; stamps.push([name, T(i), p[2]]);
    o += `<circle cx="${f1(X(p[0]))}" cy="${f1(Y(p[1]))}" r="6" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>` + text(X(p[0]) + dx, Y(p[1]) + dy, `${name} ${f1(T(i))}秒`, { size: 14, bold: true, halo: PAPER, haloW: 4 }); }
  fs.writeFileSync(path.join(outDir, base + '.svg'), svg(PW, PH, `${title}（実測 ${t.seconds} 秒）。${sub}`, o));
  // 高さの推移
  const W = 760, H = 250, pl = 44, pb = 46, pt = 16, tMax = Math.ceil(T(P.length - 1) / 5) * 5, U = s => pl + s / tMax * (W - pl - 14), V = h => pt + (15 - h) / 16 * (H - pt - pb);
  let c = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  for (let h = 0; h <= 14; h += 2) c += `<line x1="${pl}" y1="${f1(V(h))}" x2="${W - 14}" y2="${f1(V(h))}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + text(pl - 6, V(h) + 4, h, { size: 12, anchor: 'end', fill: '#7a6f60' });
  for (let s = 0; s <= tMax; s += 5) c += text(U(s), H - pb + 16, s, { size: 12, fill: '#7a6f60' }) + `<line x1="${f1(U(s))}" y1="${f1(V(-1))}" x2="${f1(U(s))}" y2="${f1(V(-1)) + 4}" stroke="#7a6f60"/>`;
  c += text(W - 14, H - pb + 32, '時間（秒）→', { size: 12, anchor: 'end', fill: '#7a6f60' }) + text(pl - 30, pt + 2, '高さ（m）', { size: 12, anchor: 'start', fill: '#7a6f60' });
  c += `<path d="M${f1(U(0))} ${f1(V(-1))}${P.map((p, i) => `L${f1(U(T(i)))} ${f1(V(p[2]))}`).join('')}L${f1(U(T(P.length - 1)))} ${f1(V(-1))}z" fill="${HUMAN}" opacity="0.10"/>`;
  seg = [[0, P[0]]]; kind = P[0][3] === 'z' || P[0][3] === 's' ? 'g2' : 'g1';
  const flush2 = k => { if (seg.length > 1) c += `<polyline points="${seg.map(([i, p]) => `${f1(U(T(i)))},${f1(V(p[2]))}`).join(' ')}" fill="none" stroke="${k === 'g2' ? GIM : HUMAN}" stroke-width="2.6" stroke-linejoin="round"/>`; };
  for (let i = 1; i < P.length; i++) { const k = P[i][3] === 'z' || P[i][3] === 's' ? 'g2' : 'g1'; if (k !== kind) { seg.push([i, P[i]]); flush2(kind); seg = [[i, P[i]]]; kind = k; } else seg.push([i, P[i]]); }
  flush2(kind);
  stamps.forEach(([name, s, h], k) => { c += `<circle cx="${f1(U(s))}" cy="${f1(V(h))}" r="4.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/>` + text(U(s) + (k === 0 ? 4 : k === stamps.length - 1 ? -4 : 0), V(h) - 10, name, { size: 12.5, bold: true, halo: PAPER, anchor: k === 0 ? 'start' : k === stamps.length - 1 ? 'end' : 'middle' }); });
  fs.writeFileSync(path.join(outDir, base + '-height.svg'), svg(W, H, `${title}の高さの推移`, defs + c));
  fs.writeFileSync(path.join(outDir, base + '.json'), JSON.stringify({ seconds: t.seconds, stamps }));
}
runFig('tour', 'tour', [[31, 11, 0, '庭を出る', 0, 16], [7.5, 11, 4.6, '経蔵の屋根', -2, -14], [9.9, 32, 4.6, '塔の初層', -34, 4], [20.4, 31, 13.6, '塔の四層', 30, 16], [27, 46.8, 8, '拝殿', 0, -13], [62.5, 26.2, 4.6, '鐘楼', 4, 22], [53.6, 14, 3.5, '弁天堂', -36, 4], [36.6, 5, 7, '山門の楼', 0, 24]], '伽藍の一周', '庭から鳥居・経蔵・西回廊・五重塔・拝殿・鐘楼・弁天堂・南回廊を通って山門の楼まで');
runFig('cross', 'cross', [[-18, 37, 6.1, '書院の棟', 0, -12], [-6, 37, 6.1, '僧坊の棟', 0, 20], [4.3, 34, 4.6, '西回廊', -34, 24], [11.3, 30, 4.6, '塔の初層', 30, -14], [28, 27, 3.6, '灯籠', 0, 20], [36, 26.5, 3.5, '鼓楼', 0, -12], [42, 33, 3.5, '池の塀', -30, 4], [58, 39.5, 3.5, '池の北の塀', 0, -12], [67.7, 35, 4.6, '東回廊', 30, 4], [78, 31.2, 4.6, '渡り廊下', 0, 20], [90, 30, 6.9, '裏山の三段目', -10, -12]], '東西の横断', '西の書院から東の裏山の三段目まで、屋根と塀の上だけで');

// ───────── 寸法図（外周の割り付け・建物の大きさ・すき間）─────────
const r1 = v => Math.round(v * 10) / 10;
(function dims() {
  const DIM = '#3d5a80';
  let o = defs + planBase({ dim: true, grid: false });
  const tick = (x, y, v) => v ? `<line x1="${f1(x - 4)}" y1="${f1(y + 4)}" x2="${f1(x + 4)}" y2="${f1(y - 4)}" stroke="${DIM}" stroke-width="1.2"/>` : `<line x1="${f1(x - 4)}" y1="${f1(y + 4)}" x2="${f1(x + 4)}" y2="${f1(y - 4)}" stroke="${DIM}" stroke-width="1.2"/>`;
  // 横の寸法の列：n = 置く位置（北）、cuts = 東の座標の並び、names = 区間の名
  const chainH = (n, cuts, opt = {}) => { let s = `<line x1="${f1(X(cuts[0]))}" y1="${f1(Y(n))}" x2="${f1(X(cuts[cuts.length - 1]))}" y2="${f1(Y(n))}" stroke="${DIM}" stroke-width="0.9"/>`;
    cuts.forEach(c => { s += tick(X(c), Y(n)); });
    for (let i = 0; i < cuts.length - 1; i++) { const w = r1(cuts[i + 1] - cuts[i]), notch = Math.abs(w - 3.4) < 0.01; s += text((X(cuts[i]) + X(cuts[i + 1])) / 2, Y(n) + (opt.below ? 13 : -5), w, { size: notch ? 10 : 11, fill: notch ? GIM : DIM, bold: notch }); }
    return s; };
  const chainV = (e, cuts, opt = {}) => { let s = `<line x1="${f1(X(e))}" y1="${f1(Y(cuts[0]))}" x2="${f1(X(e))}" y2="${f1(Y(cuts[cuts.length - 1]))}" stroke="${DIM}" stroke-width="0.9"/>`;
    cuts.forEach(c => { s += tick(X(e), Y(c)); });
    for (let i = 0; i < cuts.length - 1; i++) { const w = r1(cuts[i + 1] - cuts[i]), notch = Math.abs(w - 3.4) < 0.01, x = X(e) + (opt.right ? 5 : -5), y = (Y(cuts[i]) + Y(cuts[i + 1])) / 2 + 4; s += text(x, y, w, { size: notch ? 10 : 11, fill: notch ? GIM : DIM, bold: notch, anchor: opt.right ? 'start' : 'end' }); }
    return s; };
  const B = id => byId[id];
  // 外周：全体と、屋根の割り付け（橙の 3.4 は切り欠き）
  o += chainH(-3.3, [-24, 2, 70, 94], { below: true }) + chainV(96.6, [2, 62], { right: true });
  o += chainH(-1.1, [-24, -13.3, -9.7, -1.3, 2, 12, 21.4, 30, 42, 56.5, 59.9, 70, 75, 81, 87, 94], { below: true });
  o += chainH(63.1, [2, 13, 19.5, 22, 26, 46, 50, 53.5, 60, 70]);
  o += chainV(-24.9, [3, 14, 17, 28, 31, 44, 52, 61]);
  o += chainV(94.9, [2, 16, 25, 34, 37, 43, 46, 62], { right: true });
  // 建物の大きさ（東西 × 南北）と上面の高さ
  const size = (name, id, h, dy = 0, light = false) => { const s = B(id); if (!s) return ''; const cx = X((s.e0 + s.e1) / 2), cy = Y((s.n0 + s.n1) / 2) + dy;
    return text(cx, cy - 4, name, { size: 13, bold: true, halo: PAPER, haloW: 3 }) + text(cx, cy + 10, `${r1(s.e1 - s.e0)} × ${r1(s.n1 - s.n0)}`, { size: 11.5, bold: true, fill: DIM, halo: PAPER, haloW: 2.6 }) + text(cx, cy + 23, `上面 ${h}`, { size: 10.5, fill: '#5b5146', halo: PAPER, haloW: 3 }); };
  o += size('山門', 'gate', '4.6／楼 7.0') + size('拝殿', 'hall-front', '軒 8.0・棟 9.2') + size('本殿', 'hall-rear', '軒 8.0・棟 9.2') + size('石の間', 'hall-link', '6.2', -2) + size('鼓楼', 'drum-tower', '3.5') + size('弁天堂', 'benten', '軒 3.5・棟 4.5') + size('鐘楼', 'bell-base', '4.6') + size('経蔵', 'sutra-sw', '軒 4.6・棟 6.1') + size('宝蔵', 'store-ne', '軒 4.6・棟 6.1') + size('向拝', 'porch', '4.6', 2);
  o += text(X(16), Y(32) - 4, '五重塔', { size: 13, bold: true, fill: '#fff' }) + text(X(16), Y(32) + 10, '回廊 12.3 × 12（胴 6 × 6）', { size: 11, bold: true, fill: '#dfe9f5' }) + text(X(16), Y(32) + 23, '4.6 / 7.6 / 10.6 / 13.6', { size: 10.5, fill: '#f3ead8' });
  o += text(X(55), Y(31.5), '雲の池 22 × 24（底 −1.8）', { size: 11.5, fill: DIM, halo: PAPER, haloW: 3 });
  // すき間（人が跳ぶ所）
  const gap = (e0, n0, e1, n1, label, dx = 0, dy = -6) => `<line x1="${f1(X(e0))}" y1="${f1(Y(n0))}" x2="${f1(X(e1))}" y2="${f1(Y(n1))}" stroke="${GIM}" stroke-width="2.2"/><circle cx="${f1(X(e0))}" cy="${f1(Y(n0))}" r="2.4" fill="${GIM}"/><circle cx="${f1(X(e1))}" cy="${f1(Y(n1))}" r="2.4" fill="${GIM}"/>` + text((X(e0) + X(e1)) / 2 + dx, (Y(n0) + Y(n1)) / 2 + dy, label, { size: 11, bold: true, fill: GIM, halo: PAPER, haloW: 3 });
  o += gap(6.7, 36.3, 9.7, 36.3, '3.0', 0, -6) + gap(53.5, 6.7, 53.5, 9.7, '3.0', 14, 4) + gap(44, 28.4, 46.8, 28.4, '2.8') + gap(49, 28.4, 51.8, 28.4, '2.8') + gap(40.6, 50, 40.6, 53.5, '3.5', 15, 4);
  if (byId['wall-tower-w']) o += gap(6, 23.4, 9, 23.4, '3.0', 0, 14) + gap(21, 23.4, 24, 23.4, '門 3.0', 0, 14) + gap(29.2, 23.4, 32.5, 23.4, '3.3', 0, 14) + (byId['gate-north'] ? '' : gap(52, 41, 55, 41, '門 3.0', 0, -6)) + gap(63, 41, 66, 41, '3.0', 0, -6) + gap(-4.2, 44.35, -4.2, 46.65, '2.3', 16, 4);
  o += gap(24, 13.4, 19.5, 13.4, '4.5', 0, 14) + gap(19.5, 13.4, 15, 13.4, '4.5', 0, 14) + gap(15, 13.4, 12, 13.4, '3.0', 0, 14);
  if (byId['wall-tower-w']) o += text(X(14.5), Y(20.4), '塔の院の塀 3.5（笠 1.4）', { size: 11, fill: DIM, halo: PAPER, haloW: 3 }) + text(X(47), Y(41.6), '池の北の塀 3.5', { size: 11, fill: DIM, halo: PAPER, haloW: 3 }) + text(X(38.4), Y(33), '池の塀 3.5', { size: 11, fill: DIM, halo: PAPER, haloW: 3 });
  o += size('僧坊', 'sobo', '軒 4.6・棟 6.1', 20) + size('講堂', 'kodo', '軒 4.6・棟 6.1') + size('庫裏', 'kuri', '軒 4.6・棟 6.1') + (byId['naya'] ? size('納屋', 'naya', '3.5') : '') + size('書院', 'shoin', '軒 4.6・棟 6.1') + size('茶所', 'chadokoro', '軒 4.6・棟 6.1') + (byId['yokushitsu'] ? size('浴室', 'yokushitsu', '軒 4.6・棟 6.1') : '') + size('奥の院', 'okunoin', '9.2');
  o += gap(12, 4.6, 21.4, 4.6, '9.4（塀を走る）', 0, 14) + gap(13, 59.4, 19.5, 59.4, '6.5', 0, 14) + gap(53.5, 59.4, 60, 59.4, '6.5', 0, 14) + gap(-22, 44, -22, 52, '8', 12, 4) + gap(92, 16, 92, 25, '9', -10, 4) + gap(-1.3, 30, 2, 30, '3.3', 0, -6) + gap(-13.3, 38, -9.7, 38, '3.6', 0, -6) + (byId['wall-garden'] ? gap(-15.6, 28.3, -15.6, 31, '門 2.7', -14, 4) + gap(86, 16, 86, 18.7, '2.7', 14, 4) + gap(86, 22.3, 86, 25, '2.7', 14, 4) : '');
  o += text(X(36), Y(66.4), '単位 m。青＝箱の寸法、橙＝人が跳ぶ・振るすき間（外周の 3.4 は切り欠き）', { size: 12, fill: '#5b5146' });
  fs.writeFileSync(path.join(outDir, 'dims.svg'), svg(PW, PH, '寸法図。外周の屋根の割り付け、建物の大きさ、跳び移るすき間', o));
})();


// ───────── v2 の技の横顔：実測の軌跡を「進んだ距離 × 高さ」で並べる ─────────
(function moves() {
  const rows = [['wr-south-e', '壁走り：経蔵 → 南回廊（切れ目 9.4 m）', 4.6], ['wr-gully', '壁走り：裏山の沢（9 m）', 6.9], ['wr-wing-back', '壁走り：茶所 → 書院（8 m）', 4.6], ['noboriro', '登廊：僧坊の棟 → 五重塔の三層', 4.6], ['lanterns', '灯籠：山門の楼 → 灯籠2つ → 鼓楼', 3.5], ['slope', '苔の斜面 → 潜り門 → 庭', 0], ['hill', '裏山の石垣 3段（2.3 m ずつ）', 0], ['zip-oku', '綱：奥の院 → 拝殿', 8]].filter(([id]) => traces[id]);
  if (!rows.length) return;
  const sx = 14, sy = 14, rowH = 150, padL = 44, W = 44 * sx + padL + 20, H = rows.length * rowH + 20;
  let o = `<rect width="${W}" height="${H}" fill="${PAPER}"/>`;
  rows.forEach(([id, name, floor], k) => {
    const t = traces[id], P = t.path, y0 = k * rowH + 26, hs = P.map(p => p[2]), hMin = Math.min(...hs, floor) - 0.6, hMax = Math.max(...hs) + 1.9, span = Math.max(4, hMax - hMin), V = h => y0 + (rowH - 50) * (1 - (h - hMin) / span);
    let d = 0; const pts = P.map((p, i) => { if (i) d += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); return [d, p[2]]; });
    const U = v => padL + v * Math.min(sx, (W - padL - 24) / d);
    o += text(padL, y0 - 8, `${name}　${t.seconds} 秒`, { size: 13.5, bold: true, anchor: 'start' });
    for (let h = Math.ceil(hMin); h <= hMax; h += (span > 8 ? 2 : 1)) o += `<line x1="${padL}" y1="${f1(V(h))}" x2="${W - 16}" y2="${f1(V(h))}" stroke="${GRID}" stroke-width="0.6" stroke-dasharray="2 4"/>` + text(padL - 6, V(h) + 4, h, { size: 11, anchor: 'end', fill: '#7a6f60' });
    // 状態ごとに色を変える（events の state から区間を作る）
    const marks = t.events.filter(e => e.e.startsWith('state ')).map(e => [e.t, e.e.slice(6)]), stateAt = tt => { let st = 'normal'; for (const [mt, ms] of marks) if (mt <= tt) st = ms; return st; };
    let seg = [], cur = null; const flush = () => { if (seg.length > 1) o += `<polyline points="${seg.map(([a, b]) => `${f1(U(a))},${f1(V(b))}`).join(' ')}" fill="none" stroke="${cur === 'wallrun' || cur === 'zip' || cur === 'slide' ? GIM : HUMAN}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`; };
    pts.forEach((q, i) => { const st = stateAt(i / 30); if (st !== cur) { if (seg.length) seg.push(q); flush(); seg = [q]; cur = st; } else seg.push(q); }); flush();
    for (const e of t.events) if (e.e === 'jump') { const i = Math.min(pts.length - 1, Math.round(e.t * 30)); o += `<circle cx="${f1(U(pts[i][0]))}" cy="${f1(V(pts[i][1]))}" r="3.6" fill="${PAPER}" stroke="${INK}" stroke-width="1.6"/>`; }
    o += text(W - 18, y0 + rowH - 34, `${f1(d)} m`, { size: 11, anchor: 'end', fill: '#7a6f60' });
  });
  o += text(padL, H - 6, '青緑＝走る・跳ぶ、橙＝壁走り・綱・すべり、白丸＝跳ぶ入力。縦は高さ（m）', { size: 11.5, anchor: 'start', fill: '#5b5146' });
  fs.writeFileSync(path.join(outDir, 'moves.svg'), svg(W, H, 'v2 で足した技の横顔（実測の軌跡）。壁走り3本・灯籠・苔の斜面・石垣・長い綱', defs + o));
})();

// ══ v3：屋根と塀 ═══════════════════════════════════════════════
// 断面の箱：その線が横切る箱を、低いものから順に並べる
const cutBoxes = (axis, at, lo, hi, hMin = -0.6) => MAP.solids.filter(s => s.id !== 'base' && s.h1 > hMin && (axis === 'N' ? s.n0 < at && s.n1 > at && s.e1 > lo && s.e0 < hi : s.e0 < at && s.e1 > at && s.n1 > lo && s.n0 < hi))
  .sort((a, b) => a.h1 - b.h1).map(s => axis === 'N' ? [Math.max(s.e0, lo), Math.min(s.e1, hi), s.h0, s.h1, KIND[s.kind]] : [Math.max(s.n0, lo), Math.min(s.n1, hi), s.h0, s.h1, KIND[s.kind]]);
const dimH = (U, V, a, b, h, label) => `<line x1="${f1(U(a))}" y1="${f1(V(h))}" x2="${f1(U(b))}" y2="${f1(V(h))}" stroke="${INK}" stroke-width="1"/><line x1="${f1(U(a))}" y1="${f1(V(h) - 4)}" x2="${f1(U(a))}" y2="${f1(V(h) + 4)}" stroke="${INK}" stroke-width="1"/><line x1="${f1(U(b))}" y1="${f1(V(h) - 4)}" x2="${f1(U(b))}" y2="${f1(V(h) + 4)}" stroke="${INK}" stroke-width="1"/>` + text((U(a) + U(b)) / 2, V(h) - 6, label, { size: 12, halo: PAPER });
if (MAP.gables && MAP.gables.length) {
  // 切妻の断面（北緯 39）：書院 → 路地 → 僧坊 → 路地 → 西回廊
  profile('profile-gable.svg', '切妻屋根の断面（北緯 39。書院・路地・僧坊・路地・西回廊）と、谷跳びの実測の軌跡', { range: [-24.5, 8], hRange: [-0.6, 8.4], boxes: [[-24.5, 8, -0.6, 0, KIND.ground], ...cutBoxes('N', 39, -24.5, 8, 0.05)],
    draw: ({ U, V }) => tracePath('g-valley', U, V, p => p[0]) + ev('g-valley', 'jump').map(e => dot(U, V, e.at, p => p[0], '跳ぶ', HUMAN, 16)).join('')
      + text(U(-18.2), V(6.75), '書院の棟 6.1 m', { size: 12.5, bold: true, halo: PAPER }) + text(U(-5.5), V(6.75), '僧坊の棟 6.1 m', { size: 12.5, bold: true, halo: PAPER }) + text(U(4), V(5.65), '西回廊の棟 5.0 m', { size: 12, halo: PAPER })
      + dimH(U, V, -13.3, -9.7, 3.4, '路地 3.6 m') + dimH(U, V, -1.3, 2, 3.4, '路地 3.3 m') + dimH(U, V, -6.1, -4.9, 7.5, '棟 1.2 m') + dimH(U, V, -9.7, -8.7, 2.5, '軒の帯 1.0 m')
      + text(U(-11.5), V(0.3), '路地 0 m', { size: 12 }) + text(U(-21), V(7.7), `谷跳び：棟 → 軒 → 路地を跳ぶ → 棟　実測 ${traces['g-valley']?.seconds ?? '-'} 秒`, { size: 13, bold: true, fill: HUMAN, anchor: 'start' })
      + text(U(-7.6), V(4.05), '軒 4.6 m', { size: 11.5, halo: PAPER }) + text(U(-15.5), V(4.05), '軒 4.6 m', { size: 11.5, halo: PAPER }) });
  // 塀の道の断面（北緯 22）：西回廊の切り欠き → 塔の院の塀 → 門 → 塀 → 鼓楼
  profile('profile-wall.svg', '塀の道の断面（北緯 22。西回廊の切り欠き・塔の院の塀・門・鼓楼）と、実測の軌跡', { range: [1, 41], hRange: [-0.6, 6.4], boxes: [[1, 41, -0.6, 0, KIND.ground], ...cutBoxes('N', 22, 1, 41, 0.05)],
    draw: ({ U, V }) => tracePath('w-tower', U, V, p => p[0]) + ev('w-tower', 'jump').map(e => dot(U, V, e.at, p => p[0], '跳ぶ', HUMAN, 16)).join('')
      + text(U(4), V(3.9), '切り欠きの底 3.4 m', { size: 12, halo: PAPER }) + text(U(15), V(4.9), '塔の院の塀 3.5 m（笠の幅 1.4 m）', { size: 12.5, bold: true, halo: PAPER }) + text(U(36), V(4.9), '鼓楼 3.5 m', { size: 12.5, bold: true, halo: PAPER })
      + dimH(U, V, 6, 9, 2.4, '3.0 m') + dimH(U, V, 21, 24, 2.4, '門 3.0 m') + dimH(U, V, 29.2, 32.5, 2.4, '3.3 m') + text(U(22.5), V(0.3), '大階段へ', { size: 11.5 })
      + text(U(2), V(5.9), `切り欠き → 塀 → 門を跳ぶ → 塀 → 鼓楼　実測 ${traces['w-tower']?.seconds ?? '-'} 秒`, { size: 13, bold: true, fill: HUMAN, anchor: 'start' }) });
  // 屋根と塀の図（平面）：切妻＝棟の線つきの濃い面、塀＝赤茶の線、庇・梁・受け石＝印
  (() => {
    let o = defs + planBase({ dim: true, grid: true });
    const R = (e0, e1, n0, n1, fill, op, stroke = 'none', sw = 0) => `<rect x="${f1(X(e0))}" y="${f1(Y(n1))}" width="${f1((e1 - e0) * S)}" height="${f1((n1 - n0) * S)}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}"/>`;
    for (const g of MAP.gables) { const big = g.top - g.eave > 0.5;
      o += R(g.e0, g.e1, g.n0, g.n1, KIND.roof, big ? 0.78 : 0.45, INK, 0.8);
      const l0 = (g.axis === 'N' ? g.n0 : g.e0) + g.end0, l1 = (g.axis === 'N' ? g.n1 : g.e1) - g.end1;
      o += g.axis === 'N' ? `<line x1="${f1(X(g.c))}" y1="${f1(Y(l0))}" x2="${f1(X(g.c))}" y2="${f1(Y(l1))}" stroke="#f4efe4" stroke-width="${big ? 3 : 1.6}"/>` : `<line x1="${f1(X(l0))}" y1="${f1(Y(g.c))}" x2="${f1(X(l1))}" y2="${f1(Y(g.c))}" stroke="#f4efe4" stroke-width="${big ? 3 : 1.6}"/>`;
      if (big) o += text(X((g.e0 + g.e1) / 2), Y((g.n0 + g.n1) / 2) + (g.axis === 'N' ? 4 : 16), `${g.part} ${f1(g.top)}`, { size: 12.5, bold: true, fill: '#fff', halo: KIND.roof, haloW: 3 }); }
    for (const s of MAP.solids) if (s.tsuiji || s.id === 'gate-pond' || s.id === 'wall-pond-step' || s.id === 'gate-north' || s.id === 'roka' || s.id === 'mokoshi') o += R(s.e0, s.e1, s.n0, s.n1, '#a8432c', 0.95, INK, 0.8);
    for (const id of ['beam-pond']) { const s = byId[id]; o += R(s.e0, s.e1, s.n0, s.n1, KIND.wood, 1, INK, 0.8); }
    for (const id of ['sutra-eave', 'store-eave']) { const s = byId[id]; o += R(s.e0, s.e1, s.n0, s.n1, '#d9a441', 0.95, INK, 0.8); }
    for (const id of ['stone-2', 'stone-3']) { const s = byId[id]; o += R(s.e0, s.e1, s.n0, s.n1, KIND.stone, 1, INK, 0.8); }
    const tag = (e, n, t, dx = 0, dy = 0) => text(X(e) + dx, Y(n) + dy, t, { size: 13, bold: true, halo: PAPER, haloW: 4 });
    o += tag(15, 22, '塔の院の塀 3.5', 0, -12) + tag(22.5, 22, '門', 0, 18) + tag(42, 14, '池の塀 3.5', 46, 0) + tag(41.4, 26.5, '池の門', 0, -34) + tag(46.3, 17, '池の梁 0.8 m', 6, -10) + tag(42, 35, '池の塀', -34, 0) + tag(47.5, 39.5, '池の北の塀 3.5', 0, -14) + (byId['roka'] ? tag(53.1, 31, '池の渡廊 3.5', 44, 0) + tag(-13.9, 20, '庫裏の庭の塀 3.5', -58, 0) + tag(-11.5, 13.3, '渡り板', 0, -10) + tag(84, 20.5, '沢の岩 4.6', 0, 4) : tag(53.5, 39.5, '門', 0, 20))
      + tag(12.8, 8, '庇 3.5', 26, 4) + tag(59.2, 55, '庇 3.5', -28, 4) + tag(57.6, 19.7, '受け石', 30, 4) + tag(24.5, 46.5, '綱の着地台 8.0', 0, 22);
    // 凡例
    const lx = X(EMIN + 2), ly = Y(64) + 6; o += `<g transform="translate(${f1(lx + 150)},${f1(ly - 28)})"><rect x="0" y="0" width="22" height="12" fill="${KIND.roof}" fill-opacity="0.78" stroke="${INK}" stroke-width="0.8"/>${text(28, 11, '切妻屋根（白線＝棟。数字＝棟の高さ m）', { size: 12.5, anchor: 'start' })}<rect x="290" y="0" width="22" height="12" fill="#a8432c" stroke="${INK}" stroke-width="0.8"/>${text(318, 11, '築地塀・門（上を走る。3.5 m）', { size: 12.5, anchor: 'start' })}<rect x="540" y="0" width="22" height="12" fill="#d9a441" stroke="${INK}" stroke-width="0.8"/>${text(568, 11, '庇（受け。3.5 m）', { size: 12.5, anchor: 'start' })}</g>`;
    fs.writeFileSync(path.join(outDir, 'roofs.svg'), svg(PW, PH, `屋根と塀の図。切妻屋根（濃い面と白い棟の線）${MAP.gables.length} か所と、` + '上を走る築地塀4本、池の渡廊、池の梁、庇、撞木の受け石', o));
  })();
  runFig('w-yard', 'wallroute', [[3.2, 22, 3.4, '西回廊の切り欠き', 26, -14], [14, 22, 3.5, '塔の院の塀', 0, 22], [36, 24, 3.5, '鼓楼', 0, -14], [42, 22, 3.5, '池の塀', 38, 4], [53, 17.1, 3.5, '弁天堂', 30, 18]], '庭の横断（塀の高さ 3.5 m）', '西回廊の切り欠きから、塀・門・鼓楼・池の門・池の塀・池の梁を通って弁天堂まで。地面に降りない');
}
