// 2026-12-21：同じ平面で重なる 2 つの箱の面は、材質が違うと格子のちらつきになる。大きい方を数 mm 前へ（world-batching.js）。
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
(async () => {
  const { coplanarLifts: lifts, paintLifts: paint, COPLANAR, liftCoplanarBoxes } = await import(pathToFileURL(path.join(__dirname, '../world-batching.js')));
  const f = (plane, rect, skin, many = true) => ({ plane, rect, skin, many });
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'b')]), [1, 0], '大きい面が前');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [2, 2, 4, 4], 'a')]), [0, 0], '同じ材質は見えないので動かさない');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1-4000', [2, 2, 4, 4], 'b')]), [0, 0], '裏表の違う面は別');
  assert.deepEqual(lifts([f('1+4000', [0, 0, 10, 10], 'a'), f('1+4000', [10, 0, 12, 10], 'b')]), [0, 0], '隣り合うだけの面は動かさない');
  assert.deepEqual(lifts([f('0+5', [0, 0, 2, 2], 'a'), f('0+5', [0, 0, 4, 4], 'b'), f('0+5', [0, 0, 8, 8], 'c'), f('0+5', [0, 0, 9, 9], 'd')]), [0, 1, 2, COPLANAR.levels], '重なりは 2 段まで');
  assert.ok(COPLANAR.step * COPLANAR.levels <= .01, '人の足元と見分けのつく段にしない');
  // 12/29：塗りが 2 つだけの床は、面ごとでなく塗りごとに段を決める（同じ塗りの隣どうしは同じ高さ＝つなぎ目に線が出ない）。面積の合計が大きい塗りが前
  { const roof = [f('1+4000', [0, 0, 4, 10], 'roof'), f('1+4000', [4, 0, 5, 1], 'roof'), f('1+4000', [0, 2, 3, 3], 'wall'), f('1+4000', [4, 0, 6, 1], 'wall')];
    assert.deepEqual(lifts(roof, { ...COPLANAR, free: true }), [1, 0, 0, 1], '面ごとに決めると、隣どうしの同じ屋根の板が 4 mm ずれる'); assert.deepEqual(paint(roof), [1, 1, 0, 0], '塗りごとに決めると、屋根の板は全部 1 段・壁の頭はそのまま'); assert.deepEqual(paint([...roof, f('1+4000', [0, 10, 4, 14], 'deck')]), [1, 1, 0, 0, 0], '隣に別の塗りの床が続いていても同じ');
    const single = roof.map(v => ({ ...v, many: false })); assert.deepEqual(paint(single), lifts(single, { ...COPLANAR, free: true }), '材質が 1 つだけの箱（板の道・広場）は、前のとおり面ごと');
    const wall = roof.map(v => ({ ...v, plane: '0+4000' })); assert.deepEqual(paint(wall), lifts(wall, { ...COPLANAR, free: true }), '壁の面は、前のとおり面ごと'); }
  assert.deepEqual(paint([f('1+4000', [0, 0, 4, 10], 'a'), f('1+4000', [4, 0, 8, 10], 'b')]), [0, 0], '隣り合うだけで重ならない床は動かさない');
  { const three = [f('1+5', [0, 0, 2, 2], 'a'), f('1+5', [0, 0, 4, 4], 'b'), f('1+5', [0, 0, 8, 8], 'c')]; assert.deepEqual(paint(three), lifts(three, { ...COPLANAR, free: true }), '塗りが 3 つ以上なら、前のとおり面ごと'); }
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
  { const stone = box([0, -1, 0], [10, 0, 4], 'stone'), wood = box([2, -.3, 1], [5, 0, 3], 'wood'); assert.equal(run([stone, wood]), 1); assert.deepEqual([top(stone), top(wood)], [COPLANAR.step, 0], '石の橋（大きい方）が 4 mm 前、重ねた板はそのまま'); const ys = [...stone.mesh.geometry.attributes.position.array].filter((v, i) => i % 3 === 1), up = ys.filter(v => v > 0), down = ys.filter(v => v === -1);
    assert.equal(up.length, 12, '上の面の 4 点と、そこへ続く横の面の角 8 点を一緒に動かす（横が残ると、縁に 4 mm のすき間が開いて空が見える）'); assert.equal(down.length, 12, '下の縁はそのまま'); assert.ok(up.every(v => Math.abs(v - COPLANAR.step) < 1e-6)); assert.equal(stone.maxY, 0, '当たりの箱は同じ'); }
  { const floor = box([0, -1, 0], [10, 0, 4], 'stone'), beside = box([9, -.6, 1], [10, .5, 3], 'wood'), under = box([2, -.3, 1], [5, 0, 3], 'wood'); assert.equal(run([floor, beside, under]), 2); const p = floor.mesh.geometry.attributes.position, xs = new Set(), y = new Set(); for (let i = 0; i < p.count; i++) { xs.add(+p.getX(i).toFixed(4)); y.add(+p.getY(i).toFixed(4)); } assert.deepEqual([...xs].sort((a, b) => a - b), [0, 10 + COPLANAR.step]); assert.deepEqual([...y].sort((a, b) => a - b), [-1, COPLANAR.step], '上と横の 2 面が前へ出る箱でも、角は 1 つの点のまま'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([10, -1, 0], [14, 0, 4], 'wood'); assert.equal(run([a, b]), 0, '隣り合うだけの床は動かさない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'stone'); assert.equal(run([a, b]), 0, '同じ材質は動かさない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood', { hidden: true }); assert.equal(run([a, b]), 0, '描かない箱は数えない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood', { type: 'door' }); assert.equal(run([a, b]), 0, '動く扉は数えない'); }
  { const a = box([0, -1, 0], [10, 0, 4], 'stone'), b = box([2, -.3, 1], [5, 0, 3], 'wood'); assert.equal(run([a, b], { lift: false }), 0); assert.equal(top(a), 0, '?coplanar=0 では前のまま'); }
  console.log('PASS coplanar');
})().catch(e => { console.error(e); process.exit(1); });
