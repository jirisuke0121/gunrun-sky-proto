// 壁走りで落ちない（wall-catch.js、docs/TRAP_SPOTS_2026-12-29.md 6 章）の決まり。node bench/wall-catch.test.cjs
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os');
(async () => {
  const root = path.resolve(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wall-catch-')), file = path.join(dir, 'm.mjs'); fs.copyFileSync(path.join(root, 'wall-catch.js'), file);
  const { WALL_CATCH, runDirection, softerKick } = await import(file);
  // 走る向き：壁の面の向きと直角で、左右（壁が体のどちら側か）で逆になる
  for (const n of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]) { const a = runDirection(n, 1), b = runDirection(n, -1);
    assert.ok(Math.abs(a[0] * n.x + a[1] * n.z) < 1e-9); assert.equal(Math.hypot(...a), 1); assert.ok(Math.abs(a[0] + b[0]) < 1e-9 && Math.abs(a[1] + b[1]) < 1e-9); }
  // 蹴り：着くなら何も変えない・着かないときだけ、壁から離れる分だけを弱める（壁に沿う速さは同じ）・どうしても着かないなら変えない
  let asked = 0; assert.equal(softerKick(9.3, 7, 0, 1, () => { asked++; return true; }), null); assert.equal(asked, 1);
  const soft = softerKick(9.3, 7, 0, 1, (vx, vz) => vz < 4); assert.ok(soft && soft[0] === 9.3 && soft[1] < 4 && soft[1] >= 7 * .5 - 1e-9, String(soft));
  const west = softerKick(-7, -9.3, -1, 0, vx => vx > -3); assert.ok(west && west[1] === -9.3 && west[0] > -3 && west[0] <= 0, String(west));
  assert.equal(softerKick(9.3, 7, 0, 1, () => false), null); assert.equal(softerKick(9.3, 0, 0, 1, () => false), null, '離れる速さが無ければ何もしない');
  // 弱めるだけ（強めない）・大きい順に試す
  assert.ok(WALL_CATCH.kicks.every((k, i, a) => k >= 0 && k < 1 && (!i || k < a[i - 1]))); assert.ok(WALL_CATCH.slip.every(v => v <= .16));
  assert.ok(WALL_CATCH.near <= 1.47 + 1e-9 && WALL_CATCH.far < 3.2 && WALL_CATCH.pull < 6);
  // ⑥ の広げた範囲（12/30）：前より広い・寄せ続ける距離の中・30° 外へ倒したら寄せない
  assert.ok(WALL_CATCH.wide.off > WALL_CATCH.beside.off && WALL_CATCH.wide.off < WALL_CATCH.far && WALL_CATCH.wide.out > WALL_CATCH.beside.out && WALL_CATCH.wide.out < Math.sin(30 * Math.PI / 180));
  // 差し込み口：壁走りの 1 歩（K_）は 2 つのページで同じ・寺も作り直してある
  const engine = f => fs.readFileSync(path.join(root, f), 'utf8'), call = 'window.skyWallCatch?.corner(n,r,a,e)';
  for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = engine(f); assert.equal(s.split(call).length - 1, 1, f + ' の壁走りの差し込み口'); assert.ok(/wall-catch\.js\?v=/.test(s), f + ' が wall-catch.js を読む'); }
  assert.ok(engine('wall-jump-spots.js').includes('skyWallCatch?.kick(nx, nz)')); assert.ok(engine('edge-assist.js').includes('skyWallCatch?.air('));
  // 切り替えは、遊びの決まり（RULE）
  const flags = require('../rule-flags.js'); for (const f of ['wallCatch', 'wallLeave', 'wallBrink', 'windowAim', 'wallWide']) assert.ok(flags.RULE.includes(f), f + ' は遊びの決まり（RULE）');
  fs.rmSync(dir, { recursive: true, force: true }); console.log('wall-catch: PASS');
})().catch(e => { console.error(e); process.exit(1); });
