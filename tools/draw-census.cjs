// 描画命令の出どころを数える（12/23、docs/ANDROID_DRAWS_2026-12-23.md）。
// 実プレイ 120 秒の道筋（bench/data/trajectory-*.json）を手で進め、1 フレームの描画命令を「何の物か」で分ける。
// GPU には描かせない（draw* を空にする）ので速く、Mac が混んでいても数は変わらない。時間は測らない。
//   node tools/draw-census.cjs                    旧市街（スマホ・影なし）
//   PAGE=temple.html node tools/draw-census.cjs   寺
//   FACTS=1 1 個ずつ描かれる物が「動いた・消えた・色が変わった」か（まとめてよい物の洗い出し）
//   AREAS=1 まとめ済みの町（Merged static …）の材質ごとの数と面積 ／ OUTS=1 draw-batch.js のまとめから外れている物と、その理由
//   QUERY='&drawCut=0' …                          切り替えを付けて比べる ／ TOP=60 行数 ／ JSON=1 合計だけ
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), page0 = process.env.PAGE || 'index.html', temple = page0.startsWith('temple');
const traj = JSON.parse(fs.readFileSync(path.join(__dirname, '../bench/data', temple ? 'trajectory-temple-extreme-120s.json' : 'trajectory-old-town-hard-120s.json'))).samples;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 780, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ja-JP', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.addInitScript(seed => {
      window.__hold = true; let s = seed; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () { window.__gl = (window.__gl || 0) + 1; };
    }, Number(process.env.SEED || 7));
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'sky.example.test') return r.fulfill({ contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' });
      const f = path.join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); return r.fulfill({ body: fs.readFileSync(f), contentType: TYPE[path.extname(f)] || 'application/octet-stream' }); });
    const p = await ctx.newPage(); p.setDefaultTimeout(240000); const errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto(`https://sky.example.test/${page0}?lang=ja&camera=after&controlpick=0&hookGuide=0&unlock=all&manualFire=1${process.env.QUERY || ''}`);
    await p.waitForFunction(() => window.skyStartReadiness?.ready && document.body.dataset.skyGameExtensionsReady === 'true'); await p.waitForTimeout(Number(process.env.WAIT || 10000));
    const out = await p.evaluate(({ T, step, facts }) => {
      const G = __game, S = __skyInternals, R = G.debug.renderer, c = S.c, sel = document.getElementById('challengeDifficulty');
      sel.value = 'hard'; sel.dispatchEvent(new Event('change', { bubbles: true })); G.startGame();
      const label = o => {
        const chain = []; let zombie = false; const roots = new Set(G.zombies.map(z => z.m?.root));
        for (let q = o; q && q !== S.ue; q = q.parent) { if (roots.has(q)) zombie = true; if (q.name) chain.push(q.name.replace(/\d+/g, '#')); }
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        return (zombie ? 'ZOMBIE ' : '') + (chain.reverse().join('/') || o.geometry?.type || '?') + ' [' + (m?.name || '') + (m?.color ? '#' + m.color.getHexString() : m?.type || '') + ']' + (o.isSkinnedMesh ? ' skin' : '');
      };
      const rows = new Map(), cache = new WeakMap(), base = R.renderBufferDirect; let frame = 0, counting = false; const per = [], kinds = [], bodies = [];
      R.renderBufferDirect = function (cam, scene, g, mat, o, group) {
        if (counting) { if (facts) note(o, mat); let k = cache.get(o); if (!k) cache.set(o, k = label(o)); let r = rows.get(k); if (!r) rows.set(k, r = { n: 0, f: new Set(), o: new Set() }); r.n++; r.f.add(frame); r.o.add(o); }
        return base.call(this, cam, scene, g, mat, o, group);
      };
      const seen = new Map(), sig = m => [m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.opacity, m.transparent, m.visible, m.map?.uuid].join();
      const note = (o, mat) => { let f = seen.get(o); const e = o.matrixWorld.elements;
        if (!f) seen.set(o, f = { n: 0, first: frame, m: Float32Array.from(e), s: sig(mat), mat, moved: 0, recol: 0 });
        f.n++; f.last = frame; if (e.some((v, i) => Math.abs(v - f.m[i]) > 1e-5)) f.moved++; if (mat !== f.mat || sig(mat) !== f.s) f.recol++; };
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let i = 0, prev = null;
      for (let t = 0; t < 118; t += step, frame++) {
        while (i < T.length - 2 && T[i + 1][0] <= t) i++; const a = T[i], b = T[i + 1], k = b[7] ? 0 : Math.min(1, (t - a[0]) / Math.max(1e-6, b[0] - a[0]));
        const x = a[1] + (b[1] - a[1]) * k, y = a[2] + (b[2] - a[2]) * k, z = a[3] + (b[3] - a[3]) * k; c.pos.set(x, y, z); c.yaw = wrap(a[4] + wrap(b[4] - a[4]) * k); c.pitch = a[5] + (b[5] - a[5]) * k;
        if (prev) c.vel.set((x - prev[0]) / step, (y - prev[1]) / step, (z - prev[2]) / step); prev = [x, y, z]; G.P.invuln = 1e9;
        window.__gl = 0; counting = true; G.frameOnce(step); counting = false; per.push(window.__gl); bodies.push(G.zombies.length);
        if (G.mode !== 'play') throw Error('stopped at ' + t + ' ' + G.mode);
      }
      const s = per.slice().sort((a, b) => a - b);
      const area = o => { const g = o.geometry, a = g.attributes.position.array, ix = g.index?.array, n = ix?.length ?? a.length / 3; let sum = 0; for (let t = 0; t < n; t += 3) { const [p, q, r] = [0, 1, 2].map(k => (ix ? ix[t + k] : t + k) * 3), u = [0, 1, 2].map(k => a[q + k] - a[p + k]), v = [0, 1, 2].map(k => a[r + k] - a[p + k]); sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return sum; };
      const areas = {}; for (const o of S.ue.children) if (/^Merged static/.test(o.name)) { const k = o.material.uuid; const r = areas[k] ||= [label(o), 0, 0, 0]; r[1]++; r[2] += area(o); r[3] += (o.geometry.index?.count ?? 0) / 3; }
      return { areas: Object.values(areas), frames: frame, mean: per.reduce((a, b) => a + b, 0) / frame, median: s[frame >> 1], p90: s[Math.floor(frame * .9)], max: s[frame - 1], bodies: bodies.reduce((a, b) => a + b, 0) / frame, quality: skyRenderQuality.snapshot(),
        facts: facts && (() => { const g = new Map(); for (const [o, f] of seen) { const k = label(o) + ' | ' + (o.parent === S.ue ? 'scene' : 'in ' + (o.parent?.name || o.parent?.type)) + (f.mat.transparent ? ' transp' : '') + (o.frustumCulled ? '' : ' nocull') + (o.matrixAutoUpdate ? '' : ' fixed') + ' ' + f.mat.type.replace('Mesh', '').replace('Material', '') + (f.mat.map ? ' map' : '') + (f.mat.onBeforeCompile.toString().length > 40 ? ' patched' : '') + (Object.keys(o.userData).length ? ' {' + Object.keys(o.userData).slice(0, 4) + '}' : '');
          let r = g.get(k); if (!r) g.set(k, r = { n: 0, o: 0, moved: 0, recol: 0, mats: new Set(), gone: 0, tri: 0, at: [] }); r.n += f.n; r.o++; r.moved += !!f.moved; r.recol += !!f.recol; r.mats.add(f.mat.uuid); let v = o; while (v && v !== S.ue && v.visible) v = v.parent; r.gone += v !== S.ue; r.tri = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; if (r.at.length < 3) r.at.push([12, 13, 14].map(i => Math.round(o.matrixWorld.elements[i])).join(',')); }
          return [...g].map(([k, r]) => [k, r.n / frame, r.o, r.moved, r.recol, r.gone, r.mats.size, r.tri, r.at.join(' ')]).sort((a, b) => b[1] - a[1]); })(),
        outs: (window.skyDrawBatch?.batches || []) && (() => { const g = {}; for (const b of skyDrawBatch.batches || []) for (const i of b.items) if (!i.on) { let why = 'hidden'; const e = i.o.matrixWorld.elements, d = Math.max(...i.matrix.map((v, k) => Math.abs(v - e[k])));
          if (!i.look.ok) why = 'look'; else if (i.o.material !== i.m) why = 'material'; else if (i.o.geometry !== i.geometry) why = 'geometry'; else if (i.o.castShadow !== i.cast) why = 'cast'; else if (d) why = d < 1e-4 ? 'drift' : 'moved';
          let r = i.o; while (r.parent && r.parent !== S.ue) r = r.parent; if (why === 'hidden' && r.parent !== S.ue) why = 'removed'; const k = why + ' ' + label(i.o) + ' root ' + (r.name || r.type); g[k] = (g[k] || 0) + 1; } return Object.entries(g).sort((a, b) => b[1] - a[1]); })(),
        batch: window.skyDrawBatch && Object.fromEntries(Object.entries(skyDrawBatch).filter(([, v]) => typeof v !== 'object' && typeof v !== 'function')),
        rows: [...rows].map(([k, r]) => [k, r.n / frame, r.f.size / frame, r.o.size]).sort((a, b) => b[1] - a[1]) };
    }, { T: traj, step: Number(process.env.STEP || .1), facts: !!process.env.FACTS });
    if (errors.length) console.log('page errors', errors.slice(0, 3));
    console.log(`${page0}${process.env.QUERY || ''} frames ${out.frames} mean ${out.mean.toFixed(1)} median ${out.median} p90 ${out.p90} max ${out.max} bodies ${out.bodies.toFixed(1)} shadows ${out.quality.shadows} ratio ${out.quality.pixelRatio}`);
    if (out.batch) console.log('drawBatch', JSON.stringify(out.batch));
    if (process.env.AREAS) { for (const r of out.areas.sort((a, b) => b[1] - a[1])) console.log(String(r[1]).padStart(3), 'meshes', String(Math.round(r[2])).padStart(6), 'm2', String(r[3]).padStart(6), 'tris', r[0]); return; }
    if (process.env.OUTS) { for (const [k, n] of out.outs) console.log(String(n).padStart(4), k); return; }
    if (out.facts) { console.log('calls  objs moved recol gone mats tris'); for (const r of out.facts.slice(0, Number(process.env.TOP || 70))) console.log(r[1].toFixed(2).padStart(6), ...r.slice(2, 8).map(v => String(Math.round(v)).padStart(4)), r[0].slice(0, 170), '@', r[8]); return; }
    if (!process.env.JSON) for (const [k, n, f, o] of out.rows.slice(0, Number(process.env.TOP || 70))) console.log(n.toFixed(2).padStart(7), (f * 100).toFixed(0).padStart(4) + '%', String(o).padStart(5), k.slice(0, 150));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
