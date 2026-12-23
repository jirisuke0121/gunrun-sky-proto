// 疾走感の撮り比べ：同じ操作で走らせ、ゲームのカメラのまま 30 コマ/秒で書き出す（docs/RUSH_FEEL_2026-12-23.md）。
//   node tools/rush/film.cjs <出力> spine,spine2,turn,slide,wall,bars ["&rush=0&scarf=0"] [秒=16]     SIZE=1266x585  PAGE=index.html
// 書き出し：<出力>/<走り>/f0000.jpg …  と log.json（1 コマごとの位置・速さ・傾き・視野・人の画面位置）
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [out, plays, query = '', sec = '16'] = process.argv.slice(2), FPS = +process.env.FPS || 30, [width, height] = (process.env.SIZE || '844x390').split('x').map(Number);
(async () => {
  const { page, errors, close } = await open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8871, difficulty: 'normal', query: '&paraglider=0&camera=after' + query, touch: true, viewport: { width, height } });
  await page.addScriptTag({ path: path.join(__dirname, 'plays.js') });
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, '../flow/spine-old-town.json'))).tricks;
  for (const play of plays.split(',')) {
    const dir = path.join(out, play); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await page.evaluate(([n, a]) => FILM.start(n, a), [play, play === 'spine' ? all.slice(0, 6) : all]);   // 6 つめの後は鐘楼でふさがったので、spine2 で続きから
    const log = [];
    for (let n = 0; n <= +sec * FPS; n++) {
      const r = await page.evaluate(s => FILM.frame(s), Math.round((n + 1) * 60 / FPS) - Math.round(n * 60 / FPS));
      if (r.url) fs.writeFileSync(path.join(dir, `f${String(n).padStart(4, '0')}.jpg`), Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; log.push(r); if (r.done) break;
    }
    fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log)); console.log(play, log.length, 'コマ');
  }
  if (errors.length) console.log('errors', errors.slice(0, 5)); await close();
})().catch(e => { console.error(e); process.exit(1); });
