// 2 つの版（フォルダ）で同じ番号のランを走らせ、同じコマの絵を画素で比べる（12/24、docs/DEVICE_FPS_2026-12-24.md の 2 章）。仕事を減らす直しで絵が変わっていないか。
//   git worktree add ../before <前の版> && node tools/device-fps/same-picture.cjs ../before [出力フォルダ]      MAP=temple.html  DEVICE=phone  SEEDS=1,2  AT=2,5,9,14  QUERY=&clockAt=1
//   前の版に same-run.cjs が無ければ、今の版の物を写して使う。飾りの乱数（風の筋・土ぼこり・追手の揺れ）は 1 つの値にして比べる。
const path = require('node:path'), fs = require('node:fs'), root = path.resolve(__dirname, '../..'), before = path.resolve(process.argv[2] || '../before'), out = process.argv[3];
const MAP = process.env.MAP || 'index.html', PHONE = process.env.DEVICE === 'phone', SEEDS = (process.env.SEEDS || '1,2').split(',').map(Number), AT = (process.env.AT || '2,5,9,14').split(',').map(Number), QUERY = process.env.QUERY || '', DT = 1 / 30;
async function shoot(dir, port) {
  const copy = path.join(dir, 'tools/device-fps/same-run.cjs'); if (dir !== root) { fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'same-run.cjs'), copy); }
  const { serve, launch } = require(path.join(dir, 'tools/entry/browser.cjs')), { open } = require(copy), server = await serve(port), browser = await launch(), shots = {};
  try {
    const { page, start, errors } = await open(browser, server.url, { map: MAP, difficulty: 'hard', steady: true, query: `&probe=0&autoQuality=0${QUERY}`, viewport: PHONE ? { width: 780, height: 360 } : { width: 960, height: 540 }, storage: { 'gunrun-render-quality-v1': PHONE ? 'phone' : 'high' } }); await start();
    for (const seed of SEEDS) {
      const list = await page.evaluate(async ({ seed, at, dt }) => {
        const g = __game, r = g.debug.renderer, gl = r.getContext(), player = window.__sameRun(seed), out = [], quiet = { render: r.render, clear: r.clear }, now = Date.now; let i = 0; Date.now = () => 1.7e12; r.shadowMap.autoUpdate = false;
        for (const t of at) {
          const end = Math.round(t / dt); for (; i < end; i++) { if (i === end - 3) { r.render = __draw.render; r.clear = __draw.clear; } r.shadowMap.needsUpdate = true; player.press(i * dt); g.frameOnce(dt); window.__vclock.step(1000 * dt); }   // 3 コマ描いてから撮る（影・初めて映る物）
          const c = document.createElement('canvas'), W = c.width = r.domElement.width, H = c.height = r.domElement.height, b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); const x = c.getContext('2d'), im = x.createImageData(W, H);
          for (let y = 0; y < H; y++) im.data.set(b.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let k = 3; k < im.data.length; k += 4) im.data[k] = 255; x.putImageData(im, 0, 0);
          out.push({ png: c.toDataURL('image/png'), pos: [g.P.pos.x, g.P.pos.y, g.P.pos.z], z: g.zombies.map(z => [z.pos.x, z.pos.y, z.pos.z]) }); Object.assign(r, quiet);
        }
        player.stop(); Date.now = now; return out;
      }, { seed, at: AT, dt: DT }); shots[seed] = list;
    }
    if (errors.length) console.log(dir, errors.slice(0, 3));
  } finally { await browser.close(); server.stop(); } return shots;
}
(async () => {
  const a = await shoot(before, 23191), b = await shoot(root, 23192), { launch } = require('../entry/browser.cjs'), browser = await launch(), page = await browser.newPage(); let worst = 0;
  for (const seed of SEEDS) for (let i = 0; i < AT.length; i++) {
    const x = a[seed][i], y = b[seed][i], same = JSON.stringify([x.pos, x.z]) === JSON.stringify([y.pos, y.z]);
    const d = await page.evaluate(async ([p, q]) => { const get = async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height); }; const A = await get(p), B = await get(q), D = new ImageData(A.width, A.height); let n = 0, max = 0; for (let k = 0; k < A.data.length; k += 4) { const e = Math.max(Math.abs(A.data[k] - B.data[k]), Math.abs(A.data[k + 1] - B.data[k + 1]), Math.abs(A.data[k + 2] - B.data[k + 2])); if (e > max) max = e; if (e > 2) n++; D.data[k] = D.data[k + 1] = D.data[k + 2] = Math.min(255, e * 8); D.data[k + 3] = 255; } const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; c.getContext('2d').putImageData(D, 0, 0); return { n, max, total: A.data.length / 4, diff: c.toDataURL('image/png') }; }, [x.png, y.png]);
    worst = Math.max(worst, d.n); console.log(`${MAP}${QUERY} ${PHONE ? 'スマホ' : 'PC'} 番号 ${seed} ${AT[i]} 秒：違う画素 ${d.n}／${d.total}（最大の差 ${d.max}）・人と追手の位置 ${same ? '同じ' : '違う'}`);
    if (out) { fs.mkdirSync(out, { recursive: true }); for (const [k, u] of [['before', x.png], ['after', y.png], ['diff', d.diff]]) fs.writeFileSync(path.join(out, `${MAP.split('.')[0]}-${PHONE ? 'phone' : 'pc'}-${seed}-${AT[i]}-${k}.png`), Buffer.from(u.split(',')[1], 'base64')); }
  }
  await browser.close(); console.log('違う画素の最大', worst);
})().catch(e => { console.error(e); process.exit(1); });
