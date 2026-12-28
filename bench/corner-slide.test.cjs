// 角をかすめたら横へ抜ける（corner-slide.js）の決まり。node bench/corner-slide.test.cjs
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert/strict');
const load = search => { const w = { location: { search }, URLSearchParams }; w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '../corner-slide.js'), 'utf8'), w); return w.skyCorner; };
const R = .32, DT = 1 / 60, G = 1e-4;
// 箱の並びの中を、本編と同じ順（x → z の当たり → D_ の浅い重なり → この部品）で 1 コマずつ走らせる
function run({ boxes, floor = () => true, at, v, sec = .5, state = 'normal', ground = true, api = load('') }) {
  const c = { pos: { x: at[0], y: 0, z: at[1] }, vel: { x: v[0], y: 0, z: v[1] }, r: R, h: 1.75, onGround: ground, state };
  const hits = (x, z, b) => x - R < b[2] && x + R > b[0] && z - R < b[3] && z + R > b[1], free = (x, y, z) => !boxes.some(b => hits(x, z, b));
  const move = (n, dx, dy, dz) => { const r = { hitX: false, hitZ: false }; n.pos.x += dx; if (dx) for (const b of boxes) if (hits(n.pos.x, n.pos.z, b)) { n.pos.x = dx > 0 ? b[0] - R - G : b[2] + R + G; r.hitX = true; } n.pos.z += dz; if (dz) for (const b of boxes) if (hits(n.pos.x, n.pos.z, b)) { n.pos.z = dz > 0 ? b[1] - R - G : b[3] + R + G; r.hitZ = true; } return r; };
  let slow = 0, jump = 0; const want = [...v];
  for (let i = 0; i < sec / DT; i++) { c.vel.x = want[0]; c.vel.z = want[1]; const x0 = c.pos.x, z0 = c.pos.z, dx = c.vel.x * DT, dz = c.vel.z * DT, hit = move(c, dx, 0, dz);
    if (hit.hitX || hit.hitZ) { const alongZ = hit.hitZ && !hit.hitX && Math.abs(dz) > Math.abs(dx) * 1.5, alongX = hit.hitX && !hit.hitZ && Math.abs(dx) > Math.abs(dz) * 1.5; if ((alongZ || alongX) && api.on) api.slide(hit, alongZ, dx, dz, c, move, free, floor); }
    if (hit.hitX) c.vel.x = 0; if (hit.hitZ) c.vel.z = 0; if (Math.hypot(c.vel.x, c.vel.z) < 2) slow++; jump = Math.max(jump, Math.hypot(c.pos.x - x0, c.pos.z - z0)); }
  return { x: c.pos.x, z: c.pos.z, slow, jump, count: api.count };
}
const wall = [[0, 0, 4, .5]];   // x 0〜4 の壁。南（z<0）から北（+z）へ走る
let r = run({ boxes: wall, at: [-.02, -1.5], v: [0, 6] }); assert.ok(r.z > 1.2 && r.slow === 0, '重なり 0.30 m：止まらずに抜ける'); assert.ok(r.jump <= 6 * DT * 1.5, '1 コマで横へ飛ばない');
r = run({ boxes: wall, at: [.07, -1.5], v: [0, 6] }); assert.ok(r.z > 1.0 && r.slow === 0, '重なり 0.39 m：抜ける');
r = run({ boxes: wall, at: [.2, -1.5], v: [0, 6] }); assert.ok(r.z < 0 && r.count === 0, '重なり 0.52 m（正面からぶつかった）：今までどおり止まる');
r = run({ boxes: wall, at: [2, -1.5], v: [0, 6] }); assert.ok(r.z < 0, '壁の真ん中：止まる');
r = run({ boxes: wall, at: [-.02, -1.5], v: [0, 6], floor: x => x > -.1 }); assert.ok(r.z < 0 && r.count === 0, '横に床が無い：滑らない（落とさない）');
r = run({ boxes: [...wall, [-1, -1, -.4, .5]], at: [-.02, -1.5], v: [0, 6] }); assert.ok(r.z < 0 && r.count === 0, '横に体の入る幅が無い：滑らない');
r = run({ boxes: wall, at: [-.02, -1.5], v: [0, 6], ground: false }); assert.equal(r.count, 0, '宙では働かない（縁をつかむ跳びを逃がさない）');
r = run({ boxes: wall, at: [-.02, -1.5], v: [0, 6], state: 'ledge' }); assert.equal(r.count, 0, 'よじ登りの間は働かない');
r = run({ boxes: wall, at: [-.25, -1.5], v: [2.6, 5.4] }); assert.equal(r.count, 0, '右前へ倒している人を、左の角の外へ引き戻さない');
r = run({ boxes: [[0, 0, .3, .3]], at: [.4, -1.5], v: [0, 6] }); assert.ok(r.z > 1.2 && r.x > .6, '細い柱：近い側へ抜ける');
r = run({ boxes: [[0, 0, .5, 4]], at: [-1.5, -.02], v: [6, 0] }); assert.ok(r.x > 1.0 && r.slow === 0, 'x の向きでも同じ');
r = run({ boxes: wall, at: [-.02, -1.5], v: [0, 6], api: load('?cornerSlide=0') }); assert.ok(r.z < 0, '?cornerSlide=0 で前');
console.log('corner-slide ok');
