// 乗り越えの技は、ふつうに登るより速いか（docs/FLOW_VAULT_2026-12-24.md）。同じ所から走り出し、縁の先 PAST m に着くまでの秒数を比べる。
//   node tools/vault/race.cjs <survey.json> <出力.json> [ページ=index.html]     走り方：技（触れる .27・.2・.1 秒前に押す）／ふつう（押さない・.4・.27・.2・.1 秒前に押す）
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [src, out, file = 'index.html'] = process.argv.slice(2), PAST = +process.env.PAST || 1.6;
(async () => {
  const all = JSON.parse(fs.readFileSync(src)).out, seen = new Map();
  for (const o of all) { const k = [o.kind, Math.round(o.rise * 10), Math.round(o.to[0] / 3), Math.round(o.to[2] / 3), Math.round(o.to[1] * 5), o.q].join(); const h = seen.get(k); if (!h || o.edge > h.edge) seen.set(k, o); }
  const list = [...seen.values()].filter(o => o.edge > .9 && (o.kind === 'over' || o.depth >= Math.min(PAST, 4.1))), rows = [];   // 奥行きが足りる所だけ
  for (let from = 0; from < list.length; from += 80) {
    const { page, close } = await open({ page: file, port: (+process.env.PORT || 8900) + from / 80, difficulty: 'normal', query: '&paraglider=0&vault=1' });
    await page.addScriptTag({ path: path.join(__dirname, 'runner.js') }); await page.evaluate(() => { __skyInternals.Ut.ctx = null; });
    for (let i = from; i < Math.min(list.length, from + 80); i += 2) rows.push(...await page.evaluate(([part, PAST]) => part.map(o => {
      const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault, a = o.q * Math.PI / 4, d = [Math.sin(a), Math.cos(a)], y = o.from[1];
      let back = 0; while (back < 2.4 && g.st(o.from[0] - d[0] * (back + .4), o.from[2] - d[1] * (back + .4)).some(v => Math.abs(v - y) < .1) && I.oe(o.from[0] - d[0] * (back + .4), y + .05, o.from[2] - d[1] * (back + .4), .33, 1.7)) back += .4;
      const goal = o.edge + (o.kind === 'over' ? o.depth : 0) + PAST, row = { kind: o.kind, rise: +o.rise.toFixed(2), run: +(o.edge + back).toFixed(2), from: o.from, q: o.q, on: {}, off: {} };
      for (const [mode, presses] of [['on', [.27, .2, .1]], ['off', [-1, .4, .27, .2, .1]]]) for (const press of presses) {
        VAULT.start({ from: [o.from[0] - d[0] * back, y, o.from[2] - d[1] * back], dir: d, edge: o.edge + back, sec: 9 }, { press, fast: true }); F.enabled = mode === 'on'; const n0 = F.counts[o.kind]; let t = null, slow = 0;
        for (let k = 0; k < 200 && t === null; k++) { VAULT.one(false); const s = (c.pos.x - o.from[0]) * d[0] + (c.pos.z - o.from[2]) * d[1]; if (s >= goal && (o.kind === 'over' || c.pos.y > o.to[1] - .3)) t = (k + 1) / 60; }
        row[mode][press] = { t, trick: F.counts[o.kind] > n0 };
      }
      F.enabled = true; return row;
    }), [list.slice(i, Math.min(i + 2, from + 80)), PAST]));
    await close(); fs.writeFileSync(out, JSON.stringify(rows));
  }
  const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; }, f = v => v === null ? '—' : v.toFixed(2);
  for (const kind of ['over', 'dive', 'flip']) {
    const q = rows.filter(r => r.kind === kind && Object.values(r.on).some(v => v.trick && v.t)); const on = r => med(Object.values(r.on).filter(v => v.trick && v.t).map(v => v.t));
    const cmp = (name, get) => { const p = q.map(r => [on(r), get(r)]), ok = p.filter(x => x[1] !== null && x[1] !== undefined), d = ok.map(x => x[1] - x[0]); console.log('  ', name, '着いた', ok.length + '/' + q.length, '差の中央値', f(med(d)), '秒', '技が速い', d.filter(x => x > .017).length, '同じ', d.filter(x => Math.abs(x) <= .017).length, '技が遅い', d.filter(x => x < -.017).length, '最悪', d.length ? f(Math.min(...d)) : ''); };
    console.log(kind, q.length, 'か所'); cmp('押さない（自動）', r => r.off['-1'].t); for (const k of ['0.4', '0.27', '0.2', '0.1']) cmp('ふつうのジャンプ ' + k + ' 秒前', r => r.off[k].t);
    cmp('ふつうで一番速い押し方', r => { const t = Object.values(r.off).map(v => v.t).filter(Boolean); return t.length ? Math.min(...t) : null; });
  }
})().catch(e => { console.error(e); process.exit(1); });
