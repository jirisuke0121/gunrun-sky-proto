// 犬の大跳びと返り討ち（big-leap.js、?bigLeap=1 の試作、docs/BIG_LEAP_2026-12-26.md）の決まり。ブラウザ不要。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { LEAP, arcAt, timing, poseAt, filmScale } = require('../big-leap.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); }, read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
ok('弧は、踏み切りと着く所を必ず通る（横へふくらんでも）', () => {
  const a = { sx: 0, sy: 0, sz: 0, tx: 4, ty: .35, tz: 6, arc: 1.1, bx: 1, bz: -.6 }; for (const [s, p] of [[0, [0, 0, 0]], [1, [4, .35, 6]]]) { const q = arcAt(a, s); assert.ok(Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) < 1e-9); }
  assert.ok(arcAt(a, .5).y > 1, '宙へ上がる'); assert.ok(Math.abs(arcAt(a, .5).x - 3) < 1e-9);
});
ok('技の段は順番どおりで、蹴るのは踏み切りの後', () => {
  for (const kind of ['wall', 'box', 'floor']) for (const d of kind === 'floor' ? [.14, .24] : [0, .6, 1.4, 2.6]) { const T = timing(d, kind); assert.ok(T.run >= 0 && T.touch >= T.run && T.leave >= T.touch && T.kick > T.leave && T.end > T.kick); assert.ok(kind === 'floor' || Math.max(0, d - LEAP.off0) / Math.max(1e-9, T.run) <= LEAP.speed + 1e-6 || T.run === 0, '床は走りの速さ'); assert.ok(T.kick < 1.05); }
});
ok('姿勢は戻らずに進み、当たる時に蹴りの形（.60）', () => {
  const T = timing(1.5, 'wall'), total = T.end + .4; let last = -1; for (let t = 0; t <= total + .1; t += .01) { const p = poseAt(t, T, total); assert.ok(p >= last - 1e-9 && p <= 1); last = p; } assert.ok(Math.abs(poseAt(T.kick, T, total) - .6) < 1e-9);
});
ok('遅くするのは当たりの前後だけで、ふつうの速さへ戻る', () => {
  const T = timing(1.5, 'wall'), F = LEAP.film; assert.equal(filmScale(0, T, null), F.run); assert.equal(filmScale(T.kick, T, .01), F.stopK); assert.equal(filmScale(T.kick, T, 3), 1); for (let h = 0; h < 2; h += .02) { const v = filmScale(T.kick, T, h); assert.ok(v > 0 && v <= 1); }
});
ok('赤の合図は、構えの途中から出る（見てから押す時間がある）', () => { assert.ok(LEAP.red < LEAP.crouch + LEAP.tMin, '構えの始めはオレンジ'); assert.ok(LEAP.red >= .8, '見てから壁へ走り、振り返る時間'); assert.ok(LEAP.dogMin >= 4, '犬が宙で待たない'); assert.ok(LEAP.lead > .9 && LEAP.lead <= 1, 'まっすぐ走り続けると噛まれる'); });
ok('URL を付けたときだけ動き、そのランは順位に入れない', () => {
  assert.match(read('big-leap.js'), /if \(!ON\) return;/); assert.match(read('rule-flags.js'), /'bigLeap'/); for (const f of ['index.html', 'canyon.html', 'temple.html']) assert.match(read(f), /src="\.\/big-leap\.js\?v=/); assert.match(read('home-focus.js'), /'bigLeap'/, 'ページを移っても外れない');
});
console.log(n + ' 件 合格');
