// 犬の飛びつき・横でんぐり返し・宙の犬の背中を踏む（docs/DOG_POUNCE_2026-12-15.md）を、ゲームのカメラ（遊ぶ人の見え方）で連続写真に撮る。
//   node tools/dog-pounce-shots.cjs [index|temple]   → browser-evidence/dog-pounce/<map>-{none,orange,red}.jpg
//   FILM=1（FILM=side で真横から）：連続写真の代わりに毎コマ 100 コマを browser-evidence/dog-pounce/film-<map>-<mode>/ に書き出す（動画用）。
//   none：押さずに噛まれる／orange：オレンジで押す（横でんぐり返し）／red：赤で押す（背中を踏んで前宙）。開けた床の 1 か所め。
const fs = require('node:fs'), { spawnSync } = require('node:child_process');
const { open } = require('./temple/harness.cjs');
const { setup } = require('../bench/side-roll-browser.cjs');
const map = process.argv[2] || 'index', out = 'browser-evidence/dog-pounce', port = +(process.env.SKY_TEST_PORT || 8899);
(async () => {
  const { page, close } = await open({ page: map + '.html', query: '&campRush=0&shakeMoment=0&flowTrail=0&dodgeSlow=0', port, difficulty: 'normal' });
  try {
    await page.waitForFunction(() => window.skyDogModel?.ready?.() && window.skyDogPounce && window.skyAutoDodge && window.skyParry, null, { timeout: 180000 });
    await page.evaluate(setup);
    console.log('reduced motion', await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'dodge poses', await page.evaluate(() => document.body.dataset.skyDodgePoses || window.skyHumanDodge?.enabled));
    fs.mkdirSync(out, { recursive: true });
    for (const mode of ['none', 'orange', 'red']) {
      const r = await page.evaluate(([m, film]) => { try { return window.__sr.run('open', 2, 0, film ? film : true, m); } catch (e) { return { err: String(e) }; } }, [mode, process.env.FILM ? (process.env.FILM === 'side' ? 'filmSide' : 'film') : false]);
      if (process.env.FILM) { const dir = `${out}/film-${map}-${mode}${process.env.FILM === 'side' ? '-side' : ''}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); r.frames.forEach((u, i) => fs.writeFileSync(`${dir}/${String(i).padStart(3, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); fs.writeFileSync(`${dir}/trace.json`, JSON.stringify(r.trace)); delete r.frames; delete r.trace; console.log(mode, JSON.stringify(r)); continue; }
      if (!r || r.err) { console.log(mode, r?.err); continue; }
      const files = r.frames.map((u, i) => { const f = `${out}/${map}-${mode}-${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); return f; });
      const py = `import sys\nfrom PIL import Image, ImageDraw\nims=[Image.open(f).resize((480,270)) for f in sys.argv[1:]]\nc=4;r=(len(ims)+c-1)//c\nW=Image.new('RGB',(480*c,270*r))\nfor i,im in enumerate(ims):\n  ImageDraw.Draw(im).text((6,6),'%.2f s'%(i*3/60),fill=(255,255,255))\n  W.paste(im,((i%c)*480,(i//c)*270))\nW.save('${out}/${map}-${mode}.jpg',quality=82)`;
      spawnSync('python3', ['-c', py, ...files]); for (const f of files) fs.rmSync(f);
      delete r.frames; console.log(mode, JSON.stringify(r));
    }
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
