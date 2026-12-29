// 旧市街：岩の台地・雲の中の下町（town-foundation.js）と、動く物（town-life.js）の決まり（12/19、docs/TOWN_LOOK_2026-12-19.md の 2 部）。
//  1. 下町は土台と同じ 1 メッシュ（描画命令は増えない）。動く物は 1 メッシュ（+1 回）・三角形 800 以下・当たり無し。
//  2. 「行けそうに見えない」：舗装の外にある土台の頂点は、どれも落下判定（fallY）より下。下町の一番高い所は fallY より 4 m 以上低い。
//  3. とまっている鳥は高い屋根の縁の上（床の上 0.3 m 以内）にいて、人が近づくと飛び、離れている間は動かない。煙は地図の外から上がる。
//  4. ?lowerTown=0・?townLife=0 で前の形（柱 18 本・メッシュなし）。当たりの箱の数は同じ。
//  5. 歩ける所（経路の点）の体の中に、土台の壁が立っていない（12/29：低い通路の真ん中に、当たりの無い壁が立って人を隠していた。?lowPath=0 で前）。
//  6. 土台の壁が、どの箱の横の面とも同じ面に立っていない（12/29：舗装・家の壁とちょうど重なって色がちらついていた。2 cm 内側に下げた）。
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => { try { const name = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); if (!name.startsWith(root + path.sep)) throw Error('path'); const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); fs.createReadStream(name).on('error', () => res.end()).pipe(res); } catch { res.writeHead(404); res.end(); } });
async function open(browser, base, query) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ja-JP' });
  await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
  const p = await ctx.newPage(), errors = []; p.setDefaultTimeout(300000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/Shader Error|WebGLProgram/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.goto(base + `index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1${query}`);
  await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation);
  await p.locator('#bStart').tap(); await p.waitForTimeout(3000);
  return { ctx, p, errors };
}
const read = p => p.evaluate(() => {
  const g = window.__game, s = window.__skyInternals, F = window.skyTownFoundation, L = window.skyTownLife, fallY = s.fallY ?? -22;
  const pos = F.mesh.geometry.attributes.position; let outsideHigh = 0, highest = -1e9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y <= fallY - .9) continue;
    // above the fall line: it must stand under the paving (a floor within 3 m over it, 2 m in from where it stands = the wall is set in from the edge)
    let under = false; for (const [dx, dz] of [[0, 0], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]]) { const hit = s.raycast(x + dx, 40, z + dz, 0, -1, 0, 50); if (hit && 40 - hit.t > -8) { under = true; break; } }
    if (!under) { outsideHigh++; highest = Math.max(highest, y); }
  }
  // 5: a face of the footing that passes through the body (0.3 m around the point, from the shins to the head) of somebody standing on a point of the route net
  const inBody = []; { const N = g.NAV.nodes, cell = new Map(), key = (i, j) => i * 512 + j; for (const n of N) { const k = key(Math.round(n.x), Math.round(n.z)); (cell.get(k) || cell.set(k, []).get(k)).push(n); }
    for (let i = 0; i + 2 < pos.count; i += 3) { const v = [0, 1, 2].map(j => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]), lo = a => Math.min(v[0][a], v[1][a], v[2][a]), hi = a => Math.max(v[0][a], v[1][a], v[2][a]); if (hi(1) < -8 || hi(0) - lo(0) > 3 || hi(2) - lo(2) > 3) continue;
      for (let x = Math.floor(lo(0)) - 1; x <= Math.ceil(hi(0)) + 1; x++) for (let z = Math.floor(lo(2)) - 1; z <= Math.ceil(hi(2)) + 1; z++) for (const n of cell.get(key(x, z)) || []) if (n.x > lo(0) - .3 && n.x < hi(0) + .3 && n.z > lo(2) - .3 && n.z < hi(2) + .3 && hi(1) > n.y + .3 && lo(1) < n.y + 1.7 && !inBody.includes(n)) inBody.push(n); } }
  // 6: upright faces of the footing that lie in one plane (5 mm) with the side of a drawn box; `line` = the same count with every face put back on its line (2 cm out) = does the check see anything at all
  const tied = { now: 0, line: 0 }; { const V = s.jn.filter(b => !b.hidden && b.mesh?.visible && !b.shape); for (let i = 0; i + 2 < pos.count; i += 3) { const v = [0, 1, 2].map(j => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]), lo = a => Math.min(v[0][a], v[1][a], v[2][a]), hi = a => Math.max(v[0][a], v[1][a], v[2][a]); if (hi(1) < -8) continue;
    for (const [a, t, A, T] of [[0, 2, 'X', 'Z'], [2, 0, 'Z', 'X']]) { if (hi(a) - lo(a) > 1e-3 || hi(t) - lo(t) < .5) continue; const at = v[0][a], line = Math.round(at / 2) * 2;
      for (const b of V) { if (Math.min(b['max' + T], hi(t)) - Math.max(b['min' + T], lo(t)) < .1 || Math.min(b.maxY, hi(1)) - Math.max(b.minY, lo(1)) < .1) continue; for (const side of [b['min' + A], b['max' + A]]) { if (Math.abs(side - at) < .005) tied.now++; if (Math.abs(side - line) < .005) tied.line++; } } } } }
  const scene = s.ue; let lifeMeshes = 0; scene.traverse(o => { if (o.name === 'Town life') lifeMeshes++; });
  const groups = (L?.groups || []).map(gr => { const hit = s.raycast(gr.x, gr.y + 2, gr.z, 0, -1, 0, 4); return { x: gr.x, y: gr.y, z: gr.z, floor: hit ? gr.y + 2 - hit.t : null, flew: gr.flew }; });
  const A = L?.mesh.geometry.attributes.aA, B = L?.mesh.geometry.attributes.aB; const smoke = [];
  if (A) for (let i = 0; i < A.count; i += 60) if (B.getW(i) > 1.5) { const x = A.getX(i), z = A.getZ(i), hit = s.raycast(x, 40, z, 0, -1, 0, 50); smoke.push({ x, y: A.getY(i), z, overMap: !!(hit && 40 - hit.t > -8) }); }
  return { fallY, foundation: { triangles: F.triangles, piers: F.piers, lower: F.lower && { ...F.lower, chimneys: F.lower.chimneys.length } }, outsideHigh, highest, life: L && { triangles: L.triangles, plumes: L.plumes, flock: L.flockBirds }, lifeMeshes, groups, smoke, boxes: s.jn.length, solids: s.jn.filter(b => !b.hidden).length, inBody: inBody.map(n => [n.x, n.y, n.z].map(v => +v.toFixed(1)).join(',')), tied };
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const on = await open(browser, base, ''), a = await read(on.p);
    assert.deepEqual(on.errors, [], 'no page / shader errors');
    // 1
    assert.ok(a.foundation.lower && a.foundation.lower.houses >= 80 && a.foundation.lower.skirt > 200, `lower town built: ${JSON.stringify(a.foundation.lower)}`);
    assert.equal(a.foundation.piers, 0, 'the rock replaces the piers');
    assert.ok(a.foundation.triangles < 9000, `foundation triangles ${a.foundation.triangles}`);
    assert.equal(a.lifeMeshes, 1, 'town life is one mesh'); assert.ok(a.life.triangles <= 800, `town life triangles ${a.life.triangles}`);
    // 2
    assert.equal(a.outsideHigh, 0, `foundation vertices above the fall line outside the paving: ${a.outsideHigh} (highest ${a.highest})`);
    assert.ok(a.foundation.lower.top <= a.fallY - 4, `lower town top ${a.foundation.lower.top} vs fall line ${a.fallY}`);
    // 3
    assert.ok(a.groups.length >= 4 && a.groups.length <= 8, `perched groups ${a.groups.length}`);
    for (const g of a.groups) assert.ok(g.floor !== null && Math.abs(g.floor - g.y) < .3 && g.y >= 5.5, `a perch on a high roof edge: ${JSON.stringify(g)}`);
    assert.ok(a.life.plumes >= 3 && a.smoke.length >= 3 && a.smoke.every(s => !s.overMap && s.y < a.fallY - 4), `smoke starts outside the map, under the fall line: ${JSON.stringify(a.smoke)}`);
    const flight = await on.p.evaluate(async () => {
      const g = window.__game, L = window.skyTownLife, far = L.groups.map(gr => Math.hypot(g.P.pos.x - gr.x, g.P.pos.y - gr.y, g.P.pos.z - gr.z));
      L.sitAll(); const pick = far.indexOf(Math.max(...far)), gr = L.groups[pick];
      g.P.invuln = 1e9; for (let i = 0; i < 12; i++) g.frameOnce(1 / 60);
      const still = L.groups.filter(x => x.flew >= 0).length;               // nobody near: the far group sits (near ones may fly)
      const stillFar = gr.flew;
      g.P.pos.set(gr.x - gr.nx * 2.5, gr.y + .05, gr.z - gr.nz * 2.5); g.P.vel.set(0, 0, 0);
      for (let i = 0; i < 12; i++) g.frameOnce(1 / 60);
      return { stillFar, after: gr.flew, still };
    });
    assert.ok(flight.stillFar < 0, 'a group far from the runner sits'); assert.ok(flight.after >= 0, 'it flies when the runner comes within reach');
    // 4
    // 5
    assert.deepEqual(a.inBody, [], 'the footing does not stand in a walkway');
    // 6
    assert.equal(a.tied.now, 0, 'no wall of the footing lies in one plane with the side of a box'); assert.ok(a.tied.line > 20, `the check sees the old planes: ${a.tied.line}`);
    const off = await open(browser, base, '&lowerTown=0&townLife=0&lowPath=0'), b = await read(off.p);
    assert.deepEqual(off.errors, []);
    assert.ok(!b.foundation.lower && b.foundation.piers >= 10 && b.lifeMeshes === 0, `switched off: ${JSON.stringify(b.foundation)} life ${b.lifeMeshes}`);
    assert.equal(b.boxes, a.boxes, 'same collision boxes'); assert.equal(b.solids, a.solids);
    assert.ok(b.inBody.length >= 8, `?lowPath=0 is the old wall through the low walkway: ${b.inBody.length}`);
    console.log(JSON.stringify({ on: { foundation: a.foundation, life: a.life, groups: a.groups.length, smoke: a.smoke.length, highest: a.highest }, off: { foundation: b.foundation } }));
    console.log('PASS lower town: one mesh with the footing, nothing outside the paving above the fall line, town life is one small mesh, birds sit on high roof edges and fly when the runner comes, no wall in a walkway, switches');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
