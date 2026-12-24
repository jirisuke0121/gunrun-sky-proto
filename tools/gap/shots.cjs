// 跳び移りの決め技の連続写真（docs/GAP_TRICK_2026-12-24.md の STEP 1）。横から（side）か、プレイ中のカメラ（game）で撮る。人・首巻き・カメラはゲームのまま、技だけ決めた線（spots.json）で出す。
//   node tools/gap/shots.cjs <出力dir> <場所,…|all> [side|game] [URL の追加]   STEP=2（何コマおき）
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [out, names = 'all', view = 'side', extra = ''] = process.argv.slice(2), STEP = +process.env.STEP || 2, spots = require('./spots.json');
(async () => {
  const list = names === 'all' ? Object.keys(spots) : names.split(',');
  for (const file of [...new Set(list.map(n => spots[n].page))]) {
    const { page, errors, close } = await open({ page: file, port: +process.env.PORT || 8874, difficulty: 'normal', query: '&paraglider=0&camera=after&gapTrick=1' + extra, touch: true, viewport: view === 'side' ? { width: 800, height: 450 } : { width: 844, height: 390 } });
    await page.addScriptTag({ path: path.join(__dirname, '../vault/runner.js') });
    if (file === 'temple.html') await page.evaluate(() => { __game.GAME.t = 100; });
    for (const name of list.filter(n => spots[n].page === file)) {
      const dir = path.join(out, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const log = await page.evaluate(([s, side, step]) => {
        const c = __game.P, F = skyFlowVault, body = []; __skyInternals.human ||= __game.debug.scene.getObjectByName('Unity challenge human');
        VAULT.start({ ...s, edge: s.mid, sec: 9 }, { side, press: -1 }); let on = -1, after = 0; const shots = [], rows = [];
        for (let i = 0; i < 400 && after < 45; i++) {
          const gone = (c.pos.x - s.from[0]) * VAULT.R.d[0] + (c.pos.z - s.from[2]) * VAULT.R.d[1], v = Math.hypot(c.vel.x, c.vel.z);
          if (on < 0 && gone >= s.take) { const d = { x: VAULT.R.d[0], z: VAULT.R.d[1] }, more = gone - s.take, vin = v; on = i;
            F.launch(F.gapPlan({ kind: s.kind, from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, d, land: s.land - more, y1: s.y1, out: s.kind === 'precision' ? Math.min(6, v) : Math.max(v, Math.min(v + 1.5, 7.5)), v: vin, edge: s.edge - more, far: s.far - more })); }
          const near = on >= 0 || gone > s.take - 1.4, shoot = near && (i % step === 0); VAULT.one(shoot);
          if (on >= 0) { after = F.pose() ? 0 : after + 1; }
          if (near) rows.push([i - on, +gone.toFixed(2), +c.pos.y.toFixed(2), +v.toFixed(2), c.state, F.pose()?.phase?.toFixed(2) ?? '', document.body.dataset.skyHumanDodgeClip || '']);
          if (shoot) shots.push(__game.debug.renderer.domElement.toDataURL('image/jpeg', .88));
        }
        return { shots, rows, last: F.last, falls: __game.stats.falls || 0, poses: document.body.dataset.skyHumanDodgePoses };
      }, [spots[name], view === 'side', STEP]);
      log.shots.forEach((u, i) => fs.writeFileSync(path.join(dir, `f${String(i).padStart(3, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64'))); fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log.rows));
      const air = log.rows.filter(r => r[4] === 'ledge'); console.log(name, log.shots.length, 'コマ', JSON.stringify(log.last && { kind: log.last.kind, T: log.last.T, v: log.last.v }), '宙', air.length, '着いた所', JSON.stringify(log.rows.at(-1)), '落下', log.falls, log.poses);
    }
    const bad = errors.filter(e => !/ERR_|Failed to load|403/.test(e)); if (bad.length) console.log('errors', bad.slice(0, 4)); await close();
  }
})().catch(e => { console.error(e); process.exit(1); });
