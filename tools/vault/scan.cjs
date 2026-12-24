// 乗り越えの技を、町ぜんたいで実ゲームで試す（docs/FLOW_VAULT_2026-12-24.md）。survey.cjs が出した所を 1 まとまり 1 本ずつ、技あり・技なしで同じ所から同じ所で押す。
//   node tools/vault/scan.cjs <survey.json> <出力.json> [ページ=index.html]
// 見るもの：着いたか・着いた所で体が壁に入っていないか・落ちた数・出た速さ・技なしでも同じ高さに着けるか（着けないなら「新しく行ける所」）・同じ所までの秒数。
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path');
const [src, out, file = 'index.html'] = process.argv.slice(2);
(async () => {
  const all = JSON.parse(fs.readFileSync(src)).out, seen = new Map();
  for (const o of all) { const k = [o.kind, Math.round(o.rise * 10), Math.round(o.to[0] / 3), Math.round(o.to[2] / 3), Math.round(o.to[1] * 5), o.q].join(); const have = seen.get(k); if (!have || o.edge > have.edge) seen.set(k, o); }
  const list = [...seen.values()], rows = [], errs = []; console.log(list.length, 'か所');
  for (let from = 0; from < list.length; from += 80) {   // 80 か所ごとにページを開き直す（メモリ）
  const { page, errors, close } = await open({ page: file, port: (+process.env.PORT || 8874) + from / 80, difficulty: 'normal', query: '&paraglider=0&vault=1' });
  await page.addScriptTag({ path: path.join(__dirname, 'runner.js') });
  await page.evaluate(() => { __skyInternals.Ut.ctx = null; });   // 音を鳴らさない（鳴り終わらない音がたまってメモリが尽きる）
  for (let i = from; i < Math.min(list.length, from + 80); i += 2) rows.push(...await page.evaluate(part => {
    const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault, res = [];
    for (const o of part) {
      const a = o.q * Math.PI / 4, d = [Math.sin(a), Math.cos(a)], row = { ...o };
      for (const mode of ['on', 'off']) for (const press of mode === 'on' ? [.27, .12] : [.27, .12, .4]) {
        // 助走：足場の点から、床が続く所まで後ろへ下がる
        let back = 0; const y = o.from[1]; while (back < 1.6 && g.st(o.from[0] - d[0] * (back + .4), o.from[2] - d[1] * (back + .4)).some(v => Math.abs(v - y) < .1) && I.oe(o.from[0] - d[0] * (back + .4), y + .05, o.from[2] - d[1] * (back + .4), .33, 1.7)) back += .4;
        VAULT.start({ from: [o.from[0] - d[0] * back, y, o.from[2] - d[1] * back], dir: d, edge: o.edge + back, sec: 9 }, { press, fast: true });
        F.enabled = mode === 'on'; const n0 = F.counts[o.kind], falls = g.stats.falls || 0; let got = null, bad = 0, t0 = -1, minV = 9;
        for (let k = 0; k < 130; k++) { const pr = VAULT.R.pressed; VAULT.one(false); if (!pr && VAULT.R.pressed) t0 = k; const along = (c.pos.x - o.from[0]) * d[0] + (c.pos.z - o.from[2]) * d[1];
          if (c.state === 'normal' && !I.oe(c.pos.x, c.pos.y + .05, c.pos.z, .26, 1.5)) bad++;
          if (!got && c.onGround && c.state === 'normal' && along > (o.kind === 'over' ? o.edge + o.depth + .3 : o.edge + .3) && Math.abs(c.pos.y - o.to[1]) < .5) { got = { t: +((k - t0) / 60).toFixed(2), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(1), d: +along.toFixed(2) }; } }
        const r = { got, trick: F.counts[o.kind] > n0, any: F.last && F.last.kind, bad, falls: (g.stats.falls || 0) - falls, end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), why: F.lastWhy };
        (row[mode] ||= {})[press] = r;
      }
      F.enabled = true; res.push(row);
    }
    return res;
  }, list.slice(i, Math.min(i + 2, from + 80))));
  errs.push(...errors.filter(e => !/ERR_|Failed/.test(e))); fs.writeFileSync(out, JSON.stringify(rows)); await close(); }
  console.log(rows.length, '本', errs.slice(0, 3));
})().catch(e => { console.error(e); process.exit(1); });
