// 回し蹴りを、プレイ中の画面のまま動画に撮る（HUD・合図・手足の光・スロー込み、実時間 30 コマ/秒）。追手は本当に噛みつきに来て、合図が赤になった所で本物のジャンプ（Space）を押す。
//   node tools/strike/film.cjs scan <ページ>                     跳び先が高い場所を探す（描かない）
//   node tools/strike/film.cjs shoot <ページ> <番号 か x,y,z,向きx,向きz> <出力dir>    CHARGES=0 で前のかわし・SIDE=1 で横から・W/H で大きさ
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [mode, file = 'index.html', pick = '0', out = '/tmp/film/x'] = process.argv.slice(2), E = process.env, side = E.SIDE === '1';
(async () => {
  const { page, errors, close } = await open({ page: file, port: +E.PORT || 8892, difficulty: 'normal', touch: true, viewport: { width: +E.W || 844, height: +E.H || 390 }, query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0&manualFire=1&probe=0&climb=0' });
  await page.addScriptTag({ path: path.join(__dirname, 'stage.js') }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
  await page.evaluate(() => { const c = __skyInternals.c;
    window.F = { lanes: STAGE.lanes(9, 1.6), seed: v => { let q = v >>> 0; Math.random = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296); },
      begin(k, charges, side) { F.seed(700 + k); F.k = k; F.press = -1; F.n = 0; F.took = false; F.plan = null; STAGE.start({ lane: F.lanes[k], zs: [[7.5, .1], [8.1, -1.1], [8.3, 1.1], [9.4, .2]], at: 1e9, charges, safe: false, real: true, hp: 6, ...(side ? { view: 'side', dist: 8, ahead: 0, follow: true } : {}) }); F.y = c.pos.y; },
      key(type) { dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); },
      step(shoot) { const o = STAGE.S.o; F.n++; if (F.press >= 0 && F.n - F.press === 6) F.key('keyup'); if (F.press < 0 && window.skyParry.tier === 'red') { F.key('keydown'); F.press = F.n; o.standing = false; }
        STAGE.one(shoot); if (F.press >= 0 && !F.plan && skyAutoDodge.flying) F.plan = JSON.parse(document.body.dataset.skyAutoDodge || '{}'); if (F.plan) o.standing = true;
        return { n: F.n, press: F.press, since: F.press < 0 ? -1 : F.n - F.press, y: +(c.pos.y - F.y).toFixed(2), fly: skyAutoDodge.flying, used: skyStrike.counts.used, hits: skyStrike.counts.hits, life: c.life, slow: +skyTimeScale(1 / 60).toFixed(2), kind: F.plan?.kind, up: F.plan?.up, onto: F.plan?.onto }; } }; });
  if (mode === 'scan') {
    const n = await page.evaluate(() => F.lanes.length), step = Math.max(1, n / (+E.N || 60) | 0);
    for (let k = 0; k < n; k += step) { const r = await page.evaluate(k => { F.begin(k, 1, false); let q; for (let i = 0; i < 420; i++) { q = F.step(false); if (q.since > 260) break; if (q.press < 0 && i > 200) break; } return { k, ...q, d: F.lanes[k] }; }, k); if (r.used && r.up > 1) console.log(JSON.stringify(r)); }
  } else if (mode === 'cam') {   // 描かずに、人が画面のどこにいるか・町の箱に隠れていないかを 1 コマおきに出す（番号を , でなく空白で複数。無ければ跳び先が高い場所を N か所）
    const rows = await page.evaluate(([list, charges]) => { const g = __game, cam = g.debug.camera, c = __skyInternals.c, I = __skyInternals, V = cam.position.constructor, out = [], n = F.lanes.length;
      const ks = list?.map(k => typeof k === 'number' ? k : F.lanes.findIndex(l => k.split(',').every((v, i) => Math.abs([l.x, l.y, l.z, ...l.d][i] - v) < .1))) || Array.from({ length: Math.min(n, 40) }, (_, i) => Math.floor(i * n / Math.min(n, 40)));
      for (const k of ks) { F.begin(k, charges, false); const tr = []; let up = 0, end = 0;
        for (let i = 0; i < 380; i++) { const q = F.step(false); if (q.press < 0) { if (i > 200) break; continue; } if (q.up) up = q.up; const p = cam.position; cam.updateMatrixWorld(); const at = [.3, .9, 1.5].map(h => { const v = new V(c.pos.x, c.pos.y + h, c.pos.z), d = new V().copy(v).sub(p), L = d.length(); d.multiplyScalar(1 / L); const hit = I.raycast(p.x, p.y, p.z, d.x, d.y, d.z, L - .3); v.project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2), !!hit]; });
          tr.push([q.since, +(c.pos.y - F.y).toFixed(2), +p.distanceTo(new V(c.pos.x, c.pos.y + 1, c.pos.z)).toFixed(2), +(p.y - c.pos.y).toFixed(2), at[1][0], at[1][1], at.filter(a => a[2]).length, skyHumanView.body?.visible === false ? 0 : 1]); if (!q.fly && q.since > 40 && !end) end = q.since; if (end && q.since > end + 20) break; }
        if (up > .5) out.push({ k, up, bad: tr.filter(r => Math.abs(r[5]) > .92 || Math.abs(r[4]) > .95 || r[6] >= 2).length, tr }); } return out; }, [pick === 'all' ? null : pick.split(' ').map(v => v.includes(',') ? v : +v), +(E.CHARGES ?? 1)]);
    for (const r of rows) { console.log(r.k, 'up', r.up, 'bad', r.bad); if (E.TRACE) for (const t of r.tr.filter((_, i) => i % 3 === 0)) console.log('  ' + t.join(' ')); } console.log('計', rows.length, '隠れたコマ', rows.reduce((a, r) => a + r.bad, 0), '/', rows.reduce((a, r) => a + r.tr.length, 0));
  } else {
    fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
    await page.evaluate(([k, c, s]) => F.begin(k, c, s), [pick.includes(',') ? await page.evaluate(p => { const [x, y, z, a, b] = p.split(',').map(Number); return F.lanes.findIndex(l => l.x === x && Math.abs(l.y - y) < .1 && l.z === z && Math.abs(l.d[0] - a) < .1 && Math.abs(l.d[1] - b) < .1); }, pick) : +pick, +(E.CHARGES ?? 1), side]); const log = []; let i = 0, end = null;
    while (i < 170) { const r = await page.evaluate(() => { F.step(false); return F.step(true); }); log.push(r); fs.writeFileSync(path.join(out, `f${String(i).padStart(4, '0')}.jpg`), await page.screenshot({ type: 'jpeg', quality: 92 })); i++; if (r.kind && !r.fly && end === null && r.since > 40) end = i; if (end !== null && i - end > 32) break; }
    fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify(log)); console.log(out, i, JSON.stringify(log.at(-1)), 'press', log.findIndex(r => r.press >= 0), 'land', end);
  }
  const bad = errors.filter(e => !/ERR_|Failed to load|403/.test(e)); if (bad.length) console.log('errors', bad.slice(0, 4)); await close();
})().catch(e => { console.error(e); process.exit(1); });
