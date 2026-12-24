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
  // 姿勢：切の間は層を足さない。入では、並びに出てくる姿勢が全部ある
  const off = await import('../human-dodge.js?off'); assert.ok(!off.DODGE_POSES.includes('leapStride')); assert.ok(!off.DODGE_MOVES.gapStride);
  globalThis.SKY_VAULT = { gap: true, poses: true }; const on = await import('../human-dodge.js?on');
  assert.equal(on.DODGE_POSES.length, 22, 'かわし 15＋跳び箱 1＋跳び移り 6'); const known = new Set([...on.DODGE_POSES, 'parkourRoll_tuck', 'parkourLand_compress']);
  for (const k of ['gapStride', 'gapTuck', 'gapDive', 'gapPrecision', 'gapFlip']) { const keys = on.DODGE_MOVES[k]; assert.equal(keys[0][0], 0); assert.equal(keys.at(-1)[0], 1); keys.forEach(([t, n], i) => { assert.ok(known.has(n), n); if (i) assert.ok(t > keys[i - 1][0], k + ' の順'); }); }
  for (const n of on.DODGE_POSES) { const p = on.dodgePose(n); for (const h of [p.hands.right, p.hands.left, p.feet.right, p.feet.left]) assert.ok(h.every(Number.isFinite), n); }
  console.log('gap-trick ok');
})().catch(e => { console.error(e); process.exit(1); });
