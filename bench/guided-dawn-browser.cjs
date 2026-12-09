// 入門コース（canyon.html?learn=1）が本編と同じ世界（雲海の上の城塞の町・朝焼け）に見えること（guided-dawn.js・guided-art.js）。
//   1. 既定：朝焼けの数値（mood.js と同じ）・遠景1メッシュがカメラに付いてくる（どこまで走っても150 m以内は雲だけ）・床がいちばん明るい面
//   2. ?guidedLook=sand：前の砂色の町（遠景なし・空の色も前のまま）。描画回数の増え方は +4 以内
//   3. 練習場には何も足さない（渓谷の本編は 12/06 に引退して旧市街へ転送する）
// 自前でサーバーを立てる。  node bench/guided-dawn-browser.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer(async (req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); res.end(await fs.promises.readFile(name)); } catch { res.writeHead(404); res.end(); } });
const probe = () => {
  const s = window.__skyInternals, R = window.__game.debug.renderer, scene = s.ue, camera = s.Se, hex = c => '#' + c.getHexString();
  let sun = null, hemi = null; scene.traverse(o => { if (o.isDirectionalLight && o.castShadow && !sun) sun = o; else if (o.isHemisphereLight && !hemi) hemi = o; });
  const far = window.skyFarScenery?.mesh || null;
  // Play out the gun effects of the shader warm-up first (enhancements.js, about 3 s after load: a fake HG and SG shot and
  // a head hit far below the map; open() waits until it has fired). Its casings, smoke and blood drops are never culled
  // (the two casings and the blood batch, +3 calls, live longest: up to 0.85 s of game time) and the game steps them at most 0.05 s
  // a frame, so on a slow runner (CI, a few frames a second) they were still drawn when one look was read and gone in the
  // other: 293 -> 299 = +3 for the look and +3 for the warm-up. 30 steps of 0.05 s = 1.5 s outlives every one of them.
  for (let i = 0; i < 30; i++) window.__gunFx.step(.05);
  // Draw from fixed poses along the lane: the count (and what was drawn, for the failure message), and where the far
  // scenery sits relative to the camera.
  const calls = [], offsets = [], drawn = [];
  for (const x of [0, 60, 140, 240]) {
    camera.position.set(x - 3, 5, 0); camera.lookAt(x + 12, 3, 0); camera.updateMatrixWorld();
    const seen = {}, direct = R.renderBufferDirect;
    R.renderBufferDirect = function (cam, sc, geometry, material, object) { const k = `${object.name || object.parent?.name || object.type} (${geometry.type})`; seen[k] = (seen[k] || 0) + 1; return direct.apply(this, arguments); };
    try { R.info.reset(); R.render(scene, camera); } finally { R.renderBufferDirect = direct; }
    calls.push(R.info.render.calls); drawn.push(seen);
    if (far) offsets.push([+(far.matrixWorld.elements[12] - camera.position.x).toFixed(3), +(far.matrixWorld.elements[14] - camera.position.z).toFixed(3)]);
  }
  // Floor against the block sides at the start roof, top view: read the middle of the frame and a wall beside the lane.
  const floor = window.skyPracticeCourse?.surfaceMaterial;
  return { mood: document.body.dataset.skyMood || null, hasMood: 'skyMood' in window, bg: hex(scene.background), fog: hex(scene.fog.color), sunColor: hex(sun.color), sunIntensity: sun.intensity,
    sky: hex(hemi.color), ground: hex(hemi.groundColor), exposure: R.toneMappingExposure, far: far ? { triangles: window.skyFarScenery.triangles, gap: window.skyFarScenery.gap, cloudY: window.skyFarScenery.cloudY, culled: far.frustumCulled, shadow: far.castShadow || far.receiveShadow } : null,
    calls, drawn, offsets, fallY: s.fallY, town: window.skyGuidedTownLook, floorMap: !!floor?.map, want: window.skyMood ? { haze: '#' + window.skyMood.haze.toString(16).padStart(6, '0'), sun: '#' + window.skyMood.sun.color.toString(16).padStart(6, '0'), sky: '#' + window.skyMood.hemi.sky.toString(16).padStart(6, '0'), ground: '#' + window.skyMood.hemi.ground.toString(16).padStart(6, '0'), exposure: window.skyMood.exposure } : null };
};
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const open = async url => {
      const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' });
      await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(180000); page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + url);
      await page.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await page.waitForTimeout(2500);
      await page.waitForFunction(() => window.__gunFxWarming === false); // the shader warm-up has fired (see probe)
      return { page, errors, ctx };
    };
    // 1. default: the same dawn as the old town, the far scenery follows the camera
    const a = await open('canyon.html?learn=1&lang=ja');
    await a.page.waitForFunction(() => window.skyFarScenery);
    const town = await a.page.evaluate(probe);
    assert.equal(town.town, true); assert.equal(town.mood, 'dawn');
    assert.equal(town.bg, town.want.haze, 'background is the dawn haze'); assert.equal(town.fog, town.want.haze, 'fog is the dawn haze');
    assert.equal(town.sunColor, town.want.sun); assert.equal(town.sky, town.want.sky); assert.equal(town.ground, town.want.ground);
    assert.equal(town.exposure, town.want.exposure);
    assert.ok(town.far && town.far.triangles > 3000 && town.far.triangles < 12000, 'far scenery is one small mesh: ' + JSON.stringify(town.far));
    assert.equal(town.far.shadow, false);
    assert.equal(await a.page.evaluate(() => window.skyFarScenery.lights), null, 'no night lights in the course (it is always full dawn)');
    assert.ok(town.far.gap >= 150 && town.far.cloudY < town.fallY, 'cloud only within 150 m, and the cloud top is under the fall line');
    // the land keeps the same offset from the camera at every point of the 270 m lane (CX = -4, CZ = -6 in far-scenery.js)
    for (const [dx, dz] of town.offsets) { assert.equal(dx, 4); assert.equal(dz, 6); }
    assert.deepEqual(a.errors, []);
    await a.ctx.close();
    // 2. ?guidedLook=sand: the look before (no scenery, the page's own sky), and the cost of the new look
    const b = await open('canyon.html?learn=1&lang=ja&guidedLook=sand');
    const sand = await b.page.evaluate(probe);
    assert.equal(sand.town, false); assert.equal(sand.far, null); assert.equal(sand.mood, null); assert.equal(sand.bg, '#d9ccab'); assert.equal(sand.hasMood, false, 'mood.js is not loaded');
    const differ = (was, now) => Object.keys({ ...was, ...now }).filter(k => (was[k] || 0) !== (now[k] || 0)).map(k => `${k}: ${was[k] || 0} -> ${now[k] || 0}`).join('; ');
    town.calls.forEach((n, i) => assert.ok(n - sand.calls[i] <= 4, `draw calls at pose ${i}: ${sand.calls[i]} -> ${n} (${differ(sand.drawn[i], town.drawn[i])})`));
    assert.deepEqual(b.errors, []);
    await b.ctx.close();
    // 3. the practice ground is untouched. 渓谷の本編（canyon.html?lang=ja）は 12/06 に引退し、旧市街へ転送する（旧市街は朝焼けと遠景がある）ので見ない。
    for (const url of ['canyon.html?practice=1&lang=ja']) {
      const c = await open(url), other = await c.page.evaluate(probe);
      assert.equal(other.far, null, url); assert.equal(other.mood, null, url); assert.equal(other.hasMood, false, url); assert.equal(other.bg, '#d9ccab', url);
      assert.deepEqual(c.errors, []);
      await c.ctx.close();
    }
    console.log('PASS guided dawn: same dawn numbers as mood.js, far scenery follows the camera (1 mesh, ' + town.far.triangles + ' triangles), draw calls ' + JSON.stringify(sand.calls) + ' -> ' + JSON.stringify(town.calls) + ', sand look and the practice page unchanged');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
