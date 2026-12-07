// node bench/camp-rush.test.cjs — 居座りの対策（camp-rush.js）の決まり。docs/MAP_WIDE_2026-12-07.md 9 章
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { RULE, createDwell, landings, pickPair } = require('../camp-rush.js');

// 1) 居座りの時計：半径 6 m の球の中にいる間だけ進む。出たら数え直す。新しいラン（時計が戻る）でも数え直す。
{
  const d = createDwell();
  assert.strictEqual(d.update({ x: 0, y: 0, z: 0 }, 0), 0);
  assert.strictEqual(d.update({ x: 3, y: 0, z: 4 }, 10), 10, '5 m は球の中');
  assert.strictEqual(d.update({ x: 0, y: 6.5, z: 0 }, 12), 0, '高さも距離に数える（上の足場へ登ったら数え直す）');
  assert.strictEqual(d.update({ x: 0, y: 6.5, z: 1 }, 30), 18);
  assert.strictEqual(d.update({ x: 0, y: 6.5, z: 1 }, 2), 0, '時計が戻ったら数え直す');
  // 2 本の柱（4 m はなれている）を行き来しても、球の中なので逃れられない
  const e = createDwell(); let stay = 0;
  for (let t = 0; t <= 20; t++) stay = e.update({ x: t % 2 ? 4 : 0, y: 0, z: 0 }, t);
  assert.strictEqual(stay, 20);
}

// 2) 実際の 2 分のラン（bench/data/night-trails.json、1 秒ごとの位置）では、居座りにならない
{
  const trails = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/night-trails.json'), 'utf8')).trails;
  let longest = 0;
  for (const points of Object.values(trails)) {
    const d = createDwell();
    for (const [t, x, y, z] of points) longest = Math.max(longest, d.update({ x, y, z }, t));
  }
  assert.ok(longest < RULE.after / 2, `実際のランの最長 ${longest.toFixed(1)} 秒は、居座りの ${RULE.after} 秒の半分より短い`);
}

// 3) 落とす足場：同じ高さ・1〜7 m・走者まで来られる点だけ
{
  const nodes = [[0.5, 0, 0], [3, 0, 0], [-3, .9, 0], [0, 0, 6.9], [0, 0, 7.5], [2, 1.6, 0], [0, -2, 3], [4, 0, 4]].map(([x, y, z], id) => ({ id, x, y, z }));
  const field = nodes.map((n, i) => (i === 7 ? Infinity : 1));
  const ids = landings(nodes, field, { x: 0, y: 0, z: 0 }).map(c => c.n.id);
  assert.deepStrictEqual(ids, [1, 2, 3], '近すぎ・遠すぎ・高さ違い・経路の外は選ばない');
  // 同じ高さでも、隣の足場（跳ぶ・よじ登るので費用が高い）より、歩いて来られる同じ足場を選ぶ
  const top = [[1, 0, 0], [0, 0, 1.2], [3, -1, 0], [5, .5, 0]].map(([x, y, z], id) => ({ id, x, y, z }));
  assert.deepStrictEqual(landings(top, [1, 1.2, 28, 17], { x: 0, y: 0, z: 0 }).map(c => c.n.id), [0, 1], '費用がいちばん近い点 + 4 まで');
  assert.deepStrictEqual(landings(top, [30, 31, 28, 40], { x: 0, y: 0, z: 0 }).map(c => c.n.id), [0, 1, 2], '近い点が無ければ、いちばん近い組');
}

// 4) 2 体めは反対側：同時に 2 方向から来る
{
  const list = [0, .2, -.2, Math.PI, Math.PI - .3].map((a, i) => ({ n: { id: i }, a }));
  for (let k = 0; k < 20; k++) {
    let v = k * 7919 + 1; const random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    const [a, b] = pickPair(list.slice(), 2, random);
    assert.ok(Math.abs(Math.atan2(Math.sin(a.a - b.a), Math.cos(a.a - b.a))) > Math.PI / 2, '2 体は 90°以上はなれる');
  }
  assert.strictEqual(pickPair([{ n: { id: 0 }, a: 0 }, { n: { id: 1 }, a: .1 }], 2, () => 0).length, 2, '反対側が無ければ同じ側でも 2 体');
  assert.strictEqual(pickPair([], 2, () => 0).length, 0);
}
console.log('PASS camp-rush');
