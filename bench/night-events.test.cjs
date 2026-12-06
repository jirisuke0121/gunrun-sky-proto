// The night's script (night-events.js, docs/NIGHT_EVENTS_2026-12-05.md): piled up from tier to tier, bell-aligned,
// warned before it lands, and every line it shows is in the translation tables.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const night = require('../night-events.js');
const root = path.resolve(__dirname, '..');

const warn = { easy: 2.5, normal: 2.5, hard: 2.2, extreme: 2.2 };
const lists = Object.fromEntries(Object.keys(warn).map(id => [id, night.events(id, warn[id])]));

// Every tier has a script; free tuning and unknown ids keep their own (null = use the caller's fallback).
for (const id of Object.keys(warn)) assert.ok(Array.isArray(lists[id]) && lists[id].length, id);
assert.equal(night.events('legacy'), null);

// More happens as the tier rises, never less, and the trial tier keeps Hard's night.
assert.ok(lists.easy.length < lists.normal.length && lists.normal.length <= lists.hard.length);
assert.deepEqual(lists.extreme, lists.hard);

for (const [id, list] of Object.entries(lists)) {
  let last = -1;
  for (const e of list) {
    // Lands inside the run and before the ordinary respawns stop (112 s in index.html).
    assert.ok(e.at > 0 && e.at < 112, `${id} ${e.do}@${e.at}`);
    // In order, and the warning starts the tier's warning time before it lands (squeezes try a little earlier).
    assert.ok(e.at > last, `${id} in order`); last = e.at;
    const early = e.do === 'squeeze' ? night.TRY_EARLY : 0;
    assert.ok(Math.abs(e.at - warn[id] - early - e.t) < 1e-9, `${id} ${e.do}@${e.at} trigger ${e.t}`);
    assert.equal(night.deadline(e), e.at + 3);
    assert.ok(['surge', 'squeeze', 'boss'].includes(e.do));
  }
}
// Easy: no squeeze (being caught between two is the first-timer's complaint), no dogs, no boss.
assert.ok(lists.easy.every(e => e.do === 'surge' && !e.dogs));
// Easy and Normal land on the bells (Normal's last surge follows its squeeze in the same stage).
for (const e of [...lists.easy, ...lists.normal]) assert.ok([30, 60, 90].includes(e.at) || (e.at === 96 && !e.name), `bell ${e.at}`);
// 2026-12-06: dogs are mixed into the ordinary respawns (challenge-difficulty.js `dogs`), not a stage of the script.
for (const list of Object.values(lists)) assert.ok(list.every(e => !e.dogs));
// Hard has two boss events (two bodies at 75 s, one more at 100 s; boss-zombie.js), the second before the push before dawn.
assert.equal(lists.hard.filter(e => e.do === 'boss').length, 2);
// The boss lands later than before (50 s), so Hard's hardest stretch moves toward the end.
assert.ok(lists.hard.find(e => e.do === 'boss').at > 60);
// The last stage of every tier is the push before dawn.
for (const id of Object.keys(warn)) assert.equal(lists[id].filter(e => e.name).at(-1).name, '夜明け前の総攻め');

// Ordinary respawns hold only while the next event is due within HOLD seconds.
const script = lists.hard;
assert.equal(night.holding(script[0].t - night.HOLD - .1, script, 0), false);
assert.equal(night.holding(script[0].t - night.HOLD + .1, script, 0), true);
assert.equal(night.holding(119, script, script.length), false);

// Every banner and arrival line is in the translation tables (keys.tsv holds the Japanese of every translated line).
const keys = new Set(fs.readFileSync(path.join(root, 'tools/i18n/keys.tsv'), 'utf8').split('\n').map(l => l.split('\t')[1]).filter(Boolean));
const lines = new Set([night.banner(undefined), night.banner({ do: 'surge' })]);
for (const list of Object.values(lists)) for (const e of list) { lines.add(night.banner(e)); lines.add(night.arrival(e)); }
for (const line of lines) assert.ok(keys.has(line), `not translated: ${line}`);

console.log('PASS night events', JSON.stringify(Object.fromEntries(Object.entries(lists).map(([id, l]) => [id, l.map(e => `${e.do}${e.dogs ? '+dog' + e.dogs : ''}@${e.at}`)]))));
