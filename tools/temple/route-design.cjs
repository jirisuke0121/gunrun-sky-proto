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
const solids = W.MAP.solids.map(b => ({ id: b.id, part: b.part || b.id, type: b.type, x0: b.e0 - 36, x1: b.e1 - 36, z0: 32 - b.n1, z1: 32 - b.n0, y0: b.h0, y1: b.h1, top: b.rail && b.rail.top != null ? b.rail.top : b.h1 }));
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
// ── 12/09 塔の登り（TEMPLE_PAGODA_CLIMB=1 のときの CLIMB_SITES）：層ごとの連なりを確かめる ─────────────────────────────
//   届く：入口の框は下の床から 3.25〜3.8 m（跳んで届く・ふつうのよじ登りでは届かない）／架木は 3.8 m を超える（直には届かない）
//   跳び上がり：框 → 架木は上へ 0.6〜1.9 m（rise.s は斜めの手伸ばし）／角：入隅の端どうし 0.45 m 未満＝伝って回る・1.0 m 未満＝跳び移る
//   足：架木にぶら下がる足（架木 − 2.0 m）が下の床の追手の届き（+1.9 m）より上／登り切り：mantle の範囲の 0.6 m 奥に、取っ手の y − drop〜+0.6 の床
//   高欄：架木の取っ手の真下に高欄の当たりがあり、切れ目の取っ手（gap）の上には無い／近道：取っ手の外 0.3〜0.8 m の床から 3.8 m 以内の取っ手は入口の框だけ
const climbRows = [];
// 切り欠きの床（塔の外形の内）だけを見る。塔の外の東の石段の上（4.6 m）の真上の縁は、上の層の床の板の小口（0.4 m）で、体が当たらず、つかめない（ゲームで確かめた）
const inTower = (x, z) => x > 23.7 && x < 36 && z > -6 && z < 6;
if (R.climb) {
  const H = require(path.join(root, 'ledge-hang.js'));
  const all = R.CLIMB_SITES.flatMap(s => s.holds).map((h, i) => H.normalize(h, i)), byId = id => all.find(h => h.id === id);
  const rails = solids.filter(b => /^pagoda-rail-/.test(b.id));
  const railUnder = (h, s) => { const p = H.pointAt(h, s), x = p.x - h.n.x * .06, z = p.z - h.n.z * .06; return rails.some(b => x > b.x0 - .01 && x < b.x1 + .01 && z > b.z0 - .01 && z < b.z1 + .01 && Math.abs(b.top - h.y) < .05); };
  for (const S of R.CLIMB_SITES) {
    const ok = [], notes = [], F = S.route.from[1], hs = S.holds.map(h => byId(h.id)), rims = hs.filter(h => h.rise), rim = rims[0], rs = hs.filter(h => h.lead), gp = hs.find(h => h.from === 'hold');
    for (const rm of rims) { const reach = rm.y - F, rp = H.pointAt(rm, rm.len / 2), engineNo = W.noGrab(rp.x, rm.y, rp.z, F + 1.3, F);   // ふつうのよじ登り（エンジン）は、3.25 m 以下でも NO_GRAB で断る
      (reach <= 3.8 && (reach > 3.25 || engineNo) ? ok : notes).push(`框 ${rm.id} ${r2(reach)} m${engineNo ? '（ふつうのよじ登りは断る）' : ''}`);
      const up = H.hopTarget(all, rm, rm.len / 2, 'up'); (up ? ok : notes).push(up ? `${rm.id} → ${up.hold.id} 上へ ${r2(up.hold.y - rm.y)} m` : `${rm.id} の上に架木が無い`); }
    // 12/10 夜 2：切り欠きの床の上に出ている上の層の縁は、どこでも框（取っ手）がある＝下から跳べば、どこでつかんでも連なりに乗る（見えない決まりで断らない）
    { let miss = 0, all2 = 0; for (const b of solids.filter(b => b.type !== 'mono' && Math.abs(b.y1 - (F + 3)) < .05 && b.x1 > 22 && b.x0 < 38 && b.z1 > -7 && b.z0 < 7)) for (const [x0, z0, x1, z1, nx, nz] of [[b.x0, b.z0, b.x0, b.z1, -1, 0], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x0, b.z1, b.x1, b.z1, 0, 1]]) {
        const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / .1));
        for (let i = 0; i < k; i++) { const u = (i + .5) / k, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, below = inTower(x + nx * .5, z + nz * .5) ? floorsAt(x + nx * .5, z + nz * .5) : [];
          if (!below.some(y => Math.abs(y - F) < .05) || below.some(y => y > F + .5 && y < F + 3.2)) continue;   // 縁の外が切り欠きの床（上に何も無い）所だけ
          all2++; if (!rims.some(h => h.y === F + 3 && h.n.x * nx + h.n.z * nz > .9 && Math.abs(H.out(h, x, z)) < .05 && H.along(h, x, z) > -.25 && H.along(h, x, z) < h.len + .25)) miss++; } }
      (miss ? notes : ok).push(miss ? `框の無い縁 ${miss}/${all2}（0.1 m ごと）` : `切り欠きの縁は全部が框（${all2} 点）`); }
    // 高欄の切れ目：体（半径 0.27 m）が通らない幅（0.54 m 未満）。上の層の床の縁のうち、高欄の無い所の長さ
    { const top = F + 3, gaps = []; for (const b of solids.filter(b => b.type !== 'mono' && Math.abs(b.y1 - top) < .05 && b.x1 > 22 && b.x0 < 38 && b.z1 > -7 && b.z0 < 7)) for (const [x0, z0, x1, z1, nx, nz] of [[b.x0, b.z0, b.x0, b.z1, -1, 0], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x0, b.z1, b.x1, b.z1, 0, 1]]) {
        const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / .05)); let run = 0;
        for (let i = 0; i <= k; i++) { const u = (i + .5) / k, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, below = i < k && inTower(x + nx * .5, z + nz * .5) ? floorsAt(x + nx * .5, z + nz * .5) : [];
          const open = i < k && below.some(y => Math.abs(y - F) < .05) && !below.some(y => y > F + .5 && y < F + 3.2) && !rails.some(r => x - nx * .07 > r.x0 - .02 && x - nx * .07 < r.x1 + .02 && z - nz * .07 > r.z0 - .02 && z - nz * .07 < r.z1 + .02);
          if (open) run++; else { if (run) gaps.push(r2(run * L / k)); run = 0; } } }
      const wide = gaps.filter(g => g >= .54); (wide.length ? notes : ok).push(wide.length ? `体の通る切れ目 ${wide.join('・')} m` : `高欄の切れ目 ${gaps.join('・') || 'なし'} m（体 0.54 m は通らない）`); }
    for (const b of solids.filter(b => b.type !== 'mono' && Math.abs(b.y1 - (F + 3)) < .05 && b.x1 > 22 && b.x0 < 38 && b.z1 > -7 && b.z0 < 7)) for (let k = 0; k < 4; k++) { // 上の層の縁（切り欠きに面する辺）を下の床からつかめないか
      const ex = [[b.x0, (b.z0 + b.z1) / 2, -1, 0], [b.x1, (b.z0 + b.z1) / 2, 1, 0], [(b.x0 + b.x1) / 2, b.z0, 0, -1], [(b.x0 + b.x1) / 2, b.z1, 0, 1]][k], below = inTower(ex[0] + ex[2] * .5, ex[1] + ex[3] * .5) ? floorsAt(ex[0] + ex[2] * .5, ex[1] + ex[3] * .5) : [];
      if (below.some(y => Math.abs(y - F) < .05) && !below.some(y => y > F + .5 && y < F + 3.2) && !W.noGrab(ex[0], F + 3, ex[1], F + 1.3, F)) notes.push(`縁 ${b.id} の${'西東北南'[k]}をふつうにつかめる`); }
    for (const h of rs) { const d = h.y - F; (d > 3.8 ? ok : notes).push(`架木 ${h.id} ${r2(d)} m（直には届かない）`);
      const feet = h.y - 2.0 - F; (feet > 1.9 ? ok : notes).push(`架木の足 下の床 +${r2(feet)} m`);
      const k = Math.round(h.len / .1); let miss = 0; for (let i = 0; i <= k; i++) if (!railUnder(h, i * h.len / k)) miss++; (miss ? notes : ok).push(miss ? `${h.id} の下に高欄が無い所 ${miss}/${k + 1}` : `${h.id} の下は高欄`); }
    for (const h of rs) for (const e of [-1, 1]) { const cn = H.cornerNext(all, h, e); if (cn) ok.push(`${h.id} → ${cn.hold.id} ${cn.walk ? '入隅を伝う' : '跳び移る'} ${r2(cn.gap)} m`); }
    const ex = rs.filter(h => Array.isArray(h.mantle)); if (!ex.length) notes.push('登り切る範囲が無い');
    for (const h of ex) for (const [a, b] of h.mantle) { const sm = Math.min(h.len - .22, Math.max(.22, (a + b) / 2)), p = H.pointAt(h, sm), x = p.x - h.n.x * (h.over ?? .45), z = p.z - h.n.z * (h.over ?? .45);
      const fl = floorsAt(x, z).filter(y => y > h.y - (h.drop ?? .15) && y < h.y + .6); (fl.length ? ok : notes).push(fl.length ? `${h.id} 切れ目で登り切り ${r2(Math.max(...fl))} m` : `${h.id} の切れ目に床が無い`); }
    if (gp) { const p = H.pointAt(gp, gp.len / 2), x = p.x - gp.n.x * .06, z = p.z - gp.n.z * .06; (rails.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) ? notes : ok).push('切れ目に高欄が無い'); }
    const near = new Set(); for (const h of hs) for (let t = 0; t <= h.len; t += .25) for (const o of [.3, .55, .8]) { const p = H.pointAt(h, t);
      for (const y of floorsAt(p.x + h.n.x * o, p.z + h.n.z * o)) if (h.y - y <= 3.8 && h.y - y > 1 && !h.rise && h.from !== 'hold') near.add(`${h.id}←${r2(y)}`); }
    (near.size ? notes : ok).push(near.size ? '框を飛ばして届く：' + [...near].slice(0, 3).join('・') : '途中を飛ばせない');
    climbRows.push({ id: S.id, kind: S.kind, ok, notes });
  }
}
for (const r of climbRows) console.log(`R1 climb  ${r.id.padEnd(12)} ${r.kind.padEnd(12)} ${r.notes.length ? '要確認：' + r.notes.join('／') : 'ok'}  （${r.ok.join('・')}）`);
for (const r of rows) console.log(`${r.route} ${r.status.padEnd(6)} ${r.id.padEnd(12)} ${r.notes.length ? '要確認：' + r.notes.join('／') : 'ok'}  （${r.ok.join('・')}）`);
