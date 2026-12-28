// 塔へ登る道（temple-ascent.js、既定・?ascent=0 で前、docs/TEMPLE_ASCENT_2026-12-28.md）：通る・?ascent=0 では動かない・登り切ったら 90 秒は輪が出ない・人の絵の位置が数のまま
const assert = require('node:assert/strict'), path = require('node:path'), { open } = require('../tools/temple/harness.cjs');
(async () => {
  let o = await open({ port: +process.env.PORT || 9031, difficulty: 'normal', query: '&ascent=0&channel=dev&paraglider=0' });
  assert.equal(await o.page.evaluate(() => !!window.skyAscent), false, '?ascent=0 では無い'); assert.equal(await o.page.evaluate(() => /asc/.test(document.body.dataset.skyHumanDodgePoses || '')), false); await o.close();
  o = await open({ port: (+process.env.PORT || 9031) + 1, difficulty: 'normal', query: '&channel=dev&paraglider=0&manualFire=1' }); await o.page.addScriptTag({ path: path.join(__dirname, '../tools/temple-ascent/ring.js') }); await o.page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
  const rows = await o.page.evaluate(() => { const g = __game, c = g.P, out = []; g.debug.renderer.render = () => {}; let q = 11; const rnd = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296); let man = null; g.debug.scene.traverse(n => { if (n.name === 'Unity challenge human') man = n; });
    for (let i = 0; i < 4; i++) { g.GAME.t = 0; g.GAME.over = false; c.life = 3; c.invuln = 0; const R = ASCENT_RING({ e: 36 + (rnd() - .5) * 2, n: 5.8, delay: () => .05 + rnd() * .35 }); let bad = 0, l = 3, bites = 0; for (let k = 0; k < 900 && !R.done; k++) { R.tick(1 / 60); g.frameOnce(1 / 60); if (man && !Number.isFinite(man.position.x + man.position.y + man.position.z)) bad++; if (c.life < l) bites++; l = c.life; } R.stop(); out.push({ done: R.done, moves: R.marks.map(m => m[0]).join(' '), bad, bites, t: R.t, barred: skyAscent.barred() }); }
    return { out, man: !!man }; });
  assert.ok(rows.man, '人の絵が見つかる'); for (const r of rows.out) { assert.equal(r.done, '三層', JSON.stringify(r)); assert.equal(r.moves, 'under speed rope catch tic'); assert.equal(r.bad, 0); assert.equal(r.bites, 0); assert.ok(r.t < 9.5); assert.equal(r.barred, true); }
  const errors = o.errors.filter(e => !/ERR_|Failed to load|403/.test(e)); assert.deepEqual(errors, []); await o.close(); console.log('塔へ登る道 合格', rows.out.map(r => r.t.toFixed(1)).join('・') + ' 秒'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
