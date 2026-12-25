// 走るだけの跳び（gap-trick.js の planRun・runArc、docs/GAP_LEAP_2026-12-24.md の 5 章）の決まり：node bench/gap-auto.test.cjs
const assert = require('node:assert/strict'), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
(async () => {
  const { GAP_RUN: R, planRun, runArc } = await import('../gap-trick.js');
  // 5.2 の表の数字
  for (const [D, vh, vy, T, top] of [[4.32, 6, 7.2, .72, 1.3], [3.5, 6, 5.83, .583, .85], [2.4, 6, 4, .4, .4], [1.5, 5, 3, .3, .225]]) { const a = runArc(D, 0, 6); near(a.vh, vh, .02, '水平 ' + D); near(a.vy, vy, .02, '上向き ' + D); near(a.T, T, .005, '時間 ' + D); near(a.vy ** 2 / 40, top, .02, '頂点 ' + D); }
  for (const dy of [-3, -1.4, 0, .5]) for (const D of [1, 2.5, 4]) { const a = runArc(D, dy, 6); near(a.vy * a.T - 10 * a.T ** 2, dy, 1e-6, '着く高さ'); near(a.vh * a.T, D, 1e-6, '着く距離'); assert.ok(a.vy <= 7.2 + 1e-9 && a.vy >= 3 - 1e-9 && a.vh <= Math.max(6, D / a.T) + 1e-9); }
  assert.equal(runArc(2, 1.4, 6), null, 'ふつうのジャンプで届かない高さ');
  // 箱の世界：x 向きに走る。縁は x=0、床の上面は y=5
  const L = { run: 6, jumpVel: 7.2, body: .32 }, box = (x0, x1, top, z0 = -3, z1 = 3, h = 1) => [x0, x1, z0, z1, top - h, top];
  const world = B => { const at = (x, z) => B.filter(b => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]); return {
    ground: (x, z, lo, hi) => at(x, z).some(b => b[5] >= lo && b[5] <= hi), tops: (x, z, lo, hi) => at(x, z).map(b => b[5]).filter(t => t >= lo && t <= hi).sort((p, q) => q - p),
    free: (x, y, z, r, h) => !B.some(b => x + r > b[0] && x - r < b[1] && z + r > b[2] && z - r < b[3] && y + h > b[4] && y < b[5]) }; };
  const go = (B, o = {}) => planRun(world([box(-8, 0, 5, -3, 3, 8), ...B]), { x: -(o.back ?? .6), y: 5, z: o.z || 0 }, o.d || { x: 1, z: 0 }, o.v ?? 6, L, R, o.block);
  let p = go([box(2, 12, 5)]); assert.ok(!p.why && p.deg === 0 && p.level); near(p.x, 3, .11, '奥行きがあれば縁から 1 m 中'); near(p.y, 5, 1e-9); assert.ok(p.low);
  p = go([box(2, 3, 5)]); near(p.x, 2.5, .12, '狭い床は真ん中'); assert.equal(go([box(2, 2.7, 5)]).why, 'ledge', '奥行き 0.9 m 未満は押した人だけ');
  assert.equal(go([]).why, 'void'); assert.equal(go([box(2, 12, 5)], { back: 2 }).why, 'far', '縁から遠い'); assert.equal(go([box(2, 12, 5)], { v: 4.6 }).why, 'slow', '歩き');
  assert.ok(!go([box(3.7, 12, 5)]).why, '3.8 m までは跳ぶ'); assert.ok(!go([box(3.7, 12, 5)]).wide);
  p = go([box(4, 12, 5)]); assert.ok(!p.why && p.wide && p.x >= 4, '幅 4 m の溝・通りも跳ぶ（12/25 その 2）'); assert.ok(go([box(4.3, 12, 5)]).why, '人の届かない幅');
  assert.ok(go([box(3.85, 12, 5, .95, 3)], { z: -.4 }).why, '広い隙間は、斜めの床へは寄せない'); assert.ok(go([box(4.6, 12, 4)]).why, '広い隙間の先の、下の床へは跳ばない');
  p = go([box(1.2, 1.9, 5), [1.9, 3, -3, 3, 5, 6]]); assert.ok(!p.why && p.y === 5 && p.x > 1.4 && p.x < 1.7, '浅くても奥が壁なら乗る'); assert.equal(go([box(1.2, 1.9, 5)]).why, 'ledge', '奥が切れていれば、浅い所へは乗らない');
  p = go([box(1.2, 1.8, 5), box(2.4, 12, 5)]); assert.ok(!p.why && p.x > 2.7, '浅い床の向こうに広い床があれば、そこへ ' + JSON.stringify(p.why || p.x));
  p = go([box(1, 12, 5), [-.2, .3, -3, 3, 7.35, 7.7]]); assert.ok(!p.why, '低い梁の下をくぐる');
  assert.equal(go([box(.35, 12, 5)]).why, 'crack', '割れ目は歩いて越える'); assert.equal(go([box(1.5, 12, 6)]).why, 'up', '上の床へは出さない'); assert.ok(!go([box(1.5, 12, 5.5)]).why);
  p = go([box(0, 12, 3, -3, 3, 2)]); assert.ok(!p.why && !p.level && p.y === 3, '下の床へ降りる'); assert.ok(!go([box(0, 12, 2, -3, 3, 1)]).why, '3 m 下'); assert.equal(go([box(0, 12, 1.8, -3, 3, 1)]).why, 'void', '3.2 m 下へは降りない');
  p = go([box(2, 12, 5), box(0, 12, 3, -3, 3, 2)]); assert.equal(p.y, 5, '下に床があっても、同じ高さの向こう岸が先');
  p = go([box(1.8, 12, 5, .9, 3)]); assert.ok(!p.why && p.deg > 0 && p.deg <= 30 && p.z > .9, '横にずれた床へは 30° まで寄せる ' + JSON.stringify(p.why || p.deg)); assert.ok(go([box(1.8, 12, 5, 2.6, 3)]).why, '30° より外へは寄せない');
  assert.ok(go([box(.8, 3, 3, .9, 3, 2)]).why, '下の床へは 15° まで');
  assert.ok(go([box(2, 12, 5), [.8, 1.6, -3, 3, 5.4, 9]]).why, '道の途中に壁'); assert.equal(go([box(2, 12, 5)], { block: () => 'rope' }).why, 'rope', '仕掛けが道の上');
  p = go([box(2, 12, 5)], { block: q => q.deg === 0 ? 'bar' : null }); assert.ok(p.deg !== 0, '仕掛けを避けて隣の向き');
  // 12/25 床の高さをたどる：下り・上りの階段（段 0.35 m・奥行き 0.45 m）と坂は縁ではない。階段を下りる間は、体が 1〜2 段高い所にいる
  const stairs = k => Array.from({ length: 14 }, (_, i) => box(i * .45, (i + 1) * .45, 5 + k * .35 * (i + 1), -3, 3, 9)), end = k => box(6.3, 20, 5 + k * .35 * 14, -3, 3, 9);
  for (const k of [-1, 1]) for (let x = -.6; x < 5; x += .13) for (const lift of [0, .35, .6]) { const y = 5 + k * .35 * Math.max(0, Math.floor(x / .45) + 1); assert.equal(planRun(world([box(-8, 0, 5, -3, 3, 8), ...stairs(k), end(k)]), { x, y: k < 0 ? y + lift : y, z: 0 }, { x: 1, z: 0 }, 6, L).why, 'far', `階段 ${k} ${x.toFixed(2)}`); }
  // 縁に沿って走る（まっすぐ先は床が続く）：斜め横の足場へ跳び出さない。体の幅に床が掛かっていれば、中心が外れても縁ではない
  const strip = [[-8, 12, -3, 0, -3, 5], [-8, 12, 2, 6, -3, 5]]; for (const z of [-.3, -.05, .2]) assert.equal(planRun(world(strip), { x: 0, y: 5, z }, { x: 1, z: 0 }, 6, L).why, 'far', '縁に沿って走る ' + z);
  assert.ok(!planRun(world(strip), { x: 0, y: 5, z: -.4 }, { x: .6, z: .8 }, 6, L).why, '縁へ向かえば跳ぶ');
  // スイッチ：12/25 から既定・?gapAuto=0 で前・vault とは別・前の自動ジャンプの切り替え（?autoJump=）を書いた URL は前の作り
  const load = async (search, tag) => { const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../vault-switch.js'), 'utf8'), w = { location: { search } }; new Function('window', 'URLSearchParams', src)(w, URLSearchParams); return w.SKY_VAULT; };
  assert.equal((await load('')).auto, true); assert.equal((await load('?gapAuto=0')).auto, false); assert.equal((await load('?autoJump=0')).auto, false); assert.equal((await load('?autoJump=1')).auto, false); assert.equal((await load('?autoJump=0&gapAuto=1')).auto, true); assert.equal((await load('?gapAuto=1')).auto, true); assert.equal((await load('?gapAuto=1&vault=0')).auto, true); assert.equal((await load('?vault=0')).auto, true);
  console.log('gap-auto ok');
})().catch(e => { console.error(e); process.exit(1); });
