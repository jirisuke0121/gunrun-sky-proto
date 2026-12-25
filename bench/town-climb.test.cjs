// 町が昇る場面（climb-scene.js の純粋な部分）と、試作のスイッチの約束（docs/TOWN_CLIMB_2026-12-25.md）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), S = require('../climb-scene.js'), { AT, LEN, NIGHT, state } = S;
const at = Array.from({ length: Math.round(LEN * 50) + 1 }, (_, i) => i / 50), all = at.map(t => [t, state(t)]);
// 始まり：今の場面のまま（景色・雲・カメラに触らない）
for (const [t, s] of all) if (t < 2) assert.deepEqual([s.stage, s.paint, s.sky, s.p, Math.abs(s.lift), s.floor, s.pull, s.thick, s.rush], [0, 0, 0, 1, 0, 0, 0, 0, 0], `${t} 秒：まだ何も変えない`);
// 終わり：昇った先の景色がそのまま・雲は残らない・夜はノーマルの始まりの深さ
{ const s = state(LEN); assert.deepEqual([s.stage, s.paint, s.sky, s.floor, s.thick, s.rush, s.near], [1, 1, 1, 0, 0, 0, 1]); assert.ok(Math.abs(s.p - NIGHT) < 1e-9 && s.lift === 0 && s.above < -.4); }
// 町の外を入れ替える瞬間は、雲にすっかり包まれている（前後 0.3 秒も）
for (const [t, s] of all) if (Math.abs(t - AT.swap) <= .3) assert.ok(s.below < -.45 && s.above > 1.2 && s.floor > .99, `${t} 秒：入れ替えが見える（${s.below.toFixed(2)}, ${s.above.toFixed(2)}, ${s.floor.toFixed(2)}）`);
assert.ok(state(AT.swap - 1e-6).lift < -150, '入れ替える前に、海は十分に下へ離れている');
// 空の色が変わるのも、包まれている間
for (const [t, s] of all) if (s.sky > .001 && s.sky < .999) assert.ok(s.below < -.35 && s.above > 1.2, `${t} 秒：空の色の変わり目が見える`);
// 戻らない・跳ばない：塗りと空は進むだけ、夜の進みは下がるだけ、1 コマ（0.02 秒）で 4% より大きく動かない
for (let i = 1; i < all.length; i++) { const [t, b] = all[i], a = all[i - 1][1]; assert.ok(b.paint >= a.paint && b.sky >= a.sky && b.p <= a.p, `${t} 秒：逆もどり`); for (const k of ['paint', 'sky', 'p', 'floor', 'pull', 'thick', 'rush', 'near']) assert.ok(Math.abs(b[k] - a[k]) < .05, `${t} 秒：${k} が跳ぶ`); }
assert.ok(AT.name > AT.open[1] - .2 && LEN - AT.name >= 2.5, '場所の名前は、晴れてから 2.5 秒以上読める');
// 試作は、普段の版に読ませない
const option = read('scenery-option.js'), index = read('index.html');
assert.ok(/if \(climb\) document\.write\(.*town-climb\.js.*climb-scene\.js/.test(option)); assert.ok(!/town-climb|climb-scene/.test(index + read('canyon.html') + read('temple.html')), 'ページは直に読まない');
const flags = read('rule-flags.js'), [look, rule] = flags.split('const RULE'); assert.ok(/'climb',/.test(look) && !/'climbDemo'/.test(look) && /'climbDemo',/.test(rule), 'climb は見た目・climbDemo は決まりを変える側'); assert.ok(/'climb'\]/.test(read('home-focus.js')), 'マップを移っても切り替えが落ちない');
console.log('町が昇る場面：包まれている間だけ入れ替わる・戻らない・普段の版は読まない ✓');
