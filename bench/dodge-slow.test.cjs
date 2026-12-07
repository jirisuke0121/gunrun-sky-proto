// 自動のかわしの「決めの一瞬のスロー」（dodge-show.js の DODGE_SLOW、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 16 章）の形。
//   どの拍も 1 で始まり 1 で終わる・最も遅い所が min・途中で跳ねない・1 つの拍は 0.4 s 以内・
//   1 回のかわしで延びる実時間は、いちばん長い並び（大きいスロー → 決め → 頭 2 つ）でも上限（budget）以内。
//   大きいスロー（12/07 夜、20 章）：実時間で約 1 秒・0.25 倍・噛みつきが届く前に始まり、届いた後も遅い時間が残る。
const assert = require('node:assert/strict');
(async () => {
  globalThis.location = { search: '' };
  const { DODGE_SLOW, slowScale, slowLength, slowCost } = await import('../dodge-show.js');
  const beats = ['whiff', 'solo', 'peak', 'again', 'big'];
  for (const name of beats) {
    const s = DODGE_SLOW[name], len = slowLength(s);
    if (name === 'big') assert.ok(len >= .8 && len <= 1.1, `big: 実時間で約 1 秒（${len}）`);
    else assert.ok(len <= .4 + 1e-9, `${name}: 1 つの拍は 0.4 s 以内（${len}）`);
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
  // 大きいスロー：噛みつきの振りかぶり（エンジンの 0.3 s）の中で始まり、届くのは遅い間、届いた後もゲームの時間で 0.15 s 以上は遅いまま。
  const B = DODGE_SLOW.big;
  assert.ok(B.lead >= .1 && B.lead <= .2, `big: 噛みつきが届く ${B.lead} s 前から`);
  {
    let game = 0, real = 0, bite = null, after = 0; const dt = 1 / 2000;
    for (; real <= slowLength(B); real += dt) { const k = slowScale(B, real); if (bite === null && game >= B.lead) bite = real; game += k * dt; if (bite !== null) after += k * dt; }
    assert.ok(bite !== null && bite >= .3 && bite <= B.in + B.hold, `big: 噛みつきが届くのは始まって ${bite?.toFixed(2)} s（実時間。迫るのが見える・まだ遅い）`);
    assert.ok(after >= .15 && after <= .35, `big: 届いた後、遅いままのゲームの時間 ${after.toFixed(3)} s（空振りと飛びかかりが見える）`);
  }
  assert.ok(B.near >= 2 && B.radius >= 3 && B.radius <= 4.5, 'big: 見せ場＝そばに 2 体以上');
  assert.ok(B.frame >= .2 && B.frame <= B.in + B.hold, 'big: 噛みつきが届く前に、引いた形へ移り終える');
  const O = DODGE_SLOW.orbit;
  assert.ok(O.angle >= .4 && O.angle <= .8, `回り込みは 23〜46°（${O.angle} rad）`);
  assert.ok(O.rise <= slowLength(B) && O.back >= .3 && O.back <= .7, '回り込みは大きいスローの間に回り、技の途中から戻る');
  const longest = slowCost(B) + slowCost(DODGE_SLOW.peak) + 2 * slowCost(DODGE_SLOW.again);
  assert.ok(longest <= DODGE_SLOW.budget, `いちばん長い並びで ${longest.toFixed(3)} s（上限 ${DODGE_SLOW.budget}）`);
  assert.ok(slowCost(DODGE_SLOW.whiff) + slowCost(DODGE_SLOW.peak) + 2 * slowCost(DODGE_SLOW.again) <= .9, '大きいスローの無いかわしは、前と同じ 0.9 s 以内');
  assert.ok(DODGE_SLOW.budget <= 1.5, '1 回のかわしで 1.5 s を超えて延ばさない');
  assert.ok(slowCost(DODGE_SLOW.again) < slowCost(DODGE_SLOW.peak), '2 つめからは短く');
  console.log('dodge slow shape ok', Object.fromEntries(beats.map(n => [n, { len: +slowLength(DODGE_SLOW[n]).toFixed(2), adds: +slowCost(DODGE_SLOW[n]).toFixed(3) }])), 'longest', +longest.toFixed(3));
})().catch(e => { console.error(e); process.exit(1); });
