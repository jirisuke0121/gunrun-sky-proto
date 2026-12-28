// 人の姿勢の詰め方（three-core.js の skyMorphLive・skyHalf、docs/MORPH_LIVE_2026-12-28.md）：効いている姿勢を落とさない・合計を保つ・32 個を超えたら大きい順・16 ビットの小数のずれ
const assert = require('node:assert/strict'), s = require('node:fs').readFileSync(require('node:path').join(__dirname, '../three-core.js'), 'utf8');
const src = s.slice(s.indexOf('function skyMorphLive('), s.indexOf('function Ox(')); const { live, half } = new Function(src + ';return { live: skyMorphLive, half: skyHalf }')();
const sum = a => a.reduce((x, y) => x + y, 0), near = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b);
{ const w = Array(364).fill(0); w[3] = .6; w[200] = .399; w[363] = .001; w[50] = 1e-7; const n = live(w); assert.equal(n, 3); assert.deepEqual([...live.index.slice(0, 3)], [3, 200, 363]); near(sum([...live.weight]), sum(w)); near(live.weight[0], .6); assert.equal(live.weight[3], 0); }
{ const w = Array.from({ length: 364 }, (_, i) => (i % 7 ? .001 : .02)); const n = live(w); assert.ok(n <= 32); assert.ok([...live.index.slice(0, n)].every(i => i % 7 === 0), '大きい物を残す'); }
{ const w = [.5, 0, -.25, .1]; const n = live(w); assert.equal(n, 3); assert.deepEqual([...live.weight.slice(0, 4)].map(v => +v.toFixed(3)), [.5, -.25, .1, 0], '小さいモデルの重みは変えない'); }
const dec = h => { const e = h >> 10 & 31, m = h & 1023, g = h & 32768 ? -1 : 1; return e ? g * 2 ** (e - 15) * (1 + m / 1024) : g * 2 ** -14 * m / 1024; };
for (let i = 0; i < 50000; i++) { const f = new Float32Array([(Math.random() - .5) * 4 * 10 ** (-6 * Math.random())]); near(dec(half(f)[0]), f[0], 5.2e-4); }
assert.equal(dec(half(new Float32Array([0]))[0]), 0);
assert.ok(!/MORPHTARGETS_COUNT; i/.test(s), '全部の層を回す所が残っていない'); console.log('PASS morph-live');
