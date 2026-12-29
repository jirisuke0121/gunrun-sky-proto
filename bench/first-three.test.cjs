// 最初の 3 回まで続けてもらうための 2 つ（docs/FIRST_THREE_2026-12-23.md）：段階の目標と、最初の 1 回のスキル。決まりだけ。
const assert = require('node:assert/strict');
const { goalFor, outcome } = require('../night-steps.js'), core = require('../skill-tree-core.js');
assert.deepEqual([0, 59.9, 60, 89.9, 90, 119].map(x => goalFor(x)), [60, 60, 90, 90, null, null]);
assert.deepEqual(outcome(0, 41.2), { goal: 60, reached: null, next: 60, left: 60 - 41.2 });
assert.deepEqual(outcome(0, 60), { goal: 60, reached: 60, next: 90, left: 0 });
assert.deepEqual(outcome(0, 95), { goal: 60, reached: 90, next: null, left: 0 }, '一度に 2 つ越えたら上の方だけ');
assert.equal(outcome(75, 70).reached, null, '前に越えた目標は祝わない'); assert.equal(outcome(75, 70).goal, 90);
assert.deepEqual(outcome(95, 100), { goal: null, reached: null, next: null, left: 0 });

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const box = mem(), tree = core.createSkillTree(box);
assert.equal(tree.giftDue(), true); assert.equal(tree.giveGift('parry'), false, '2 段めは渡さない'); assert.equal(tree.giveGift('none'), false);
assert.equal(tree.giveGift('rescue'), true); assert.deepEqual(tree.ownedIds(), ['rescue']); assert.equal(tree.sp, 0, 'SP は使わない');
assert.equal(tree.giveGift('startGun'), true); assert.deepEqual(tree.ownedIds(), ['startGun'], '選び直すと前の物を返す');
assert.equal(tree.giftDue(), false, '1 回だけ');
const again = core.createSkillTree(box); assert.equal(again.gift, 'startGun', '開き直しても残る'); assert.deepEqual(again.ownedIds(), ['startGun']); assert.equal(again.giftDue(), false);
again.set({ sp: 20 }); assert.equal(again.buy('ammo').ok, true, 'もらった段の次は、今までどおり解放できる');
assert.equal(again.giveGift('rescue'), false, '次の段を解放した後は選び直せない'); assert.deepEqual(again.ownedIds(), ['startGun', 'ammo']);
const old = core.createSkillTree(mem()); old.set({ sp: 10 }); old.buy('shock2'); assert.equal(old.giftDue(), false, 'もう持っている人には出さない'); assert.equal(old.giveGift('rescue'), false);
console.log('first three ok');
