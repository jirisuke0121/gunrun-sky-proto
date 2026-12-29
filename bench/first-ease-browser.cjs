// イージーで、覚えた技の所に来たら 1 回だけゆっくり（first-ease.js、docs/FIRST_NIGHT_2026-12-28.md の 13 章）。実際の時間で走らせ、時計の進みを測る。
//   node bench/first-ease-browser.cjs [--port=23991] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d, shots = arg('shots', '');
(async () => {
  const server = await serve(+arg('port', 23991)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const open = async (query, { level = 'easy', store = {}, touch = true, url = 'index.html' } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(o => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, { 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-challenge-difficulty-v1': level, ...store });
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    await p.goto(server.url + url + '?controlpick=0&hookGuide=0&guides=0&lang=ja&manualFire=1&pack=0&campRush=0&returnRush=0&loopRush=0&bigLap=0' + query);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled); await p.evaluate(() => document.getElementById('bStart').click()); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t > .1);
    await p.evaluate(() => {   // 本編のループと同じく、1 コマ 1/60 秒に skyTimeScale を掛けて進め、実時間の進みとゲームの時計の進みを数える
      window.__hold = true; const g = __game, I = __skyInternals; g.debug.renderer.render = () => {};
      window.clearZ = () => { for (const z of I.Jt) { I.ue.remove(z.m.root); if (z.pool) I.ue.remove(z.pool); } I.Jt.length = 0; I.z.spawnT = 99; };
      window.runAt = (at, keys, n, o = {}) => { clearZ(); I.z.t = Math.max(I.z.t, 5) + (o.wait ?? 3); g.placeAt(at); I.c.vel.set(...(o.vel || [0, 0, 0])); I.c.invuln = 0; for (const k in g.keys) g.keys[k] = false; for (const k of keys) g.keys[k] = true; o.foe?.();
        const out = { slow: 0, real: 0, words: '', ids: [], min: 9, pressed: 0 }; for (let i = 0; i < n; i++) { if (!o.keepZ) I.z.spawnT = 99; const a = I.ceRef(); g.frameOnce(skyTimeScale(1 / 60) / 60); const k = (I.ceRef() - a) * 60; const now = skyFirstEase.now; out.min = Math.min(out.min, k); out.real += 1 / 60;
          if (now) { out.slow += 1 / 60; out.words ||= document.querySelector('#firstEase b')?.textContent; if (!out.ids.includes(now)) out.ids.push(now); if (o.press && out.slow > .3 && !out.pressed) { out.pressed = 1; tap(); } } o.each?.(i, out); if (o.until?.()) break; }
        for (const k in g.keys) g.keys[k] = false; return { ...out, slow: +out.slow.toFixed(2), min: +out.min.toFixed(2), log: skyFirstEase.log.map(r => r.id + (r.ok ? '+' : '-')), known: { ...skyFirstEase.known }, hidden: document.getElementById('firstEase')?.hidden ?? true }; };
      window.tap = () => { for (const type of ['keydown', 'keyup']) (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true })); };   // 本物のキーの道を通す
    });
    return p; };
  const GAP = { x: -9.6, y: 8.02, z: 10.6, yaw: .1 };   // 中央屋上の西の溝の手前（練習で跳び移る所）
  const gap = (p, press) => p.evaluate(([at, press]) => runAt(at, ['KeyW'], 130, { press }), [GAP, press]);
  try {
    let p = await open('&ease=1'), r = await gap(p, false); console.log('跳び移り・押さない', JSON.stringify(r));
    assert.deepEqual(r.ids, ['gap']); assert.ok(r.min > .3 && r.min < .4, '止めずに遅くする'); assert.ok(r.slow > .3 && r.slow <= 1.25, '長さ ' + r.slow); assert.equal(r.words, '跳び移る 今、ジャンプ！'); assert.equal(r.hidden, true); assert.deepEqual(r.known, {});
    r = await gap(p, false); assert.equal(r.slow, 0, '同じランの 2 回めは、ふつうの速さ');
    await p.evaluate(() => { __skyInternals.z.t = .1; __game.frameOnce(1 / 60); }); r = await gap(p, true); console.log('次のランで押す', JSON.stringify(r)); assert.ok(r.log[0] === 'gap+' && r.known.gap === 1, '押したら、できた'); assert.ok(r.slow < .45, '押したらすぐ元の速さ');
    await p.evaluate(() => { __skyInternals.z.t = .1; __game.frameOnce(1 / 60); }); r = await gap(p, false); assert.equal(r.slow, 0, 'できた技は、次のランでもふつうの速さ');
    // かわし：後ろから来る追手。押すとかわせる
    const dodge = press => p.evaluate(press => { __skyInternals.z.t = .1; __game.frameOnce(1 / 60); const I = __skyInternals; const foe = () => { const z = new I.ri(-3, 8.02, 5.4); z.spawnT = .01; z.speedMul = 1; I.Jt.push(z); }; if (window.skyStrike) skyStrike.charges = 0; return runAt({ x: -3, y: 8.02, z: 10, yaw: 0 }, [], 260, { foe, press, until: () => skyFirstEase.log.length && !skyFirstEase.now && (skyFirstEase.log[0].ok || I.c.life < skyChallenge.maxLives(3)) }); }, press);
    r = await dodge(true); console.log('かわし', JSON.stringify(r)); assert.equal(r.ids[0], 'dodge'); assert.equal(r.words, '光った！ 今、ジャンプ！'); assert.equal(r.log[0], 'dodge+'); assert.ok(r.min > .1 && r.min < .4);
    assert.deepEqual(p.errors, []); await p.context().close();
    // 道の輪：塔の上から、輪ごとに 1 回ずつ
    p = await open('&ease=1', { touch: false }); r = await p.evaluate(() => { skyTownLine.last = -1e9; return runAt({ x: 43.4, y: 14.42, z: -8, yaw: Math.PI / 2 }, ['KeyW'], 1500, { until: () => __skyInternals.c.pos.y < -2 || skyFirstEase.log.length > 4 && __skyInternals.c.onGround && __skyInternals.c.pos.x > -12, each: (i, o) => { const r = skyTownLine.ready || skyLineMoves.ready; o.on = r ? (o.on || 0) + 1 / 60 : 0; if (o.on > .6) { tap(); o.on = -9; } } }); }); console.log('通し', JSON.stringify(r));
    assert.ok(['dive', 'far', 'aerial', 'whirl', 'bar', 'tumble', 'crane'].every(k => r.log.includes(`line:${k}+`)), '前へ倒したまま、輪が出て 0.6 秒で押すだけで、通しが最後まで決まる'); assert.equal(new Set(r.log.map(x => x.slice(0, -1))).size, r.log.length, '同じ輪は 1 回だけ'); assert.equal(r.words, '輪が出た 今、ジャンプ！'); assert.equal(await p.locator('#firstEase kbd').count(), 1); assert.deepEqual(p.errors, []); await p.context().close();
    // 出さない人：ノーマル・イージーを逃げ切った人・?ease=0・自動操作のブラウザ
    for (const [query, o] of [['&ease=1', { level: 'normal' }], ['&ease=1', { store: { 'gunrun-difficulty-clears-v1': '{"old-town":{"easy":1}}' } }], ['&ease=1', { store: { 'gunrun-difficulty-clears-v1': '{"temple":{"easy":1}}' } }], ['&ease=0', {}], ['', {}]]) { p = await open(query, o); r = await gap(p, false); assert.equal(r.slow, 0, JSON.stringify([query, o])); assert.ok(r.min > .9, 'ふつうの速さ ' + r.min); await p.context().close(); }
    console.log('first-ease: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
