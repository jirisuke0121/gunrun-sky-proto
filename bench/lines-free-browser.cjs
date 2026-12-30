// 残りの道も、指を離していて・着いて約 1 秒見てからでも、輪を見て押せば次が出る（12/30 夜、?lineFree=0 で前）：登る道・東回り・お寺の表・塔へ登る道。つながる道は line-cue、南回りは south-free、谷くぐりは valley-free
//   押さなければその床に残る・別の方へ倒した押しは、ふつうのジャンプ
const assert = require('assert'), path = require('path'), { open } = require('../tools/temple/harness.cjs'), T = f => path.join(__dirname, '../tools', f);
const run = async (page, query, files, fn) => { const o = await open({ page, port: page === 'index.html' ? 9681 : 9682, difficulty: 'normal', query: '&unlock=all&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&flingFoe=0&manualFire=1' + (page === 'index.html' ? '' : '&tv=noambush') + query, viewport: { width: 480, height: 270 } });
  try { for (const f of files) await o.page.addScriptTag({ path: T(f) }); await o.page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    await o.page.evaluate(() => { const g = __game, c = g.P, R = g.debug.renderer; R.render = R.clear = () => {}; window.alone = () => { for (const e of g.zombies) e.dead = e.remove = true; g.GAME.spawnT = g.GAME.surgeT = 1e9; c.life = 9; c.invuln = 1e9; if (g.GAME.t > 70) g.GAME.t = 65; };
      let q = 7919; window.rnd = () => (q = q * 16807 % 2147483647) / 2147483647; window.tick = () => { alone(); g.frameOnce(1 / 60); }; window.hit = () => { for (const t of ['keydown', 'keyup']) for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
      window.put = (x, y, z, yaw) => { g.GAME.t = 5; for (const k in g.keys) g.keys[k] = false; window.skySwing?.reset?.(); Object.assign(c, { state: 'normal', slideCD: 0, jumpBuf: 0, crouchPressed: false }); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); for (let i = 0; i < 3; i++) tick(); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); }; });
    const r = await o.page.evaluate(fn); assert.deepEqual(o.errors.filter(e => !/404|403|ERR_|Failed to load/.test(e)), []); return r; } finally { await o.close(); } };
const town = () => { const g = __game, c = g.P, L = skyTownLine, out = {};
  out.climb = [[9, .2], [9, .9], [.7, .9]].map(([lag, look]) => { put(9.8, 8, 0, 0); L.last = -1e9; L.climb = { go: -1e9, top: -1e9 }; L.dive = null; L.ride = false; skyLineMoves.active = skyLineMoves.queued = null; const P = EAST_LINE_RING({ x: 9.8, z: 0, lag, delay: k => k === 'dive' ? look : .2 }), [x, y, z, yaw] = P.start(); g.placeAt({ x, y, z, yaw }); while (!P.done) { P.tick(); tick(); } for (let i = 0; i < 90; i++) tick(); return P.done.replace(/ .*/, ''); });
  // 東回り：戸板で坂を降り、押さずに外周の板へ。指を離して立ち、wait 秒後に押す（way＝その時に倒している向き）
  const S = skyLapLine; out.mill = [[.9], [.4, -Math.PI / 2], [2.5]].map(([wait, way]) => { put(43, 14.4, -8.4, 0); S.last = {}; const P = LAP_RING({ x: 43, z: -8.2, lag: 9, skip: 'hane', delay: () => .1 }), [x, y, z, yaw] = P.start(); g.placeAt({ x, y, z, yaw }); let i = 0, seen = false; for (; i < 60 * 14; i++) { P.tick(); tick(); if (S.active?.id === 'tomaru') seen = true; if (seen && !S.active && c.onGround) break; } if (!seen) return 'not there'; for (const k in g.keys) g.keys[k] = false; for (let k = 0; k < wait * 60; k++) tick(); const lit = S.ready;
    if (way != null) { for (let k = 0; k < 12; k++) { c.yaw = way; g.keys.KeyW = true; tick(); } } hit(); let got = null; for (let k = 0; k < 10 && !got; k++) { tick(); got = S.active?.id || null; } g.keys.KeyW = false; return [lit, got || (c.onGround ? 'ground' : 'jump')].join(); });
  return out; };
const temple = () => { const g = __game, c = g.P, out = {}, F = skyFrontLine, ride = (lag, look) => { put(48.4, 9.2, -26.4, 0); F.last = {}; for (let i = 0; i < 40; i++) tick(); const P = FRONT_RING({ lag, err: () => 0, delay: () => P.order.length ? look : .15, x: 48.4, z: -26.4 }), [x, y, z, yaw] = P.start(); g.placeAt({ x, y, z, yaw }); while (!P.done) { P.tick(); tick(); } return P.done.replace(/ @.*/, ''); };
  out.front = [[9, .2], [9, .9], [.3, .5]].map(a => ride(...a));
  out.tower = [[9, .2], [9, .9], [.3, .4]].map(([lag, look]) => { g.GAME.t = 0; tick(); const R = ASCENT_RING({ lag, delay: () => R.marks.length ? look : .15 }); for (let k = 0; k < 60 * 26 && !R.done; k++) { R.tick(1 / 60); tick(); } R.stop(); for (let k = 0; k < 40; k++) tick(); return (R.done || '× ' + R.marks.at(-1)?.[0]).replace(/ .*/, ''); });
  return out; };
(async () => {
  const A = ['town-line/ring.js', 'town-line/east.js', 'lap/ring.js'], B = ['temple-front/ring.js', 'temple-ascent/ring.js'];
  const a = await run('index.html', '', A, town); console.log('町', JSON.stringify(a)); const b = await run('temple.html', '', B, temple); console.log('寺', JSON.stringify(b));
  const a0 = await run('index.html', '&lineFree=0', A, town); console.log('町・前', JSON.stringify(a0)); const b0 = await run('temple.html', '&lineFree=0', B, temple); console.log('寺・前', JSON.stringify(b0));
  assert.deepEqual(a.climb, ['塔の口', '塔の口', '塔の口'], '登る道'); assert.equal(a.mill[0], 'true,hane', '外周の板に止まって 0.9 秒後の押しで風車へ'); assert.ok(!/hane/.test(a.mill[1]), '別の方へ倒した押しでは出ない'); assert.ok(/^false/.test(a.mill[2]) && !/hane/.test(a.mill[2]), '待ちすぎたら消える');
  assert.deepEqual(b.front, ['終点', '終点', '終点'], 'お寺の表'); assert.deepEqual(b.tower, ['三層', '三層', '三層'], '塔へ登る道');
  assert.ok(a0.climb.every(d => d !== '塔の口') && !/hane/.test(a0.mill[0]) && b0.front[0] !== '終点' && b0.tower.every(d => d !== '三層'), '前の決まりでは切れていた');
  console.log('lines-free: ok');
})().catch(e => { console.error(e); process.exit(1); });
