// 試作 ?pagodaChain=eave（五重塔の軒の下の部材を伝う登り）の設計を、データだけで確かめる。2026-12-09
//   node tools/temple/chain-design.cjs      （中で PAGODA_CHAIN=eave を立てる。何も書き出さない）
// route-design.cjs は「壁の面に取っ手が縦に並ぶ場所」の形なので、軒の下（腕木は壁から外へ・丸桁は壁沿い・軒先は外向き）は別に見る。
// 確かめること（数字は ledge-hang.js の CFG と temple-world.js の MAX_UP）
//   届く     ：下の縁から最初の部材まで 3.8 m 以内
//   直に登れない：下の縁の上は軒裏（斜面の箱の下面）でふさがる。軒先は縁の端より外・外向き
//   移り     ：部材 → 部材は横 0.4〜2.6 m、部材 → 軒先は上 0.6 m 以内の回り込み（外へ 0.9〜2 m）
//   登り切り  ：軒先の 0.45 m 奥に、軒先の高さの床（瓦の斜面）。斜面の段は 0.35 m 以下で上の縁へ続く
//   縦 1 列   ：続く 2 つの部材が同じ面で真上に重ならない。層ごとに面が回る
//   地図を広げない：斜面は今の軒の線（塔身から 3.8 m）より外へ出ない
//   足の下    ：部材にぶら下がった足は下の縁の上（追手の手が届く）。軒先にぶら下がった足の下に何があるか
process.env.PAGODA_CHAIN = 'eave';
const path = require('node:path'), root = path.resolve(__dirname, '../..');
const R = require(path.join(root, 'temple-routes.js')), W = require(path.join(root, 'temple-world.js'));
const solids = W.MAP.solids.map(b => ({ id: b.id, type: b.type, x0: b.e0 - 36, x1: b.e1 - 36, z0: 32 - b.n1, z1: 32 - b.n0, y0: b.h0, y1: b.h1 }));
const at = (x, z) => solids.filter(b => b.type !== 'mono' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
const r2 = v => Math.round(v * 100) / 100, MAX_UP = 3.25, REACH = 3.8;
if (!R.chain) { console.log('chain off'); process.exit(1); }
let bad = 0; const faces = [];
for (const s of R.CHAIN_SITES) {
  const b = s.bay, ok = [], notes = [], P = (o, t) => [b.c[0] + b.O[0] * o + b.T[0] * t, b.c[1] + b.O[1] * o + b.T[1] * t];
  const oOf = p => (p[0] - b.c[0]) * b.O[0] + (p[1] - b.c[1]) * b.O[1], tOf = p => (p[0] - b.c[0]) * b.T[0] + (p[1] - b.c[1]) * b.T[1];
  const byId = Object.fromEntries(s.holds.map(h => [h.id, h])), path_ = s.route.path.map(p => byId[p.hold]), first = path_[0], lip = path_[path_.length - 1];
  faces.push(b.O.join(','));
  // 届く
  const rise = first.y - b.H; (rise <= REACH ? ok : notes).push(`最初の部材まで ${r2(rise)} m`);
  // 直に登れない：縁（o 1.5〜端）の上の箱の下面
  let open = 0, low = 9; for (let o = 1.6; o < b.edge; o += .2) for (let t = -2.9; t <= 2.9; t += .4) { const [x, z] = P(o, t), over = at(x, z).filter(q => q.y0 > b.H + .5 && q.y0 < b.H + 3.2); if (!over.length) open++; else low = Math.min(low, ...over.map(q => q.y0 - b.H)); }
  (open ? notes : ok).push(open ? `縁の上が空いている点 ${open}` : `縁の上は軒裏（床から ${r2(low)} m）`);
  const lipO = oOf(lip.a), outGap = lipO - b.edge, lipRise = lip.y - b.H;
  const outward = lip.n[0] * b.O[0] + lip.n[1] * b.O[1] > .9;
  (outward && outGap > .3 ? ok : notes).push(`軒先は縁の端の ${r2(outGap)} m 外・外向き（高さは ${r2(lipRise)} m ＝ ${lipRise <= MAX_UP ? 'よじ登れる高さなので、実ゲームの走査で確かめる' : 'よじ登れない'}）`);
  // 移り
  for (let i = 1; i < path_.length; i++) { const a = path_[i - 1], c = path_[i], dy = c.y - a.y;
    if (c === lip) { const out = lipO - Math.max(oOf(a.a), oOf(a.b)), viaEnd = a.corner && (a.corner.a === lip.id || a.corner.b === lip.id);
      (viaEnd && dy <= .6 && out <= 2 ? ok : notes).push(`${a.id} の端 → 軒先：上 ${r2(dy)}・外 ${r2(out)} m${a.corner.shift ? '・横 ' + a.corner.shift : ''}`); }
    else { const a0 = Math.min(tOf(a.a), tOf(a.b)), a1 = Math.max(tOf(a.a), tOf(a.b)), c0 = Math.min(tOf(c.a), tOf(c.b)), c1 = Math.max(tOf(c.a), tOf(c.b)), gap = Math.max(0, c0 - a1, a0 - c1);
      (Math.abs(dy) < .01 && gap >= .4 && gap <= 2.6 ? ok : notes).push(`${a.id} → ${c.id}：横 ${r2(gap)} m`); } }
  // 部材から直に上がれない（登り切りは軒先だけ）
  const direct = s.holds.filter(h => h !== lip && h.mantle !== false); (direct.length ? notes : ok).push(direct.length ? '軒先の前に登り切れる部材：' + direct.map(h => h.id).join('・') : '登り切りは軒先だけ');
  // 登り切り → 斜面 → 上の縁
  const mid = [(lip.a[0] + lip.b[0]) / 2, (lip.a[1] + lip.b[1]) / 2], ys = [];
  for (let o = lipO - .45; o > 1.2; o -= .15) { const [x, z] = P(o, 0), f = at(x, z).map(q => q.y1).filter(y => y > b.H + 2 && y < b.H + 3.3); ys.push(f.length ? Math.max(...f) : null); }
  const step = Math.max(...ys.slice(1).map((y, i) => y == null || ys[i] == null ? 9 : y - ys[i]));
  (ys[0] != null && Math.abs(ys[0] - lip.y) < .16 && step <= .35 && Math.abs(ys[ys.length - 1] - (b.H + 3)) < .01 ? ok : notes).push(`軒先の奥の床 ${r2(ys[0])} m → 段 ${r2(step)} m 以下で上の縁 ${r2(ys[ys.length - 1])} m`);
  // 縦 1 列（同じ向きの面で、横の範囲が重なって上にある）
  for (let i = 1; i < path_.length; i++) { const a = path_[i - 1], c = path_[i]; if (a.n[0] * c.n[0] + a.n[1] * c.n[1] > .9 && c.y > a.y + .1 && Math.abs(oOf(a.a) - oOf(c.a)) < .3) notes.push(`縦 1 列：${a.id} の真上に ${c.id}`); }
  // 地図を広げない
  const far = Math.max(...solids.filter(q => q.id.startsWith(`pg-slope-${b.tier + 1}-`)).flatMap(q => [[q.x0, q.z0], [q.x1, q.z1]].map(oOf)));
  (far <= 3.8 + 1e-6 ? ok : notes).push(`斜面の外の端は塔身から ${r2(far)} m（今の軒は 3.8 m）`);
  // 足の下
  const feet = r2(first.y - 2 - b.H), [lx, lz] = P(lipO + .34, 0), under = at(lx, lz).map(q => q.y1).filter(y => y < lip.y - 2), drop = under.length ? r2(lip.y - 2 - Math.max(...under)) : null;
  ok.push(`部材にぶら下がった足は縁の ${feet} m 上`); ok.push(`軒先にぶら下がった足の下は ${drop == null ? '床なし' : drop + ' m 下の床'}`);
  if (notes.length) bad++;
  console.log(`${s.id} ${b.kit.padEnd(8)} ${notes.length ? '要確認：' + notes.join('／') : 'ok'}\n    （${ok.join('・')}）`);
}
const turn = new Set(faces).size === faces.length; if (!turn) bad++;
console.log(`層ごとの面：${faces.join(' → ')}　${turn ? 'ok（層ごとに面が回る＝縦に積んでいない）' : '要確認：同じ面が続く'}`);
console.log(bad ? `要確認 ${bad} 件` : 'データの上では合格。走査・実入力で確かめる物：軒先へ外から直に着けないか（床の格子 × 8 方向の走査）・斜めの入り・追手の伝い');
