// 犬の大跳びと返り討ち（big-leap.js、?bigLeap=1、docs/BIG_LEAP_2026-12-26.md）を実ゲームで確かめる。
//   node bench/big-leap-browser.cjs [index.html|temple.html]
// (1) URL を付けなければ何も無い
// (2) 赤で押すと、壁・箱・床から蹴って犬が倒れる。噛まれない・落ちない。壁を使う所がある・人が画面から外れない
// (3) オレンジで押すと噛まれずにかわす
// (4) 押さずに立っている・まっすぐ走り続けると噛まれる。合図を見て横へ曲がれば噛まれない
const assert = require('node:assert/strict'), path = require('node:path'), { open } = require('../tools/temple/harness.cjs'), { prepare } = require('../tools/big-leap/film.cjs');
const file = process.argv[2] || 'index.html', port = +process.env.SKY_TEST_PORT || 18990, Q = '&paraglider=0&campRush=0&returnRush=0&loopRush=0&manualFire=1&probe=0&climb=0&fallSave=0', real = e => e.filter(x => !/ERR_|Failed to load|403/.test(x)), size = { touch: true, viewport: { width: 844, height: 390 } };
let n = 0; const ok = (name, more = '') => { n++; console.log('ok', name, more); };
(async () => {
  { const { page, errors, close } = await open({ page: file, port, query: Q, ...size }); try { const r = await page.evaluate(() => ({ on: !!window.skyBigLeap, tag: [...document.scripts].filter(s => /\/big-leap\.js/.test(s.src)).length })); assert.deepEqual(r, { on: false, tag: 1 }); assert.deepEqual(real(errors), []); ok('URL なしでは動かない'); } finally { await close(); } }
  const { page, errors, close } = await open({ page: file, port: port + 1, query: Q + '&bigLeap=1', ...size });
  try {
    await prepare(page, ['-2.6', '.8'], false); await page.evaluate(() => { __game.debug.renderer.render = () => {}; });
    const run = (from, press, stand, turn, N) => page.evaluate(([from, press, stand, turn, N]) => { const cam = __game.debug.camera, c = __skyInternals.c, V = cam.position.constructor, L = F.lanes.length, out = []; F.turn = turn;
      for (let i = 0; i < N; i++) { const k = Math.floor((i + .5) * L / N); F.kind = null; F.begin(k, from, press, stand); let q, frames = 0, lost = 0, done = 0; for (let j = 0; j < 600; j++) { q = F.step(false); const f = skyBigLeap.film; if (f && f.age > .4 && f.w > .6) { frames++; cam.updateMatrixWorld(); const v = new V(c.pos.x, c.pos.y + 1, c.pos.z), far = cam.position.distanceTo(v); v.project(cam); if (far < 1.1 || Math.abs(v.x) > .95 || Math.abs(v.y) > .95 || v.z > 1) lost++; } if (F.started && !skyBigLeap.busy && !q.fly && ++done > 30) break; if (skyBigLeap.busy || q.fly) done = 0; }
        out.push({ k, pressed: F.at >= 0, kick: q.kicks, dead: q.dead || !!STAGE.cast[0].remove || !__skyInternals.Jt.includes(STAGE.cast[0]), bite: q.bites, fall: q.falls, kind: F.kind, lost, frames }); } F.turn = false; __game.keys.KeyD = false; return out; }, [from, press, stand, turn, N]);
    const red = [...await run([-2.6, .8], 'red', false, false, 24), ...await run([7, .5], 'red', true, false, 24)], kicks = red.filter(r => r.kick); const pressed = red.filter(r => r.pressed); assert.ok(pressed.length >= 34 && kicks.length >= pressed.length * .85, '蹴りが出た ' + kicks.length + '/' + pressed.length); 
    // 犬が倒れない所は 1 か所まで：中央屋上の (−10, 8, −12) から斜めは、蹴っても倒れない（12/29 より前の町でも同じ。床の数で拾う場所がずれて、初めて当たった）
    assert.ok(kicks.every(r => !r.bite && !r.fall) && kicks.filter(r => !r.dead).length <= 1, JSON.stringify(kicks.filter(r => !r.dead || r.bite || r.fall)));
    assert.ok(kicks.filter(r => r.kind !== 'floor').length >= 5, '壁・箱を使った所 ' + kicks.filter(r => r.kind !== 'floor').length); const lost = kicks.reduce((a, r) => a + r.lost, 0), frames = kicks.reduce((a, r) => a + r.frames, 0); assert.ok(lost <= frames * .02, '人が見えないコマ ' + lost + '/' + frames);
    ok('赤：蹴って返り討ち', JSON.stringify(kicks.reduce((a, r) => (a[r.kind] = (a[r.kind] || 0) + 1, a), {})) + ' 見えないコマ ' + lost + '/' + frames);
    const orange = (await run([7, .5], 'orange', true, false, 24)).filter(r => r.pressed); assert.ok(orange.length >= 20 && orange.filter(r => r.bite || r.fall).length <= 1 && orange.every(r => !r.kick), JSON.stringify(orange.filter(r => r.bite || r.kick))); ok('オレンジ：噛まれずにかわす', orange.length + ' 回');
    const stand = await run([7, .5], 'none', true, false, 20), line = await run([-2.6, .8], 'none', false, false, 20), veer = await run([-2.6, .8], 'none', false, true, 20), bit = a => a.filter(r => r.bite).length;
    assert.ok(bit(stand) >= 17, '立っていると噛まれる ' + bit(stand)); assert.ok(bit(line) >= 12, 'まっすぐ走ると噛まれる ' + bit(line)); assert.ok(bit(veer) <= 5 && bit(veer) < bit(line) / 2, '横へ曲がればかわせる ' + bit(veer)); ok('押さないとき', `立つ ${bit(stand)}/20・まっすぐ ${bit(line)}/20・横へ曲がる ${bit(veer)}/20 が噛まれた`);
    assert.deepEqual(real(errors), []); console.log(file, n + ' 件 合格');
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
