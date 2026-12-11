// 赤で押したのに物の上へ行かなかった理由（auto-dodge.js の redScan・redClass・redReason。計測用、設計書 27.3）。
// 床 1 枚と箱だけの小さな世界で、理由が場面どおりに分かれるかを見る。蹴りの動き（groundKickPlan）が前と同じかも見る。
const assert = require('node:assert/strict');
(async () => {
  const { AUTO_DODGE, groundKickPlan, redOverPlan, redStepPlan, farDist, stepTop, bodiesClear, redScan, redClass, redReason, RED_WHY_ORDER, RED_WHY_TEXT, solid, headOf, arcDown } = await import('../auto-dodge.js');
  const A = AUTO_DODGE.air;
  // 世界：地面（上面 0）と箱 [minX, maxX, minZ, maxZ, maxY]。
  const world = boxes => {
    const all = [[-50, 50, -50, 50, 0, -1], ...boxes.map(b => [b[0], b[1], b[2], b[3], b[4], 0])];
    const floorAt = (x, z, y, up = .45, down = .6) => {
      let best = null;
      for (const [x0, x1, z0, z1, top] of all) {
        if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
        if (top > y + up + .05 || top < y - down - .05) continue;
        if (best === null || top > best) best = top;
      }
      return best;
    };
    // 体（半径 r・高さ h、足元 y）がどの箱にも入らない。
    const free = (x, y, z, r, h) => !all.some(([x0, x1, z0, z1, top, bottom]) => x + r > x0 && x - r < x1 && z + r > z0 && z - r < z1 && y < top - 1e-6 && y + h > bottom);
    return { floorAt, free };
  };
  const P = { x: 0, y: 0, z: 0 }, target = { pos: { x: 0, y: 0, z: -1 }, dead: false };   // 追手は -z、追手と反対は +z
  const away = { x: 0, z: 1 }, navAll = () => true;
  const run = (boxes, nodeOk = navAll, AA = A) => {
    const { floorAt, free } = world(boxes), why = { rej: {} };
    const plan = groundKickPlan(P, target, [target], free, floorAt, nodeOk, AA, why);
    const pts = why.head ? [] : redScan(P, 0, away, free, floorAt, nodeOk, A);
    const { geo, obj } = redClass(pts, Math.min(A.redUp, A.lift + A.redRise), A);
    const upN = plan.filter(o => o.cand.terrain).length;
    return { plan, why, geo, obj, upN, reason: redReason({ head: !!why.head, landedUp: upN > 0, upOk: upN > 0, rej: why.rej, geo }) };
  };

  // 何も無い → none。蹴って床へは出せる。
  { const r = run([]); assert.equal(r.reason, 'none'); assert.ok(r.plan.length > 0); assert.equal(r.upN, 0); }
  // 追手と反対の 3 m 先に高さ 1 m の台（幅 3 m） → 物の上へ着ける＝ok。
  { const r = run([[-1.5, 1.5, 2.2, 4.4, 1]]); assert.ok(r.upN > 0, 'a box straight away is reached'); assert.equal(r.reason, 'ok'); }
  // 同じ台に追手の経路の点が無い → nav（物はある・範囲の中）。
  { const r = run([[-1.5, 1.5, 2.2, 4.4, 1]], (x, y, z) => y < .5); assert.equal(r.upN, 0); assert.ok(r.why.rej.nav > 0); assert.equal(r.reason, 'nav'); assert.equal(r.obj.nav, false); }
  // すぐ横 0.6〜1.6 m の小さな箱だけ（2 m より近い） → near。
  { const r = run([[-.5, .5, .6, 1.6, 1]]); assert.equal(r.upN, 0); assert.equal(r.reason, 'near'); assert.ok(r.obj.d < 2); }
  // 追手の側（-z）の 3 m 先の台だけ → behind（蹴りは追手と反対の ±90° しか探さない）。
  { const r = run([[-1.5, 1.5, -4.4, -2.2, 1]]); assert.equal(r.upN, 0); assert.equal(r.reason, 'behind'); assert.ok(Math.abs(r.obj.ang) > 90); }
  // 前に 5 m の高い屋根だけ → high（4.0 m まで）。
  { const r = run([[-3, 3, 2.2, 6, 5]]); assert.equal(r.upN, 0); assert.equal(r.reason, 'high'); assert.ok(r.obj.dy > A.redUp); }
  // 斜め 45° の 3 m 先の細い柱の頭（0.8 m 角）：前の粗い探す点（0°・±30°・±60°・±90° × 6 距離）の間 → gap。
  // 12/11 から探す点は 15° × 0.25 m おき（redTurns・redDistFine）＝同じ柱に届く。
  { const c = 3 / Math.SQRT2, post = [[c - .4, c + .4, c - .4, c + .4, 1]];
    const coarse = { ...A, redTurns: A.turns, redDistFine: A.redDist };
    const r0 = run(post, navAll, coarse); assert.equal(r0.upN, 0); assert.equal(r0.reason, 'gap');
    const r = run(post); assert.ok(r.upN > 0, 'the fine grid reaches the 45° post'); assert.equal(r.reason, 'ok'); }
  // 壁ぎわ（台の壁から 0.3 m）で、台の上へ：弧は最初から壁に当たるので、真上へ伸び上がってから乗る 2 段（climb）。
  { const wall = [[-3, 3, .3, 4, 2.6]];
    const r = run(wall); assert.ok(r.upN > 0, 'climbs the wall it hugs'); assert.ok(r.plan.some(o => o.cand.climb), 'via the climb kick');
    const r0 = run(wall, navAll, { ...A, climb: null }); assert.equal(r0.upN, 0, 'without climb the hugged wall is not reached'); }
  // 斜め 20° の 3 m 先の細い柱の頭（0.25 m 角）：15° の網の目を抜ける。追手の経路の点を渡せば物として数える → gap。
  { const r20 = 20 * Math.PI / 180, cx = 3 * Math.sin(r20), cz = 3 * Math.cos(r20), post = [cx - .125, cx + .125, cz - .125, cz + .125, 1];
    const { floorAt, free } = world([post]);
    const without = redClass(redScan(P, 0, away, free, floorAt, navAll, A), 4, A), withNodes = redClass(redScan(P, 0, away, free, floorAt, navAll, A, [{ x: cx, y: 1, z: cz }]), 4, A);
    assert.equal(without.geo, 'none', 'the grid alone misses a thin post');
    assert.equal(withNodes.geo, 'gap'); assert.ok(Math.abs(Math.abs(withNodes.obj.ang) - 20) <= 1); }
  // 頭上 1.2 m に天井（軒の下） → head（跳び上がれないので蹴りを試さない）。
  { const plank = [-3, 3, -3, 3, 3, 1.2];   // 下が 1.2 m 空いた板
    const ceil = (x, y, z, r, h) => !(x + r > plank[0] && x - r < plank[1] && z + r > plank[2] && z - r < plank[3] && y < plank[4] && y + h > plank[5]);
    const why = { rej: {} };
    assert.deepEqual(groundKickPlan(P, target, [target], ceil, () => 0, navAll, A, why), []);
    assert.equal(why.head, true); assert.equal(redReason({ head: true, geo: 'none' }), 'head'); }
  // 理由のまとめ方：姿勢 → 頭上 → 物の上へ → 床を選んだ（余裕）→ 候補を断った理由（後ろほど優先）→ 物との位置。
  assert.equal(redReason({ state: true, landedUp: true }), 'state');
  assert.equal(redReason({ landedUp: true, rej: { nav: 3 } }), 'ok');
  assert.equal(redReason({ upOk: true, rej: { nav: 3 } }), 'respite');
  assert.equal(redReason({ rej: { room: 5, nav: 1 }, geo: 'gap' }), 'nav');
  assert.equal(redReason({ rej: { nav: 2, arc: 1 }, geo: 'gap' }), 'arc');
  assert.equal(redReason({ geo: 'behind' }), 'behind');
  for (const k of [...RED_WHY_ORDER, 'ok', 'respite', 'gap', 'near', 'behind', 'high', 'none', 'head', 'state']) assert.ok(RED_WHY_TEXT[k], `text for ${k}`);
  // 計測の引数を渡しても渡さなくても、蹴りの候補は同じ（動きを変えない）。
  { const { floorAt, free } = world([[-1.5, 1.5, 2.2, 4.4, 1], [2, 3, -1, 1, 2]]);
    const a = groundKickPlan(P, target, [target], free, floorAt, navAll, A), b = groundKickPlan(P, target, [target], free, floorAt, navAll, A, { rej: {} });
    assert.equal(JSON.stringify(a), JSON.stringify(b)); }
  console.log('red-why: ok');

  // 追手の側の物へ前宙で越える（12/11、設計書 27.7、redOverPlan）。追手は -z の 1 m 先。
  { const over = (boxes, nodeOk = navAll, zs = [target]) => { const { floorAt, free } = world(boxes), why = { rej: {} }; return { list: redOverPlan(P, target, zs, free, floorAt, nodeOk, { ...A, no: [] }, why), why }; };
    // 追手の向こう 3 m に高さ 1 m の台 → 越えて台の上へ。段は 伸び上がり → 手をつく（press＝追手）。蹴らない。
    const r = over([[-1.5, 1.5, -4.6, -2.4, 1]]);
    assert.ok(r.list.length > 0, 'a box beyond the attacker is reached by vaulting over');
    for (const { cand, move } of r.list) {
      assert.equal(cand.kind, 'over'); assert.equal(cand.terrain, true); assert.equal(cand.extra, true);
      assert.equal(move.y, 1); assert.ok(move.z < -2.4 && move.z > -4.6);
      assert.equal(move.phases.length, 2); assert.equal(move.phases[1].press, target); assert.ok(!move.phases.some(ph => ph.kick));
      for (const ph of move.phases) assert.ok(Math.hypot(ph.vx, ph.vz) <= A.maxSpeed + 1e-6, 'no faster than a run');
      assert.ok(move.total <= A.redMaxTime + A.liftTime + 1e-6);
    }
    // 真っすぐ越える候補：追手の真上で足が頭より上（体を突き抜けない）。
    const straight = r.list.find(o => Math.abs(o.cand.dir.x) < 1e-6);
    assert.ok(straight, 'straight over the attacker');
    assert.ok(bodiesClear(P, straight.move.phases, straight.move.total, [{ pos: target.pos, r: .35, h: 1.8 }]), 'clears the head of the attacker');
    // 追手の向こうが平らな床だけ → 出さない（物の上だけ）。追手と反対の台 → 出さない（そちらは蹴り）。
    assert.equal(over([]).list.length, 0);
    assert.equal(over([[-1.5, 1.5, 2.2, 4.4, 1]]).list.length, 0);
    // 経路の点が無い台 → nav。高さ 5 m → 出さない。頭上がふさがる（1.9 m の天井）→ head。
    { const q = over([[-1.5, 1.5, -4.6, -2.4, 1]], (x, y, z) => y < .5); assert.equal(q.list.length, 0); assert.ok(q.why.rej.nav > 0); }
    assert.equal(over([[-1.5, 1.5, -4.6, -2.4, 5]]).list.length, 0);
    { const { floorAt, free } = world([[-1.5, 1.5, -4.6, -2.4, 1]]), why = { rej: {} };
      const low = (x, y, z, r, h) => free(x, y, z, r, h) && y + h < 2.4;
      assert.equal(redOverPlan(P, target, [target], low, floorAt, navAll, { ...A, no: [] }, why).length, 0); assert.equal(why.head, true); }
    // 台の上に別の追手 → occupied。乗せない所（redNo）→ 出さない。
    { const other = { pos: { x: 0, y: 1, z: -3.5 }, dead: false }; const q = over([[-1.5, 1.5, -4.6, -2.4, 1]], navAll, [target, other]); assert.ok(q.why.rej.occupied > 0); }
    { const { floorAt, free } = world([[-1.5, 1.5, -4.6, -2.4, 1]]); assert.equal(redOverPlan(P, target, [target], free, floorAt, navAll, { ...A, no: [[0, 1, -3.5, 4]] }).length, 0); }
    // 高い所の追手（床の高さが違う）は越えない。
    { const { floorAt, free } = world([[-1.5, 1.5, -4.6, -2.4, 1]]); assert.equal(redOverPlan(P, { pos: { x: 0, y: 1.2, z: -1 } }, [], free, floorAt, navAll, { ...A, no: [] }).length, 0); }
  }

  // 遠い物へ（12/11 夜、設計書 27.9）。近くに乗れる物が無いときだけ、追手の頭を踏み台にして 4.5〜6.5 m 先の物へ。
  { const F = A.far, AA = { ...A, no: [] };
    assert.deepEqual([farDist(F)[0], farDist(F).at(-1)], [F.max, F.min + F.step]);
    assert.ok(farDist(F).every(d => d > A.redDistFine[0] - 1e-9 || d > F.min), 'the far ring starts beyond the near ring');
    // 踏む高さ：人の追手は頭（1.8 m）、犬は背（0.75 m）、大物は 2.4 m。
    assert.equal(stepTop({ pos: { y: 2 }, h: 1.8 }, A), 3.8); assert.equal(stepTop({ pos: { y: 2 }, h: 1.8, dog: true }, A), 2 + F.dogTop); assert.equal(stepTop({ pos: { y: 0 }, h: 2.4 }, A), 2.4);
    // 大物（ボス）：当たりの高さは 2.2 m（低い所では 1.8 m）だが、踏む高さは見た目の頭 big.top。倒れない相手は ボス と 追跡者。
    assert.equal(stepTop({ pos: { y: 1 }, h: 2.2, boss: true }, A), 1 + AUTO_DODGE.big.top); assert.equal(stepTop({ pos: { y: 0 }, h: 1.8, boss: true }, A), AUTO_DODGE.big.top);
    assert.equal(headOf({ pos: { x: 3, y: 1, z: 4 }, h: 2.2, boss: true }).y, 1 + AUTO_DODGE.big.top);
    // 高い面へは下りながら着く弧だけ（12/11 夜）：3.15 m 上へ 0.6 s（頂点が 1.4 cm 上）は断る・0.75 s（頂点 0.5 m 上）は通す・低い物と下りは見ない。
    assert.equal(arcDown(3.15, .6), false); assert.equal(arcDown(3.5, .5), false); assert.equal(arcDown(3.15, .75), true); assert.equal(arcDown(1, .6), true); assert.equal(arcDown(-1, .6), true); assert.equal(arcDown(0, .3), true);
    assert.ok(solid({ boss: true }) && solid({ stalker: true }) && !solid({}) && !solid(null) && !solid({ dog: true }));
    // ③ 追手と反対の 5〜7 m 先の台（近くには何も無い）：近い網では 0、遠い網で届く。どの段も走りの速さ以下・全体は far.maxTime＋伸び上がり以内。
    { const box = [[-1.5, 1.5, 5, 7.4, 1.2]], { floorAt, free } = world(box);
      assert.equal(groundKickPlan(P, target, [target], free, floorAt, navAll, AA).filter(o => o.cand.terrain).length, 0, 'out of the near ring');
      const far = groundKickPlan(P, target, [target], free, floorAt, navAll, AA, null, true);
      assert.ok(far.length > 0, 'the far kick reaches a box 5.5 m away');
      for (const { cand, move } of far) {
        assert.equal(cand.kind, 'kick'); assert.ok(cand.far && cand.terrain); assert.equal(move.y, 1.2); assert.ok(move.z > 5 && move.z < 7.4);
        assert.ok(cand.dist > F.min && cand.dist <= F.max + 1e-9);
        for (const ph of move.phases) assert.ok(Math.hypot(ph.vx, ph.vz) <= A.maxSpeed + 1e-6, 'no faster than a run');
        assert.ok(move.total <= F.maxTime + A.liftTime + A.hang + 1e-6);
      }
      // 床だけの候補は返さない（遠くの床へは飛ばない）。
      assert.equal(groundKickPlan(P, target, [target], world([]).free, world([]).floorAt, navAll, AA, null, true).length, 0); }
    // ④ 追手の向こう 5〜7 m 先の台：頭へ跳び乗る（onto）→ 頭を踏んで（stomp）台の上へ。追手は -z の 1 m 先。
    { const step = (boxes, t = target, nodeOk = navAll, zs = [t]) => { const { floorAt, free } = world(boxes), why = { rej: {} }; return { list: redStepPlan(P, t, zs, free, floorAt, nodeOk, AA, why), why }; };
      const box = [[-1.5, 1.5, -7.4, -5, 1.2]], r = step(box);
      assert.ok(r.list.length > 0, 'steps on the head and reaches the box beyond');
      for (const { cand, move } of r.list) {
        assert.equal(cand.kind, 'crowd'); assert.ok(cand.far && cand.step && cand.terrain && cand.red); assert.equal(cand.head, target);
        assert.equal(move.y, 1.2); assert.ok(move.z < -5 && move.z > -7.4);
        assert.equal(move.phases.length, 2); assert.equal(move.phases[0].onto, target); assert.equal(move.phases[0].landY, 1.8); assert.equal(move.phases[1].stomp, target);
        for (const ph of move.phases) assert.ok(Math.hypot(ph.vx, ph.vz) <= A.maxSpeed + 1e-6, 'no faster than a run');
        assert.ok(move.total <= F.total + 1e-6); assert.deepEqual(move.heads, [target]);
      }
      // 犬：背（0.75 m）を踏む。大物（2.4 m）も踏める高さ。
      { const dog = { pos: { x: 0, y: 0, z: -1 }, dog: true, h: 1.8 }, q = step(box, dog); assert.ok(q.list.length > 0, 'a dog is a step too'); assert.equal(q.list[0].move.phases[0].landY, F.dogTop); }
      { const big = { pos: { x: 0, y: 0, z: -1 }, h: 2.4, stalker: true }, q = step(box, big); assert.ok(q.list.length > 0, 'the big one is a step too'); assert.equal(q.list[0].move.phases[0].landY, 2.4); }
      // 向こうが床だけ → 出さない。追手と反対の台 → 出さない（そちらは蹴り）。経路の点が無い → nav。別の追手がいる → occupied。
      assert.equal(step([]).list.length, 0);
      assert.equal(step([[-1.5, 1.5, 5, 7.4, 1.2]]).list.length, 0);
      { const q = step(box, target, (x, y, z) => y < .5); assert.equal(q.list.length, 0); assert.ok(q.why.rej.nav > 0); }
      { const other = { pos: { x: 0, y: 1.2, z: -6 }, dead: false }, q = step(box, target, navAll, [target, other]); assert.ok(q.why.rej.occupied > 0); }
      // 追手が遠い（3.2 m より先）・高さが違う・倒れている → 踏めない。頭上がふさがる → head。
      assert.equal(step(box, { pos: { x: 0, y: 0, z: -3.6 } }).list.length, 0);
      assert.equal(step(box, { pos: { x: 0, y: 1.2, z: -1 } }).list.length, 0);
      assert.equal(step(box, { pos: { x: 0, y: 0, z: -1 }, fall: {} }).list.length, 0);
      { const { floorAt, free } = world(box), why = { rej: {} }, low = (x, y, z, r, h) => free(x, y, z, r, h) && y + h < 2.4;
        assert.equal(redStepPlan(P, target, [target], low, floorAt, navAll, AA, why).length, 0); assert.equal(why.head, true); }
    }
  }
  console.log('red-why far: ok');
})().catch(e => { console.error(e); process.exit(1); });
