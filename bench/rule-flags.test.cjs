// node bench/rule-flags.test.cjs — 決まりを変える URL の切り替え（rule-flags.js）・点の上限（survival-score.js の plausible）
const assert = require('assert');
const flags = require('../rule-flags.js');
const { scan } = require('../tools/rule-flags-scan.cjs');
const score = require('../survival-score.js');

// 1) 公開ページのコードが読む切り替えは、どれも LOOK か RULE に分けてある（足したら分ける）
const names = scan();
const missing = [...names.keys()].filter(n => !flags.RULE.includes(n) && !flags.LOOK.includes(n));
assert.deepStrictEqual(missing, [], '分けていない切り替え（node tools/rule-flags-scan.cjs --new）: ' + missing.join(' '));
assert.deepStrictEqual(flags.LOOK.filter(n => flags.RULE.includes(n)), [], 'LOOK と RULE の両方にある');

// 2) 洗い出しで見つけた抜け道は RULE（ランキング対象外）
for (const k of ['hangChase', 'campRush', 'spawnValve', 'ladderCut', 'boxCut', 'deadEnds', 'kickCap', 'gantryBase', 'ropes', 'street',
  'edgeHold', 'doorEarly', 'ladderPress', 'zipAway', 'valleyBack', 'stairFoot', 'wallCatch', 'wallLeave', 'wallBrink', 'windowAim', 'windowTrick', 'rescueTrap', 'trap', 'cornerSlip', 'stairHop', 'slipThrough', 'snagMap'])   // 12/29 詰みやすい所の直し（docs/TRAP_SPOTS_2026-12-29.md）
  assert.ok(flags.RULE.includes(k), k + ' は RULE');
assert.deepStrictEqual(flags.inSearch('?hangChase=0'), ['hangChase']);
assert.deepStrictEqual(flags.inSearch('?campRush=0&lang=en&spawnValve=0'), ['campRush', 'spawnValve']);
// 見た目・言語・行き先・公開先が足す知らない名前は数えない
assert.deepStrictEqual(flags.inSearch('?lang=en&go=1&mapGo=1&mood=dusk&cameraTrial=fixed&tag=poki&utm_source=x'), []);
assert.deepStrictEqual(flags.inSearch(''), []);
assert.deepStrictEqual(flags.inSearch(undefined), []);

// 3) 記録の送信：決まりを変えたページの記録は channel:dev と ruleFlags が付く（run-records.js の submit）
const src = require('fs').readFileSync(require('path').join(__dirname, '../run-records.js'), 'utf8');
assert.ok(/import '\.\/rule-flags\.js/.test(src) && /a\.channel = 'dev'; a\.ruleFlags = ruleFlags/.test(src), 'run-records.js が rule-flags.js を使う');
const worker = require('fs').readFileSync(require('path').join(__dirname, '../server/worker.js'), 'utf8');
assert.ok(/a\.rankingEligible = a\.channel !== 'dev'/.test(worker), 'Worker は channel:dev を対象外と返す');
assert.ok(/survivalScore\.plausible\(record\.challenge\.id/.test(worker), 'Worker は起こり得ない数を対象外にする');

// 4) 点の上限：ふつうのランは通り、桁違いは落ちる
assert.ok(score.plausible('hard', 120, 1, 64.1), '報告例（ハード 120 秒・1 撃破・64.1）');
assert.ok(score.plausible('normal', 120, 0, 0));
assert.ok(score.plausible('normal', 120, 20, 20 * 8 + 6 * 8), 'ノーマル 20 体倒して、居る 6 体も削った');
assert.ok(score.plausible('extreme', 120, 30, 30 * 24), '超ベリーハードの重装（体力 2 倍）');
assert.ok(!score.plausible('normal', 120, 0, 1e9), 'ダメージ 10 億');
assert.ok(!score.plausible('normal', 120, 5000, 5000 * 8), '倒した数 5000');
assert.ok(!score.plausible('normal', 120, 10, 10 * 8 + 2000), '倒した数に見合わないダメージ');
assert.ok(!score.plausible('normal', 120, 1.5, 0) && !score.plausible('normal', 120, -1, 0) && !score.plausible('normal', 120, 0, NaN));
assert.ok(!score.plausible('legacy', 120, 0, 0), '難易度表に無いもの');
console.log('rule-flags ok', { flags: names.size, rule: flags.RULE.length, look: flags.LOOK.length,
  limits: Object.fromEntries(['easy', 'normal', 'hard', 'extreme'].map(d => { const l = score.limits(d, 120); return [d, { kills: l.kills, damageAt20: l.damage(20) }]; })) });
