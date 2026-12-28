// node bench/camp-rush.test.cjs — 居座りの対策（camp-rush.js）の決まり。docs/MAP_WIDE_2026-12-07.md 9 章
const assert = require('assert');
const fs = require('fs'), path = require('path');
const CampRush = require('../camp-rush.js'), { RULE, RETURN, LOOP, createTrail, looping, loopLandings, createDwell, createFlight, createRefuges, shortcut, landings, pickPair, returnLandings, pickLeader, LEAD } = CampRush;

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
// ---- 戻りの先回り（12/13、docs/RETURN_RUSH_2026-12-13.md）
// R1) 床を離れて着くまで：0.35 秒より長く離れたときだけ返す。床の上の移動・短い段・置き直し（速すぎる）は返さない
{
  const f = createFlight(); const P = (x, y = 0, z = 0) => ({ x, y, z });
  assert.strictEqual(f.update(P(0), true, 0), null);
  assert.strictEqual(f.update(P(1), true, .1), null, '床の上を走っているだけ');
  assert.strictEqual(f.update(P(2, 1), false, .2), null);
  assert.strictEqual(f.update(P(3), true, .4), null, '0.3 秒の小さな跳び');
  f.update(P(4, 2), false, .5); f.update(P(15, 6), false, 1.5);
  const hop = f.update(P(24, 8), true, 2.5);
  assert.ok(hop && Math.abs(hop.air - 2.1) < 1e-9 && Math.abs(hop.hop - Math.hypot(21, 8)) < 1e-9 && hop.from.x === 3 && hop.to.x === 24, '離れた所と着いた所・秒・直線');
  f.update(P(24, 9), false, 2.6);
  assert.strictEqual(f.update(P(90, 8), true, 3.1), null, '0.5 秒で 66 m は置き直し');
  f.update(P(91, 9), false, 3.2); assert.strictEqual(f.update(P(95, 8), true, 1), null, '時計が戻ったら数え直す');
}
// R2) 近道：5 m より遠く・追手の道のりが 45 以上（来られない所も）
{
  assert.ok(shortcut(34, 62.8) && shortcut(20, 58) && shortcut(20, Infinity), '鉄棒④・山頂へのフック・追手が来られない所');
  assert.ok(!shortcut(20, 39.7) && !shortcut(3.8, 83.7) && !shortcut(10.5, 16.5), '道のりが短い・近すぎる（段を登っただけ）・跳び降り');
}
// R3) 覚え：1 回めは 0。いちど離れて、40 秒以内に同じ所（半径 6 m）へ戻ったら数える。離れていなければ数えない。40 秒で忘れる
{
  const r = createRefuges(); const A = { x: 0, y: 10, z: 0 }, B = { x: 30, y: 4, z: 0 };
  assert.strictEqual(r.visit(A, 5), 0, '1 回めは何も起きない');
  assert.strictEqual(r.visit({ x: 2, y: 11, z: 1 }, 7), 0, '離れずに同じ所へもう 1 段（2 段の登り）は戻りではない');
  r.leave({ x: 5, y: 10, z: 0 }); assert.strictEqual(r.visit(A, 9), 0, '5 m は離れたうちに入らない');
  r.leave(B); assert.strictEqual(r.visit(B, 15), 0, '別の所の 1 回め');
  assert.strictEqual(r.visit({ x: 3, y: 10, z: 3 }, 26), 1, '離れて戻った：前の滞在は 1 つに数える');
  r.leave(A); assert.strictEqual(r.visit(B, 36), 1);
  r.leave(B); assert.strictEqual(r.visit(A, 70), 0, '40 秒たてば忘れる（最後に着いたのは 26 秒）');
  r.leave(B); assert.strictEqual(r.visit(A, 3), 0, '時計が戻ったら忘れる');
  assert.strictEqual(RETURN.window, 40); assert.strictEqual(RETURN.radius, RULE.radius, '同じ所の広さは居座りと同じ');
}
// R4) 落とす足場：同じ高さの 4〜9 m → 無ければ同じ高さの 2〜4 m（狭い台）→ 無ければ 3.5 m までの段違い。足元（2 m 以内）には落とさない
{
  const N = list => list.map(([x, y, z], id) => ({ id, x, y, z })), at = { x: 0, y: 0, z: 0 }, ids = l => l.map(c => c.n.id);
  const wide = N([[1.5, 0, 0], [3, 0, 0], [5, 0, 0], [0, .9, 8], [0, -3, 6], [10, 0, 0], [0, 0, -7]]);
  assert.deepStrictEqual(ids(returnLandings(wide, [1.5, 3, 5, 8, 7, 10, Infinity], at)), [2, 3], '広い床：同じ高さの 4〜9 m（近い・段違い・遠い・経路の外は選ばない）');
  const small = N([[1.5, 0, 0], [3, 0, 0], [0, 0, 2.5], [5, -3, 0], [0, -3.2, 6]]);
  assert.deepStrictEqual(ids(returnLandings(small, [1.5, 3, 2.5, 12, 14], at)), [1, 2], '狭い台：同じ高さの 2〜4 m（下の段より先）');
  const tiny = N([[1, 0, 0], [5, -3, 0], [0, 3.4, 6], [0, -4, 6]]);
  assert.deepStrictEqual(ids(returnLandings(tiny, [1, 12, 14, 13], at)), [1, 2], '台に足場が無ければ、3.5 m までの段違い');
  assert.deepStrictEqual(returnLandings(N([[1, 0, 0], [20, 0, 0]]), [1, 20], at), []);
}
// L) 小さい輪の先回り（2026-12-16）。docs/LOOP_RUSH_2026-12-16.md
// L1) 足あと：1 周 36 m の四角を回ると、1 周めは 0 回・2 周めは 1 回・3 周めから 2 回＝輪。逆向き・行って戻る・止まっている人は数えない
{
  const sq = t => { const u = (t * 6) % 36, k = Math.floor(u / 9), v = u - k * 9;   // 1 辺 9 m・6 m/s・1 周 6 秒
    return [{ x: v, z: 0 }, { x: 9, z: v }, { x: 9 - v, z: 9 }, { x: 0, z: 9 - v }][k]; };
  const dirOf = t => { const a = sq(t), b = sq(t + .05), l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
  const tr = createTrail(); const seen = {};
  for (let i = 0; i <= 44; i++) { const t = i * .5, p = { ...sq(t), y: 8 }; tr.add(p, t); seen[t] = tr.visits(p, t, dirOf(t)).length; }
  assert.strictEqual(seen[5], 0, '1 周めは何も無い');
  assert.strictEqual(seen[7], 1, '2 周め：前に 1 回通った');
  assert.ok(!looping(tr.visits({ ...sq(7), y: 8 }, 7, dirOf(7))), '2 回めは輪ではない');
  assert.strictEqual(seen[13], 2, '3 周め：前に 2 回');
  assert.ok(looping(tr.visits({ ...sq(13), y: 8 }, 13, dirOf(13))), '3 回めから輪');
  const d = dirOf(22), back = { x: -d.x, z: -d.z };
  assert.strictEqual(tr.visits({ ...sq(22), y: 8 }, 22, back).length, 0, '逆向きに通るのは数えない');
  assert.strictEqual(tr.visits({ ...sq(22), y: 8 }, 22, null).length, 0, '止まっている人は数えない（居座りの役）');
  assert.strictEqual(tr.visits({ ...sq(22), y: 10 }, 22, d).length, 0, '高さが 1.2 m より違えば別の所');
  // 先の点：前の周の 1.7 秒先。進む向きが逆なら 1.7 秒前
  const v = tr.visits({ ...sq(22), y: 8 }, 22, d)[0], q = tr.ahead(v.p, LOOP.lead, d), want = sq(v.t + 2);
  assert.ok(q && q.t - v.t >= LOOP.lead && q.t - v.t <= LOOP.lead + LOOP.every && Math.hypot(q.x - want.x, q.z - want.z) < 1e-6, '1.7 秒より先の最初の足あと');
  const qb = tr.ahead(v.p, LOOP.lead, back); assert.ok(qb && v.t - qb.t >= LOOP.lead, '逆向きなら前の点');
  assert.ok(tr.points.length <= LOOP.keep / LOOP.every + 1, '覚えるのは直近 30 秒');
  tr.add({ x: 0, y: 8, z: 0 }, 1); assert.strictEqual(tr.points.length, 1, '時計が戻ったら忘れる');
}
// L2) 行って戻る（同じ道を東・西・東）：3 回通っても、同じ向きは 2 回なので輪ではない。小さく行き来しただけ（20 m 未満）も数えない
{
  const tr = createTrail(); let t = 0; const go = (x0, x1, sec) => { for (let k = 0; k <= sec * 2; k++, t += .5) tr.add({ x: x0 + (x1 - x0) * k / (sec * 2), y: 6, z: 0 }, t); };
  go(0, 30, 5); go(30, 0, 5); go(0, 15, 2.5);
  assert.strictEqual(tr.visits({ x: 15, y: 6, z: 0 }, t, { x: 1, z: 0 }).length, 1, '東向きは前に 1 回だけ');
  const tw = createTrail(); t = 0; const hop = (x0, x1, sec) => { for (let k = 0; k <= sec * 2; k++, t += .5) tw.add({ x: x0 + (x1 - x0) * k / (sec * 2), y: 6, z: 0 }, t); };
  hop(0, 6, 1.5); hop(6, 0, 1.5); hop(0, 6, 1.5); hop(6, 0, 1.5); hop(0, 6, 1.5); hop(6, 0, 1.5); hop(0, 3, 1);
  assert.ok(!looping(tw.visits({ x: 3, y: 6, z: 0 }, t, { x: 1, z: 0 })), '6 m の行き来（1 往復 12 m）は輪に数えない');
}
// L3) 落とす足場：先の点の 2.5 m 以内（無ければ 4 m）・同じ高さ・歩いて来られる点。今の人から 6 m 以内は使わない。先の点に近い順
{
  const N = list => list.map(([x, y, z], id) => ({ id, x, y, z })), q = { x: 10, y: 8, z: 0 }, me = { x: 0, y: 8, z: 0 }, ids = l => l.map(c => c.n.id);
  const nodes = N([[10, 8, 1], [11.5, 8, 0], [10, 6.2, 0], [10, 8, 2], [5, 8, 0], [13, 8, 0]]);
  assert.deepStrictEqual(ids(loopLandings(nodes, [1, 1, 1, Infinity, 1, 1], q, me)), [0, 1], '溝の底（1.8 m 下）・経路の外・遠い点は選ばない');
  assert.deepStrictEqual(ids(loopLandings(N([[5, 8, 0], [13, 8, 0]]), [1, 1], q, me)), [1], '2.5 m に無ければ 4 m まで');
  assert.deepStrictEqual(loopLandings(N([[5, 8, 0], [4, 8, 1]]), [1, 1], { x: 4, y: 8, z: 0 }, me), [], '人から 6 m 以内には落とさない');
  assert.ok(LOOP.run >= 2 * Math.PI * (RULE.radius / 2), '居座りが数える輪（直径 6 m・1 周 約 19 m）より大きい輪から');
}
// L4) 置き直し（落ちてやり直し）：足あとを忘れる。同じ跳びに 3 回失敗して同じ道を 3 回走っても輪ではない
{
  const tr = createTrail(); let t = 0;
  for (let rep = 0; rep < 3; rep++) { for (let k = 0; k <= 8; k++, t += .5) tr.add({ x: k * 3, y: 8, z: 0 }, t); }   // 24 m 走る → 落ちる → 始めの所に置き直される
  assert.ok(!looping(tr.visits({ x: 12, y: 8, z: 0 }, t, { x: 1, z: 0 })), '置き直しをまたいだ足あとは数えない');
  assert.ok(tr.points.length <= 9, '置き直しで忘れる');
}
// ---- 試作（12/17、docs/LOOP_HUMAN_2026-12-17.md。既定では使わない）
// T1) ?loopTry=detect：走って角を跳ぶ四角い輪（6 m/s・1 周 6 秒、角の手前から次の辺の途中まで宙）。足あとに向きを残すと数えられる。行って戻る人は数えない
{
  const LAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/trench-square-lap.json'), 'utf8'));
  const count = keep => { const tr = createTrail(); let n = 0, check = 0;
    for (let lap = 0; lap < 8; lap++) for (const [f, x, z, vx, vz] of LAP.floor) { const t = (lap * LAP.frames + f) / 60, sp = Math.hypot(vx, vz), dir = { x: vx / sp, z: vz / sp };
      tr.add({ x, y: 8, z }, t, keep ? dir : null); if (t >= check) { check = t + .5; if (looping(tr.visits({ x, y: 8, z }, t, dir))) n++; } }
    return n; };
  assert.strictEqual(count(false), 0, '今の決まり（次の足あとへの直線）では、8 周しても数えられない');
  assert.ok(count(true) >= 10, '向きを残すと、3 周めから続けて数える');
  const tr = createTrail(); let n = 0; for (let i = 0; i < 60 * 40; i++) { const t = i / 60, d = (t * 6) % 60, x = d < 30 ? d : 60 - d, dir = { x: d < 30 ? 1 : -1, z: 0 }; tr.add({ x, y: 0, z: 0 }, t, dir);
    if (t < 20 && i % 30 === 0 && looping(tr.visits({ x, y: 0, z: 0 }, t, dir))) n++; }
  assert.strictEqual(n, 0, '同じ道を行って戻る人の逆向きの通過は数えない（同じ向きの 3 回めの前まで 0）');
}
// T2) ?loopTry=lead：間に合う追手のうち、いちばん早い 1 体。間に合わなければ出さない
{
  assert.strictEqual(pickLeader([{ e: 'a', cost: 18, speed: 8 }, { e: 'b', cost: 12, speed: 8 }, { e: 'c', cost: 40, speed: 8 }]).e, 'b');
  assert.strictEqual(pickLeader([{ e: 'a', cost: LEAD.ahead * 8, speed: 8 }, { e: 'b', cost: Infinity, speed: 8 }]), null, '同時に着くのでは遅い');
  assert.strictEqual(pickLeader([]), null);
}
// ---- 大きい一周（12/28、docs/BIG_LAP_2026-12-28.md）
// B1) 1 周 33 秒の四角い道（200 m）を 6 m/s で回る：2 周めに入って 12 秒なぞると「一周」。1 周めは何も起きない。途中で別の道へ入ると数え直す。逆に回っても出ない
{
  const { BIG, createFollow } = CampRush, side = 50, P = d => { d = ((d % 200) + 200) % 200; const k = Math.floor(d / side), r = d - k * side; return [[r, 0], [side, r], [side - r, side], [0, side - r]][k]; };
  const walk = (at, sec) => { const tr = createTrail(BIG), f = createFollow(); let first = null, most = 0; for (let t = 0; t < sec; t += .5) { const [x, z] = at(t), [u, w] = at(t + .1), l = Math.hypot(u - x, w - z), dir = l > .1 ? { x: (u - x) / l, z: (w - z) / l } : null, pos = { x, y: 8, z };
    tr.add(pos, t, dir); const s = tr.visits(pos, t, dir)[0], n = f.update(s && t - s.t >= BIG.period ? s.p : null, t); most = Math.max(most, n); if (n >= BIG.follow && first == null) first = t; } return { first, most }; };
  const lap = walk(t => P(t * 6), 80); assert.ok(lap.first > 200 / 6 + 11 && lap.first < 200 / 6 + 15, '2 周めの 12 秒ほどで ' + lap.first);
  assert.strictEqual(walk(t => t < 42 ? P(t * 6) : [t * 6 - 100, -30], 80).first, null, '9 秒なぞっただけで別の道へ入れば出ない');
  assert.strictEqual(walk(t => t < 33 ? P(t * 6) : P(400 - t * 6), 66).first, null, '同じ道を逆に回るのは数えない');
  assert.strictEqual(walk(t => { const a = t * 6 / 7; return [7 * Math.cos(a), 7 * Math.sin(a)]; }, 80).first, null, '1 周 7 秒の小さい輪は、小さい輪の先回りの役');
}
// B2) 実プレイの足あと（旧市街 3 本・寺 10 本）では 1 回も出ない
{
  const { BIG, createFollow } = CampRush, mid = (a, b, k) => a + (b - a) * k;
  const town = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, 'data/night-trails.json'), 'utf8')).trails).map(t => t.map(p => p.slice(1, 4)));
  const temple = fs.readFileSync(path.join(__dirname, '../tools/gap/data/trails-temple.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.trim().split(' ').map(p => { const [x, y, z] = p.split(',').map(Number); return [x, y / 2, z]; }));
  for (const pts of [...town, ...temple]) { const tr = createTrail(BIG), f = createFollow(); let most = 0;
    for (let i = 0; i + 1 < pts.length; i++) for (const k of [0, .5]) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), dir = l > 1 ? { x: (b[0] - a[0]) / l, z: (b[2] - a[2]) / l } : null, pos = { x: mid(a[0], b[0], k), y: mid(a[1], b[1], k), z: mid(a[2], b[2], k) };
      tr.add(pos, i + k, dir); const s = tr.visits(pos, i + k, dir)[0]; most = Math.max(most, f.update(s && i + k - s.t >= BIG.period ? s.p : null, i + k)); }
    assert.ok(most < BIG.follow, '普通に逃げた足あと：なぞったのは最長 ' + most + ' 秒'); }
}
// B3) 大きく跳んで着く所のすぐ前には落とさない：着いて 1.2 秒たった先の点へずらす
{
  const { BIG } = CampRush, tr = createTrail(BIG); for (const t of [0, .5, 1, 2.5, 3, 3.5, 4, 4.5]) tr.add({ x: t * 6, y: 8, z: 0 }, t, { x: 1, z: 0 }); const pts = tr.points;
  assert.strictEqual(tr.afterLanding(pts[3], pts[0], BIG.rest).t, 4, '2.5 秒に着く → 4 秒の点'); assert.strictEqual(tr.afterLanding(pts[2], pts[0], BIG.rest).t, 1, '跳ぶ前の点はそのまま'); assert.strictEqual(tr.afterLanding(pts[7], pts[0], BIG.rest).t, 4.5);
}
console.log('PASS camp-rush');
