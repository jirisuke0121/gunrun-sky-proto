// 道の技は 1 つずつ独立（12/30、本人「あくまでも一つ一つの決め技としてね流れであって、全自動にならないように注意」）
//   押さなければ、次の技へは進まない。その技だけで床に着いて、操作が戻る。
const test = require('node:test'), assert = require('node:assert'), S = require('../south-line.js'), F = require('../temple-front.js'), E = require('../east-line.js'), fs = require('node:fs'), path = require('node:path');
const at = v => ({ x: v[0], y: v[1], z: v[2] }), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const next = { south: id => { const O = S.ORDER; return O[O.indexOf(id) + 1]; } };
const LINES = [
  ['南回り', S, { fuchi: [-4, 8, 13], himo: [-23, 4.6, 16], kata: [-55, 4.4, 16], tobikomi: [-55.6, 12.4, 13], tsuri: [-65.8, 4.4, 1], ageru: [-65.5, 5.4, -4.75], tsuna: S.HOIST.deck }, S.ORDER],
  ['お寺の表', F, { sugi: [48, 9.2, -22.5], tobu: F.onTree(13, .3), take: [47, 4.1, 15], hajiku: F.hang(F.BAMBOO.tied), hanasu: F.hang(F.BAMBOO.let), noru: [28, 0, 19.4], nori: F.onDrum(0), mon: F.onDrum(9) }, [...F.ORDER, ...Object.values(F.NEXT)]],
  ['東回り', E, { ita: [43.2, 14.4, -12], hane: [60.7, 3.6, -9], oku: E.hang(E.MILL.let) }, E.ORDER] ];
for (const [name, L, starts, tricks] of LINES) test(name + '：押さなければ、次の技は始まらず、床に着いて操作が戻る', () => {
  for (const id in starts) { let p = L.plan(id, at(starts[id])), sec = p.T; const way = [id];
    for (let n = 0; n < 4 && !p.land && !p.out; n++) { const to = p.calm || p.then; assert.ok(to, `${id}：終わりが無い`); assert.ok(!tricks.includes(to), `${way.join('→')} の後に、押していないのに ${to} が始まる`); p = L.plan(to, at(p.at(p.T - 1e-6))); way.push(to); sec += p.T; }
    assert.ok(p.land || p.out, way.join('→') + '：操作が戻らない'); assert.ok(sec < 5.2, `${way.join('→')} ${sec.toFixed(1)} 秒`); } });
test('荷揚げは鐘楼の足場に立って終わる・風車は外周の板からも始められる・太鼓は庭からも乗れる', () => {
  const a = S.plan('ageru', at([-65.5, 5.4, -4.75])); assert.deepEqual(a.at(a.T), S.HOIST.deck); assert.ok(a.land && !a.then); const Z = S.MOVES.tsuna.solo; assert.ok(Z && S.HOIST.deck[0] > Z[0] && S.HOIST.deck[0] < Z[2]);
  const h = E.plan('hane', at([60.7, 3.6, -9])); assert.ok(h.low && E.MOVES.hane.solo.length); const b = h.at(h.jump); assert.ok(Math.hypot(...b.map((v, i) => v - E.hang(E.MILL.low, 0)[i])) < .05);
  assert.ok(F.MOVES.noru.solo.length === 2 && F.plan('noru', at([28, 0, 19.4])).then === 'tatsu' && F.plan('tatsu', at(F.onDrum(0))).then === 'oriru'); const low = F.plan('hanasu', at(F.hang(F.BAMBOO.let)), 20, true, true); assert.ok(low.land && Math.abs(low.at(low.T)[1]) < .01); });
test('普段の版：=0 で前に戻せる・使った技ごとに休む・南と東は同じ口を分け合う', () => {
  for (const [f, q] of [['south-line.js', 'south'], ['temple-front.js', 'front'], ['line-kit.js', 'eastlap']]) { const t = read(f); assert.match(t, new RegExp(`get\\('${q}'\\) !== '0'`)); assert.match(read('rule-flags.js'), new RegExp(`'${q}',`)); assert.match(t, /used\[id\]/); }
  assert.match(read('line-kit.js'), /S\.cue\(\) \|\| T\.cue\(\)/); for (const f of ['index.html', 'temple.html']) assert.match(read(f), /prop-merge\.js/); });
