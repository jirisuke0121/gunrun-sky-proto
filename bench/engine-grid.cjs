// ページの中の oe（体が入るか。12/25 から、4 m のマスの表 Pa を直接引く。tools/entry-smooth-patch.py）を取り出して試す検査のための、マスの表の代わり。
//   Object.assign(ctx, require('./engine-grid.cjs')(() => jn))   // jn：いまの箱の一覧（あとから差し替わってもよい）
module.exports = list => ({ ki: 4, ud: (r, a) => (r + 500) * 2e3 + (a + 500), Pa: { get(key) { const r = Math.floor(key / 2e3) - 500, a = key % 2e3 - 500, at = v => Math.floor(v / 4);
  return list().filter(b => at(b.minX) <= r && at(b.maxX) >= r && at(b.minZ) <= a && at(b.maxZ) >= a); } } });
