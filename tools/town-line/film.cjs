// つながる道（?line=1）の見た目：台本を走らせて、決めた秒の絵を並べる。VIEW=play（プレイ中のカメラ）| side（横から並走）
//   VIEW=side node tools/town-line/film.cjs <出力フォルダ> 0.5 1 1.5 …
const { open } = require('../temple/harness.cjs'), fs = require('fs');
(async () => { const [out, ...at] = process.argv.slice(2), view = process.env.VIEW || 'play', [w, h] = (process.env.SIZE || '640x360').split('x').map(Number); fs.mkdirSync(out, { recursive: true });
  const { page, close, errors } = await open({ page: 'index.html', port: +process.env.PORT || 9443, difficulty: 'normal', query: '&line=1&campRush=0' + (process.env.QUERY || ''), viewport: { width: w, height: h } });
  await page.evaluate(() => { const r = __game.debug.renderer; window.__draw = [r.render, r.clear]; });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' }); await page.addScriptTag({ path: __dirname + '/play.js' });
  await page.evaluate(() => { window.__P = TOWN_LINE_PLAY({}); __game.GAME.t = 5; F.reset(...__P.start()); window.__i = 0; });
  for (const s of at.map(Number)) { const u = await page.evaluate(({ s, view }) => { const g = __game, D = g.debug, c = g.P, r = D.renderer; const step = draw => { [r.render, r.clear] = draw ? __draw : [() => {}, () => {}]; F.quiet(); __P.tick(); __i++; g.frameOnce(1 / 60); };
      while (__i < s * 60 && !__P.done) step(__i > s * 60 - 2);
      if (view === 'side') { const cam = D.camera, v = Math.hypot(c.vel.x, c.vel.z) || 1, a = skySwing.active, dx = a ? a.direction[0] : c.vel.x / v, dz = a ? a.direction[1] : c.vel.z / v, p = [c.pos.x + dz * 4.6, c.pos.y + 1.5, c.pos.z - dx * 4.6]; if (Math.abs(dx) > .7 && c.pos.z < 0) p[2] = c.pos.z + 4.6; const q = cam.position.clone(), o = cam.quaternion.clone(), f = cam.fov; cam.position.set(...p); cam.lookAt(c.pos.x, c.pos.y + .95, c.pos.z); cam.fov = 58; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); D.renderer.render(D.scene, cam); const u = r.domElement.toDataURL('image/jpeg', .85); cam.position.copy(q); cam.quaternion.copy(o); cam.fov = f; cam.updateProjectionMatrix(); return u; }
      D.renderer.render(D.scene, D.camera); return r.domElement.toDataURL('image/jpeg', .85); }, { s, view });
    fs.writeFileSync(`${out}/${view}-${s.toFixed(2).padStart(5, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
  console.log(JSON.stringify(await page.evaluate(() => __P.marks.map(m => m[0] + m[1]).join(' '))), errors.filter(e => !/404/.test(e)).slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
