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
    if (Math.abs(dy) > 1.9 || gap > 2.6) notes.push(`跳び移り ${a.id}→${b.id}：上下 ${r2(dy)} m・横 ${r2(gap)} m`); else ok.push(`跳び移り 上下 ${r2(dy)}・横 ${r2(gap)} m`);
    if (gap === 0 && dy > 0 && Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0) > .4) notes.push(`縦 1 列（${a.id} の真上に ${b.id}）`); }
  const last = H[H.length - 1], tm = (last.t0 + last.t1) / 2, [fx, fz] = R.at(s, tm), mx = fx - s.n[0] * .45, mz = fz - s.n[1] * .45;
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
  if (H.length > 1) (skip.size ? notes : ok).push(skip.size ? '途中の取っ手を飛ばして届く：' + [...skip].slice(0, 3).join('・') : '途中を飛ばせない');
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
fs.writeFileSync(path.join(root, 'tools/route-map/candidates-temple.json'), JSON.stringify(out, null, 1));
for (const r of rows) console.log(`${r.route} ${r.status.padEnd(6)} ${r.id.padEnd(12)} ${r.notes.length ? '要確認：' + r.notes.join('／') : 'ok'}  （${r.ok.join('・')}）`);
// 12/09 試作：?pagodaChain=traverse の連なり（TEMPLE_CHAIN=traverse node tools/temple/route-design.cjs）。角でつながる取っ手の道をデータだけで確かめる。
//   最初の取っ手：床から 3.8 m 以内・そこでは登り切れない（高欄）・その縁はふつうのよじ登りも閉じてある（NO_GRAB）
//   角：続く 2 本の端が 1.0 m 以内・向きが直角（0.45 m 以内は伝って回る・それより離れていれば跳び移る）
//   登り切る取っ手：外 0.3〜0.8 m の帯に、3.8 m 以内の床が無い（床から直に届かない＝最初の取っ手を飛ばせない）・0.45 m 奥に床がある
//   手の旅：道の長さ（2〜3 m が目安）と、伝う速さ 1.4 m/s での秒数
if (R.chain) {
  const noGrab = (W.NO_GRAB || (W.MAP && W.MAP.NO_GRAB) || []);
  console.log('\n連なり（?pagodaChain=' + R.chain + '）');
  const all = R.chainHolds(R.CHAINS), by = id => all.find(h => h.id === id), len = h => Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]), pt = (h, s) => { const L = len(h); return [h.a[0] + (h.b[0] - h.a[0]) * s / L, h.a[1] + (h.b[1] - h.a[1]) * s / L]; };
  for (const c of R.CHAINS) for (const r of R.chainRoutes([c])) {
    const notes = [], ok = [], P = r.path.map(st => ({ ...st, h: by(st.hold) })), first = P[0], last = P[P.length - 1];
    const rise = c.top - r.from[1]; (rise <= 3.8 ? ok : notes).push(`届く ${r2(rise)} m`);
    (first.h.mantle === false ? ok : notes).push(first.h.mantle === false ? '最初の取っ手では登り切れない（高欄）' : '最初の取っ手で登り切れる（1 手で済む）');
    const [fx, fz] = pt(first.h, first.a), e = fx + 36 - first.h.n[0] * .1, n = 32 - (fz - first.h.n[1] * .1), closed = noGrab.some(g => e > g.e0 && e < g.e1 && n > g.n0 && n < g.n1 && c.top > g.h0 && c.top < g.h1);
    (closed ? ok : notes).push(closed ? 'その縁はよじ登りも閉じてある' : 'その縁をふつうによじ登れる（NO_GRAB に無い）');
    let travel = 0, sec = 0;
    P.forEach((st, i) => { const d = Math.abs((st.b ?? st.a) - st.a); travel += d; sec += d / 1.4; const nx = P[i + 1]; if (!nx) return;
      const [ax, az] = pt(st.h, st.b ?? st.a), [bx, bz] = pt(nx.h, nx.a), ends = [st.h.a, st.h.b].flatMap(p => [nx.h.a, nx.h.b].map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))), gap = Math.min(...ends), dot = st.h.n[0] * nx.h.n[0] + st.h.n[1] * nx.h.n[1];
      const hop = gap >= .45, d2 = Math.hypot(bx - ax, bz - az); travel += d2; sec += hop ? .36 + d2 * .07 : .34;
      (gap <= 1.0 && Math.abs(dot) < .3 ? ok : notes).push(`角 ${st.hold}→${nx.hold}：端 ${r2(gap)} m・${hop ? '跳び移る' : '伝って回る'}`); });
    for (const st of P.filter(st => st.h.mantle !== false)) { const reach = new Set(), L = len(st.h);
      for (let s = 0; s <= L; s += .25) for (const o of [.3, .55, .8]) { const [x, z] = pt(st.h, s); for (const y of floorsAt(x + st.h.n[0] * o, z + st.h.n[1] * o)) if (y < c.top - 1 && c.top - y <= 3.8) reach.add(r2(y)); }
      (reach.size ? notes : ok).push(reach.size ? `${st.hold} に床から直に届く（${[...reach].join('・')} m）` : `${st.hold} は床から届かない（下に床が無い）`); }
    const [lx, lz] = pt(last.h, last.b ?? last.a), top = floorsAt(lx - last.h.n[0] * .45, lz - last.h.n[1] * .45).filter(y => y > c.top - .15 && y < c.top + .6);
    (top.length ? ok : notes).push(top.length ? `登り切り ${r2(Math.max(...top))} m` : '登り切る床が無い');
    (travel <= 3.6 ? ok : notes).push(`手の旅 ${r2(travel)} m・約 ${r2(sec)} 秒（跳んでつかむ・登り切るを除く）`);
    ok.push('縦に積んでいない（同じ高さを横へ）');
    console.log(`R1 chain  ${r.id.padEnd(12)} ${notes.length ? '要確認：' + notes.join('／') : 'ok'}  （${ok.join('・')}）`);
  }
}
