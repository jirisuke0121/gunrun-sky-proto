// 時代の切り替えの試作（?eras=1 ネオン → 密林／?eras=night 死んだ町 → 燃える夜／?eras=cure 踏んだ建物だけ色が戻る。docs/TOWN_ERAS_2026-12-23.md）。ERAS=1,night,cure で選ぶ（既定は全部）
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
    if (eras === 'cure') { // 踏んだ建物だけ色が戻る試作（cure.js）
      const { ctx, p, errors } = await open(browser, '&eras=cure'); assert.equal(await boxes(p), before, '当たりの箱が同じ'); assert.equal(await p.evaluate(() => typeof window.skyEra), 'undefined');
      await p.waitForFunction(() => window.skyCure?.ready, null, { polling: 200 }); await p.locator('#bStart').tap(); await p.waitForTimeout(2500);
      const town = await p.evaluate(() => { const T = skyCure.town, on = new Map(); for (const n of __game.NAV.nodes) { const b = T.under(n.x, n.y, n.z, .05); if (b && T.group.get(b)) on.set(T.group.get(b), [n.x, n.y, n.z]); }
        const flush = []; const L = [...T.group].filter(([b, id]) => id && (b.maxX - b.minX) * (b.maxZ - b.minZ) >= 14); for (const [a, i] of L) for (const [b, j] of L) if (i < j && Math.abs(a.maxY - b.maxY) < .05) { const x = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX), z = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ); if (Math.min(x, z) > -.05 && Math.max(x, z) > 1) flush.push([i, j]); }
        return { count: T.count, reach: on.size, flush, spots: [...on.values()].slice(0, 3), street: __game.NAV.nodes.filter(n => Math.abs(n.y) < .05 && n.x < -30 && T.under(n.x, n.y, n.z, .05)?.type === 'slab').slice(0, 1).map(n => [n.x, n.y, n.z])[0] }; });
      assert.ok(town.count >= 30 && town.count <= 60, '建物の数 ' + town.count); assert.equal(town.reach, town.count, 'どの建物にも立てる所がある'); assert.deepEqual(town.flush, [], '段差なしの床の途中で色が切れない');
      await p.evaluate(() => { __game.P.invuln = 1e9; skyCure.reset(); }); await watch(p);
      const stand = ([x, y, z]) => p.evaluate(async ([x, y, z]) => { const c = __skyInternals.c; for (let i = 0; i < 6; i++) { c.pos.set(x, y + .02, z); c.vel.set(0, 0, 0); await new Promise(q => requestAnimationFrame(q)); } return skyCure.visited; }, [x, y, z]);
      const steps = []; await p.evaluate(() => skyCure.reset()); steps.push(await stand(town.street)); for (const q of town.spots) steps.push(await stand(q)); steps.push(await stand(town.spots[2])); assert.deepEqual(steps, [0, 1, 2, 3, 3], '地面は数えない・踏んだ建物だけ・同じ建物は 1 回だけ');
      const bells = await p.evaluate(async () => { const n = skyCure.visited, wait = async k => { for (let i = 0; i < k; i++) await new Promise(q => requestAnimationFrame(q)); }; for (const t of [30.1, 31.5, 60.1, 90.1, 95]) { __game.P.invuln = 1e9; __skyInternals.z.t = t; await wait(3); } return skyCure.visited - n; }); assert.ok(bells <= 1, '鐘では変わらない');
      await p.locator('#cureHud button').tap(); assert.equal(await p.evaluate(() => skyCure.uniforms.cureOn.value), 0, '見比べ：夜明け'); await p.locator('#cureHud button').tap(); assert.equal(await p.evaluate(() => skyCure.uniforms.cureOn.value), 1);
      const sent = await sentNow(p); assert.deepEqual(sent, { made: [], big: [] }, '踏んでも・切り替えても、新しく送らない');
      const back = await p.evaluate(async () => { __skyInternals.z.t = 1; await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(q)))); return skyCure.visited; }); assert.ok(back <= 1, 'やり直しで戻る');
      assert.deepEqual(errors, []); console.log('PASS town-eras cure', JSON.stringify({ count: town.count, steps, back, sent })); await ctx.close(); continue; }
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
