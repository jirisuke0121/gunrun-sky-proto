// 次の夜、輸送機で次の場所へ運ばれる場面（climb-scene.js の純粋な部分）と、試作のスイッチの約束（docs/TOWN_CLIMB_2026-12-25.md）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), S = require('../climb-scene.js'), { AT, SPEED, NIGHT, state } = S;
const END = AT.veilOut[1] + 1, at = Array.from({ length: Math.round(END * 50) + 1 }, (_, i) => i / 50), all = at.map(t => [t, state(t)]);
// 始まり：港町の夕方（逃げ切った朝より後・ノーマルの夜より前）。霧は無い
{ const s = state(0); assert.deepEqual([s.stage, s.slide, s.veil, s.sky, s.rush, s.riding, s.done], [0, 0, 0, 0, 0, true, false]); assert.ok(s.p < 1 && s.p > NIGHT + .4, '夕方から始まる'); }
// 終わり：密林の夜・霧は残らない・ノーマルの始まりの深さ
{ const s = state(END); assert.deepEqual([s.stage, s.veil, s.sky, s.rush, s.riding, s.done], [1, 0, 1, 0, false, true]); assert.ok(Math.abs(s.p - NIGHT) < 1e-9); }
// 町の外を入れ替える瞬間は、霧にすっかり包まれている（前後 0.15 秒も）
for (const [t, s] of all) if (Math.abs(t - AT.swap) <= .15) assert.ok(s.veil > .999, `${t} 秒：入れ替えが見える（${s.veil.toFixed(3)}）`);
// 空の色が変わるのも、ほぼ包まれている間
for (const [t, s] of all) if (s.sky > .02 && s.sky < .98) assert.ok(s.veil > .8, `${t} 秒：空の色の変わり目が見える（霧 ${s.veil.toFixed(2)}）`);
// グラデーション：霧の前に、海 → 山のふもとの森 が機体の下を流れる時間がある（3 秒以上・120 m 以上進む）。空は夕方から暗くなり続ける
assert.ok(AT.veilIn[0] >= 3 && state(AT.veilIn[0]).slide >= 120 && state(AT.veilIn[0]).p < state(0).p - .3, '霧の前に、景色と空の移り変わりが見える');
// 入れ替えた後は、港町の遠景をもう動かさない
assert.equal(state(AT.swap + 1).slide, state(AT.swap).slide); assert.equal(state(AT.swap).slide, SPEED * AT.swap);
// 戻らない・跳ばない：空と進みは一方向、夜の進みは下がるだけ、1 コマ（0.02 秒）で 5% より大きく動かない
for (let i = 1; i < all.length; i++) { const [t, b] = all[i], a = all[i - 1][1]; assert.ok(b.stage >= a.stage && b.sky >= a.sky && b.slide >= a.slide && b.p <= a.p + 1e-12, `${t} 秒：逆もどり`); for (const k of ['veil', 'sky', 'p', 'rush']) assert.ok(Math.abs(b[k] - a[k]) < .05, `${t} 秒：${k} が跳ぶ`); }
assert.ok(AT.name >= AT.swap && AT.name < AT.veilOut[1] && AT.nameOff - AT.veilOut[1] >= 2.5, '場所の名前は、霧が晴れてから 2.5 秒以上読める');
assert.ok(AT.skipTo < AT.swap && state(AT.skipTo).veil > .8, 'とばした先も、霧の中から入れ替える');
// 逃げ切った後は、朝のまま終わる（町を昇らせない・夜へ戻さない）。ヘリの向きだけを渡す
const scene = read('climb-scene.js'); assert.ok(/start0\(\{ toward: /.test(scene) && !/C\.hold = /.test(scene), 'ヘリの場面の長さと中身は、いつもと同じ');
// 港町を離れる場面は、イージーを逃げ切った人だけ
assert.ok(/!api\.flown\(\) && clearedEasy\(\)/.test(scene));
// 試作は、普段の版に読ませない
const option = read('scenery-option.js'), index = read('index.html');
assert.ok(/if \(climb\) document\.write\(.*town-climb\.js.*climb-scene\.js/.test(option)); assert.ok(/if \(wantsClimb\) document\.write\(.*climb-route\.js/.test(option)); assert.ok(!/town-climb|climb-scene|climb-route/.test(index + read('canyon.html') + read('temple.html')), 'ページは直に読まない');
const flags = read('rule-flags.js'), [look, rule] = flags.split('const RULE'); assert.ok(/'climb',/.test(look) && !/'climbDemo'/.test(look) && /'climbDemo',/.test(rule), 'climb は見た目・climbDemo は決まりを変える側'); assert.ok(/'climb'\]/.test(read('home-focus.js')), 'マップを移っても切り替えが落ちない');
console.log('輸送機の場面：霧の中でだけ入れ替わる・戻らない・逃げ切った朝は変えない・普段の版は読まない ✓');
