// 袋小路（tools/dead-end-chase.cjs の結果）を、町の上から見た図に重ねて PNG に（12/08、docs/DEAD_ENDS_2026-12-08.md）。
//   node tools/dead-end-map.cjs 追手1方向.json（フックなし） 追手1方向.json（フックあり） 出力.png [場所の一覧.json]
// 点＝立ち位置（2 m 升）。赤＝足だけでは 1 方向から来られると詰む（大きいほど詰む方向が多い）。白抜き＝フックを使えば出られる。
// 場所の一覧：[{ id, kind: 'A'|'B'|'C', at: [x, z] }]。A 下段の通路・B 外周の行き止まり・C 高い所の一方通行。
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(root, 'tools/route-map/data-default.json'), 'utf8'));
const A = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), B = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const out = process.argv[4] || path.join(root, 'browser-evidence/dead-ends.png'), places = process.argv[5] ? JSON.parse(fs.readFileSync(process.argv[5], 'utf8')) : [];
const key = p => p.map(v => Math.round(v)).join(','), hooked = new Map();
for (const r of B.rows) for (const [p, t] of r.pts) hooked.set(key(p), t);
const x0 = -74, x1 = 66, z0 = -38, z1 = 28, S = 11, W = (x1 - x0) * S, Ht = (z1 - z0) * S;
const X = x => ((x - x0) * S).toFixed(1), Z = z => ((z - z0) * S).toFixed(1);
const col = y => { const t = Math.max(0, Math.min(1, (y + 4) / 19)); const h = 220 - 200 * t, l = 86 - 46 * t; return `hsl(${h.toFixed(0)},40%,${l.toFixed(0)}%)`; };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Ht + 40}" font-family="sans-serif"><rect width="100%" height="100%" fill="#f4f1ea"/>`;
const boxes = D.boxes.map(b => ({ minX: b[0], minY: b[1], minZ: b[2], maxX: b[3], maxY: b[4], maxZ: b[5], type: b[6], hidden: b[7] })).filter(b => !b.hidden && b.type !== 'door' && b.type !== 'prop' && b.maxY > -3.6).sort((a, b) => a.maxY - b.maxY);
for (const b of boxes) svg += `<rect x="${X(b.minX)}" y="${Z(b.minZ)}" width="${((b.maxX - b.minX) * S).toFixed(1)}" height="${((b.maxZ - b.minZ) * S).toFixed(1)}" fill="${col(b.maxY)}" stroke="#0003" stroke-width=".6"/>`;
for (const b of boxes) if ((b.maxX - b.minX) * (b.maxZ - b.minZ) > 14 && Math.abs(b.maxY) > .3) svg += `<text x="${X((b.minX + b.maxX) / 2)}" y="${Z((b.minZ + b.maxZ) / 2)}" font-size="9" fill="#0008" text-anchor="middle">${b.maxY.toFixed(1)}</text>`;
for (const s of D.sp) if (s.kind === 'ladderMark') svg += `<circle cx="${X(s.a[0])}" cy="${Z(s.a[2])}" r="4" fill="none" stroke="#000" stroke-width="2"/>`; else if (s.kind === 'hook') svg += `<path d="M${X(s.a[0]) - 4} ${Z(s.a[2])}h8M${X(s.a[0])} ${Z(s.a[2]) - 4}v8" stroke="#7a3" stroke-width="2.5"/>`;
for (const r of A.rows) for (const [p, t, v] of r.pts) { const rr = 3 + 9 * t / Math.max(1, v), still = (hooked.get(key(p)) || 0) > 0;
  svg += `<circle cx="${X(p[0])}" cy="${Z(p[2])}" r="${rr.toFixed(1)}" fill="${still ? '#e0102acc' : '#ffffffcc'}" stroke="#e0102a" stroke-width="2"/>`; }
const kc = { A: '#c00018', B: '#c86400', C: '#6a2bb0' };
for (const p of places) svg += `<text x="${X(p.at[0])}" y="${Z(p.at[1])}" font-size="20" font-weight="bold" fill="${kc[p.kind]}" text-anchor="middle" dominant-baseline="middle" stroke="#fff" stroke-width="4" paint-order="stroke">${p.id}</text>`;
for (let x = -70; x <= 60; x += 10) svg += `<text x="${X(x)}" y="${Ht + 14}" font-size="10" text-anchor="middle">x ${x}</text>`;
for (let z = -30; z <= 20; z += 10) svg += `<text x="3" y="${Z(z)}" font-size="10">z ${z}</text>`;
svg += `<text x="${W - 8}" y="${Ht + 32}" font-size="12" text-anchor="end">北 = 上（z −）／●赤＝足だけでは 1 方向から来られると詰む・○白＝フックを使えば出られる（大きいほど詰む方向が多い）／A 下段の通路・B 外周の行き止まり・C 高い所／色＝床の高さ（青 −3.5 → 茶 15 m）／○はしご ＋フック</text></svg>`;
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: W, height: Ht + 40 } });
  await p.setContent(`<html><body style="margin:0">${svg}</body></html>`); await p.screenshot({ path: out }); await b.close(); console.log(out); })();
