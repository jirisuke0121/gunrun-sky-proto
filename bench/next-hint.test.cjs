const assert = require('node:assert/strict'), { choose, TEXT } = require('../next-hint.js');
const run = o => ({ level: 'normal', elapsed: 60, easyCleared: true, downShown: 0, still: 0, bites: [10, 30, 50], falls: 0, parries: 1, ...o });
assert.equal(choose(run({ elapsed: 20, easyCleared: false })), 'down');
assert.equal(choose(run({ elapsed: 20, easyCleared: false, downShown: 2, still: .6 })), 'still');   // 2 回出したら、もう言わない
assert.equal(choose(run({ elapsed: 80, easyCleared: false })), null);
for (const level of ['easy', 'hard', 'extreme']) assert.notEqual(choose(run({ level, elapsed: 10, easyCleared: false })), 'down');
assert.equal(choose(run({ falls: 4 })), 'fell');
assert.equal(choose(run({ bites: [10, 13, 16, 19] })), 'chain');
assert.equal(choose(run({ parries: 0 })), 'dodge');
assert.equal(choose(run({})), null);
for (const text of Object.values(TEXT)) assert.ok(text.length <= 45, text);
console.log('next-hint: ok');
