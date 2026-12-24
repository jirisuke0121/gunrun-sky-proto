// 最初のプレイの前に測って選ぶ（quality-probe.js、12/24、docs/DEVICE_FPS_2026-12-24.md）：決め方だけを、端末の型ごとの数字で確かめる。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const window = { document: { hidden: false } }, sandbox = { window, URLSearchParams, location: { search: '', pathname: '/index.html' }, performance: { now: () => 0 }, setTimeout() {}, document: window.document, Uint8Array, Math, Infinity, Object, JSON };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../quality-probe.js'), 'utf8'), sandbox); const { decide, costOf, rule } = window.skyQualityProbe;
const HD = 1920 * 1080, phone = 844 * 390;
const pc = o => ({ mode: 'high', shadows: true, touch: false, px: HD, pxSmall: HD * .36, area: HD, most: HD, ...o });
const mobile = o => ({ mode: 'phone', shadows: false, touch: true, px: phone * 2.25, pxSmall: phone * 2.25 * .36, area: phone, most: phone * 2.25, ...o });
test('速い PC は何も変えない', () => { const r = decide(pc({ base: { cpu: 3, all: 6 }, small: { cpu: 3, all: 5 }, plain: { cpu: 2, all: 5 } })); assert.deepEqual([r.mode, r.pixels], ['high', 0]); });
test('CPU で詰まる PC：影だけ消す。画素を減らしても速くならないので、細かさはそのまま', () => {
  const r = decide(pc({ base: { cpu: 9, all: 14 }, small: { cpu: 9, all: 13.4 }, plain: { cpu: 5.5, all: 9 } })); assert.deepEqual([r.mode, r.pixels], ['light', 0]); assert.ok(r.ms < r.was * (1 - rule.gain));
});
// GitHub の Mac（本物の GPU、CPU を 1/4・1/6 の速さに絞る）で実際に出た数字。走ると 1 コマ 40〜70 ms のうち自前の計算が 28〜55 ms＝画素では速くならない。
// 送り出しの時間が 1 回だけ長引いた分（10.6 と 6.2）を画素のせいと数えて、半分の細かさまで下げていた（1 回めの作り）。
test('CPU が遅い端末の揺れた数字で、ぼやけさせない', () => {
  const now = [[1920 * 1080, [10.6, 21.3], [6.2, 16.8], [4.5, 22]], [1920 * 1080, [15.9, 26.3], [14.1, 21.8], [7.9, 18.6]], [1920 * 1080, [10.1, 23], [8.2, 17.7], [5.5, 16.4]]], v = ([cpu, all]) => ({ cpu, all });
  for (const [px, base, small, plain] of now) assert.equal(decide(pc({ px, pxSmall: px * .36, base: v(base), small: v(small), plain: v(plain) })).pixels, 0, String(base));
  for (const [base, small] of [[[6.5, 13.4], [4.5, 13.5]], [[8.2, 16.9], [11, 18.1]], [[5.3, 12], [4.4, 9.5]]]) assert.deepEqual([decide(mobile({ base: v(base), small: v(small) })).mode, decide(mobile({ base: v(base), small: v(small) })).pixels], ['phone', 0], String(base));
});
test('見込みは、本物の GPU で走った 1 コマの時間と桁が合う（9 通りの中央値で ±20%）', () => {
  const v = ([cpu, all]) => ({ cpu, all }), runs = [[[10.6, 21.3], [4.5, 22], 48.6], [[15.9, 26.3], [7.9, 18.6], 70.9], [[1.4, 6.5], 0, 10.6], [[6.5, 13.4], 0, 42.6], [[8.2, 16.9], 0, 60.4], [[2, 11.6], 0, 14.7], [[10.1, 23], [5.5, 16.4], 38.2], [[1.6, 8.1], 0, 8.7], [[5.3, 12], 0, 28.7]];
  const ratio = runs.map(([base, plain, real]) => costOf(v(base), rule.game * (plain ? plain[0] : base[0])) / real).sort((a, b) => a - b); assert.ok(ratio[4] > .8 && ratio[4] < 1.2, ratio.map(x => x.toFixed(2)).join(' '));
});
test('影を消すと決めた端末の画素のぶんは、影なしで測った値を使う', () => {
  const m = pc({ base: { cpu: 2, all: 60 }, small: { cpu: 2, all: 30 }, plain: { cpu: 1.6, all: 30 } }), rough = decide(m), sure = decide({ ...m, plainSmall: { cpu: 1.6, all: 24 } }), flat = decide({ ...m, plainSmall: { cpu: 1.6, all: 29 } });
  assert.deepEqual([rough.mode, sure.mode, flat.mode], ['light', 'light', 'light']); assert.ok(rough.pixels > 0 && sure.pixels === rule.floor); assert.equal(flat.pixels, 0, '影の計算が重かっただけなら、細かさは残す');
});
test('影を消しても速くならないなら残す', () => { const r = decide(pc({ base: { cpu: 8, all: 12 }, small: { cpu: 8, all: 11.8 }, plain: { cpu: 7.8, all: 11.9 } })); assert.deepEqual([r.mode, r.pixels], ['high', 0]); });
test('GPU の塗りで詰まる PC：影を消して、間に合う画素数まで（下限 960×540）', () => {
  const r = decide(pc({ base: { cpu: 3, all: 30 }, small: { cpu: 3, all: 14 }, plain: { cpu: 2.2, all: 25 } })); assert.equal(r.mode, 'light'); assert.ok(r.pixels >= rule.floor && r.pixels < HD * .7, r.pixels); assert.ok(r.ms <= rule.target + .1, r.ms);
  const poor = decide(pc({ base: { cpu: 3, all: 90 }, small: { cpu: 3, all: 40 }, plain: { cpu: 2.2, all: 80 } })); assert.equal(poor.pixels, rule.floor);
});
test('小さい窓で間に合っていても、全画面で足りなくなる端末には上限を覚えさせる', () => {
  const area = 960 * 540, r = decide(pc({ px: area, pxSmall: area * .36, area, base: { cpu: 2, all: 9 }, small: { cpu: 2, all: 5 }, plain: { cpu: 1.5, all: 7 } })); assert.equal(r.mode, 'high'); assert.ok(r.pixels > area && r.pixels < HD, r.pixels); assert.equal(Math.round(r.ms * 10), Math.round(costOf({ cpu: 2, all: 9 }, 1.5 * rule.game) * 10));
});
test('塗りで詰まるスマホ：1.0 倍まで（それでも遅ければ 0.75 倍まで）。足りる所で止める', () => {
  const some = decide(mobile({ base: { cpu: 2, all: 20 }, small: { cpu: 2, all: 11 } })); assert.ok(some.pixels > phone && some.pixels < phone * 2.25, some.pixels / phone);
  const more = decide(mobile({ base: { cpu: 2, all: 34 }, small: { cpu: 2, all: 18 } })); assert.equal(more.pixels, phone);
  const worst = decide(mobile({ base: { cpu: 3, all: 90 }, small: { cpu: 3, all: 45 } })); assert.equal(worst.pixels, Math.round(phone * .5625));
});
test('CPU で詰まるスマホ・画素で速くならない iPhone：細かさはそのまま', () => {
  assert.equal(decide(mobile({ base: { cpu: 14, all: 20 }, small: { cpu: 14, all: 17 } })).pixels, 0); assert.equal(decide(mobile({ base: { cpu: 6, all: 40 }, small: { cpu: 6, all: 39 } })).pixels, 0);
});
test('測り間違い（小さい方が遅い）では下げない', () => { const r = decide(mobile({ base: { cpu: 6, all: 20 }, small: { cpu: 6, all: 23 } })); assert.deepEqual([r.mode, r.pixels], ['phone', 0]); });
