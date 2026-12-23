// 3 案の見分けやすさと「当たりは同じ」を数える（1 回の起動で 1 案・約 20 秒）。
//   WORLD=sea|ruins|neon|（空＝今） [MARK=溶けた縁の画像を書き出すフォルダ] [ROOT=前の版のフォルダ] node tools/town-worlds/audit.cjs
//   same … 当たりの箱・はしご・フックの指紋（全部の案で同じ文字列になること）。shaders・meshes … 既定の画面の塗りと遠景・土台の指紋（前の版と比べる）。
//   ONLY=same … 指紋だけ／ONLY=rules … 遠景の決まりと暗さ（bench/mood-browser.cjs と同じ計算）
//   Q='&eras=1' ERA_T=31.9 … 時代の切り替え（docs/TOWN_ERAS_2026-12-23.md）の途中の絵で数える
//   視点ごと：edge … 歩ける面の縁をまたいだ 2 点（縁から 5 px ずつ。輪郭線は含めない）の色の差 ΔE の中央値／weak … ΔE が 10 未満＝縁が溶けている割合／
//             side・back … 相手が壁・背景のときの中央値／dark … 近黒（輝度 12/255 未満）の割合／cue … 目印に似た黄・橙の割合（%）
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(process.env.ROOT || path.resolve(__dirname, '..', '..')), world = process.env.WORLD || '', VIEWS = require('./views.json'), TIMES = [['night', .2], ['mid', .6], ['dawn', .92]].filter(t => !process.env.TIME || process.env.TIME === t[0]);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: 'ja-JP' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errors = []; p.on('pageerror', e => errors.push(e.message.slice(0, 200))); p.on('console', m => { if (/Shader Error|skipped/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0${world ? '&world=' + world : ''}&clockAt=0.2${process.env.Q || ''}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation && window.skyInkOutline && window.skyContactShadow && (window.skyEaveLights || window.skyWorldInfo), null, { polling: 250 });
    await p.locator('#bStart').click(); await p.waitForTimeout(1200);
    const base = await p.evaluate(() => {
      const g = __game, s = __skyInternals; for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
      const H = str => { let h = 0xcbf29ce484222325n; for (let i = 0; i < str.length; i++) { h ^= BigInt(str.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; } return h.toString(16); };
      const f = v => typeof v === 'number' ? v.toFixed(4) : String(v), box = s.jn.map(b => ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ', 'type', 'solid', 'hidden', 'off', 'tint'].map(k => f(b[k])).join()).join(';');
      const mesh = m => { if (!m) return null; let t = 0; const a = m.geometry.attributes; for (const k of ['position', 'color', 'aShade']) if (a[k]) { const v = a[k].array; for (let i = 0; i < v.length; i++) t = (Math.imul(t, 31) + Math.round(v[i] * 1000)) | 0; } return t; };
      const R = g.debug.renderer, gl = R.getContext(), src = R.info.programs.filter(q => /aTownPalette|vShade/.test(gl.getShaderSource(q.fragmentShader) + gl.getShaderSource(q.vertexShader))).map(q => gl.getShaderSource(q.fragmentShader)).sort();
      return { boxes: s.jn.length, same: H(box + JSON.stringify((g.LADDERS || []).map(l => [l.x, l.z, l.y0, l.y1])) + JSON.stringify(g.HOOKS || [])), shaders: src.length + ':' + H(src.join('')), meshes: [window.skyFarScenery?.mesh, window.skyFarScenery?.lights, window.skyTownFoundation?.mesh, window.skyContactShadow?.mesh, window.skyEaveLights?.mesh].map(mesh).join() };
    });
    if (process.env.ONLY === 'same') return console.log(JSON.stringify({ world: world || 'now', ...base, errors }));
    if (process.env.ONLY === 'rules') { // 案にも効く決まり：遠景が足場に見えない（bench/mood-browser.cjs の 2b と同じ計算）・暗さ（同じ 7 視点、近黒の割合の上限 20%）
      const far = await p.evaluate(() => { const F = skyFarScenery, S = __skyInternals, q = F.mesh.geometry.attributes.position; let nearTop = -1e9, midTop = -1e9, landNear = 1e9, far = 0; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), r = Math.hypot(x + 4, z + 6); if (r < 150) nearTop = Math.max(nearTop, y); if (r < 180) midTop = Math.max(midTop, y); if (y > F.cloudY + 12) landNear = Math.min(landNear, r); if (y > F.cloudY + 1) far = Math.max(far, r); } return { triangles: F.triangles, nearTop, midTop, landNear, far, fallY: S.fallY, collision: S.jn.some(b => b.mesh && (b.mesh === F.mesh || b.mesh === window.skyWorldInfo?.mesh)), dress: window.skyWorldInfo ? skyWorldInfo.triangles : 0 }; });
      const V = [[-20, 60, 70, -20, 0, 0, 55], [-60, 14, 40, -40, 3, 0, 60], [-31.4, 5.5, 2.9, -32.7, 4.9, -7, 70], [24, 11, -12, -20, 3, 8, 62], [-34, 11, 12, 10, 2, -10, 62], [0, 13, -20, -10, 2, 10, 70], [2.3, 2, 5, -6.5, 1.4, .3, 70]], dark = {};
      for (const at of [0, .18, .4, .55, .7, 1]) { await p.evaluate(at => skyDawnClock.setFrozen(at), at); await p.waitForTimeout(300); dark[at] = await p.evaluate(V => { const S = __skyInternals, R = __game.debug.renderer, gl = R.getContext(), c = S.Se, W = R.domElement.width, H = R.domElement.height, px = new Uint8Array(W * H * 4); return V.map(v => { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.fov = v[6]; c.updateProjectionMatrix(); c.updateMatrixWorld(true); R.render(S.ue, c); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let k = 0; k < px.length; k += 4) if (.2126 * px[k] + .7152 * px[k + 1] + .0722 * px[k + 2] < 40) n++; return +(400 * n / px.length).toFixed(1); }); }, V); }
      return console.log(JSON.stringify({ world: world || 'now', far, dark, errors }));
    }
    const views = {};
    for (const [time, at] of TIMES) { await p.evaluate(at => skyDawnClock.setFrozen(at), at); await p.waitForTimeout(300);
      for (const [name, [from, to]] of Object.entries(VIEWS)) views[`${time}_${name}`] = await p.evaluate(async ({ from, to, mark, eraAt, trail }) => {
        const S = __skyInternals, R = __game.debug.renderer, gl = R.getContext(), cam = S.Se, scene = S.ue, Basic = S.Geom.Basic, NAMES = new Set(['Merged static world', 'Merged static material groups', 'Merged static markers']);
        cam.position.set(...from); cam.lookAt(...to); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
        const W = R.domElement.width, H = R.domElement.height, read = () => { R.render(scene, cam); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        if (eraAt && window.skyHomes && skyHomes.hold !== eraAt) { skyHomes.reset(); for (const q of trail) if (q[0] <= eraAt) skyHomes.visit(q[1], q[2], q[3], true); skyHomes.hold = eraAt; skyHomes.flush(); await new Promise(q => setTimeout(q, 250)); }   // ?eras=cure：実プレイの足あとで助けた家に灯りがともった町で数える
        if (eraAt && window.skyEra) { skyEra.hold(0); skyEra.update(); skyEra.hold(eraAt); skyEra.update(); await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); skyEra.update(); cam.position.set(...from); cam.lookAt(...to); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); } // ?eras=1：波の時刻（ERA_T、秒）
        const pic = read();
        const role = window.__roleMat ||= (() => { const m = new Basic({ color: 0xffffff, fog: false }); m.toneMapped = false; m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vRP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = (modelMatrix * vec4(transformed, 1.)).xyz;'); const i = s.fragmentShader.lastIndexOf('}'); s.fragmentShader = 'varying vec3 vRP;\n' + s.fragmentShader.slice(0, i) + 'vec3 rn = normalize(cross(dFdx(vRP), dFdy(vRP))); gl_FragColor = rn.y > .7 ? vec4(1., 0., 0., 1.) : vec4(0., 1., 0., 1.);\n}'; }; m.customProgramCacheKey = () => 'audit-role'; return m; })();
        const undo = [], boxMeshes = new Set(S.jn.map(b => b.mesh));
        scene.traverse(o => { if (!o.isMesh && !o.isSprite && !o.isLine && !o.isPoints) return; const keep = o.isMesh && (NAMES.has(o.name) || boxMeshes.has(o)) && !(Array.isArray(o.material) ? o.material[0] : o.material)?.transparent; if (keep) { undo.push([o, 'material', o.material]); o.material = role; } else if (o.visible && !o.children.length) { undo.push([o, 'visible', true]); o.visible = false; } });
        const bg = scene.background; scene.background = null; const mask = read(); scene.background = bg; for (const [o, k, v] of undo) o[k] = v;
        const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), F = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
        const lab = (x, y) => { let r = 0, g = 0, b = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((y + j) * W + x + i) * 4; r += lin[pic[k]]; g += lin[pic[k + 1]]; b += lin[pic[k + 2]]; } r /= 9; g /= 9; b /= 9; const X = F((.4124 * r + .3576 * g + .1805 * b) / .9505), Y = F(.2126 * r + .7152 * g + .0722 * b), Z = F((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
        const kind = (x, y) => { const k = (y * W + x) * 4; return mask[k] > 200 && mask[k + 1] < 60 ? 1 : mask[k + 1] > 200 && mask[k] < 60 ? 2 : 0; };
        const weakAt = [], all = [], side = [], back = [], q = 5;
        for (let y = 8; y < H - 8; y += 2) for (let x = 8; x < W - 8; x += 2) for (const [dx, dy] of [[1, 0], [0, 1]]) { const a = kind(x, y), b = kind(x + dx, y + dy); if ((a === 1) === (b === 1)) continue; const s = a === 1 ? -1 : 1, ax = x + dx * q * s, ay = y + dy * q * s, bx = x - dx * q * s, by = y - dy * q * s; if (kind(ax, ay) !== 1) continue; const o = kind(bx, by); if (o === 1) continue; const A = lab(ax, ay), B = lab(bx, by), d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); all.push(d); if (mark && d < 10) weakAt.push(x, y); (o === 2 ? side : back).push(d); }
        const med = v => v.length ? +v.sort((a, b) => a - b)[v.length >> 1].toFixed(1) : null; let dark = 0, cue = 0, n = W * H;
        for (let k = 0; k < n * 4; k += 4) { const r = pic[k], g = pic[k + 1], b = pic[k + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (.2126 * r + .7152 * g + .0722 * b < 12) dark++; if (mx === r && mx > 140 && (mx - mn) / mx > .55) { const h = 60 * (g - b) / (mx - mn); if (h > 25 && h < 58) cue++; } }
        return { ...(mark ? { mark: { W, H, weakAt, pic: btoa(Array.from(pic, c => String.fromCharCode(c)).join('')) } } : {}), n: all.length, edge: med(all), weak: +(100 * all.filter(d => d < 10).length / Math.max(1, all.length)).toFixed(1), side: med(side), back: med(back), dark: +(100 * dark / n).toFixed(1), cue: +(100 * cue / n).toFixed(1) };
      }, { from, to, mark: !!process.env.MARK, eraAt: +(process.env.ERA_T || 0), trail: process.env.ERA_T ? require('../../bench/data/night-trails.json').trails['a7cb6e34'] : [] });
      if (process.env.MARK) for (const [k, v] of Object.entries(views)) if (v.mark) { // 溶けた縁を赤い点で書き出す（PPM）
        const { W, H, weakAt, pic } = v.mark, src = Buffer.from(pic, 'base64'), out = Buffer.alloc(W * H * 3); delete v.mark;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) out[((H - 1 - y) * W + x) * 3 + c] = src[(y * W + x) * 4 + c];
        for (let i = 0; i < weakAt.length; i += 2) for (let j = -2; j <= 2; j++) for (let q = -2; q <= 2; q++) { const o = ((H - 1 - weakAt[i + 1] - j) * W + weakAt[i] + q) * 3; if (o >= 0 && o < out.length - 2) { out[o] = 255; out[o + 1] = 0; out[o + 2] = 0; } }
        fs.writeFileSync(path.join(process.env.MARK, `weak_${world || 'now'}_${k}.ppm`), Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), out]));
      } }
    console.log(JSON.stringify({ world: world || 'now', ...base, views, errors }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1200)); process.exit(1); });
