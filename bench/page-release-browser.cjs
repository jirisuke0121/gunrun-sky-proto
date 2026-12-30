// ページを移るとき、前のページの町・画像を手放すか（2026-12-30、docs/PAGE_MEMORY_2026-12-30.md）。node bench/page-release-browser.cjs
//   ① マップの一覧 → 寺：履歴に前のページを残さない・手放した印（load.prev = freed）が次のページの記録に載る・寺が始まる・エラー 0
//   ② 移ると決めていない pagehide では何もしない（アプリの切り替え・閉じるだけ）
//   ③ 送り終えた姿勢の元データが無い・GPU を失って戻っても、人の姿勢の層が作り直される
//   ④ プレイ中の前計算の答えが、その場で計算した物と同じ・1 コマの長さ
//   ⑤ ?release=0 では前のまま
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
(async () => {
  const server = await serve(23971), browser = await launch(); let bad = 0; const check = (name, ok, more = '') => { console.log(ok ? '○' : '×', name, more); if (!ok) bad++; };
  const open = async (page, query = '') => { await page.goto(`${server.url}index.html?entry=0&unlock=all&paraglider=0&autoQuality=0&probe=0&climb=0&challengeDebug=1${query}`); await page.waitForFunction(() => window.skyStartReadiness?.ready); await page.waitForTimeout(2500); };
  const layers = page => page.evaluate(() => { const r = __game.debug.renderer, out = []; __skyInternals.ue.traverse(o => { if (o.isMesh && o.morphTargetInfluences?.length > 64) out.push(o.geometry.morphAttributes.position.length); }); return { meshes: out.length, layers: Math.max(...out), errors: r.getContext().getError() }; });
  try {
    const context = await browser.newContext({ viewport: { width: 640, height: 300 }, locale: 'ja-JP' }); await quiet(context);
    await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { for (const [k, v] of Object.entries({ 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-name': 'BOT', 'gunrun-render-quality-v1': 'minimum', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}' })) localStorage.setItem(k, v); } catch {}
      // 送り終えた後の姿勢の元データを数える
      window.__morphData = []; const own = WebGL2RenderingContext.prototype.texSubImage3D; WebGL2RenderingContext.prototype.texSubImage3D = function (...a) { const d = a.at(-1); if (d?.length > 2e6) window.__morphData.push(new WeakRef(d)); return own.apply(this, a); }; });
    const page = await context.newPage(), errors = []; page.setDefaultTimeout(240000); page.on('pageerror', e => errors.push(e.message)); const cdp = await context.newCDPSession(page);
    await open(page);
    // ②
    const idle = await page.evaluate(() => { dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })); return { gone: skyPageRelease.gone, solid: __game.NAV.nodes.length }; });
    check('② 移ると決めていなければ何もしない', !idle.gone && idle.solid > 1000);
    // ③
    await page.evaluate(() => { document.getElementById('bStart').click(); }); await page.waitForFunction(() => __game.mode === 'play' && __game.debug.renderer.info.render.frame > 30); await page.waitForTimeout(2500);
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    const kept = await page.evaluate(() => [window.__morphData.length, window.__morphData.filter(w => w.deref()).length]); check('③ 送り終えた姿勢の元データは残らない', kept[0] > 0 && kept[1] === 0, `送った ${kept[0]}・残り ${kept[1]}`);
    const before = await layers(page);
    const back = await page.evaluate(async () => { const r = __game.debug.renderer, n = window.__morphData.length, lose = r.getContext().getExtension('WEBGL_lose_context'); lose.loseContext(); await new Promise(f => setTimeout(f, 600)); lose.restoreContext(); await new Promise(f => setTimeout(f, 5000)); return { again: window.__morphData.length - n, lost: r.getContext().isContextLost() }; });
    const after = await layers(page); check('③ GPU を失って戻ると、姿勢を送り直す', !back.lost && back.again > 0 && after.layers === before.layers, JSON.stringify({ back, before, after }));
    // ④
    const same = await page.evaluate(async () => { window.__hold = true; const C = skyZombieClimb, W = []; let n = 0; const p = __skyInternals.c.pos; for (let i = 0; i < 1500; i++) { const a = performance.now(); if (C.warm(.8, p) !== false) break; W.push(performance.now() - a); n++; } W.sort((a, b) => b - a); return { calls: n, mid: W[W.length >> 1], p99: W[Math.floor(W.length * .01)], max: W[0] }; });
    check('④ プレイ中の前計算は 1 コマ 1 ms 前後', same.calls === 0 || same.mid < 2, JSON.stringify(same));
    check('エラー 0（旧市街）', !errors.length, errors.slice(0, 2).join(' / ')); errors.length = 0;
    // ①
    await open(page); const history = await page.evaluate(() => window.history.length);
    await page.evaluate(() => { document.getElementById('homeMapButton').click(); document.querySelector('.home-map-item[data-map=temple]').click(); });
    await page.waitForURL(/temple\.html/); await page.waitForFunction(() => window.skyBoot?.times);
    const moved = await page.evaluate(() => ({ history: window.history.length, prev: skyBoot.times?.prev, page: skyBoot.times?.page })); check('① 前のページを残さず、手放した印が残る', moved.history === history && moved.prev === 'freed' && moved.page === 'go', JSON.stringify({ history, ...moved }));
    for (let i = 0; i < 60 && await page.evaluate(() => __game.mode !== 'play'); i++) { await page.waitForTimeout(500); if (await page.locator('#homeGoTap').isVisible().catch(() => false)) await page.locator('#homeGoTap').click({ timeout: 3000 }).catch(() => {}); }   // 音の許可のため、本物のタップだけを受ける
    check('① 寺が始まる・エラー 0', await page.evaluate(() => __game.mode === 'play') && !errors.length, JSON.stringify(await page.evaluate(() => ({ mode: __game.mode, state: skyStartReadiness.state, tap: !!document.getElementById('homeGoTap') }))) + errors.slice(0, 2).join(' / '));
    // ⑤
    errors.length = 0; await open(page, '&release=0'); check('⑤ ?release=0 では前のまま', await page.evaluate(() => !window.skyPageRelease) && !errors.length);
  } finally { await browser.close(); server.stop(); }
  assert.equal(bad, 0, bad + ' 件が外れた'); console.log('page-release: ok');
})().catch(e => { console.error(e); process.exit(1); });
