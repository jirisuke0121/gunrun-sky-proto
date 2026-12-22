// 旧市街の景観の 3 案（?world=）を、同じ 5 視点で撮って重さを数える。1 回の起動で 1 案（夜・朝の 2 枚ずつ）。
//   WORLD=sea|ruins|neon|（空＝今） OUT=フォルダ node tools/town-worlds/shots.cjs
//   COST=1 … 撮る代わりに、視点ごとの描画回数・三角形・1 回の描画時間（最小／中央値）を出す。
//   描画は GPU（ANGLE Metal）。SOFT=1 でソフト描画（ほかの検査と同じ条件）。PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH で本体を選ぶ。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), world = process.env.WORLD || '', out = process.env.OUT || '/tmp', COST = process.env.COST === '1', extra = process.env.Q || '';
// 走者の目の高さ 4 つ＋全景 1 つ：中央屋上／西の屋根の道／東の渡り板／南のバルコニー／全景
const VIEWS = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : require('./views.json');
const TIMES = (process.env.TIMES || 'night:0.2,dawn:0.92').split(',').map(t => { const [n, v] = t.split(':'); return [n, +v]; });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const args = process.env.SOFT === '1' ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: 'ja-JP' });
    await ctx.addInitScript(q => { try { localStorage.setItem('gunrun-render-quality-v1', q); } catch {} }, process.env.QUALITY || 'phone');
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' || /skipped|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0${world ? '&world=' + world : ''}&clockAt=${TIMES[0][1]}${extra}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation && window.skyInkOutline && window.skyContactShadow, null, { polling: 250 });
    await p.locator('#bStart').click(); await p.waitForTimeout(1500);
    await p.evaluate(() => { const g = __game, s = __skyInternals; for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; });
    const info = await p.evaluate(() => ({ look: skyLookInfo, far: skyFarScenery && { t: skyFarScenery.triangles }, found: { t: skyTownFoundation.triangles }, world: window.skyWorldInfo ? { sites: skyWorldInfo.sites, triangles: skyWorldInfo.triangles } : null, boxes: __skyInternals.jn.length, gl: (() => { const g = __game.debug.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })() }));
    if (process.env.ERA_T) await p.evaluate(t => { skyEra.hold(t); skyEra.update(); }, +process.env.ERA_T); // ?eras=1：波の時刻を止める（29＝前・32＝波の途中・40＝後）
    const res = {};
    for (const [time, at] of TIMES) {
      await p.evaluate(at => { const c = window.skyDawnClock; c.setFrozen?.(at); }, at); await p.waitForTimeout(350);
      for (const [name, [from, to]] of Object.entries(VIEWS)) {
        const r = await p.evaluate(({ from, to, COST }) => {
          const S = __skyInternals, R = __game.debug.renderer, gl = R.getContext(), cam = S.Se.clone(false), px = new Uint8Array(4);
          const main = S.Se; main.position.set(...from); main.lookAt(...to); main.fov = 70; main.updateProjectionMatrix(); main.updateMatrixWorld(true);
          const hide = [], G = window.__game; for (const z of G.zombies) S.ue.remove(z.m.root); G.zombies.length = 0; G.GAME.spawnT = G.GAME.surgeT = 1e9; // 途中で湧いた追手も消す
          const h = window.__game.P?.m?.root; if (h) hide.push(h);
          S.ue.traverse(o => { const q = o.geometry?.parameters; if (q?.height > 20 && q.radiusTop < 1.5 && o.material?.transparent) { let r = o; while (r.parent && r.parent !== S.ue) r = r.parent; hide.push(r); } }); for (const o of hide) o.visible = false; // 毎回ちがう所に落ちる箱の光の柱と走者は、4 枚とも隠す
          const draw = () => { R.info.autoReset = false; R.info.reset(); R.render(S.ue, main); };
          draw(); const calls = R.info.render.calls, tris = R.info.render.triangles; let ms = null;
          if (COST) { const ts = []; for (let i = 0; i < 40; i++) { const t0 = performance.now(); for (let k = 0; k < 4; k++) R.render(S.ue, main); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push((performance.now() - t0) / 4); } ts.splice(0, 8); ts.sort((a, b) => a - b); ms = [+ts[0].toFixed(2), +ts[16].toFixed(2)]; }
          R.info.autoReset = true; draw(); return { calls, tris, ms, png: COST ? null : R.domElement.toDataURL('image/png') };
        }, { from, to, COST });
        if (r.png) fs.writeFileSync(path.join(out, `${world || 'now'}_${time}_${name}.png`), Buffer.from(r.png.split(',')[1], 'base64'));
        res[`${time}_${name}`] = { calls: r.calls, tris: r.tris, ms: r.ms };
      }
    }
    console.log(JSON.stringify({ world: world || 'now', info, res, errors: [...new Set(errors)].slice(0, 6) }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1500)); process.exit(1); });
