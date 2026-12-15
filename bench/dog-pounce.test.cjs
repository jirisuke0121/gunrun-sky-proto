// node bench/dog-pounce.test.cjs — 犬の飛びつき（dog-pounce.js）の決まり。docs/DOG_POUNCE_2026-12-15.md 1 章
const assert = require('assert');
const { POUNCE, reachFor, heightAt, pathClear } = require('../dog-pounce.js');

// 1) 構えに入る距離：1.1 m より短くならない・2.2 m を超えない・速いほど長い
assert.strictEqual(reachFor(5), 1.1, '人より遅ければ今までどおり');
assert.strictEqual(reachFor(6), 1.1);
assert.ok(Math.abs(reachFor(8.64) - 1.496) < .01, 'ノーマル序盤（6 × 1.2 × 1.2）');
assert.ok(Math.abs(reachFor(6.8 * 1.2 * 1.2) - 1.669) < .01, 'ノーマル終盤');
assert.ok(Math.abs(reachFor(8 * 1.2 * 1.2) - 1.928) < .01, 'ハード終盤');
assert.strictEqual(reachFor(20), 2.2, '上限');
assert.strictEqual(reachFor(NaN), 1.1);

// 2) まっすぐ逃げる人（6 m/s）に対して、構えの 0.3 s の後の距離はいつも 1.1 m 以下＝今より当たりにくくならない
for (let v = 6; v <= 14; v += .25) {
  const end = reachFor(v) - POUNCE.windup * (v - POUNCE.run);
  assert.ok(end <= 1.1 + 1e-9, `速さ ${v}: 0.3 s 後 ${end.toFixed(3)} m`);
  assert.ok(end < 1.3, '噛みつきの届く 1.3 m の内');
}

// 3) 宙の高さ（12/15 夜 2、設計書 6.8）：踏み切り 0 → apexAt（0.135 s）で頂点 0.62 m → 噛む瞬間 0.35 m（犬の頭が人の胸〜首）。
//    合図が赤に変わる時刻（構えの半分）は頂点のすぐ後で、まだ高い。合わせなければ噛んだ後に床へ落ちる（dog-pounce.js の height）。
const { heightS, visualDist, approach } = require('../dog-pounce.js');
assert.strictEqual(heightAt(.3), 0);
assert.ok(Math.abs(heightS(POUNCE.apexAt) - POUNCE.apex) < 1e-9);
assert.ok(Math.abs(heightS(1) - POUNCE.endH) < 1e-9);
assert.ok(heightAt(.15) > .55, '赤に変わる時刻もほぼ頂点');
assert.strictEqual(heightAt(0), 0);
assert.strictEqual(heightAt(-1), 0);
for (let s = 0; s < POUNCE.apexAt; s += .01) assert.ok(heightS(s + .01) >= heightS(s) - 1e-9 || s + .01 > POUNCE.apexAt, '頂点までは上がるだけ');
for (let s = POUNCE.apexAt; s < 1.3; s += .01) assert.ok(heightS(s + .01) <= heightS(s) + 1e-9, '頂点の後は下がるだけ');
// 見た目の犬は踏み切りの距離から噛む瞬間の reachEnd（0.6 m）へ等速で近づく：赤の瞬間（構えの半分）はまだ約 1 m 手前
assert.ok(Math.abs(visualDist(1.33, 0) - 1.33) < 1e-9 && Math.abs(visualDist(1.33, 1) - POUNCE.reachEnd) < 1e-9);
assert.ok(visualDist(1.33, .5) > .9, '赤の瞬間に約 1 m 手前');
assert.ok(Math.abs(approach(1.33) - (1.33 - .6) / .3) < 1e-9);

// 4) 間の床：続いていれば跳ぶ。切れ目・0.4 m を超える段・壁・高さの差 0.8 m 超では跳ばない
const flat = () => 0, freeAll = () => true;
const from = { x: 0, y: 0, z: 0 }, to = { x: 2, y: 0, z: 0 };
assert.ok(pathClear(from, to, flat, freeAll));
{ const why = {}; assert.ok(!pathClear(from, to, (x) => x > .7 && x < 1.0 ? null : 0, freeAll, POUNCE, why)); assert.strictEqual(why.reason, 'floor'); }
{ // 床の高さの差は floorAt に up/down＝0.4 を渡して見る（0.5 m の段は null が返る作り）
  const step = (x, z, y, up, down) => { const h = x > 1 ? .5 : 0; return Math.abs(h - y) <= up + .05 ? h : null; };
  const why = {}; assert.ok(!pathClear(from, to, step, freeAll, POUNCE, why)); assert.strictEqual(why.reason, 'floor');
  const low = (x, z, y, up) => { const h = x > 1 ? .3 : 0; return Math.abs(h - y) <= up + .05 ? h : null; };
  assert.ok(pathClear(from, to, low, freeAll), '0.3 m の段は跳ぶ');
}
{ const why = {}; assert.ok(!pathClear(from, to, flat, (x) => !(x > .7 && x < 1.0), POUNCE, why)); assert.strictEqual(why.reason, 'wall'); }
{ const why = {}; assert.ok(!pathClear(from, { x: 2, y: .9, z: 0 }, flat, freeAll, POUNCE, why)); assert.strictEqual(why.reason, 'rise'); }


// 12/15 夜 2（設計書 6.8）：オレンジでかわされた犬の宙の弧（miss）。体の中心が人のいた所の上を通るとき missHigh、着地で 0。
{ const { missArc } = require('../dog-pounce.js');
  for (const [cross, dist, h0] of [[1.0, 2.4, .22], [1.3, 2.7, .5], [.9, 1.2, .55], [1.4, 2.8, .3]]) {
    const a = missArc(cross, dist, h0), at = t => h0 + a.v0 * t - .5 * a.g * t * t;
    assert.ok(a.vm >= POUNCE.missSpeed[0] - 1e-9 && a.vm <= POUNCE.missSpeed[1] + 1e-9, '宙の横の速さは上限・下限の内');
    assert.ok(Math.abs(at(a.T)) < 1e-6, '着地の時刻に床（高さ 0）');
    assert.ok(at(a.tc) >= POUNCE.missHigh - .02, `人のいた所の上を通るとき ${POUNCE.missHigh} m（${at(a.tc).toFixed(2)} m）`);
  }
}

console.log('dog-pounce ok', 'D', reachFor(8.64).toFixed(2), reachFor(9.79).toFixed(2), reachFor(11.52).toFixed(2));
