// node bench/skill-tree.test.cjs — スキルポイント・課題・スキルツリーの決まり（skill-tree-core.js、docs/SKILL_TREE_2026-12-20.md）
const assert = require('node:assert/strict');
const core = require('../skill-tree-core.js');
const store = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; };
const ctx = (over = {}) => ({ map: 'old-town', difficulty: 'normal', has: () => true, ...over });

// ツリー：3 系統 × 3 段、10・20・30 SP、合計 180
assert.equal(core.NODES.length, 9); assert.equal(core.total, 180);
for (const line of core.LINES) assert.deepEqual(core.NODES.filter(n => n.line === line.id).map(n => [n.tier, n.cost]), [[1, 10], [2, 20], [3, 30]], line.id);
assert.equal(new Set(core.NODES.map(n => n.id)).size, 9); assert.equal(new Set(core.TASKS.map(t => t.id)).size, core.TASKS.length);

// SP：生き延びた 10 秒ごとに 1、課題 1 つで 3。やられても入る
{
  const s = store(), tree = core.createSkillTree(s, () => 0);
  tree.ensure(ctx());
  assert.deepEqual(tree.tasks().map(t => t.id), ['s30', 'slide3', 'parry1'], '最初の課題：生き延びる・移動の技・追手');
  const out = tree.finish({ seconds: 42.9, cleared: false, c: { slides: 3 } }, ctx());
  assert.deepEqual(out.gain, { survival: 4, tasks: 6, total: 10 }, '42.9 秒＋課題 2 つ（30 秒・スライディング）');
  assert.equal(tree.sp, 10); assert.equal(tree.runs, 1);
  assert.deepEqual(out.results.map(r => r.done), [true, true, false]);
  // 達成した物だけ入れ替わる（生き延びる課題は自己ベストの上の秒数へ）。逃した物は残る
  assert.deepEqual(out.next.map(t => t.id), ['s60', 'zip2', 'parry1']);
  assert.deepEqual(out.newlyAffordable.sort(), ['rescue', 'shock2', 'startGun'], '10 SP で 1 段めが 3 つ解放できる');
  // 解放：段は上から順に・SP が要る
  assert.equal(tree.why('parry'), 'order'); assert.equal(tree.why('rescue'), '');
  assert.deepEqual(tree.buy('rescue'), { ok: true, sp: 0 });
  assert.equal(tree.owned('rescue'), true); assert.equal(tree.why('rescue'), 'owned'); assert.equal(tree.why('parry'), 'cost'); assert.equal(tree.why('shock2'), 'cost');
  assert.deepEqual(tree.buy('parry'), { ok: false, why: 'cost' }); assert.equal(tree.sp, 0);
  // 保存した物を読み直しても同じ
  const again = core.createSkillTree(s);
  assert.equal(again.sp, 0); assert.equal(again.owned('rescue'), true); assert.deepEqual(again.tasks().map(t => t.id), ['s60', 'zip2', 'parry1']);
}
// 逃げ切り：12 SP。90 秒を越えた人の生き延びる課題は「逃げ切る」
{
  const tree = core.createSkillTree(store(), () => 0);
  tree.set({ best: 95 }); tree.ensure(ctx());
  assert.equal(tree.tasks()[0].id, 'clear');
  const out = tree.finish({ seconds: 120, cleared: true, c: {} }, ctx());
  assert.deepEqual(out.gain, { survival: 12, tasks: 3, total: 15 });
  assert.equal(out.next[0].id, 'clear', '逃げ切った後も、生き延びる課題は「逃げ切る」');
}
// 0 秒でやられても壊れない
{ const tree = core.createSkillTree(store(), () => 0); tree.ensure(ctx()); assert.equal(tree.finish({ seconds: 0, c: {} }, ctx()).gain.total, 0); assert.equal(tree.tasks().length, 3); }
// 出せない課題は選ばない・入れ替える：寺では壁走り・窓、イージーでは分身、物が無ければジップ
{
  const tree = core.createSkillTree(store(), () => .99);
  tree.set({ done: Object.fromEntries(core.TASKS.map(t => [t.id, 1])) });   // 全部いちど達成済み＝どれでも出る
  for (let i = 0; i < 40; i++) {
    tree.set({ tasks: [] }); tree.ensure(ctx({ map: 'temple', difficulty: 'easy', has: need => need !== 'zips' }));
    const ids = tree.tasks().map(t => t.id);
    for (const bad of ['wall1', 'window1', 'rope1', 'decoy1', 'zip2']) assert.ok(!ids.includes(bad), `寺・イージー・ジップ無しで ${bad} は出ない（${ids}）`);
  }
  tree.set({ tasks: [{ id: 's30', miss: 0 }, { id: 'window1', miss: 0 }, { id: 'decoy1', miss: 0 }], best: 0 });
  assert.equal(tree.ensure(ctx({ map: 'temple', difficulty: 'easy' })), true);
  const ids = tree.tasks().map(t => t.id);
  assert.ok(ids[0] === 's30' && !ids.includes('window1') && !ids.includes('decoy1') && ids.length === 3, 'マップ・難易度を変えたら出せない課題を入れ替える ' + ids);
}
// 先の課題（かわし 3 回・赤）は、かわし 1 回を達成してから
{
  const tree = core.createSkillTree(store(), () => .99);
  for (let i = 0; i < 20; i++) { tree.set({ tasks: [] }); tree.ensure(ctx()); const id = tree.tasks()[2].id; assert.ok(!['parry3', 'red1'].includes(id), id); }
}
// 4 回続けて逃した技・道具の課題は入れ替える（生き延びる課題は残す）
{
  const tree = core.createSkillTree(store(), () => 0);
  tree.ensure(ctx());
  let out; for (let i = 0; i < 4; i++) out = tree.finish({ seconds: 5, c: {} }, ctx());
  assert.deepEqual(out.next.map(t => t.id), ['s30', 'zip2', 'shock1'], '入れ替えるときは、いま外した物を選ばない');
}
// 前から遊んでいる端末：履歴から 1 回だけ、上限 30 SP
{
  const tree = core.createSkillTree(store());
  assert.equal(tree.seed([{ t: 45 }, { t: 119.9 }, { t: 120 }, { t: 120 }, { t: 0 }, {}]), 30);
  assert.equal(tree.sp, 30); assert.equal(tree.runs, 4); assert.equal(tree.best, 120); assert.equal(tree.seed([{ t: 120 }]), 0, '2 回めは入れない');
  const fresh = core.createSkillTree(store()); assert.equal(fresh.seed([]), 0); assert.equal(fresh.runs, 0);
}
// 壊れた保存は初めからに戻す
{ const s = store(); s.setItem(core.SAVE, '{"sp":"x","owned":{"nope":1,"life":1},"tasks":[{"id":"nope"},{"id":"s30"},{"id":"s30"}]}'); const tree = core.createSkillTree(s); assert.equal(tree.sp, 0); assert.deepEqual(tree.ownedIds(), ['life']); assert.deepEqual(tree.tasks().map(t => t.id), ['s30']); }
// 全部を解放するまで：40 秒・課題 1 つの人（7 SP／ラン）で 26 ラン、逃げ切り・課題 3 つの人（21 SP／ラン）で 9 ラン
assert.equal(Math.ceil(core.total / (4 + core.EARN.task)), 26); assert.equal(Math.ceil(core.total / (12 + 3 * core.EARN.task)), 9);
console.log('skill-tree ok', { nodes: core.NODES.length, tasks: core.TASKS.length, total: core.total });
