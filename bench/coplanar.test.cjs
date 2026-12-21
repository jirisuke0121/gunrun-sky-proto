// 2026-12-21：同じ平面で重なる 2 つの箱の面は、材質が違うと格子のちらつきになる。大きい方を数 mm 前へ（world-batching.js）。
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const { coplanarLifts: lifts, COPLANAR } = await import(pathToFileURL(path.join(__dirname, '../world-batching.js')));
  const f = (plane, rect, skin) => ({ plane, rect, skin });
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'b')]), [1, 0], '大きい面が前');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'a')]), [0, 0], '同じ材質は見えないので動かさない');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1-4000', [2, 2, 4, 4], 'b')]), [0, 0], '裏表の違う面は別');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [10, 0, 12, 10], 'b')]), [0, 0], '隣り合うだけの面は動かさない');
  assert.deepEqual(lifts([f('0+5', [0, 0, 2, 2], 'a'), f('0+5', [0, 0, 4, 4], 'b'), f('0+5', [0, 0, 8, 8], 'c'), f('0+5', [0, 0, 9, 9], 'd')]), [0, 1, 2, COPLANAR.levels], '重なりは 2 段まで');
  assert.ok(COPLANAR.step * COPLANAR.levels <= .01, '人の足元と見分けのつく段にしない');
  console.log('PASS coplanar');
})().catch(e => { console.error(e); process.exit(1); });
