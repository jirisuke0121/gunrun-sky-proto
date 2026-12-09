// 寺の経路の設計（temple-routes.js の全部の場所。'design' も）を、データだけで確かめ、立体図の候補として書き出す。2026-12-08
//   node tools/temple/route-design.cjs            → 表を出し、tools/route-map/candidates-temple.json を書く
//   立体図：tools/route-map/index.html?data=data-temple.json&cands=candidates-temple.json&cand=R1
// 確かめること（数字は ledge-hang.js の CFG と同じ。旧市街の決まり：docs/HANDOFF_TEMPLE_MAP_2026-12-08.md 2-3）
//   届く   ：入口の床から最初の取っ手まで 3.8 m 以内（手 = 足 + 2.0 m、跳んで +1.3 m、上へ 0.5 m までつかむ）
//   取っ手が要るか：3.25 m を超えるなら、ふつうのよじ登りでは上がれない（取っ手だけの道）
//   跳び移り：取っ手どうしは上下 0.6〜1.9 m、横 0.4〜2.6 m
//   登り切り：最後の取っ手の 0.45 m 奥に、取っ手の高さ −0.15〜+0.6 m の床がある
//   近道   ：取っ手の下（面から外へ 0.8 m 以内）に、入口より低い床があって 3.8 m 以内なら「そこから届く」
//   縦 1 列：続く取っ手の横の範囲が重なって真上に積んである
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
const R = require(path.join(root, 'temple-routes.js'));
const W = require(path.join(root, 'temple-world.js'));
const solids = W.MAP.solids.map(b => ({ id: b.id, part: b.part || b.id, type: b.type, x0: b.e0 - 36, x1: b.e1 - 36, z0: 32 - b.n1, z1: 32 - b.n0, y0: b.h0, y1: b.h1 }));
const floorsAt = (x, z) => solids.filter(b => b.type !== 'mono' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1).map(b => b.y1);
const r2 = v => Math.round(v * 100) / 100;
const rows = [], cands = [];
for (const s of R.SITES) {
  const H = s.holds.map(h => { const [t0, t1] = R.span(s, h); return { ...h, t0, t1 }; });
  const notes = [], ok = [];
  const first = H[0], rise = first.y - s.route.from[1];
  (rise <= 3.8 ? ok : notes).push(`届く ${r2(rise)} m`);
  if (rise > 3.25 || H.length > 1) ok.push(rise > 3.25 ? '取っ手だけの道（3.25 m 超）' : '途中に取っ手'); else notes.push(`ふつうのよじ登りでも上がれる高さ（${r2(rise)} m）`);
  for (let i = 1; i < H.length; i++) { const a = H[i - 1], b = H[i], dy = b.y - a.y, gap = Math.max(0, b.t0 - a.t1, a.t0 - b.t1);
    // 12/09 試作（PAGODA_CHAIN のときだけ確かめる）：横へ離れた取っ手への跳び移り（斜めも）は、上下 1.0 m まで（ledge-hang.js の hopSideRise）。手は端から 0.22 m 内側なので、端どうしは 0.18〜2.38 m
    if (Math.abs(dy) > 1.9 || gap > 2.6 || (R.chain && gap > 0 && (Math.abs(dy) > 1.0 || gap > 2.38))) notes.push(`跳び移り ${a.id}→${b.id}：上下 ${r2(dy)} m・横 ${r2(gap)} m`); else ok.push(`跳び移り 上下 ${r2(dy)}・横 ${r2(gap)} m`);
    if (gap === 0 && dy > 0 && Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0) > .4) notes.push(`縦 1 列（${a.id} の真上に ${b.id}）`); }
  const last = H[H.length - 1], tm = last.mantle ? (last.mantle[0] + last.mantle[1]) / 2 : (last.t0 + last.t1) / 2, [fx, fz] = R.at(s, tm), mx = fx - s.n[0] * .45, mz = fz - s.n[1] * .45;
  const top = floorsAt(mx, mz).filter(y => y > last.y - .15 && y < last.y + .6);
  (top.length ? ok : notes).push(top.length ? `登り切り ${r2(Math.max(...top))} m` : '登り切る床が無い');
  // 近道：取っ手の外 0.3〜0.8 m の帯の床
  const low = new Set();
  for (const h of H) for (let t = h.t0; t <= h.t1; t += .25) for (const o of [.3, .55, .8]) { const [x, z] = R.at(s, t);
    for (const y of floorsAt(x + s.n[0] * o, z + s.n[1] * o)) if (y < s.route.from[1] - .3 && h.y - y <= 3.8) low.add(`${h.id}←${r2(y)} m`); }
  // 途中を飛ばせる：2 つめ以降の取っ手の下の床（入口と同じ高さも含む）から 3.8 m 以内
  const skip = new Set();
  for (const h of H.slice(1)) for (let t = h.t0; t <= h.t1; t += .25) for (const o of [.3, .55, .8]) { const [x, z] = R.at(s, t);
    for (const y of floorsAt(x + s.n[0] * o, z + s.n[1] * o)) if (y < h.y - 1 && h.y - y <= 3.8) skip.add(`${h.id}←${r2(y)} m`); }
  // 12/09 試作（PAGODA_CHAIN）：from: 'hold' の取っ手は床からの跳びではつかめない（下の取っ手からだけ）。高さだけなら届くので、その決まりに頼っていることを書く
  const strict = H.slice(1).every(h => h.from === 'hold');
  if (H.length > 1) (skip.size && !strict ? notes : ok).push(skip.size && !strict ? '途中の取っ手を飛ばして届く：' + [...skip].slice(0, 3).join('・') : skip.size ? '途中を飛ばせない（高さは床から届くが、取っ手からだけつかめる決まり from: hold）' : '途中を飛ばせない');
  if (R.chain && s.wall === 'bay') {
    // 縁を直によじ登る道が閉じているか：登り切る点が NO_GRAB の範囲に入っている（人だけ。下の床から）
    const e = mx + 36, n = 32 - mz, ng = (W.NO_GRAB || []).find(g => e > g.e0 && e < g.e1 && n > g.n0 && n < g.n1 && last.y > g.h0 && last.y < g.h1);
    (ng ? ok : notes).push(ng ? `縁の直のよじ登りは閉じている（${ng.id}）` : '縁を直によじ登れる（NO_GRAB の外）');
    // 高欄：登り切る口はふさがない・登り切れない範囲の縁框の上にはある
    const rails = ((W.MAP.chain || {}).rails || []).map(r => ({ x0: r.e0 - 36, x1: r.e1 - 36, z0: 32 - r.n1, z1: 32 - r.n0 })), hit = (x, z, r = .29) => rails.some(b => x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1);
    let open = 0, shut = 0, bad = 0;
    for (const h of H.filter(h => h.kind === 'rim')) for (let t = h.t0 + .22; t <= h.t1 - .22 + 1e-9; t += .1) { const can = h.mantle === false ? false : h.mantle ? t >= h.mantle[0] && t <= h.mantle[1] : true, [x, z] = R.at(s, t), blocked = hit(x - s.n[0] * .45, z - s.n[1] * .45);
      if (can && blocked) bad++; else if (can) open++; else if (blocked) shut++; else bad++; }
    (bad ? notes : ok).push(bad ? `高欄と登り切れる範囲が合わない（${bad} 点）` : `高欄：口 ${r2(open * .1)} m・高欄の下 ${r2(shut * .1)} m`);
    // 縦 1 列：長押の真上に縁框が無い
    const stack = H.some(a => H.some(b => b !== a && b.y > a.y && Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0) > 0));
    (stack ? notes : ok).push(stack ? '長押の真上に縁框がある' : '取っ手は横にずれている（縦に重ならない）');
  }
  if (low.size) notes.push('低い床から届く：' + [...low].slice(0, 4).join('・')); else ok.push('低い床から届かない');
  rows.push({ id: s.id, route: s.line, status: s.status, name: s.name, ok, notes });
  // 立体図の候補：取っ手は木の桁（設計だけの物は石の色）、道は入口 → 取っ手 → 出口
  const parts = H.map(h => { const [ax, az] = R.at(s, h.t0), [bx, bz] = R.at(s, h.t1), o = .2;
    const xs = [ax, bx, ax + s.n[0] * o, bx + s.n[0] * o], zs = [az, bz, az + s.n[1] * o, bz + s.n[1] * o];
    return { box: [Math.min(...xs), h.y - .2, Math.min(...zs), Math.max(...xs), h.y, Math.max(...zs)], mat: s.status === 'build' ? 'wood' : 'slate' }; });
  for (const b of solids.filter(b => /腰壁/.test(b.part)) ) if (s.id === 'pagoda-1') parts.push({ box: [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], mat: 'house' });
  const hang = H.map(h => { const [x, z] = R.at(s, (h.t0 + h.t1) / 2); return [x + s.n[0] * .34, h.y - 2.0 + .3, z + s.n[1] * .34]; });
  const pts = [s.route.from, ...hang, s.route.to], links = [];
  for (let i = 1; i < pts.length; i++) links.push({ a: pts[i - 1], b: pts[i], kind: i === 1 ? 'leap' : 'climb', two: s.status === 'build' });
  cands.push({ site: s.id, route: s.line, status: s.status, name: s.name, parts, links });
}
// 経路ごとに 1 つの候補（R1 = 五重塔の 4 か所をまとめる）
const groups = new Map(); for (const c of cands) { if (!groups.has(c.route)) groups.set(c.route, []); groups.get(c.route).push(c); }
const TEXT = {
  R1: { concept: '外の木の階段 3 本を外し、各層の切り欠きで上の層の軒の桁にぶら下がって登る。切り欠きは北 → 西 → 南へ回るので「登る → 縁を回り込む → 登る」の螺旋になる。最後は西の張り出しから最上の軒へ跳びつき、頂（今まで人は上がれなかった）へ。三層・四層・頂からはジップ（金堂・鐘楼）で抜ける。', look: '軒の桁（朱）と組物の斗。桁の下に白壁の腰壁（厚さ 0.3 m・裏は通れる）。', parkour: '跳ぶ → 桁をつかむ → 登り切る × 3、外へ跳びつく × 1。追手も同じ桁を伝う。' },
  R2: { concept: '山門の楼（山門の屋根から 3.4 m）へ、フックの代わりに北面の窓台 → 軒で上がる。', look: '漆喰の窓台・閉めた格子の窓・軒の桁。', parkour: '窓台へ跳びつく → 横へ跳び移る → 軒 → 楼の上。' },
  R3: { concept: '鐘楼の基壇（4.6）から柱の貫 → 屋根の軒（8.4）。', look: '柱の貫・軒の桁。', parkour: '貫へ跳びつく → 横 → 軒。' },
  R4: { concept: '西僧房の路地：妻壁の長押を伝い、路地をまたいで向かいの小堂の屋根へ。', look: '長押（朱）。', parkour: '長押を伝う → 後ろへ跳ぶ。' },
};
const out = { map: 'temple', before: {}, candidates: [...groups].map(([id, cs]) => ({ id, name: `${id}. ${cs[0].name.split('（')[0].replace(/ .*/, '')}`, view: 'iso', cut: [],
  status: cs.some(c => c.status === 'build') ? 'build' : 'design', ...TEXT[id], parts: cs.flatMap(c => c.parts), links: cs.flatMap(c => c.links),
  checks: rows.filter(r => r.route === id).map(r => ({ id: r.id, name: r.name, ok: r.ok, notes: r.notes })), metrics: {} })) };
if (!R.chain) fs.writeFileSync(path.join(root, 'tools/route-map/candidates-temple.json'), JSON.stringify(out, null, 1));   // 試作（PAGODA_CHAIN）のときは、立体図の候補を書き換えない
else if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
for (const r of rows) console.log(`${r.route} ${r.status.padEnd(6)} ${r.id.padEnd(12)} ${r.notes.length ? '要確認：' + r.notes.join('／') : 'ok'}  （${r.ok.join('・')}）`);
