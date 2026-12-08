// 取っ手の候補（tools/hang-sites.cjs の出力）と、置いた取っ手（facade-line.js・hang-walls.js）を、町の上から見た図（箱を屋根の高さで塗る）に重ねて PNG に。
//   node tools/hang-sites-map.cjs [tools/hang-sites.json] [browser-evidence/hang-sites.png]
// 赤＝決まりを満たす候補・灰＝外した候補（理由は hang-sites.cjs の表）・緑の太線＝置いた取っ手（名前つき）。docs/HANG_SITES_2026-12-08.md
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..'), vm = require('vm');
const D = JSON.parse(fs.readFileSync(path.join(root, 'tools/route-map/data-default.json'), 'utf8'));
const H = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, 'tools/hang-sites.json'), 'utf8'));
const out = process.argv[3] || path.join(root, 'browser-evidence/hang-sites.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
// 置いた取っ手：ページの外で 2 つの JS を読み、window.SKY_HANG_HOLDS を取り出す
const win = { location: { search: '' }, addEventListener() {} }; win.window = win;
for (const f of ['facade-line.js', 'hang-walls.js']) vm.runInNewContext(fs.readFileSync(path.join(root, f), 'utf8'), { window: win, location: win.location, URLSearchParams, addEventListener() {}, console });
const placed = win.SKY_HANG_HOLDS || [];
const x0 = -74, x1 = 66, z0 = -32, z1 = 22, S = 11, W = (x1 - x0) * S, Ht = (z1 - z0) * S;
const X = x => ((x - x0) * S).toFixed(1), Z = z => ((z - z0) * S).toFixed(1);
const col = y => { const t = Math.max(0, Math.min(1, y / 15)); const h = 220 - 200 * t, l = 82 - 42 * t; return `hsl(${h.toFixed(0)},45%,${l.toFixed(0)}%)`; };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Ht + 40}" font-family="sans-serif"><rect width="100%" height="100%" fill="#f4f1ea"/>`;
const boxes = D.boxes.map(b => ({ minX: b[0], minY: b[1], minZ: b[2], maxX: b[3], maxY: b[4], maxZ: b[5], type: b[6], hidden: b[7] })).filter(b => !b.hidden && b.type !== 'door' && b.type !== 'prop' && b.maxY > .6).sort((a, b) => a.maxY - b.maxY);
for (const b of boxes) svg += `<rect x="${X(b.minX)}" y="${Z(b.minZ)}" width="${((b.maxX - b.minX) * S).toFixed(1)}" height="${((b.maxZ - b.minZ) * S).toFixed(1)}" fill="${col(b.maxY)}" stroke="#0003" stroke-width=".6"/>`;
// 高さの数字（大きな屋根だけ）
for (const b of boxes) if ((b.maxX - b.minX) * (b.maxZ - b.minZ) > 14 && b.maxY > 2) svg += `<text x="${X((b.minX + b.maxX) / 2)}" y="${Z((b.minZ + b.maxZ) / 2)}" font-size="9" fill="#0008" text-anchor="middle">${b.maxY.toFixed(1)}</text>`;
// 仕掛け
const mk = { bar: '#444', hook: '#7a3', zip: '#36a', rope: '#a63', ladderMark: '#000', wallrun: '#c0c', pad: '#3aa', barrel: '#c33', tunnel: '#555', dive: '#08f' };
for (const s of D.sp) { const c = mk[s.kind]; if (!c) continue;
  if (s.kind === 'ladderMark') { svg += `<circle cx="${X(s.a[0])}" cy="${Z(s.a[2])}" r="4" fill="none" stroke="${c}" stroke-width="2"/>`; continue; }
  if (s.kind === 'hook') { svg += `<path d="M${X(s.a[0]) - 4} ${Z(s.a[2])}h8M${X(s.a[0])} ${Z(s.a[2]) - 4}v8" stroke="${c}" stroke-width="2.5"/>`; continue; }
  if (s.a && s.b) svg += `<line x1="${X(s.a[0])}" y1="${Z(s.a[2])}" x2="${X(s.b[0])}" y2="${Z(s.b[2])}" stroke="${c}" stroke-width="2" stroke-dasharray="${s.kind === 'wallrun' ? '2 3' : '6 3'}"/>`; }
// 候補
for (const s of H.sites) { const ok = !s.reject, c = ok ? '#e0102a' : '#888';
  const [ax, az] = s.a, [bx, bz] = s.b, nx = s.n[0], nz = s.n[1];
  svg += `<line x1="${X(ax)}" y1="${Z(az)}" x2="${X(bx)}" y2="${Z(bz)}" stroke="${c}" stroke-width="${ok ? 5 : 3}" stroke-linecap="round"/>`;
  const mx = (ax + bx) / 2 + nx * 2.2, mz = (az + bz) / 2 + nz * 2.2;
  svg += `<text x="${X(mx)}" y="${Z(mz)}" font-size="${ok ? 15 : 11}" font-weight="bold" fill="${c}" text-anchor="middle" dominant-baseline="middle" stroke="#fff" stroke-width="3" paint-order="stroke">${s.id}</text>`; }
// 置いた取っ手（同じ壁の取っ手はまとめて 1 本・名前は group か id の頭）
const seen = new Set();
for (const h of placed) { const k = h.a.join() + h.b.join(); if (seen.has(k)) continue; seen.add(k);
  svg += `<line x1="${X(h.a[0])}" y1="${Z(h.a[1])}" x2="${X(h.b[0])}" y2="${Z(h.b[1])}" stroke="#0a8a3a" stroke-width="8" stroke-linecap="round"/>`;
  const name = h.group || h.id.split('-')[0], mx = (h.a[0] + h.b[0]) / 2 + h.n[0] * 3.2, mz = (h.a[1] + h.b[1]) / 2 + h.n[1] * 3.2;
  svg += `<text x="${X(mx)}" y="${Z(mz)}" font-size="15" font-weight="bold" fill="#0a8a3a" text-anchor="middle" dominant-baseline="middle" stroke="#fff" stroke-width="3" paint-order="stroke">${name === 'fw' ? '北の倉' : name === 'tower' ? '西の塔' : name === 'bridge' ? '東の橋' : name}</text>`; }
for (let x = -70; x <= 60; x += 10) svg += `<text x="${X(x)}" y="${Ht + 14}" font-size="10" text-anchor="middle">x ${x}</text>`;
for (let z = -30; z <= 20; z += 10) svg += `<text x="3" y="${Z(z)}" font-size="10">z ${z}</text>`;
svg += `<text x="${W - 8}" y="${Ht + 32}" font-size="12" text-anchor="end">北 = 上（z −）／緑＝置いた取っ手・赤＝候補・灰＝外した候補／色＝屋根の高さ（青 低 → 茶 15 m）／○はしご・＋フック・破線 鉄棒など・紫 壁走り</text></svg>`;
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: Ht + 40 } });
  await p.setContent(`<html><body style="margin:0">${svg}</body></html>`); await p.screenshot({ path: out }); await b.close(); console.log(out); })();
