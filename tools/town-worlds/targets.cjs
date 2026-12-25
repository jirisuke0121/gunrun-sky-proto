// 景色（おまけ）で、追手・犬・武器箱が背景に溶けないかを数える（1 回の起動で 1 つの景色・約 20 秒）。
//   WORLD=sea|ruins|neon|（空＝いつもの町） [N=36] [SHOT=写真を書き出すフォルダ] node tools/town-worlds/targets.cjs
//   同じ 36 か所（経路の点の組。走者の目の高さから 7〜14 m 先・間に壁なし・乱数は固定）に 1 つずつ置き、置かない絵と同じ画素どうしの色の差 ΔE を見る。
//   mid … 1 か所ごとの平均 ΔE の中央値／low … 下から 1 割の所の値（いちばん溶ける場面）／weak … 平均 ΔE が 12 未満の場面の割合（%）
//   band は武器箱の色の帯だけ（どの武器かの見分け）、pillar は光の柱。影・輪郭線の無いスマホの画質で測る（いちばん不利な条件）。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', '..'), CLIMB = process.env.CLIMB || '', world = CLIMB ? 'climb' + CLIMB : process.env.WORLD || '', N = +(process.env.N || 36), TIMES = [['night', .2], ['mid', .6], ['dawn', .92]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: 'ja-JP' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gunrun-render-quality-v1', 'phone'); } catch {} });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); const errors = []; p.on('pageerror', e => errors.push(e.message.slice(0, 200)));
    await p.goto(`http://127.0.0.1:${server.address().port}/index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1&paraglider=0&drawBatch=0&clockAt=0.2${CLIMB ? '&climb=1' : world ? '&world=' + world : ''}`);
    await p.waitForFunction(w => window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true' && window.skyLookInfo && window.skyTownFoundation && window.skyContactShadow && (!w || window.skyWorldInfo), world);
    await p.locator('#bStart').click(); await p.evaluate(() => window.skyDogModel?.load?.()); await p.waitForTimeout(2500); if (CLIMB) { await p.waitForFunction(() => window.skyClimb?.ready); await p.evaluate(n => skyClimb.set(n), +CLIMB); }
    const setup = await p.evaluate(N => {
      const g = __game, s = __skyInternals, T = s.Geom, V = T.Vector3; for (const z of s.Jt) s.ue.remove(z.m.root); s.Jt.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
      let seed = 1223; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
      const nodes = g.NAV.nodes.filter(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && s.oe(n.x, n.y + .05, n.z, .45, 2.4)), spots = [];
      for (let t = 0; t < 60000 && spots.length < N; t++) { const a = nodes[rnd() * nodes.length | 0], b = nodes[rnd() * nodes.length | 0], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d < 7 || d > 14 || Math.abs(dy) > 5 || spots.some(q => Math.hypot(q.b.x - b.x, q.b.z - b.z) < 5)) continue;
        let clear = true; for (const h of [.3, 1.5]) { const ey = a.y + 2.2, ty = b.y + h, l = Math.hypot(dx, ty - ey, dz); const hit = s.raycast(a.x, ey, a.z, dx / l, (ty - ey) / l, dz / l, l - .6); if (hit) clear = false; }
        if (clear) spots.push({ a: { x: a.x, y: a.y + 2.2, z: a.z }, b: { x: b.x, y: b.y, z: b.z } }); }
      let made = 0; const make = kind => { const keep = Math.random; Math.random = () => kind === 'town' ? .9 : .1; let z; const at = spots[made++].b; try { z = new s.ri(at.x, at.y + .01, at.z); } finally { Math.random = keep; } s.Jt.push(z); if (kind === 'dog') window.skyZombieTypes?.dressDog?.(z); else z.kind = 'walker'; z.spawnT = 0; z.stun = 1e9; z.hp = 1e9; return z; };
      const O = { zombie: make('unity'), townsman: make('town'), dog: make('dog') };
      skyWeaponDrops.placePickups(g.P.pos); skyWeaponDrops.spawnNow(); window.__T = { spots, O }; return { spots: spots.length };
    }, N);
    await p.waitForTimeout(1500);
    Object.assign(setup, await p.evaluate(() => { // 動きの付いた体を取り出し、ゲームの手から離す
      const s = __skyInternals, { O } = window.__T; let crate = null; s.ue.traverse(o => { if (!crate && o.children.length === 4 && o.children[0].children.some(c => c.isSprite) && o.children[3].isMesh) crate = o; });
      s.Jt.length = 0; for (const k of Object.keys(O)) { const root = O[k].m.root; if (!root.parent) s.ue.add(root); O[k] = root; } window.__T.crate = crate; if (crate) { const c = crate.clone(true); c.children[3].material = crate.children[3].material.clone(); crate.visible = false; s.ue.add(c); window.__T.crate = c; } return { crate: !!crate }; }));
    const out = {};
    for (const [time, at] of TIMES) { await p.evaluate(at => skyDawnClock.setFrozen(at), at); await p.waitForTimeout(400);
      const r = await p.evaluate(({ shot }) => {
        const s = __skyInternals, T = s.Geom, R = __game.debug.renderer, gl = R.getContext(), cam = s.Se, { spots, O, crate } = window.__T, W = R.domElement.width, H = R.domElement.height;
        const flat = window.__flat ||= Object.assign(new T.Basic({ color: 0xff00ff, fog: false }), { toneMapped: false }), human = window.skyHumanView; void human;
        const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }), F = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
        const lab = (px, k) => { const r = lin[px[k]], g = lin[px[k + 1]], b = lin[px[k + 2]], X = F((.4124 * r + .3576 * g + .1805 * b) / .95047), Y = F(.2126 * r + .7152 * g + .0722 * b), Z = F((.0193 * r + .1192 * g + .9505 * b) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
        const list = [...Object.entries(O).map(([k, o]) => [k, o, o]), ...(crate ? [['crate', crate, crate.children[0]], ['band', crate, crate.children[0].children[1]], ['pillar', crate, crate.children[3]]] : [])], res = {}, pics = [];
        for (const [, o] of list) o.visible = false; if (crate) { const P = crate.children[3], G = P.children[0], k = window.skyWorld?.pillar || [1, 1]; G.material = G.material.clone(); P.material.opacity = Math.min(1, .8 * k[0]) * .85; G.material.opacity = .22 * k[1] * .85; } // weapon-drops.js の光の強さの、揺れの真ん中あたり
        spots.forEach((q, si) => {
          cam.position.set(q.a.x, q.a.y, q.a.z); cam.lookAt(q.b.x, q.b.y + .9, q.b.z); cam.fov = 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
          const w = Math.min(W, 240), h = Math.min(H, 240), x0 = (W - w) >> 1, y0 = (H - h) >> 1, read = () => { R.render(s.ue, cam); const px = new Uint8Array(w * h * 4); gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
          const bg = read(), yaw = Math.atan2(q.a.x - q.b.x, q.a.z - q.b.z);
          for (const [name, o, part] of list) {
            o.visible = true; o.position.set(q.b.x, q.b.y + (o === crate ? 1 : 0), q.b.z); if (o !== crate) o.rotation.y = yaw; o.updateMatrixWorld(true);
            const pic = read(), undo = []; (function walk(m) { if (!m.visible) return; if (m.isMesh && !(name === 'pillar' && m !== part)) { undo.push([m, m.material]); m.material = flat; } for (const c of m.children) walk(c); })(part); /* 犬の体は traverse を止めているので、自分でたどる */ const veil = o === crate ? (name === 'pillar' ? [crate.children[3].children[0]] : [crate.children[3]]) : []; for (const m of veil) m.visible = false; /* 半透明の柱が形の色を濁らせる */ const mask = read(); for (const m of veil) m.visible = true; for (const [m, v] of undo) m.material = v;
            let n = 0, sum = 0; for (let k = 0; k < w * h * 4; k += 4) if (mask[k] > 240 && mask[k + 1] < 20 && mask[k + 2] > 240) { const a = lab(pic, k), b = lab(bg, k); n++; sum += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
            if (n > 25) (res[name] ||= []).push([sum / n, si, n]);
            if (shot && n > 25 && name !== 'band' && name !== 'pillar') pics.push({ name, si, w, h, d: +(sum / n).toFixed(1), pic });
            o.visible = false;
          }
        });
        const sum = {}; for (const [k, v] of Object.entries(res)) { v.sort((a, b) => a[0] - b[0]); sum[k] = { n: v.length, mid: +v[v.length >> 1][0].toFixed(1), low: +v[Math.floor(v.length * .1)][0].toFixed(1), weak: +(100 * v.filter(q => q[0] < 12).length / v.length).toFixed(0), worst: v.slice(0, 3).map(q => q[1]) }; }
        const worst = ['zombie', 'townsman', 'dog', 'crate'].flatMap(k => pics.filter(q => q.name === k).sort((a, b) => a.d - b.d).slice(0, 2)).map(({ pic, ...q }) => ({ ...q, px: btoa(Array.from(pic, c => String.fromCharCode(c)).join('')) }));
        return { sum, pics: worst };
      }, { shot: !!process.env.SHOT });
      out[time] = r.sum;
      for (const kind of ['zombie', 'townsman', 'dog', 'crate']) { const worst = r.pics.filter(q => q.name === kind && q.d).sort((a, b) => a.d - b.d).slice(0, 2); worst.forEach((q, i) => { const src = Buffer.from(q.px, 'base64'), o = Buffer.alloc(q.w * q.h * 3); for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) for (let c = 0; c < 3; c++) o[((q.h - 1 - y) * q.w + x) * 3 + c] = src[(y * q.w + x) * 4 + c]; fs.writeFileSync(path.join(process.env.SHOT, `t_${world || 'now'}_${time}_${kind}_${i}.ppm`), Buffer.concat([Buffer.from(`P6 ${q.w} ${q.h} 255\n`), o])); }); }
    }
    console.log(JSON.stringify({ world: world || 'now', ...setup, out, errors }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e.message.slice(0, 1200)); process.exit(1); });
