// 素手の一撃の連続写真（docs/STRIKE_2026-12-25.md）。横（side）かプレイ中のカメラ（game）。
//   node tools/strike/shots.cjs <出力dir> [side|game] [場面の JSON] [ページ]   STEP=2（何コマおき）・FROM=-4・TO=40（押したコマを 0 として）・QUERY=
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [out, view = 'side', json = '{}', file = 'index.html'] = process.argv.slice(2), STEP = +process.env.STEP || 2, FROM = +(process.env.FROM ?? -4), TO = +(process.env.TO ?? 40);
(async () => {
  const touch = process.env.TOUCH !== '0', { page, errors, close } = await open({ page: file, port: +process.env.PORT || 8872, difficulty: 'normal', touch, viewport: view === 'side' ? { width: 800, height: 450 } : { width: 844, height: 390 }, query: '&strike=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&manualFire=1&probe=0' + (process.env.QUERY || '') });
  await page.addScriptTag({ path: path.join(__dirname, 'stage.js') });
  await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const r = await page.evaluate(([o, view, STEP, FROM, TO]) => {
    const all = STAGE.lanes(o.len || 12, o.wide || 1.2, o.minY ?? -9); if (!all.length) return { none: true }; const lane = all[Math.min(all.length - 1, o.pick ?? 0)];
    STAGE.start({ zs: [[9, 0]], press: 2.6, view, ...o, lane }); const shots = [], rows = []; let i = -999, guard = 0;
    while (i < TO && guard++ < 400) { const next = STAGE.S.pressed < 0 ? -999 : STAGE.S.i - STAGE.S.pressed; const shoot = next >= 0 ? next <= TO && next % STEP === 0 : false; const row = STAGE.one(shoot); i = STAGE.S.pressed < 0 ? -999 : row.i; if (STAGE.S.pressed >= 0) rows.push(row); if (shoot) shots.push([i, STAGE.url()]); }
    void FROM; return { lane, lanes: all.length, shots, rows, counts: skyStrike.counts, poses: document.body.dataset.skyHumanDodgePoses };
  }, [JSON.parse(json), view, STEP, FROM, TO]);
  if (r.none) { console.log('通路なし'); await close(); return; }
  for (const [i, u] of r.shots) fs.writeFileSync(path.join(out, `f${String(i + 100).padStart(3, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify(r.rows)); console.log(view, '通路', r.lanes, JSON.stringify(r.lane), r.shots.length, 'コマ', JSON.stringify(r.counts), r.poses);
  for (const q of r.rows.filter((_, i) => i % 4 === 0)) console.log(JSON.stringify(q));
  const bad = errors.filter(e => !/ERR_|Failed to load|403/.test(e)); if (bad.length) console.log('errors', bad.slice(0, 4)); await close();
})().catch(e => { console.error(e); process.exit(1); });
