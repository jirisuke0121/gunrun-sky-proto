// 時代の切り替えの試作（?eras=1 ネオン → 密林／?eras=night 死んだ町 → 燃える夜／?eras=cure 走った所から浄化。docs/TOWN_ERAS_2026-12-23.md）。ERAS=1,night,cure で選ぶ（既定は全部）
//  1 鐘（30 秒）の前は前の町だけ・波の間は両方・後は次の町だけ。やり直し（時計が 0）で戻る。時計が止まれば波も止まる
//  2 波の間に、新しいシェーダーも 64 KB 以上の頂点も GPU へ送らない（送る物はホームで済んでいる）
//  3 ?eras=1 が無いページには何も足さない。当たりの箱は同じ
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
async function open(browser, query) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' }); await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
  await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
  const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(120000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/Shader Error|skipped/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&channel=dev${query}`);
  await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation && window.skyContactShadow, null, { polling: 200 });
  return { ctx, p, errors };
}
// 送った物の数え方：追手（骨のある体）のモデルと材質は、元の町でも増援のときに送られるので除く
const watch = p => p.evaluate(() => { const R = __game.debug.renderer, gl = R.getContext(), data = gl.bufferData; window.__had = new Set(R.info.programs); window.__big = []; gl.bufferData = function (...q) { const n = typeof q[1] === 'number' ? q[1] : q[1]?.byteLength || 0; if (n > 65536) { let chaser = false; __skyInternals.ue.traverse(o => { if (o.isSkinnedMesh && !chaser) chaser = [...Object.values(o.geometry.attributes), o.geometry.index].some(a => a && (a.array || a.data.array).byteLength === n); }); if (!chaser) window.__big.push(n); } return data.apply(gl, q); }; });
const sentNow = p => p.evaluate(() => { const R = __game.debug.renderer;
  return { made: R.info.programs.filter(q => !window.__had.has(q) && !/zombie|^dog_|^BakedMaterial/i.test(q.name)).map(q => q.name + '|' + q.cacheKey.slice(-50)), big: window.__big }; });
const boxes = p => p.evaluate(() => __skyInternals.jn.map(b => [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.solid, b.hidden].join()).join(';'));
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const args = process.env.GPU === '1' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args });
  try {
    const plain = await open(browser, ''); assert.equal(await plain.p.evaluate(() => typeof window.skyEra), 'undefined'); const before = await boxes(plain.p); await plain.ctx.close();
    for (const eras of (process.env.ERAS || '1,night,cure').split(',')) {
    if (eras === 'cure') { // 薬で町を浄化する試作（cure.js）
      const { ctx, p, errors } = await open(browser, '&eras=cure'); assert.equal(await boxes(p), before, '当たりの箱が同じ'); assert.equal(await p.evaluate(() => typeof window.skyEra), 'undefined');
      await p.waitForFunction(() => window.skyCure?.ready, null, { polling: 200 }); await p.locator('#bStart').tap(); await p.waitForTimeout(2500);
      const frames = n => p.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(q => requestAnimationFrame(q)); }, n);
      const at = async t => { await p.evaluate(t => { __game.P.invuln = 1e9; __skyInternals.z.t = t; }, t); await frames(3); return p.evaluate(() => ({ reach: skyCure.reach, far: skyCure.uniforms.cureFar.value, dark: skyCure.uniforms.cureDark.value, level: skyCure.level, visited: skyCure.visited, rate: skyCure.rate(), haze: __skyInternals.ue.fog.color.getHex() })); };
      await watch(p);
      const a = await at(20); assert.equal(a.level, 0); assert.ok(a.visited >= 1 && a.reach > 4 && a.reach < 5, '走った所だけ ' + JSON.stringify(a));
      const all = []; for (const [bell, level] of [[30, 1], [60, 2], [90, 3]]) { await at(bell + .1); all.push(await at(bell + 1.4), await at(bell + 5)); assert.equal(all.at(-1).level, level); }
      const sent = await sentNow(p); assert.deepEqual(sent, { made: [], big: [] }, '鐘で新しく送らない');
      const ends = [a, all[1], all[3], all[5]]; for (let i = 1; i < 4; i++) assert.ok(ends[i].reach > ends[i - 1].reach && ends[i].far < ends[i - 1].far && ends[i].dark > ends[i - 1].dark, '鐘ごとに 薬は遠く・霧は薄く・追手は濃く'); assert.notEqual(ends[3].haze, a.haze);
      const pts = await p.evaluate(() => { const q = skyCure, before = q.visited; q.visit(-20, -6); q.visit(-20, -6); const once = q.visited; q.visit(-20.5, -6); return [before, once, q.visited]; }); assert.equal(pts[1], pts[2], '同じ区画は 1 回だけ');
      const back = await at(1); assert.ok(back.level === 0 && back.visited <= 1 && back.far === 1, 'やり直しで戻る ' + JSON.stringify(back));
      assert.deepEqual(errors, []); console.log('PASS town-eras cure', JSON.stringify({ a, end: ends[3], back, sent })); await ctx.close(); continue; }
    const { ctx, p, errors } = await open(browser, '&eras=' + eras); assert.equal(await boxes(p), before, '当たりの箱が同じ');
    await p.waitForFunction(() => skyEra.pairs.length === 6 && skyEra.pairs.every(q => q.sent), null, { polling: 200 });
    await p.locator('#bStart').tap(); await p.waitForTimeout(2500);
    const at = t => p.evaluate(async t => { __game.P.invuln = 1e9; __skyInternals.z.t = t; const R = __game.debug.renderer; await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(q)))); return { t: __skyInternals.z.t, k: skyEra.k, front: skyEra.front.value, now: skyEra.pairs.filter(q => q.side < 0 && q.mesh.visible).length, next: skyEra.pairs.filter(q => q.side > 0 && q.mesh.visible).length, programs: R.info.programs.length, haze: __skyInternals.ue.fog.color.getHex() }; }, t);
    const a = await at(20); assert.deepEqual([a.k, a.now, a.next], [0, 3, 0], '前の町だけ ' + JSON.stringify(a));
    await watch(p);
    const b = await at(31.8), sent = await sentNow(p); assert.ok(b.k > 0 && b.k < 1 && b.now === 3 && b.next === 3, '波の間は両方 ' + JSON.stringify(b)); assert.deepEqual(sent, { made: [], big: [] }, '波の間に新しく送らない');
    const c = await at(36); assert.deepEqual([c.k, c.now, c.next], [1, 0, 3], '次の町だけ ' + JSON.stringify(c)); assert.notEqual(c.haze, a.haze);
    const d = await at(1); assert.deepEqual([d.k, d.now, d.next], [0, 3, 0], 'やり直しで戻る ' + JSON.stringify(d));
    const held = await p.evaluate(async () => { skyEra.hold(31.8); await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); const x = skyEra.front.value; await new Promise(q => setTimeout(q, 400)); return [x, skyEra.front.value]; }); assert.equal(held[0], held[1], '時計が止まれば波も止まる');
    assert.deepEqual(errors, []); console.log('PASS town-eras ' + eras, JSON.stringify({ a, b, c, d, sent })); await ctx.close(); }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
