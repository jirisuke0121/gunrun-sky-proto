// 跳び移りの見せ方・設定・本番中の 1 行（gap-show.js・entry-flow.js、docs/GAP_LEAP_2026-12-24.md の STEP 5）：node bench/gap-show-browser.cjs
//   (1) 跳ぶ前に、着く床の縁が光る・着いたら消える・今押せば決め技の間だけ、踏み切る縁が光る   (2) ?gapShow=0 では光らない・同じ所へ同じ跳び方で着く（見た目だけ）
//   (3) 操作設定の「自動で跳び移る」を切ると、縁で止まる・覚える・入れると跳ぶ   (4) 決め技を続けると、技の連続に数える（音が上がる）・走るだけの跳びは数えない
//   (5) 既定（12/25 から）では、何も付けなくても有る・?gapAuto=0 では、走るだけの跳びの部品も設定の項目も無い
//       ?gapAuto=0（決め技だけ入）では、足元の輪と踏み切る縁の光だけ出る・設定の項目と着く床の光は無い・初めて光っても新しいシェーダーを作らない・縁の 3 m 手前から見える（12/25）
//   (6) ?gapShow=0・?gapTrick=0 では何も出ない・光の有無で跳び方は同じ
const { open } = require('../tools/temple/harness.cjs'), path = require('node:path'), assert = require('node:assert/strict'), spots = require('../tools/gap/spots.json'), runner = path.join(__dirname, '../tools/vault/runner.js');
const run = (page, s, late) => page.evaluate(([s, late]) => { const g = __game, c = g.P, A = window.skyGapAuto, W = window.skyGapShow, d = s.dir, edge = s.take + s.edge, st = { ...g.stats };
  VAULT.start({ from: s.from, dir: d, edge, sec: 9 }, { press: -1, fast: true }); A?.reset(); window.skyFlow.reset(); const out = { before: 0, take: 0, after: null, path: [] }; let took = -1, land = -1;
  for (let k = 0; k < 190; k++) { if (took >= 0 && late && k === took + 5) c.jumpBuf = .15; VAULT.one(false); W?.frame(1 / 60);
    const n = (g.stats.gapAuto || 0) - (st.gapAuto || 0); if (took < 0 && !n && c.onGround) { out.before = Math.max(out.before, W?.landing || 0); out.take = Math.max(out.take, W?.takeoff || 0); } if (took < 0 && n) took = k;
    if (took >= 0 && land < 0) { out.path.push(+c.pos.x.toFixed(4), +c.pos.y.toFixed(4), +c.pos.z.toFixed(4)); if (k > took + 3 && c.onGround && c.state === 'normal') { land = k; out.chain = skyFlow.state.chain; for (let j = 0; j < 20; j++) W?.frame(1 / 60 * (A.plan || A.next ? 0 : 1)); out.after = A.next ? 0 : W?.landing || 0; break; } } }
  const e = n => (g.stats[n] || 0) - (st[n] || 0); return Object.assign(out, { autos: e('gapAuto'), jumps: e('jumps'), tricks: e('gapTricks'), falls: e('falls'), gone: (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1] - edge }); }, [s, late]);
const phone = { touch: true, viewport: { width: 844, height: 390 } };
(async () => {
  const bad = [], keep = e => bad.push(...e.filter(x => !/ERR_|Failed to load|403/.test(x))); let a, b;
  { const { page, errors, close } = await open({ page: 'index.html', port: 8961, difficulty: 'normal', query: '&paraglider=0&gapAuto=1&gapTrick=1&campRush=0', ...phone }); await page.addScriptTag({ path: runner }); const s = spots.tuck;
    a = await run(page, s); assert.ok(a.autos === 1 && a.falls === 0, JSON.stringify(a)); assert.ok(a.before > .5, '(1) 跳ぶ前に着く縁が光る ' + a.before); assert.ok(a.take > .5, '(1) 押せる間、踏み切る縁が光る ' + a.take); assert.equal(a.after, 0, '(1) 着いたら消える'); assert.equal(a.chain, 0, '(4) 走るだけの跳びは連続に数えない');
    const t = await run(page, s, true); assert.ok(t.tricks === 1 && t.chain === 1, '(4) 決め技は連続に数える ' + JSON.stringify([t.tricks, t.chain]));
    const set = v => page.evaluate(v => { const i = document.getElementById('autoLeapToggle'); if (i.checked !== v) i.click(); return [i.checked, skyGapAuto.on, localStorage.getItem('gunrun-auto-leap-v1'), !!i.closest('.pause-pane, [data-pane], section'), document.getElementById('autoLeapOption').hidden]; }, v);
    let r = await set(false); assert.deepEqual([r[0], r[1], r[2], r[4]], [false, false, '0', false], '(3) 切る ' + r); r = await run(page, s); assert.ok(r.autos === 0 && r.jumps === 0 && r.gone < .5, '(3) 切ると縁で止まる ' + JSON.stringify([r.autos, r.jumps, r.gone]));
    r = await set(true); assert.deepEqual(r.slice(0, 3), [true, true, '1']); r = await run(page, s); assert.equal(r.autos, 1, '(3) 入れると跳ぶ'); keep(errors); await close(); }
  { const { page, errors, close } = await open({ page: 'index.html', port: 8962, difficulty: 'normal', query: '&paraglider=0&gapAuto=1&gapTrick=1&gapShow=0&campRush=0', ...phone }); await page.addScriptTag({ path: runner });
    b = await run(page, spots.tuck); assert.ok(b.before === 0 && b.take === 0 && b.autos === 1, '(2) 光らない'); assert.deepEqual(b.path, a.path, '(2) 跳び方は同じ'); keep(errors); await close(); }
  for (const [q, want] of [['&gapAuto=0', false], ['', true]]) { const { page, errors, close } = await open({ page: 'index.html', port: want ? 8964 : 8963, difficulty: 'normal', query: '&paraglider=0' + q, ...phone });
    assert.deepEqual(await page.evaluate(() => [!!window.skyGapShow, !!document.getElementById('autoLeapOption'), !!window.skyGapAuto, skyEasyHelp.names.includes('keep60')]), [true, want, want, want], '(5) 既定では有る・?gapAuto=0 では無い'); keep(errors); await close(); }
  { const { page, errors, close } = await open({ page: 'index.html', port: 8963, difficulty: 'normal', query: '&paraglider=0&gapAuto=0&autoJump=0', ...phone });
    assert.deepEqual(await page.evaluate(() => [!!window.skyGapShow, !!document.getElementById('autoLeapOption'), !!window.skyGapAuto]), [true, false, false], '(5) 決め技だけなら輪と縁の光だけ'); await page.addScriptTag({ path: runner });
    const lit = (page, s, press) => page.evaluate(([s, press]) => { const g = __game, c = g.P, W = window.skyGapShow, edge = s.take + s.edge, n0 = g.debug.renderer.info.programs.length, o = { path: [], land: 0, first: null, off: null, count: 0 }; VAULT.start({ from: s.from, dir: s.dir, edge, sec: 9 }, { press: -1, fast: false });
      for (let k = 0; k < 170; k++) { const left = edge - ((c.pos.x - s.from[0]) * s.dir[0] + (c.pos.z - s.from[2]) * s.dir[1]); if (press && left <= press * 6 && !o.did) { o.did = true; c.jumpBuf = .15; } VAULT.one(true); if (W) { o.land = Math.max(o.land, W.landing); if (W.takeoff > .5 && o.first === null) { o.first = left; o.count = W.count; } if (o.first !== null && o.off === null && !W.takeoff) o.off = left; } o.path.push(+c.pos.x.toFixed(4), +c.pos.y.toFixed(4)); }
      return Object.assign(o, { programs: g.debug.renderer.info.programs.length - n0 }); }, [s, press]);
    const r = await lit(page, spots.tuck, .3); assert.ok(r.first > 2.9 && r.first < 3.9 && r.count > 200 && r.off !== null && r.off < 1.8 && r.land === 0, '(5) 縁の 3 m 手前から輪と縁が出て、跳ぶと消える ' + JSON.stringify({ ...r, path: 0 })); keep(errors); await close();
    for (const q of ['&gapShow=0', '&gapTrick=0']) { const o = await open({ page: 'index.html', port: q === '&gapShow=0' ? 8966 : 8967, difficulty: 'normal', query: '&paraglider=0&gapAuto=0&autoJump=0' + q, ...phone }); await o.page.addScriptTag({ path: runner }); const x = await lit(o.page, spots.tuck, .3);
      assert.equal(x.first, null, '(6) 光らない ' + q); if (q === '&gapShow=0') { assert.deepEqual(x.path, r.path, '(6) 跳び方は同じ'); console.log('走っている間の新しいシェーダー：光あり', r.programs, '・なし', x.programs); } keep(o.errors); await o.close(); } }
  assert.deepEqual(bad, []); console.log('gap-show-browser ok');
})().catch(e => { console.error(e); process.exit(1); });
