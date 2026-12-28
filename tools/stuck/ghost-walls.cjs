// 見えないのにぶつかる壁を、町ぜんたいから探す（2026-12-29、docs/TRAP_SPOTS_2026-12-29.md の 8 章）。
//   node tools/stuck/ghost-walls.cjs [出力.json] [追加のクエリ 例: &slopeSides=0]      PAGE=temple.html で寺
// 人が立てる点（経路の点）から 24 方向 × 高さ 3 つに線を出し、当たりの箱に届く長さと、描かれている面に届く長さを比べる。
// 面は「表を向いた三角形」だけを数える：裏返しの三角形は外から見えない（12/29 の坂の側面。tools/temple/ghost-check.cjs は近くに三角形があるかだけを見るので、裏返しを見つけられない）。
// 箱ごとに「当たった線のうち、面が見えない割合」を出し、3 割 5 分より多い物を見えない壁とする。それより少なくても 12 本以上あれば「面の一部」として並べる（家の 1 面だけ裏返しだと、割合は 1〜3 割にしかならない。旧市街は 0 が正しい）。戸（開く）・爆風樽などの小物（丸いので箱の角は見えない）は数えない。
const path = require('node:path'), root = path.resolve(process.env.ROOT || path.join(__dirname, '../..')), { open } = require(path.join(root, 'tools/temple/harness.cjs'));
const LIMIT = { rays: 12, share: .35, beyond: .8 };
const search = LIMIT => {
  const g = __game, I = __skyInternals, c = g.P, cam = g.debug.camera, scene = g.debug.scene;
  g.GAME.t = 60; g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.zombies.length = 0; for (let i = 0; i < 5; i++) g.frameOnce(1 / 60);
  const N = g.NAV.nodes, X = N.map(n => n.x), Z = N.map(n => n.z), lo = [Math.min(...X) - 9, Math.min(...Z) - 9], hi = [Math.max(...X) + 9, Math.max(...Z) + 9], top = Math.max(...N.map(n => n.y)) + 3, low = Math.min(...N.map(n => n.y)) - 1;
  const CELL = 2, grid = new Map(), tris = [], key = (i, j) => i * 4096 + j; scene.updateMatrixWorld(true);
  const skip = /outline|shadow|scenery|far |dawn|star|cloud|smoke|foundation|lower|town life|beam|glow|ring|marker|sky|mist|wave|pool/i;   // 遠景・光・影・飾りの線
  scene.traverseVisible(q => {
    if (!q.isMesh || q.isSkinnedMesh || q.geometry?.morphAttributes?.position || !q.layers.test(cam.layers)) return;
    const m = [].concat(q.material)[0]; if (skip.test(q.name || q.parent?.name || '') || !m || m.visible === false || m.transparent && m.opacity < .9 || m.isShaderMaterial) return;
    for (let P = q; P; P = P.parent) if (P.visible === false || P === c.mesh) return;
    const A = q.geometry.attributes.position, ix = q.geometry.index, R = q.geometry.drawRange, n = ix ? ix.count : A.count, s = Math.max(0, R.start), t = Math.min(n, s + (R.count === Infinity ? n : R.count)), W = q.matrixWorld.elements;
    const M = q.isInstancedMesh ? Array.from({ length: q.count }, (_, k) => { const a = q.instanceMatrix.array, o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let h = 0; h < 4; h++) v += W[h * 4 + j] * a[k * 16 + i * 4 + h]; o[i * 4 + j] = v; } return o; }) : [W];
    for (const e of M) for (let k = s; k + 2 < t; k += 3) {
      const v = []; for (let j = 0; j < 3; j++) { const i = ix ? ix.getX(k + j) : k + j, a = A.getX(i), b = A.getY(i), h = A.getZ(i); v.push(e[0] * a + e[4] * b + e[8] * h + e[12], e[1] * a + e[5] * b + e[9] * h + e[13], e[2] * a + e[6] * b + e[10] * h + e[14]); }
      const x0 = Math.min(v[0], v[3], v[6]), x1 = Math.max(v[0], v[3], v[6]), y0 = Math.min(v[1], v[4], v[7]), y1 = Math.max(v[1], v[4], v[7]), z0 = Math.min(v[2], v[5], v[8]), z1 = Math.max(v[2], v[5], v[8]);
      if (x1 < lo[0] || x0 > hi[0] || z1 < lo[1] || z0 > hi[1] || y1 < low || y0 > top) continue;
      const id = tris.push([v, m.side, y0, y1]) - 1;
      for (let i = Math.floor((Math.max(lo[0], x0) - lo[0]) / CELL); i <= Math.floor((Math.min(hi[0], x1) - lo[0]) / CELL); i++) for (let j = Math.floor((Math.max(lo[1], z0) - lo[1]) / CELL); j <= Math.floor((Math.min(hi[1], z1) - lo[1]) / CELL); j++) { const K = key(i, j); let Q = grid.get(K); if (!Q) grid.set(K, Q = []); Q.push(id); }
    }
  });
  const stamp = new Int32Array(tris.length); let turn = 0;
  // 水平の線が、表を向いた面に最初に当たる長さ
  const seen = (ox, oy, oz, dx, dz, max) => {
    turn++; let best = max;
    for (let s = 0; s <= max && s <= best + 1; s += .5) for (const [a, b] of [[0, 0], [dz * .3, -dx * .3], [-dz * .3, dx * .3]]) {
      const Q = grid.get(key(Math.floor((ox + dx * s + a - lo[0]) / CELL), Math.floor((oz + dz * s + b - lo[1]) / CELL))); if (!Q) continue;
      for (const id of Q) {
        if (stamp[id] === turn) continue; stamp[id] = turn; const [v, side, y0, y1] = tris[id]; if (oy < y0 || oy > y1) continue;
        const ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2], bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2], px = -dz * by, py = dz * bx - dx * bz, pz = dx * by, det = ax * px + ay * py + az * pz;
        if (side === 0 ? det <= 1e-9 : side === 1 ? det >= -1e-9 : Math.abs(det) < 1e-9) continue;
        const tx = ox - v[0], ty = oy - v[1], tz = oz - v[2], u = (tx * px + ty * py + tz * pz) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
        const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, w = (dx * qx + dz * qz) / det; if (w < -1e-6 || u + w > 1 + 1e-6) continue;
        const d = (bx * qx + by * qy + bz * qz) / det; if (d > 0 && d < best) best = d;
      }
    }
    return best;
  };
  const MAX = 7, boxes = new Map(); let rays = 0;
  for (const n of N) for (let a = 0; a < 24; a++) {
    const an = a * Math.PI / 12 + .03, dx = Math.sin(an), dz = -Math.cos(an);
    for (const h of [.6, 1.1, 1.6]) {
      rays++; const y = n.y + h, q = I.raycast(n.x, y, n.z, dx, 0, dz, MAX), b = q && (q.box || q.b); if (!b || q.t > MAX - 1 || b.type === 'door' || b.type === 'prop' || b.templeHidden || y > b.maxY - .06 || y < b.minY + .06) continue;   // 天面・底面とちょうど同じ高さの線は数えない
      let r = boxes.get(b); if (!r) boxes.set(b, r = { all: 0, ghost: 0, beyond: [], at: null }); r.all++; const d = seen(n.x, y, n.z, dx, dz, MAX);
      if (d > q.t + .35) { r.ghost++; r.beyond.push(d - q.t); r.at ||= [n.x + dx * q.t, y, n.z + dz * q.t].map(v => +v.toFixed(2)); }
    }
  }
  const list = [...boxes].map(([b, r]) => ({ box: [b.type, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ].map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(','), all: r.all, ghost: r.ghost, share: +(r.ghost / r.all).toFixed(2), beyond: +(r.beyond.sort((p, q) => p - q)[r.beyond.length >> 1] || 0).toFixed(1), at: r.at }));
  return { rays, tris: tris.length, boxes: boxes.size, ghosts: list.filter(r => r.ghost >= LIMIT.rays && r.share > LIMIT.share && r.beyond >= LIMIT.beyond).sort((p, q) => q.ghost - p.ghost), near: list.filter(r => r.ghost >= LIMIT.rays).sort((p, q) => q.ghost - p.ghost).slice(0, 40) };
};
module.exports = { open, find: page => page.evaluate(search, LIMIT), LIMIT };
if (require.main === module) (async () => {
  const [out, query = ''] = process.argv.slice(2), { page, close, errors } = await open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8876, difficulty: 'normal', viewport: { width: 640, height: 360 }, query: '&paraglider=0' + query });
  const r = await module.exports.find(page); await close(); if (out) require('node:fs').writeFileSync(out, JSON.stringify(r));
  console.log(`線 ${r.rays}・三角形 ${r.tris}・箱 ${r.boxes}　見えない壁 ${r.ghosts.length}・面の一部が見えない箱 ${r.near.length - r.ghosts.length}`); for (const g of r.near) if (!r.ghosts.some(q => q.box === g.box)) console.log(`  （一部）${g.box}　${g.ghost}/${g.all} 本 例 ${g.at}`); for (const g of r.ghosts) console.log(`  ${g.box}　${g.ghost}/${g.all} 本（奥まで ${g.beyond} m 空いて見える）例 ${g.at}`); if (errors.length) console.log(errors.slice(0, 3));
})().catch(e => { console.error(e); process.exitCode = 1; });
