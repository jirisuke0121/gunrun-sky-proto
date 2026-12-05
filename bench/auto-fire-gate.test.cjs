// 自動射撃の撃つ・撃たないの判断（auto-fire-gate.js の decide）。node bench/auto-fire-gate.test.cjs
const assert = require('node:assert/strict');
(async () => {
  const { decide, bucketOf, GATE } = await import('../auto-fire-gate.js');
  const P = (x, y, z) => ({ pos: { x, y, z } });
  const me = P(0, 0, 0), noLip = () => null, lip = () => 1.2;
  // 近い・同じ高さ → 撃つ（足止め）
  assert.deepEqual(decide(me, P(0, 0, -5), noLip), { fire: true, why: 'near' });
  assert.equal(decide(me, P(0, 0, -GATE.near), noLip).fire, true);
  // 遠くの平地 → 撃たない
  assert.deepEqual(decide(me, P(0, 0, -12), noLip), { fire: false, why: 'far' });
  // 近くても、ずっと下にいて登っていない → 撃たない（高台の上は安全）
  assert.deepEqual(decide(P(0, 5, 0), P(3, 0, 0), noLip), { fire: false, why: 'below' });
  // 少しだけ下（段差 2 m 以内）は近接として撃つ
  assert.equal(decide(P(0, 1.5, 0), P(3, 0, 0), noLip).fire, true);
  // 上にいる追手（飛び降りてくる）も近接なら撃つ
  assert.equal(decide(me, P(3, 4, 0), noLip).why, 'near');
  // 登っている・跳び移っている最中は距離・高さに関係なく撃つ（当たると落ちる）
  for (const kind of ['pillar', 'ladder', 'leap']) {
    const t = P(0, 0, -14); t.act = { kind };
    assert.deepEqual(decide(P(0, 6, 0), t, noLip), { fire: true, why: 'climb' });
  }
  // 自分で飛び降りている最中は対象外
  { const t = P(0, 0, -12); t.act = { kind: 'descent' }; assert.equal(decide(me, t, noLip).fire, false); }
  // 遠くても、押せば縁から落ちる位置なら撃つ（撃ち落とし）。縁は撃つ向き（自分→相手）で調べる
  {
    let asked = null;
    const r = decide(me, P(6, 0, -12), (dx, dz) => { asked = [dx, dz]; return 1.2; });
    assert.deepEqual(r, { fire: true, why: 'ledge' });
    assert.ok(Math.abs(Math.hypot(...asked) - 1) < 1e-9 && asked[0] > 0 && asked[1] < 0);
  }
  // 下にいても縁にいれば撃ち落としとして撃つ
  assert.equal(decide(P(0, 8, 0), P(10, 0, 0), lip).why, 'ledge');
  // 近接で撃つと決まったら縁は調べない（レイの節約）
  { let n = 0; decide(me, P(1, 0, 1), () => { n++; return null; }); assert.equal(n, 0); }
  // 15 m より遠くは、登っていても縁にいても撃たない（遠くの縁で弾を使い切らない）
  { const t = P(0, 0, -16); t.act = { kind: 'pillar' }; assert.deepEqual(decide(me, t, lip), { fire: false, why: 'far' }); }
  assert.equal(decide(me, P(12, 0, -12), lip).fire, false);
  // 縁の判定がない（raycast が無い）ときは遠くは撃たない
  assert.equal(decide(me, P(0, 0, -12), null).fire, false);
  // 距離の区切り
  assert.deepEqual([0, 3.9, 4, 6.9, 7, 10.9, 11, 14.9, 15, 30].map(d => bucketOf(d)), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  console.log('auto-fire-gate: ok');
})().catch(e => { console.error(e); process.exit(1); });
