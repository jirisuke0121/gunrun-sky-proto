// 跳び移りの決め技（gap-trick.js・human-dodge.js、docs/GAP_TRICK_2026-12-24.md）の動きの決まり：node bench/gap-trick.test.cjs
const assert = require('node:assert/strict');
(async () => {
  const G = await import('../gap-trick.js'), { GAP, GAP_PITCH, gapPlan, gapBody, gapHip, gapFloor, gapPhase, gapFirst } = G;
  for (const kind of ['stride', 'tuck', 'dive', 'precision', 'flip']) {
    const drop = kind === 'flip' ? 3 : 0, p = gapPlan({ kind, from: { x: 1, y: 5, z: 2 }, d: { x: 1, z: 0 }, land: 4.5, y1: 5 - drop, out: 7.5, edge: 1, far: 3.5 });
    assert.deepEqual(gapBody(p, 0), { s: 0, y: 5 }); assert.equal(gapBody(p, 1).s, 4.5); assert.equal(gapBody(p, 1).y, 5 - drop, kind + '：決めた床に着く');
    assert.ok(Math.abs(gapBody(p, .9999).y - (5 - drop)) < .01, kind + '：着く瞬間に飛ばない');
    let was = null; for (let i = 0; i <= 200; i++) { const y = gapHip(p, i / 200); if (was !== null) assert.ok(Math.abs(y - was) < .06, kind + '：腰が 1 コマで飛ばない'); was = y; }
    assert.equal(gapFloor(p, .1), 5); assert.equal(gapFloor(p, .5), -Infinity, '隙間の上に床は無い'); assert.equal(gapFloor(p, .95), 5 - drop);
    assert.equal(gapPhase(p, -p.T), 0); assert.ok(Math.abs(gapPhase(p, -1e-9) - gapPhase(p, 0)) < 1e-6, '宙と着いた後で進みがつながる'); assert.equal(gapPhase(p, GAP[kind].tail), 1);
    assert.equal(p.out, kind === 'precision' ? 0 : 7.5, '細い足場だけ、着いたら止まる');
    const turns = GAP_PITCH[kind].at(-1)[1] / (Math.PI * 2); assert.equal(Math.round(turns), kind === 'stride' || kind === 'precision' ? 0 : 1, kind + '：回る数');
  }
  { // 前宙は、着く前に体を開く（12/13 に外した空中の技は、着地が見えにくかった）
    for (const k of ['flip', 'tuck']) { const at = GAP_PITCH[k].find(([, v]) => v > Math.PI * 2 - .1)[0]; assert.ok(at < GAP[k].pL - .04, k + '：回り終わりは着地より前 ' + at); }
    // ①：回り切れる隙間は低い前宙、短い隙間は大股
    assert.equal(gapFirst(.57), 'tuck'); assert.equal(gapFirst(.42), 'stride');
  }
  { // 出る条件と出し分け（planGap）。箱の世界：x 向きに走る。床の上面は y=5。
    const { planGap, GAP_LOOK } = G, L = { minSpeed: 4.5, lead: .38, body: .32, boost: 1.5, cap: 7.5, run: 6, jumpVel: 7.2 };
    const world = boxes => ({
      top: (x, z, lo, hi) => { let y = null; for (const b of boxes) if (x > b[0] && x < b[1] && z > b[2] && z < b[3] && b[5] > lo && b[5] <= hi && (y === null || b[5] > y)) y = b[5]; return y; },
      free: (x, y, z, r, h) => !boxes.some(b => x + r > b[0] && x - r < b[1] && z + r > b[2] && z - r < b[3] && y + h > b[4] && y < b[5]) });
    const box = (x0, x1, top, z0 = -3, z1 = 3, h = 1) => [x0, x1, z0, z1, top - h, top], from = { x: -1.2, y: 5, z: 0 }, d = { x: 1, z: 0 };   // 縁（x=0）の 1.2 m 手前で押す
    const go = (boxes, v = 6, at = from) => planGap(world([box(-8, 0, 5, -3, 3, 8), ...boxes]), at, d, v, L);
    let p = go([box(2.25, 12, 5)]); assert.equal(p.kind, 'tuck', '幅 2.25 m・先が長い床：低い前宙 ' + JSON.stringify(p.why)); assert.ok(p.T >= GAP.tuck.minT && p.vy <= 7.21); assert.ok(p.land >= 1.2 + 2.25 + .4 && p.x <= 12); assert.equal(p.out, 7.5); assert.equal(p.y, 5);
    assert.ok(Math.abs(p.land - 6 * 1.44 / 2) < .31, '着く所は、今押したふつうのジャンプと同じあたり（' + p.land.toFixed(2) + '）');
    p = go([box(2.25, 3.9, 5)]); assert.equal(p.kind, 'stride', '着いた先の床が短い：大股');
    p = go([box(3.2, 12, 5)], 6, { x: -.5, y: 5, z: 0 }); assert.equal(p.kind, 'dive', '幅 3.2 m・先に 2.5 m 以上：飛び込み前転 ' + JSON.stringify(p.why)); assert.ok(p.x <= 12 - 2 + .01, '前転の分の床を残す');
    p = go([box(2, 3, 5)]); assert.equal(p.kind, 'precision', '奥行き 1 m：プレシジョン'); assert.equal(p.out, 0); assert.ok(Math.abs(p.x - 2.5) < .12, '足場の真ん中へ'); assert.ok(p.air <= 6.01, '近い足場へは走りの速さで');
    p = go([box(2, 6, 5, -.2, .6)]); assert.equal(p.kind, 'precision', '横幅 0.8 m：プレシジョン'); assert.ok(Math.abs(p.z - .2) < .12, '足場の真ん中へ横に寄せる（0.35 m まで）' + p.z);
    assert.equal(go([box(2, 6, 5, .9, 1.7)]).why, 'void', '横にずれた足場へは寄せない');
    assert.equal(go([box(2, 2.3, 5)]).why, 'ledge', '立てる奥行きが無い');
    p = go([box(0, 12, 2.5, -3, 3, 4)]); assert.equal(p.kind, 'flip', '2.5 m 下の広い床：前宙で降りる ' + JSON.stringify(p.why)); assert.equal(p.y, 2.5); assert.ok(p.vy <= 7.21);
    p = go([box(0, 2.25, 3.2, -3, 3, 4), box(2.25, 12, 5)]); assert.ok(p.kind === 'tuck' && p.y === 5, '溝（下に床がある）は渡る。降りない');
    assert.equal(go([box(.2, 12, 4.2, -3, 3, 4)]).why, 'step', 'すぐ下の段は、隙間ではない');
    assert.equal(go([box(5, 12, 5)]).why, 'void', '届かない隙間は出さない'); assert.equal(go([]).why, 'void');
    assert.equal(go([box(2.25, 12, 5)], 6, { x: -3, y: 5, z: 0 }).why, 'far', '早すぎる押し'); assert.equal(go([box(2.25, 12, 5)], 4).why, 'slow');
    assert.equal(go([box(2.25, 12, 5), [-.6, -.4, -3, 3, 5, 7]]).why, 'wall', '縁の手前の壁');
    assert.equal(go([box(2.25, 12, 5), [.8, 1.6, -3, 3, 5.3, 9]]).why, 'blocked', '隙間の上の梁に体が当たる');
    p = go([box(2.25, 12, 5)], 6, { x: -.1, y: 5, z: 0 }); assert.ok(p.kind && p.land <= 4.4, '縁で押しても、ふつうのジャンプより遠くへ飛ばない ' + p.land);
    p = go([box(3.9, 12, 5)], 6, { x: -.1, y: 5, z: 0 }); assert.ok(p.kind, '縁で押せば、ふつうのジャンプの届く幅まで'); assert.equal(go([box(4.3, 12, 5)], 6, { x: -.1, y: 5, z: 0 }).why, 'void');
    assert.equal(go([box(3.9, 12, 5)]).why, 'blocked', '広い隙間を遠くから押すと出ない（頂点をふつうのジャンプより高くしない）');
    assert.deepEqual(Object.keys(GAP_LOOK.tail).sort(), Object.keys(GAP).filter(k => GAP[k].clip).sort(), '噛まれない尾は技ごとに');
  }
  // 姿勢：切の間は層を足さない。入では、並びに出てくる姿勢が全部ある
  const off = await import('../human-dodge.js?off'); assert.ok(!off.DODGE_POSES.includes('leapStride')); assert.ok(!off.DODGE_MOVES.gapStride);
  globalThis.SKY_VAULT = { gap: true, poses: true }; const on = await import('../human-dodge.js?on');
  assert.equal(on.DODGE_POSES.length, 22, 'かわし 15＋跳び箱 1＋跳び移り 6'); const known = new Set([...on.DODGE_POSES, 'parkourRoll_tuck', 'parkourLand_compress']);
  for (const k of ['gapStride', 'gapTuck', 'gapDive', 'gapPrecision', 'gapFlip']) { const keys = on.DODGE_MOVES[k]; assert.equal(keys[0][0], 0); assert.equal(keys.at(-1)[0], 1); keys.forEach(([t, n], i) => { assert.ok(known.has(n), n); if (i) assert.ok(t > keys[i - 1][0], k + ' の順'); }); }
  for (const n of on.DODGE_POSES) { const p = on.dodgePose(n); for (const h of [p.hands.right, p.hands.left, p.feet.right, p.feet.left]) assert.ok(h.every(Number.isFinite), n); }
  console.log('gap-trick ok');
})().catch(e => { console.error(e); process.exit(1); });
