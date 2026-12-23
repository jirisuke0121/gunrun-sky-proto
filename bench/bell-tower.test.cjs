// 中央屋上の鐘楼（12/23 から既定、?crown=0 で前、docs/ROOF_CROWN_2026-12-23.md）の決まり：今ある仕掛けの通り道に入らない・溝を跳ぶ人の頭に当たらない・つかんで立てる「追手の来られない頭」を作らない。
const assert = require('node:assert/strict'), P = require('../tools/roof-crown/plans.js').tower, { clash } = require('../tools/roof-crown/clear.cjs');
assert.deepEqual(clash('tower'), [], '今ある仕掛け（溝・筒・ジップ・石段・樽・はしご）の通り道に入っている');
const box = Object.fromEntries(P.parts.filter(p => p.box).map(p => [p.id, p.box])), floor = box.deck[4];
for (const id of ['deck', 'lip']) { assert.ok(box[id][1] >= 11.05, id + ' の下は、溝を跳ぶ人の頭 11.05 m より上'); assert.equal(box[id][4], floor, id + ' は同じ高さ'); }
assert.ok(floor - 8 > 3.25 && floor - 8 <= 3.6, '屋上からは赤でだけ上がれ、追手は登れる高さ（3.25〜3.6 m）');
assert.equal(box.lip[0], box.deck[3], '張り出しと床の間にすき間を作らない');
assert.ok(box.yard[4] > floor + 3.25, '鉄棒の柱のてっぺんは、床からつかめない高さ');
for (const b of Object.values(box)) assert.ok(b[3] <= 14, '東の隙間（x 14〜17）に出さない');
const bell = P.parts.find(p => p.bell).bell; assert.ok(bell.at[1] >= 9.4, '鐘の口は、溝の底から跳んだ頭 9.3 m より上');
console.log('ok 鐘楼の決まり', P.parts.length, '部品');
