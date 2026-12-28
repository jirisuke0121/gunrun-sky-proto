// お寺の ①〜③ の道の技：つなぎ目で体の速さが急に変わらない（12/28 その 3。docs/TEMPLE_ASCENT_2026-12-28.md の 8 章）
// 床・壁・手すりを蹴る所、手をつく所、着く所（PUSH）だけは 10.7 m/s まで、ほかは 5.7 m/s まで。
const assert = require('node:assert/strict'), path = require('node:path'), root = path.resolve(__dirname, '..');
const A = require(root + '/temple-ascent.js'), X = require(root + '/temple-cross.js'), Y = require(root + '/temple-hall.js');
const AT = { under: [A, 36.2, 7, 8], speed: [A, 38.6, 15, 4.6], catch: [A, 54.5, 31.5, 4.6], tic: [A, 60.4, 31.5, 7.6], rail: [X, 60.5, 36.5, 10.6], grind: [X, 57, 32, X.cable(57) - 1.95], kong: [X, 37, 32, 9.8], kane: [X, 18.5, 30, 4.6], tourou: [Y, 36, 25, 1.2], hiza: [Y, 33, 36, 1.2], kake: [Y, 37, 51.5, 0] };
const PUSH = { speed: [1], catch: [1, 2], tic: [1, 2], rail: [1], grind: [4], kong: [2, 4], tourou: [2], hiza: [2], kake: [1, 5] };
let n = 0;
for (const [id, [M, e, north, h]] of Object.entries(AT)) {
  const p = M.plan(id, { x: e - 36, y: h, z: 32 - north }, 20); assert.ok(p, id);
  const v = t => { const a = p.at(Math.max(0, t - .006)), b = p.at(Math.min(p.T - 1e-6, t + .006)); return a.map((x, i) => (b[i] - x) / .012); };
  for (let t = 0, k = p.seg(0)[0]; t < p.T - .02; t += .001) {
    const now = p.seg(t)[0]; if (now === k) continue; k = now;
    const a = v(t - .01), b = v(t + .01), d = Math.hypot(...a.map((x, i) => x - b[i])), max = PUSH[id]?.includes(k) ? 10.7 : 5.7;
    assert.ok(d < max, `${id} の区切り ${k}（${p.at(t).map(x => x.toFixed(2))}）で速さが ${d.toFixed(1)} m/s 飛ぶ`); n++;
  }
}
console.log(`PASS temple-joints：11 の技・つなぎ目 ${n} か所`);
