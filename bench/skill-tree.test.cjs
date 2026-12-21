// node bench/skill-tree.test.cjs — スキルポイント・課題・スキルツリーの決まり（skill-tree-core.js、docs/SKILL_TREE_2026-12-20.md）
const assert = require('node:assert/strict');
const core = require('../skill-tree-core.js');
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; };
const ctx = (over = {}) => ({ map: 'old-town', difficulty: 'normal', has: () => true, ...over });

// ツリー：3 系統 × 3 段、10・20・30 SP、合計 180
assert.equal(core.NODES.length, 9); assert.equal(core.total, 180);
for (const line of core.LINES) assert.deepEqual(core.NODES.filter(n => n.line === line.id).map(n => [n.tier, n.cost]), [[1, 10], [2, 20], [3, 30]], line.id);
assert.equal(new Set(core.NODES.map(n => n.id)).size, 9); assert.equal(new Set(core.TASKS.map(t => t.id)).size, core.TASKS.length);

// 日付（検査では決め打ち。端末の時計の 0 時で入れ替わる）
const clock = (d = '2026-12-21T09:00:00') => { const c = { at: new Date(d) }; c.now = () => c.at; c.set = v => { c.at = new Date(v); }; return c; };

// SP：生き延びた 10 秒ごとに 1、今日の課題 1 つで 3、3 つ埋めたら +6。やられても入る
{
  const s = store(), day = clock(), tree = core.createSkillTree(s, () => 0, day.now);
  assert.equal(tree.ensure(ctx()), true); assert.equal(tree.day, '2026-12-21');
  assert.deepEqual(tree.tasks().map(t => t.id), ['s30', 'slide3', 'parry1'], '最初の課題：生き延びる・移動の技・追手');
  assert.equal(tree.left(), 3);
  let out = tree.finish({ seconds: 42.9, cleared: false, c: { slides: 3 } });
  assert.deepEqual(out.gain, { survival: 4, tasks: 6, bonus: 0, total: 10 }, '42.9 秒＋課題 2 つ（30 秒・スライディング）');
  assert.equal(tree.sp, 10); assert.equal(tree.runs, 1); assert.equal(tree.left(), 1);
  assert.deepEqual(out.results.map(r => r.done), [true, true, false]);
  // 同じ日のうちは入れ替わらない。済んだ物は ✓ のまま
  assert.deepEqual(out.next.map(t => [t.id, t.done]), [['s30', true], ['slide3', true], ['parry1', false]]);
  assert.equal(tree.ensure(ctx({ map: 'temple', difficulty: 'easy' })), false, 'マップ・難易度を変えても入れ替わらない');
  assert.deepEqual(out.newlyAffordable.sort(), ['rescue', 'shock2', 'startGun'], '10 SP で 1 段めが 3 つ解放できる');
  // 済んだ課題は 2 回払わない。残りの 1 つで全部達成 → +3 と +6
  out = tree.finish({ seconds: 35, c: { slides: 9, parries: 1 } });
  assert.deepEqual(out.gain, { survival: 3, tasks: 9, bonus: 6, total: 12 }, 'かわし 1 回＋全部達成ボーナス');
  assert.deepEqual(out.results.map(r => [r.earlier, r.done]), [[true, true], [true, true], [false, true]]);
  assert.equal(out.allDone, true); assert.equal(tree.left(), 0); assert.equal(tree.bonusDone, true);
  out = tree.finish({ seconds: 50, c: { slides: 9, parries: 9 } });
  assert.deepEqual(out.gain, { survival: 5, tasks: 0, bonus: 0, total: 5 }, '全部済んだ日は生存の分だけ（ボーナスは 1 日 1 回）');
  // 解放：段は上から順に・SP が要る
  assert.equal(tree.why('parry'), 'order'); assert.equal(tree.why('rescue'), '');
  assert.deepEqual(tree.buy('rescue'), { ok: true, sp: 17 });
  assert.equal(tree.owned('rescue'), true); assert.equal(tree.why('rescue'), 'owned'); assert.equal(tree.why('parry'), 'cost');
  assert.deepEqual(tree.buy('life'), { ok: false, why: 'order' });
  // 保存した物を読み直しても同じ（✓ も残る）
  const again = core.createSkillTree(s, () => 0, day.now);
  assert.equal(again.sp, 17); assert.equal(again.owned('rescue'), true); assert.equal(again.ensure(ctx()), false); assert.equal(again.left(), 0);
  // 0 時を越えたら入れ替わる：生き延びる課題は自己ベストの上、ほかは昨日と別の物。✓ とボーナスは消える
  day.set('2026-12-22T00:00:01');
  assert.equal(again.ensure(ctx()), true); assert.equal(again.day, '2026-12-22');
  assert.deepEqual(again.tasks().map(t => [t.id, t.done]), [['s60', false], ['zip2', false], ['shock1', false]]);
  assert.equal(again.bonusDone, false);
  // 日付をまたいだランは、始めた日の課題で数える（入れ替えはホームに戻ってから）
  day.set('2026-12-22T23:59:00'); again.ensure(ctx()); day.set('2026-12-23T00:01:00');
  assert.deepEqual(again.finish({ seconds: 61, c: {} }).gain, { survival: 6, tasks: 3, bonus: 0, total: 9 });
  assert.equal(again.ensure(ctx()), true); assert.equal(again.tasks()[0].id, 's90');
}
// 逃げ切り：12 SP。90 秒を越えた人の生き延びる課題は「逃げ切る」
{
  const tree = core.createSkillTree(store(), () => 0, clock().now);
  tree.set({ best: 95 }); tree.ensure(ctx());
  assert.equal(tree.tasks()[0].id, 'clear');
  const out = tree.finish({ seconds: 120, cleared: true, c: {} });
  assert.deepEqual(out.gain, { survival: 12, tasks: 3, bonus: 0, total: 15 });
}
// 12/21：もう逃げ切った難易度（paid: false）は生存の SP が 0。課題の SP は入る
{
  const tree = core.createSkillTree(store(), () => 0, clock().now); tree.set({ best: 120 }); tree.ensure(ctx());
  let out = tree.finish({ seconds: 120, cleared: true, paid: false, c: {} });
  assert.deepEqual([out.gain, out.paid], [{ survival: 0, tasks: 3, bonus: 0, total: 3 }, false], '逃げ切る課題の 3 SP だけ');
  for (let i = 0; i < 15; i++) out = tree.finish({ seconds: 120, cleared: true, paid: false, c: {} });
  assert.equal(tree.sp, 3, '同じ難易度を何度逃げ切っても増えない'); assert.equal(tree.runs, 16);
  assert.equal(tree.finish({ seconds: 47, paid: true, c: {} }).gain.total, 4, 'まだの難易度なら、やられても入る');
}
// 12/21：途中でやめたラン（bank）は、達成した課題の分だけ・1 回だけ。生存の SP・ランの数・自己ベストは変えない
{
  const s = store(), tree = core.createSkillTree(s, () => 0, clock().now); tree.ensure(ctx());
  const run = { seconds: 45, c: { slides: 3 } };
  assert.equal(tree.bank(run), 6); assert.equal(tree.bank(run), 0, '2 回は払わない');
  assert.deepEqual([tree.sp, tree.runs, tree.best, tree.left()], [6, 0, 0, 1]);
  assert.equal(core.createSkillTree(s).sp, 6, '端末に残る');
  assert.equal(tree.bank({ seconds: 5, c: { parries: 1 } }), 9, '3 つめは +3 と全部達成 +6');
  assert.equal(tree.finish({ seconds: 45, c: { slides: 3, parries: 1 } }).gain.total, 4, 'やめた分は次のランで払い直さない');
}
// 0 秒でやられても壊れない
{ const tree = core.createSkillTree(store(), () => 0, clock().now); tree.ensure(ctx()); assert.equal(tree.finish({ seconds: 0, c: {} }).gain.total, 0); assert.equal(tree.tasks().length, 3); }
// 日替わりには、どのマップ・難易度でもできる物だけ（旧市街だけの壁走り・窓・ロープ、ノーマルからの分身は出さない）
{
  const day = clock(), tree = core.createSkillTree(store(), Math.random, day.now);
  tree.set({ done: Object.fromEntries(core.TASKS.map(t => [t.id, 1])) });   // 全部いちど達成済み＝どれでも出る
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    day.set(new Date(Date.UTC(2027, 0, 1 + i, 3)).toISOString()); tree.ensure(ctx());
    const ids = tree.tasks().map(t => t.id); ids.forEach(id => seen.add(id));
    for (const bad of ['wall1', 'window1', 'rope1', 'decoy1']) assert.ok(!ids.includes(bad), `${bad} は日替わりに出ない（${ids}）`);
    assert.deepEqual(tree.tasks().map(t => core.task(t.id).slot), [0, 1, 2]);
  }
  for (const id of ['zip2', 'hook2', 'blast1', 'parry3', 'red1', 'kill3']) assert.ok(seen.has(id), id + ' は日替わりに出る');
}
// 前の日と同じ技・道具の課題は続けて出さない（候補が 1 つしか無いときを除く）
{
  const day = clock(), tree = core.createSkillTree(store(), Math.random, day.now);
  tree.set({ done: Object.fromEntries(core.TASKS.map(t => [t.id, 1])) });
  let prev = null;
  for (let i = 0; i < 40; i++) {
    day.set(new Date(Date.UTC(2027, 1, 1 + i, 3)).toISOString()); tree.ensure(ctx());
    const ids = tree.tasks().map(t => t.id);
    if (prev) { assert.notEqual(ids[1], prev[1]); assert.notEqual(ids[2], prev[2]); }
    prev = ids;
  }
}
// 先の課題（かわし 3 回・赤）は、かわし 1 回を達成してから
{
  const day = clock(), tree = core.createSkillTree(store(), () => .99, day.now);
  for (let i = 0; i < 20; i++) { day.set(new Date(Date.UTC(2027, 2, 1 + i, 3)).toISOString()); tree.ensure(ctx()); const id = tree.tasks()[2].id; assert.ok(!['parry3', 'red1'].includes(id), id); }
}
// 12/20 の毎ランの保存（day が無い・miss 付き）は、開いたら今日の課題に入れ替わる。SP・解放は残る
{
  const s = store(); s.setItem(core.SAVE, JSON.stringify({ sp: 24, earned: 40, runs: 5, best: 42, owned: { rescue: 1 }, tasks: [{ id: 's60', miss: 2 }, { id: 'window1', miss: 0 }, { id: 'parry1', miss: 3 }], done: { s30: 1 }, seeded: true, told: { firstBuy: 1 } }));
  const tree = core.createSkillTree(s, () => 0, clock().now);
  assert.equal(tree.ensure(ctx()), true);
  assert.deepEqual([tree.sp, tree.ownedIds(), tree.tasks().map(t => [t.id, t.done])], [24, ['rescue'], [['s60', false], ['slide3', false], ['shock1', false]]], '前の課題（かわし）は続けて出さない');
}
// 前から遊んでいる端末：履歴から 1 回だけ、上限 30 SP
{
  const tree = core.createSkillTree(store());
  assert.equal(tree.seed([{ t: 45 }, { t: 119.9 }, { t: 120 }, { t: 120 }, { t: 0 }, {}]), 30);
  assert.equal(tree.sp, 30); assert.equal(tree.runs, 4); assert.equal(tree.best, 120); assert.equal(tree.seed([{ t: 120 }]), 0, '2 回めは入れない');
  const fresh = core.createSkillTree(store()); assert.equal(fresh.seed([]), 0); assert.equal(fresh.runs, 0);
}
// 壊れた保存は初めからに戻す
{ const s = store(); s.setItem(core.SAVE, '{"sp":"x","day":"2026-12-21","owned":{"nope":1,"life":1},"tasks":[{"id":"nope"},{"id":"s30"},{"id":"s30"}]}'); const tree = core.createSkillTree(s, () => 0, clock().now); assert.equal(tree.sp, 0); assert.deepEqual(tree.ownedIds(), ['life']); assert.deepEqual(tree.tasks().map(t => t.id), ['s30']); assert.equal(tree.ensure(ctx()), true, '同じ日でも 3 つ揃っていなければ選び直す'); assert.equal(tree.tasks().length, 3); }
// 全部を解放するまで：まだ逃げ切れない人は 1 日 5 ラン・40 秒・課題 2 つ（20 + 6 = 26 SP／日）で 7 日。
// 全部の難易度を逃げ切った人は課題だけ（9 + 6 = 15 SP／日）で 12 日
assert.equal(Math.ceil(core.total / (5 * 4 + 2 * core.EARN.task)), 7); assert.equal(Math.ceil(core.total / (3 * core.EARN.task + core.EARN.bonus)), 12);
console.log('skill-tree ok', { nodes: core.NODES.length, tasks: core.TASKS.length, total: core.total });
