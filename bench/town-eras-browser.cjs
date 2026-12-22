// 時代の切り替えの試作（?eras=1 ネオン → 密林／?eras=night 死んだ町 → 燃える夜。docs/TOWN_ERAS_2026-12-23.md）。ERAS=1,night で選ぶ（既定は両方）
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
const boxes = p => p.evaluate(() => __skyInternals.jn.map(b => [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.solid, b.hidden].join()).join(';'));
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const args = process.env.GPU === '1' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args });
  try {
    const plain = await open(browser, ''); assert.equal(await plain.p.evaluate(() => typeof window.skyEra), 'undefined'); const before = await boxes(plain.p); await plain.ctx.close();
    for (const eras of (process.env.ERAS || '1,night').split(',')) {
    const { ctx, p, errors } = await open(browser, '&eras=' + eras); assert.equal(await boxes(p), before, '当たりの箱が同じ');
    await p.waitForFunction(() => skyEra.pairs.length === 6 && skyEra.pairs.every(q => q.sent), null, { polling: 200 });
    await p.locator('#bStart').tap(); await p.waitForTimeout(2500);
    const at = t => p.evaluate(async t => { __game.P.invuln = 1e9; __skyInternals.z.t = t; const R = __game.debug.renderer; await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(q)))); return { t: __skyInternals.z.t, k: skyEra.k, front: skyEra.front.value, now: skyEra.pairs.filter(q => q.side < 0 && q.mesh.visible).length, next: skyEra.pairs.filter(q => q.side > 0 && q.mesh.visible).length, programs: R.info.programs.length, haze: __skyInternals.ue.fog.color.getHex() }; }, t);
    const a = await at(20); assert.deepEqual([a.k, a.now, a.next], [0, 3, 0], '前の町だけ ' + JSON.stringify(a));
    await p.evaluate(() => { const gl = __game.debug.renderer.getContext(), n = window.__sent = { link: 0, big: 0 }, link = gl.linkProgram, data = gl.bufferData; gl.linkProgram = function (...q) { n.link++; return link.apply(gl, q); }; gl.bufferData = function (...q) { if ((typeof q[1] === 'number' ? q[1] : q[1]?.byteLength || 0) > 65536) n.big++; return data.apply(gl, q); }; });
    const b = await at(31.8), sent = await p.evaluate(() => ({ ...window.__sent })); assert.ok(b.k > 0 && b.k < 1 && b.now === 3 && b.next === 3, '波の間は両方 ' + JSON.stringify(b)); assert.deepEqual(sent, { link: 0, big: 0 }, '波の間に新しく送らない'); 
    const c = await at(36); assert.deepEqual([c.k, c.now, c.next], [1, 0, 3], '次の町だけ ' + JSON.stringify(c)); assert.notEqual(c.haze, a.haze);
    const d = await at(1); assert.deepEqual([d.k, d.now, d.next], [0, 3, 0], 'やり直しで戻る ' + JSON.stringify(d));
    const held = await p.evaluate(async () => { skyEra.hold(31.8); await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); const x = skyEra.front.value; await new Promise(q => setTimeout(q, 400)); return [x, skyEra.front.value]; }); assert.equal(held[0], held[1], '時計が止まれば波も止まる');
    assert.deepEqual(errors, []); console.log('PASS town-eras ' + eras, JSON.stringify({ a, b, c, d, sent })); await ctx.close(); }
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
