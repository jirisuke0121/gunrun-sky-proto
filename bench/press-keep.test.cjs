// 押しを覚える（press-keep.js、docs/PRESS_KEEP_2026-12-29.md）：決まりの数字と連打の見分け
const assert = require('node:assert/strict'), fs = require('node:fs'), { KEEP, single } = require('../press-keep.js');
assert.ok(single(10, -9)); assert.ok(!single(10, 9.8), '0.2 秒おきの連打は覚えない'); assert.ok(single(10, 9.6));
assert.ok(KEEP.BITE < .9, '噛まれている間の押しを全部は覚えない'); assert.ok(KEEP.HOOK <= .5);
for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = fs.readFileSync(__dirname + '/../' + f, 'utf8');
  for (const k of ['skyPressKeep?.read(n);window.skyBite?.lockInput(controls)', 'skyPressKeep?.climbed()}}', 'skyPressKeep?.hookTap(kept)', 'skyPressKeep?.hookWait(t)', '<script src="./press-keep.js']) assert.equal(s.split(k).length, 2, f + ': ' + k); }
assert.ok(require('../rule-flags.js').RULE.includes('keepPress'));
console.log('press-keep.test: ok');
