// 乗り越えの技の連続写真（docs/FLOW_VAULT_2026-12-24.md）。横から（side）か、ゲームのカメラ（game）で撮る。
//   node tools/vault/shots.cjs <出力dir> <技,技,…> [side|game] ["&vault=1"]     STEP=4（何コマおき）PRESS=.2（縁に触れるまで何秒で押すか） ANGLE=30（前から回り込む角度） FOLLOW=1（縁を越えたら並んで走る）
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [out, names, view = 'side', query = '&vault=1'] = process.argv.slice(2), STEP = +process.env.STEP || 4, PRESS = +process.env.PRESS || .2, ANGLE = +process.env.ANGLE || 0;
const spots = require('./spots.json');
(async () => {
  const { page, errors, close } = await open({ page: 'index.html', port: +process.env.PORT || 8873, difficulty: 'normal', query: '&paraglider=0&camera=after' + query, touch: true, viewport: { width: view === 'side' ? 560 : 844, height: view === 'side' ? 420 : 390 } });
  await page.addScriptTag({ path: path.join(__dirname, 'runner.js') });
  for (const name of names.split(',')) {
    const dir = path.join(out, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await page.evaluate(([s, v, press, angle, follow]) => VAULT.start(s, { side: v === 'side', press, angle, follow }), [spots[name], view, PRESS, ANGLE, !!process.env.FOLLOW]);
    const log = []; let n = 0;
    for (;;) { const r = await page.evaluate(k => VAULT.frame(k), STEP); if (r.url) fs.writeFileSync(path.join(dir, `f${String(n++).padStart(3, '0')}.jpg`), Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; log.push(r); if (r.done) break; }
    fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log)); const l = await page.evaluate(() => window.skyFlowVault?.last); console.log(name, n, 'コマ', JSON.stringify(l && { kind: l.kind, rise: l.rise, edge: l.edge, T: l.T, v: l.v }), '最後', JSON.stringify(log.at(-1).p), 'v', log.at(-1).v);
  }
  if (errors.length) console.log('errors', errors.filter(e => !/ERR_|Failed to load/.test(e)).slice(0, 5)); await close();
})().catch(e => { console.error(e); process.exit(1); });
