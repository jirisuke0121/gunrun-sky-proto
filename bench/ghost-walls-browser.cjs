// 見えないのにぶつかる壁が無いこと（docs/TRAP_SPOTS_2026-12-29.md の 8 章）。旧市街の東西の坂は、側面の三角形が裏返しで、屋根の下が空いて見えるのに何も無い所でぶつかっていた。
//   node bench/ghost-walls-browser.cjs            （町ぜんたいを、人が立てる点から 24 方向 × 高さ 3 つで照合する。道具が見つけられるかは、坂の下をくぐる門を開ける前（?ways=0）の、裏返しの側面で確かめる）
const assert = require('node:assert/strict'), { open, find } = require('../tools/stuck/ghost-walls.cjs');
(async () => {
  const run = async query => { const w = await open({ page: 'index.html', port: +process.env.PORT || 8876, difficulty: 'normal', viewport: { width: 640, height: 360 }, query: '&paraglider=0' + query }); try { const r = await find(w.page); assert.deepEqual(w.errors, []); return r; } finally { await w.close(); } };
  const now = await run(''); console.log(`線 ${now.rays}・三角形 ${now.tris}・箱 ${now.boxes}・見えない壁 ${now.ghosts.length}`);
  assert.ok(now.rays > 2e5 && now.tris > 2e4 && now.boxes > 300, '照合する物が足りない');
  assert.deepEqual(now.ghosts, [], '見えないのにぶつかる壁がある');
  assert.deepEqual(now.near, [], '面が 1 つだけ裏返しの箱がある（ふつうの箱は、面が見えない線が 4 本まで）');
  const before = await run('&slopeSides=0&ways=0'); assert.ok(before.ghosts.length >= 15, '直す前の坂の側面を見つけられない ' + before.ghosts.length); console.log(`PASS ghost-walls（?slopeSides=0&ways=0 では ${before.ghosts.length} 個）`);
})().catch(e => { console.error(e); process.exitCode = 1; });
