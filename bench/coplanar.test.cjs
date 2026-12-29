// 2026-12-21：同じ平面で重なる 2 つの箱の面は、材質が違うと格子のちらつきになる。大きい方を数 mm 前へ（world-batching.js）。
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const { coplanarLifts: lifts, COPLANAR, liftCoplanarBoxes } = await import(pathToFileURL(path.join(__dirname, '../world-batching.js')));
  const f = (plane, rect, skin) => ({ plane, rect, skin });
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'b')]), [1, 0], '大きい面が前');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'a')]), [0, 0], '同じ材質は見えないので動かさない');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1-4000', [2, 2, 4, 4], 'b')]), [0, 0], '裏表の違う面は別');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [10, 0, 12, 10], 'b')]), [0, 0], '隣り合うだけの面は動かさない');
  assert.deepEqual(lifts([f('0+5', [0, 0, 2, 2], 'a'), f('0+5', [0, 0, 4, 4], 'b'), f('0+5', [0, 0, 8, 8], 'c'), f('0+5', [0, 0, 9, 9], 'd')]), [0, 1, 2, COPLANAR.levels], '重なりは 2 段まで');
  assert.ok(COPLANAR.step * COPLANAR.levels <= .01, '人の足元と見分けのつく段にしない');
  // 12/29：材質が 1 つだけの箱（石の橋に重ねた木の板）も、まとめる前に床の上の面だけを上げる（liftCoplanarBoxes）
  const attr = (array, size) => ({ array: Float32Array.from(array), itemSize: size, count: array.length / size, getX(i) { return this.array[i * size]; }, getY(i) { return this.array[i * size + 1]; }, getZ(i) { return this.array[i * size + 2]; } });
  const box = (min, max, skin, extra = {}) => {
    const pos = [], nor = [], idx = [], side = (n, c) => { const v = pos.length / 3; for (const q of c) { pos.push(...q); nor.push(...n); } idx.push(v, v + 1, v + 2, v, v + 2, v + 3); };
    const [x0, y0, z0] = min, [x1, y1, z1] = max;
    side([1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]); side([-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]);
    side([0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]); side([0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    side([0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]); side([0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
    return { type: 'solid', minX: x0, minY: y0, minZ: z0, maxX: x1, maxY: y1, maxZ: z1, mesh: { isMesh: true, visible: true, parent: scene, matrixAutoUpdate: false, material: { uuid: skin }, geometry: { index: { count: 36, getX: i => idx[i] }, attributes: { position: attr(pos, 3), normal: attr(nor, 3) }, groups: [] } }, ...extra };
  };
  const scene = {}, top = b => { const p = b.mesh.geometry.attributes.position; let y = -1e9; for (let i = 0; i < p.count; i++) y = Math.max(y, p.getY(i)); return +y.toFixed(4); }, run = (list, o = { lift: true }) => liftCoplanarBoxes({ ue: scene, jn: list }, o);
  { const stone = box([0, -1, 0], [10, 0, 4], 'stone'), wood = box([2, -.3, 1], [5, 0, 3], 'wood'); assert.equal(run([stone, wood]), 1); assert.deepEqual([top(stone), top(wood)], [COPLANAR.step, 0], '石の橋（大きい方）が 4 mm 前、重ねた板はそのまま'); assert.equal([...stone.mesh.geometry.attributes.position.array].filter((v, i) => i % 3 === 1 && v > 0).length, 4, '動かすのは上の面の 4 点だけ（横・裏の面と当たりの箱は同じ）'); assert.equal(stone.maxY, 0); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([10, -1, 0], [14, 0, 4], 'wood'); assert.equal(run([a, b]), 0, '隣り合うだけの床は動かさない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'stone'); assert.equal(run([a, b]), 0, '同じ材質は動かさない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood', { hidden: true }); assert.equal(run([a, b]), 0, '描かない箱は数えない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood', { type: 'door' }); assert.equal(run([a, b]), 0, '動く扉は数えない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood'); assert.equal(run([a, b], { lift: false }), 0); assert.equal(top(a), 0, '?coplanar=0 では前のまま'); }
  console.log('PASS coplanar');
})().catch(e => { console.error(e); process.exit(1); });
