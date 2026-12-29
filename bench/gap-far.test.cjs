// 広い隙間・高台の決め技の決まり（gap-trick.js の planFar・planPlunge、docs/GAP_FAR_2026-12-26.md）
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert');
(async () => {
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gapfar-')), 'gap-trick.mjs'); fs.copyFileSync(path.join(__dirname, '../gap-trick.js'), tmp); const M = await import(tmp);
  const L = { minSpeed: 4.5, lead: .38, body: .32, boost: 1.5, cap: 7.5, run: 6, jumpVel: 7.2 }, d = { x: 1, z: 0 }, at = { x: -1, y: 0, z: 0 };
  // 床の一覧 [x0, x1, 高さ]（z は無限）
  const world = floors => ({ top: (x, z, lo, hi) => { let y = null; for (const [a, b, h] of floors) if (x > a && x < b && h > lo && h <= hi && (y === null || h > y)) y = h; return y; }, free: (x, y, z, r, h) => !floors.some(([a, b, t]) => x + r > a && x - r < b && y < t - .02 && y + h > t - 30) });
  const roof = (gap, up, len = 6) => world([[-10, 0, 0], [gap, gap + len, up], [-30, 40, -8]]);
  // 広い隙間：5.5 m まで・1 m 上まで
  let p = M.planFar(roof(4.85, .6), at, d, 6, L, () => true); assert(!p.why, p.why); assert.equal(p.kind, 'swan'); assert(Math.abs(p.y - .6) < 1e-9 && p.x > 4.85 + .3); assert(p.T <= M.GAP_FAR.maxT && p.land / p.T <= 7.5 + 1e-6); assert(p.go > 0, '縁の手前まで走ってから');
  assert.equal(M.planFar(roof(5.9, 0), at, d, 6, L, () => true).why, 'void'); assert.equal(M.planFar(roof(4.5, 1.3), at, d, 6, L, () => true).why === undefined, false);
  assert.equal(M.planFar(roof(2.5, 0), at, d, 6, L, () => true).why, 'short', 'いつもの決め技の受け持ち'); assert.equal(M.planFar(roof(4.85, .6), at, d, 6, L, () => false).why, 'lonely', '追手が来られない隙間では出さない');
  assert.equal(M.planFar(roof(4.85, .6, 1.5), at, d, 6, L, () => true).why, 'ledge', '前転する床が無い');
  // 飛ぶ線：放物線が、手前と向こうの縁の上を通る
  for (let i = 0; i <= 40; i++) { const b = M.gapBody(p, i / 40), x = p.from.x + b.s; if (x > 4.85 - .3) assert(b.y >= .6 - 1e-6, `向こうの縁 ${x} ${b.y}`); if (x < 0) assert(b.y >= -1e-6); }
  // 高台：3.3 m より深く 9.5 m まで。着く所は、ふつうに走って跳んで届く所の内
  for (const h of [4, 6, 8, 9.4]) { const w = world([[-10, 0, 0], [-30, 40, -h]]), q = M.planPlunge(w, at, d, 6, L, 3.3), tn = (7.2 + Math.sqrt(7.2 ** 2 + 40 * h)) / 20; assert(!q.why, h + q.why); assert(q.land <= 6 * tn + .06); assert(q.T <= tn + 1e-6, 'ふつうに落ちるより遅くない'); assert(q.vy <= 7.21 && q.vy > 0); assert(q.out <= 7.5); assert.equal(q.kind, q.T >= M.GAP_FAR.flipT ? 'swanFlip' : 'swan'); }
  assert.equal(M.planPlunge(world([[-10, 0, 0], [-30, 40, -10.5]]), at, d, 6, L, 3.3).why, 'void'); assert.equal(M.planPlunge(world([[-10, 0, 0]]), at, d, 6, L, 3.3).why, 'void', '町の外へは飛び込まない');
  assert.equal(M.planPlunge(world([[-10, 0, 0], [4, 8, 1], [-30, 40, -8]]), at, d, 6, L, 3.3).why, 'catch', '正面につかめる物があれば、ふつうに跳ばせる');
  // 窓への飛び込み（planWindow、docs/WINDOW_TRICK_2026-12-29.md）：台の端から窓の中へ。どこから押しても弧はふつうのジャンプより高くならず、窓枠の中を通る
  { const W = { WINDOW: { minX: -14, maxX: -13, minZ: -12.9, maxZ: -11.1, minY: 4, maxY: 7.2 }, PAD: { minX: -20.6, maxX: -17.6, minZ: -12.9, maxZ: -11.1, y: 4.2 } }, w = world([[-24, -17.6, 4.2], [-14, 10, 4]]);
    for (const x of [-20.8, -19.5, -18, -17.4]) for (const z of [-12.8, -12, -11.2]) for (const deg of [-20, 0, 20]) { const a = deg * Math.PI / 180, q = M.planWindow(w, { x, y: 4.2, z }, { x: Math.cos(a), z: Math.sin(a) }, 6, L, W); assert(!q.why, `${x} ${z} ${deg} ${q.why}`); assert(q.vy <= 7.21 && q.air <= 7.5 && q.out <= 7.5 && q.go >= 0);
      for (let i = 0; i <= 40; i++) { const b = M.gapBody(q, i / 40), px = q.from.x + q.d.x * b.s, pz = q.from.z + q.d.z * b.s; if (px > -14.3 && px < -13) assert(b.y > 4.1 && b.y + 1.5 < 7.2 && pz > -12.9 + .3 && pz < -11.1 - .3, `窓枠 ${px} ${b.y} ${pz}`); } }
    assert.equal(M.planWindow(w, { x: -18, y: 4.2, z: -12 }, { x: .5, z: .87 }, 6, L, W).why, 'off'); assert.equal(M.planWindow(w, { x: -18, y: 4.2, z: -12 }, { x: .643, z: .766 }, 6, L, W).why, 'aside'); assert.equal(M.planWindow(w, { x: -18, y: 0, z: -12 }, d, 6, L, W).why, 'off'); }
  // 回りと進み：始めと終わりがつながる
  for (const k of ['swan', 'swanFlip']) { const P = M.GAP_PITCH[k]; for (let i = 1; i < P.length; i++) assert(P[i][0] > P[i - 1][0] && P[i][1] > P[i - 1][1]); assert(Math.abs(P.at(-1)[1] % (Math.PI * 2) - .2) < 1e-6); assert(M.GAP_LOOK.tail[k] > 0); }
  const flags = fs.readFileSync(path.join(__dirname, '../vault-switch.js'), 'utf8'), sw = q => { const root = { location: { search: q } }; new Function('window', flags)(root); return root.SKY_VAULT; };
  assert.equal(sw('').far, true); assert.equal(sw('?gapFar=0').far, false); assert.equal(sw('?gapTrick=0').far, false); assert.equal(sw('?vault=0').far, false);
  console.log('gap-far.test OK');
})().catch(e => { console.error(e); process.exit(1); });
