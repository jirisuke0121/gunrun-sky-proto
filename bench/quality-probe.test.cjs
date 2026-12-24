// 最初のプレイの前に測って選ぶ（quality-probe.js、12/24、docs/DEVICE_FPS_2026-12-24.md）：決め方だけを、端末の型ごとの数字で確かめる。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const window = { document: { hidden: false } }, sandbox = { window, URLSearchParams, location: { search: '', pathname: '/index.html' }, performance: { now: () => 0 }, setTimeout() {}, document: window.document, Uint8Array, Math, Infinity, Object, JSON };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../quality-probe.js'), 'utf8'), sandbox); const { decide, costOf, rule } = window.skyQualityProbe;
const HD = 1920 * 1080, phone = 844 * 390;
const pc = o => ({ mode: 'high', shadows: true, touch: false, px: HD, pxSmall: HD * .36, area: HD, most: HD, ...o });
const mobile = o => ({ mode: 'phone', shadows: false, touch: true, px: phone * 2.25, pxSmall: phone * 2.25 * .36, area: phone, most: phone * 2.25, ...o });
test('速い PC は何も変えない', () => { const r = decide(pc({ base: { cpu: 3, all: 6 }, small: { cpu: 3, all: 5 }, plain: { cpu: 2, all: 5 } })); assert.deepEqual([r.mode, r.pixels], ['high', 0]); });
test('CPU で詰まる PC：影だけ消す。画素を減らしても速くならないので、細かさはそのまま', () => {
  const r = decide(pc({ base: { cpu: 9, all: 14 }, small: { cpu: 9, all: 13.4 }, plain: { cpu: 5.5, all: 9 } })); assert.deepEqual([r.mode, r.pixels], ['light', 0]); assert.ok(r.ms < r.was * .85);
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
  const some = decide(mobile({ base: { cpu: 4, all: 20 }, small: { cpu: 4, all: 11 } })); assert.ok(some.pixels > phone && some.pixels < phone * 2.25, some.pixels / phone);
  const more = decide(mobile({ base: { cpu: 4, all: 34 }, small: { cpu: 4, all: 18 } })); assert.equal(more.pixels, phone);
  const worst = decide(mobile({ base: { cpu: 5, all: 90 }, small: { cpu: 5, all: 45 } })); assert.equal(worst.pixels, Math.round(phone * .5625));
});
test('CPU で詰まるスマホ・画素で速くならない iPhone：細かさはそのまま', () => {
  assert.equal(decide(mobile({ base: { cpu: 14, all: 20 }, small: { cpu: 14, all: 17 } })).pixels, 0); assert.equal(decide(mobile({ base: { cpu: 6, all: 40 }, small: { cpu: 6, all: 39 } })).pixels, 0);
});
test('測り間違い（小さい方が遅い）では下げない', () => { const r = decide(mobile({ base: { cpu: 6, all: 20 }, small: { cpu: 6, all: 23 } })); assert.deepEqual([r.mode, r.pixels], ['phone', 0]); });
