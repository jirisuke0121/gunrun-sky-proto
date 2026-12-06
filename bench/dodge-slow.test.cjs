// 自動のかわしの「決めの一瞬のスロー」（dodge-show.js の DODGE_SLOW、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 16 章）の形。
//   どの拍も 1 で始まり 1 で終わる・最も遅い所が min・途中で跳ねない・1 つの拍は 0.4 s 以内・
//   1 回のかわしで延びる実時間は、いちばん長い並び（空振り → 決め → 頭 2 つ）でも上限（budget）以内。
const assert = require('node:assert/strict');
(async () => {
  globalThis.location = { search: '' };
  const { DODGE_SLOW, slowScale, slowLength, slowCost } = await import('../dodge-show.js');
  const beats = ['whiff', 'solo', 'peak', 'again'];
  for (const name of beats) {
    const s = DODGE_SLOW[name], len = slowLength(s);
    assert.ok(len <= .4 + 1e-9, `${name}: 1 つの拍は 0.4 s 以内（${len}）`);
    assert.ok(s.min >= .1 && s.min <= .3, `${name}: 止めない（0.1 以上）・遅さが見える（0.3 以下）`);
    assert.equal(slowScale(s, 0), 1); assert.equal(slowScale(s, len), 1); assert.equal(slowScale(s, len + 1), 1);
    assert.equal(slowScale(s, s.in + s.hold / 2), s.min);
    let prev = 1, low = 1, area = 0; const dt = 1 / 2000;
    for (let t = 0; t <= len; t += dt) {
      const k = slowScale(s, t);
      assert.ok(k >= s.min - 1e-9 && k <= 1 + 1e-9, `${name}: ${t} で範囲の外（${k}）`);
      if (t < s.in) assert.ok(k <= prev + 1e-9, `${name}: 入りは下がるだけ`);
      if (t > s.in + s.hold) assert.ok(k >= prev - 1e-9, `${name}: 戻りは上がるだけ`);
      prev = k; low = Math.min(low, k); area += (1 - k) * dt;
    }
    assert.ok(Math.abs(low - s.min) < 1e-6);
    assert.ok(Math.abs(area - slowCost(s)) < .003, `${name}: 延びる実時間 ${area.toFixed(3)} と slowCost ${slowCost(s).toFixed(3)}`);
  }
  // 前の拍の途中（from）から続いても、上へ跳ねない。
  assert.ok(slowScale(DODGE_SLOW.peak, 0, .5) === .5 && slowScale(DODGE_SLOW.peak, DODGE_SLOW.peak.in / 2, .5) < .5);
  // 空振りと solo は、技の始まり（ゲームの時間）から 0.15 s 以内に来る。
  assert.ok(DODGE_SLOW.whiff.at <= .15 && DODGE_SLOW.solo.at <= .15);
  const longest = slowCost(DODGE_SLOW.whiff) + slowCost(DODGE_SLOW.peak) + 2 * slowCost(DODGE_SLOW.again);
  assert.ok(longest <= DODGE_SLOW.budget, `いちばん長い並びで ${longest.toFixed(3)} s（上限 ${DODGE_SLOW.budget}）`);
  assert.ok(DODGE_SLOW.budget <= 1, '1 回のかわしで 1 s を超えて延ばさない');
  assert.ok(slowCost(DODGE_SLOW.again) < slowCost(DODGE_SLOW.peak), '2 つめからは短く');
  console.log('dodge slow shape ok', Object.fromEntries(beats.map(n => [n, { len: +slowLength(DODGE_SLOW[n]).toFixed(2), adds: +slowCost(DODGE_SLOW[n]).toFixed(3) }])), 'longest', +longest.toFixed(3));
})().catch(e => { console.error(e); process.exit(1); });
