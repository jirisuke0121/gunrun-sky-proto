// 覚えた技の所で 1 回だけゆっくり（first-ease.js）の選び方と、イージーの段階の目標（night-steps.js）
const assert = require('node:assert/strict'), { choose, WORDS, ORDER, kindOf, RULE } = require('../first-ease.js'), { outcome, goalFor, LEVELS } = require('../night-steps.js');
assert.equal(choose(['gap', 'dodge'], {}, new Set()), 'dodge', '噛まれる方が先');
assert.equal(choose(['gap'], { gap: 1 }, new Set()), null, 'できた技は、もうゆっくりにしない');
assert.equal(choose(['gap'], {}, new Set(['gap'])), null, '1 ランに 1 回');
assert.equal(choose(['line:whirl'], { 'line:aerial': 1 }, new Set(['line:aerial'])), 'line:whirl', '道の技は 1 つずつ');
assert.equal(choose([], {}, new Set()), null);
for (const k of ORDER) assert.ok(WORDS[k]); assert.equal(kindOf('line:dive'), 'line');
assert.ok(RULE.slow > .2 && RULE.last <= 1.5, '止めない・長くしない');
assert.deepEqual(LEVELS, { easy: [30, 60], normal: [60, 90] });
assert.deepEqual([goalFor(0, 'easy'), goalFor(30, 'easy'), goalFor(60, 'easy'), goalFor(0), goalFor(95)], [30, 60, null, 60, null]);
assert.deepEqual(outcome(0, 37, 'easy'), { goal: 30, reached: 30, next: 60, left: 0 });
assert.deepEqual(outcome(37, 71, 'easy'), { goal: 60, reached: 60, next: null, left: 0 });
assert.equal(outcome(37, 50, 'easy').left, 10);
console.log('first-ease ok');
