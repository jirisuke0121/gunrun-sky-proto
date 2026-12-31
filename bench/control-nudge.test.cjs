// 操作に迷っている人への合図の決まり（control-nudge.js、docs/CONTROL_NUDGE_2026-12-30.md）。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.resolve(__dirname, '..');
const { CFG, climbable, choose, pickWay } = require('../control-nudge.js'), H = [.45, 1.1, 1.7, 2.3, 3.1];
assert.equal(climbable([true, false, false, false, false], H), true, '腰の高さの段');
assert.equal(climbable([true, true, true, true, false], H), true, '3.1 m で抜ける段');
assert.equal(climbable([true, true, true, true, true], H), false, '高い壁では「跳べ」と出さない');
assert.equal(climbable([false, false, false, false, false], H), false, '何も無い所');
const s = { still: 0, near: 99, steering: false, blocked: 0, taught: false }, on = o => choose({ ...s, ...o }, o.known || {});
assert.equal(on({ still: 2, near: 5 }), 'run'); assert.equal(on({ still: 2, near: 20 }), null, '追手が遠ければ、立っていてよい');
assert.equal(on({ still: 1.5, near: 3 }), null); assert.equal(on({ still: 2, near: 3, steering: true }), null);
assert.equal(on({ blocked: .5 }), 'jump'); assert.equal(on({ blocked: .5, known: { jumps: CFG.jumps } }), null, '3 回跳べたら出さない');
assert.equal(on({ taught: true }), 'dodge'); assert.equal(on({ taught: true, known: { parry: 1 } }), null, '1 回かわせたら出さない');
assert.equal(on({ still: 2, near: 3, taught: true }), 'run', '止まっている人には、走るのが先');
// 行き止まりの矢印（12/31、docs/CONFUSING_SIX_2026-12-31.md）：いちばん開いた方へ。追手の居る方は選ばない。同じくらい開いていれば、倒している側へ
const W = (dx, dz, l) => ({ dx, dz, l }); assert.deepEqual(pickWay([W(1, 0, 9), W(-1, 0, 4)]), W(1, 0, 9)); assert.deepEqual(pickWay([W(1, 0, 9), W(-1, 0, 6)], null, { x: 1, z: 0 }), W(-1, 0, 6)); assert.deepEqual(pickWay([W(0, 1, 9), W(0, -1, 9)], { x: 0, z: -1 }), W(0, -1, 9)); assert.equal(pickWay([]), null);
for (const page of ['index.html', 'canyon.html', 'temple.html']) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.ok(!html.includes('ControlLeft'), page + '：左 Ctrl は使わない（Ctrl+W でタブが閉じる）');
  assert.equal(html.split('skyControlNudge?.hookMiss()').length, 2, page); assert.match(html, /control-nudge\.js\?v=/);
}
assert.ok(!fs.readFileSync(path.join(root, 'player-clarity.js'), 'utf8').includes('今だ！'), '緊急退避の名前は変えない');
console.log('PASS control-nudge');
